import { SERVICE_UNAVAILABLE_LINE } from '../interactions/serviceStatus';
import { CAPACITY_EXHAUSTED_LINES, failureReasonOf, isCapacityExhaustedError } from '../interactions/capacityGate';
import { PredictiveBar } from '../components/PredictiveBar';
import { mailReplyRecipientKey, REPLY_DELAY_MS, selectRecipientReply } from '../interactions/recipientReplies';
import { useTranslationContext } from '../interactions/useTranslationContext';
import { Inbox, MailCheck, PenSquare, Reply, Send, FileText, Archive } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { PasteFeedbackStrip } from '../components/PasteFeedbackStrip';
import {
  MediatedMessageText,
  TranslationMessageFeedback,
} from '../components/TranslationMessageFeedback';
import {
  EXPRESSION_TRANSITION_MS,
  selectContextualReprimand,
  type OutgoingTranslationRecord,
} from '../interactions/correspondence';
import { useMediatedText } from '../interactions/useMediatedText';
import { resolveMailRelationship } from '../interactions/contextualLanguage';
import { resolveClientPolicyKey } from '../interactions/compatibility';
import { useOS } from '../state/OSContext';
import { useSession } from '../state/SessionContext';

type MailboxFolder = 'inbox' | 'sent' | 'drafts' | 'archive';

interface EmailItem {
  id: string;
  folder: MailboxFolder;
  fromName: string;
  fromAddress: string;
  toAddress: string;
  subject: string;
  date: string;
  unread?: boolean;
  body: string;
  replyContext?: string;
  translation?: OutgoingTranslationRecord;
}

const INITIAL_EMAILS: EmailItem[] = [
  {
    id: 'mail-1',
    folder: 'inbox',
    fromName: 'Prof. Henrik Lindholm',
    fromAddress: 'hlindholm@gsd.harvard.edu',
    toAddress: 'you@studio.edu',
    subject: 'Re: Studio pinup schedule & revised elevations',
    date: '10:42 AM',
    unread: true,
    body: `Hi,\n\nThanks for sending the preliminary drawings over. Could you please re-export all twelve sheets at 300 DPI with revised section markers before tomorrow morning's 9:00 AM review? I know it is short notice, but the visiting critic asked to see the updated sequence.\n\nBest,\nHenrik`,
  },
  {
    id: 'mail-2',
    folder: 'inbox',
    fromName: 'Jordan Mercer',
    fromAddress: 'jmercer@atelier-north.com',
    toAddress: 'you@studio.edu',
    subject: 'Just circling back on the deck',
    date: 'Yesterday',
    unread: false,
    body: `Hey there,\n\nHope this finds you well! Just wanted to bump this to the top of your inbox in case it slipped through the cracks. Let me know when you have a quick moment to sync on the deck I sent last Tuesday—no rush at all, whenever works on your end.\n\nWarmly,\nJordan`,
  },
  {
    id: 'mail-3',
    folder: 'inbox',
    fromName: 'Maya Patel · Talent Operations',
    fromAddress: 'mpatel@civicsystems.org',
    toAddress: 'you@studio.edu',
    subject: 'Next steps — Availability for 45-minute panel',
    date: 'Nov 28',
    unread: false,
    body: `Hello,\n\nThank you again for your thoughtful application. Our hiring committee would love to schedule a brief 45-minute conversation next week, plus a short take-home exercise beforehand. Could you share your availability across Tuesday through Friday?\n\nBest regards,\nMaya Patel`,
  },
  {
    id: 'mail-4',
    folder: 'drafts',
    fromName: 'You',
    fromAddress: 'you@studio.edu',
    toAddress: 'jmercer@atelier-north.com',
    subject: 'Re: Just circling back on the deck',
    date: 'Draft',
    body: 'As per my last email, the revised timeline is attached.',
  },
];

