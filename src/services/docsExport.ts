import { strToU8, zipSync } from 'fflate';

export interface DocxExportOptions {
  title: string;
  html: string;
  isRtl: boolean;
}

interface TextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  sub?: boolean;
  sup?: boolean;
  href?: string;
}

type DocBlock =
  | { kind: 'heading'; level: 1 | 2 | 3; runs: TextRun[] }
  | { kind: 'paragraph'; runs: TextRun[]; quote?: boolean; align?: 'left' | 'center' | 'right' | 'both' }
  | { kind: 'list-item'; ordered: boolean; index: number; runs: TextRun[] }
  | { kind: 'table'; rows: TextRun[][][] }
  | { kind: 'hr' };

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeFileBase(title: string): string {
  const cleaned = title
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'atlas-document';
}

function getAlignValue(styleText: string | null): 'left' | 'center' | 'right' | 'both' | undefined {
  if (!styleText) return undefined;
  const m = styleText.match(/text-align\s*:\s*(left|center|right|justify)/i);
  if (!m) return undefined;
  const val = m[1].toLowerCase();
  if (val === 'justify') return 'both';
  if (val === 'left' || val === 'center' || val === 'right') return val;
  return undefined;
}

/**
 * Parses HTML string into structured blocks using a lightweight pure-TS parser
 * when DOMParser is unavailable (e.g., Node unit tests), or native DOMParser in the browser.
 */
