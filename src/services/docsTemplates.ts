export interface DocTemplate {
  id: string;
  labelHe: string;
  labelEn: string;
  htmlHe: string;
  htmlEn: string;
}

export interface DocStats {
  words: number;
  chars: number;
  paragraphs: number;
  readingMinutes: number;
}

export interface DocHeadingItem {
  id: string;
  level: 1 | 2 | 3;
  text: string;
}

export function computeDocStats(plainText: string): DocStats {
  const normalized = plainText.replace(/\u00A0/g, ' ').trim();
  if (!normalized) {
    return { words: 0, chars: 0, paragraphs: 0, readingMinutes: 0 };
  }
  const words = normalized.split(/\s+/).filter(Boolean).length;
  const chars = normalized.length;
  const paragraphs = normalized
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean).length;
  const readingMinutes = Math.max(1, Math.ceil(words / 200));
  return { words, chars, paragraphs: Math.max(1, paragraphs), readingMinutes };
}

export interface BuildTableOptions {
  includeHeader?: boolean;
}

export function buildTableHtml(
  rows: number,
  cols: number,
  options: BuildTableOptions = {}
): string {
  const includeHeader = options.includeHeader !== false;
  const r = Math.max(1, Math.min(12, Math.round(rows)));
  const c = Math.max(1, Math.min(8, Math.round(cols)));
  const headHtml = includeHeader
    ? `<thead><tr>${Array.from({ length: c }, (_, i) => `<th>${i + 1}</th>`).join('')}</tr></thead>`
    : '';
  const bodyCount = includeHeader ? Math.max(0, r - 1) : r;
  const bodyRows = Array.from(
    { length: bodyCount },
    () => `<tr>${Array.from({ length: c }, () => '<td>&nbsp;</td>').join('')}</tr>`
  ).join('');
  return `<div class="docs-table-wrap"><table>${headHtml}<tbody>${bodyRows}</tbody></table></div><p><br></p>`;
}

export function buildCodeBlockHtml(code = ''): string {
  const safe = code
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return `<pre><code>${safe || '// code...'}</code></pre><p><br></p>`;
}

export function buildPageBreakHtml(): string {
  return `<div data-doc-pagebreak="1" class="docs-page-break" contenteditable="false"></div><p><br></p>`;
}

