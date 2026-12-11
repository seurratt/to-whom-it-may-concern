import { SERVICE_UNAVAILABLE_LINE } from '../interactions/serviceStatus';
import { CAPACITY_EXHAUSTED_LINES, failureReasonOf, isCapacityExhaustedError } from '../interactions/capacityGate';
import { scrollContainerToEnd } from '../state/windowLayout';
import { PredictiveBar } from '../components/PredictiveBar';
import { REPLY_DELAY_MS, selectRecipientReply, type ReplyRecipientKey } from '../interactions/recipientReplies';
import { RECORDED_CLAIRE_SLEEP, RECORDED_MOM_REST } from '../interactions/recordedTranslations';
import { useTranslationContext } from '../interactions/useTranslationContext';
import { ArrowUp, Search } from 'lucide-react';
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
import { useOS } from '../state/OSContext';
import { useSession } from '../state/SessionContext';

interface SmsMessage {
  id: string;
  sender: 'me' | 'them';
  text: string;
  time: string;
  translation?: OutgoingTranslationRecord;
}

interface ConversationThread {
  recipientId: 'mom' | 'best-friend' | 'acquaintance';
  name: string;
  subtitle: string;
  avatarUrl?: string;
  initials: string;
  avatarTone: string;
  messages: SmsMessage[];
}

const INITIAL_THREADS: ConversationThread[] = [
  {
    recipientId: 'mom',
    name: 'Mom',
    subtitle: 'Mobile',
    avatarUrl: '/src/assets/images/contact_avatar_mom_1796032909471.jpg',
    initials: 'M',
    avatarTone: 'bg-[#8E8E93]',
    messages: [
      {
        id: 'mom-1',
        sender: 'them',
        text: 'Hi sweetheart, just checking in. Are you sleeping enough this week?',
        time: 'Yesterday 7:15 PM',
      },
      {
        id: 'mom-2',
        sender: 'me',
        text: 'Yes! Getting plenty of rest, promise ❤️',
        time: 'Yesterday 7:40 PM',
        translation: RECORDED_MOM_REST,
      },
      {
        id: 'mom-3',
        sender: 'them',
        text: 'Good. Make sure you eat something warm tonight, don’t work too late.',
        time: '9:08 AM',
      },
    ],
  },
  {
    recipientId: 'best-friend',
    name: 'Claire',
    subtitle: 'iMessage',
    avatarUrl: '/src/assets/images/contact_avatar_claire_1796032909006.jpg',
    initials: 'C',
    avatarTone: 'bg-[#5856D6]',
    messages: [
      {
        id: 'bf-1',
        sender: 'them',
        text: 'wait are you alive?? haven’t heard from you since crit',
        time: 'Yesterday 4:12 PM',
      },
      {
        id: 'bf-2',
        sender: 'me',
        text: RECORDED_CLAIRE_SLEEP.translatedText!,
        time: 'Yesterday 4:19 PM',
        translation: RECORDED_CLAIRE_SLEEP,
      },
      {
        id: 'bf-3',
        sender: 'them',
        text: 'how are you feeling today fr',
        time: '11:20 AM',
      },
    ],
  },
  {
    recipientId: 'acquaintance',
    name: 'Sam Kowalski',
    subtitle: 'iMessage',
    initials: 'SK',
    avatarTone: 'bg-[#7D8590]',
    messages: [
      {
        id: 'acq-1',
        sender: 'them',
        text: 'Hey! Long time no talk—hope your semester is going well. Are you around next week to catch up over coffee?',
        time: '10:05 AM',
      },
    ],
  },
];

function relationshipForRecipient(id: ConversationThread['recipientId']): string {
  if (id === 'mom') return 'Mother / Parent';
  if (id === 'best-friend') return 'Best friend';
  return 'Acquaintance / former classmate';
}

