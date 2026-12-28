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

export function buildTableHtml(rows: number, cols: number): string {
  const r = Math.max(1, Math.min(8, Math.round(rows)));
  const c = Math.max(1, Math.min(6, Math.round(cols)));
  const headCells = Array.from({ length: c }, (_, i) => `<th>${i + 1}</th>`).join('');
  const bodyRows = Array.from(
    { length: Math.max(0, r - 1) },
    () => `<tr>${Array.from({ length: c }, () => '<td>&nbsp;</td>').join('')}</tr>`
  ).join('');
  return `<div class="docs-table-wrap"><table><thead><tr>${headCells}</tr></thead><tbody>${bodyRows}</tbody></table></div><p><br></p>`;
}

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
];

export function buildExportHtmlDocument(title: string, bodyHtml: string, dir: 'rtl' | 'ltr'): string {
  const safeTitle = title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return `<!doctype html>
<html lang="${dir === 'rtl' ? 'he' : 'en'}" dir="${dir}">
<head>
<meta charset="utf-8" />
<title>${safeTitle}</title>
<style>
  body { font-family: Arial, 'Heebo', system-ui, sans-serif; max-width: 780px; margin: 40px auto; padding: 0 24px; line-height: 1.65; color: #111827; }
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
</style>
</head>
<body>${bodyHtml}</body>
</html>`;
}
