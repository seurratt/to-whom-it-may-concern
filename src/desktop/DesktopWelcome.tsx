import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSession } from '../state/SessionContext';

export const WELCOME_VISIBLE_MS = 12000;

export function DesktopWelcome() {
  const { resetCounter } = useSession();
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    setDismissed(false);
  }, [resetCounter]);

  // D7 — the notice withdraws after a short while or at the participant's first click.
  useEffect(() => {
    if (dismissed) return;
    const timer = window.setTimeout(() => setDismissed(true), WELCOME_VISIBLE_MS);
    const onPointer = () => setDismissed(true);
    window.addEventListener('pointerdown', onPointer, { once: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', onPointer);
    };
  }, [dismissed, resetCounter]);

  if (dismissed) return null;

  return (
    <aside
      aria-label="Guest workstation notice"
      className="fixed bottom-5 left-5 z-[2] w-[264px] rounded-[12px] bg-[#161B26]/65 backdrop-blur-xl border border-white/15 shadow-[0_10px_28px_rgba(0,0,0,0.22)] px-3.5 py-3 text-white select-none"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="text-[12.5px] font-medium text-white/95 leading-snug">
          Welcome back, Guest.
        </div>
        <button
          type="button"
          aria-label="Dismiss workstation notice"
          onClick={() => setDismissed(true)}
          className="text-white/45 hover:text-white/80 transition-colors p-0.5 -mt-0.5 -mr-1 cursor-pointer"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
      <div className="mt-1 space-y-0.5 text-[11.5px] leading-[1.4] text-white/75">
        <p>This is a public access workstation.</p>
        <p>Please log out when you have finished.</p>
      </div>
    </aside>
  );
}
