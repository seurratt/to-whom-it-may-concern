import { useEffect } from 'react';
import { useSession } from '../state/SessionContext';

export function SessionModals() {
  const {
    lifecycleState,
    logoutConfirmOpen,
    setLogoutConfirmOpen,
    logoutGuestSession,
    inactivityWarningOpen,
    inactivitySecondsRemaining,
    continueGuestSession,
  } = useSession();

  useEffect(() => {
    if (!logoutConfirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLogoutConfirmOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [logoutConfirmOpen, setLogoutConfirmOpen]);

  if (lifecycleState !== 'active') return null;

  return (
    <>
      {logoutConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-confirm-title"
          className="fixed inset-0 z-[9800] flex items-center justify-center bg-black/30 backdrop-blur-[2px] p-4"
        >
          <div className="w-full max-w-[330px] rounded-[13px] bg-[#F5F5F7]/96 backdrop-blur-2xl shadow-[0_24px_60px_rgba(0,0,0,0.38),0_0_0_0.5px_rgba(0,0,0,0.18)] p-5 text-[#1D1D1F] select-none">
            <h2
              id="logout-confirm-title"
              className="text-[14px] font-semibold text-center text-[#1D1D1F]"
            >
              Are you sure you want to log out?
            </h2>
            <p className="mt-2 text-[12px] leading-[1.45] text-center text-[#48484A]">
              Your temporary guest session and locally stored activity will be cleared, and this
              workstation will return to the login screen.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setLogoutConfirmOpen(false)}
                className="flex-1 py-1.5 px-3 rounded-[7px] bg-black/[0.07] hover:bg-black/[0.11] text-[13px] font-medium text-[#1D1D1F] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={logoutGuestSession}
                className="flex-1 py-1.5 px-3 rounded-[7px] bg-[#007AFF] hover:bg-[#0066D6] text-[13px] font-medium text-white shadow-xs transition-colors cursor-pointer"
              >
                Log Out
              </button>
            </div>
          </div>
        </div>
      )}

      {inactivityWarningOpen && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="inactivity-warning-title"
          className="fixed inset-0 z-[9900] flex items-center justify-center bg-black/35 backdrop-blur-[2px] p-4"
        >
          <div className="w-full max-w-[340px] rounded-[13px] bg-[#F5F5F7]/96 backdrop-blur-2xl shadow-[0_24px_60px_rgba(0,0,0,0.42),0_0_0_0.5px_rgba(0,0,0,0.18)] p-5 text-[#1D1D1F] select-none">
            <h2
              id="inactivity-warning-title"
              className="text-[14px] font-semibold text-center text-[#1D1D1F]"
            >
              Your guest session is about to end.
            </h2>
            <p className="mt-2 text-[12px] leading-[1.45] text-center text-[#48484A]">
              No recent activity was detected. Returning to the public workstation login screen in{' '}
              <span className="font-semibold tabular-nums text-[#1D1D1F]">
                {inactivitySecondsRemaining}s
              </span>
              .
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={logoutGuestSession}
                className="flex-1 py-1.5 px-3 rounded-[7px] bg-black/[0.07] hover:bg-black/[0.11] text-[13px] font-medium text-[#1D1D1F] transition-colors cursor-pointer"
              >
                Log Out
              </button>
              <button
                type="button"
                onClick={continueGuestSession}
                className="flex-1 py-1.5 px-3 rounded-[7px] bg-[#007AFF] hover:bg-[#0066D6] text-[13px] font-medium text-white shadow-xs transition-colors cursor-pointer"
              >
                Continue Session
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
