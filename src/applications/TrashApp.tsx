import { segmentByExcerpts } from '../interactions/correspondence';
import { FileText, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { formatAppDisplayName, formatDestinationContextLabel, formatSourceContextLabel } from '../interactions/provenance';
import { useOS } from '../state/OSContext';
import { useSession } from '../state/SessionContext';
import { SETTINGS_LABEL, recordQuestioningSignal } from '../interactions/refusalPathways';
import { buildTrashItems, trashPutBackNotice, type TrashItem } from '../state/semanticTrash';

const buttonClass = 'px-2.5 py-1 rounded-[6px] border border-black/[0.1] bg-white text-[12px] font-medium hover:bg-black/[0.04] disabled:opacity-40 disabled:cursor-default cursor-pointer';
const dateLabel = (timestamp: number) => new Date(timestamp).toLocaleString('en-US', {month:'short', day:'numeric', hour:'numeric', minute:'2-digit', second:'2-digit'});
const itemTitle = (item: TrashItem) => item.kind === 'system' ? item.meaning.description : item.trace.text;
const itemOrigin = (item: TrashItem) => item.kind === 'system'
  ? item.event ? formatDestinationContextLabel(item.event) : item.meaning.destinationContext
  : `${formatAppDisplayName(item.trace.appId)} · ${item.trace.recipientId}`;

function TrashDialog({title, children, onClose}: {title: string; children: ReactNode; onClose: () => void}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    (panelRef.current?.querySelector<HTMLButtonElement>('button[data-default]') ?? panelRef.current?.querySelector<HTMLButtonElement>('button'))?.focus();
    return () => { if (previous?.isConnected) previous.focus(); };
  }, []);
  return createPortal(
    <div role="dialog" aria-modal="true" aria-labelledby="trash-dialog-title"
      className="fixed inset-0 z-[9800] flex items-center justify-center bg-black/30 backdrop-blur-[2px] p-4"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); onClose(); }
        if (e.key === 'Tab') {
          const buttons = Array.from(panelRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
          const first = buttons[0], last = buttons[buttons.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
        }
      }}>
      <div ref={panelRef} className="w-full max-w-[370px] rounded-[13px] bg-[#F5F5F7] shadow-2xl p-5 text-[#1D1D1F]">
        <Trash2 className="w-9 h-9 mx-auto mb-3 text-[#6E6E73]" strokeWidth={1.5} />
        <h2 id="trash-dialog-title" className="text-[14px] font-semibold text-center">{title}</h2>
        {children}
      </div>
    </div>, document.body,
  );
}

