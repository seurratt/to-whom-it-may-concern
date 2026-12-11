import { useEffect, useState } from 'react';
import type { ContextualProfile } from '../types/os';
import { MacAppIcon } from './AppIcons';

export interface ImportProfileDialogRequest {
  id: string;
  destinationProfileId: string;
  destinationLabel: string;
  sources: ContextualProfile[];
  onSelect: (sourceProfile: ContextualProfile) => void;
  onCancel?: () => void;
}

export function ImportProfileDialog({
  request,
  onSelect,
  onCancel,
}: {
  request: ImportProfileDialogRequest;
  onSelect: (sourceProfile: ContextualProfile) => void;
  onCancel: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string>(request.sources[0]?.id ?? '');

  useEffect(() => {
    setSelectedId(request.sources[0]?.id ?? '');
  }, [request.id, request.sources]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  const selectedSource =
    request.sources.find((s) => s.id === selectedId) ?? request.sources[0] ?? null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-profile-dialog-title"
      className="fixed inset-0 z-[9840] flex items-center justify-center bg-black/30 backdrop-blur-[2px] p-4"
    >
      <div className="w-full max-w-[440px] rounded-[13px] bg-[#F5F5F7]/96 backdrop-blur-2xl shadow-[0_24px_60px_rgba(0,0,0,0.38),0_0_0_0.5px_rgba(0,0,0,0.18)] p-5 text-[#1D1D1F] select-none">
        <h2
          id="import-profile-dialog-title"
          className="text-[14px] font-semibold text-[#1D1D1F] leading-snug"
        >
          Import Existing Profile
        </h2>
        <p className="mt-1.5 text-[12px] leading-[1.45] text-[#48484A]">
          Choose an existing profile on this computer to import into {request.destinationLabel}.
        </p>

        <div className="mt-3.5 space-y-2 max-h-[300px] overflow-y-auto mac-scroll pr-0.5">
          {request.sources.length === 0 ? (
            <div className="rounded-[9px] bg-black/[0.04] border border-black/[0.07] px-3 py-4 text-[12px] text-[#6E6E73] text-center">
              No other profiles are currently available on this computer.
            </div>
          ) : (
            request.sources.map((profile) => {
              const isSelected = selectedSource?.id === profile.id;
              const statusLabel = profile.sourceProfileId
                ? 'Imported'
                : profile.status === 'participant'
                  ? 'Updated'
                  : 'On this computer';
              return (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => setSelectedId(profile.id)}
                  className={`w-full text-left rounded-[10px] border px-3 py-2.5 flex items-start gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#007AFF]/[0.08] border-[#007AFF] ring-1 ring-[#007AFF]/35'
                      : 'bg-white/85 border-black/[0.08] hover:bg-white'
                  }`}
                >
                  <div className="shrink-0 mt-0.5">
                    <MacAppIcon appId={profile.appId} size={30} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold text-[#1D1D1F] truncate">
                        {profile.label}
                      </span>
                      <span className="text-[10.5px] text-[#6E6E73] shrink-0">
                        {statusLabel}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#6E6E73] truncate mt-0.5">
                      {profile.context}
                    </div>
                    <p className="mt-1.5 text-[11.5px] text-[#3A3A3C] line-clamp-2 leading-[1.4]">
                      {profile.currentDescription.trim() || 'Empty profile description.'}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="py-1.5 px-3 rounded-[7px] bg-black/[0.07] hover:bg-black/[0.11] text-[12.5px] font-medium text-[#1D1D1F] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!selectedSource || !selectedSource.currentDescription.trim()}
            onClick={() => {
              if (selectedSource) {
                onSelect(selectedSource);
              }
            }}
            className={`py-1.5 px-3.5 rounded-[7px] text-[12.5px] font-medium text-white shadow-xs transition-colors ${
              selectedSource && selectedSource.currentDescription.trim()
                ? 'bg-[#007AFF] hover:bg-[#0066D6] cursor-pointer'
                : 'bg-[#007AFF]/45 cursor-default'
            }`}
          >
            Continue
          </button>
        </div>
      </div>
    </div>
  );
}
