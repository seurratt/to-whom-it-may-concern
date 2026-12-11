import { isCapacityExhaustedError } from './capacityGate';
import { useCallback, useEffect, useRef, useState } from 'react';
import { evaluateProfileImportCompatibility } from './compatibility';
import { requestTranslation } from './translationClient';
import { useOS } from '../state/OSContext';
import { useSession } from '../state/SessionContext';
import type { ContextualProfile, ProfileImportRecord } from '../types/os';

export function useProfileImport(params: {
  destinationProfileId: string;
  onBeforeOpen?: () => void;
  onImportApplied?: (record: ProfileImportRecord) => void;
}) {
  const { destinationProfileId, onBeforeOpen, onImportApplied } = params;
  const {
    sessionId,
    profiles,
    recordEvent,
    recordRequestOutcome,
    applyProfileImport,
    undoProfileImport,
    clearProfileImportFeedback,
    markProfileImportOpened,
    markProfileImportCompleted,
    acquirePendingTranslation,
    getSessionGeneration,
    isSessionGenerationCurrent,
    devProviderOverride,
    resetCounter,
  } = useSession();
  const {
    openImportProfileDialog,
    openCompatibilityDialog,
    setApiErrorBanner,
  } = useOS();

  const [justSettled, setJustSettled] = useState(false);
  const settleTimerRef = useRef<number | null>(null);
  const profilesRef = useRef(profiles);

  useEffect(() => {
    profilesRef.current = profiles;
  }, [profiles]);

  useEffect(() => {
    setJustSettled(false);
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, [resetCounter]);

  useEffect(() => {
    return () => {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
    };
  }, []);

  const triggerSettleFlash = useCallback(() => {
    setJustSettled(true);
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
    }
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      setJustSettled(false);
    }, 700);
  }, []);

  const destinationProfile =
    profiles.find((p) => p.id === destinationProfileId) ?? null;

  const handleSourceSelected = useCallback(
    (sourceProfile: ContextualProfile) => {
      const latestDest = profilesRef.current.find((p) => p.id === destinationProfileId);
      const latestSource =
        profilesRef.current.find((p) => p.id === sourceProfile.id) ?? sourceProfile;
      if (!latestDest || !latestSource.currentDescription.trim()) return;

      const sessionGen = getSessionGeneration();
      const sourceTextSnapshot = latestSource.currentDescription;
      const previousDestTextSnapshot = latestDest.currentDescription;

      const evaluation = evaluateProfileImportCompatibility({
        sourceProfile: latestSource,
        destinationProfile: latestDest,
      });

      if (evaluation.compatible) {
        const operationId = `op_prof_${destinationProfileId}_${Date.now().toString(36)}`;
        const importRecord: ProfileImportRecord = {
          operationId,
          sourceProfileId: latestSource.id,
          sourceApp: latestSource.appId,
          sourceLabel: evaluation.sourceLabel,
          sourceDescription: sourceTextSnapshot,
          previousDestinationDescription: previousDestTextSnapshot,
          resultingDescription: sourceTextSnapshot,
          unchanged: true,
          semantics: null,
          semanticsStatus: 'passthrough',
          timestamp: Date.now(),
        };
        applyProfileImport(latestDest.id, importRecord, latestSource.lastRegister);
        recordRequestOutcome('passthrough');
        markProfileImportCompleted(latestDest.appId);
        triggerSettleFlash();
        onImportApplied?.(importRecord);
        return;
      }

      openCompatibilityDialog({
        id: `compat_prof_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        operationKind: 'profile_import',
        title: 'Profile compatibility required.',
        description:
          'This profile was established under a different set of social expectations. Some aspects of this identity may require translation before they can be represented in this application.',
        sourceLabel: evaluation.sourceLabel,
        sourceRegister: evaluation.sourceRegister,
        destinationLabel: evaluation.destinationLabel,
        destinationPolicyLabel: evaluation.destinationPolicyLabel,
        previewText: sourceTextSnapshot,
        isUnknownSource: false,
        blockedActionLabel: 'Import Original',
        confirmActionLabel: 'Establish Equivalent',
        cancelActionLabel: 'Cancel',
        onEstablish: async (dialogSignal: AbortSignal) => {
          if (!isSessionGenerationCurrent(sessionGen)) {
            const endedErr = new Error('Guest session ended.');
            endedErr.name = 'SessionEndedError';
            throw endedErr;
          }

          const reqController = new AbortController();
          const onAbort = () => reqController.abort();
          if (dialogSignal.aborted) {
            reqController.abort();
          } else {
            dialogSignal.addEventListener('abort', onAbort, { once: true });
          }

          const releasePending = acquirePendingTranslation(reqController);
          const operationId = `op_prof_${latestDest.appId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
          const requestId = `prof_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

          try {
            const result = await requestTranslation(
              {
                appId: latestDest.appId,
                recipientId: 'profile-import',
                interactionType: 'profile-import',
                sourceText: sourceTextSnapshot,
                unitOfTranslation: 'paragraph',
                documentContext: latestDest.context,
                sourceClipboardApp: latestSource.appId,
                sourceContextKind: evaluation.sourceContextKind,
                sourceRelationshipContext: latestSource.context,
                sourceProfileId: latestSource.id,
                destinationProfileId: latestDest.id,
                parentEventId: latestSource.parentEventId,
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

            setApiErrorBanner(null);

            const recorded = recordEvent({
              appId: latestDest.appId,
              recipientId: 'profile-import',
              recipientName: `${latestDest.label} Profile`,
              interactionType: 'profile-import',
              initiatingOperation: 'profile-import',
              sourceApp: latestSource.appId,
              sourceRelationship: latestSource.context,
              sourceContextKind: result.sourceContextKind ?? evaluation.sourceContextKind,
              sourceRegister: result.semantics?.sourceRegister ?? latestSource.lastRegister,
              destinationApp: latestDest.appId,
              destinationRecipientId: 'profile-import',
              destinationRelationship: latestDest.context,
              destinationRegister:
                result.destinationRegister ?? result.semantics?.targetRegister,
              sourceText: sourceTextSnapshot,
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
              translationExplicitlyRequested: false,
              translationRequiredByContext: result.translationRequiredByContext,
              operationId,
              operationClassification: 'completed',
              countsAsCompletedOperation: true,
              parentEventId: latestSource.parentEventId,
              sourceProfileId: latestSource.id,
              destinationProfileId: latestDest.id,
            });

            recordRequestOutcome('completed');

            const importRecord: ProfileImportRecord = {
              operationId,
              eventId: recorded?.id,
              sourceProfileId: latestSource.id,
              sourceApp: latestSource.appId,
              sourceLabel: evaluation.sourceLabel,
              sourceDescription: sourceTextSnapshot,
              previousDestinationDescription: previousDestTextSnapshot,
              resultingDescription: result.translatedText,
              unchanged: result.unchanged,
              semantics: result.semantics,
              semanticsStatus: result.semanticsStatus,
              timestamp: Date.now(),
            };

            applyProfileImport(
              latestDest.id,
              importRecord,
              result.destinationRegister ?? result.semantics?.targetRegister,
            );
            markProfileImportCompleted(latestDest.appId);
            triggerSettleFlash();
            onImportApplied?.(importRecord);
          } catch (err) {
            const errObj = err as Error & { name?: string };
            if (
              errObj?.name === 'SessionEndedError' ||
              !isSessionGenerationCurrent(sessionGen)
            ) {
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
      applyProfileImport,
      destinationProfileId,
      devProviderOverride,
      getSessionGeneration,
      isSessionGenerationCurrent,
      markProfileImportCompleted,
      onImportApplied,
      openCompatibilityDialog,
      recordEvent,
      recordRequestOutcome,
      sessionId,
      setApiErrorBanner,
      triggerSettleFlash,
    ],
  );

  const startProfileImport = useCallback(() => {
    const dest = profilesRef.current.find((p) => p.id === destinationProfileId);
    if (!dest) return;
    onBeforeOpen?.();
    markProfileImportOpened(dest.appId);
    const sources = profilesRef.current.filter((p) => p.id !== destinationProfileId);
    openImportProfileDialog({
      id: `imp_${destinationProfileId}_${Date.now().toString(36)}`,
      destinationProfileId: dest.id,
      destinationLabel: dest.label,
      sources,
      onSelect: handleSourceSelected,
    });
  }, [
    destinationProfileId,
    handleSourceSelected,
    markProfileImportOpened,
    onBeforeOpen,
    openImportProfileDialog,
  ]);

  return {
    destinationProfile,
    justSettled,
    startProfileImport,
    undoImport: () => undoProfileImport(destinationProfileId),
    clearImportFeedback: () => clearProfileImportFeedback(destinationProfileId),
  };
}
