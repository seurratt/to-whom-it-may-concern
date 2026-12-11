import { Printer } from 'lucide-react';
import { useSession } from '../state/SessionContext';

export function EditorialArtifactApp() {
  const { events, deletedTraces, sessionId } = useSession();

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#F3F0E8] text-[#171614]">
      {/* Quiet Preview-style Toolbar */}
      <div className="h-[38px] shrink-0 px-4 border-b border-black/[0.1] bg-[#EAE6DC] flex items-center justify-between text-[12px]">
        <span className="font-medium tracking-tight">
          Translation_Log.palimpsest · {events.length} transformations · {deletedTraces.length}{' '}
          erased drafts
        </span>
        <button
          type="button"
          onClick={() => window.print()}
          className="px-2.5 py-1 rounded-[5px] hover:bg-black/[0.07] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Print Proof</span>
        </button>
      </div>

      {/* Broadsheet Palimpsest Sheet */}
      <div className="flex-1 overflow-y-auto mac-scroll p-8">
        <article
          className="max-w-[740px] mx-auto bg-[#FCFBF7] border border-black/15 shadow-sm p-10 space-y-8"
          style={{ fontFamily: 'var(--mac-font-serif)' }}
        >
          <header className="border-b border-black/20 pb-5 flex items-baseline justify-between gap-4">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#6A655C]">
                Session Palimpsest · {sessionId}
              </div>
              <h1 className="text-[24px] font-semibold tracking-tight mt-1">
                To Whom It May Concern
              </h1>
            </div>
            <div className="text-[11.5px] font-mono text-[#6A655C] tabular-nums text-right">
              {new Date().toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </div>
          </header>

          {events.length === 0 && deletedTraces.length === 0 ? (
            <p className="text-[14px] text-[#6A655C] italic py-8">
              No expressions have been mediated in this session yet. Interact with Mail,
              Messages, Felt, Pages, or Résumé to accumulate typographic strata.
            </p>
          ) : (
            <div className="space-y-7">
              {events.map((evt, idx) => (
                <section
                  key={evt.id}
                  className="grid grid-cols-[120px_1fr] gap-5 border-b border-black/[0.08] pb-6"
                >
                  {/* Marginalia */}
                  <div className="text-[11px] font-mono text-[#6A655C] space-y-1 tabular-nums pt-1">
                    <div className="font-semibold text-[#171614]">
                      {String(idx + 1).padStart(2, '0')} / {evt.appId}
                    </div>
                    <div>to: {evt.recipientName || evt.recipientId}</div>
                    <div>via: {evt.interactionType}</div>
                    <div>{evt.latencyMs} ms</div>
                  </div>

                  {/* Superimposed Source & Target */}
                  <div className="space-y-2.5">
                    <p className="text-[14px] leading-relaxed text-[#7A7469] line-through decoration-[#B91C1C]/55 decoration-[1.25px] select-text">
                      {evt.sourceText}
                    </p>
                    <p className="text-[16px] leading-relaxed text-[#171614] select-text">
                      {evt.translatedText}
                    </p>
                  </div>
                </section>
              ))}

              {deletedTraces.length > 0 && (
                <section className="pt-2 space-y-3">
                  <h2 className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#6A655C]">
                    Erased / Backspaced Fragments
                  </h2>
                  <div className="space-y-2">
                    {deletedTraces.map((trace) => (
                      <div
                        key={trace.id}
                        className="text-[13px] font-mono text-[#8B857B] bg-black/[0.03] px-3 py-1.5"
                      >
                        <span className="opacity-60 mr-2">[{trace.appId}]</span>
                        <span className="line-through">{trace.text}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </article>
      </div>
    </div>
  );
}
