import { SERVICE_UNAVAILABLE_LINE } from '../interactions/serviceStatus';
import { CAPACITY_EXHAUSTED_LINES, failureReasonOf, isCapacityExhaustedError } from '../interactions/capacityGate';
import { scrollContainerToEnd } from '../state/windowLayout';
import { PredictiveBar } from '../components/PredictiveBar';
import { REPLY_DELAY_MS, selectRecipientReply, type ReplyRecipientKey } from '../interactions/recipientReplies';
import { RECORDED_FELT_JULIAN, RECORDED_FELT_SEMESTER } from '../interactions/recordedTranslations';
import { useTranslationContext } from '../interactions/useTranslationContext';
import { ArrowUp, Download, Search, User } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PasteFeedbackStrip } from '../components/PasteFeedbackStrip';
import {
  ProfileImportFeedbackBanner,
  ProfileImportPromptBanner,
} from '../components/ProfileImportBanner';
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
import { useProfileImport } from '../interactions/useProfileImport';
import { useOS } from '../state/OSContext';
import { useSession } from '../state/SessionContext';

interface DatingMessage {
  id: string;
  sender: 'me' | 'them';
  text: string;
  time: string;
  read?: boolean;
  translation?: OutgoingTranslationRecord;
}

interface DatingMatch {
  id: string;
  name: string;
  age: number;
  role: string;
  neighborhood: string;
  photo: string;
  promptQuestion: string;
  promptAnswer: string;
  matchedWhen: string;
  messages: DatingMessage[];
}

const INITIAL_MATCHES: DatingMatch[] = [
  {
    id: 'maya',
    name: 'Maya',
    age: 26,
    role: 'Architectural Designer',
    neighborhood: 'Cambridge',
    photo: '/src/assets/images/dating_profile_maya_1796032907618.jpg',
    promptQuestion: 'Unusual way I spend a Sunday',
    promptAnswer: 'Measuring good staircases with my phone and pretending I am not.',
    matchedWhen: 'Matched 3 days ago',
    messages: [
      {
        id: 'm1',
        sender: 'them',
        text: 'finally escaped studio at 11pm, my brain is completely fried',
        time: '11:14 PM',
      },
      {
        id: 'm2',
        sender: 'me',
        text: RECORDED_FELT_SEMESTER.translatedText!,
        time: '11:42 PM',
        read: true,
        translation: RECORDED_FELT_SEMESTER,
      },
      {
        id: 'm3',
        sender: 'them',
        text: 'yeah three-hour pinup. anyway how is your week looking',
        time: 'Yesterday',
      },
    ],
  },
  {
    id: 'julian',
    name: 'Julian',
    age: 28,
    role: 'Documentary Photographer',
    neighborhood: 'Somerville',
    photo: '/src/assets/images/dating_profile_julian_1796032908708.jpg',
    promptQuestion: 'I am weirdly particular about',
    promptAnswer: 'Natural sodium-vapor streetlights and cold sesame noodles.',
    matchedWhen: 'Matched 5 days ago',
    messages: [
      {
        id: 'j1',
        sender: 'them',
        text: 'saw that exhibition at the Carpenter Center you mentioned',
        time: 'Tue',
      },
      {
        id: 'j2',
        sender: 'me',
        text: 'oh nice, worth going?',
        time: 'Tue',
        read: true,
        translation: RECORDED_FELT_JULIAN,
      },
      {
        id: 'j3',
        sender: 'them',
        text: 'definitely. we should go before it closes next friday',
        time: 'Wed',
      },
    ],
  },
  {
    id: 'elena',
    name: 'Elena',
    age: 27,
    role: 'Book Designer',
    neighborhood: 'South End',
    photo: '/src/assets/images/dating_profile_elena_1796032908337.jpg',
    promptQuestion: 'Two truths and a lie',
    promptAnswer: 'Typeset an anthology in Garamond, own zero plants, hate coffee.',
    matchedWhen: 'Matched last week',
    messages: [
      {
        id: 'e1',
        sender: 'them',
        text: 'still thinking about your take on brutalist libraries',
        time: 'Mon',
      },
    ],
  },
];

