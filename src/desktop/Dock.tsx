import { useEffect, useState } from 'react';
import { MacAppIcon } from '../components/AppIcons';
import { useOS } from '../state/OSContext';
import { useSession } from '../state/SessionContext';
import type { AppId } from '../types/os';

const DOCK_APPS: Array<{ id: AppId; label: string }> = [
  // Personal → institutional
  { id: 'finder', label: 'Finder' },
  { id: 'notes', label: 'Notes' },
  { id: 'messages', label: 'Messages' },
  { id: 'dating', label: 'Felt' },
  { id: 'mail', label: 'Mail' },
  { id: 'cover-letter', label: 'Pages' },
  { id: 'resume', label: 'Résumé' },
];

export function Dock() {
  const { windows, openApp, focusWindow, minimizeWindow, activeAppId } = useOS();
  const { accounting, activeDeletedTraces } = useSession();
  const [hovered, setHovered] = useState<string | null>(null);
  const [trashPulse, setTrashPulse] = useState(0);
  useEffect(() => {
    const receive = () => setTrashPulse((n) => n + 1);
    window.addEventListener('twimc-trash-receive', receive);
    return () => window.removeEventListener('twimc-trash-receive', receive);
  }, []);
  const trashHasItems =
    accounting.activeDiscardedMeaningCount > 0 || activeDeletedTraces.length > 0;

  const handleDockClick = (id: AppId) => {
    const w = windows[id];
    if (!w.isOpen) {
      openApp(id);
    } else if (w.isMinimized) {
      focusWindow(id);
    } else if (activeAppId === id) {
      minimizeWindow(id);
    } else {
      focusWindow(id);
    }
  };

  return (
    <div className="fixed bottom-2.5 left-1/2 -translate-x-1/2 z-[8500] pointer-events-auto">
      <div className="flex items-end gap-1.5 px-2.5 py-1.5 rounded-[20px] bg-white/30 backdrop-blur-2xl shadow-[0_14px_40px_rgba(0,0,0,0.28),inset_0_0_0_0.5px_rgba(255,255,255,0.45)] border border-white/25">
        {DOCK_APPS.map((app) => {
          const isOpen = windows[app.id].isOpen;
          const isHovered = hovered === app.id;
          return (
            <div key={app.id} className="relative flex flex-col items-center">
              {isHovered && (
                <div className="absolute -top-9 px-2.5 py-1 rounded-[6px] bg-[#2C2C2E]/90 text-white text-[12px] font-medium whitespace-nowrap shadow-md backdrop-blur-md pointer-events-none">
                  {app.label}
                </div>
              )}
              <button
                type="button"
                aria-label={app.label}
                onMouseEnter={() => setHovered(app.id)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => handleDockClick(app.id)}
                className={`p-0.5 rounded-[14px] transition-transform duration-150 ease-out focus-visible:outline-2 focus-visible:outline-white ${
                  isHovered ? '-translate-y-1.5 scale-110' : 'hover:-translate-y-1'
                }`}
              >
                <MacAppIcon appId={app.id} size={46} />
              </button>
              <span
                className={`mt-0.5 w-1 h-1 rounded-full transition-opacity ${
                  isOpen ? 'bg-black/70 opacity-100' : 'opacity-0'
                }`}
              />
            </div>
          );
        })}

        <div className="w-[1px] h-9 bg-black/15 mx-1 self-center" />

        {/* Trash */}
        <div className="relative flex flex-col items-center">
          {hovered === 'trash' && (
            <div className="absolute -top-9 px-2.5 py-1 rounded-[6px] bg-[#2C2C2E]/90 text-white text-[12px] font-medium whitespace-nowrap shadow-md backdrop-blur-md pointer-events-none">
              Trash
            </div>
          )}
          <button
            id="twimc-dock-trash"
            type="button"
            aria-label={
              accounting.activeDiscardedMeaningCount > 0
                ? `Trash, ${accounting.activeDiscardedMeaningCount} discarded meanings`
                : 'Trash'
            }
            onMouseEnter={() => setHovered('trash')}
            onMouseLeave={() => setHovered(null)}
            onClick={() => handleDockClick('trash')}
            className={`p-0.5 rounded-[14px] transition-transform duration-150 ease-out focus-visible:outline-2 focus-visible:outline-white ${
              hovered === 'trash' ? '-translate-y-1.5 scale-110' : 'hover:-translate-y-1'
            }`}
          >
            <span key={trashPulse} className={`relative block ${trashPulse ? 'twimc-trash-receive' : ''}`}>
              <MacAppIcon appId="trash" size={46} hasDiscardedContent={trashHasItems} />
              {accounting.activeDiscardedMeaningCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B8650F] text-white text-[10.5px] font-semibold leading-[18px] text-center shadow-sm tabular-nums"
                >
                  {accounting.activeDiscardedMeaningCount}
                </span>
              )}
            </span>
          </button>
          <span
            className={`mt-0.5 w-1 h-1 rounded-full transition-opacity ${
              windows.trash.isOpen ? 'bg-black/70 opacity-100' : 'opacity-0'
            }`}
          />
        </div>
      </div>
    </div>
  );
}
