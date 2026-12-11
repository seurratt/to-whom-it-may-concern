import { useEffect, useRef, useState } from 'react';
import { PROVIDER_FAILURE_EVENT, PROVIDER_RECOVERED_EVENT } from '../interactions/serviceStatus';
import { useOS } from '../state/OSContext';
import { useSession } from '../state/SessionContext';

/**
 * System-level provider failure.
 *
 * After consecutive service failures the workstation reports, in the shutdown
 * style, that translation is unavailable. There is no silent mock fallback:
 * nothing is delivered while the service is down. The state is never a trap —
 * "Try Again" always returns to the desktop (after a health probe), a later
 * successful translation clears it, and logout or inactivity resets it.
 */
const CONSECUTIVE_FAILURES_FOR_OVERLAY = 2;

export function ProviderFailureOverlay() {
  const { resetCounter, lifecycleState, setLogoutConfirmOpen } = useSession();
  const { setApiErrorBanner } = useOS();
  const [visible, setVisible] = useState(false);
  const [checking, setChecking] = useState(false);
  const [probeFailed, setProbeFailed] = useState(false);
  const failuresRef = useRef(0);
  const tryAgainRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    failuresRef.current = 0;
    setVisible(false);
    setProbeFailed(false);
  }, [resetCounter]);

  useEffect(() => {
    const onFailure = () => {
      failuresRef.current += 1;
      if (failuresRef.current >= CONSECUTIVE_FAILURES_FOR_OVERLAY) {
        setVisible(true);
      }
    };
    const onRecovered = () => {
      failuresRef.current = 0;
      setVisible(false);
      setProbeFailed(false);
    };
    window.addEventListener(PROVIDER_FAILURE_EVENT, onFailure);
    window.addEventListener(PROVIDER_RECOVERED_EVENT, onRecovered);
    return () => {
      window.removeEventListener(PROVIDER_FAILURE_EVENT, onFailure);
      window.removeEventListener(PROVIDER_RECOVERED_EVENT, onRecovered);
    };
  }, []);

  useEffect(() => {
    if (visible) tryAgainRef.current?.focus();
  }, [visible]);

  if (!visible || lifecycleState !== 'active') return null;

  const tryAgain = async () => {
    setChecking(true);
    let reachable = false;
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 4000);
      const res = await fetch('/api/health', { signal: controller.signal, cache: 'no-store' });
      window.clearTimeout(timer);
      reachable = res.ok;
    } catch {
      reachable = false;
    }
    setChecking(false);
    // Always return to the desktop so the workstation is never held in a failure state.
    // Undelivered expressions remain where they were, with Retry available.
    failuresRef.current = reachable ? 0 : CONSECUTIVE_FAILURES_FOR_OVERLAY - 1;
    setProbeFailed(!reachable);
    setApiErrorBanner(null);
    setVisible(false);
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="twimc-provider-failure-title"
      aria-describedby="twimc-provider-failure-body"
      className="fixed inset-0 z-[19000] bg-black/92 text-white flex flex-col items-center justify-center gap-3 px-6 text-center"
    >
      <p id="twimc-provider-failure-title">Translation Services are temporarily unavailable.</p>
      <p id="twimc-provider-failure-body" className="text-sm text-white/70 max-w-[440px] leading-relaxed">
        Expressions cannot cross into other contexts until services are restored. Nothing has been
        delivered in your place. Notes remains available.
        {probeFailed && ' The workstation could not reach the service.'}
      </p>
      <div className="mt-4 flex items-center gap-5 text-sm">
        <button
          ref={tryAgainRef}
          type="button"
          onClick={() => void tryAgain()}
          disabled={checking}
          className="px-4 py-1.5 rounded-md bg-white/15 hover:bg-white/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white disabled:opacity-60 cursor-pointer"
        >
          {checking ? 'Checking…' : 'Return to Desktop'}
        </button>
        <button
          type="button"
          onClick={() => {
            setVisible(false);
            setLogoutConfirmOpen(true);
          }}
          className="text-white/75 hover:text-white underline-offset-2 hover:underline cursor-pointer"
        >
          Log Out Guest…
        </button>
      </div>
    </div>
  );
}
