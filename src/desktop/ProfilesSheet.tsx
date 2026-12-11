import { useEffect, useRef, useState } from 'react';
import { getProfileImportCompletionLabel } from '../interactions/correspondence';
import { useSession } from '../state/SessionContext';

/**
 * the same person, held by the workstation in three contexts. Read-only:
 * it shows the profile store as it stands (authored profiles and any identity
 * reconstruction performed by import). It makes no requests and changes nothing.
 */
const ORDER: Array<{ id: string; name: string; language: string; where: string }> = [
  { id: 'profile_notes', name: 'me', language: 'Personal', where: 'Notes · About me (unfiltered)' },
  { id: 'profile_dating', name: 'Alex Rivera, 26', language: 'Romantic', where: 'Felt · Profile' },
  { id: 'profile_resume', name: 'Alex Rivera', language: 'Professional', where: 'Résumé · Profile' },
];

export function ProfilesSheet() {
  const { profiles, resetCounter, lifecycleState } = useSession();
  const [open, setOpen] = useState(false);
  const doneRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener('twimc-profiles', show);
    return () => window.removeEventListener('twimc-profiles', show);
  }, []);
  useEffect(() => setOpen(false), [resetCounter]);
  useEffect(() => {
    if (open) doneRef.current?.focus();
  }, [open]);

  if (!open || lifecycleState !== 'active') return null;

  return (
    <div
      className="fixed inset-0 z-[9300] bg-black/25 flex items-center justify-center p-6"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Profiles on This Computer"
        className="w-full max-w-[960px] max-h-[calc(100vh-140px)] flex flex-col rounded-[12px] bg-[#F5F5F7] shadow-[0_18px_50px_rgba(0,0,0,0.3),0_0_0_0.5px_rgba(0,0,0,0.2)] text-[#1D1D1F] overflow-hidden"
      >
        <div className="px-4 pt-3.5 pb-2.5 border-b border-black/[0.08]">
          <h2 className="text-[13px] font-semibold">Profiles on This Computer</h2>
          <p className="mt-0.5 text-[11px] text-[#57575C]">One user. Each context holds its own description.</p>
        </div>
        <div className="flex-1 min-h-0 overflow-auto mac-scroll grid grid-cols-3 divide-x divide-black/[0.08]">
          {ORDER.map((slot) => {
            const profile = profiles.find((p) => p.id === slot.id);
            const rec = profile?.lastImportRecord ?? null;
            const source = rec ? profiles.find((p) => p.id === rec.sourceProfileId) : null;
            const reconstructed = Boolean(rec && !rec.unchanged);
            return (
              <section key={slot.id} className="p-4 bg-white min-w-0" aria-label={`${slot.language} profile`}>
                <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#6E6E73]">{slot.language}</div>
                <div className="mt-1 text-[15px] font-semibold">{slot.name}</div>
                <div className="text-[11px] text-[#6E6E73]">{slot.where}</div>
                <p
                  className={`mt-3 text-[12.5px] leading-relaxed select-text ${reconstructed ? 'twimc-translated twimc-tone-light' : ''}`}
                >
                  {profile?.currentDescription || '—'}
                </p>
                {rec && (
                  <div className="mt-3 pt-2 border-t border-black/[0.07] text-[10.5px] text-[#57575C] space-y-0.5">
                    <div>
                      Reconstructed from {source?.label ?? rec.sourceLabel}.{' '}
                      {getProfileImportCompletionLabel(rec.semantics, rec.semanticsStatus, rec.unchanged)}
                    </div>
                    {rec.semantics && rec.semantics.discardedMeanings.length > 0 && (
                      <div className="text-[#A5560A] font-medium">
                        Discarded: {rec.semantics.discardedMeanings.map((m) => m.description).join('; ')}
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
        <div className="px-4 py-2.5 border-t border-black/[0.08] flex justify-end">
          <button
            ref={doneRef}
            type="button"
            onClick={() => setOpen(false)}
            className="px-3.5 py-1 rounded-[6px] bg-[#007AFF] hover:bg-[#0066D6] text-white text-[12.5px] font-medium cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
