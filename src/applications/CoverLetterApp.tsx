import { useTranslationContext } from '../interactions/useTranslationContext';
import { AlignLeft, Send } from 'lucide-react';
import { SubmissionSheet } from '../components/SubmissionSheet';
import { useDocumentSubmission } from '../interactions/useDocumentSubmission';
import { useEffect, useState } from 'react';
import { PasteFeedbackStrip } from '../components/PasteFeedbackStrip';
import { useMediatedText } from '../interactions/useMediatedText';
import { useOS } from '../state/OSContext';
import { useSession } from '../state/SessionContext';

const INITIAL_BODY = `Dear Hiring Committee,

I am writing to express my interest in the Design Technologist position at Civic Systems Studio. Over the past three years, I have worked across architectural prototyping, interactive web interfaces, and small-team product delivery.

`;

export function CoverLetterApp() {
  const { resetCounter } = useSession();
  const { activeAppId, setContextMenu } = useOS();
  const [docTitle, setDocTitle] = useState('Cover_Letter_Draft.pages');

  const mediated = useMediatedText({
    appId: 'cover-letter',
    recipientId: 'default',
    recipientName: 'Hiring Committee · Civic Systems Studio',
    relationshipContext: 'Institutional hiring committee reading a formal cover letter.',
    initialText: INITIAL_BODY,
    // Composition is unmediated; the document crosses at Submit (and pasted spans at Paste).
    autoTranslateMode: 'none',
    debounceMs: 1200,
    documentContext: 'Cover letter for Design Technologist role at Civic Systems Studio.',
  });

  const submission = useDocumentSubmission({
    appId: 'cover-letter',
    recipientId: 'default',
    destinationLabel: 'Civic Systems Studio',
    recipientName: 'Hiring Committee · Civic Systems Studio',
    relationshipContext: 'Institutional hiring committee reading a formal cover letter.',
    documentContext: 'Cover letter for Design Technologist role at Civic Systems Studio.',
  });

  useEffect(() => {
    setDocTitle('Cover_Letter_Draft.pages');
    mediated.setText(INITIAL_BODY);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetCounter]);

  useEffect(() => {
    if (activeAppId === 'cover-letter') {
      mediated.bindMenuActions();
    }
  }, [activeAppId, mediated]);

  useTranslationContext({ appId: 'cover-letter' }, mediated.lastEventId);

  const wordCount = mediated.text.trim() ? mediated.text.trim().split(/\s+/).length : 0;

  return (
    <div className="relative flex-1 min-h-0 flex flex-col bg-[#E8E8EB] text-[#1D1D1F]">
      {submission.open && (
        <SubmissionSheet
          state={submission.state}
          title="Submit Application — Design Technologist"
          destinationLabel="Civic Systems Studio"
          onClose={submission.close}
          onRetry={() => void submission.submit(mediated.text)}
        />
      )}
      {/* Pages-inspired Format Toolbar */}
      <div className="h-[40px] shrink-0 px-3.5 border-b border-black/[0.08] bg-[#F5F5F7] flex items-center justify-between text-[12px]">
        <div className="flex items-center gap-3 min-w-0">
          <input
            type="text"
            value={docTitle}
            onChange={(e) => setDocTitle(e.target.value)}
            className="bg-transparent font-medium text-[#1D1D1F] focus:outline-none focus:bg-white px-1.5 py-0.5 rounded-[4px] w-[195px] truncate"
          />
          <span className="text-[#6E6E73] tabular-nums">
            {mediated.isTranslating ? 'Establishing equivalent…' : `${wordCount} words`}
          </span>
        </div>

        <div className="flex items-center gap-2 text-[#48484A]">
          <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/[0.05] text-[11.5px]">
            <AlignLeft className="w-3 h-3" />
            Source Serif · 11 pt
          </span>
          {submission.lastSubmitted && (
            <button
              type="button"
              onClick={submission.reopen}
              className="px-2 py-1 rounded-[5px] hover:bg-black/[0.06] text-[#48484A] cursor-pointer"
            >
              Submitted · View
            </button>
          )}
          <button
            type="button"
            onClick={() => void submission.submit(mediated.text)}
            disabled={!mediated.text.trim() || submission.state.status === 'pending'}
            className="px-2.5 py-1 rounded-[5px] bg-[#007AFF] hover:bg-[#0066D6] text-white font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-default"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Submit Application…</span>
          </button>
        </div>
      </div>

      {mediated.lastPasteFeedback && (
        <PasteFeedbackStrip
          feedback={mediated.lastPasteFeedback}
          onUndo={mediated.performUndo}
          onDismiss={mediated.dismissPasteFeedback}
        />
      )}

      {/* Paper Canvas */}
      <div className="flex-1 overflow-y-auto mac-scroll py-7 px-6">
        <div
          className={`max-w-[640px] min-h-[680px] mx-auto bg-white shadow-[0_2px_14px_rgba(0,0,0,0.1)] px-14 py-12 flex flex-col transition-colors ${
            mediated.justSettled ? 'mac-text-settled' : ''
          }`}
        >
          <div className="pb-5 mb-6 border-b border-black/[0.08] flex items-baseline justify-between text-[12px] text-[#6E6E73]">
            <div>
              <div className="text-[15px] font-semibold text-[#1D1D1F]">Alex Rivera</div>
              <div>Cambridge, MA · arivera@studio.edu</div>
            </div>
            <div className="tabular-nums">November 30, 2026</div>
          </div>

          <textarea
            ref={(el) => {
              mediated.textareaRef.current = el;
            }}
            value={mediated.text}
            onChange={(e) => mediated.handleTextChange(e.target.value)}
            onCopy={(e) => mediated.performCopy(e)}
            onCut={(e) => mediated.performCut(e)}
            onPaste={(e) => {
              void mediated.performPaste(e);
            }}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
                e.preventDefault();
                mediated.performUndo();
              } else if (e.altKey && e.key.toLowerCase() === 'z') {
                e.preventDefault();
                mediated.restoreOriginal();
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              setContextMenu({
                x: e.clientX,
                y: e.clientY,
                items: [
                  { label: 'Undo', shortcut: '⌘Z', onClick: () => mediated.performUndo() },
                  { divider: true, label: '' },
                  { label: 'Cut', shortcut: '⌘X', onClick: () => mediated.performCut() },
                  { label: 'Copy', shortcut: '⌘C', onClick: () => mediated.performCopy() },
                  {
                    label: 'Paste',
                    shortcut: '⌘V',
                    onClick: () => void mediated.performPaste(),
                  },
                  { divider: true, label: '' },
                  {
                    label: 'Select All',
                    shortcut: '⌘A',
                    onClick: () => mediated.textareaRef.current?.select(),
                  },
                ],
              });
            }}
            placeholder="Continue writing your cover letter…"
            style={{ fontFamily: 'var(--mac-font-serif)' }}
            className="flex-1 min-h-[460px] w-full text-[14.5px] leading-[1.72] text-[#1D1D1F] bg-transparent resize-none focus:outline-none"
          />

          <div className="pt-6 text-[14px] text-[#1D1D1F]" style={{ fontFamily: 'var(--mac-font-serif)' }}>
            <div>Sincerely,</div>
            <div className="mt-3 font-medium">Alex Rivera</div>
          </div>
        </div>
      </div>
    </div>
  );
}