function parseHtmlToBlocks(html: string): DocBlock[] {
  if (typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div>${html}</div>`, 'text/html');
    const root = doc.body.firstElementChild as HTMLElement | null;
    if (!root) return [];
    const blocks: DocBlock[] = [];
    collectBlocksFromElement(root, blocks);
    return blocks;
  }
  return parseHtmlToBlocksFallback(html);
}

function collectRuns(node: Node, style: Omit<TextRun, 'text'>, out: TextRun[]): void {
  if (node.nodeType === 3) {
    const text = (node.textContent ?? '').replace(/\u00a0/g, ' ');
    if (text.length > 0) {
      out.push({ text, ...style });
    }
    return;
  }
  if (node.nodeType !== 1) return;
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (tag === 'br') {
    out.push({ text: '\n', ...style });
    return;
  }
  if (tag === 'script' || tag === 'style') return;
  const nextStyle: Omit<TextRun, 'text'> = { ...style };
  if (tag === 'b' || tag === 'strong') nextStyle.bold = true;
  if (tag === 'i' || tag === 'em') nextStyle.italic = true;
  if (tag === 'u') nextStyle.underline = true;
  if (tag === 's' || tag === 'del' || tag === 'strike') nextStyle.strike = true;
  if (tag === 'sub') nextStyle.sub = true;
  if (tag === 'sup') nextStyle.sup = true;
  if (tag === 'a') {
    const href = el.getAttribute('href') || '';
    if (/^(https?:|mailto:)/i.test(href)) {
      nextStyle.href = href;
      nextStyle.underline = true;
    }
  }
  for (const child of Array.from(el.childNodes)) {
    collectRuns(child, nextStyle, out);
  }
}

function collectBlocksFromElement(container: HTMLElement, out: DocBlock[]): void {
  let inlineBuffer: TextRun[] = [];
  const flushInline = () => {
    if (inlineBuffer.some((r) => r.text.trim().length > 0)) {
      out.push({ kind: 'paragraph', runs: inlineBuffer });
    }
    inlineBuffer = [];
  };

  for (const child of Array.from(container.childNodes)) {
    if (child.nodeType === 3) {
      const text = (child.textContent ?? '').replace(/\u00a0/g, ' ');
      if (text.trim().length > 0) inlineBuffer.push({ text });
      continue;
    }
    if (child.nodeType !== 1) continue;
    const el = child as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === 'script' || tag === 'style') continue;

    if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
      flushInline();
      const runs: TextRun[] = [];
      collectRuns(el, {}, runs);
      out.push({
        kind: 'heading',
        level: tag === 'h1' ? 1 : tag === 'h2' ? 2 : 3,
        runs,
      });
    } else if (tag === 'p') {
      flushInline();
      const runs: TextRun[] = [];
      collectRuns(el, {}, runs);
      out.push({
        kind: 'paragraph',
        runs,
        align: getAlignValue(el.getAttribute('style')),
      });
    } else if (tag === 'blockquote' || el.getAttribute('data-callout')) {
      flushInline();
      const runs: TextRun[] = [];
      collectRuns(el, {}, runs);
      out.push({ kind: 'paragraph', runs, quote: true });
    } else if (tag === 'ul' || tag === 'ol') {
      flushInline();
      const ordered = tag === 'ol';
      let idx = 1;
      for (const li of Array.from(el.children)) {
        if (li.tagName.toLowerCase() !== 'li') continue;
        const runs: TextRun[] = [];
        collectRuns(li, {}, runs);
        out.push({ kind: 'list-item', ordered, index: idx++, runs });
      }
    } else if (tag === 'table') {
      flushInline();
      const rows: TextRun[][][] = [];
      for (const tr of Array.from(el.querySelectorAll('tr'))) {
        const cells: TextRun[][] = [];
        for (const cell of Array.from(tr.children)) {
          const ct = cell.tagName.toLowerCase();
          if (ct !== 'td' && ct !== 'th') continue;
          const runs: TextRun[] = [];
          collectRuns(cell, ct === 'th' ? { bold: true } : {}, runs);
          cells.push(runs);
        }
        if (cells.length > 0) rows.push(cells);
      }
      if (rows.length > 0) out.push({ kind: 'table', rows });
    } else if (tag === 'hr') {
      flushInline();
      out.push({ kind: 'hr' });
    } else if (tag === 'div' || tag === 'section' || tag === 'article') {
      const hasBlockChild = Array.from(el.children).some((c) =>
        /^(h[1-6]|p|div|ul|ol|table|blockquote|hr|section|article)$/i.test(c.tagName)
      );
      flushInline();
      if (hasBlockChild) {
        collectBlocksFromElement(el, out);
      } else {
        const runs: TextRun[] = [];
        collectRuns(el, {}, runs);
        if (runs.length > 0) {
          out.push({
            kind: 'paragraph',
            runs,
            align: getAlignValue(el.getAttribute('style')),
          });
        }
      }
    } else {
      collectRuns(el, {}, inlineBuffer);
    }
  }
  flushInline();
}

function decodeBasicEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function parseInlineFallback(raw: string): TextRun[] {
  const runs: TextRun[] = [];
  const state = { bold: false, italic: false, underline: false, strike: false };
  const tokenRe = /(<\/?(?:strong|b|em|i|u|s|del|strike|br)\b[^>]*>)/gi;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(raw)) !== null) {
    if (match.index > last) {
      const text = decodeBasicEntities(raw.slice(last, match.index).replace(/<[^>]+>/g, ''));
      if (text) runs.push({ text, ...state });
    }
    const token = match[1].toLowerCase();
    if (token.startsWith('<br')) {
      runs.push({ text: '\n', ...state });
    } else {
      const closing = token.startsWith('</');
      const name = token.replace(/^<\/?/, '').replace(/[\s>].*$/, '');
      if (name === 'b' || name === 'strong') state.bold = !closing;
      else if (name === 'i' || name === 'em') state.italic = !closing;
      else if (name === 'u') state.underline = !closing;
      else if (name === 's' || name === 'del' || name === 'strike') state.strike = !closing;
    }
    last = match.index + match[0].length;
  }
  if (last < raw.length) {
    const text = decodeBasicEntities(raw.slice(last).replace(/<[^>]+>/g, ''));
    if (text) runs.push({ text, ...state });
  }
  return runs;
}

function parseHtmlToBlocksFallback(html: string): DocBlock[] {
  const blocks: DocBlock[] = [];
  const blockRe = /<(h[1-3]|p|blockquote|li|hr)\b[^>]*>([\s\S]*?)<\/\1>|<hr\b[^>]*\/?>/gi;
  let match: RegExpExecArray | null;
  let matched = false;
  while ((match = blockRe.exec(html)) !== null) {
    matched = true;
    const tag = (match[1] || 'hr').toLowerCase();
    const inner = match[2] || '';
    if (tag === 'hr') {
      blocks.push({ kind: 'hr' });
    } else if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
      blocks.push({
        kind: 'heading',
        level: tag === 'h1' ? 1 : tag === 'h2' ? 2 : 3,
        runs: parseInlineFallback(inner),
      });
    } else if (tag === 'blockquote') {
      blocks.push({ kind: 'paragraph', runs: parseInlineFallback(inner), quote: true });
    } else if (tag === 'li') {
      blocks.push({ kind: 'list-item', ordered: false, index: 1, runs: parseInlineFallback(inner) });
    } else {
      blocks.push({ kind: 'paragraph', runs: parseInlineFallback(inner) });
    }
  }
  if (!matched && html.trim()) {
    blocks.push({ kind: 'paragraph', runs: parseInlineFallback(html) });
  }
  return blocks;
}

function renderRunXml(run: TextRun, isRtl: boolean, links: Map<string, string>, isHeading = false): string {
  const rPrParts: string[] = [];
  rPrParts.push('<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/>');
  if (isRtl) rPrParts.push('<w:rtl/>');
  if (run.bold || isHeading) rPrParts.push('<w:b/><w:bCs/>');
  if (run.italic) rPrParts.push('<w:i/><w:iCs/>');
  if (run.underline) rPrParts.push('<w:u w:val="single"/>');
  if (run.strike) rPrParts.push('<w:strike/>');
  if (run.sub) rPrParts.push('<w:vertAlign w:val="subscript"/>');
  if (run.sup) rPrParts.push('<w:vertAlign w:val="superscript"/>');
  if (run.href) rPrParts.push('<w:color w:val="1D4ED8"/>');
  const rPr = `<w:rPr>${rPrParts.join('')}</w:rPr>`;

  const lines = run.text.split('\n');
  const inner = lines
    .map((line, i) => {
      const t = `<w:t xml:space="preserve">${escapeXml(line)}</w:t>`;
      return i === 0 ? t : `<w:br/>${t}`;
    })
    .join('');

  const rXml = `<w:r>${rPr}${inner}</w:r>`;
  if (run.href) {
    let rId = links.get(run.href);
    if (!rId) {
      rId = `rIdLink${links.size + 1}`;
      links.set(run.href, rId);
    }
    return `<w:hyperlink r:id="${rId}">${rXml}</w:hyperlink>`;
  }
  return rXml;
}

function renderParagraphXml(
  runs: TextRun[],
  isRtl: boolean,
  links: Map<string, string>,
  opts?: { style?: string; quote?: boolean; align?: 'left' | 'center' | 'right' | 'both'; isHeading?: boolean }
): string {
  const pPr: string[] = [];
  if (opts?.style) pPr.push(`<w:pStyle w:val="${opts.style}"/>`);
  if (isRtl) pPr.push('<w:bidi/>');
  if (opts?.align) {
    pPr.push(`<w:jc w:val="${opts.align}"/>`);
  } else if (isRtl) {
    pPr.push('<w:jc w:val="right"/>');
  }
  if (opts?.quote) {
    pPr.push(
      '<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="3B82F6"/></w:pBdr>' +
        '<w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/>' +
        '<w:ind w:left="280" w:right="200"/>'
    );
  }
  const runXml = runs.length > 0
    ? runs.map((r) => renderRunXml(r, isRtl, links, opts?.isHeading)).join('')
    : '<w:r><w:t></w:t></w:r>';
  return `<w:p><w:pPr>${pPr.join('')}</w:pPr>${runXml}</w:p>`;
}

export function buildDocxFiles(options: DocxExportOptions): Record<string, Uint8Array> {
  const { title, html, isRtl } = options;
  const blocks = parseHtmlToBlocks(html);
  const links = new Map<string, string>();
  const bodyParts: string[] = [];

  if (blocks.length === 0) {
    bodyParts.push(renderParagraphXml([{ text: '' }], isRtl, links));
  } else {
    for (const block of blocks) {
      if (block.kind === 'heading') {
        bodyParts.push(
          renderParagraphXml(block.runs, isRtl, links, {
            style: `Heading${block.level}`,
            isHeading: true,
          })
        );
      } else if (block.kind === 'paragraph') {
        bodyParts.push(
          renderParagraphXml(block.runs, isRtl, links, {
            quote: block.quote,
            align: block.align,
          })
        );
      } else if (block.kind === 'list-item') {
        const prefix = block.ordered ? `${block.index}. ` : '• ';
        bodyParts.push(
          renderParagraphXml([{ text: prefix }, ...block.runs], isRtl, links)
        );
      } else if (block.kind === 'hr') {
        bodyParts.push(
          '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="CBD5E1"/></w:pBdr></w:pPr></w:p>'
        );
      } else if (block.kind === 'table') {
        const rowsXml = block.rows
          .map((row, rIdx) => {
            const cellsXml = row
              .map((cellRuns) => {
                const shading = rIdx === 0 ? '<w:shd w:val="clear" w:color="auto" w:fill="EEF2F7"/>' : '';
                return `<w:tc><w:tcPr>${shading}<w:tcMar><w:top w:w="80" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tcMar></w:tcPr>${renderParagraphXml(cellRuns, isRtl, links)}</w:tc>`;
              })
              .join('');
            return `<w:tr>${cellsXml}</w:tr>`;
          })
          .join('');
        bodyParts.push(
          `<w:tbl><w:tblPr>${isRtl ? '<w:bidiVisual/>' : ''}<w:tblW w:w="9000" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/></w:tblBorders></w:tblPr>${rowsXml}</w:tbl>`
        );
      }
    }
  }

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyParts.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/>
      ${isRtl ? '<w:bidi/>' : ''}
    </w:sectPr>
  </w:body>
</w:document>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr><w:spacing w:after="140" w:line="276" w:lineRule="auto"/></w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr><w:spacing w:before="240" w:after="120"/></w:pPr>
    <w:rPr><w:b/><w:bCs/><w:sz w:val="40"/><w:szCs w:val="40"/><w:color w:val="0F172A"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr><w:spacing w:before="200" w:after="100"/></w:pPr>
    <w:rPr><w:b/><w:bCs/><w:sz w:val="32"/><w:szCs w:val="32"/><w:color w:val="1E293B"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading3">
    <w:name w:val="heading 3"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr><w:spacing w:before="160" w:after="80"/></w:pPr>
    <w:rPr><w:b/><w:bCs/><w:sz w:val="26"/><w:szCs w:val="26"/><w:color w:val="334155"/></w:rPr>
  </w:style>
</w:styles>`;

  const docRels: string[] = [
    '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
  ];
  for (const [href, rId] of links.entries()) {
    docRels.push(
      `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${escapeXml(href)}" TargetMode="External"/>`
    );
  }
  const documentRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${docRels.join('\n  ')}
</Relationships>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdDoc" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const coreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <dc:title>${escapeXml(title || 'Document')}</dc:title>
  <dc:creator>Atlas</dc:creator>
</cp:coreProperties>`;

  return {
    '[Content_Types].xml': strToU8(contentTypesXml),
    '_rels/.rels': strToU8(rootRelsXml),
    'docProps/core.xml': strToU8(coreXml),
    'word/document.xml': strToU8(documentXml),
    'word/styles.xml': strToU8(stylesXml),
    'word/_rels/document.xml.rels': strToU8(documentRelsXml),
  };
}

export function exportHtmlToDocxBytes(options: DocxExportOptions): Uint8Array {
  return zipSync(buildDocxFiles(options), { level: 6 });
}

export function exportHtmlToDocxDownload(options: DocxExportOptions): void {
  const bytes = exportHtmlToDocxBytes(options);
  const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitizeFileBase(options.title)}.docx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Opens an isolated print-ready document iframe so users can save cleanly as PDF
 * with crisp typography, tables, and RTL/LTR layout (no app chrome captured).
 */
export function exportHtmlToPdfPrint(options: DocxExportOptions): void {
  const { title, html, isRtl } = options;
  const dir = isRtl ? 'rtl' : 'ltr';
  const lang = isRtl ? 'he' : 'en';
  const safeTitle = escapeXml(title || 'Document');

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const printDoc = iframe.contentDocument;
  if (!printDoc) {
    document.body.removeChild(iframe);
    window.print();
    return;
  }

  printDoc.open();
  printDoc.write(`<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    @page { margin: 18mm 16mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Heebo", "Plus Jakarta Sans", "Arial", system-ui, sans-serif;
      color: #0f172a;
      background: #ffffff;
      line-height: 1.65;
      font-size: 11.5pt;
      margin: 0;
      padding: 0;
    }
    h1 { font-size: 20pt; margin: 0 0 10pt; color: #0f172a; }
    h2 { font-size: 15pt; margin: 16pt 0 8pt; color: #1e293b; }
    h3 { font-size: 12.5pt; margin: 12pt 0 6pt; color: #334155; }
    p { margin: 0 0 8pt; }
    ul, ol { margin: 4pt 0 10pt; padding-inline-start: 20pt; }
    blockquote, [data-callout] {
      margin: 10pt 0;
      padding: 8pt 12pt;
      border-inline-start: 3.5pt solid #2563eb;
      background: #f1f5f9;
      border-radius: 4pt;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 10pt 0;
    }
    th, td {
      border: 1pt solid #cbd5e1;
      padding: 6pt 8pt;
      text-align: start;
      vertical-align: top;
    }
    th { background: #f8fafc; font-weight: 700; }
    hr { border: 0; border-top: 1pt solid #cbd5e1; margin: 14pt 0; }
    a { color: #1d4ed8; }
    img { max-width: 100%; height: auto; }
  </style>
</head>
<body>${html}</body>
</html>`);
  printDoc.close();

  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1000);
  };

  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      cleanup();
    }
  }, 180);
}