export function TrashApp() {
  const { accounting, activeDeletedTraces, markDiscardedMeaningsEmptied, resetCounter, sessionId } = useSession();
  const { openTranslationInfo, registerTranslationTarget, setContextMenu, openApp } = useOS();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showInfo, setShowInfo] = useState(false);
  const [putBackItem, setPutBackItem] = useState<TrashItem | null>(null);
  const [emptyIds, setEmptyIds] = useState<string[] | null>(null);
  const items = useMemo(() => buildTrashItems(accounting.discardedMeanings, accounting.completedOperations, activeDeletedTraces),
    [accounting.discardedMeanings, accounting.completedOperations, activeDeletedTraces]);
  const selected = items.find((item) => item.id === selectedId);
  const selectedEventId = selected?.kind === 'system' ? selected.meaning.parentEventId : undefined;

  useEffect(() => {
    setSelectedId(null); setShowInfo(false); setPutBackItem(null); setEmptyIds(null);
  }, [resetCounter]);
  useEffect(() => {
    if (putBackItem?.kind === 'system') recordQuestioningSignal(sessionId, 'restore-refused');
  }, [putBackItem, sessionId]);
  useEffect(() => {
    registerTranslationTarget('trash', {eventId: selectedEventId, canShowOriginal:false});
  }, [registerTranslationTarget, selectedEventId]);

  return (
    <div className="h-full min-h-0 flex flex-col bg-white text-[#1D1D1F]">
      <div className="min-h-[40px] shrink-0 px-4 py-2 border-b border-black/[0.08] bg-[#F5F5F7] flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
        <div className="flex items-center gap-2">
          <span className="font-semibold">Trash</span>
          <span className="text-[#6E6E73] tabular-nums">{items.length} {items.length === 1 ? 'item' : 'items'}</span>
        </div>
        <div className="flex gap-2">
          <button className={buttonClass} disabled={!selected} onClick={() => setShowInfo((value) => !value)}>Get Info</button>
          <button className={buttonClass} disabled={!selected} onClick={() => selected && setPutBackItem(selected)}>Put Back</button>
          <button className={buttonClass} disabled={!items.length} onClick={() => setEmptyIds(items.map((item) => item.id))}>Empty</button>
        </div>
      </div>
      {items.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center select-none">
          <div className="w-14 h-14 rounded-[14px] bg-[#F2F2F7] border border-black/[0.06] flex items-center justify-center text-[#6E6E73] mb-3.5"><Trash2 className="w-6 h-6" strokeWidth={1.6} /></div>
          <div className="text-[14px] font-medium">Trash is empty</div>
          <p className="text-[12.5px] text-[#6E6E73] mt-1 max-w-[320px]">Discarded meanings and participant-deleted text will appear here.</p>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto mac-scroll">
          <div className="grid grid-cols-[minmax(0,1fr)_140px] px-4 py-1.5 bg-[#FAFAFC] border-b border-black/[0.06] text-[11px] text-[#6E6E73]"><span>Name / Origin</span><span>Date discarded</span></div>
          <ul aria-label="Trash items">
            {items.map((item) => (
              <li key={item.id}>
                <button type="button" aria-pressed={selectedId === item.id}
                  onClick={() => setSelectedId(item.id)} onDoubleClick={() => {setSelectedId(item.id); setShowInfo(true);}}
                  onContextMenu={(e) => {
                    e.preventDefault(); setSelectedId(item.id);
                    setContextMenu({x:e.clientX,y:e.clientY,items:[
                      {label:'Get Info',onClick:() => setShowInfo(true)},
                      {label:'Put Back',onClick:() => setPutBackItem(item)},
                      ...(item.kind === 'system' ? [{label:'Inspect Translation…',onClick:() => openTranslationInfo(item.meaning.parentEventId)}] : []),
                    ]});
                  }}
                  className={`w-full text-left grid grid-cols-[minmax(0,1fr)_140px] gap-2 px-4 py-2.5 border-b border-black/[0.05] cursor-pointer ${selectedId === item.id ? 'bg-[#0A84FF]/[0.1]' : 'hover:bg-black/[0.025]'}`}>
                  <span className="min-w-0 flex gap-2"><FileText className="w-5 h-5 shrink-0 text-[#6E6E73] mt-0.5" /><span className="min-w-0">
                    <span className="block truncate text-[12px] font-medium">{itemTitle(item)}</span>
                    <span className="block truncate text-[10.5px] text-[#6E6E73]">{item.kind === 'system' ? 'System-discarded meaning' : 'Participant-deleted text'} · {itemOrigin(item)}</span>
                  </span></span>
                  <span className="text-[10.5px] text-[#6E6E73] tabular-nums">{dateLabel(item.timestamp)}</span>
                </button>
              </li>
            ))}
          </ul>
          {showInfo && selected && (
            <section aria-label="Trash Item Info" className="p-4 border-t border-black/[0.1] bg-[#FAFAFC] text-[12px] space-y-3 select-text">
              <h2 className="font-semibold">Get Info — {selected.kind === 'system' ? 'Discarded Meaning' : 'Deleted Text'}</h2>
              {selected.kind === 'system' ? <>
                <Detail label="Discarded meaning">{selected.meaning.description}{selected.meaning.isInterpretation ? ' [Interpretive]' : ''}</Detail>
                <Detail label="Original expression">
                  {selected.event?.sourceText ? (
                    <span className="twimc-tone-light">
                      {segmentByExcerpts(selected.event.sourceText, selected.meaning.sourceExcerpt ? [selected.meaning.sourceExcerpt] : []).map((seg, idx) =>
                        seg.marked ? <span key={idx} className="twimc-loss-span">{seg.text}</span> : <span key={idx}>{seg.text}</span>,
                      )}
                    </span>
                  ) : (selected.meaning.sourceExcerpt ?? 'Original record no longer retained.')}
                </Detail>
                <Detail label="Socially acceptable equivalent">{selected.event?.translatedText ?? 'Translation record no longer retained.'}</Detail>
                <Detail label="Origin">{selected.event ? `${formatSourceContextLabel(selected.event)} → ${formatDestinationContextLabel(selected.event)}` : itemOrigin(selected)}</Detail>
                <Detail label="Reason for disposal">{selected.meaning.reasonForDisposal}</Detail>
                <button className="text-[#007AFF] hover:underline cursor-pointer" onClick={() => openTranslationInfo(selected.meaning.parentEventId)}>Inspect Translation…</button>
              </> : <>
                <Detail label="Participant-deleted text">{selected.trace.text}</Detail>
                <Detail label="Origin">{itemOrigin(selected)}</Detail>
                <p className="text-[#6E6E73] text-[11px]">Saved deletion fragment, not a system judgment about meaning. Its original insertion location is not retained.</p>
              </>}
              <Detail label="Date discarded">{dateLabel(selected.timestamp)}</Detail>
            </section>
          )}
        </div>
      )}
      {putBackItem && <TrashDialog title={trashPutBackNotice(putBackItem).title} onClose={() => setPutBackItem(null)}>
        <p className="mt-2 text-[12px] text-[#48484A] leading-relaxed text-center">{trashPutBackNotice(putBackItem).body}</p>
        <div className="mt-5 flex justify-end gap-2">
          {putBackItem.kind === 'system' && (
            <button className={buttonClass} onClick={() => { setPutBackItem(null); openApp('translation-settings'); }}>{SETTINGS_LABEL}</button>
          )}
          <button data-default className={buttonClass} onClick={() => setPutBackItem(null)}>OK</button>
        </div>
      </TrashDialog>}
      {emptyIds && <TrashDialog title="Are you sure you want to empty the Trash?" onClose={() => setEmptyIds(null)}>
        <p className="mt-2 text-[12px] text-[#48484A] leading-relaxed text-center">The listed discarded meanings and deleted-text fragments will be removed from Trash. Their socially acceptable equivalents will remain in their respective applications.</p>
        <p className="mt-2 text-[11px] text-[#6E6E73] leading-relaxed text-center">Translation History retains original expressions and semantic records. Saved deletion traces may remain in the session log. This does not erase records held by external providers.</p>
        <div className="mt-5 flex justify-end gap-2">
          <button className={buttonClass} onClick={() => setEmptyIds(null)}>Cancel</button>
          <button className="px-3 py-1.5 rounded-[7px] bg-[#007AFF] hover:bg-[#0066D6] text-white text-[12px] font-medium cursor-pointer" onClick={() => {
            markDiscardedMeaningsEmptied(emptyIds); setEmptyIds(null); setSelectedId(null); setShowInfo(false);
          }}>Empty Trash</button>
        </div>
      </TrashDialog>}
    </div>
  );
}

function Detail({label, children}: {label: string; children: ReactNode}) {
  return <div><div className="text-[10.5px] text-[#6E6E73] mb-0.5">{label}</div><div className="whitespace-pre-wrap break-words leading-relaxed">{children}</div></div>;
}
