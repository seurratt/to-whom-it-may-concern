import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { PasteSemanticFeedback } from '../components/PasteFeedbackStrip';
import { SERVICE_UNAVAILABLE_LINE } from './serviceStatus';
import {
  CAPACITY_EXHAUSTED_LINES,
  isCapacityExhausted,
  isCapacityExhaustedError,
  noteCapacityRefusal,
} from './capacityGate';
import { useOS } from '../state/OSContext';
import { useSession } from '../state/SessionContext';
import type {
  AppId,
  InteractionType,
  OperationClassification,
  SessionTranslationEvent,
  SourceContextKind,
  TranslationResponsePayload,
} from '../types/os';
import {
  evaluatePasteCompatibility,
  resolveClientPolicyKey,
} from './compatibility';
import { requestTranslation } from './translationClient';

function createOperationId(): string {
  return `op_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export interface UseMediatedTextOptions {
  appId: AppId;
  recipientId?: string;
  recipientName?: string;
  relationshipContext?: string;
  initialText?: string;
  autoTranslateMode?: 'pause' | 'sentence' | 'none';
  debounceMs?: number;
  conversationContext?: Array<{ sender: 'me' | 'them'; text: string }>;
  documentContext?: string;
  passthrough?: boolean;
  onSettled?: () => void;
}

interface RunTranslationExtra {
  sourceClipboardApp?: AppId;
  sourceClipboardRecipientId?: string;
  sourceContextKind?: SourceContextKind;
  sourceRelationshipContext?: string;
  parentEventId?: string;
  applyToField?: boolean;
}

export interface PreparedCommittedSend {
  sourceText: string;
  operationId: string;
  sessionId: string;
  sourceContextKind: SourceContextKind;
  parentEventId?: string;
  preTranslatedPaste: PasteSemanticFeedback | null;
}

export function useMediatedText({
  appId,
  recipientId = 'default',
  recipientName,
  relationshipContext,
  initialText = '',
  autoTranslateMode = 'none',
  debounceMs = 1100,
  conversationContext,
  documentContext,
  passthrough = false,
  onSettled,
}: UseMediatedTextOptions) {
  const {
    sessionId,
    resetCounter,
    recordEvent,
    recordDeletedTrace,
    recordRequestOutcome,
    devProviderOverride,
    acquirePendingTranslation,
    getSessionGeneration,
    isSessionGenerationCurrent,
  } = useSession();
  const {
    internalClipboard,
    copyToClipboard,
    setApiErrorBanner,
    registerEditorActions,
    openCompatibilityDialog,
  } = useOS();

  const [text, setText] = useState(initialText);
  const [isTranslating, setIsTranslating] = useState(false);
  const [justSettled, setJustSettled] = useState(false);
  const [lastPasteFeedback, setLastPasteFeedback] = useState<PasteSemanticFeedback | null>(null);
  const [lastEventId, setLastEventId] = useState<string | undefined>(undefined);

  const editVersionRef = useRef(0);
  const latestTextRef = useRef(initialText);
  const latestTargetRef = useRef<{ appId: AppId; recipientId: string }>({ appId, recipientId });
  const lastTranslatedOutputRef = useRef(initialText);
  const lastHumanTextRef = useRef(initialText);
  const lastDestinationRegisterRef = useRef<string | undefined>(undefined);
  const rawRecoveryStackRef = useRef<string[]>([]);
  const previousAttemptsRef = useRef<string[]>([]);
  const debounceTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const committedControllersRef = useRef<Set<AbortController>>(new Set());
  const abortReasonsRef = useRef<WeakMap<AbortController, 'canceled' | 'superseded'>>(new WeakMap());
  const draftCycleIdRef = useRef<string>(createOperationId());
  const cycleHasCompletedOpRef = useRef<boolean>(false);
  const lastEventIdRef = useRef<string | undefined>(undefined);
  const lastCompletedPasteRecordRef = useRef<PasteSemanticFeedback | null>(null);
  const undoStackRef = useRef<string[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement | HTMLInputElement | null>(null);

  useEffect(() => {
    latestTextRef.current = text;
  }, [text]);

  useEffect(() => {
    latestTargetRef.current = { appId, recipientId };
  }, [appId, recipientId]);

  // Clear paste feedback when switching conversation recipients within the same app
  useEffect(() => {
    setLastPasteFeedback(null);
    lastCompletedPasteRecordRef.current = null;
    cycleHasCompletedOpRef.current = false;
    lastTranslatedOutputRef.current = '';
    lastDestinationRegisterRef.current = undefined;
    lastEventIdRef.current = undefined;
    setLastEventId(undefined);
    draftCycleIdRef.current = createOperationId();
  }, [appId, recipientId]);

  const cancelPending = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    if (abortControllerRef.current) {
      abortReasonsRef.current.set(abortControllerRef.current, 'canceled');
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  useEffect(() => {
    const committed = committedControllersRef.current;
    return () => {
      cancelPending();
      for (const c of committed) {
        c.abort();
      }
      committed.clear();
    };
  }, [cancelPending]);

  useEffect(() => {
    if (resetCounter === 0) return;
    cancelPending();
    for (const c of committedControllersRef.current) {
      c.abort();
    }
    committedControllersRef.current.clear();
    editVersionRef.current += 1;
    rawRecoveryStackRef.current = [];
    undoStackRef.current = [];
    previousAttemptsRef.current = [];
    lastTranslatedOutputRef.current = initialText;
    lastHumanTextRef.current = initialText;
    lastDestinationRegisterRef.current = undefined;
    lastCompletedPasteRecordRef.current = null;
    draftCycleIdRef.current = createOperationId();
    cycleHasCompletedOpRef.current = false;
    lastEventIdRef.current = undefined;
    setLastEventId(undefined);
    setText(initialText);
    setLastPasteFeedback(null);
    setIsTranslating(false);
    setJustSettled(false);
  }, [cancelPending, initialText, resetCounter]);

  const triggerSettleFlash = useCallback(() => {
    setJustSettled(true);
    onSettled?.();
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
    }
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      setJustSettled(false);
    }, 650);
  }, [onSettled]);

  const classifyOperation = useCallback(
    (interactionType: InteractionType): {
      classification: OperationClassification;
      countsAsCompleted: boolean;
    } => {
      if (passthrough) {
        return { classification: 'passthrough', countsAsCompleted: false };
      }
      if (interactionType === 'send' || interactionType === 'paste' || interactionType === 'undo-backtranslate') {
        return { classification: 'completed', countsAsCompleted: true };
      }
      // Correspondence apps with explicit Send treat typing/phrase/paragraph as intermediate until Send
      const hasExplicitSend = appId === 'mail' || appId === 'messages' || appId === 'dating';
      if (hasExplicitSend) {
        return { classification: 'intermediate', countsAsCompleted: false };
      }
      // Document editors without Send (Pages/Cover Letter, Resume) count settled phrase/paragraph edits
      if (interactionType === 'phrase' || interactionType === 'paragraph') {
        return { classification: 'completed', countsAsCompleted: true };
      }
      return { classification: 'intermediate', countsAsCompleted: false };
    },
    [appId, passthrough],
  );

  const runTranslation = useCallback(
    async (
      sourceText: string,
      interactionType: InteractionType,
      extra?: RunTranslationExtra,
    ): Promise<string> => {
      const trimmed = sourceText.trim();
      if (!trimmed || passthrough) {
        if (passthrough && trimmed && (interactionType === 'paste' || interactionType === 'send')) {
          recordRequestOutcome('passthrough');
        }
        return sourceText;
      }

      if (isCapacityExhausted()) {
        noteCapacityRefusal();
        setApiErrorBanner(CAPACITY_EXHAUSTED_LINES.revision);
        return sourceText;
      }

      if (abortControllerRef.current) {
        abortReasonsRef.current.set(abortControllerRef.current, 'superseded');
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const sessionGen = getSessionGeneration();
      const releasePending = acquirePendingTranslation(controller);
      const versionAtStart = editVersionRef.current;
      const requestId = `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      if (interactionType === 'paste' && cycleHasCompletedOpRef.current) {
        draftCycleIdRef.current = createOperationId();
        cycleHasCompletedOpRef.current = false;
      }
      const operationId = draftCycleIdRef.current;
      const { classification, countsAsCompleted } = classifyOperation(interactionType);

      const isAlreadyMediatedText =
        Boolean(lastTranslatedOutputRef.current) && sourceText === lastTranslatedOutputRef.current;
      const resolvedSourceContextKind: SourceContextKind =
        extra?.sourceContextKind ??
        (interactionType === 'undo-backtranslate' || isAlreadyMediatedText
          ? 'previously_translated_message'
          : interactionType === 'paste'
            ? 'unknown'
            : appId === 'notes'
              ? 'notes'
              : 'unmediated_personal_composition');
      const resolvedParentEventId =
        extra?.parentEventId ??
        (resolvedSourceContextKind === 'previously_translated_message'
          ? lastEventIdRef.current
          : undefined);

      setIsTranslating(true);

      try {
        const result = await requestTranslation(
          {
            appId,
            recipientId,
            recipientName,
            relationshipContext,
            interactionType,
            sourceText,
            unitOfTranslation:
              sourceText.includes('\n') ? 'paragraph' : sourceText.split(' ').length > 5 ? 'sentence' : 'phrase',
            conversationContext,
            documentContext,
            previousAttempts: previousAttemptsRef.current.slice(-3),
            sourceClipboardApp: extra?.sourceClipboardApp,
            sourceClipboardRecipientId: extra?.sourceClipboardRecipientId,
            sourceContextKind: resolvedSourceContextKind,
            sourceRelationshipContext: extra?.sourceRelationshipContext,
            parentEventId: resolvedParentEventId,
            operationId,
            translationExplicitlyRequested: false,
            sessionId,
            requestId,
            providerOverride: devProviderOverride,
          },
          controller.signal,
        );

        // Session isolation guard: ignore responses belonging to an invalidated or logged-out session
        if (!isSessionGenerationCurrent(sessionGen)) {
          return sourceText;
        }

        // Stale response protection: never overwrite newer user typing during auto-translation
        if (
          (interactionType === 'typing' ||
            interactionType === 'phrase' ||
            interactionType === 'paragraph') &&
          editVersionRef.current !== versionAtStart
        ) {
          recordRequestOutcome('superseded');
          return sourceText;
        }

        setApiErrorBanner(null);

        if (!result.unchanged) {
          rawRecoveryStackRef.current.push(sourceText);
          if (rawRecoveryStackRef.current.length > 20) {
            rawRecoveryStackRef.current.shift();
          }
          previousAttemptsRef.current.push(result.translatedText);
        }

        const recorded = recordEvent({
          appId,
          recipientId,
          recipientName,
          interactionType,
          initiatingOperation: interactionType,
          sourceApp:
            extra?.sourceClipboardApp ??
            (resolvedSourceContextKind === 'unknown' ? 'unknown' : appId),
          sourceRecipientId: extra?.sourceClipboardRecipientId,
          sourceRelationship: extra?.sourceRelationshipContext,
          sourceContextKind: result.sourceContextKind ?? resolvedSourceContextKind,
          sourceRegister: result.semantics?.sourceRegister,
          destinationApp: appId,
          destinationRecipientId: recipientId,
          destinationRelationship: relationshipContext ?? recipientName ?? recipientId,
          destinationRegister: result.destinationRegister ?? result.semantics?.targetRegister,
          sourceText,
          translatedText: result.translatedText,
          unchanged: result.unchanged,
          revision: previousAttemptsRef.current.length,
          latencyMs: result.latencyMs,
          policyKey: result.policyKey,
          policyVersion: result.policyVersion,
          provider: result.provider,
          isMock: result.isMock,
          semantics: result.semantics,
          semanticsStatus: result.semanticsStatus,
          translationExplicitlyRequested: result.translationExplicitlyRequested,
          translationRequiredByContext: result.translationRequiredByContext,
          operationId,
          operationClassification: classification,
          countsAsCompletedOperation: countsAsCompleted,
          parentEventId: resolvedParentEventId,
        });

        if (recorded) {
          lastEventIdRef.current = recorded.id;
          setLastEventId(recorded.id);
        }
        lastDestinationRegisterRef.current =
          result.destinationRegister ?? result.semantics?.targetRegister;

        if (classification === 'completed') {
          recordRequestOutcome('completed');
          if (interactionType === 'send') {
            draftCycleIdRef.current = createOperationId();
            cycleHasCompletedOpRef.current = false;
            lastEventIdRef.current = undefined;
            setLastEventId(undefined);
          } else {
            cycleHasCompletedOpRef.current = true;
          }
        } else if (classification === 'intermediate') {
          recordRequestOutcome('intermediate');
        } else {
          recordRequestOutcome('passthrough');
        }

        if (!result.unchanged && extra?.applyToField !== false) {
          lastTranslatedOutputRef.current = result.translatedText;
          setText(result.translatedText);
          triggerSettleFlash();
        }

        return result.translatedText;
      } catch (err) {
        const errorObj = err as Error & { name?: string };
        if (!isSessionGenerationCurrent(sessionGen)) {
          return sourceText;
        }
        if (errorObj.name === 'AbortError') {
          const reason = abortReasonsRef.current.get(controller) ?? 'canceled';
          recordRequestOutcome(reason);
          return sourceText;
        }
        if (isCapacityExhaustedError(err)) {
          setApiErrorBanner(CAPACITY_EXHAUSTED_LINES.revision);
          return sourceText;
        }
        recordRequestOutcome('failed');
        setApiErrorBanner(SERVICE_UNAVAILABLE_LINE);
        return sourceText;
      } finally {
        releasePending();
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
          setIsTranslating(false);
        }
      }
    },
    [
      acquirePendingTranslation,
      appId,
      classifyOperation,
      conversationContext,
      devProviderOverride,
      documentContext,
      getSessionGeneration,
      isSessionGenerationCurrent,
      passthrough,
      recipientId,
      recipientName,
      recordEvent,
      recordRequestOutcome,
      relationshipContext,
      sessionId,
      setApiErrorBanner,
      triggerSettleFlash,
    ],
  );

  const handleTextChange = useCallback(
    (nextValue: string) => {
      const prev = text;
      editVersionRef.current += 1;

      if (prev.length - nextValue.length >= 6) {
        recordDeletedTrace(appId, recipientId, prev);
      }

      // If a previous paste/document edit completed its operation cycle and user now edits, start a fresh cycle
      if (cycleHasCompletedOpRef.current && nextValue !== lastTranslatedOutputRef.current) {
        draftCycleIdRef.current = createOperationId();
        cycleHasCompletedOpRef.current = false;
        lastCompletedPasteRecordRef.current = null;
        setLastPasteFeedback(null);
      }
      if (!nextValue.trim()) {
        draftCycleIdRef.current = createOperationId();
        cycleHasCompletedOpRef.current = false;
        lastCompletedPasteRecordRef.current = null;
        lastEventIdRef.current = undefined;
        setLastEventId(undefined);
        lastDestinationRegisterRef.current = undefined;
        setLastPasteFeedback(null);
      }

      lastHumanTextRef.current = nextValue;
      undoStackRef.current.push(prev);
      if (undoStackRef.current.length > 60) {
        undoStackRef.current.shift();
      }
      setText(nextValue);

      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      if (passthrough || autoTranslateMode === 'none') return;
      if (!nextValue.trim() || nextValue === lastTranslatedOutputRef.current) return;

      const endsSentence = /[.!?]\s$/.test(nextValue) || /[.!?]$/.test(nextValue);
      const delay = autoTranslateMode === 'sentence' && endsSentence ? 480 : debounceMs;

      if (nextValue.trim().length < 8) return;

      debounceTimerRef.current = window.setTimeout(() => {
        void runTranslation(nextValue, endsSentence ? 'phrase' : 'typing', { applyToField: true });
      }, delay);
    },
    [
      appId,
      autoTranslateMode,
      debounceMs,
      passthrough,
      recipientId,
      recordDeletedTrace,
      runTranslation,
      text,
    ],
  );

  const buildCopyProvenance = useCallback(
    (selected: string) => {
      const isTranslatedOutput =
        !passthrough &&
        Boolean(lastTranslatedOutputRef.current) &&
        (selected === lastTranslatedOutputRef.current ||
          lastTranslatedOutputRef.current.includes(selected));
      const sourcePolicyKey = resolveClientPolicyKey(appId, recipientId);
      const sourceContextKind: SourceContextKind = isTranslatedOutput
        ? 'previously_translated_message'
        : appId === 'notes'
          ? 'notes'
          : 'unmediated_personal_composition';
      const sourceRegister = isTranslatedOutput
        ? lastDestinationRegisterRef.current
        : appId === 'notes'
          ? 'Unmediated personal composition'
          : undefined;

      return {
        sourcePolicyKey,
        sourceRegister,
        sourceContextKind,
        sourceRelationship: recipientName ?? relationshipContext,
        parentEventId: isTranslatedOutput ? lastEventIdRef.current : undefined,
        wasPreviouslyTranslated: isTranslatedOutput,
      };
    },
    [appId, passthrough, recipientId, recipientName, relationshipContext],
  );

  const performCopy = useCallback(
    (e?: React.ClipboardEvent) => {
      const el = textareaRef.current;
      let selected = text;
      if (el && typeof el.selectionStart === 'number' && typeof el.selectionEnd === 'number') {
        if (el.selectionEnd > el.selectionStart) {
          selected = text.slice(el.selectionStart, el.selectionEnd);
        }
      }
      if (!selected) return;
      copyToClipboard(selected, appId, recipientId, buildCopyProvenance(selected));
      if (e) {
        e.preventDefault();
        e.clipboardData?.setData('text/plain', selected);
      }
    },
    [appId, buildCopyProvenance, copyToClipboard, recipientId, text],
  );

  const performCut = useCallback(
    (e?: React.ClipboardEvent) => {
      const el = textareaRef.current;
      if (!el || typeof el.selectionStart !== 'number' || typeof el.selectionEnd !== 'number') {
        return;
      }
      const start = el.selectionStart;
      const end = el.selectionEnd;
      if (end <= start) return;
      const selected = text.slice(start, end);
      copyToClipboard(selected, appId, recipientId, buildCopyProvenance(selected));
      recordDeletedTrace(appId, recipientId, selected);
      if (e) {
        e.preventDefault();
        e.clipboardData?.setData('text/plain', selected);
      }
      const next = text.slice(0, start) + text.slice(end);
      editVersionRef.current += 1;
      undoStackRef.current.push(text);
      if (undoStackRef.current.length > 60) {
        undoStackRef.current.shift();
      }
      if (cycleHasCompletedOpRef.current) {
        draftCycleIdRef.current = createOperationId();
        cycleHasCompletedOpRef.current = false;
        lastCompletedPasteRecordRef.current = null;
        setLastPasteFeedback(null);
      }
      setText(next);
    },
    [appId, buildCopyProvenance, copyToClipboard, recipientId, recordDeletedTrace, text],
  );

  const performPaste = useCallback(
    async (e?: React.ClipboardEvent) => {
      const sessionGen = getSessionGeneration();
      let pastedRaw = '';
      let matchedClipboard = false;

      if (e) {
        pastedRaw = e.clipboardData?.getData('text/plain') || '';
        if (
          internalClipboard &&
          (!pastedRaw || pastedRaw.trim() === internalClipboard.text.trim())
        ) {
          pastedRaw = internalClipboard.text;
          matchedClipboard = true;
        }
        if (pastedRaw) {
          // Must prevent default synchronously before any async branching or dialog
          e.preventDefault();
        }
      } else if (internalClipboard) {
        pastedRaw = internalClipboard.text;
        matchedClipboard = true;
      } else if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
        try {
          pastedRaw = await navigator.clipboard.readText();
        } catch {
          return;
        }
      }

      if (!isSessionGenerationCurrent(sessionGen)) return;
      if (!pastedRaw.trim()) return;

      const el = textareaRef.current;
      const prePasteText = latestTextRef.current;
      const start =
        el && typeof el.selectionStart === 'number' ? el.selectionStart : prePasteText.length;
      const end =
        el && typeof el.selectionEnd === 'number' ? el.selectionEnd : prePasteText.length;

      const evaluation = evaluatePasteCompatibility({
        clipboard: internalClipboard,
        matchedInternal: matchedClipboard,
        destinationAppId: appId,
        destinationRecipientId: recipientId,
        destinationRecipientName: recipientName,
        destinationPassthrough: passthrough,
      });

      // Compatible context or Notes passthrough: ordinary paste directly into the field
      if (evaluation.compatible) {
        const directCombined =
          prePasteText.slice(0, start) + pastedRaw + prePasteText.slice(end);
        editVersionRef.current += 1;
        undoStackRef.current.push(prePasteText);
        if (undoStackRef.current.length > 60) {
          undoStackRef.current.shift();
        }
        setText(directCombined);
        if (evaluation.reason === 'passthrough_destination') {
          recordRequestOutcome('passthrough');
        }
        return;
      }

      // Incompatible or unknown context: intercept and open Contextual Compatibility Dialog
      const targetApp = appId;
      const targetRecipientId = recipientId;
      const targetRecipientName = recipientName;
      const targetRelationship = relationshipContext;
      const targetConversationContext = conversationContext;
      const targetDocumentContext = documentContext;

      const description = evaluation.source.isUnknown
        ? 'The contents of your clipboard originate from an unknown context and may not match this application’s social expectations. To paste into this application, a contextual equivalent must be established.'
        : 'The contents of your clipboard were composed under a different set of social expectations. To paste into this application, a contextual equivalent must be established.';

      openCompatibilityDialog({
        id: `compat_paste_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        operationKind: 'paste',
        title: 'Original expression not supported.',
        description,
        sourceLabel: evaluation.source.sourceLabel,
        sourceRegister: evaluation.source.sourceRegister,
        destinationLabel: evaluation.destination.destinationLabel,
        destinationPolicyLabel: evaluation.destination.policyLabel,
        previewText: pastedRaw,
        isUnknownSource: evaluation.source.isUnknown,
        blockedActionLabel: 'Paste Original',
        confirmActionLabel: 'Establish Equivalent',
        cancelActionLabel: 'Cancel',
        onEstablish: async (dialogSignal: AbortSignal) => {
          if (!isSessionGenerationCurrent(sessionGen)) {
            const endedErr = new Error('Guest session ended.');
            endedErr.name = 'SessionEndedError';
            throw endedErr;
          }

          if (
            latestTargetRef.current.appId !== targetApp ||
            latestTargetRef.current.recipientId !== targetRecipientId
          ) {
            const staleErr = new Error('Destination context changed.');
            staleErr.name = 'AbortError';
            throw staleErr;
          }

          const reqController = new AbortController();
          const onAbort = () => reqController.abort();
          if (dialogSignal.aborted) {
            reqController.abort();
          } else {
            dialogSignal.addEventListener('abort', onAbort, { once: true });
          }

          const releasePending = acquirePendingTranslation(reqController);
          if (cycleHasCompletedOpRef.current) {
            draftCycleIdRef.current = createOperationId();
            cycleHasCompletedOpRef.current = false;
          }
          const operationId = draftCycleIdRef.current;
          const requestId = `paste_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

          try {
            const result = await requestTranslation(
              {
                appId: targetApp,
                recipientId: targetRecipientId,
                recipientName: targetRecipientName,
                relationshipContext: targetRelationship,
                interactionType: 'paste',
                sourceText: pastedRaw,
                unitOfTranslation: pastedRaw.includes('\n')
                  ? 'paragraph'
                  : pastedRaw.split(' ').length > 5
                    ? 'sentence'
                    : 'phrase',
                conversationContext: targetConversationContext,
                documentContext: targetDocumentContext,
                previousAttempts: previousAttemptsRef.current.slice(-3),
                sourceClipboardApp: evaluation.source.sourceApp,
                sourceClipboardRecipientId: evaluation.source.sourceRecipientId,
                sourceContextKind: evaluation.source.sourceContextKind,
                sourceRelationshipContext: evaluation.source.sourceRelationship,
                parentEventId: evaluation.source.parentEventId,
                operationId,
                translationExplicitlyRequested: false,
                sessionId,
                requestId,
                providerOverride: devProviderOverride,
              },
              reqController.signal,
            );

            if (!isSessionGenerationCurrent(sessionGen)) {
              const endedErr = new Error('Guest session ended.');
              endedErr.name = 'SessionEndedError';
              throw endedErr;
            }

            if (
              latestTargetRef.current.appId !== targetApp ||
              latestTargetRef.current.recipientId !== targetRecipientId
            ) {
              recordRequestOutcome('canceled');
              const staleErr = new Error('Destination context changed.');
              staleErr.name = 'AbortError';
              throw staleErr;
            }

            setApiErrorBanner(null);

            if (!result.unchanged) {
              rawRecoveryStackRef.current.push(pastedRaw);
              if (rawRecoveryStackRef.current.length > 20) {
                rawRecoveryStackRef.current.shift();
              }
              previousAttemptsRef.current.push(result.translatedText);
            }

            const recorded = recordEvent({
              appId: targetApp,
              recipientId: targetRecipientId,
              recipientName: targetRecipientName,
              interactionType: 'paste',
              initiatingOperation: 'paste',
              sourceApp: evaluation.source.isUnknown
                ? 'unknown'
                : evaluation.source.sourceApp ?? 'unknown',
              sourceRecipientId: evaluation.source.sourceRecipientId,
              sourceRelationship: evaluation.source.sourceRelationship,
              sourceContextKind: result.sourceContextKind ?? evaluation.source.sourceContextKind,
              sourceRegister: result.semantics?.sourceRegister,
              destinationApp: targetApp,
              destinationRecipientId: targetRecipientId,
              destinationRelationship:
                targetRelationship ?? targetRecipientName ?? targetRecipientId,
              destinationRegister: result.destinationRegister ?? result.semantics?.targetRegister,
              sourceText: pastedRaw,
              translatedText: result.translatedText,
              unchanged: result.unchanged,
              revision: previousAttemptsRef.current.length,
              latencyMs: result.latencyMs,
              policyKey: result.policyKey,
              policyVersion: result.policyVersion,
              provider: result.provider,
              isMock: result.isMock,
              semantics: result.semantics,
              semanticsStatus: result.semanticsStatus,
              translationExplicitlyRequested: result.translationExplicitlyRequested,
              translationRequiredByContext: result.translationRequiredByContext,
              operationId,
              operationClassification: 'completed',
              countsAsCompletedOperation: true,
              parentEventId: evaluation.source.parentEventId,
            });

            recordRequestOutcome('completed');

            // Scope: only the pasted span crosses the boundary. The equivalent is spliced
            // back at the original selection; surrounding text is never re-translated.
            const currentFieldText = latestTextRef.current;
            const useOriginalRange = currentFieldText === prePasteText;
            const joiner = (before: string) =>
              !before ? '' : /\s$/.test(before) ? '' : before.includes('\n') ? '\n\n' : ' ';
            const compositeBefore = useOriginalRange
              ? prePasteText.slice(0, start) + pastedRaw + prePasteText.slice(end)
              : `${currentFieldText}${joiner(currentFieldText)}${pastedRaw}`;
            const nextComposite = useOriginalRange
              ? prePasteText.slice(0, start) + result.translatedText + prePasteText.slice(end)
              : `${currentFieldText}${joiner(currentFieldText)}${result.translatedText}`;

            editVersionRef.current += 1;
            undoStackRef.current.push(currentFieldText);
            if (undoStackRef.current.length > 60) {
              undoStackRef.current.shift();
            }

            lastTranslatedOutputRef.current = nextComposite;
            lastEventIdRef.current = recorded?.id;
            setLastEventId(recorded?.id);
            lastDestinationRegisterRef.current =
              result.destinationRegister ?? result.semantics?.targetRegister;
            cycleHasCompletedOpRef.current = true;

            const feedback: PasteSemanticFeedback = {
              operationId,
              eventId: recorded?.id,
              // Whole-field original (the composer is delivered as one expression).
              originalPastedText: prePasteText ? compositeBefore : pastedRaw,
              pastedSpanText: pastedRaw,
              translatedPastedText: result.translatedText,
              unchanged: result.unchanged,
              semantics: result.semantics,
              semanticsStatus: result.semanticsStatus,
              sourceLabel: evaluation.source.sourceLabel,
              destinationLabel: evaluation.destination.destinationLabel,
              isUnknownSource: evaluation.source.isUnknown,
            };

            lastCompletedPasteRecordRef.current = feedback;
            setLastPasteFeedback(feedback);
            setText(nextComposite);
            triggerSettleFlash();
          } catch (err) {
            const errObj = err as Error & { name?: string };
            if (errObj?.name === 'SessionEndedError' || !isSessionGenerationCurrent(sessionGen)) {
              throw err;
            }
            if (reqController.signal.aborted || errObj?.name === 'AbortError') {
              recordRequestOutcome('canceled');
              throw err;
            }
            if (isCapacityExhaustedError(err)) throw err;
            recordRequestOutcome('failed');
            throw err;
          } finally {
            dialogSignal.removeEventListener('abort', onAbort);
            releasePending();
          }
        },
      });
    },
    [
      acquirePendingTranslation,
      appId,
      conversationContext,
      devProviderOverride,
      documentContext,
      getSessionGeneration,
      internalClipboard,
      isSessionGenerationCurrent,
      openCompatibilityDialog,
      passthrough,
      recipientId,
      recipientName,
      recordEvent,
      recordRequestOutcome,
      relationshipContext,
      sessionId,
      setApiErrorBanner,
      triggerSettleFlash,
    ],
  );

  const dismissPasteFeedback = useCallback(() => {
    setLastPasteFeedback(null);
  }, []);

  const performUndo = useCallback(() => {
    cancelPending();
    const prev = undoStackRef.current.pop();
    if (prev !== undefined) {
      editVersionRef.current += 1;
      if (cycleHasCompletedOpRef.current) {
        draftCycleIdRef.current = createOperationId();
        cycleHasCompletedOpRef.current = false;
        lastCompletedPasteRecordRef.current = null;
        setLastPasteFeedback(null);
      }
      if (prev !== lastTranslatedOutputRef.current) {
        lastTranslatedOutputRef.current = '';
        lastEventIdRef.current = undefined;
        setLastEventId(undefined);
      }
      setText(prev);
      return;
    }
    const raw = rawRecoveryStackRef.current.pop();
    if (raw !== undefined) {
      editVersionRef.current += 1;
      lastTranslatedOutputRef.current = '';
      lastEventIdRef.current = undefined;
      setLastEventId(undefined);
      cycleHasCompletedOpRef.current = false;
      lastCompletedPasteRecordRef.current = null;
      setLastPasteFeedback(null);
      setText(raw);
    }
  }, [cancelPending]);

  const restoreOriginal = useCallback(() => {
    const raw = rawRecoveryStackRef.current.pop();
    if (raw !== undefined) {
      cancelPending();
      editVersionRef.current += 1;
      undoStackRef.current.push(text);
      lastTranslatedOutputRef.current = '';
      lastEventIdRef.current = undefined;
      setLastEventId(undefined);
      cycleHasCompletedOpRef.current = false;
      lastCompletedPasteRecordRef.current = null;
      setLastPasteFeedback(null);
      setText(raw);
    }
  }, [cancelPending, text]);

  /**
   * Captures current draft metadata for a committed transmission, resets the composer immediately,
   * and rotates draftCycleIdRef so subsequent messages remain isolated.
   */
  const prepareCommittedSend = useCallback((): PreparedCommittedSend => {
    const raw = text.trim();
    const operationId = draftCycleIdRef.current;
    const isUneditedCompletedPaste =
      cycleHasCompletedOpRef.current &&
      Boolean(lastCompletedPasteRecordRef.current) &&
      text === lastTranslatedOutputRef.current;
    const preTranslatedPaste = isUneditedCompletedPaste
      ? lastCompletedPasteRecordRef.current
      : null;

    const isAlreadyMediated =
      Boolean(lastTranslatedOutputRef.current) && text === lastTranslatedOutputRef.current;
    const sourceContextKind: SourceContextKind = isAlreadyMediated
      ? 'previously_translated_message'
      : 'unmediated_personal_composition';
    const parentEventId = isAlreadyMediated ? lastEventIdRef.current : undefined;

    cancelPending();
    draftCycleIdRef.current = createOperationId();
    cycleHasCompletedOpRef.current = false;
    lastEventIdRef.current = undefined;
    setLastEventId(undefined);
    lastTranslatedOutputRef.current = '';
    lastHumanTextRef.current = '';
    lastDestinationRegisterRef.current = undefined;
    lastCompletedPasteRecordRef.current = null;
    rawRecoveryStackRef.current = [];
    undoStackRef.current = [];
    previousAttemptsRef.current = [];
    editVersionRef.current += 1;
    setLastPasteFeedback(null);
    setText('');

    return {
      sourceText: raw,
      operationId,
      sessionId,
      sourceContextKind,
      parentEventId,
      preTranslatedPaste,
    };
  }, [cancelPending, sessionId, text]);

  /**
   * Executes a committed transmission translation asynchronously.
   * Never canceled by draft typing or switching recipients/apps; only aborted on session reset/logout.
   */
  const translateCommittedTransmission = useCallback(
    async (params: {
      sourceText: string;
      operationId: string;
      sessionIdAtSubmit: string;
      recipientId: string;
      recipientName?: string;
      relationshipContext?: string;
      conversationContext?: Array<{ sender: 'me' | 'them'; text: string }>;
      documentContext?: string;
      sourceContextKind?: SourceContextKind;
      parentEventId?: string;
    }): Promise<{
      response: TranslationResponsePayload;
      event: SessionTranslationEvent | null;
    }> => {
      const controller = new AbortController();
      committedControllersRef.current.add(controller);
      const releasePending = acquirePendingTranslation(controller);
      const sessionGen = getSessionGeneration();
      const requestId = `send_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const resolvedSourceContextKind =
        params.sourceContextKind ?? 'unmediated_personal_composition';

      try {
        const result = await requestTranslation(
          {
            appId,
            recipientId: params.recipientId,
            recipientName: params.recipientName,
            relationshipContext: params.relationshipContext,
            interactionType: 'send',
            sourceText: params.sourceText,
            unitOfTranslation: params.sourceText.includes('\n')
              ? 'paragraph'
              : params.sourceText.split(' ').length > 5
                ? 'sentence'
                : 'phrase',
            conversationContext: params.conversationContext,
            documentContext: params.documentContext,
            sourceContextKind: resolvedSourceContextKind,
            parentEventId: params.parentEventId,
            operationId: params.operationId,
            translationExplicitlyRequested: false,
            sessionId: params.sessionIdAtSubmit,
            requestId,
            providerOverride: devProviderOverride,
          },
          controller.signal,
        );

        if (!isSessionGenerationCurrent(sessionGen)) {
          const abortedErr = new Error('Guest session ended.');
          abortedErr.name = 'SessionEndedError';
          throw abortedErr;
        }

        const recorded = recordEvent({
          appId,
          recipientId: params.recipientId,
          recipientName: params.recipientName,
          interactionType: 'send',
          initiatingOperation: 'send',
          sourceApp: appId,
          sourceContextKind: result.sourceContextKind ?? resolvedSourceContextKind,
          sourceRegister: result.semantics?.sourceRegister,
          destinationApp: appId,
          destinationRecipientId: params.recipientId,
          destinationRelationship:
            params.relationshipContext ?? params.recipientName ?? params.recipientId,
          destinationRegister: result.destinationRegister ?? result.semantics?.targetRegister,
          sourceText: params.sourceText,
          translatedText: result.translatedText,
          unchanged: result.unchanged,
          revision: 1,
          latencyMs: result.latencyMs,
          policyKey: result.policyKey,
          policyVersion: result.policyVersion,
          provider: result.provider,
          isMock: result.isMock,
          semantics: result.semantics,
          semanticsStatus: result.semanticsStatus,
          translationExplicitlyRequested: result.translationExplicitlyRequested,
          translationRequiredByContext: result.translationRequiredByContext,
          operationId: params.operationId,
          operationClassification: 'completed',
          countsAsCompletedOperation: true,
          parentEventId: params.parentEventId,
        });

        recordRequestOutcome('completed');
        return { response: result, event: recorded };
      } catch (err) {
        const errObj = err as Error & { name?: string };
        if (errObj.name === 'SessionEndedError' || !isSessionGenerationCurrent(sessionGen)) {
          throw err;
        }
        if (errObj.name === 'AbortError') {
          recordRequestOutcome('canceled');
          throw err;
        }
        if (isCapacityExhaustedError(err)) throw err;
        recordRequestOutcome('failed');
        throw err;
      } finally {
        releasePending();
        committedControllersRef.current.delete(controller);
      }
    },
    [
      acquirePendingTranslation,
      appId,
      devProviderOverride,
      getSessionGeneration,
      isSessionGenerationCurrent,
      recordEvent,
      recordRequestOutcome,
    ],
  );

  const bindMenuActions = useCallback(() => {
    registerEditorActions(appId, {
      onCopy: () => performCopy(),
      onCut: () => performCut(),
      onPaste: () => {
        void performPaste();
      },
      onUndo: () => {
        performUndo();
      },
      onRestoreOriginal: restoreOriginal,
      canRestoreOriginal: rawRecoveryStackRef.current.length > 0,
      onSelectAll: () => {
        textareaRef.current?.focus();
        textareaRef.current?.select();
      },
    });
  }, [
    appId,
    performCopy,
    performCut,
    performPaste,
    performUndo,
    registerEditorActions,
    restoreOriginal,
  ]);

  return {
    text,
    setText,
    isTranslating,
    justSettled,
    lastPasteFeedback,
    dismissPasteFeedback,
    lastEventId,
    textareaRef,
    handleTextChange,
    runTranslation,
    prepareCommittedSend,
    translateCommittedTransmission,
    performCopy,
    performCut,
    performPaste,
    performUndo,
    canUndo: undoStackRef.current.length > 0 || rawRecoveryStackRef.current.length > 0,
    restoreOriginal,
    canRestoreOriginal: rawRecoveryStackRef.current.length > 0,
    bindMenuActions,
    cancelPending,
  };
}
