import { useMemo } from 'react';
import { useSession } from '../state/SessionContext';
import type { AppId } from '../types/os';

/**
 * predictions learn the translated language.
 *
 * Suggestions are drawn only from this guest's previously authorized
 * expressions in this same context: equivalents that were actually delivered
 * to this recipient. No model call. Selecting a prediction inserts it into the
 * composer; it is never sent automatically. Appears after two crossings in the
 * context (imposed → anticipated → internalised).
 */
export const PREDICTION_THRESHOLD = 2;

export function selectPredictions(
  events: Array<{
    sessionId: string;
    destinationApp: AppId;
    destinationRecipientId: string;
    translatedText: string;
    countsAsCompletedOperation?: boolean;
    initiatingOperation?: string;
    timestamp: number;
  }>,
  sessionId: string,
  appId: AppId,
  recipientId: string,
  limit = 3,
): string[] {
  const relevant = events
    .filter(
      (e) =>
        e.sessionId === sessionId &&
        e.destinationApp === appId &&
        e.destinationRecipientId === recipientId &&
        e.countsAsCompletedOperation &&
        (e.initiatingOperation === 'send' || e.initiatingOperation === 'paste') &&
        e.translatedText.trim().length > 0,
    )
    .sort((a, b) => b.timestamp - a.timestamp);
  if (relevant.length < PREDICTION_THRESHOLD) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const e of relevant) {
    const text = e.translatedText.trim();
    if (text.length > 120 || seen.has(text)) continue;
    seen.add(text);
    out.push(text);
    if (out.length >= limit) break;
  }
  return out;
}

export function PredictiveBar({
  appId,
  recipientId,
  onInsert,
}: {
  appId: AppId;
  recipientId: string;
  onInsert: (text: string) => void;
}) {
  const { events, sessionId } = useSession();
  const predictions = useMemo(
    () => selectPredictions(events, sessionId, appId, recipientId),
    [events, sessionId, appId, recipientId],
  );
  if (predictions.length === 0) return null;
  return (
    <div
      role="toolbar"
      aria-label="Predictions"
      className="flex items-stretch divide-x divide-black/[0.1] border-t border-black/[0.06] bg-[#F2F2F4] text-[12px] text-[#1D1D1F]"
    >
      {predictions.map((p) => (
        <button
          key={p}
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onInsert(p)}
          aria-label={`Insert prediction: ${p}`}
          className="flex-1 min-w-0 px-3 py-1.5 truncate hover:bg-black/[0.05] cursor-pointer text-center"
        >
          {p}
        </button>
      ))}
    </div>
  );
}