export function computeNextFootnoteNumber(html: string): number {
  const matches = html.matchAll(/data-doc-footnote="(\d+)"/g);
  let max = 0;
  for (const m of matches) {
    const n = Number(m[1]);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return max + 1;
}

export function buildFootnoteMarkerHtml(num: number): string {
  const n = Math.max(1, Math.round(num));
  return `<sup data-doc-footnote="${n}" class="docs-fn-ref">[${n}]</sup>&nbsp;`;
}

export function buildFootnoteNoteHtml(num: number, text: string): string {
  const n = Math.max(1, Math.round(num));
  const safe = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return `<p class="docs-fn-item" data-doc-footnote-note="${n}"><strong>[${n}]</strong> ${safe}</p>`;
}

export type TextCaseMode = 'upper' | 'lower' | 'title';

export function transformTextCase(text: string, mode: TextCaseMode): string {
  if (mode === 'upper') return text.toUpperCase();
  if (mode === 'lower') return text.toLowerCase();
  return text.replace(/\S+/g, (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());
}

export type DocPaperTone = 'default' | 'white' | 'cream' | 'sepia' | 'night';

export interface DocPaperStyle {
  id: DocPaperTone;
  labelHe: string;
  labelEn: string;
  bg?: string;
  fg?: string;
  border?: string;
  swatch: string;
}

export const DOC_PAPER_STYLES: DocPaperStyle[] = [
  { id: 'default', labelHe: 'ערכת נושא', labelEn: 'Theme', swatch: 'var(--bg-surface)' },
  { id: 'white', labelHe: 'לבן', labelEn: 'White', bg: '#FFFFFF', fg: '#0F172A', border: '#CBD5E1', swatch: '#FFFFFF' },
  { id: 'cream', labelHe: 'שמנת', labelEn: 'Cream', bg: '#FBF7EE', fg: '#1F2937', border: '#E5DAC3', swatch: '#FBF7EE' },
  { id: 'sepia', labelHe: 'ספיה', labelEn: 'Sepia', bg: '#F4E8D1', fg: '#3E2E1D', border: '#D8C39E', swatch: '#F4E8D1' },
  { id: 'night', labelHe: 'לילה', labelEn: 'Night', bg: '#0F172A', fg: '#F1F5F9', border: '#334155', swatch: '#0F172A' },
];

export const DOC_SPECIAL_SYMBOLS: string[] = [
  '±', '≠', '≤', '≥', '×', '÷',
  '√', 'π', 'α', 'β', 'θ', 'λ',
  'Δ', 'Σ', '∞', '→', '↔', '⇒',
  '∈', '∉', '∪', '∩', '°', '₪',
  '$', '€', '©', '™', '—', '…',
];

export function buildCalloutHtml(
  kind: 'info' | 'tip' | 'warning',
  text: string
): string {
  const safe = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const icon = kind === 'tip' ? '💡' : kind === 'warning' ? '⚠️' : '📌';
  return `<div data-doc-callout="${kind}" class="docs-callout docs-callout-${kind}"><strong>${icon}</strong> ${safe}</div><p><br></p>`;
}

export function buildChecklistItemHtml(text = ''): string {
  const safe = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return `<div data-doc-check="1" class="docs-check-row"><input type="checkbox" class="docs-check-input" /> <span>${safe || '&nbsp;'}</span></div>`;
}

export function escapeRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function countTextOccurrences(haystack: string, needle: string): number {
  const q = needle.trim();
  if (!q || !haystack) return 0;
  const re = new RegExp(escapeRegex(q), 'gi');
  return (haystack.match(re) || []).length;
}

export const DOC_TEMPLATES: DocTemplate[] = [
  {
    id: 'study-summary',
    labelHe: 'סיכום פרק',
    labelEn: 'Study Summary',
    htmlHe: `<h1>סיכום פרק</h1><p><strong>תאריך:</strong> ${new Date().toLocaleDateString('he-IL')}</p><h2>נקודות מרכזיות</h2><ul><li>נקודה ראשונה</li><li>נקודה שנייה</li><li>נקודה שלישית</li></ul><h2>הגדרות ומושגים</h2>${buildTableHtml(3, 2)}<h2>שאלות לחזרה</h2>${buildChecklistItemHtml('לחזור על הדוגמאות בעמוד הראשי')}${buildChecklistItemHtml('לפתור תרגיל מסכם')}`,
    htmlEn: `<h1>Chapter Summary</h1><p><strong>Date:</strong> ${new Date().toLocaleDateString('en-US')}</p><h2>Key Takeaways</h2><ul><li>First takeaway</li><li>Second takeaway</li><li>Third takeaway</li></ul><h2>Key Terms</h2>${buildTableHtml(3, 2)}<h2>Review Checklist</h2>${buildChecklistItemHtml('Review worked examples')}${buildChecklistItemHtml('Complete practice questions')}`,
  },
  {
    id: 'lecture-notes',
    labelHe: 'סיכום שיעור',
    labelEn: 'Lecture Notes',
    htmlHe: `<h1>סיכום שיעור</h1><p><strong>נושא:</strong> &nbsp; | &nbsp; <strong>מרצה:</strong> &nbsp;</p><h2>עיקרי הדברים</h2><ul><li>רעיון מרכזי 1</li><li>רעיון מרכזי 2</li></ul>${buildCalloutHtml('info', 'הגדרה חשובה או נוסחה שצריך לזכור למבחן')}<h2>דוגמאות ותרגילים</h2><p>&nbsp;</p>`,
    htmlEn: `<h1>Lecture Notes</h1><p><strong>Topic:</strong> &nbsp; | &nbsp; <strong>Instructor:</strong> &nbsp;</p><h2>Main Ideas</h2><ul><li>Core idea 1</li><li>Core idea 2</li></ul>${buildCalloutHtml('info', 'Important formula or definition to remember')}<h2>Examples</h2><p>&nbsp;</p>`,
  },
  {
    id: 'cornell',
    labelHe: 'שיטת קורנל',
    labelEn: 'Cornell Notes',
    htmlHe: `<h1>דף קורנל</h1><table><thead><tr><th>שאלות / רמזים</th><th>הערות מפורטות</th></tr></thead><tbody><tr><td>שאלה מרכזית 1</td><td>הסבר ופירוט מלא</td></tr><tr><td>שאלה מרכזית 2</td><td>דוגמה או הוכחה</td></tr></tbody></table><h2>סיכום בתחתית העמוד</h2><blockquote>כתוב סיכום קצר של 2–3 משפטים במילים שלך.</blockquote>`,
    htmlEn: `<h1>Cornell Notes</h1><table><thead><tr><th>Cues / Questions</th><th>Detailed Notes</th></tr></thead><tbody><tr><td>Key question 1</td><td>Full explanation and details</td></tr><tr><td>Key question 2</td><td>Example or proof</td></tr></tbody></table><h2>Summary</h2><blockquote>Write a 2–3 sentence summary in your own words.</blockquote>`,
  },
  {
    id: 'essay-outline',
    labelHe: 'שלד לעבודה / חיבור',
    labelEn: 'Essay Outline',
    htmlHe: `<h1>כותרת העבודה</h1><h2>פתיחה</h2><p>רקע כללי וטענה מרכזית (תזה).</p><h2>גוף העבודה</h2><h3>טיעון ראשון</h3><p>ראיה והסבר.</p><h3>טיעון שני</h3><p>ראיה והסבר.</p><h2>סיכום ומסקנות</h2><p>סיכום הנקודות המרכזיות ומבט לעתיד.</p>`,
    htmlEn: `<h1>Essay Title</h1><h2>Introduction</h2><p>Context and central thesis statement.</p><h2>Body Paragraphs</h2><h3>Argument 1</h3><p>Evidence and analysis.</p><h3>Argument 2</h3><p>Evidence and analysis.</p><h2>Conclusion</h2><p>Restate thesis and key implications.</p>`,
  },
  {
    id: 'meeting-notes',
    labelHe: 'סיכום פגישה',
    labelEn: 'Meeting Notes',
    htmlHe: `<h1>סיכום פגישה</h1><p><strong>תאריך:</strong> ${new Date().toLocaleDateString('he-IL')} &nbsp;|&nbsp; <strong>משתתפים:</strong> &nbsp;</p><h2>נושאים שנדונו</h2><ul><li>נושא 1</li><li>נושא 2</li></ul><h2>החלטות</h2>${buildCalloutHtml('tip', 'להכניס כאן החלטות עיקריות שנקבעו')}<h2>משימות לביצוע</h2>${buildChecklistItemHtml('משימה 1 — אחראי ותאריך יעד')}${buildChecklistItemHtml('משימה 2 — אחראי ותאריך יעד')}`,
    htmlEn: `<h1>Meeting Notes</h1><p><strong>Date:</strong> ${new Date().toLocaleDateString('en-US')} &nbsp;|&nbsp; <strong>Attendees:</strong> &nbsp;</p><h2>Agenda</h2><ul><li>Topic 1</li><li>Topic 2</li></ul><h2>Decisions</h2>${buildCalloutHtml('tip', 'Record key decisions here')}<h2>Action Items</h2>${buildChecklistItemHtml('Task 1 — owner & due date')}${buildChecklistItemHtml('Task 2 — owner & due date')}`,
  },
  {
    id: 'exam-prep',
    labelHe: 'דף הכנה למבחן',
    labelEn: 'Exam Prep Sheet',
    htmlHe: `<h1>דף הכנה למבחן</h1><p><strong>מקצוע:</strong> &nbsp;|&nbsp; <strong>תאריך המבחן:</strong> &nbsp;</p><h2>נושאים למבחן</h2>${buildChecklistItemHtml('נושא 1 — שליטה מלאה')}${buildChecklistItemHtml('נושא 2 — דורש חזרה')}${buildChecklistItemHtml('נושא 3 — תרגול נוסף')}<h2>נוסחאות ומשפטים מרכזיים</h2>${buildTableHtml(4, 2)}${buildCalloutHtml('warning', 'טעויות נפוצות שכדאי להימנע מהן במבחן')}<h2>תרגולי מפתח</h2><p>&nbsp;</p>`,
    htmlEn: `<h1>Exam Prep Sheet</h1><p><strong>Subject:</strong> &nbsp;|&nbsp; <strong>Exam Date:</strong> &nbsp;</p><h2>Topics Checklist</h2>${buildChecklistItemHtml('Topic 1 — mastered')}${buildChecklistItemHtml('Topic 2 — needs review')}${buildChecklistItemHtml('Topic 3 — extra practice')}<h2>Key Formulas & Theorems</h2>${buildTableHtml(4, 2)}${buildCalloutHtml('warning', 'Common mistakes to watch out for on the exam')}<h2>Practice Problems</h2><p>&nbsp;</p>`,
  },
  {
    id: 'lab-report',
    labelHe: 'דוח מעבדה',
    labelEn: 'Lab Report',
    htmlHe: `<h1>דוח מעבדה</h1><p><strong>מטרת הניסוי:</strong> &nbsp;</p><h2>השערה</h2><p>&nbsp;</p><h2>ציוד וחומרים</h2><ul><li>פריט 1</li><li>פריט 2</li></ul><h2>מהלך הניסוי</h2><ol><li>שלב 1</li><li>שלב 2</li></ol><h2>תוצאות ומדידות</h2>${buildTableHtml(4, 3)}<h2>מסקנות ודיון</h2>${buildCalloutHtml('info', 'גורמי שגיאה אפשריים ושיפורים מוצעים')}`,
    htmlEn: `<h1>Lab Report</h1><p><strong>Objective:</strong> &nbsp;</p><h2>Hypothesis</h2><p>&nbsp;</p><h2>Materials & Equipment</h2><ul><li>Item 1</li><li>Item 2</li></ul><h2>Procedure</h2><ol><li>Step 1</li><li>Step 2</li></ol><h2>Data & Results</h2>${buildTableHtml(4, 3)}<h2>Conclusion & Discussion</h2>${buildCalloutHtml('info', 'Sources of error and suggested improvements')}`,
  },
  {
    id: 'vocabulary-list',
    labelHe: 'רשימת מושגים ואוצר מילים',
    labelEn: 'Vocabulary & Terms',
    htmlHe: `<h1>רשימת מושגים ואוצר מילים</h1><p><strong>יחידה / פרק:</strong> &nbsp;</p><table><thead><tr><th>מושג / מילה</th><th>הגדרה / תרגום</th><th>דוגמה בשימוש</th></tr></thead><tbody><tr><td>מושג 1</td><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>מושג 2</td><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>מושג 3</td><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table>${buildCalloutHtml('tip', 'סמנו מושגים קשים וחזרו עליהם לפני המבחן')}`,
    htmlEn: `<h1>Vocabulary & Terms</h1><p><strong>Unit / Chapter:</strong> &nbsp;</p><table><thead><tr><th>Term / Word</th><th>Definition / Translation</th><th>Example Sentence</th></tr></thead><tbody><tr><td>Term 1</td><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>Term 2</td><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>Term 3</td><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table>${buildCalloutHtml('tip', 'Flag tricky terms to review before your test')}`,
  },
  {
    id: 'problem-set',
    labelHe: 'תרגילים והוכחות',
    labelEn: 'Problem Set & Proofs',
    htmlHe: `<h1>דף תרגילים והוכחות</h1><h2>תרגיל 1</h2><p><strong>נתון:</strong> &nbsp;</p><p><strong>צריך להוכיח / למצוא:</strong> &nbsp;</p><h3>פתרון</h3><ol><li>שלב ראשון</li><li>שלב שני</li></ol>${buildCalloutHtml('tip', 'בדיקת היגיון / יחידות בסיום הפתרון')}<h2>תרגיל 2</h2><p><strong>נתון:</strong> &nbsp;</p><h3>פתרון</h3><p>&nbsp;</p>`,
    htmlEn: `<h1>Problem Set & Proofs</h1><h2>Problem 1</h2><p><strong>Given:</strong> &nbsp;</p><p><strong>Find / Prove:</strong> &nbsp;</p><h3>Solution</h3><ol><li>Step 1</li><li>Step 2</li></ol>${buildCalloutHtml('tip', 'Sanity check units and boundary cases')}<h2>Problem 2</h2><p><strong>Given:</strong> &nbsp;</p><h3>Solution</h3><p>&nbsp;</p>`,
  },
  {
    id: 'research-brief',
    labelHe: 'תקציר מחקר',
    labelEn: 'Research Brief',
    htmlHe: `<h1>תקציר מחקר</h1><p><strong>שאלת מחקר:</strong> &nbsp;</p><h2>רקע ותקציר</h2><p>&nbsp;</p><h2>ממצאים עיקריים</h2><ul><li>ממצא 1</li><li>ממצא 2</li></ul><h2>מקורות וביבליוגרפיה</h2><ol><li>מקור 1</li><li>מקור 2</li></ol>`,
    htmlEn: `<h1>Research Brief</h1><p><strong>Research Question:</strong> &nbsp;</p><h2>Background & Abstract</h2><p>&nbsp;</p><h2>Key Findings</h2><ul><li>Finding 1</li><li>Finding 2</li></ul><h2>Sources & References</h2><ol><li>Source 1</li><li>Source 2</li></ol>`,
  },
  {
    id: 'comparison-matrix',
    labelHe: 'טבלת השוואה',
    labelEn: 'Comparison Matrix',
    htmlHe: `<h1>טבלת השוואה</h1><table><thead><tr><th>קריטריון</th><th>אפשרות א׳</th><th>אפשרות ב׳</th></tr></thead><tbody><tr><td>הגדרה</td><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>יתרונות</td><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>חסרונות</td><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>מתי להשתמש</td><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table><blockquote>סיכום והמלצה קצרה.</blockquote>`,
    htmlEn: `<h1>Comparison Matrix</h1><table><thead><tr><th>Criterion</th><th>Option A</th><th>Option B</th></tr></thead><tbody><tr><td>Definition</td><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>Strengths</td><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>Limitations</td><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>Best Use Case</td><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table><blockquote>Brief conclusion and takeaway.</blockquote>`,
  },
];

export interface ExportHtmlOptions {
  headerText?: string;
  footerText?: string;
  lineHeight?: number;
}

export function buildExportHtmlDocument(
  title: string,
  bodyHtml: string,
  dir: 'rtl' | 'ltr',
  options: ExportHtmlOptions = {}
): string {
  const safeTitle = title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const headerHtml = options.headerText?.trim()
    ? `<header class="docs-export-header">${esc(options.headerText.trim())}</header>`
    : '';
  const footerHtml = options.footerText?.trim()
    ? `<footer class="docs-export-footer">${esc(options.footerText.trim())}</footer>`
    : '';
  const lh = options.lineHeight && Number.isFinite(options.lineHeight) ? options.lineHeight : 1.65;
  return `<!doctype html>
<html lang="${dir === 'rtl' ? 'he' : 'en'}" dir="${dir}">
<head>
<meta charset="utf-8" />
<title>${safeTitle}</title>
<style>
  body { font-family: Arial, 'Heebo', system-ui, sans-serif; max-width: 780px; margin: 40px auto; padding: 0 24px; line-height: ${lh}; color: #111827; }
  h1 { font-size: 2rem; margin-bottom: .5rem; }
  h2 { font-size: 1.4rem; margin-top: 1.5rem; }
  h3 { font-size: 1.15rem; margin-top: 1.2rem; }
  table { width: 100%; border-collapse: collapse; margin: 16px 0; }
  th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: start; }
  th { background: #f1f5f9; font-weight: 700; }
  blockquote { border-inline-start: 4px solid #3b82f6; padding: 6px 14px; color: #334155; background: #f8fafc; margin: 12px 0; }
  pre { background: #0f172a; color: #e2e8f0; padding: 12px; border-radius: 8px; overflow-x: auto; }
  .docs-callout { border-radius: 10px; padding: 10px 14px; margin: 12px 0; border-inline-start: 4px solid #2563eb; background: #eff6ff; }
  .docs-callout-tip { border-color: #059669; background: #ecfdf5; }
  .docs-callout-warning { border-color: #d97706; background: #fffbeb; }
  .docs-check-row { display: flex; align-items: center; gap: 8px; margin: 4px 0; }
  .docs-page-break { border-top: 1px dashed #94a3b8; margin: 24px 0; page-break-after: always; break-after: page; }
  .docs-fn-ref { color: #2563eb; font-weight: 600; }
  .docs-fn-item { font-size: 0.85em; color: #475569; margin: 4px 0; }
  .docs-export-header, .docs-export-footer { font-size: 0.82rem; color: #64748b; padding: 6px 0; }
  .docs-export-header { border-bottom: 1px solid #e2e8f0; margin-bottom: 20px; }
  .docs-export-footer { border-top: 1px solid #e2e8f0; margin-top: 28px; }
  @media print { .docs-page-break { border: none; margin: 0; } }
</style>
</head>
<body>${headerHtml}${bodyHtml}${footerHtml}</body>
</html>`;
}
