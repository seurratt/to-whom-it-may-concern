import { ArrowRight, History } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { formatSemanticFidelityLabel } from '../interactions/correspondence';
import {
  formatDestinationContextLabel,
  formatOperationLabel,
  formatSourceContextLabel,
} from '../interactions/provenance';
import { useOS } from '../state/OSContext';
import { useSession } from '../state/SessionContext';
import type { SessionTranslationEvent } from '../types/os';

function formatTimestamp(ts: number): string {
  return new Date(ts).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}

function truncatePreview(value: string, max = 96): string {
  const normalized = value.replace(/\s+/g, ' ').trim();
  if (normalized.length <= max) return normalized;
  return `${normalized.slice(0, max - 1)}…`;
}

function getSemanticStatusSummary(evt: SessionTranslationEvent): {
  label: string;
  toneClass: string;
} {
  if (evt.unchanged) {
    return { label: `${formatSemanticFidelityLabel(evt.semantics, evt.semanticsStatus, evt.unchanged)} · Unchanged`, toneClass: 'text-[#6E6E73]' };
  }
  const rel = formatSemanticFidelityLabel(evt.semantics, evt.semanticsStatus, evt.unchanged);
  const discarded = evt.semantics?.discardedMeanings.length ?? 0;
  const introduced = evt.semantics?.introducedMeanings.length ?? 0;
  const parts = [rel];
  if (discarded > 0) {
    parts.push(`${discarded} discarded`);
  }
  if (introduced > 0) {
    parts.push(`${introduced} introduced`);
  }
  return {
    label: parts.join(' · '),
    toneClass: discarded > 0 ? 'text-[#8A5A19]' : 'text-[#3A3A3C]',
  };
}

export function TranslationHistoryApp() {
  const { accounting, events } = useSession();
  const {
    activeAppId,
    selectedHistoryEventId,
    setSelectedHistoryEventId,
    openTranslationInfo,
    selectTranslationInfoEvent,
    registerTranslationTarget,
    registerEditorActions,
  } = useOS();

  const records = useMemo(
    () => accounting.completedOperations
      .map((operation) => events.find((event) => event.id === operation.id)!)
      .filter(Boolean).sort((a, b) => b.timestamp - a.timestamp),
    [accounting.completedOperations, events],
  );

  useEffect(() => {
    if (activeAppId !== 'translation-history') return;
    registerEditorActions('translation-history', {});
  }, [activeAppId, registerEditorActions]);

  useEffect(() => {
    registerTranslationTarget('translation-history', {
      eventId: records.find((event) => event.id === selectedHistoryEventId)?.id,
      canShowOriginal: false,
    });
  }, [records, registerTranslationTarget, selectedHistoryEventId]);

  const handleSelectRow = (evt: SessionTranslationEvent) => {
    setSelectedHistoryEventId(evt.id);
    openTranslationInfo(evt.id, { focus: true });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (records.length === 0) return;
    const currentIndex = records.findIndex((r) => r.id === selectedHistoryEventId);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIdx = currentIndex < 0 ? 0 : Math.min(records.length - 1, currentIndex + 1);
      const next = records[nextIdx];
      setSelectedHistoryEventId(next.id);
      selectTranslationInfoEvent(next.id);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIdx = currentIndex < 0 ? 0 : Math.max(0, currentIndex - 1);
      const prev = records[prevIdx];
      setSelectedHistoryEventId(prev.id);
      selectTranslationInfoEvent(prev.id);
    } else if (e.key === 'Enter' && selectedHistoryEventId) {
      e.preventDefault();
      openTranslationInfo(selectedHistoryEventId, { focus: true });
    }
  };

  return (
    <div
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="h-full flex flex-col bg-[#FFFFFF] text-[#1D1D1F] outline-none select-none"
    >
      {/* Window Toolbar */}
      <div className="px-4 py-2.5 bg-[#F5F5F7] border-b border-black/[0.08] flex items-center justify-between gap-4 shrink-0">
        <div className="min-w-0">
          <div className="text-[13px] font-semibold tracking-tight text-[#1D1D1F]">
            Translation History
          </div>
          <div className="text-[11px] text-[#6E6E73]">
            Completed contextual translation operations recorded during this guest session
          </div>
        </div>
        <div className="text-[11.5px] text-[#6E6E73] tabular-nums shrink-0">
          {records.length === 1 ? '1 record' : `${records.length} records`}
        </div>
      </div>

      {/* Content */}
      {records.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
          <History className="w-7 h-7 text-[#AEAEB2] mb-2.5" strokeWidth={1.6} />
          <div className="text-[13.5px] font-medium text-[#1D1D1F]">
            No translation records available.
          </div>
          <p className="mt-1 max-w-[360px] text-[12px] text-[#6E6E73] leading-relaxed">
            Completed correspondence transmissions, contextual pastes, document revisions, and
            profile imports from this session appear here.
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto divide-y divide-black/[0.07]">
          {records.map((evt) => {
            const isSelected = selectedHistoryEventId === evt.id;
            const status = getSemanticStatusSummary(evt);
            return (
              <div
                key={evt.id}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    handleSelectRow(evt);
                  }
                }}
                onFocus={() => setSelectedHistoryEventId(evt.id)}
                onClick={() => handleSelectRow(evt)}
                onDoubleClick={() => openTranslationInfo(evt.id, { focus: true })}
                className={`px-4 py-3 cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-[#0A84FF]/[0.09]'
                    : 'hover:bg-black/[0.025]'
                }`}
              >
                <div className="flex items-center justify-between gap-3 text-[11px] text-[#6E6E73]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-medium text-[#1D1D1F]">
                      {formatOperationLabel(evt.initiatingOperation)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={status.toneClass}>{status.label}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 tabular-nums">
                    <span>{formatTimestamp(evt.timestamp)}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelectRow(evt);
                      }}
                      className="text-[#007AFF] hover:underline font-medium cursor-pointer"
                    >
                      Inspect…
                    </button>
                  </div>
                </div>

                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-[#1D1D1F]">
                  <span>{formatSourceContextLabel(evt)}</span>
                  <ArrowRight className="w-3 h-3 text-[#6E6E73] shrink-0" />
                  <span>{formatDestinationContextLabel(evt)}</span>
                </div>

                <div className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11.5px]">
                  <div className="min-w-0">
                    <span className="text-[#6E6E73]">Source: </span>
                    <span className="text-[#3A3A3C] select-text">
                      {truncatePreview(evt.sourceText)}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[#6E6E73]">Result: </span>
                    <span className="text-[#1D1D1F] select-text">
                      {truncatePreview(evt.translatedText)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
