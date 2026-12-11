import { X } from 'lucide-react';
import { MacAppIcon } from '../components/AppIcons';
import { useOS } from '../state/OSContext';

export function NotificationStack() {
  const { notifications, dismissNotification, openApp, apiErrorBanner, setApiErrorBanner, windows, activeAppId, desktopFocused } =
    useOS();

  // One stack for system notices and application notifications. It never covers
  // the active window's title bar: when that window reaches the top-right
  // corner, the stack starts below its title bar.
  const STACK_W = 320;
  const active = desktopFocused ? null : windows[activeAppId];
  let top = 36;
  if (active && active.isOpen && !active.isMinimized && typeof window !== 'undefined') {
    const reachesRight = active.isMaximized || active.x + active.width > window.innerWidth - STACK_W - 16;
    const titleBottom = (active.isMaximized ? 28 : active.y) + 40;
    if (reachesRight && titleBottom > top) top = titleBottom;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      style={{ top }}
      className="fixed right-3 z-[9500] flex flex-col gap-2 w-[320px] pointer-events-none transition-[top] duration-200"
    >
      <div id="twimc-system-notice-slot" className="contents" />
      {apiErrorBanner && (
        <div role="alert" className="pointer-events-auto rounded-[12px] bg-[#FBFBFD]/95 backdrop-blur-2xl shadow-[0_10px_28px_rgba(0,0,0,0.24),0_0_0_0.5px_rgba(0,0,0,0.16)] p-3 flex items-start gap-2.5 text-[#1D1D1F]">
          <div className="w-5 h-5 rounded-full bg-[#FF3B30] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
            !
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[12.5px] font-semibold">Language Service Notice</div>
            <div className="text-[12px] text-[#48484A] leading-snug mt-0.5 break-words">
              {apiErrorBanner}
            </div>
          </div>
          <button
            type="button"
            aria-label="Dismiss alert"
            onClick={() => setApiErrorBanner(null)}
            className="text-[#6E6E73] hover:text-[#1D1D1F] p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {notifications.map((note) => (
        <div
          key={note.id}
          onClick={() => {
            openApp(note.appId);
            dismissNotification(note.id);
          }}
          className="pointer-events-auto cursor-pointer rounded-[14px] bg-[#F5F5F7]/92 backdrop-blur-2xl shadow-[0_12px_32px_rgba(0,0,0,0.24),0_0_0_0.5px_rgba(0,0,0,0.15)] p-3 flex items-start gap-2.5 text-[#1D1D1F] hover:bg-white transition-colors"
        >
          <MacAppIcon appId={note.appId} size={32} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-semibold truncate">{note.title}</span>
              <span className="text-[11px] text-[#6E6E73] shrink-0">now</span>
            </div>
            {note.subtitle && (
              <div className="text-[11.5px] font-medium text-[#48484A] truncate">
                {note.subtitle}
              </div>
            )}
            <div className="text-[12px] text-[#3A3A3C] line-clamp-2 leading-snug mt-0.5">
              {note.body}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
