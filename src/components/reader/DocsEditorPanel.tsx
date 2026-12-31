import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import DOMPurify from 'dompurify';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Calendar,
  CheckSquare,
  ChevronDown,
  Copy,
  Download,
  FilePlus2,
  Heading1,
  Image as ImageIcon,
  IndentDecrease,
  IndentIncrease,
  Italic,
  LayoutTemplate,
  Link2,
  List,
  ListOrdered,
  ListTree,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Printer,
  Quote,
  Redo2,
  RemoveFormatting,
  Replace,
  Search,
  SeparatorHorizontal,
  Sparkles,
  Strikethrough,
  Subscript,
  Superscript,
  Table2,
  Underline,
  Undo2,
  X,
} from 'lucide-react';
import { ColorPicker } from '../common/ColorPicker';
import { useWorkspace } from '../../context/WorkspaceContext';
import { triggerTextDownload } from '../../services/markdownExport';
import { exportHtmlToDocxDownload, exportHtmlToPdfPrint } from '../../services/docsExport';
import {
  DOC_TEMPLATES,
  buildCalloutHtml,
  buildChecklistItemHtml,
  buildExportHtmlDocument,
  buildTableHtml,
  computeDocStats,
  countTextOccurrences,
  escapeRegex,
  type DocHeadingItem,
} from '../../services/docsTemplates';
import type { BookMeta } from '../../types/library';

interface DocsEditorPanelProps {
  book: BookMeta;
  currentPage: number;
  onUpdateScratchpad?: (html: string) => Promise<void>;
  onClose?: () => void;
  defaultExpanded?: boolean;
}

const SANITIZE_CONFIG = {
  ADD_TAGS: ['input', 'div'],
  ADD_ATTR: ['type', 'checked', 'data-doc-check', 'data-doc-callout', 'target', 'rel', 'dir', 'style'],
};

const DOC_TEXT_PRESETS = ['#0F172A', '#FFFFFF', '#2563EB', '#DC2626', '#059669', '#D97706', '#7C3AED', '#475569'];
const DOC_HILITE_PRESETS = ['#FEF08A', '#BBF7D0', '#BAE6FD', '#FBCFE8', '#FED7AA', '#DDD6FE', 'transparent'];

