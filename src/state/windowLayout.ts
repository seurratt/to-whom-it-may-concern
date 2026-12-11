import type { DesktopWindowState } from '../types/os';

export const MENU_BAR_H = 30;
export const DOCK_RESERVE = 92;
export const EDGE = 12;

export function viewport(): { vw: number; vh: number } {
  if (typeof window === 'undefined') return { vw: 1440, vh: 900 };
  return { vw: window.innerWidth, vh: window.innerHeight };
}

/** Keeps a window wholly inside the usable desktop (below the menu bar, above the dock). */
export function clampWindowToViewport(
  w: DesktopWindowState,
  vw: number,
  vh: number,
): DesktopWindowState {
  const maxW = Math.max(320, vw - EDGE * 2);
  const maxH = Math.max(260, vh - MENU_BAR_H - DOCK_RESERVE);
  const width = Math.min(w.width, maxW);
  const height = Math.min(w.height, maxH);
  const x = Math.max(EDGE, Math.min(w.x, vw - width - EDGE));
  const y = Math.max(MENU_BAR_H + 6, Math.min(w.y, vh - height - DOCK_RESERVE + 10));
  if (width === w.width && height === w.height && x === w.x && y === w.y) return w;
  return {
    ...w,
    width,
    height,
    x,
    y,
    minWidth: Math.min(w.minWidth ?? width, width),
    minHeight: Math.min(w.minHeight ?? height, height),
  };
}


const deferredScrolls = new WeakMap<HTMLElement, () => void>();

/**
 * Scroll the nearest scrollable ancestor of `marker` to its end, without
 * scrolling any other ancestor (Element.scrollIntoView also scrolls the
 * overflow-hidden window frame). When the pointer is
 * inside that container (the participant may be about to click Show Original
 * or Inspect), the scroll waits until the pointer leaves, so incoming replies
 * and typing indicators never move a link beneath the pointer.
 */
export function scrollContainerToEnd(marker: HTMLElement | null, smooth = true) {
  let el = marker?.parentElement ?? null;
  while (el) {
    const oy = getComputedStyle(el).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight) {
      const container = el;
      const scroll = () => {
        const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        container.scrollTo({ top: container.scrollHeight, behavior: smooth && !reduce ? 'smooth' : 'auto' });
      };
      if (container.matches(':hover')) {
        if (deferredScrolls.has(container)) return;
        const onLeave = () => {
          deferredScrolls.delete(container);
          scroll();
        };
        deferredScrolls.set(container, onLeave);
        container.addEventListener('pointerleave', onLeave, { once: true });
        return;
      }
      scroll();
      return;
    }
    el = el.parentElement;
  }
}