export function MailApp() {
  const { resetCounter, getSessionGeneration, isSessionGenerationCurrent, resourcePressure } = useSession();
  // Low Power Mode: replies still arrive in the mailbox, without a banner.
  const lowPowerRef = useRef(resourcePressure.lowPowerMode);
  lowPowerRef.current = resourcePressure.lowPowerMode;
  const { activeAppId, copyToClipboard, pushNotification, setContextMenu } = useOS();

  const [emails, setEmails] = useState<EmailItem[]>(INITIAL_EMAILS);
  const [folder, setFolder] = useState<MailboxFolder>('inbox');
  const [selectedId, setSelectedId] = useState<string>('mail-1');
  useEffect(() => {
    const open = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (typeof id !== 'string') return;
      setFolder('inbox');
      setIsComposing(false);
      setSelectedId(id);
    };
    window.addEventListener('twimc-open-mail', open);
    return () => window.removeEventListener('twimc-open-mail', open);
  }, []);
  const [isComposing, setIsComposing] = useState(false);
  const [composeTo, setComposeTo] = useState('hlindholm@gsd.harvard.edu');
  const [composeSubject, setComposeSubject] = useState(
    'Re: Studio pinup schedule & revised elevations',
  );
  const [replyReferenceBody, setReplyReferenceBody] = useState('');
  const [inspectedIds, setInspectedIds] = useState<Record<string, boolean>>({});
  const transitionTimersRef = useRef<Set<number>>(new Set());
  const repliedCorrespondentsRef = useRef<Set<string>>(new Set());

  /** one grounded reply per correspondent, or silence. */
  const scheduleReply = (toAddress: string, subject: string, deliveredText: string) => {
    const key = mailReplyRecipientKey(toAddress);
    if (!key || repliedCorrespondentsRef.current.has(key)) return;
    const reply = selectRecipientReply(key, deliveredText);
    if (!reply) return;
    repliedCorrespondentsRef.current.add(key);
    const source = INITIAL_EMAILS.find((e) => e.fromAddress === toAddress);
    const gen = getSessionGeneration();
    const timer = window.setTimeout(() => {
      transitionTimersRef.current.delete(timer);
      if (!isSessionGenerationCurrent(gen)) return;
      const time = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      const replyEmail: EmailItem = {
        id: `mail_reply_${Date.now()}`,
        folder: 'inbox',
        fromName: source?.fromName ?? toAddress,
        fromAddress: toAddress,
        toAddress: 'you@studio.edu',
        subject: subject.startsWith('Re:') ? subject : `Re: ${subject}`,
        date: time,
        unread: true,
        body: reply,
      };
      setEmails((prev) => [replyEmail, ...prev]);
      if (!lowPowerRef.current) pushNotification({
        appId: 'mail',
        title: source?.fromName ?? toAddress,
        subtitle: replyEmail.subject,
        body: reply.split('\n')[0],
      });
    }, EXPRESSION_TRANSITION_MS + REPLY_DELAY_MS + 2500);
    transitionTimersRef.current.add(timer);
  };
  const submittingLockRef = useRef(false);

  const clearTransitionTimers = () => {
    for (const t of transitionTimersRef.current) {
      window.clearTimeout(t);
    }
    transitionTimersRef.current.clear();
  };

  useEffect(() => {
    clearTransitionTimers();
    repliedCorrespondentsRef.current = new Set();
    setEmails(INITIAL_EMAILS);
    setFolder('inbox');
    setSelectedId('mail-1');
    setIsComposing(false);
    setComposeTo('hlindholm@gsd.harvard.edu');
    setComposeSubject('Re: Studio pinup schedule & revised elevations');
    setReplyReferenceBody('');
    setInspectedIds({});
  }, [resetCounter]);

  useEffect(() => {
    return () => {
      clearTransitionTimers();
    };
  }, []);

  const folderEmails = emails.filter((e) => e.folder === folder);
  const activeEmail =
    folderEmails.find((e) => e.id === selectedId) ?? folderEmails[0] ?? null;

  const composeRelationship = resolveMailRelationship(composeTo);
  const mediated = useMediatedText({
    appId: 'mail',
    recipientId: composeRelationship,
    recipientName: composeTo,
    relationshipContext: `Professional email recipient (${composeTo}), subject: ${composeSubject}`,
    autoTranslateMode: 'none',
    documentContext: `Subject: ${composeSubject}\nOriginal email:\n${replyReferenceBody || activeEmail?.body || ''}`,
  });

  useEffect(() => {
    if (activeAppId === 'mail') {
      mediated.bindMenuActions();
    }
  }, [activeAppId, mediated]);

  const contextRecipientName = isComposing
    ? composeTo
    : activeEmail?.translation?.destinationLabel || activeEmail?.fromAddress;
  useTranslationContext({
    appId: 'mail',
    recipientId: resolveMailRelationship(contextRecipientName),
    recipientName: contextRecipientName,
    viewMode: isComposing ? 'compose' : 'read',
  }, isComposing ? mediated.lastEventId : activeEmail?.translation?.eventId);

  const startReply = (email: EmailItem) => {
    setIsComposing(true);
    setComposeTo(email.fromAddress);
    setComposeSubject(
      email.subject.startsWith('Re:') ? email.subject : `Re: ${email.subject}`,
    );
    setReplyReferenceBody(email.body);
    mediated.setText('');
    setTimeout(() => mediated.textareaRef.current?.focus(), 40);
  };

  const startNewCompose = () => {
    setIsComposing(true);
    setComposeTo('jmercer@atelier-north.com');
    setComposeSubject('');
    setReplyReferenceBody('');
    mediated.setText('');
    setTimeout(() => mediated.textareaRef.current?.focus(), 40);
  };

  const executePendingSend = async (params: {
    emailId: string;
    operationId: string;
    sessionIdAtSubmit: string;
    sourceText: string;
    toAddress: string;
    subject: string;
    documentContext: string;
    sourceContextKind: Parameters<typeof mediated.translateCommittedTransmission>[0]['sourceContextKind'];
    parentEventId?: string;
    sessionGen: number;
  }) => {
    const {
      emailId,
      operationId,
      sessionIdAtSubmit,
      sourceText,
      toAddress,
      subject,
      documentContext,
      sourceContextKind,
      parentEventId,
      sessionGen,
    } = params;

    try {
      const { response, event } = await mediated.translateCommittedTransmission({
        sourceText,
        operationId,
        sessionIdAtSubmit,
        recipientId: resolveMailRelationship(toAddress),
        recipientName: toAddress,
        relationshipContext: `Professional email recipient (${toAddress}), subject: ${subject}`,
        documentContext,
        sourceContextKind,
        parentEventId,
      });

      if (!isSessionGenerationCurrent(sessionGen)) return;

      const reprimand = selectContextualReprimand({
        semantics: response.semantics,
        semanticsStatus: response.semanticsStatus,
        unchanged: response.unchanged,
        policyKey: response.policyKey,
        seed: `${emailId}:${response.translatedText}`,
        sessionId: sessionIdAtSubmit,
      });

      const sentTime = new Date().toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      });
      const nextPhase = response.unchanged ? 'delivered' : 'transitioning';

      setEmails((prev) =>
        prev.map((m) =>
          m.id === emailId
            ? {
                ...m,
                date: sentTime,
                body: response.translatedText,
                translation: {
                  ...(m.translation as OutgoingTranslationRecord),
                  phase: nextPhase,
                  translatedText: response.translatedText,
                  unchanged: response.unchanged,
                  semantics: response.semantics,
                  semanticsStatus: response.semanticsStatus,
                  sourceContextKind: response.sourceContextKind,
                  policyKey: response.policyKey,
                  eventId: event?.id,
                  reprimand,
                  errorMessage: undefined,
                  failureReason: undefined,
                  hasCompletedOperation: true,
                  transitionStartedAt: nextPhase === 'transitioning' ? Date.now() : undefined,
                },
              }
            : m,
        ),
      );

      scheduleReply(toAddress, subject, response.translatedText);

      if (nextPhase === 'transitioning') {
        const timer = window.setTimeout(() => {
          transitionTimersRef.current.delete(timer);
          if (!isSessionGenerationCurrent(sessionGen)) return;
          setEmails((prev) =>
            prev.map((m) =>
              m.id === emailId && m.translation?.phase === 'transitioning'
                ? {
                    ...m,
                    translation: { ...m.translation, phase: 'delivered' },
                  }
                : m,
            ),
          );
        }, EXPRESSION_TRANSITION_MS);
        transitionTimersRef.current.add(timer);
      }

      pushNotification({
        appId: 'mail',
        title: 'Mail',
        subtitle: `Sent to ${toAddress}`,
        body: response.translatedText,
      });
    } catch (err) {
      const errObj = err as Error & { name?: string };
      if (
        errObj.name === 'AbortError' ||
        errObj.name === 'SessionEndedError' ||
        !isSessionGenerationCurrent(sessionGen)
      ) {
        return;
      }

      setEmails((prev) =>
        prev.map((m) =>
          m.id === emailId && m.translation
            ? {
                ...m,
                date: 'Not delivered',
                translation: {
                  ...m.translation,
                  phase: 'failed',
                  errorMessage: isCapacityExhaustedError(err) ? CAPACITY_EXHAUSTED_LINES.send : SERVICE_UNAVAILABLE_LINE,
                  failureReason: failureReasonOf(err),
                },
              }
            : m,
        ),
      );
    }
  };

  const handleSend = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (submittingLockRef.current) return;
    if (!mediated.text.trim()) return;

    submittingLockRef.current = true;
    try {
      const sessionGen = getSessionGeneration();
      const toAddress = composeTo.trim() || 'recipient@organization.org';
      const subject = composeSubject.trim() || '(No Subject)';
      const docCtx = `Subject: ${subject}\nOriginal email:\n${replyReferenceBody}`;
      const prepared = mediated.prepareCommittedSend();
      if (!prepared.sourceText) return;

      const emailId = `sent_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

      if (prepared.preTranslatedPaste) {
        const pasteRec = prepared.preTranslatedPaste;
        const policyKey = resolveClientPolicyKey('mail', resolveMailRelationship(toAddress));
        const reprimand = selectContextualReprimand({
          semantics: pasteRec.semantics,
          semanticsStatus: pasteRec.semanticsStatus,
          unchanged: pasteRec.unchanged,
          policyKey,
          seed: `${emailId}:${prepared.sourceText}`,
          sessionId: prepared.sessionId,
        });
        const sentTime = new Date().toLocaleTimeString('en-US', {
          hour: 'numeric',
          minute: '2-digit',
        });
        const nextPhase = pasteRec.unchanged ? 'delivered' : 'transitioning';
        const sentEmail: EmailItem = {
          id: emailId,
          folder: 'sent',
          fromName: 'You',
          fromAddress: 'you@studio.edu',
          toAddress,
          subject,
          date: sentTime,
          body: prepared.sourceText,
          replyContext: docCtx,
          translation: {
            messageId: emailId,
            operationId: prepared.operationId,
            sessionId: prepared.sessionId,
            phase: nextPhase,
            originalText: pasteRec.originalPastedText,
            translatedText: prepared.sourceText,
            unchanged: pasteRec.unchanged,
            semantics: pasteRec.semantics,
            semanticsStatus: pasteRec.semanticsStatus,
            sourceContextKind: prepared.sourceContextKind,
            destinationApp: 'mail',
            destinationRecipientId: 'default',
            destinationLabel: toAddress,
            policyKey,
            eventId: pasteRec.eventId,
            reprimand,
            hasCompletedOperation: true,
            transitionStartedAt: nextPhase === 'transitioning' ? Date.now() : undefined,
          },
        };

        setEmails((prev) => [sentEmail, ...prev]);
        setIsComposing(false);
        setFolder('sent');
        setSelectedId(emailId);
        scheduleReply(toAddress, subject, prepared.sourceText);

        if (nextPhase === 'transitioning') {
          const timer = window.setTimeout(() => {
            transitionTimersRef.current.delete(timer);
            if (!isSessionGenerationCurrent(sessionGen)) return;
            setEmails((prev) =>
              prev.map((m) =>
                m.id === emailId && m.translation?.phase === 'transitioning'
                  ? {
                      ...m,
                      translation: { ...m.translation, phase: 'delivered' },
                    }
                  : m,
              ),
            );
          }, EXPRESSION_TRANSITION_MS);
          transitionTimersRef.current.add(timer);
        }

        pushNotification({
          appId: 'mail',
          title: 'Mail',
          subtitle: `Sent to ${toAddress}`,
          body: prepared.sourceText,
        });
        return;
      }

      const pendingEmail: EmailItem = {
        id: emailId,
        folder: 'sent',
        fromName: 'You',
        fromAddress: 'you@studio.edu',
        toAddress,
        subject,
        date: 'Sending…',
        body: prepared.sourceText,
        replyContext: docCtx,
        translation: {
          messageId: emailId,
          operationId: prepared.operationId,
          sessionId: prepared.sessionId,
          phase: 'pending',
          originalText: prepared.sourceText,
          sourceContextKind: prepared.sourceContextKind,
          destinationApp: 'mail',
          destinationRecipientId: 'default',
          destinationLabel: toAddress,
          hasCompletedOperation: false,
        },
      };

      setEmails((prev) => [pendingEmail, ...prev]);
      setIsComposing(false);
      setFolder('sent');
      setSelectedId(emailId);

      void executePendingSend({
        emailId,
        operationId: prepared.operationId,
        sessionIdAtSubmit: prepared.sessionId,
        sourceText: prepared.sourceText,
        toAddress,
        subject,
        documentContext: docCtx,
        sourceContextKind: prepared.sourceContextKind,
        parentEventId: prepared.parentEventId,
        sessionGen,
      });
    } finally {
      window.setTimeout(() => {
        submittingLockRef.current = false;
      }, 0);
    }
  };

  const handleRetryEmail = (email: EmailItem) => {
    const tr = email.translation;
    if (!tr || tr.phase !== 'failed' || tr.hasCompletedOperation) return;
    const sessionGen = getSessionGeneration();

    setEmails((prev) =>
      prev.map((m) =>
        m.id === email.id && m.translation
          ? {
              ...m,
              date: 'Sending…',
              translation: {
                ...m.translation,
                phase: 'pending',
                errorMessage: undefined,
                failureReason: undefined,
              },
            }
          : m,
      ),
    );

    void executePendingSend({
      emailId: email.id,
      operationId: tr.operationId,
      sessionIdAtSubmit: tr.sessionId,
      sourceText: tr.originalText,
      toAddress: email.toAddress,
      subject: email.subject,
      documentContext: email.replyContext ?? `Subject: ${email.subject}`,
      sourceContextKind: tr.sourceContextKind,
      sessionGen,
    });
  };

  const handleRestoreFailedEmailToComposer = (email: EmailItem) => {
    if (!email.translation || email.translation.phase !== 'failed') return;
    const original = email.translation.originalText;
    setEmails((prev) => prev.filter((m) => m.id !== email.id));
    setComposeTo(email.toAddress);
    setComposeSubject(email.subject === '(No Subject)' ? '' : email.subject);
    setIsComposing(true);
    mediated.setText(original);
    window.setTimeout(() => mediated.textareaRef.current?.focus(), 25);
  };

  const toggleInspect = (id: string) => {
    setInspectedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const pendingOutgoingCount = emails.filter(
    (e) => e.translation?.phase === 'pending',
  ).length;

  const folderNav: Array<{ id: MailboxFolder; label: string; icon: React.ReactNode }> = [
    { id: 'inbox', label: 'Inbox', icon: <Inbox className="w-4 h-4 text-[#007AFF]" /> },
    { id: 'sent', label: 'Sent', icon: <MailCheck className="w-4 h-4 text-[#007AFF]" /> },
    { id: 'drafts', label: 'Drafts', icon: <FileText className="w-4 h-4 text-[#6E6E73]" /> },
    { id: 'archive', label: 'Archive', icon: <Archive className="w-4 h-4 text-[#6E6E73]" /> },
  ];

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white text-[#1D1D1F]">
      {/* Unified Mail Toolbar */}
      <div className="h-[42px] shrink-0 px-3 border-b border-black/[0.08] bg-[#F6F6F8] flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={startNewCompose}
            className="px-2.5 py-1 rounded-[6px] hover:bg-black/[0.06] text-[12.5px] font-medium text-[#1D1D1F] flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <PenSquare className="w-3.5 h-3.5 text-[#007AFF]" />
            <span>New Message</span>
          </button>
          {activeEmail && !isComposing && activeEmail.folder !== 'sent' && (
            <button
              type="button"
              onClick={() => startReply(activeEmail)}
              className="px-2.5 py-1 rounded-[6px] hover:bg-black/[0.06] text-[12.5px] font-medium text-[#1D1D1F] flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Reply className="w-3.5 h-3.5 text-[#48484A]" />
              <span>Reply</span>
            </button>
          )}
        </div>

        <div className="text-[11.5px] text-[#6E6E73] tabular-nums">
          {pendingOutgoingCount > 0
            ? `Sending ${pendingOutgoingCount} message${pendingOutgoingCount > 1 ? 's' : ''}…`
            : mediated.isTranslating
              ? 'Updating draft…'
              : 'All Mailboxes'}
        </div>
      </div>

      {/* 3-Column Mail Body */}
      <div className="flex-1 min-h-0 flex">
        {/* Column 1: Mailboxes */}
        <aside className="w-[168px] shrink-0 bg-[#F2F2F5] border-r border-black/[0.08] p-2 space-y-0.5">
          <div className="px-2 py-1 text-[11px] font-semibold text-[#6E6E73]">Favorites</div>
          {folderNav.map((item) => {
            const count = emails.filter((e) => e.folder === item.id).length;
            const active = folder === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setFolder(item.id);
                  setIsComposing(false);
                }}
                className={`w-full px-2.5 py-1.5 rounded-[7px] flex items-center justify-between text-[13px] transition-colors ${
                  active ? 'bg-black/[0.08] font-medium' : 'hover:bg-black/[0.04]'
                }`}
              >
                <span className="flex items-center gap-2">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {count > 0 && (
                  <span className="text-[11px] text-[#6E6E73] tabular-nums">{count}</span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Column 2: Message List */}
        <div className="w-[265px] shrink-0 border-r border-black/[0.08] bg-white overflow-y-auto mac-scroll divide-y divide-black/[0.06]">
          {folderEmails.length === 0 ? (
            <div className="p-6 text-center text-[12.5px] text-[#6E6E73]">No Messages</div>
          ) : (
            folderEmails.map((email) => {
              const isSelected = activeEmail?.id === email.id && !isComposing;
              const tr = email.translation;
              return (
                <button
                  key={email.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(email.id);
                    setIsComposing(false);
                    setEmails((prev) =>
                      prev.map((m) => (m.id === email.id ? { ...m, unread: false } : m)),
                    );
                  }}
                  className={`w-full px-3.5 py-2.5 text-left transition-colors ${
                    isSelected ? 'bg-[#0A84FF] text-white' : 'hover:bg-black/[0.03]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 min-w-0">
                      {email.unread && !isSelected && (
                        <span className="w-2 h-2 rounded-full bg-[#007AFF] shrink-0" />
                      )}
                      <span className="text-[13px] font-semibold truncate">
                        {email.folder === 'sent' ? `To: ${email.toAddress}` : email.fromName}
                      </span>
                    </span>
                    <span
                      className={`text-[11px] shrink-0 tabular-nums ${
                        isSelected
                          ? 'text-white/80'
                          : tr?.phase === 'failed'
                            ? 'text-[#C9342B]'
                            : 'text-[#6E6E73]'
                      }`}
                    >
                      {email.date}
                    </span>
                  </div>
                  <div
                    className={`text-[12.5px] font-medium truncate mt-0.5 ${
                      isSelected ? 'text-white/95' : 'text-[#1D1D1F]'
                    }`}
                  >
                    {email.subject}
                  </div>
                  <div
                    className={`text-[12px] line-clamp-2 mt-0.5 leading-snug ${
                      isSelected ? 'text-white/75' : 'text-[#6E6E73]'
                    }`}
                  >
                    {email.body}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Column 3: Reading or Inline Compose Pane */}
        <div className="flex-1 min-w-0 flex flex-col bg-white overflow-y-auto mac-scroll">
          {isComposing ? (
            <form onSubmit={handleSend} className="flex-1 flex flex-col">
              <div className="px-5 py-2.5 border-b border-black/[0.07] space-y-1.5 text-[13px]">
                <div className="flex items-center gap-2 border-b border-black/[0.05] pb-1.5">
                  <span className="text-[#6E6E73] w-14 shrink-0">To:</span>
                  <input
                    type="text"
                    value={composeTo}
                    onChange={(e) => setComposeTo(e.target.value)}
                    className="flex-1 focus:outline-none text-[#1D1D1F]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[#6E6E73] w-14 shrink-0">Subject:</span>
                  <input
                    type="text"
                    value={composeSubject}
                    onChange={(e) => setComposeSubject(e.target.value)}
                    placeholder="Subject"
                    className="flex-1 focus:outline-none font-medium text-[#1D1D1F]"
                  />
                </div>
              </div>

              <PredictiveBar
                appId="mail"
                        recipientId={composeRelationship}
                        onInsert={(p) => {
                          const cur = mediated.text;
                          mediated.handleTextChange(cur.trim() ? `${cur.trimEnd()} ${p}` : p);
                          mediated.textareaRef.current?.focus();
                        }}
                      />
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
                placeholder="Write your message…"
                className={`flex-1 p-5 text-[13.5px] leading-[1.6] text-[#1D1D1F] resize-none focus:outline-none twimc-ime-pending ${
                  mediated.justSettled ? 'mac-text-settled' : ''
                }`}
              />

              {mediated.lastPasteFeedback && (
                <PasteFeedbackStrip
                  feedback={mediated.lastPasteFeedback}
                  onUndo={mediated.performUndo}
                  onDismiss={mediated.dismissPasteFeedback}
                />
              )}

              <div className="px-5 py-3 border-t border-black/[0.07] bg-[#FAFAFB] flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setIsComposing(false)}
                  className="px-3 py-1.5 rounded-[7px] text-[12.5px] text-[#6E6E73] hover:bg-black/[0.05] cursor-pointer"
                >
                  Discard
                </button>
                <button
                  type="submit"
                  disabled={!mediated.text.trim()}
                  className={`px-3.5 py-1.5 rounded-[7px] text-[12.5px] font-medium flex items-center gap-1.5 transition-colors ${
                    mediated.text.trim()
                      ? 'bg-[#007AFF] hover:bg-[#0066D6] text-white cursor-pointer'
                      : 'bg-black/[0.07] text-black/30 cursor-default'
                  }`}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              </div>
            </form>
          ) : activeEmail ? (
            <div className="p-6 flex-1 flex flex-col">
              <div className="pb-4 border-b border-black/[0.07]">
                <h2 className="text-[17px] font-semibold text-[#1D1D1F] leading-snug">
                  {activeEmail.subject}
                </h2>
                <div className="mt-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-[#E5E5EA] text-[#48484A] text-[12px] font-semibold flex items-center justify-center shrink-0">
                      {activeEmail.fromName
                        .split(' ')
                        .slice(0, 2)
                        .map((p) => p[0])
                        .join('')}
                    </div>
                    <div>
                      <div className="text-[13px] font-semibold text-[#1D1D1F]">
                        {activeEmail.fromName}
                      </div>
                      <div className="text-[11.5px] text-[#6E6E73]">
                        To: {activeEmail.toAddress}
                      </div>
                    </div>
                  </div>
                  <span className="text-[12px] text-[#6E6E73] tabular-nums">
                    {activeEmail.date}
                  </span>
                </div>

                {activeEmail.translation && (
                  <div className="mt-3 pt-2.5 border-t border-black/[0.05]">
                    <TranslationMessageFeedback
                      record={activeEmail.translation}
                      variant="email"
                      isExpanded={Boolean(inspectedIds[activeEmail.id])}
                      onToggleInspect={() => toggleInspect(activeEmail.id)}
                      onRetry={() => handleRetryEmail(activeEmail)}
                      onRestoreToComposer={() =>
                        handleRestoreFailedEmailToComposer(activeEmail)
                      }
                    />
                  </div>
                )}
              </div>

              <div
                onCopy={() => {
                  const selected = window.getSelection()?.toString() || '';
                  if (!selected.trim()) return;
                  const isAcademic = activeEmail.fromAddress.endsWith('.edu');
                  const tr = activeEmail.translation;
                  const wasTranslated = Boolean(
                    activeEmail.folder === 'sent' &&
                      (!tr || (!tr.unchanged && tr.phase !== 'pending' && tr.phase !== 'failed')),
                  );
                  copyToClipboard(selected, 'mail', activeEmail.fromAddress, {
                    sourcePolicyKey:
                      activeEmail.folder === 'sent' ? tr?.policyKey ?? 'mail:default' : 'mail:incoming',
                    sourceRegister: wasTranslated ? tr?.semantics?.targetRegister : undefined,
                    sourceContextKind: wasTranslated
                      ? 'previously_translated_message'
                      : isAcademic
                        ? 'academic_correspondence'
                        : 'professional_correspondence',
                    sourceRelationship: activeEmail.fromName,
                    parentEventId: tr?.eventId,
                    wasPreviouslyTranslated: wasTranslated,
                  });
                }}
                onContextMenu={
                  activeEmail.translation &&
                  activeEmail.translation.phase !== 'pending' &&
                  activeEmail.translation.phase !== 'failed'
                    ? (e) => {
                        const tr = activeEmail.translation as OutgoingTranslationRecord;
                        e.preventDefault();
                        setContextMenu({
                          x: e.clientX,
                          y: e.clientY,
                          items: [
                            {
                              label: inspectedIds[activeEmail.id]
                                ? 'Hide Original Expression'
                                : 'Show Original Expression',
                              onClick: () => toggleInspect(activeEmail.id),
                            },
                            { divider: true, label: '' },
                            {
                              label: 'Copy Resulting Text',
                              onClick: () =>
                                copyToClipboard(activeEmail.body, 'mail', activeEmail.toAddress, {
                                  sourcePolicyKey: tr.policyKey ?? 'mail:default',
                                  sourceRegister: tr.semantics?.targetRegister,
                                  sourceContextKind: tr.unchanged
                                    ? 'unmediated_personal_composition'
                                    : 'previously_translated_message',
                                  sourceRelationship: activeEmail.toAddress,
                                  parentEventId: tr.eventId,
                                  wasPreviouslyTranslated: !tr.unchanged,
                                }),
                            },
                            {
                              label: 'Copy Original Expression',
                              onClick: () =>
                                copyToClipboard(
                                  tr.originalText,
                                  'mail',
                                  activeEmail.toAddress,
                                  {
                                    sourcePolicyKey: 'unmediated:original',
                                    sourceRegister: tr.semantics?.sourceRegister,
                                    sourceContextKind: 'unmediated_personal_composition',
                                    sourceRelationship: activeEmail.toAddress,
                                    wasPreviouslyTranslated: false,
                                  },
                                ),
                            },
                          ],
                        });
                      }
                    : undefined
                }
                className="py-5 text-[13.5px] leading-[1.65] text-[#1D1D1F] whitespace-pre-wrap select-text flex-1"
              >
                {activeEmail.translation ? (
                  <MediatedMessageText
                    text={activeEmail.body}
                    record={activeEmail.translation}
                  />
                ) : (
                  activeEmail.body
                )}
              </div>

              {activeEmail.folder !== 'sent' && (
                <div className="pt-4 border-t border-black/[0.06]">
                  <button
                    type="button"
                    onClick={() => startReply(activeEmail)}
                    className="px-3.5 py-1.5 rounded-[7px] bg-black/[0.05] hover:bg-black/[0.09] text-[12.5px] font-medium text-[#1D1D1F] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Reply className="w-3.5 h-3.5" />
                    <span>Reply to {activeEmail.fromName}</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-[13px] text-[#6E6E73]">
              No Message Selected
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