function htmlToPlainText(html: string): string {
  const withBreaks = html
    .replace(/<\/(p|div|h1|h2|h3|h4|li|tr|blockquote|pre)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n');
  const clean = DOMPurify.sanitize(withBreaks, { ALLOWED_TAGS: [] });
  return clean.replace(/\u00A0/g, ' ').trim();
}

function sanitizeDocHtml(rawHtml: string): string {
  return DOMPurify.sanitize(rawHtml, SANITIZE_CONFIG);
}

export const DocsEditorPanel: React.FC<DocsEditorPanelProps> = ({
  book,
  currentPage,
  onUpdateScratchpad,
  onClose,
  defaultExpanded = false,
}) => {
  const { preferences, pushToast } = useWorkspace();
  const isHe = preferences.language === 'he';

  const editorRef = useRef<HTMLDivElement>(null);
  const saveTimerRef = useRef<number | null>(null);
  const lastSavedHtmlRef = useRef<string>(book.scratchpadHtml || '');
  const latestHtmlRef = useRef<string>(book.scratchpadHtml || '');
  const savedRangeRef = useRef<Range | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const [plainText, setPlainText] = useState(() => htmlToPlainText(book.scratchpadHtml || ''));
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [wordGoal, setWordGoal] = useState<number>(0);
  const [wordGoalDraft, setWordGoalDraft] = useState<string>('500');
  const [docDir, setDocDir] = useState<'auto' | 'rtl' | 'ltr'>(isHe ? 'rtl' : 'ltr');
  const [baseFontSize, setBaseFontSize] = useState(15);
  const [textColor, setTextColor] = useState('#2563EB');
  const [hiliteColor, setHiliteColor] = useState('#FEF08A');
  const [activeFont, setActiveFont] = useState('default');
  const [activeBlock, setActiveBlock] = useState('p');

  // Popovers & helper panels
  const [openMenu, setOpenMenu] = useState<'none' | 'insert' | 'templates' | 'export' | 'table' | 'wordGoal'>('none');
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [headings, setHeadings] = useState<DocHeadingItem[]>([]);
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('https://');
  const [linkLabel, setLinkLabel] = useState('');
  const [tableHover, setTableHover] = useState({ r: 3, c: 3 });

  const stats = computeDocStats(plainText);
  const findMatches = countTextOccurrences(plainText, findQuery);

  const scanHeadings = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const found: DocHeadingItem[] = [];
    el.querySelectorAll('h1, h2, h3').forEach((node, idx) => {
      const text = (node.textContent || '').trim();
      if (!text) return;
      const id = `doc-h-${idx}`;
      node.setAttribute('data-doc-hid', id);
      const level = node.tagName === 'H1' ? 1 : node.tagName === 'H2' ? 2 : 3;
      found.push({ id, level, text });
    });
    setHeadings(found);
  }, []);

  const scheduleSave = useCallback(
    (rawHtml: string) => {
      const clean = sanitizeDocHtml(rawHtml);
      latestHtmlRef.current = clean;
      setPlainText(htmlToPlainText(clean));
      scanHeadings();
      if (!onUpdateScratchpad || clean === lastSavedHtmlRef.current) return;
      setSaveState('saving');
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        lastSavedHtmlRef.current = clean;
        void onUpdateScratchpad(clean).then(() => {
          setSaveState('saved');
          window.setTimeout(() => setSaveState((s) => (s === 'saved' ? 'idle' : s)), 1400);
        });
      }, 450);
    },
    [onUpdateScratchpad, scanHeadings]
  );

  // Hydrate contentEditable safely when fullscreen mode toggles (preserving unsaved edits)
  useEffect(() => {
    const clean = sanitizeDocHtml(latestHtmlRef.current || book.scratchpadHtml || '');
    if (editorRef.current && editorRef.current.innerHTML !== clean) {
      editorRef.current.innerHTML = clean;
    }
    setPlainText(htmlToPlainText(clean));
    scanHeadings();
  }, [expanded]); // eslint-disable-line react-hooks/exhaustive-deps

  // When switching book, refresh both refs and editor DOM
  useEffect(() => {
    const clean = sanitizeDocHtml(book.scratchpadHtml || '');
    lastSavedHtmlRef.current = clean;
    latestHtmlRef.current = clean;
    if (editorRef.current) {
      editorRef.current.innerHTML = clean;
    }
    setPlainText(htmlToPlainText(clean));
    scanHeadings();
  }, [book.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  // Close menus on Esc & collapse fullscreen on Esc
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openMenu !== 'none') setOpenMenu('none');
        else if (linkOpen) setLinkOpen(false);
        else if (findOpen) setFindOpen(false);
        else if (expanded) setExpanded(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openMenu, linkOpen, findOpen, expanded]);

  const captureSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    const sel = window.getSelection();
    if (sel && savedRangeRef.current) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  };

  const exec = (cmd: string, value?: string) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    document.execCommand(cmd, false, value);
    scheduleSave(editorRef.current.innerHTML);
  };

  const insertHtmlAtCursor = (snippet: string) => {
    const el = editorRef.current;
    if (!el) return;
    restoreSelection();
    const ok = document.execCommand('insertHTML', false, sanitizeDocHtml(snippet));
    if (!ok) {
      el.innerHTML += sanitizeDocHtml(snippet);
    }
    scheduleSave(el.innerHTML);
    setOpenMenu('none');
  };

  const handleApplyBlock = (tag: string) => {
    setActiveBlock(tag);
    exec('formatBlock', tag);
  };

  const handleApplyFont = (val: string) => {
    setActiveFont(val);
    const map: Record<string, string> = {
      default: 'Heebo, Plus Jakarta Sans, system-ui, sans-serif',
      david: 'David Libre, David, Georgia, serif',
      'frank-ruhl': 'Frank Ruhl Libre, David Libre, serif',
      arial: 'Arial, Helvetica, sans-serif',
      times: 'Times New Roman, David Libre, serif',
      mono: 'JetBrains Mono, ui-monospace, monospace',
    };
    exec('fontName', map[val] || map.default);
  };

  const handleEditorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' && (target as HTMLInputElement).type === 'checkbox') {
      const cb = target as HTMLInputElement;
      if (cb.checked) cb.setAttribute('checked', 'checked');
      else cb.removeAttribute('checked');
      const row = cb.closest('[data-doc-check]');
      if (row) {
        row.classList.toggle('line-through', cb.checked);
        row.classList.toggle('opacity-60', cb.checked);
      }
      if (editorRef.current) scheduleSave(editorRef.current.innerHTML);
    }
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      setFindOpen(true);
    }
  };

  const handleInsertLink = (e: React.FormEvent) => {
    e.preventDefault();
    const url = linkUrl.trim();
    if (!url || !/^https?:\/\//i.test(url)) {
      pushToast(isHe ? 'יש להזין כתובת תקינה (https://...)' : 'Enter a valid http(s) URL', 'error');
      return;
    }
    const label = (linkLabel.trim() || url)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const safeUrl = url.replace(/"/g, '&quot;');
    insertHtmlAtCursor(`<a href="${safeUrl}" target="_blank" rel="noopener noreferrer" class="underline text-blue-500">${label}</a>&nbsp;`);
    setLinkOpen(false);
    setLinkUrl('https://');
    setLinkLabel('');
  };

  const handleImagePick = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 640;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        insertHtmlAtCursor(`<img src="${dataUrl}" alt="${file.name.replace(/"/g, '')}" class="max-w-full rounded-lg my-2" /><p><br></p>`);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleReplaceAll = () => {
    const el = editorRef.current;
    const q = findQuery.trim();
    if (!el || !q) return;
    const re = new RegExp(escapeRegex(q), 'gi');
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    let count = 0;
    while (node) {
      const val = node.nodeValue || '';
      const hits = val.match(re);
      if (hits) {
        count += hits.length;
        node.nodeValue = val.replace(re, replaceQuery);
      }
      node = walker.nextNode();
    }
    if (count > 0) {
      scheduleSave(el.innerHTML);
      pushToast(
        isHe ? `הוחלפו ${count} מופעים` : `Replaced ${count} occurrence(s)`,
        'success'
      );
    } else {
      pushToast(isHe ? 'לא נמצאו תוצאות' : 'No matches found', 'info');
    }
  };

  const handleFindNext = () => {
    const q = findQuery.trim();
    if (!q || !editorRef.current) return;
    const win = window as Window & { find?: (str: string) => boolean };
    if (typeof win.find === 'function') {
      editorRef.current.focus();
      win.find(q);
    }
  };

  const handleApplyTemplate = (templateId: string) => {
    const tpl = DOC_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl || !editorRef.current) return;
    const snippet = isHe ? tpl.htmlHe : tpl.htmlEn;
    if (!plainText.trim()) {
      editorRef.current.innerHTML = sanitizeDocHtml(snippet);
      scheduleSave(editorRef.current.innerHTML);
    } else {
      editorRef.current.innerHTML += `<hr />${sanitizeDocHtml(snippet)}`;
      scheduleSave(editorRef.current.innerHTML);
    }
    setOpenMenu('none');
    pushToast(
      isHe ? `התבנית "${tpl.labelHe}" נוספה` : `Inserted "${tpl.labelEn}"`,
      'success'
    );
  };

  const handleExport = (ext: 'docx' | 'pdf' | 'txt' | 'md' | 'html') => {
    const rawHtml = editorRef.current?.innerHTML ?? lastSavedHtmlRef.current ?? '';
    const text = htmlToPlainText(rawHtml);
    if (!text) {
      pushToast(isHe ? 'אין טקסט לייצוא' : 'Nothing to export yet', 'info');
      return;
    }
    const title = book.displayName || book.title;
    const safeName = title.replace(/[^\w\u0590-\u05FF-]+/g, '_');
    const dir = docDir === 'ltr' ? 'ltr' : 'rtl';
    if (ext === 'docx') {
      exportHtmlToDocxDownload({
        title,
        html: sanitizeDocHtml(rawHtml),
        isRtl: dir === 'rtl',
      });
    } else if (ext === 'pdf') {
      exportHtmlToPdfPrint({
        title,
        html: sanitizeDocHtml(rawHtml),
        isRtl: dir === 'rtl',
      });
    } else if (ext === 'html') {
      triggerTextDownload(
        `${safeName}-doc.html`,
        buildExportHtmlDocument(title, rawHtml, dir),
        'text/html;charset=utf-8'
      );
    } else if (ext === 'md') {
      triggerTextDownload(`${safeName}-notes.md`, `# ${title}\n\n${text}\n`);
    } else {
      triggerTextDownload(`${safeName}-notes.txt`, text);
    }
    setOpenMenu('none');
    if (ext === 'pdf') {
      pushToast(
        isHe ? 'פותח חלון הדפסה / שמירה כ-PDF...' : 'Opening print / Save as PDF dialog...',
        'info'
      );
    } else {
      pushToast(isHe ? `המסמך יוצא כ-.${ext}` : `Exported as .${ext}`, 'success');
    }
  };

  const handleCopyText = async () => {
    const text = htmlToPlainText(editorRef.current?.innerHTML ?? '');
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      pushToast(isHe ? 'הטקסט הועתק' : 'Copied document text', 'success');
    } catch {
      pushToast(isHe ? 'לא ניתן להעתיק' : 'Copy failed', 'error');
    }
    setOpenMenu('none');
  };

  const body = (
    <div
      data-testid={expanded ? 'docs-editor-fullscreen' : 'docs-editor-panel'}
      className={
        expanded
          ? 'fixed inset-0 z-[120] flex flex-col bg-[var(--bg-canvas)]/98 backdrop-blur-2xl'
          : 'flex-1 flex flex-col min-h-0 relative'
      }
    >
      {/* ═══ TOP ACTION BAR (Title in Fullscreen + Templates + Outline + Find + Expand) ═══ */}
      <div
        className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 border-b shrink-0 relative z-20"
        style={{
          borderColor: 'var(--border-hairline)',
          backgroundColor: expanded ? 'var(--bar-tint-bg)' : undefined,
        }}
      >
        <div className="flex items-center gap-1 min-w-0">
          {expanded && (
            <div className="flex items-center gap-1.5 pe-2 me-1 border-e border-[var(--border-hairline)] min-w-0">
              <FilePlus2 className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
              <span className="text-sm font-bold truncate max-w-[180px] sm:max-w-[280px]">
                {book.displayName || book.title}
              </span>
            </div>
          )}

          {/* Quick Page Citation Insert */}
          <button
            type="button"
            onClick={() =>
              insertHtmlAtCursor(
                ` <span style="display:inline-block;padding:0 6px;border-radius:6px;background:var(--accent-soft);color:var(--accent-primary);font-size:0.85em;font-weight:600;">${isHe ? `עמ' ${currentPage}` : `p. ${currentPage}`}</span> `
              )
            }
            className="inline-flex items-center gap-1 rounded-lg px-2 h-7 text-[11px] font-semibold cursor-pointer hover:bg-[var(--fill-hover)] whitespace-nowrap"
            style={{ color: 'var(--accent-primary)' }}
            title={isHe ? `הוסף הפניה לעמוד ${currentPage}` : `Insert citation for page ${currentPage}`}
          >
            <Plus className="w-3 h-3" />
            <span>{isHe ? `עמ' ${currentPage}` : `p. ${currentPage}`}</span>
          </button>

          {/* Templates */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'templates' ? 'none' : 'templates'))}
              className={`inline-flex items-center gap-1 rounded-lg px-2 h-7 text-[11px] font-semibold cursor-pointer hover:bg-[var(--fill-hover)] ${
                openMenu === 'templates' ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]' : ''
              }`}
              title={isHe ? 'תבניות מסמך' : 'Templates'}
              aria-label={isHe ? 'תבניות מסמך' : 'Templates'}
            >
              <LayoutTemplate className="w-3.5 h-3.5" />
              <span className={expanded ? 'inline' : 'hidden sm:inline'}>
                {isHe ? 'תבניות' : 'Templates'}
              </span>
            </button>
            {openMenu === 'templates' && (
              <div className="lg-popover absolute start-0 top-full mt-1.5 z-40 w-48 rounded-xl p-1.5 space-y-0.5 text-xs daf-anim-pop">
                {DOC_TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleApplyTemplate(t.id)}
                    className="w-full text-start px-2.5 py-1.5 rounded-lg hover:bg-[var(--fill-hover)] cursor-pointer font-medium"
                  >
                    {isHe ? t.labelHe : t.labelEn}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Insert Menu */}
          <div className="relative">
            <button
              type="button"
              onMouseDown={captureSelection}
              onClick={() => setOpenMenu((m) => (m === 'insert' ? 'none' : 'insert'))}
              className={`inline-flex items-center gap-1 rounded-lg px-2 h-7 text-[11px] font-semibold cursor-pointer hover:bg-[var(--fill-hover)] ${
                openMenu === 'insert' ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]' : ''
              }`}
              title={isHe ? 'הוספה' : 'Insert'}
              aria-label={isHe ? 'הוספה' : 'Insert'}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isHe ? 'הוספה' : 'Insert'}</span>
              <ChevronDown className="w-3 h-3 opacity-65" />
            </button>
            {openMenu === 'insert' && (
              <div className="lg-popover absolute start-0 top-full mt-1.5 z-40 w-52 rounded-xl p-1.5 space-y-0.5 text-xs daf-anim-pop">
                <button
                  type="button"
                  onClick={() => setOpenMenu('table')}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--fill-hover)] cursor-pointer"
                >
                  <Table2 className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>{isHe ? 'טבלה...' : 'Table...'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu('none');
                    setLinkOpen(true);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--fill-hover)] cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>{isHe ? 'קישור' : 'Link'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu('none');
                    imageInputRef.current?.click();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--fill-hover)] cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>{isHe ? 'תמונה' : 'Image'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => insertHtmlAtCursor(buildChecklistItemHtml(isHe ? 'משימה חדשה' : 'New task'))}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--fill-hover)] cursor-pointer"
                >
                  <CheckSquare className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>{isHe ? 'פריט צ׳קליסט' : 'Checklist item'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => insertHtmlAtCursor(buildCalloutHtml('info', isHe ? 'הערה מודגשת...' : 'Highlighted note...'))}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--fill-hover)] cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>{isHe ? 'תיבת הערה' : 'Callout box'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => insertHtmlAtCursor('<hr class="my-3 border-[var(--border-hairline)]" /><p><br></p>')}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--fill-hover)] cursor-pointer"
                >
                  <SeparatorHorizontal className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>{isHe ? 'קו מפריד' : 'Divider line'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertHtmlAtCursor(
                      `<blockquote><strong>${book.displayName || book.title} · ${isHe ? `עמ' ${currentPage}` : `p. ${currentPage}`}</strong></blockquote><p><br></p>`
                    )
                  }
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--fill-hover)] cursor-pointer"
                >
                  <Quote className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>{isHe ? `ציטוט מעמ' ${currentPage}` : `Cite p. ${currentPage}`}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertHtmlAtCursor(
                      `<span>${new Date().toLocaleString(isHe ? 'he-IL' : 'en-US')}</span>&nbsp;`
                    )
                  }
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--fill-hover)] cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>{isHe ? 'תאריך ושעה' : 'Date & time'}</span>
                </button>
              </div>
            )}

            {/* Table Grid Picker */}
            {openMenu === 'table' && (
              <div className="lg-popover absolute start-0 top-full mt-1.5 z-40 rounded-xl p-2.5 text-xs daf-anim-pop">
                <div className="text-[11px] font-semibold mb-1.5 text-center">
                  {tableHover.r} × {tableHover.c}
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {[1, 2, 3, 4, 5].map((r) =>
                    [1, 2, 3, 4, 5].map((c) => {
                      const active = r <= tableHover.r && c <= tableHover.c;
                      return (
                        <button
                          key={`${r}-${c}`}
                          type="button"
                          onMouseEnter={() => setTableHover({ r, c })}
                          onClick={() => insertHtmlAtCursor(buildTableHtml(r, c))}
                          aria-label={`${r}x${c}`}
                          className="w-5 h-5 rounded border cursor-pointer transition-colors"
                          style={{
                            borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                            backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                          }}
                        />
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setOutlineOpen((v) => !v)}
            aria-pressed={outlineOpen}
            title={isHe ? 'מתאר כותרות' : 'Document outline'}
            aria-label={isHe ? 'מתאר כותרות' : 'Document outline'}
            className={`w-7 h-7 flex items-center justify-center rounded-lg cursor-pointer hover:bg-[var(--fill-hover)] ${
              outlineOpen ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]' : ''
            }`}
          >
            <ListTree className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setFindOpen((v) => !v)}
            aria-pressed={findOpen}
            title={isHe ? 'חיפוש והחלפה (Ctrl+F)' : 'Find & Replace (Ctrl+F)'}
            aria-label={isHe ? 'חיפוש והחלפה' : 'Find & Replace'}
            className={`w-7 h-7 flex items-center justify-center rounded-lg cursor-pointer hover:bg-[var(--fill-hover)] ${
              findOpen ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]' : ''
            }`}
          >
            <Search className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-pressed={expanded}
            title={expanded ? (isHe ? 'כווץ חלונית' : 'Exit fullscreen') : (isHe ? 'הרחב למסך מלא' : 'Expand fullscreen')}
            aria-label={expanded ? (isHe ? 'כווץ חלונית' : 'Exit fullscreen') : (isHe ? 'הרחב למסך מלא' : 'Expand fullscreen')}
            className="w-7 h-7 flex items-center justify-center rounded-lg cursor-pointer hover:bg-[var(--fill-hover)] text-[var(--accent-primary)]"
          >
            {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>

        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleImagePick(f);
            e.target.value = '';
          }}
        />
      </div>

      {/* ═══ RICH FORMATTING TOOLBAR ═══ */}
      <div
        className={`flex items-center gap-0.5 px-2 py-1 border-b shrink-0 text-xs ${
          expanded ? 'flex-wrap py-1.5' : 'flex-nowrap overflow-x-auto no-scrollbar'
        }`}
        style={{
          borderColor: 'var(--border-hairline)',
          backgroundColor: expanded ? 'var(--bar-tint-bg)' : undefined,
        }}
      >
        {/* Undo / Redo */}
        <button
          type="button"
          onMouseDown={(e) => { e.preventDefault(); exec('undo'); }}
          title={isHe ? 'בטל (Ctrl+Z)' : 'Undo (Ctrl+Z)'}
          aria-label="Undo"
          className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-[var(--fill-hover)] cursor-pointer"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => { e.preventDefault(); exec('redo'); }}
          title={isHe ? 'בצע שוב (Ctrl+Y)' : 'Redo (Ctrl+Y)'}
          aria-label="Redo"
          className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-[var(--fill-hover)] cursor-pointer"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        {/* Block style */}
        <select
          aria-label={isHe ? 'סגנון פסקה' : 'Paragraph style'}
          value={activeBlock}
          onChange={(e) => handleApplyBlock(e.target.value)}
          className="glass-input h-7 px-1.5 text-[11px] font-medium rounded-md cursor-pointer mx-0.5"
        >
          <option value="p">{isHe ? 'רגיל' : 'Normal'}</option>
          <option value="h1">{isHe ? 'כותרת 1' : 'Heading 1'}</option>
          <option value="h2">{isHe ? 'כותרת 2' : 'Heading 2'}</option>
          <option value="h3">{isHe ? 'כותרת 3' : 'Heading 3'}</option>
          <option value="blockquote">{isHe ? 'ציטוט' : 'Quote'}</option>
          <option value="pre">{isHe ? 'קוד' : 'Code'}</option>
        </select>

        {/* Font family */}
        <select
          aria-label={isHe ? 'גופן' : 'Font family'}
          value={activeFont}
          onChange={(e) => handleApplyFont(e.target.value)}
          className="glass-input h-7 px-1.5 text-[11px] font-medium rounded-md cursor-pointer mx-0.5"
        >
          <option value="default">{isHe ? 'ברירת מחדל' : 'Sans'}</option>
          <option value="david">{isHe ? 'דוד (David)' : 'David Serif'}</option>
          <option value="frank-ruhl">{isHe ? 'פרנק ריהל' : 'Frank Ruhl'}</option>
          <option value="arial">Arial</option>
          <option value="times">Times</option>
          <option value="mono">Mono</option>
        </select>

        {/* Font size stepper */}
        <div className="inline-flex items-center rounded-md border border-[var(--border-hairline)] mx-0.5">
          <button
            type="button"
            onClick={() => setBaseFontSize((s) => Math.max(12, s - 1))}
            aria-label={isHe ? 'הקטן גופן' : 'Decrease font size'}
            className="w-6 h-6 flex items-center justify-center hover:bg-[var(--fill-hover)] cursor-pointer"
          >
            <Minus className="w-3 h-3" />
          </button>
          <span className="font-mono-num text-[10px] px-1 min-w-[24px] text-center">{baseFontSize}</span>
          <button
            type="button"
            onClick={() => setBaseFontSize((s) => Math.min(28, s + 1))}
            aria-label={isHe ? 'הגדל גופן' : 'Increase font size'}
            className="w-6 h-6 flex items-center justify-center hover:bg-[var(--fill-hover)] cursor-pointer"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>

        {/* Inline formatting */}
        {[
          { icon: Bold, title: 'Bold (Ctrl+B)', run: () => exec('bold') },
          { icon: Italic, title: 'Italic (Ctrl+I)', run: () => exec('italic') },
          { icon: Underline, title: 'Underline (Ctrl+U)', run: () => exec('underline') },
          { icon: Strikethrough, title: 'Strikethrough', run: () => exec('strikeThrough') },
          { icon: Subscript, title: 'Subscript', run: () => exec('subscript') },
          { icon: Superscript, title: 'Superscript', run: () => exec('superscript') },
        ].map(({ icon: Icon, title, run }) => (
          <button
            key={title}
            type="button"
            onMouseDown={(e) => { e.preventDefault(); run(); }}
            title={title}
            aria-label={title}
            className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-[var(--fill-hover)] cursor-pointer"
          >
            <Icon className="w-3.5 h-3.5" />
          </button>
        ))}

        {/* Text color & Highlight color via custom ColorPicker */}
        <div className="inline-flex items-center gap-1 mx-1" onMouseDown={captureSelection}>
          <ColorPicker
            value={textColor}
            onChange={(hex) => {
              setTextColor(hex);
              restoreSelection();
              exec('foreColor', hex);
            }}
            variant="swatch"
            size="sm"
            label={isHe ? 'צבע טקסט' : 'Text color'}
            title={isHe ? 'צבע טקסט' : 'Text color'}
            presets={DOC_TEXT_PRESETS}
          />
          <ColorPicker
            value={hiliteColor}
            onChange={(hex) => {
              setHiliteColor(hex);
              restoreSelection();
              exec('hiliteColor', hex);
            }}
            variant="swatch"
            size="sm"
            label={isHe ? 'צבע הדגשה' : 'Highlight color'}
            title={isHe ? 'צבע הדגשה' : 'Highlight color'}
            presets={DOC_HILITE_PRESETS.filter((h) => h !== 'transparent')}
          />
        </div>

        {/* Headings, Lists, Alignment, Direction */}
        {[
          { icon: Heading1, title: isHe ? 'כותרת' : 'Heading 1', run: () => handleApplyBlock('h1') },
          { icon: List, title: isHe ? 'תבליטים' : 'Bullet List', run: () => exec('insertUnorderedList') },
          { icon: ListOrdered, title: isHe ? 'ממוספרת' : 'Numbered List', run: () => exec('insertOrderedList') },
          { icon: IndentDecrease, title: isHe ? 'הקטן הזחה' : 'Outdent', run: () => exec('outdent') },
          { icon: IndentIncrease, title: isHe ? 'הגדל הזחה' : 'Indent', run: () => exec('indent') },
          { icon: AlignRight, title: 'Align Right', run: () => exec('justifyRight') },
          { icon: AlignCenter, title: 'Align Center', run: () => exec('justifyCenter') },
          { icon: AlignLeft, title: 'Align Left', run: () => exec('justifyLeft') },
          { icon: AlignJustify, title: 'Justify', run: () => exec('justifyFull') },
          { icon: RemoveFormatting, title: isHe ? 'נקה עיצוב' : 'Clear Formatting', run: () => exec('removeFormat') },
        ].map(({ icon: Icon, title, run }) => (
          <button
            key={title}
            type="button"
            onMouseDown={(e) => { e.preventDefault(); run(); }}
            title={title}
            aria-label={title}
            className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-[var(--fill-hover)] cursor-pointer"
          >
            <Icon className="w-3.5 h-3.5" />
          </button>
        ))}

        {/* Direction toggle RTL / LTR */}
        <button
          type="button"
          onClick={() => setDocDir((d) => (d === 'rtl' ? 'ltr' : 'rtl'))}
          title={isHe ? 'כיוון כתיבה (RTL / LTR)' : 'Text direction (RTL / LTR)'}
          className="px-1.5 h-6.5 rounded-md border border-[var(--border-hairline)] text-[10px] font-bold uppercase cursor-pointer hover:bg-[var(--fill-hover)]"
        >
          {docDir === 'ltr' ? 'LTR' : 'RTL'}
        </button>
      </div>

      {/* ═══ INLINE FIND & REPLACE BAR ═══ */}
      {findOpen && (
        <div
          className="flex flex-wrap items-center gap-1.5 px-2.5 py-2 border-b text-xs shrink-0 daf-anim-fade"
          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}
        >
          <input
            type="text"
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            placeholder={isHe ? 'חפש במסמך...' : 'Find in document...'}
            aria-label={isHe ? 'חפש במסמך' : 'Find in document'}
            className="glass-input h-7 px-2 text-xs w-36 flex-1 min-w-[110px]"
          />
          <span className="font-mono-num text-[11px] opacity-75 min-w-[32px] text-center">
            {findQuery.trim() ? findMatches : 0}
          </span>
          <button
            type="button"
            onClick={handleFindNext}
            className="glass-tile rounded-md px-2 h-7 text-[11px] font-semibold cursor-pointer"
          >
            {isHe ? 'הבא' : 'Next'}
          </button>
          <input
            type="text"
            value={replaceQuery}
            onChange={(e) => setReplaceQuery(e.target.value)}
            placeholder={isHe ? 'החלף ב-...' : 'Replace with...'}
            aria-label={isHe ? 'החלף ב' : 'Replace with'}
            className="glass-input h-7 px-2 text-xs w-36 flex-1 min-w-[110px]"
          />
          <button
            type="button"
            onClick={handleReplaceAll}
            className="inline-flex items-center gap-1 rounded-md px-2.5 h-7 text-[11px] font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
          >
            <Replace className="w-3 h-3" />
            <span>{isHe ? 'החלף הכל' : 'Replace all'}</span>
          </button>
          <button
            type="button"
            onClick={() => setFindOpen(false)}
            aria-label={isHe ? 'סגור חיפוש' : 'Close find'}
            className="w-6 h-6 flex items-center justify-center rounded-md hover:bg-[var(--fill-hover)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ═══ INLINE INSERT LINK BAR ═══ */}
      {linkOpen && (
        <form
          onSubmit={handleInsertLink}
          className="flex flex-wrap items-center gap-1.5 px-2.5 py-2 border-b text-xs shrink-0 daf-anim-fade"
          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}
        >
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://example.com"
            className="glass-input h-7 px-2 text-xs flex-1 min-w-[130px]"
            required
          />
          <input
            type="text"
            value={linkLabel}
            onChange={(e) => setLinkLabel(e.target.value)}
            placeholder={isHe ? 'טקסט קישור' : 'Link label'}
            className="glass-input h-7 px-2 text-xs w-32"
          />
          <button
            type="submit"
            className="rounded-md px-2.5 h-7 text-[11px] font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
          >
            {isHe ? 'הוסף' : 'Insert'}
          </button>
          <button
            type="button"
            onClick={() => setLinkOpen(false)}
            className="w-6 h-6 flex items-center justify-center rounded-md hover:bg-[var(--fill-hover)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </form>
      )}

      {/* ═══ MAIN WORKSPACE (Optional Outline + Paper Document Sheet) ═══ */}
      <div className={`flex-1 flex ${expanded ? 'flex-row' : 'flex-col'} min-h-0 overflow-hidden`}>
        {outlineOpen && (
          <aside
            className={
              expanded
                ? 'w-56 shrink-0 border-e p-3.5 overflow-y-auto text-xs space-y-1'
                : 'w-full max-h-36 shrink-0 border-b p-2 overflow-y-auto text-xs space-y-0.5'
            }
            style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}
          >
            <div className="text-[11px] font-bold opacity-75 mb-1 px-1">
              {isHe ? 'מתאר מסמך' : 'Outline'}
            </div>
            {headings.length === 0 ? (
              <p className="text-[11px] opacity-60 px-1">
                {isHe ? 'הוסף כותרות (H1–H3) כדי לראות מתאר' : 'Add headings (H1–H3) to build an outline'}
              </p>
            ) : (
              headings.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    const node = editorRef.current?.querySelector(`[data-doc-hid="${h.id}"]`);
                    node?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                  className="w-full text-start rounded-md px-1.5 py-1 hover:bg-[var(--fill-hover)] truncate cursor-pointer"
                  style={{
                    paddingInlineStart: `${(h.level - 1) * 10 + 6}px`,
                    fontWeight: h.level === 1 ? 700 : h.level === 2 ? 600 : 400,
                  }}
                >
                  {h.text}
                </button>
              ))
            )}
          </aside>
        )}

        <div className={`flex-1 overflow-y-auto overflow-x-auto ${expanded ? 'p-5 sm:p-10' : 'p-3'}`}>
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            dir={docDir}
            role="textbox"
            aria-multiline="true"
            aria-label={isHe ? 'מסמך הערות' : 'Notes document'}
            data-testid="docs-editor-surface"
            data-placeholder={
              isHe
                ? 'כתוב סיכומים, הערות, טבלאות וצ׳קליסטים... (נשמר אוטומטית)'
                : 'Write summaries, tables, checklists, and study notes... (auto-saved)'
            }
            onClick={handleEditorClick}
            onKeyDown={handleEditorKeyDown}
            onInput={(e) => scheduleSave(e.currentTarget.innerHTML)}
            onBlur={(e) => {
              captureSelection();
              scheduleSave(e.currentTarget.innerHTML);
            }}
            className={`${
              expanded ? 'max-w-[820px] mx-auto min-h-[78vh] px-6 sm:px-14 py-8 sm:py-12 shadow-2xl' : 'min-h-full p-3.5'
            } rounded-xl border leading-relaxed break-words focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)] [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mb-2 [&_h1]:mt-3 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:mb-1.5 [&_h2]:mt-3 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:mb-1 [&_h3]:mt-2 [&_ul]:list-disc [&_ul]:ps-5 [&_ol]:list-decimal [&_ol]:ps-5 [&_li]:my-0.5 [&_blockquote]:border-s-4 [&_blockquote]:border-[var(--accent-primary)] [&_blockquote]:ps-3 [&_blockquote]:py-1 [&_blockquote]:my-2 [&_blockquote]:bg-[var(--accent-soft)]/40 [&_blockquote]:rounded-e-md [&_pre]:font-mono [&_pre]:text-xs [&_pre]:p-3 [&_pre]:rounded-lg [&_pre]:bg-black/25 [&_pre]:overflow-x-auto [&_table]:w-full [&_table]:table-fixed [&_table]:border-collapse [&_table]:my-3 [&_th]:border [&_th]:border-[var(--border-hairline)] [&_th]:bg-[var(--fill-tertiary)] [&_th]:p-1.5 [&_th]:font-bold [&_th]:break-words [&_td]:border [&_td]:border-[var(--border-hairline)] [&_td]:p-1.5 [&_td]:break-words [&_.docs-callout]:rounded-lg [&_.docs-callout]:p-2.5 [&_.docs-callout]:my-2 [&_.docs-callout]:border-s-4 [&_.docs-callout]:border-[var(--accent-primary)] [&_.docs-callout]:bg-[var(--accent-soft)] [&_.docs-callout-tip]:border-emerald-500 [&_.docs-callout-tip]:bg-emerald-500/12 [&_.docs-callout-warning]:border-amber-500 [&_.docs-callout-warning]:bg-amber-500/12 [&_.docs-check-row]:flex [&_.docs-check-row]:items-center [&_.docs-check-row]:gap-2 [&_.docs-check-row]:my-1 empty:before:content-[attr(data-placeholder)] empty:before:text-[var(--text-muted)]`}
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
              fontSize: `${baseFontSize}px`,
            }}
          />
        </div>
      </div>

      {/* ═══ STATUS FOOTER: Stats + Auto-Save + Export Menu ═══ */}
      <div
        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 border-t text-[11px] shrink-0 ${
          expanded ? 'flex-wrap px-3 py-2' : 'flex-nowrap overflow-x-auto no-scrollbar'
        }`}
        style={{
          borderColor: 'var(--border-hairline)',
          color: 'var(--text-muted)',
          backgroundColor: expanded ? 'var(--bar-tint-bg)' : undefined,
        }}
      >
        <div className="flex flex-nowrap items-center gap-1.5 font-mono-num tabular-nums shrink-0 whitespace-nowrap">
          <span>{isHe ? `${stats.words} מילים` : `${stats.words} words`}</span>
          <span>·</span>
          <span>{isHe ? `${stats.chars} תווים` : `${stats.chars} chars`}</span>
          <button
            type="button"
            data-testid="docs-word-goal-btn"
            onClick={() => {
              setWordGoalDraft(String(wordGoal > 0 ? wordGoal : 500));
              setOpenMenu((m) => (m === 'wordGoal' ? 'none' : 'wordGoal'));
            }}
            className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 cursor-pointer border border-[var(--border-hairline)] hover:bg-[var(--fill-hover)]"
            title={isHe ? 'הגדרת יעד מילים מותאם' : 'Set custom word goal'}
          >
            <span>
              {wordGoal > 0
                ? `${Math.min(100, Math.round((stats.words / wordGoal) * 100))}% / ${wordGoal}`
                : isHe
                  ? 'יעד מילים'
                  : 'Goal'}
            </span>
          </button>
          {wordGoal > 0 && (
            <span className="inline-block w-14 h-1.5 rounded-full overflow-hidden bg-[var(--fill-tertiary)]">
              <span
                className="block h-full rounded-full transition-all"
                style={{
                  width: `${Math.min(100, (stats.words / wordGoal) * 100)}%`,
                  backgroundColor: stats.words >= wordGoal ? '#10b981' : 'var(--accent-primary)',
                }}
              />
            </span>
          )}
          {expanded && (
            <>
              <span>·</span>
              <span>{isHe ? `${stats.paragraphs} פסקאות` : `${stats.paragraphs} paras`}</span>
              {stats.readingMinutes > 0 && (
                <>
                  <span>·</span>
                  <span>{isHe ? `~${stats.readingMinutes} דק׳` : `~${stats.readingMinutes}m`}</span>
                </>
              )}
            </>
          )}
          {saveState !== 'idle' && (
            <span className="text-emerald-500 font-semibold">
              {saveState === 'saving'
                ? isHe ? 'שומר...' : 'Saving...'
                : isHe ? 'נשמר' : 'Saved'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 relative">
          {onClose && !expanded && (
            <button
              type="button"
              onClick={onClose}
              title={isHe ? 'סגירה' : 'Close'}
              aria-label={isHe ? 'סגירה' : 'Close'}
              className="w-6.5 h-6.5 rounded-md border border-[var(--border-hairline)] flex items-center justify-center cursor-pointer hover:bg-[var(--fill-hover)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              <X className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCopyText()}
            title={isHe ? 'העתק טקסט' : 'Copy text'}
            aria-label={isHe ? 'העתק טקסט' : 'Copy text'}
            className="w-6.5 h-6.5 rounded-md border border-[var(--border-hairline)] flex items-center justify-center cursor-pointer hover:bg-[var(--fill-hover)]"
            style={{ color: 'var(--text-primary)' }}
          >
            <Copy className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            title={isHe ? 'ייצוא / הדפסה כ-PDF' : 'Export / Print PDF'}
            aria-label={isHe ? 'הדפסה כ-PDF' : 'Print PDF'}
            className="w-6.5 h-6.5 rounded-md border border-[var(--border-hairline)] flex items-center justify-center cursor-pointer hover:bg-[var(--fill-hover)]"
            style={{ color: 'var(--text-primary)' }}
          >
            <Printer className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'export' ? 'none' : 'export'))}
            data-testid="docs-export-btn"
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] px-2 h-6.5 font-semibold cursor-pointer hover:bg-[var(--fill-hover)]"
            style={{ color: 'var(--text-primary)' }}
          >
            <Download className="w-3 h-3" />
            <span>{isHe ? 'ייצוא' : 'Export'}</span>
          </button>
        </div>
      </div>

      {/* Word Goal Custom Popover */}
      {openMenu === 'wordGoal' && (
        <div
          data-testid="docs-word-goal-popover"
          className="lg-popover absolute start-2.5 bottom-10 z-50 w-60 rounded-xl p-3 space-y-2.5 text-xs daf-anim-pop"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold">{isHe ? 'יעד מילים מותאם' : 'Custom Word Goal'}</span>
            <button
              type="button"
              onClick={() => setOpenMenu('none')}
              className="w-5 h-5 flex items-center justify-center rounded hover:bg-[var(--fill-hover)] cursor-pointer"
              aria-label={isHe ? 'סגירה' : 'Close'}
            >
              <X className="w-3 h-3" />
            </button>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = Math.round(Number(wordGoalDraft));
              if (!Number.isFinite(parsed) || parsed <= 0) {
                setWordGoal(0);
              } else {
                setWordGoal(Math.min(50000, Math.max(1, parsed)));
              }
              setOpenMenu('none');
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="number"
              min={0}
              max={50000}
              step={10}
              value={wordGoalDraft}
              onChange={(e) => setWordGoalDraft(e.target.value)}
              data-testid="docs-word-goal-input"
              placeholder={isHe ? 'לדוגמה: 750' : 'e.g. 750'}
              className="glass-input flex-1 h-8 px-2 text-xs font-mono-num"
              autoFocus
            />
            <button
              type="submit"
              data-testid="docs-word-goal-apply"
              className="rounded-md px-2.5 h-8 font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
            >
              {isHe ? 'שמירה' : 'Set'}
            </button>
          </form>
          <div className="flex flex-wrap gap-1">
            {[0, 250, 500, 1000, 1500, 2500].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setWordGoal(preset);
                  setWordGoalDraft(String(preset || 500));
                  setOpenMenu('none');
                }}
                className="px-2 py-0.5 rounded-md border text-[11px] font-mono-num cursor-pointer hover:bg-[var(--fill-hover)]"
                style={{
                  borderColor: wordGoal === preset ? 'var(--accent-primary)' : 'var(--border-hairline)',
                  color: wordGoal === preset ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                {preset === 0 ? (isHe ? 'ללא' : 'Off') : preset}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Export Popover rendered outside overflow-x-auto footer so it is never clipped */}
      {openMenu === 'export' && (
        <div className="lg-popover absolute end-2.5 bottom-10 z-50 w-44 rounded-xl p-1.5 space-y-0.5 text-xs daf-anim-pop">
          <button
            type="button"
            onClick={() => handleExport('docx')}
            data-testid="docs-export-docx"
            className="w-full text-start px-2.5 py-1.5 rounded-lg hover:bg-[var(--fill-hover)] cursor-pointer font-semibold"
          >
            .docx (Word)
          </button>
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            data-testid="docs-export-pdf"
            className="w-full text-start px-2.5 py-1.5 rounded-lg hover:bg-[var(--fill-hover)] cursor-pointer font-semibold"
          >
            .pdf ({isHe ? 'שמירה / הדפסה' : 'Print / Save'})
          </button>
          <div className="my-1 border-t border-[var(--border-hairline)]" />
          <button
            type="button"
            onClick={() => handleExport('html')}
            className="w-full text-start px-2.5 py-1.5 rounded-lg hover:bg-[var(--fill-hover)] cursor-pointer font-medium"
          >
            .html ({isHe ? 'מסמך עשיר' : 'Rich Doc'})
          </button>
          <button
            type="button"
            onClick={() => handleExport('md')}
            className="w-full text-start px-2.5 py-1.5 rounded-lg hover:bg-[var(--fill-hover)] cursor-pointer font-medium"
          >
            .md (Markdown)
          </button>
          <button
            type="button"
            onClick={() => handleExport('txt')}
            className="w-full text-start px-2.5 py-1.5 rounded-lg hover:bg-[var(--fill-hover)] cursor-pointer font-medium"
          >
            .txt ({isHe ? 'טקסט נקי' : 'Plain text'})
          </button>
        </div>
      )}
    </div>
  );

  if (expanded && typeof document !== 'undefined') {
    return createPortal(body, document.body);
  }
  return body;
};
