/**
 * Renders HTML inside a dedicated in-page `#atlas-print-root` container and opens
 * the browser's native print / Save-as-PDF dialog reliably (avoiding hidden 0x0 iframes
 * that silently stall or print blank pages in Chromium & mobile WebViews).
 */

const PRINT_ROOT_ID = 'atlas-print-root';
const PRINTING_CLASS = 'atlas-printing-root';

function ensurePrintRoot(): HTMLDivElement {
  let el = document.getElementById(PRINT_ROOT_ID) as HTMLDivElement | null;
  if (!el) {
    el = document.createElement('div');
    el.id = PRINT_ROOT_ID;
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
  }
  return el;
}

export function clearPrintRoot(): void {
  document.body.classList.remove(PRINTING_CLASS);
  const el = document.getElementById(PRINT_ROOT_ID);
  if (el) {
    el.innerHTML = '';
  }
}

export function printHtmlInRoot(html: string, opts?: { title?: string; dir?: 'rtl' | 'ltr' }): void {
  const root = ensurePrintRoot();
  const prevTitle = document.title;
  if (opts?.title) {
    document.title = opts.title;
  }

  root.innerHTML = '';
  const wrapper = document.createElement('div');
  wrapper.dir = opts?.dir ?? 'ltr';
  wrapper.innerHTML = html;
  root.appendChild(wrapper);

  document.body.classList.add(PRINTING_CLASS);

  const cleanup = () => {
    window.removeEventListener('afterprint', cleanup);
    document.title = prevTitle;
    clearPrintRoot();
  };

  window.addEventListener('afterprint', cleanup, { once: true });

  // Give the browser one frame to paint any rendered data URLs / layout before print preview
  window.requestAnimationFrame(() => {
    window.setTimeout(() => {
      try {
        window.print();
      } finally {
        // Fallback cleanup in environments where afterprint doesn't fire (e.g. mobile/headless)
        window.setTimeout(cleanup, 1200);
      }
    }, 60);
  });
}
