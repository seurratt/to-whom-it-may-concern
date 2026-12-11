import { useEffect } from 'react';
import { CONTEXTUAL_LANGUAGE_NAMES } from '../interactions/contextualLanguage';
import { useOS } from '../state/OSContext';

export function TranslationSettingsApp() {
  const {
    activeAppId,
    lastWorkspaceContextLanguage,
    openApp,
    registerEditorActions,
    registerTranslationTarget,
  } = useOS();

  useEffect(() => {
    if (activeAppId !== 'translation-settings') return;
    registerEditorActions('translation-settings', {});
    registerTranslationTarget('translation-settings', { canShowOriginal: false });
  }, [activeAppId, registerEditorActions, registerTranslationTarget]);

  const contextValueLabel =
    lastWorkspaceContextLanguage && lastWorkspaceContextLanguage.isEstablished
      ? `${lastWorkspaceContextLanguage.code} · ${lastWorkspaceContextLanguage.label}${
          lastWorkspaceContextLanguage.appName
            ? ` (${lastWorkspaceContextLanguage.appName})`
            : ''
        }`
      : 'No active correspondence or document context';

  return (
    <div className="h-full flex flex-col bg-[#F5F5F7] text-[#1D1D1F] select-none">
      <div className="px-5 py-4 border-b border-black/[0.08] bg-white">
        <h1 className="text-[14px] font-semibold tracking-tight text-[#1D1D1F]">
          Translation Settings
        </h1>
        <p className="mt-0.5 text-[11.5px] text-[#6E6E73]">
          System-level contextual mediation configuration for this public workstation.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        <div className="rounded-[10px] border border-black/[0.08] bg-white divide-y divide-black/[0.07]">
          <div className="px-4 py-3 flex items-center justify-between gap-4">
            <div>
              <div className="text-[12.5px] font-medium text-[#1D1D1F]">Translation Services</div>
              <div className="text-[11px] text-[#6E6E73]">
                Governs movement of expressions between social and institutional contexts.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked="true"
              aria-label="Translation Services"
              onClick={() => window.dispatchEvent(new Event('twimc-disable'))}
              className="relative w-[38px] h-[22px] rounded-full bg-[#34C759] shrink-0 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007AFF]"
            >
              <span className="absolute top-[2px] right-[2px] w-[18px] h-[18px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.3)]" />
            </button>
          </div>

          <div className="px-4 py-3 flex items-center justify-between gap-4">
            <div>
              <div className="text-[12.5px] font-medium text-[#1D1D1F]">Contextual mediation</div>
              <div className="text-[11px] text-[#6E6E73]">
                Applies destination expectations across correspondence, paste, and profile import.
              </div>
            </div>
            <div className="text-[12px] font-semibold text-[#1D1D1F] shrink-0">Active</div>
          </div>

          <div className="px-4 py-3 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-[12.5px] font-medium text-[#1D1D1F]">
                Current contextual language
              </div>
              <div className="text-[11px] text-[#6E6E73] truncate">
                {lastWorkspaceContextLanguage && lastWorkspaceContextLanguage.isEstablished
                  ? lastWorkspaceContextLanguage.determinedBy
                  : 'Open Mail, Messages, Felt, Pages, Résumé, or Notes to establish context.'}
              </div>
            </div>
            <div className="text-[12px] font-medium text-[#3A3A3C] text-right shrink-0">
              {contextValueLabel}
            </div>
          </div>
        </div>

        <div className="rounded-[10px] border border-black/[0.08] bg-white px-4 py-3">
          <div className="text-[12.5px] font-medium text-[#1D1D1F]">Contextual languages</div>
          <div className="text-[11px] text-[#6E6E73]">Selected by recipient. Not configurable on this workstation.</div>
          <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[12px]" aria-label="Contextual languages">
            {CONTEXTUAL_LANGUAGE_NAMES.map((l) => {
              const current = lastWorkspaceContextLanguage?.code === l.code;
              return (
                <li key={l.code} className={`flex items-center gap-2 ${current ? 'text-[#1D1D1F] font-medium' : 'text-[#6E6E73]'}`}>
                  <span className="w-3 text-center" aria-hidden="true">{current ? '✓' : ''}</span>
                  <span className="tabular-nums text-[10.5px] tracking-[0.06em] w-8">{l.code}</span>
                  <span>{l.name}</span>
                  {current && <span className="sr-only">(current)</span>}
                </li>
              );
            })}
          </ul>
        </div>

        <div className="rounded-[10px] border border-black/[0.08] bg-white px-4 py-3 flex items-center justify-between gap-4">
          <div>
            <div className="text-[12.5px] font-medium text-[#1D1D1F]">Translation History</div>
            <div className="text-[11px] text-[#6E6E73]">
              Inspect completed translation records, provenance chains, and semantic changes.
            </div>
          </div>
          <button
            type="button"
            onClick={() => openApp('translation-history')}
            className="px-3 py-1.5 rounded-[7px] bg-[#F2F2F5] hover:bg-[#E5E5EA] border border-black/[0.09] text-[12px] font-medium text-[#1D1D1F] shrink-0 cursor-pointer"
          >
            Translation History…
          </button>
        </div>
      </div>
    </div>
  );
}
