import { useEffect, useRef, useState } from 'react';
import { contextualLanguageName } from '../interactions/contextualLanguage';
import { useOS } from '../state/OSContext';
import { useSession } from '../state/SessionContext';

/**
 * R6 — the input-source switch overlay. When the active destination changes
 * the contextual language, the workstation shows it the way macOS shows a
 * keyboard-language switch: a large translucent HUD, briefly, then gone.
 * Debounced so rapid focus changes do not flicker.
 */
const SETTLE_MS = 260;
const VISIBLE_MS = 900;
/** The first appearances in a session hold longer and name who selects the language. */
const INTRO_VISIBLE_MS = 1700;
const INTRO_COUNT = 2;

export function ContextLanguageHUD() {
  const { activeContextLanguage } = useOS();
  const { lifecycleState, resetCounter } = useSession();
  const [shown, setShown] = useState<{ code: string; name: string; recipient?: string; key: number; intro: boolean } | null>(null);
  const shownCountRef = useRef(0);
  const lastCodeRef = useRef<string | null>(null);
  const settleRef = useRef<number | null>(null);
  const hideRef = useRef<number | null>(null);

  useEffect(() => {
    lastCodeRef.current = null;
    shownCountRef.current = 0;
    setShown(null);
  }, [resetCounter]);

  useEffect(() => {
    if (lifecycleState !== 'active') return;
    const { code, recipientLabel } = activeContextLanguage;
    const name = contextualLanguageName(code);
    if (settleRef.current !== null) window.clearTimeout(settleRef.current);
    if (!name) return; // NONE / utilities: no language imposed, no HUD
    settleRef.current = window.setTimeout(() => {
      settleRef.current = null;
      const signature = `${code}`;
      if (lastCodeRef.current === signature) return;
      const isFirst = lastCodeRef.current === null;
      lastCodeRef.current = signature;
      if (isFirst && code === 'PER') return;
      if (hideRef.current !== null) window.clearTimeout(hideRef.current);
      const intro = shownCountRef.current < INTRO_COUNT;
      shownCountRef.current += 1;
      setShown({ code, name, recipient: recipientLabel?.replace(/\s*\(.*\)\s*$/, ''), key: Date.now(), intro });
      hideRef.current = window.setTimeout(() => setShown(null), intro ? INTRO_VISIBLE_MS : VISIBLE_MS);
    }, SETTLE_MS);
    return () => {
      if (settleRef.current !== null) window.clearTimeout(settleRef.current);
    };
  }, [activeContextLanguage, lifecycleState]);

  useEffect(
    () => () => {
      if (hideRef.current !== null) window.clearTimeout(hideRef.current);
    },
    [],
  );

  return (
    <>
      <div className="sr-only" role="status" aria-live="polite">
        {shown ? `Input source: ${shown.name}, selected by ${shown.recipient || 'recipient'}` : ''}
      </div>
      {shown && (
        <div
          key={shown.key}
          aria-hidden="true"
          style={{ transform: 'translate(-50%, -50%)', animationDuration: `${shown.intro ? INTRO_VISIBLE_MS : VISIBLE_MS}ms` }}
          className="twimc-hud fixed left-1/2 top-[38%] z-[9500] pointer-events-none select-none min-w-[188px] px-7 py-5 rounded-[18px] bg-[#1C1C1E]/62 backdrop-blur-xl text-white text-center shadow-[0_18px_50px_rgba(0,0,0,0.35)]"
        >
          <div className="text-[30px] font-semibold tracking-tight leading-none">{shown.name}</div>
          <div className="mt-2 text-[11px] tracking-[0.18em] text-white/70 font-medium">{shown.code}</div>
          {shown.intro && (
            <div className="mt-2 text-[11px] text-white/65 leading-snug">
              {shown.code === 'PER' ? 'No recipient addressed' : `Contextual language · selected by ${shown.recipient || 'recipient'}`}
            </div>
          )}
        </div>
      )}
    </>
  );
}
