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
  let scrollbarStyleEl: HTMLStyleElement | null = null;
  let hiddenFixedElements: SavedStyle[] = [];
  let fixedHidden = false;

  function getDocumentMetrics() {
    const docEl = document.documentElement;
    const body = document.body;

    const totalWidth = Math.max(
      docEl?.scrollWidth ?? 0,
      body?.scrollWidth ?? 0,
      docEl?.clientWidth ?? 0,
      window.innerWidth,
    );
    const totalHeight = Math.max(
      docEl?.scrollHeight ?? 0,
      body?.scrollHeight ?? 0,
      docEl?.offsetHeight ?? 0,
      body?.offsetHeight ?? 0,
      window.innerHeight,
    );

    return {
      totalWidthCss: totalWidth,
      totalHeightCss: totalHeight,
      viewportWidthCss: window.innerWidth,
      viewportHeightCss: window.innerHeight,
      devicePixelRatio: window.devicePixelRatio || 1,
      title: document.title || location.hostname,
      url: location.href,
    };
  }

  function hideScrollbars() {
    if (scrollbarStyleEl) return;
    scrollbarStyleEl = document.createElement('style');
    scrollbarStyleEl.id = '__printpilot_capture_hide_scrollbars__';
    scrollbarStyleEl.textContent = `
      html::-webkit-scrollbar, body::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
      html, body { scrollbar-width: none !important; }
    `;
    (document.head || document.documentElement).appendChild(scrollbarStyleEl);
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
      requestAnimationFrame(() => {
        requestAnimationFrame(() => resolve());
      });
    });
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== 'object') return false;

    if (message.type === 'PP_PREPARE') {
      savedScrollX = window.scrollX;
      savedScrollY = window.scrollY;
      savedScrollBehavior = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = 'instant';

      hideScrollbars();
      window.scrollTo(0, 0);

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

      window.scrollTo(0, targetY);

      waitTwoFrames().then(() => {
        // Re-read document height in case lazy-loaded content expanded the page
        const metrics = getDocumentMetrics();
        sendResponse({
          ok: true,
          actualScrollX: window.scrollX,
          actualScrollY: window.scrollY,
          totalHeightCss: metrics.totalHeightCss,
        });
      });
      return true;
    }

    if (message.type === 'PP_CLEANUP') {
      restoreFixedAndStickyElements();
      restoreScrollbars();
      document.documentElement.style.scrollBehavior = savedScrollBehavior;
      window.scrollTo(savedScrollX, savedScrollY);
      sendResponse({ ok: true });
      return false;
    }

    return false;
  });
})();
