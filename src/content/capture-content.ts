/**
 * Self-contained MV3 classic content script injected on demand via chrome.scripting.executeScript.
 * IMPORTANT: Do not add runtime ES module imports to this file; it is executed as a classic script.
 */
(() => {
  const GLOBAL_KEY = '__PRINTPILOT_CAPTURE_CONTENT_READY__';
  if ((window as unknown as Record<string, boolean>)[GLOBAL_KEY]) {
    return;
  }
  (window as unknown as Record<string, boolean>)[GLOBAL_KEY] = true;

  interface SavedStyle {
    el: HTMLElement;
    visibility: string;
    priority: string;
  }

  let savedScrollX = 0;
  let savedScrollY = 0;
  let savedScrollBehavior = '';
  let prepared = false;
  let scrollbarStyleEl: HTMLStyleElement | null = null;
  let hiddenFixedElements: SavedStyle[] = [];
  let fixedHidden = false;
  /** Inner scroll container used when the page itself does not scroll (chat apps, dashboards). */
  let scroller: HTMLElement | null = null;
  let savedScrollerTop = 0;

  function getDocumentHeight(): number {
    const docEl = document.documentElement;
    const body = document.body;
    return Math.max(
      docEl?.scrollHeight ?? 0,
      body?.scrollHeight ?? 0,
      docEl?.offsetHeight ?? 0,
      body?.offsetHeight ?? 0,
      window.innerHeight,
    );
  }

  function isScrollableOverflow(value: string): boolean {
    return value === 'auto' || value === 'scroll' || value === 'overlay';
  }

  /**
   * Finds the main inner scroll container when the document itself cannot scroll.
   * Many web apps (Lovable, ChatGPT, Slack, Notion...) keep `html/body` at viewport height
   * and scroll a nested element, so window.scrollTo() would capture a single viewport.
   */
  function findInnerScroller(): HTMLElement | null {
    if (window !== window.top) return null;
    // Page scrolls normally: keep the classic window-based capture.
    if (getDocumentHeight() > window.innerHeight + 8) return null;

    const viewportArea = Math.max(1, window.innerWidth * window.innerHeight);
    let best: HTMLElement | null = null;
    let bestScore = 0;

    const all = document.querySelectorAll<HTMLElement>('body *');
    for (let i = 0; i < all.length; i++) {
      const el = all[i];
      if (el.scrollHeight <= el.clientHeight + 50 || el.clientHeight < 150) continue;

      const style = window.getComputedStyle(el);
      if (!isScrollableOverflow(style.overflowY)) continue;
      if (style.display === 'none' || style.visibility === 'hidden') continue;

      const rect = el.getBoundingClientRect();
      const visW = Math.min(window.innerWidth, rect.right) - Math.max(0, rect.left);
      const visH = Math.min(window.innerHeight, rect.bottom) - Math.max(0, rect.top);
      if (visW < 200 || visH < 150) continue;

      const area = visW * visH;
      // Ignore small widgets (dropdowns, code blocks, textareas).
      if (area < viewportArea * 0.25) continue;

      const score = area + Math.min(el.scrollHeight - el.clientHeight, 50_000);
      if (score > bestScore) {
        bestScore = score;
        best = el;
      }
    }
    return best;
  }

  function getScrollerClip(el: HTMLElement) {
    const outerW = Math.max(1, window.innerWidth);
    const outerH = Math.max(1, window.innerHeight);
    const rect = el.getBoundingClientRect();
    const leftCss = Math.max(0, Math.round(rect.left));
    const topCss = Math.max(0, Math.round(rect.top));
    const rightCss = Math.min(outerW, Math.round(rect.right));
    const bottomCss = Math.min(outerH, Math.round(rect.bottom));
    return {
      leftCss,
      topCss,
      widthCss: Math.max(1, rightCss - leftCss),
      heightCss: Math.max(1, bottomCss - topCss),
      outerViewportWidthCss: outerW,
      outerViewportHeightCss: outerH,
    };
  }

  function getScrollY(): number {
    return scroller ? scroller.scrollTop : window.scrollY;
  }

  function getDocumentMetrics() {
    const docEl = document.documentElement;
    const body = document.body;

    const totalWidth = Math.max(
      docEl?.scrollWidth ?? 0,
      body?.scrollWidth ?? 0,
      docEl?.clientWidth ?? 0,
      window.innerWidth,
    );
    const totalHeight = scroller
      ? Math.max(scroller.scrollHeight, scroller.clientHeight)
      : getDocumentHeight();

    return {
      totalWidthCss: totalWidth,
      totalHeightCss: totalHeight,
      scrollerClip: scroller ? getScrollerClip(scroller) : undefined,
      viewportWidthCss: window.innerWidth,
      viewportHeightCss: window.innerHeight,
      devicePixelRatio: window.devicePixelRatio || 1,
      title: document.title || location.hostname,
      url: location.href,
      isPdfViewer:
        document.contentType === 'application/pdf' ||
        Boolean(document.querySelector('embed[type="application/pdf"]')),
    };
  }

  function hideScrollbars() {
    if (scrollbarStyleEl) return;
    scrollbarStyleEl = document.createElement('style');
    scrollbarStyleEl.id = '__printpilot_capture_hide_scrollbars__';
    scrollbarStyleEl.textContent = `
      html, body { scroll-behavior: auto !important; scrollbar-width: none !important; }
      html::-webkit-scrollbar, body::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
      [data-printpilot-scroller] { scrollbar-width: none !important; }
      [data-printpilot-scroller]::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
    `;
    scroller?.setAttribute('data-printpilot-scroller', '');
    (document.head || document.documentElement).appendChild(scrollbarStyleEl);
  }

  function instantScrollTo(x: number, y: number) {
    if (scroller) {
      scroller.scrollTop = y;
      return;
    }
    try {
      window.scrollTo({ left: x, top: y, behavior: 'instant' as ScrollBehavior });
    } catch {
      window.scrollTo(x, y);
    }
  }

  function restoreScrollbars() {
    if (scrollbarStyleEl) {
      scrollbarStyleEl.remove();
      scrollbarStyleEl = null;
    }
  }

  function hideFixedAndStickyElements() {
    if (fixedHidden) return;
    fixedHidden = true;
    hiddenFixedElements = [];

    const all = document.querySelectorAll<HTMLElement>('*');
    for (let i = 0; i < all.length; i++) {
      const el = all[i];
      if (el === document.documentElement || el === document.body) continue;
      const style = window.getComputedStyle(el);
      if (style.position === 'fixed' || style.position === 'sticky') {
        // Never hide the scroll container itself or one of its ancestors.
        if (scroller && el.contains(scroller)) continue;
        // Avoid hiding full-screen modal containers that hold the page content itself
        const rect = el.getBoundingClientRect();
        const coversMostOfViewport =
          rect.width >= window.innerWidth * 0.9 && rect.height >= window.innerHeight * 0.85;
        if (coversMostOfViewport) continue;

        hiddenFixedElements.push({
          el,
          visibility: el.style.getPropertyValue('visibility'),
          priority: el.style.getPropertyPriority('visibility'),
        });
        el.style.setProperty('visibility', 'hidden', 'important');
      }
    }
  }

  function restoreFixedAndStickyElements() {
    if (!fixedHidden) return;
    for (const item of hiddenFixedElements) {
      if (item.visibility) {
        item.el.style.setProperty('visibility', item.visibility, item.priority);
      } else {
        item.el.style.removeProperty('visibility');
      }
    }
    hiddenFixedElements = [];
    fixedHidden = false;
  }

  function waitTwoFrames(): Promise<void> {
    return new Promise((resolve) => {
      // A background tab can suspend animation frames while the worker is waiting.
      const timeout = window.setTimeout(resolve, 250);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          window.clearTimeout(timeout);
          resolve();
        });
      });
    });
  }

  function findBestFrameClipRect(
    targetWidth: number,
    targetHeight: number,
    targetUrl: string,
  ) {
    const outerW = Math.max(1, window.innerWidth);
    const outerH = Math.max(1, window.innerHeight);
    const frameEls = Array.from(document.querySelectorAll<HTMLElement>('iframe, frame'));

    let bestEl: HTMLElement | null = null;
    let bestScore = -1;

    for (const el of frameEls) {
      const rect = el.getBoundingClientRect();
      const visLeft = Math.max(0, rect.left);
      const visTop = Math.max(0, rect.top);
      const visRight = Math.min(outerW, rect.right);
      const visBottom = Math.min(outerH, rect.bottom);
      const visW = visRight - visLeft;
      const visH = visBottom - visTop;

      if (visW < 100 || visH < 100) continue;

      let score = visW * visH;
      const srcAttr = el.getAttribute('src') || '';
      if (targetUrl && srcAttr) {
        try {
          const resolvedSrc = new URL(srcAttr, location.href).href;
          if (resolvedSrc === targetUrl) {
            score += 10_000_000;
          }
        } catch {
          // ignore malformed src
        }
      }

      const dw = Math.abs(rect.width - targetWidth);
      const dh = Math.abs(rect.height - targetHeight);
      if (dw <= 8 && dh <= 8) {
        score += 5_000_000 - (dw + dh) * 1000;
      }

      if (score > bestScore) {
        bestScore = score;
        bestEl = el;
      }
    }

    if (!bestEl) return null;

    const rect = bestEl.getBoundingClientRect();
    const leftCss = Math.max(0, Math.round(rect.left));
    const topCss = Math.max(0, Math.round(rect.top));
    const rightCss = Math.min(outerW, Math.round(rect.right));
    const bottomCss = Math.min(outerH, Math.round(rect.bottom));
    const widthCss = Math.max(1, rightCss - leftCss);
    const heightCss = Math.max(1, bottomCss - topCss);

    // If the iframe already covers virtually the whole viewport, no extra clipping is needed
    if (leftCss <= 2 && topCss <= 2 && Math.abs(widthCss - outerW) <= 4 && Math.abs(heightCss - outerH) <= 4) {
      return null;
    }

    return {
      leftCss,
      topCss,
      widthCss,
      heightCss,
      outerViewportWidthCss: outerW,
      outerViewportHeightCss: outerH,
    };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== 'object') return false;

    if (message.type === 'PP_FIND_FRAME_RECT') {
      const clip = findBestFrameClipRect(
        Number(message.viewportWidthCss) || 0,
        Number(message.viewportHeightCss) || 0,
        String(message.frameUrl || ''),
      );
      sendResponse({ ok: true, clip });
      return false;
    }

    if (message.type === 'PP_PREPARE') {
      if (!prepared) {
        savedScrollX = window.scrollX;
        savedScrollY = window.scrollY;
        savedScrollBehavior = document.documentElement.style.scrollBehavior;
        scroller = findInnerScroller();
        savedScrollerTop = scroller ? scroller.scrollTop : 0;
        prepared = true;
      }
      document.documentElement.style.scrollBehavior = 'auto';
      if (scroller) scroller.style.setProperty('scroll-behavior', 'auto', 'important');

      hideScrollbars();
      instantScrollTo(0, 0);

      waitTwoFrames().then(() => {
        sendResponse({ ok: true, metrics: getDocumentMetrics() });
      });
      return true;
    }

    if (message.type === 'PP_SCROLL_TO') {
      const targetY = Number(message.y) || 0;
      const shouldHideFixed = Boolean(message.hideFixed);

      if (shouldHideFixed) {
        hideFixedAndStickyElements();
      } else {
        restoreFixedAndStickyElements();
      }

      instantScrollTo(0, targetY);

      waitTwoFrames().then(() => {
        const metrics = getDocumentMetrics();
        sendResponse({
          ok: true,
          actualScrollX: scroller ? 0 : window.scrollX,
          actualScrollY: getScrollY(),
          totalHeightCss: metrics.totalHeightCss,
        });
      });
      return true;
    }

    if (message.type === 'PP_GET_SCROLL') {
      const metrics = getDocumentMetrics();
      sendResponse({
        ok: true,
        actualScrollX: scroller ? 0 : window.scrollX,
        actualScrollY: getScrollY(),
        totalHeightCss: metrics.totalHeightCss,
      });
      return false;
    }

    if (message.type === 'PP_CLEANUP') {
      if (prepared) {
        prepared = false;
        restoreFixedAndStickyElements();
        restoreScrollbars();
        document.documentElement.style.scrollBehavior = savedScrollBehavior;
        if (scroller) {
          scroller.style.removeProperty('scroll-behavior');
          scroller.removeAttribute('data-printpilot-scroller');
          scroller.scrollTop = savedScrollerTop;
          scroller = null;
        }
        instantScrollTo(savedScrollX, savedScrollY);
      }
      sendResponse({ ok: true });
      return false;
    }

    return false;
  });
})();
