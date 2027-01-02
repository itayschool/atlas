/**
 * Renders HTML inside a dedicated in-page `#atlas-print-root` container and opens
 * the browser's native print / Save-as-PDF dialog reliably (avoiding hidden 0x0 iframes
 * that silently stall or print blank pages in Chromium & mobile WebViews).
 */

const PRINT_ROOT_ID = 'atlas-print-root';
const PRINTING_CLASS = 'atlas-printing-root';

let activeCleanup: (() => void) | null = null;
let printJobSeq = 0;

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
  if (activeCleanup) {
    const fn = activeCleanup;
    activeCleanup = null;
    fn();
    return;
  }
  document.body.classList.remove(PRINTING_CLASS);
  const el = document.getElementById(PRINT_ROOT_ID);
  if (el) {
    el.innerHTML = '';
  }
}

async function waitForImagesReady(container: HTMLElement, timeoutMs = 4000): Promise<void> {
  const imgs = Array.from(container.querySelectorAll('img'));
  if (imgs.length === 0) return;

  await Promise.all(
    imgs.map((img) => {
      if (img.complete && img.naturalWidth > 0) {
        return typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          img.removeEventListener('load', onLoad);
          img.removeEventListener('error', done);
          resolve();
        };
        const onLoad = () => {
          if (typeof img.decode === 'function') {
            img.decode().catch(() => {}).finally(done);
          } else {
            done();
          }
        };
        const timer = window.setTimeout(done, timeoutMs);
        img.addEventListener('load', onLoad, { once: true });
        img.addEventListener('error', done, { once: true });
      });
    })
  );
}

export function printHtmlInRoot(html: string, opts?: { title?: string; dir?: 'rtl' | 'ltr' }): void {
  // Clean up any previous print job before starting a new one
  if (activeCleanup) {
    const prev = activeCleanup;
    activeCleanup = null;
    prev();
  }

  const jobId = ++printJobSeq;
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

  const startedAt = Date.now();
  let wentHidden = false;
  let sawPrintMedia = false;
  let cleaned = false;

  const printMql =
    typeof window.matchMedia === 'function' ? window.matchMedia('print') : null;

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (activeCleanup === cleanup) {
      activeCleanup = null;
    }
    window.removeEventListener('afterprint', onAfterPrint);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pointerdown', onUserReturn, true);
    window.removeEventListener('keydown', onUserReturn, true);
    if (printMql) {
      if (typeof printMql.removeEventListener === 'function') {
        printMql.removeEventListener('change', onPrintMediaChange);
      } else if (typeof printMql.removeListener === 'function') {
        printMql.removeListener(onPrintMediaChange);
      }
    }
    document.title = prevTitle;
    document.body.classList.remove(PRINTING_CLASS);
    const el = document.getElementById(PRINT_ROOT_ID);
    if (el) {
      el.innerHTML = '';
    }
  };

  const onAfterPrint = () => {
    // Allow Android Print Spooler a brief moment to finalize after dispatching afterprint
    window.setTimeout(cleanup, 250);
  };

  const onPrintMediaChange = (e: MediaQueryListEvent) => {
    if (e.matches) {
      sawPrintMedia = true;
    } else if (sawPrintMedia) {
      window.setTimeout(cleanup, 250);
    }
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      wentHidden = true;
    } else if (wentHidden && document.visibilityState === 'visible') {
      // Returned from Android Print Spooler; clean up only after spooler has exited
      if (!printMql?.matches) {
        window.setTimeout(cleanup, 400);
      }
    }
  };

  const onUserReturn = () => {
    if (Date.now() - startedAt < 2500) return;
    if (!printMql?.matches) {
      cleanup();
    }
  };

  activeCleanup = cleanup;
  window.addEventListener('afterprint', onAfterPrint, { once: true });
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pointerdown', onUserReturn, { capture: true, passive: true });
  window.addEventListener('keydown', onUserReturn, { capture: true, passive: true });
  if (printMql) {
    if (typeof printMql.addEventListener === 'function') {
      printMql.addEventListener('change', onPrintMediaChange);
    } else if (typeof printMql.addListener === 'function') {
      printMql.addListener(onPrintMediaChange);
    }
  }

  // Wait until every rendered page image is fully decoded before invoking native Print Spooler
  void waitForImagesReady(root).then(() => {
    if (cleaned || jobId !== printJobSeq) return;
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        if (cleaned || jobId !== printJobSeq) return;
        window.print();
      }, 60);
    });
  });
}