export function MessagesApp() {
  const { resetCounter, getSessionGeneration, isSessionGenerationCurrent } = useSession();
  const { activeAppId, copyToClipboard, registerTranslationTarget, setContextMenu } = useOS();

  const [threads, setThreads] = useState<ConversationThread[]>(INITIAL_THREADS);
  const [selectedId, setSelectedId] = useState<ConversationThread['recipientId']>('mom');
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectedIds, setInspectedIds] = useState<Record<string, boolean>>({});
  const endRef = useRef<HTMLDivElement | null>(null);
  const transitionTimersRef = useRef<Set<number>>(new Set());
  const repliedThreadsRef = useRef<Set<string>>(new Set());
  const [typingThread, setTypingThread] = useState<string | null>(null);

  /** one grounded reply per thread, or silence. */
  const scheduleReply = (recipientId: ConversationThread['recipientId'], deliveredText: string) => {
    if (repliedThreadsRef.current.has(recipientId)) return;
    const reply = selectRecipientReply(`messages:${recipientId}` as ReplyRecipientKey, deliveredText);
    if (!reply) return;
    repliedThreadsRef.current.add(recipientId);
    const gen = getSessionGeneration();
    const typingAt = EXPRESSION_TRANSITION_MS + 900;
    const t1 = window.setTimeout(() => {
      transitionTimersRef.current.delete(t1);
      if (isSessionGenerationCurrent(gen)) setTypingThread(recipientId);
    }, typingAt);
    const t2 = window.setTimeout(() => {
      transitionTimersRef.current.delete(t2);
      if (!isSessionGenerationCurrent(gen)) return;
      setTypingThread(null);
      const time = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      setThreads((prev) =>
        prev.map((t) =>
          t.recipientId === recipientId
            ? { ...t, messages: [...t.messages, { id: `reply_${Date.now()}`, sender: 'them', text: reply, time }] }
            : t,
        ),
      );
    }, EXPRESSION_TRANSITION_MS + REPLY_DELAY_MS);
    transitionTimersRef.current.add(t1);
    transitionTimersRef.current.add(t2);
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
    repliedThreadsRef.current = new Set();
    setTypingThread(null);
    setThreads(INITIAL_THREADS);
    setSelectedId('mom');
    setSearchQuery('');
    setInspectedIds({});
  }, [resetCounter]);

  useEffect(() => {
    const open = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (id === 'mom' || id === 'best-friend' || id === 'acquaintance') setSelectedId(id);
    };
    window.addEventListener('twimc-open-thread', open);
    return () => window.removeEventListener('twimc-open-thread', open);
  }, []);

  useEffect(() => {
    return () => {
      clearTransitionTimers();
    };
  }, []);

  const activeThread = threads.find((t) => t.recipientId === selectedId) ?? threads[0];

  const mediated = useMediatedText({
    appId: 'messages',
    recipientId: activeThread.recipientId,
    recipientName: activeThread.name,
    relationshipContext: relationshipForRecipient(activeThread.recipientId),
    autoTranslateMode: 'none',
    conversationContext: activeThread.messages.map((m) => ({
      sender: m.sender,
      text: m.text,
    })),
  });

  useEffect(() => {
    if (activeAppId === 'messages') {
      mediated.bindMenuActions();
    }
  }, [activeAppId, mediated]);

  useEffect(() => {
    scrollContainerToEnd(endRef.current);
  }, [activeThread.messages.length, selectedId, typingThread]);

  useTranslationContext({ appId: 'messages', recipientId: activeThread.recipientId, recipientName: activeThread.name },
    mediated.lastPasteFeedback?.eventId ?? [...activeThread.messages].reverse().find((m) => m.translation?.eventId)?.translation?.eventId);

  const executePendingTranslation = async (params: {
    messageId: string;
    operationId: string;
    sessionIdAtSubmit: string;
    sourceText: string;
    targetThread: ConversationThread;
    sourceContextKind: Parameters<typeof mediated.translateCommittedTransmission>[0]['sourceContextKind'];
    parentEventId?: string;
    sessionGen: number;
  }) => {
    const {
      messageId,
      operationId,
      sessionIdAtSubmit,
      sourceText,
      targetThread,
      sourceContextKind,
      parentEventId,
      sessionGen,
    } = params;

    try {
      const { response, event } = await mediated.translateCommittedTransmission({
        sourceText,
        operationId,
        sessionIdAtSubmit,
        recipientId: targetThread.recipientId,
        recipientName: targetThread.name,
        relationshipContext: relationshipForRecipient(targetThread.recipientId),
        conversationContext: targetThread.messages.map((m) => ({
          sender: m.sender,
          text: m.text,
        })),
        sourceContextKind,
        parentEventId,
      });

      if (!isSessionGenerationCurrent(sessionGen)) return;

      const reprimand = selectContextualReprimand({
        semantics: response.semantics,
        semanticsStatus: response.semanticsStatus,
        unchanged: response.unchanged,
        policyKey: response.policyKey,
        seed: `${messageId}:${response.translatedText}`,
        sessionId: sessionIdAtSubmit,
      });

      const finalTime = new Date().toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      });
      const nextPhase = response.unchanged ? 'delivered' : 'transitioning';

      setThreads((prev) =>
        prev.map((t) =>
          t.recipientId === targetThread.recipientId
            ? {
                ...t,
                messages: t.messages.map((m) =>
                  m.id === messageId
                    ? {
                        ...m,
                        text: response.translatedText,
                        time: finalTime,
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
              }
            : t,
        ),
      );

      scheduleReply(targetThread.recipientId, response.translatedText);

      if (nextPhase === 'transitioning') {
        const timer = window.setTimeout(() => {
          transitionTimersRef.current.delete(timer);
          if (!isSessionGenerationCurrent(sessionGen)) return;
          setThreads((prev) =>
            prev.map((t) =>
              t.recipientId === targetThread.recipientId
                ? {
                    ...t,
                    messages: t.messages.map((m) =>
                      m.id === messageId && m.translation?.phase === 'transitioning'
                        ? {
                            ...m,
                            translation: { ...m.translation, phase: 'delivered' },
                          }
                        : m,
                    ),
                  }
                : t,
            ),
          );
        }, EXPRESSION_TRANSITION_MS);
        transitionTimersRef.current.add(timer);
      }
    } catch (err) {
      const errObj = err as Error & { name?: string };
      if (
        errObj.name === 'AbortError' ||
        errObj.name === 'SessionEndedError' ||
        !isSessionGenerationCurrent(sessionGen)
      ) {
        return;
      }

      setThreads((prev) =>
        prev.map((t) =>
          t.recipientId === targetThread.recipientId
            ? {
                ...t,
                messages: t.messages.map((m) =>
                  m.id === messageId && m.translation
                    ? {
                        ...m,
                        translation: {
                          ...m.translation,
                          phase: 'failed',
                          errorMessage: isCapacityExhaustedError(err) ? CAPACITY_EXHAUSTED_LINES.send : SERVICE_UNAVAILABLE_LINE,
                          failureReason: failureReasonOf(err),
                        },
                      }
                    : m,
                ),
              }
            : t,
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
      const targetThread = activeThread;
      const prepared = mediated.prepareCommittedSend();
      if (!prepared.sourceText) return;

      const messageId = `sms_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const nowTime = new Date().toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      });

      if (prepared.preTranslatedPaste) {
        const pasteRec = prepared.preTranslatedPaste;
        const policyKey = `messages:${targetThread.recipientId}`;
        const reprimand = selectContextualReprimand({
          semantics: pasteRec.semantics,
          semanticsStatus: pasteRec.semanticsStatus,
          unchanged: pasteRec.unchanged,
          policyKey,
          seed: `${messageId}:${prepared.sourceText}`,
          sessionId: prepared.sessionId,
        });
        const nextPhase = pasteRec.unchanged ? 'delivered' : 'transitioning';
        const deliveredMsg: SmsMessage = {
          id: messageId,
          sender: 'me',
          text: prepared.sourceText,
          time: nowTime,
          translation: {
            messageId,
            operationId: prepared.operationId,
            sessionId: prepared.sessionId,
            phase: nextPhase,
            originalText: pasteRec.originalPastedText,
            translatedText: prepared.sourceText,
            unchanged: pasteRec.unchanged,
            semantics: pasteRec.semantics,
            semanticsStatus: pasteRec.semanticsStatus,
            sourceContextKind: prepared.sourceContextKind,
            destinationApp: 'messages',
            destinationRecipientId: targetThread.recipientId,
            destinationLabel: targetThread.name,
            policyKey,
            eventId: pasteRec.eventId,
            reprimand,
            hasCompletedOperation: true,
            transitionStartedAt: nextPhase === 'transitioning' ? Date.now() : undefined,
          },
        };

        setThreads((prev) =>
          prev.map((t) =>
            t.recipientId === targetThread.recipientId
              ? { ...t, messages: [...t.messages, deliveredMsg] }
              : t,
          ),
        );
        scheduleReply(targetThread.recipientId, prepared.sourceText);

        if (nextPhase === 'transitioning') {
          const timer = window.setTimeout(() => {
            transitionTimersRef.current.delete(timer);
            if (!isSessionGenerationCurrent(sessionGen)) return;
            setThreads((prev) =>
              prev.map((t) =>
                t.recipientId === targetThread.recipientId
                  ? {
                      ...t,
                      messages: t.messages.map((m) =>
                        m.id === messageId && m.translation?.phase === 'transitioning'
                          ? {
                              ...m,
                              translation: { ...m.translation, phase: 'delivered' },
                            }
                          : m,
                      ),
                    }
                  : t,
              ),
            );
          }, EXPRESSION_TRANSITION_MS);
          transitionTimersRef.current.add(timer);
        }
        return;
      }

      const pendingMsg: SmsMessage = {
        id: messageId,
        sender: 'me',
        text: prepared.sourceText,
        time: nowTime,
        translation: {
          messageId,
          operationId: prepared.operationId,
          sessionId: prepared.sessionId,
          phase: 'pending',
          originalText: prepared.sourceText,
          sourceContextKind: prepared.sourceContextKind,
          destinationApp: 'messages',
          destinationRecipientId: targetThread.recipientId,
          destinationLabel: targetThread.name,
          hasCompletedOperation: false,
        },
      };

      setThreads((prev) =>
        prev.map((t) =>
          t.recipientId === targetThread.recipientId
            ? { ...t, messages: [...t.messages, pendingMsg] }
            : t,
        ),
      );

      void executePendingTranslation({
        messageId,
        operationId: prepared.operationId,
        sessionIdAtSubmit: prepared.sessionId,
        sourceText: prepared.sourceText,
        targetThread,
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

  const handleRetry = (recipientId: ConversationThread['recipientId'], msg: SmsMessage) => {
    const record = msg.translation;
    if (!record || record.phase !== 'failed' || record.hasCompletedOperation) return;
    const targetThread = threads.find((t) => t.recipientId === recipientId);
    if (!targetThread) return;
    const sessionGen = getSessionGeneration();

    setThreads((prev) =>
      prev.map((t) =>
        t.recipientId === recipientId
          ? {
              ...t,
              messages: t.messages.map((m) =>
                m.id === msg.id && m.translation
                  ? {
                      ...m,
                      translation: {
                        ...m.translation,
                        phase: 'pending',
                        errorMessage: undefined,
                        failureReason: undefined,
                      },
                    }
                  : m,
              ),
            }
          : t,
      ),
    );

    void executePendingTranslation({
      messageId: msg.id,
      operationId: record.operationId,
      sessionIdAtSubmit: record.sessionId,
      sourceText: record.originalText,
      targetThread,
      sourceContextKind: record.sourceContextKind,
      sessionGen,
    });
  };

  const handleRestoreFailedToComposer = (
    recipientId: ConversationThread['recipientId'],
    msg: SmsMessage,
  ) => {
    if (!msg.translation || msg.translation.phase !== 'failed') return;
    const original = msg.translation.originalText;
    setThreads((prev) =>
      prev.map((t) =>
        t.recipientId === recipientId
          ? { ...t, messages: t.messages.filter((m) => m.id !== msg.id) }
          : t,
      ),
    );
    setSelectedId(recipientId);
    mediated.setText(original);
    window.setTimeout(() => mediated.textareaRef.current?.focus(), 20);
  };

  const toggleInspect = (messageId: string) => {
    setInspectedIds((prev) => ({ ...prev, [messageId]: !prev[messageId] }));
  };

  const filtered = threads.filter((t) =>
    t.name.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  return (
    <div className="flex-1 min-h-0 flex bg-white text-[#1D1D1F]">
      {/* Left Conversation Sidebar */}
      <aside className="w-[248px] shrink-0 bg-[#F3F3F5] border-r border-black/[0.08] flex flex-col">
        <div className="p-2.5 border-b border-black/[0.06]">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6E6E73] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search"
              className="w-full h-[28px] pl-7 pr-2.5 rounded-[7px] bg-black/[0.06] text-[12.5px] placeholder-[#8E8E93] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/30"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto mac-scroll p-1.5 space-y-0.5">
          {filtered.map((thread) => {
            const last = thread.messages[thread.messages.length - 1];
            const isSelected = thread.recipientId === activeThread.recipientId;
            return (
              <button
                key={thread.recipientId}
                type="button"
                onClick={() => {
                  mediated.cancelPending();
                  setSelectedId(thread.recipientId);
                }}
                className={`w-full p-2 rounded-[9px] flex items-center gap-2.5 text-left transition-colors ${
                  isSelected ? 'bg-[#0A84FF] text-white' : 'hover:bg-black/[0.045]'
                }`}
              >
                {thread.avatarUrl ? (
                  <img
                    src={thread.avatarUrl}
                    alt={thread.name}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover shrink-0 bg-[#D1D1D6]"
                  />
                ) : (
                  <div
                    className={`w-10 h-10 rounded-full ${thread.avatarTone} text-white text-[13px] font-semibold flex items-center justify-center shrink-0`}
                  >
                    {thread.initials}
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="text-[13px] font-semibold truncate">{thread.name}</span>
                    <span
                      className={`text-[10.5px] shrink-0 ${
                        isSelected ? 'text-white/75' : 'text-[#6E6E73]'
                      }`}
                    >
                      {last?.translation?.phase === 'pending'
                        ? 'Sending…'
                        : last?.translation?.phase === 'failed'
                          ? last?.translation?.failureReason === 'capacity'
                            ? 'Not Delivered'
                            : 'Failed'
                          : last?.time.split(' ').slice(-2).join(' ')}
                    </span>
                  </div>
                  <p
                    className={`text-[12px] line-clamp-2 leading-snug mt-0.5 ${
                      isSelected ? 'text-white/85' : 'text-[#6E6E73]'
                    }`}
                  >
                    {last?.text}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Chat Thread */}
      <div className="flex-1 min-w-0 flex flex-col bg-white">
        <div className="h-[48px] shrink-0 px-4 border-b border-black/[0.07] bg-[#FBFBFD]/90 backdrop-blur-md flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-[12.5px] text-[#6E6E73]">To:</span>
            <span className="text-[13.5px] font-semibold text-[#1D1D1F]">
              {activeThread.name}
            </span>
          </div>
          <span className="text-[11.5px] text-[#6E6E73]">{activeThread.subtitle}</span>
        </div>

        <div className="flex-1 overflow-y-auto mac-scroll px-5 py-4 space-y-3">
          {activeThread.messages.map((msg, i) => {
            const isMe = msg.sender === 'me';
            const isLastMe = isMe && i === activeThread.messages.length - 1;
            const tr = msg.translation;
            const isFailed = tr?.phase === 'failed';
            const isPending = tr?.phase === 'pending';

            return (
              <div
                key={msg.id}
                    onMouseDown={() => registerTranslationTarget('messages', {
                      eventId: tr?.eventId,
                      canShowOriginal: Boolean(tr?.eventId),
                      isShowingOriginal: Boolean(inspectedIds[msg.id]),
                      onShowOriginal: () => toggleInspect(msg.id),
                    })}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
              >
                <div
                  onCopy={() => {
                    const selected = window.getSelection()?.toString() || '';
                    if (!selected.trim()) return;
                    const wasTranslated = Boolean(
                      isMe && tr && !tr.unchanged && tr.phase !== 'pending' && tr.phase !== 'failed',
                    );
                    copyToClipboard(selected, 'messages', activeThread.recipientId, {
                      sourcePolicyKey: tr?.policyKey ?? `messages:${activeThread.recipientId}`,
                      sourceRegister: wasTranslated ? tr?.semantics?.targetRegister : undefined,
                      sourceContextKind: wasTranslated
                        ? 'previously_translated_message'
                        : isMe
                          ? 'unmediated_personal_composition'
                          : 'other_context',
                      sourceRelationship: activeThread.name,
                      parentEventId: tr?.eventId,
                      wasPreviouslyTranslated: wasTranslated,
                    });
                  }}
                  onContextMenu={
                    isMe && tr && tr.phase !== 'pending' && tr.phase !== 'failed'
                      ? (e) => {
                          e.preventDefault();
                          setContextMenu({
                            x: e.clientX,
                            y: e.clientY,
                            items: [
                              {
                                label: inspectedIds[msg.id]
                                  ? 'Hide Original Expression'
                                  : 'Show Original Expression',
                                onClick: () => toggleInspect(msg.id),
                              },
                              { divider: true, label: '' },
                              {
                                label: 'Copy Resulting Text',
                                onClick: () =>
                                  copyToClipboard(msg.text, 'messages', activeThread.recipientId, {
                                    sourcePolicyKey:
                                      tr.policyKey ?? `messages:${activeThread.recipientId}`,
                                    sourceRegister: tr.semantics?.targetRegister,
                                    sourceContextKind: tr.unchanged
                                      ? 'unmediated_personal_composition'
                                      : 'previously_translated_message',
                                    sourceRelationship: activeThread.name,
                                    parentEventId: tr.eventId,
                                    wasPreviouslyTranslated: !tr.unchanged,
                                  }),
                              },
                              {
                                label: 'Copy Original Expression',
                                onClick: () =>
                                  copyToClipboard(
                                    tr.originalText,
                                    'messages',
                                    activeThread.recipientId,
                                    {
                                      sourcePolicyKey: 'unmediated:original',
                                      sourceRegister: tr.semantics?.sourceRegister,
                                      sourceContextKind: 'unmediated_personal_composition',
                                      sourceRelationship: activeThread.name,
                                      wasPreviouslyTranslated: false,
                                    },
                                  ),
                              },
                            ],
                          });
                        }
                      : undefined
                  }
                  className={`max-w-[70%] px-3.5 py-2 rounded-[18px] text-[13.5px] leading-[1.38] select-text transition-colors ${
                    isMe
                      ? isFailed
                        ? 'bg-[#FFF2F1] text-[#3A1B19] border border-[#FF3B30]/35 rounded-br-[5px]'
                        : isPending
                          ? 'bg-[#E8F1FC] text-[#1D1D1F] border border-[#007AFF]/20 rounded-br-[5px]'
                          : 'bg-[#007AFF] text-white rounded-br-[5px]'
                      : 'bg-[#E9E9EB] text-[#1D1D1F] rounded-bl-[5px]'
                  }`}
                >
                  {isMe && tr ? (
                    <MediatedMessageText
                      text={msg.text}
                      record={tr}
                      tone="dark"
                    />
                  ) : (
                    msg.text
                  )}
                </div>

                {tr ? (
                  <TranslationMessageFeedback
                    record={tr}
                    variant="bubble"
                    isExpanded={Boolean(inspectedIds[msg.id])}
                    onToggleInspect={() => toggleInspect(msg.id)}
                    onRetry={() => handleRetry(activeThread.recipientId, msg)}
                    onRestoreToComposer={() =>
                      handleRestoreFailedToComposer(activeThread.recipientId, msg)
                    }
                  />
                ) : (
                  isLastMe && (
                    <span className="text-[10.5px] font-medium text-[#6E6E73] mt-1 px-1">
                      Delivered
                    </span>
                  )
                )}
              </div>
            );
          })}
          {typingThread === activeThread.recipientId && (
            <div className="flex justify-start" aria-label={`${activeThread.name} is typing`} role="status">
              <div className="px-3.5 py-2.5 rounded-[18px] rounded-bl-[5px] bg-[#E9E9EB] flex gap-1">
                <span className="twimc-typing-dot" />
                <span className="twimc-typing-dot" />
                <span className="twimc-typing-dot" />
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {mediated.lastPasteFeedback && (
          <PasteFeedbackStrip
            feedback={mediated.lastPasteFeedback}
            onUndo={mediated.performUndo}
            onDismiss={mediated.dismissPasteFeedback}
          />
        )}

        <PredictiveBar
          appId="messages"
                  recipientId={activeThread.recipientId}
                  onInsert={(p) => {
                    const cur = mediated.text;
                    mediated.handleTextChange(cur.trim() ? `${cur.trimEnd()} ${p}` : p);
                    mediated.textareaRef.current?.focus();
                  }}
                />
        {/* Compose Field */}
        <form
          onSubmit={handleSend}
          className="px-4 py-3 border-t border-black/[0.07] bg-white flex items-end gap-2"
        >
          <textarea
            ref={(el) => {
              mediated.textareaRef.current = el;
            }}
            rows={1}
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
              } else if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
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
            placeholder="iMessage"
            className={`flex-1 max-h-[96px] min-h-[34px] py-1.5 px-3.5 rounded-[18px] border border-black/[0.15] bg-white text-[13.5px] text-[#1D1D1F] placeholder-[#8E8E93] resize-none focus:outline-none focus:border-[#007AFF] twimc-ime-pending ${
              mediated.justSettled ? 'mac-text-settled' : ''
            }`}
          />
          <button
            type="submit"
            disabled={!mediated.text.trim()}
            aria-label="Send message"
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
              mediated.text.trim()
                ? 'bg-[#007AFF] text-white hover:bg-[#0066D6] cursor-pointer'
                : 'bg-black/[0.08] text-black/25 cursor-default'
            }`}
          >
            <ArrowUp className="w-4 h-4" strokeWidth={2.5} />
          </button>
        </form>
      </div>
    </div>
  );
}
