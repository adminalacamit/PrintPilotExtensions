import type { CropRect } from '../shared/editor-model';

export interface ViewportRegion extends CropRect {
  viewportWidth: number;
  viewportHeight: number;
}

// Chrome serializes this function when injecting it, so it must be self-contained.
export function selectRegion(hint: string, elementMode = false): Promise<ViewportRegion | null> {
  return new Promise((resolve) => {
    const host = document.createElement('div');
    host.style.setProperty('display', 'contents', 'important');
    const shadow = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = `
      dialog { position: fixed; inset: 0; margin: 0; border: 0; padding: 0; max-width: none;
        max-height: none; width: 100%; height: 100%; background: transparent; overflow: hidden;
        cursor: crosshair; touch-action: none; user-select: none; }
      dialog::backdrop { background: transparent; }
      .selection { position: absolute; pointer-events: none; box-sizing: border-box;
        border: 2px solid #fff; box-shadow: 0 0 0 200vmax #0007; }
      .hint { position: absolute; inset: 16px 16px auto; width: fit-content; margin: auto;
        padding: 8px 12px; border-radius: 8px; background: #111827; color: white;
        font: 14px system-ui, sans-serif; pointer-events: none; }
    `;
    const dialog = document.createElement('dialog');
    dialog.setAttribute('aria-label', hint);
    const box = document.createElement('div');
    box.className = 'selection';
    box.hidden = true;
    const label = document.createElement('div');
    label.className = 'hint';
    label.textContent = hint;
    dialog.append(box, label);
    shadow.append(style, dialog);

    let drag: { id: number; x: number; y: number } | undefined;
    let timeout: number;
    function finish(region: ViewportRegion | null): void {
      window.clearTimeout(timeout);
      window.removeEventListener('pagehide', cancel);
      window.removeEventListener('resize', cancel);
      chrome.runtime.onMessage.removeListener(onMessage);
      dialog.close();
      host.remove();
      resolve(region);
    }
    function cancel(): void {
      finish(null);
    }
    function onMessage(message: { type?: string }): void {
      if (message?.type === 'PP_CANCEL_REGION') cancel();
    }
    function bounds(event: PointerEvent, start: NonNullable<typeof drag>): ViewportRegion {
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const endX = Math.min(viewportWidth, Math.max(0, event.clientX));
      const endY = Math.min(viewportHeight, Math.max(0, event.clientY));
      return {
        x: Math.min(start.x, endX),
        y: Math.min(start.y, endY),
        width: Math.abs(start.x - endX),
        height: Math.abs(start.y - endY),
        viewportWidth,
        viewportHeight,
      };
    }

    function elementBounds(event: PointerEvent): ViewportRegion | null {
      // A modal makes the underlying page inert. Use a non-modal overlay for hit testing.
      dialog.style.pointerEvents = 'none';
      const node = document.elementFromPoint(event.clientX, event.clientY);
      dialog.style.pointerEvents = 'auto';
      if (!node || node === document.documentElement) return null;
      const rect = node.getBoundingClientRect();
      const x = Math.max(0, rect.left);
      const y = Math.max(0, rect.top);
      const width = Math.min(innerWidth, rect.right) - x;
      const height = Math.min(innerHeight, rect.bottom) - y;
      if (width < 4 || height < 4) return null;
      return { x, y, width, height, viewportWidth: innerWidth, viewportHeight: innerHeight };
    }

    dialog.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || drag) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      dialog.setPointerCapture(event.pointerId);
    });
    dialog.addEventListener('pointermove', (event) => {
      const region = elementMode ? elementBounds(event)
        : drag?.id === event.pointerId ? bounds(event, drag) : null;
      box.hidden = !region;
      if (!region) return;
      const { x, y, width, height } = region;
      label.textContent = Math.round(width) + ' × ' + Math.round(height) + ' px · ' + hint;
      label.style.inset = y < 60 ? 'auto 16px 16px' : '16px 16px auto';
      Object.assign(box.style, {
        left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px`,
      });
      box.hidden = false;
    });
    dialog.addEventListener('pointerup', (event) => {
      if (drag?.id !== event.pointerId) return;
      const region = elementMode ? elementBounds(event) : bounds(event, drag);
      drag = undefined;
      if (!region || region.width < 4 || region.height < 4) {
        box.hidden = true;
        return;
      }
      // Suppress the synthetic click before removing the overlay.
      window.setTimeout(() => finish(region), 0);
    });
    dialog.addEventListener('pointercancel', cancel);
    dialog.addEventListener('cancel', cancel);
    dialog.addEventListener('contextmenu', (event) => event.preventDefault());
    dialog.addEventListener('wheel', (event) => event.preventDefault(), { passive: false });
    window.addEventListener('pagehide', cancel);
    window.addEventListener('resize', cancel);
    chrome.runtime.onMessage.addListener(onMessage);
    document.documentElement.append(host);
    if (elementMode) {
      dialog.style.zIndex = '2147483647';
      dialog.show();
      dialog.tabIndex = -1;
      dialog.focus({ preventScroll: true });
      dialog.addEventListener('keydown', (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (event.key === 'Escape') cancel();
      });
    } else {
      dialog.showModal();
    }
    timeout = window.setTimeout(cancel, 25_000);
  });
}
