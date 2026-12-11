import { useSession } from '../state/SessionContext';

export function DisclosureSheet() {
  const { lifecycleState, enterGuestSession } = useSession();

  if (lifecycleState === 'active') return null;

  const handleContinueAsGuest = () => {
    try {
      const rootEl = document.documentElement;
      if (rootEl && typeof rootEl.requestFullscreen === 'function' && !document.fullscreenElement) {
        const result = rootEl.requestFullscreen();
        if (result && typeof result.catch === 'function') {
          result.catch(() => {
            // Browser denied or blocked fullscreen; continue gracefully
          });
        }
      }
    } catch {
      // Fullscreen API unavailable in this environment; continue gracefully
    }
    enterGuestSession();
  };

  return (
    <main
      aria-label="Public Access Workstation Login"
      className="fixed inset-0 z-[10000] bg-[#0B0C0E] text-[#ECECEE] flex flex-col justify-between px-6 py-10 sm:px-12 sm:py-12 select-none"
    >
      <div className="flex items-center justify-between text-[12px] tracking-[0.02em] text-[#787880]">
        <span>To Whom It May Concern</span>
        <span>Guest Workstation</span>
      </div>

      <section className="w-full max-w-[460px] mx-auto my-auto">
        <div className="w-10 h-10 rounded-[10px] border border-white/12 bg-white/[0.04] flex items-center justify-center text-[#D1D1D6] mb-6">
          <svg
            viewBox="0 0 24 24"
            className="w-5 h-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <circle cx="12" cy="8.25" r="3.25" />
            <path d="M5.5 19.25c.9-3.1 3.45-4.75 6.5-4.75s5.6 1.65 6.5 4.75" strokeLinecap="round" />
          </svg>
        </div>

        <h1 className="text-[22px] font-medium tracking-[-0.015em] text-[#F5F5F7]">
          Public Access Workstation
        </h1>

        <div className="mt-5 space-y-3.5 text-[14px] leading-[1.6] text-[#AEAEB2]">
          <p className="text-[#D1D1D6]">
            This computer is available for temporary guest use.
          </p>
          <p>
            Applications, contacts, conversations, profiles, and documents are simulated. No real
            correspondence or applications are transmitted.
          </p>
          <p>
            Text entered during this session may be processed by a configured external language
            model. Do not enter personal, confidential, or sensitive information.
          </p>
          <p>Occasional visual disturbances are part of the experience.</p>
          <p>Please log out when you have finished using this computer.</p>
        </div>

        <div className="mt-8 flex items-center gap-4">
          <button
            type="button"
            onClick={handleContinueAsGuest}
            className="px-5 py-2.5 rounded-[7px] bg-[#F5F5F7] hover:bg-white active:bg-[#E5E5EA] text-[#111214] text-[13.5px] font-medium tracking-[-0.005em] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Continue as Guest
          </button>
        </div>
      </section>

      <div className="flex items-center justify-between text-[11.5px] text-[#636366]">
        <span>No account or sign-in required</span>
        <span>Temporary local session</span>
      </div>
    </main>
  );
}
