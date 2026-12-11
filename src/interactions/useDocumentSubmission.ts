import { failureReasonOf, type FailureReason } from './capacityGate';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from '../state/SessionContext';
import type { AppId } from '../types/os';
import type { OutgoingTranslationRecord } from './correspondence';
import { EXPRESSION_TRANSITION_MS } from './correspondence';
import { requestTranslation } from './translationClient';

/**
 * documents cross at submission. Composition in Pages and Résumé stays
 * unmediated; "Submit Application…" is the threshold into the institution.
 * One translation call for the whole document. The draft is left intact; the
 * submitted equivalent exists in the submission sheet and the record.
 */
export interface DocumentSubmissionOptions {
  appId: AppId;
  recipientId: string;
  destinationLabel: string;
  recipientName?: string;
  relationshipContext?: string;
  documentContext?: string;
}

export type SubmissionState =
  | { status: 'idle' }
  | { status: 'pending'; record: OutgoingTranslationRecord }
  | { status: 'done'; record: OutgoingTranslationRecord }
  | { status: 'failed'; reason: FailureReason; record: OutgoingTranslationRecord };

export function useDocumentSubmission(options: DocumentSubmissionOptions) {
  const {
    sessionId,
    recordEvent,
    recordRequestOutcome,
    devProviderOverride,
    acquirePendingTranslation,
    getSessionGeneration,
    isSessionGenerationCurrent,
    resetCounter,
  } = useSession();
  const [state, setState] = useState<SubmissionState>({ status: 'idle' });
  const [open, setOpen] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);
  const optsRef = useRef(options);
  optsRef.current = options;

  const cancel = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  useEffect(() => {
    cancel();
    setState({ status: 'idle' });
    setOpen(false);
  }, [resetCounter, cancel]);

  useEffect(() => cancel, [cancel]);

  const submit = useCallback(
    async (draft: string) => {
      const sourceText = draft.trim();
      if (!sourceText) return;
      cancel();
      const o = optsRef.current;
      const messageId = `submit_${o.appId}_${Date.now().toString(36)}`;
      const operationId = `op_${messageId}`;
      const base: OutgoingTranslationRecord = {
        messageId,
        operationId,
        sessionId,
        phase: 'pending',
        originalText: sourceText,
        destinationApp: o.appId,
        destinationRecipientId: o.recipientId,
        destinationLabel: o.destinationLabel,
        hasCompletedOperation: false,
      };
      setState({ status: 'pending', record: base });
      setOpen(true);

      const controller = new AbortController();
      controllerRef.current = controller;
      const release = acquirePendingTranslation(controller);
      const gen = getSessionGeneration();
      try {
        const res = await requestTranslation(
          {
            appId: o.appId,
            recipientId: o.recipientId,
            recipientName: o.recipientName,
            relationshipContext: o.relationshipContext,
            interactionType: 'send',
            sourceText,
            unitOfTranslation: 'paragraph',
            documentContext: o.documentContext,
            sourceContextKind: 'unmediated_personal_composition',
            operationId,
            translationExplicitlyRequested: false,
            sessionId,
            requestId: `req_${messageId}`,
            providerOverride: devProviderOverride,
          },
          controller.signal,
        );
        if (!isSessionGenerationCurrent(gen)) return;
        const event = recordEvent({
          appId: o.appId,
          recipientId: o.recipientId,
          recipientName: o.recipientName,
          interactionType: 'send',
          initiatingOperation: 'send',
          sourceApp: o.appId,
          sourceContextKind: res.sourceContextKind ?? 'unmediated_personal_composition',
          sourceRegister: res.semantics?.sourceRegister,
          destinationApp: o.appId,
          destinationRecipientId: o.recipientId,
          destinationRelationship: o.relationshipContext ?? o.destinationLabel,
          destinationRegister: res.destinationRegister ?? res.semantics?.targetRegister,
          sourceText,
          translatedText: res.translatedText,
          unchanged: res.unchanged,
          revision: 1,
          latencyMs: res.latencyMs,
          policyKey: res.policyKey,
          policyVersion: res.policyVersion,
          provider: res.provider,
          isMock: res.isMock,
          semantics: res.semantics,
          semanticsStatus: res.semanticsStatus,
          translationExplicitlyRequested: res.translationExplicitlyRequested,
          translationRequiredByContext: res.translationRequiredByContext,
          operationId,
          operationClassification: 'completed',
          countsAsCompletedOperation: true,
        });
        recordRequestOutcome('completed');
        const record: OutgoingTranslationRecord = {
          ...base,
          phase: res.unchanged ? 'delivered' : 'transitioning',
          translatedText: res.translatedText,
          unchanged: res.unchanged,
          semantics: res.semantics,
          semanticsStatus: res.semanticsStatus,
          policyKey: res.policyKey,
          eventId: event?.id,
          hasCompletedOperation: true,
        };
        setState({ status: 'done', record });
        if (!res.unchanged) {
          timerRef.current = window.setTimeout(() => {
            timerRef.current = null;
            setState((prev) =>
              prev.status === 'done' && prev.record.messageId === messageId
                ? { status: 'done', record: { ...prev.record, phase: 'delivered' } }
                : prev,
            );
          }, EXPRESSION_TRANSITION_MS);
        }
      } catch (err) {
        if (!isSessionGenerationCurrent(gen)) return;
        const e = err as Error;
        if (e.name === 'AbortError') {
          recordRequestOutcome('canceled');
          setState({ status: 'idle' });
          return;
        }
        const reason = failureReasonOf(err);
        if (reason === 'service') recordRequestOutcome('failed');
        setState({ status: 'failed', reason, record: { ...base, phase: 'failed', failureReason: reason } });
      } finally {
        release();
        if (controllerRef.current === controller) controllerRef.current = null;
      }
    },
    [
      acquirePendingTranslation,
      cancel,
      devProviderOverride,
      getSessionGeneration,
      isSessionGenerationCurrent,
      recordEvent,
      recordRequestOutcome,
      sessionId,
    ],
  );

  const close = useCallback(() => {
    if (state.status === 'pending') {
      cancel();
      setState({ status: 'idle' });
    }
    setOpen(false);
  }, [cancel, state.status]);

  const reopen = useCallback(() => setOpen(true), []);

  return {
    state,
    open,
    submit,
    close,
    reopen,
    lastSubmitted: state.status === 'done' ? state.record : null,
  };
}