export function DatingApp() {
  const {
    resetCounter,
    getSessionGeneration,
    isSessionGenerationCurrent,
    profiles,
    updateProfileDescription,
    profileImportDiscovery,
    markProfilePromptSeen,
  } = useSession();
  const { activeAppId, copyToClipboard, registerTranslationTarget, setContextMenu, registerEditorActions } = useOS();

  const [matches, setMatches] = useState<DatingMatch[]>(INITIAL_MATCHES);
  const [selectedId, setSelectedId] = useState<string>('maya');
  const [searchQuery, setSearchQuery] = useState('');
  const [showProfile, setShowProfile] = useState(false);
  const [viewMode, setViewMode] = useState<'chat' | 'my-profile'>('chat');

  useEffect(() => {
    const open = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (INITIAL_MATCHES.some((m) => m.id === id)) {
        setSelectedId(id);
        setViewMode('chat');
      }
    };
    window.addEventListener('twimc-open-match', open);
    return () => window.removeEventListener('twimc-open-match', open);
  }, []);
  const [inspectedIds, setInspectedIds] = useState<Record<string, boolean>>({});
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const transitionTimersRef = useRef<Set<number>>(new Set());
  const repliedMatchesRef = useRef<Set<string>>(new Set());
  const [typingMatch, setTypingMatch] = useState<string | null>(null);

  /** one grounded reply per match, or silence. */
  const scheduleReply = (matchId: string, deliveredText: string) => {
    if (repliedMatchesRef.current.has(matchId)) return;
    if (matchId !== 'maya' && matchId !== 'julian') return;
    const reply = selectRecipientReply(`dating:${matchId}` as ReplyRecipientKey, deliveredText);
    if (!reply) return;
    repliedMatchesRef.current.add(matchId);
    const gen = getSessionGeneration();
    const t1 = window.setTimeout(() => {
      transitionTimersRef.current.delete(t1);
      if (isSessionGenerationCurrent(gen)) setTypingMatch(matchId);
    }, EXPRESSION_TRANSITION_MS + 900);
    const t2 = window.setTimeout(() => {
      transitionTimersRef.current.delete(t2);
      if (!isSessionGenerationCurrent(gen)) return;
      setTypingMatch(null);
      const time = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      setMatches((prev) =>
        prev.map((m) =>
          m.id === matchId
            ? { ...m, messages: [...m.messages, { id: `reply_${Date.now()}`, sender: 'them', text: reply, time }] }
            : m,
        ),
      );
    }, EXPRESSION_TRANSITION_MS + REPLY_DELAY_MS);
    transitionTimersRef.current.add(t1);
    transitionTimersRef.current.add(t2);
  };
  const submittingLockRef = useRef(false);
  const profileTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const profileUndoStackRef = useRef<string[]>([]);

  const clearTransitionTimers = () => {
    for (const t of transitionTimersRef.current) {
      window.clearTimeout(t);
    }
    transitionTimersRef.current.clear();
  };

  useEffect(() => {
    clearTransitionTimers();
    repliedMatchesRef.current = new Set();
    setTypingMatch(null);
    setMatches(INITIAL_MATCHES);
    setSelectedId('maya');
    setSearchQuery('');
    setShowProfile(false);
    setViewMode('chat');
    setInspectedIds({});
    profileUndoStackRef.current = [];
  }, [resetCounter]);

  useEffect(() => {
    return () => {
      clearTransitionTimers();
    };
  }, []);

  const myProfile = profiles.find((p) => p.id === 'profile_dating') ?? null;

  const {
    justSettled: profileJustSettled,
    startProfileImport,
    undoImport: undoDatingProfileImport,
    clearImportFeedback: clearDatingProfileFeedback,
  } = useProfileImport({
    destinationProfileId: 'profile_dating',
    onImportApplied: () => {
      profileUndoStackRef.current = [];
      setViewMode('my-profile');
      setShowProfile(false);
    },
  });

  const activeMatch = matches.find((m) => m.id === selectedId) ?? matches[0];

  const mediated = useMediatedText({
    appId: 'dating',
    recipientId: activeMatch.id,
    recipientName: activeMatch.name,
    relationshipContext: `Romantic dating match (${activeMatch.name}, ${activeMatch.age}, ${activeMatch.role})`,
    autoTranslateMode: 'none',
    conversationContext: activeMatch.messages.map((m) => ({
      sender: m.sender,
      text: m.text,
    })),
  });

  useTranslationContext({ appId: 'dating', recipientId: activeMatch.id, recipientName: activeMatch.name,
    viewMode: viewMode === 'my-profile' ? 'my-profile' : showProfile ? 'match-profile' : 'chat' },
    viewMode === 'my-profile' ? myProfile?.parentEventId : showProfile ? undefined :
      mediated.lastPasteFeedback?.eventId ?? [...activeMatch.messages].reverse().find((m) => m.translation?.eventId)?.translation?.eventId);

  const handleProfileUndo = useCallback(() => {
    const prev = profileUndoStackRef.current.pop();
    if (prev !== undefined) {
      updateProfileDescription('profile_dating', prev, { clearImportFeedback: true });
      return;
    }
    if (myProfile?.lastImportRecord) {
      undoDatingProfileImport();
    }
  }, [myProfile?.lastImportRecord, undoDatingProfileImport, updateProfileDescription]);

  useEffect(() => {
    if (activeAppId !== 'dating') return;
    if (viewMode === 'my-profile') {
      registerEditorActions('dating', {
        onImportProfile: startProfileImport,
        onUndo: handleProfileUndo,
        onCopy: () => {
          if (!myProfile?.currentDescription) return;
          const el = profileTextareaRef.current;
          let selected = myProfile.currentDescription;
          if (el && typeof el.selectionStart === 'number' && typeof el.selectionEnd === 'number') {
            if (el.selectionEnd > el.selectionStart) {
              selected = myProfile.currentDescription.slice(el.selectionStart, el.selectionEnd);
            }
          }
          if (!selected) return;
          copyToClipboard(selected, 'dating', 'profile', {
            sourcePolicyKey: 'dating:profile-import',
            sourceRegister: myProfile.lastRegister,
            sourceContextKind: myProfile.parentEventId
              ? 'previously_translated_message'
              : 'romantic_profile',
            sourceRelationship: 'Alex Rivera (Felt profile)',
            parentEventId: myProfile.parentEventId,
            wasPreviouslyTranslated: Boolean(myProfile.sourceProfileId),
          });
        },
        onSelectAll: () => {
          profileTextareaRef.current?.focus();
          profileTextareaRef.current?.select();
        },
      });
    } else {
      registerEditorActions('dating', {
        onCopy: () => mediated.performCopy(),
        onCut: () => mediated.performCut(),
        onPaste: () => {
          void mediated.performPaste();
        },
        onUndo: () => mediated.performUndo(),
        onRestoreOriginal: mediated.restoreOriginal,
        canRestoreOriginal: mediated.canRestoreOriginal,
        onSelectAll: () => {
          mediated.textareaRef.current?.focus();
          mediated.textareaRef.current?.select();
        },
        onImportProfile: startProfileImport,
      });
    }
  }, [
    activeAppId,
    copyToClipboard,
    handleProfileUndo,
    mediated,
    myProfile,
    registerEditorActions,
    startProfileImport,
    viewMode,
  ]);

  useEffect(() => {
    scrollContainerToEnd(threadEndRef.current);
  }, [activeMatch.messages.length, selectedId, typingMatch]);

  const executePendingTranslation = async (params: {
    messageId: string;
    operationId: string;
    sessionIdAtSubmit: string;
    sourceText: string;
    targetMatch: DatingMatch;
    sourceContextKind: Parameters<typeof mediated.translateCommittedTransmission>[0]['sourceContextKind'];
    parentEventId?: string;
    sessionGen: number;
  }) => {
    const {
      messageId,
      operationId,
      sessionIdAtSubmit,
      sourceText,
      targetMatch,
      sourceContextKind,
      parentEventId,
      sessionGen,
    } = params;

    try {
      const { response, event } = await mediated.translateCommittedTransmission({
        sourceText,
        operationId,
        sessionIdAtSubmit,
        recipientId: targetMatch.id,
        recipientName: targetMatch.name,
        relationshipContext: `Romantic dating match (${targetMatch.name}, ${targetMatch.age}, ${targetMatch.role})`,
        conversationContext: targetMatch.messages.map((m) => ({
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

      const nowTime = new Date().toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      });
      const nextPhase = response.unchanged ? 'delivered' : 'transitioning';

      setMatches((prev) =>
        prev.map((m) =>
          m.id === targetMatch.id
            ? {
                ...m,
                messages: m.messages.map((msg) =>
                  msg.id === messageId
                    ? {
                        ...msg,
                        text: response.translatedText,
                        time: nowTime,
                        read: true,
                        translation: {
                          ...(msg.translation as OutgoingTranslationRecord),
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
                    : msg,
                ),
              }
            : m,
        ),
      );

      scheduleReply(targetMatch.id, response.translatedText);

      if (nextPhase === 'transitioning') {
        const timer = window.setTimeout(() => {
          transitionTimersRef.current.delete(timer);
          if (!isSessionGenerationCurrent(sessionGen)) return;
          setMatches((prev) =>
            prev.map((m) =>
              m.id === targetMatch.id
                ? {
                    ...m,
                    messages: m.messages.map((msg) =>
                      msg.id === messageId && msg.translation?.phase === 'transitioning'
                        ? {
                            ...msg,
                            translation: { ...msg.translation, phase: 'delivered' },
                          }
                        : msg,
                    ),
                  }
                : m,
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

      setMatches((prev) =>
        prev.map((m) =>
          m.id === targetMatch.id
            ? {
                ...m,
                messages: m.messages.map((msg) =>
                  msg.id === messageId && msg.translation
                    ? {
                        ...msg,
                        translation: {
                          ...msg.translation,
                          phase: 'failed',
                          errorMessage: isCapacityExhaustedError(err) ? CAPACITY_EXHAUSTED_LINES.send : SERVICE_UNAVAILABLE_LINE,
                          failureReason: failureReasonOf(err),
                        },
                      }
                    : msg,
                ),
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
      const targetMatch = activeMatch;
      const prepared = mediated.prepareCommittedSend();
      if (!prepared.sourceText) return;

      const messageId = `d_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const nowTime = new Date().toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      });

      if (prepared.preTranslatedPaste) {
        const pasteRec = prepared.preTranslatedPaste;
        const policyKey = 'dating:default';
        const reprimand = selectContextualReprimand({
          semantics: pasteRec.semantics,
          semanticsStatus: pasteRec.semanticsStatus,
          unchanged: pasteRec.unchanged,
          policyKey,
          seed: `${messageId}:${prepared.sourceText}`,
          sessionId: prepared.sessionId,
        });
        const nextPhase = pasteRec.unchanged ? 'delivered' : 'transitioning';
        const deliveredMsg: DatingMessage = {
          id: messageId,
          sender: 'me',
          text: prepared.sourceText,
          time: nowTime,
          read: true,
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
            destinationApp: 'dating',
            destinationRecipientId: targetMatch.id,
            destinationLabel: targetMatch.name,
            policyKey,
            eventId: pasteRec.eventId,
            reprimand,
            hasCompletedOperation: true,
            transitionStartedAt: nextPhase === 'transitioning' ? Date.now() : undefined,
          },
        };

        setMatches((prev) =>
          prev.map((m) =>
            m.id === targetMatch.id ? { ...m, messages: [...m.messages, deliveredMsg] } : m,
          ),
        );
        scheduleReply(targetMatch.id, prepared.sourceText);

        if (nextPhase === 'transitioning') {
          const timer = window.setTimeout(() => {
            transitionTimersRef.current.delete(timer);
            if (!isSessionGenerationCurrent(sessionGen)) return;
            setMatches((prev) =>
              prev.map((m) =>
                m.id === targetMatch.id
                  ? {
                      ...m,
                      messages: m.messages.map((msg) =>
                        msg.id === messageId && msg.translation?.phase === 'transitioning'
                          ? {
                              ...msg,
                              translation: { ...msg.translation, phase: 'delivered' },
                            }
                          : msg,
                      ),
                    }
                  : m,
              ),
            );
          }, EXPRESSION_TRANSITION_MS);
          transitionTimersRef.current.add(timer);
        }
        return;
      }

      const pendingMsg: DatingMessage = {
        id: messageId,
        sender: 'me',
        text: prepared.sourceText,
        time: nowTime,
        read: false,
        translation: {
          messageId,
          operationId: prepared.operationId,
          sessionId: prepared.sessionId,
          phase: 'pending',
          originalText: prepared.sourceText,
          sourceContextKind: prepared.sourceContextKind,
          destinationApp: 'dating',
          destinationRecipientId: targetMatch.id,
          destinationLabel: targetMatch.name,
          hasCompletedOperation: false,
        },
      };

      setMatches((prev) =>
        prev.map((m) =>
          m.id === targetMatch.id ? { ...m, messages: [...m.messages, pendingMsg] } : m,
        ),
      );

      void executePendingTranslation({
        messageId,
        operationId: prepared.operationId,
        sessionIdAtSubmit: prepared.sessionId,
        sourceText: prepared.sourceText,
        targetMatch,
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

  const handleRetry = (matchId: string, msg: DatingMessage) => {
    const record = msg.translation;
    if (!record || record.phase !== 'failed' || record.hasCompletedOperation) return;
    const targetMatch = matches.find((m) => m.id === matchId);
    if (!targetMatch) return;
    const sessionGen = getSessionGeneration();

    setMatches((prev) =>
      prev.map((m) =>
        m.id === matchId
          ? {
              ...m,
              messages: m.messages.map((item) =>
                item.id === msg.id && item.translation
                  ? {
                      ...item,
                      translation: {
                        ...item.translation,
                        phase: 'pending',
                        errorMessage: undefined,
                        failureReason: undefined,
                      },
                    }
                  : item,
              ),
            }
          : m,
      ),
    );

    void executePendingTranslation({
      messageId: msg.id,
      operationId: record.operationId,
      sessionIdAtSubmit: record.sessionId,
      sourceText: record.originalText,
      targetMatch,
      sourceContextKind: record.sourceContextKind,
      sessionGen,
    });
  };

  const handleRestoreFailedToComposer = (matchId: string, msg: DatingMessage) => {
    if (!msg.translation || msg.translation.phase !== 'failed') return;
    const original = msg.translation.originalText;
    setMatches((prev) =>
      prev.map((m) =>
        m.id === matchId
          ? { ...m, messages: m.messages.filter((item) => item.id !== msg.id) }
          : m,
      ),
    );
    setSelectedId(matchId);
    setShowProfile(false);
    mediated.setText(original);
    window.setTimeout(() => mediated.textareaRef.current?.focus(), 20);
  };

  const toggleInspect = (messageId: string) => {
    setInspectedIds((prev) => ({ ...prev, [messageId]: !prev[messageId] }));
  };

  const filteredMatches = matches.filter((m) =>
    m.name.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  return (
    <div className="flex-1 min-h-0 flex bg-[#FAF9F7] text-[#1D1D1F]">
      {/* Left Matches Sidebar */}
      <aside className="w-[248px] shrink-0 border-r border-black/[0.08] bg-[#F5F3F0] flex flex-col">
        <div className="px-3.5 pt-3 pb-2.5 border-b border-black/[0.06]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[16px] font-semibold tracking-tight text-[#1C1B1A]">
              Matches
            </span>
            <button
              type="button"
              onClick={() => {
                mediated.cancelPending();
                setViewMode((prev) => (prev === 'my-profile' ? 'chat' : 'my-profile'));
                setShowProfile(false);
              }}
              className={`px-2 py-1 rounded-[7px] text-[11.5px] font-medium flex items-center gap-1 transition-colors cursor-pointer ${
                viewMode === 'my-profile'
                  ? 'bg-[#1C1B1A] text-white'
                  : 'bg-black/[0.06] text-[#3A3835] hover:bg-black/[0.11]'
              }`}
            >
              <User className="w-3 h-3" />
              <span>My Profile</span>
            </button>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#8E8A84] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search"
              className="w-full h-[28px] pl-7 pr-2.5 rounded-[7px] bg-black/[0.05] text-[12.5px] placeholder-[#8E8A84] focus:outline-none focus:ring-2 focus:ring-[#1C1B1A]/15"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto mac-scroll p-1.5 space-y-0.5">
          {filteredMatches.map((match) => {
            const last = match.messages[match.messages.length - 1];
            const isSelected = viewMode === 'chat' && match.id === activeMatch.id;
            return (
              <button
                key={match.id}
                type="button"
                onClick={() => {
                  mediated.cancelPending();
                  setSelectedId(match.id);
                  setViewMode('chat');
                  setShowProfile(false);
                }}
                className={`w-full p-2 rounded-[9px] flex items-center gap-2.5 text-left transition-colors ${
                  isSelected ? 'bg-[#1C1B1A] text-white' : 'hover:bg-black/[0.045]'
                }`}
              >
                <div className="w-11 h-11 rounded-full overflow-hidden bg-[#E5E0DA] shrink-0">
                  <img
                    src={match.photo}
                    alt={match.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="text-[13.5px] font-semibold truncate">{match.name}</span>
                    <span
                      className={`text-[10.5px] shrink-0 ${
                        isSelected ? 'text-white/65' : 'text-[#8E8A84]'
                      }`}
                    >
                      {last?.translation?.phase === 'pending'
                        ? 'Sending…'
                        : last?.translation?.phase === 'failed'
                          ? last?.translation?.failureReason === 'capacity'
                            ? 'Not Delivered'
                            : 'Failed'
                          : last?.time}
                    </span>
                  </div>
                  <p
                    className={`text-[12px] truncate mt-0.5 ${
                      isSelected ? 'text-white/80' : 'text-[#6E6A64]'
                    }`}
                  >
                    {last?.sender === 'me' ? `You: ${last.text}` : last?.text}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Conversation, Match Profile, or My Profile Pane */}
      <div className="flex-1 min-w-0 flex flex-col bg-[#FAF9F7]">
        {viewMode === 'my-profile' ? (
          <>
            <div className="h-[52px] shrink-0 px-4 border-b border-black/[0.07] bg-white/80 backdrop-blur-md flex items-center justify-between">
              <div className="min-w-0">
                <div className="text-[13.5px] font-semibold text-[#1C1B1A] truncate">
                  Alex Rivera, 26
                </div>
                <div className="text-[11.5px] text-[#7A7570] truncate">
                  Your Felt Profile · Cambridge
                </div>
              </div>
              {(profileImportDiscovery.promptSeenDestinations.includes('dating') ||
                profileImportDiscovery.completedDestinations.includes('dating')) && (
              <button
                  type="button"
                  onClick={startProfileImport}
                  className="px-2.5 py-1.5 rounded-[7px] bg-black/[0.06] hover:bg-black/[0.1] text-[12px] font-medium text-[#1C1B1A] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Import Existing Profile…</span>
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto mac-scroll p-6">
              <div className="max-w-[460px] mx-auto space-y-4">
                {!profileImportDiscovery.promptSeenDestinations.includes('dating') &&
                  !profileImportDiscovery.completedDestinations.includes('dating') && (
                    <ProfileImportPromptBanner
                      onImport={() => {
                        markProfilePromptSeen('dating');
                        startProfileImport();
                      }}
                      onDismiss={() => markProfilePromptSeen('dating')}
                    />
                  )}

                <div className="p-4 rounded-[12px] bg-white border border-black/[0.08] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-medium text-[#8E8A84]">
                      A quick intro
                    </span>
                    <span className="text-[11px] text-[#8E8A84]">
                      {myProfile?.sourceProfileId ? 'Imported' : 'Editable'}
                    </span>
                  </div>
                  <textarea
                    ref={profileTextareaRef}
                    rows={4}
                    value={myProfile?.currentDescription ?? ''}
                    onChange={(e) => {
                      const prev = myProfile?.currentDescription ?? '';
                      profileUndoStackRef.current.push(prev);
                      if (profileUndoStackRef.current.length > 40) {
                        profileUndoStackRef.current.shift();
                      }
                      updateProfileDescription('profile_dating', e.target.value, {
                        clearImportFeedback: true,
                      });
                    }}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
                        e.preventDefault();
                        handleProfileUndo();
                      }
                    }}
                    onCopy={(e) => {
                      if (!myProfile?.currentDescription) return;
                      const el = profileTextareaRef.current;
                      let selected = myProfile.currentDescription;
                      if (
                        el &&
                        typeof el.selectionStart === 'number' &&
                        typeof el.selectionEnd === 'number' &&
                        el.selectionEnd > el.selectionStart
                      ) {
                        selected = myProfile.currentDescription.slice(
                          el.selectionStart,
                          el.selectionEnd,
                        );
                      }
                      if (!selected) return;
                      e.preventDefault();
                      e.clipboardData.setData('text/plain', selected);
                      copyToClipboard(selected, 'dating', 'profile', {
                        sourcePolicyKey: 'dating:profile-import',
                        sourceRegister: myProfile.lastRegister,
                        sourceContextKind: myProfile.parentEventId
                          ? 'previously_translated_message'
                          : 'romantic_profile',
                        sourceRelationship: 'Alex Rivera (Felt profile)',
                        parentEventId: myProfile.parentEventId,
                        wasPreviouslyTranslated: Boolean(myProfile.sourceProfileId),
                      });
                    }}
                    placeholder="Write something people on Felt might respond to…"
                    className={`w-full text-[13.5px] leading-[1.55] text-[#1C1B1A] placeholder-[#8E8A84] bg-[#FAF9F7] border border-black/[0.08] rounded-[9px] p-3 resize-none focus:outline-none focus:ring-2 focus:ring-[#1C1B1A]/15 ${
                      profileJustSettled ? 'mac-text-settled' : ''
                    }`}
                  />
                  <div className="flex items-center justify-between text-[11px] text-[#8E8A84]">
                    <span>Displayed on your Felt profile card</span>
                    <button
                      type="button"
                      onClick={startProfileImport}
                      className="text-[#007AFF] hover:underline font-medium cursor-pointer"
                    >
                      Import Existing Profile…
                    </button>
                  </div>
                </div>

                {myProfile?.lastImportRecord && (
                  <ProfileImportFeedbackBanner
                    record={myProfile.lastImportRecord}
                    onUndo={undoDatingProfileImport}
                    onDismiss={clearDatingProfileFeedback}
                  />
                )}
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Match Header */}
            <div className="h-[52px] shrink-0 px-4 border-b border-black/[0.07] bg-white/80 backdrop-blur-md flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={activeMatch.photo}
                  alt={activeMatch.name}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover bg-[#E5E0DA] shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold text-[#1C1B1A] truncate">
                    {activeMatch.name}, {activeMatch.age}
                  </div>
                  <div className="text-[11.5px] text-[#7A7570] truncate">
                    {activeMatch.role} · {activeMatch.neighborhood}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowProfile((p) => !p)}
                className={`px-2.5 py-1 rounded-[7px] text-[12px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                  showProfile
                    ? 'bg-[#1C1B1A] text-white'
                    : 'bg-black/[0.05] text-[#3A3835] hover:bg-black/[0.09]'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>{showProfile ? 'Back to Chat' : 'Profile'}</span>
              </button>
            </div>

        {showProfile ? (
          <div className="flex-1 overflow-y-auto mac-scroll p-6">
            <div className="max-w-[420px] mx-auto space-y-5">
              <div className="aspect-[3/4] w-full rounded-[14px] overflow-hidden bg-[#E5E0DA] shadow-sm">
                <img
                  src={activeMatch.photo}
                  alt={activeMatch.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <h2 className="text-[20px] font-semibold text-[#1C1B1A]">
                  {activeMatch.name}, {activeMatch.age}
                </h2>
                <p className="text-[13px] text-[#6E6A64] mt-0.5">
                  {activeMatch.role} · {activeMatch.neighborhood}
                </p>
              </div>
              <div
                onCopy={() => {
                  const selected = window.getSelection()?.toString() || '';
                  if (!selected.trim()) return;
                  copyToClipboard(selected, 'dating', activeMatch.id, {
                    sourcePolicyKey: 'dating:profile',
                    sourceContextKind: 'romantic_profile',
                    sourceRelationship: `${activeMatch.name} (Felt profile)`,
                    wasPreviouslyTranslated: false,
                  });
                }}
                className="p-4 rounded-[12px] bg-white border border-black/[0.07]"
              >
                <div className="text-[11.5px] font-medium text-[#8E8A84]">
                  {activeMatch.promptQuestion}
                </div>
                <div className="text-[14px] text-[#1C1B1A] mt-1.5 leading-relaxed select-text">
                  {activeMatch.promptAnswer}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Message Thread */}
            <div className="flex-1 overflow-y-auto mac-scroll px-5 py-4 space-y-3">
              <div className="text-center text-[11px] text-[#8E8A84] pb-2">
                {activeMatch.matchedWhen}
              </div>

              {activeMatch.messages.map((msg, i) => {
                const isMe = msg.sender === 'me';
                const isLastMe = isMe && i === activeMatch.messages.length - 1;
                const tr = msg.translation;
                const isFailed = tr?.phase === 'failed';
                const isPending = tr?.phase === 'pending';

                return (
                  <div
                    key={msg.id}
                    onMouseDown={() => registerTranslationTarget('dating', {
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
                          isMe &&
                            tr &&
                            !tr.unchanged &&
                            tr.phase !== 'pending' &&
                            tr.phase !== 'failed',
                        );
                        copyToClipboard(selected, 'dating', activeMatch.id, {
                          sourcePolicyKey: tr?.policyKey ?? 'dating:default',
                          sourceRegister: wasTranslated ? tr?.semantics?.targetRegister : undefined,
                          sourceContextKind: wasTranslated
                            ? 'previously_translated_message'
                            : isMe
                              ? 'unmediated_personal_composition'
                              : 'other_context',
                          sourceRelationship: activeMatch.name,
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
                                      copyToClipboard(msg.text, 'dating', activeMatch.id, {
                                        sourcePolicyKey: tr.policyKey ?? 'dating:default',
                                        sourceRegister: tr.semantics?.targetRegister,
                                        sourceContextKind: tr.unchanged
                                          ? 'unmediated_personal_composition'
                                          : 'previously_translated_message',
                                        sourceRelationship: activeMatch.name,
                                        parentEventId: tr.eventId,
                                        wasPreviouslyTranslated: !tr.unchanged,
                                      }),
                                  },
                                  {
                                    label: 'Copy Original Expression',
                                    onClick: () =>
                                      copyToClipboard(tr.originalText, 'dating', activeMatch.id, {
                                        sourcePolicyKey: 'unmediated:original',
                                        sourceRegister: tr.semantics?.sourceRegister,
                                        sourceContextKind: 'unmediated_personal_composition',
                                        sourceRelationship: activeMatch.name,
                                        wasPreviouslyTranslated: false,
                                      }),
                                  },
                                ],
                              });
                            }
                          : undefined
                      }
                      className={`max-w-[72%] px-3.5 py-2 rounded-[18px] text-[13.5px] leading-[1.4] select-text transition-colors ${
                        isMe
                          ? isFailed
                            ? 'bg-[#FFF2F1] text-[#3A1B19] border border-[#FF3B30]/35 rounded-br-[5px]'
                            : isPending
                              ? 'bg-[#ECEAE6] text-[#1C1B1A] border border-black/[0.12] rounded-br-[5px]'
                              : 'bg-[#1C1B1A] text-[#FAF9F7] rounded-br-[5px]'
                          : 'bg-[#ECEAE6] text-[#1C1B1A] rounded-bl-[5px]'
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
                        darkBackdrop
                        isExpanded={Boolean(inspectedIds[msg.id])}
                        onToggleInspect={() => toggleInspect(msg.id)}
                        onRetry={() => handleRetry(activeMatch.id, msg)}
                        onRestoreToComposer={() =>
                          handleRestoreFailedToComposer(activeMatch.id, msg)
                        }
                      />
                    ) : (
                      <div className="text-[10.5px] text-[#8E8A84] mt-1 px-1">
                        {isLastMe && msg.read ? `Read · ${msg.time}` : msg.time}
                      </div>
                    )}
                  </div>
                );
              })}
              {typingMatch === activeMatch.id && (
                <div className="flex justify-start" role="status" aria-label={`${activeMatch.name} is typing`}>
                  <div className="px-3.5 py-2.5 rounded-[18px] rounded-bl-[5px] bg-[#ECEAE6] flex gap-1">
                    <span className="twimc-typing-dot" />
                    <span className="twimc-typing-dot" />
                    <span className="twimc-typing-dot" />
                  </div>
                </div>
              )}
              <div ref={threadEndRef} />
            </div>

            {mediated.lastPasteFeedback && (
              <PasteFeedbackStrip
                feedback={mediated.lastPasteFeedback}
                onUndo={mediated.performUndo}
                onDismiss={mediated.dismissPasteFeedback}
              />
            )}

            {/* Compose Bar */}
            <PredictiveBar
              appId="dating"
                      recipientId={activeMatch.id}
                      onInsert={(p) => {
                        const cur = mediated.text;
                        mediated.handleTextChange(cur.trim() ? `${cur.trimEnd()} ${p}` : p);
                        mediated.textareaRef.current?.focus();
                      }}
                    />
            <form
              onSubmit={handleSend}
              className="p-3 border-t border-black/[0.07] bg-white/90 flex items-end gap-2"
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
                placeholder={`Message ${activeMatch.name}...`}
                className={`flex-1 max-h-[96px] min-h-[36px] py-2 px-3.5 rounded-[18px] bg-[#F2F0EC] text-[13.5px] text-[#1C1B1A] placeholder-[#8E8A84] resize-none focus:outline-none focus:ring-2 focus:ring-[#1C1B1A]/15 twimc-ime-pending ${
                  mediated.justSettled ? 'mac-text-settled' : ''
                }`}
              />
              <button
                type="submit"
                disabled={!mediated.text.trim()}
                aria-label="Send message"
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  mediated.text.trim()
                    ? 'bg-[#1C1B1A] text-white hover:bg-[#33312F] cursor-pointer'
                    : 'bg-black/[0.08] text-black/25 cursor-default'
                }`}
              >
                <ArrowUp className="w-4 h-4" strokeWidth={2.4} />
              </button>
            </form>
          </>
        )}
          </>
        )}
      </div>
    </div>
  );
}
