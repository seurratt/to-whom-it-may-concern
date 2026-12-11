import { useEffect, useRef } from 'react';
import {
  RECORDED_COMPARISON,
  RECORDED_COMPARISON_CONTEXTS,
  RECORDED_EQUIVALENT_LABEL,
} from '../interactions/recordedTranslations';

/** the same expression, recorded in four contexts. No requests are made. */
export function RecordedEquivalentsSheet({ onClose }: { onClose: () => void }) {
  const doneRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    doneRef.current?.focus();
  }, []);
  return (
    <div
      className="fixed inset-0 z-[9300] bg-black/25 flex items-center justify-center p-6"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Recorded equivalents"
        className="w-full max-w-[1040px] max-h-[calc(100vh-140px)] flex flex-col rounded-[12px] bg-[#F5F5F7] shadow-[0_18px_50px_rgba(0,0,0,0.3),0_0_0_0.5px_rgba(0,0,0,0.2)] text-[#1D1D1F] overflow-hidden"
      >
        <div className="px-4 pt-3.5 pb-2.5 border-b border-black/[0.08]">
          <h2 className="text-[13px] font-semibold">Things I actually want to say — {RECORDED_EQUIVALENT_LABEL.toLowerCase()}s</h2>
          <p className="mt-0.5 text-[11px] text-[#57575C] leading-snug">
            Equivalents recorded on this workstation before this session. Each context requires its own.
          </p>
        </div>
        <div className="flex-1 min-h-0 overflow-auto mac-scroll">
          <table className="w-full text-left text-[11.5px] leading-snug border-collapse">
            <thead className="sticky top-0 bg-[#F5F5F7] z-10">
              <tr className="text-[10px] uppercase tracking-[0.07em] text-[#6E6E73]">
                <th className="px-3 py-2 font-semibold w-[22%]">Personal · as written</th>
                {RECORDED_COMPARISON_CONTEXTS.map((c) => (
                  <th key={c.code} className="px-3 py-2 font-semibold">
                    {c.language}
                    <span className="block normal-case tracking-normal font-normal text-[#6E6E73]">{c.recipient}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {RECORDED_COMPARISON.map((row) => (
                <tr key={row.original} className="border-t border-black/[0.07] align-top">
                  <td className="px-3 py-2.5 text-[#1D1D1F] bg-[#FFFDF5]">{row.original}</td>
                  {RECORDED_COMPARISON_CONTEXTS.map((c) => {
                    const eq = row.byContext[c.code];
                    const changed = eq.text !== row.original;
                    return (
                      <td key={c.code} className="px-3 py-2.5 bg-white">
                        <div className={changed ? 'twimc-translated twimc-tone-light' : ''}>{eq.text}</div>
                        <div className="mt-1 text-[10px] text-[#57575C]">{eq.completion}</div>
                        {eq.discarded.length > 0 && (
                          <div className="mt-0.5 text-[10px] text-[#A5560A] font-medium">
                            Discarded: {eq.discarded.join(', ')}
                          </div>
                        )}
                        {eq.introduced && eq.introduced.length > 0 && (
                          <div className="mt-0.5 text-[10px] text-[#3B4FB8]">Introduced: {eq.introduced.join(', ')}</div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-2.5 border-t border-black/[0.08] flex justify-end">
          <button
            ref={doneRef}
            type="button"
            onClick={onClose}
            className="px-3.5 py-1 rounded-[6px] bg-[#007AFF] hover:bg-[#0066D6] text-white text-[12.5px] font-medium cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
