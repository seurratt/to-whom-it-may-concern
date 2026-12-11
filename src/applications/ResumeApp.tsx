import { isCapacityExhaustedError } from '../interactions/capacityGate';
import { SERVICE_UNAVAILABLE_LINE } from '../interactions/serviceStatus';
import { useTranslationContext } from '../interactions/useTranslationContext';
import { Plus, Send, Trash2 } from 'lucide-react';
import { SubmissionSheet } from '../components/SubmissionSheet';
import { useDocumentSubmission } from '../interactions/useDocumentSubmission';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PasteFeedbackStrip, type PasteSemanticFeedback } from '../components/PasteFeedbackStrip';
import {
  ProfileImportFeedbackBanner,
  ProfileImportPromptBanner,
} from '../components/ProfileImportBanner';
import { evaluatePasteCompatibility } from '../interactions/compatibility';
import { requestTranslation } from '../interactions/translationClient';
import { useProfileImport } from '../interactions/useProfileImport';
import { useOS } from '../state/OSContext';
import { useSession } from '../state/SessionContext';

interface ResumeBullet {
  id: string;
  text: string;
  rawBackup?: string;
}

interface ResumeRole {
  id: string;
  title: string;
  org: string;
  dates: string;
  bullets: ResumeBullet[];
}

const INITIAL_ROLES: ResumeRole[] = [
  {
    id: 'role-1',
    title: 'Design & Research Assistant',
    org: 'Urban Media Lab · Cambridge, MA',
    dates: '2025 – Present',
    bullets: [
      {
        id: 'b-1',
        text: 'Coordinated cross-functional studio reviews and synthesized multi-stakeholder documentation.',
      },
      {
        id: 'b-2',
        text: 'Architected interactive web prototypes supporting qualitative user research initiatives.',
      },
    ],
  },
  {
    id: 'role-2',
    title: 'Junior Architectural Intern',
    org: 'Atelier North · Boston, MA',
    dates: '2024 – 2025',
    bullets: [
      {
        id: 'b-3',
        text: 'Managed physical fabrication workflows and maintained shared drawing archives.',
      },
      {
        id: 'b-4',
        text: '',
      },
    ],
  },
];

export function ResumeApp() {
  const {
    sessionId,
    recordEvent,
    recordDeletedTrace,
    recordRequestOutcome,
    resetCounter,
    devProviderOverride,
    acquirePendingTranslation,
    getSessionGeneration,
    isSessionGenerationCurrent,
    profiles,
    updateProfileDescription,
    profileImportDiscovery,
    markProfilePromptSeen,
  } = useSession();
  const {
    activeAppId,
    internalClipboard,
    copyToClipboard,
    setApiErrorBanner,
    registerEditorActions,
    pushNotification,
    openCompatibilityDialog,
    setContextMenu,
  } = useOS();

  const [roles, setRoles] = useState<ResumeRole[]>(INITIAL_ROLES);
  const [focusedBullet, setFocusedBullet] = useState<{ roleId: string; bulletId: string } | null>(
    { roleId: 'role-2', bulletId: 'b-4' },
  );
  const [pendingBulletId, setPendingBulletId] = useState<string | null>(null);
  const [lastPasteFeedback, setLastPasteFeedback] = useState<{
    roleId: string;
    bulletId: string;
    feedback: PasteSemanticFeedback;
  } | null>(null);

  const rolesRef = useRef<ResumeRole[]>(INITIAL_ROLES);
  const lastTranslatedRef = useRef<Record<string, string>>({});
  const bulletEventIdsRef = useRef<Record<string, string>>({});
  const bulletRegistersRef = useRef<Record<string, string>>({});
  const bulletOperationIdsRef = useRef<Record<string, string>>({});
  const bulletUndoHistoryRef = useRef<Record<string, string[]>>({});
  const bulletInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const profileTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const profileUndoHistoryRef = useRef<string[]>([]);
  const [profileFocused, setProfileFocused] = useState(false);
  const controllersRef = useRef<Set<AbortController>>(new Set());

  const resumeProfile = profiles.find((p) => p.id === 'profile_resume') ?? null;

  const submission = useDocumentSubmission({
    appId: 'resume',
    recipientId: 'default',
    destinationLabel: 'Civic Systems Studio',
    recipientName: 'Talent Operations · Civic Systems Studio',
    relationshipContext: 'Recruiters / hiring evaluators',
    documentContext: 'Résumé submitted with an application for the Design Technologist role.',
  });

  const {
    justSettled: profileJustSettled,
    startProfileImport,
    undoImport: undoResumeProfileImport,
    clearImportFeedback: clearResumeProfileFeedback,
  } = useProfileImport({
    destinationProfileId: 'profile_resume',
    onImportApplied: () => {
      profileUndoHistoryRef.current = [];
    },
  });

  useTranslationContext({ appId: 'resume', viewMode: profileFocused ? 'profile' : 'bullet',
    recipientId: profileFocused ? 'profile-import' : focusedBullet?.bulletId },
    profileFocused ? resumeProfile?.parentEventId : focusedBullet ? bulletEventIdsRef.current[focusedBullet.bulletId] : undefined);

  const handleProfileUndo = useCallback(() => {
    const prev = profileUndoHistoryRef.current.pop();
    if (prev !== undefined) {
      updateProfileDescription('profile_resume', prev, { clearImportFeedback: true });
      return;
    }
    if (resumeProfile?.lastImportRecord) {
      undoResumeProfileImport();
    }
  }, [resumeProfile?.lastImportRecord, undoResumeProfileImport, updateProfileDescription]);

  useEffect(() => {
    rolesRef.current = roles;
  }, [roles]);

  useEffect(() => {
    for (const c of controllersRef.current) {
      c.abort();
    }
    controllersRef.current.clear();
    setRoles(INITIAL_ROLES);
    setFocusedBullet({ roleId: 'role-2', bulletId: 'b-4' });
    setPendingBulletId(null);
    setLastPasteFeedback(null);
    lastTranslatedRef.current = {};
    bulletEventIdsRef.current = {};
    bulletRegistersRef.current = {};
    bulletOperationIdsRef.current = {};
    bulletUndoHistoryRef.current = {};
    profileUndoHistoryRef.current = [];
    setProfileFocused(false);
  }, [resetCounter]);

  useEffect(() => {
    const controllers = controllersRef.current;
    return () => {
      for (const c of controllers) {
        c.abort();
      }
      controllers.clear();
    };
  }, []);

  const undoBullet = (roleId: string, bulletId: string) => {
    const prevText = bulletUndoHistoryRef.current[bulletId]?.pop();
    if (prevText !== undefined) {
      setRoles((prev) =>
        prev.map((r) =>
          r.id === roleId
            ? {
                ...r,
                bullets: r.bullets.map((b) =>
                  b.id === bulletId ? { ...b, text: prevText } : b,
                ),
              }
            : r,
        ),
      );
      if (lastPasteFeedback?.bulletId === bulletId) {
        setLastPasteFeedback(null);
      }
      return;
    }

    const activeB = rolesRef.current
      .find((r) => r.id === roleId)
      ?.bullets.find((b) => b.id === bulletId);
    if (activeB?.rawBackup) {
      const raw = activeB.rawBackup;
      setRoles((prev) =>
        prev.map((r) =>
          r.id === roleId
            ? {
                ...r,
                bullets: r.bullets.map((b) =>
                  b.id === bulletId ? { ...b, text: raw, rawBackup: undefined } : b,
                ),
              }
            : r,
        ),
      );
      if (lastPasteFeedback?.bulletId === bulletId) {
        setLastPasteFeedback(null);
      }
    }
  };

  const performBulletPaste = async (
    roleId: string,
    bulletId: string,
    e?: React.ClipboardEvent<HTMLInputElement>,
  ) => {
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

    const currentBullet = rolesRef.current
      .find((r) => r.id === roleId)
      ?.bullets.find((b) => b.id === bulletId);
    const prePasteText = currentBullet?.text ?? '';
    const inputEl = bulletInputRefs.current[bulletId];
    const start =
      inputEl && typeof inputEl.selectionStart === 'number'
        ? inputEl.selectionStart
        : prePasteText.length;
    const end =
      inputEl && typeof inputEl.selectionEnd === 'number'
        ? inputEl.selectionEnd
        : prePasteText.length;

    const evaluation = evaluatePasteCompatibility({
      clipboard: internalClipboard,
      matchedInternal: matchedClipboard,
      destinationAppId: 'resume',
      destinationRecipientId: 'default',
    });

    if (evaluation.compatible) {
      const nextText = prePasteText.slice(0, start) + pastedRaw + prePasteText.slice(end);
      const hist = (bulletUndoHistoryRef.current[bulletId] ??= []);
      hist.push(prePasteText);
      if (hist.length > 30) hist.shift();
      setRoles((prev) =>
        prev.map((r) =>
          r.id === roleId
            ? {
                ...r,
                bullets: r.bullets.map((b) =>
                  b.id === bulletId ? { ...b, text: nextText } : b,
                ),
              }
            : r,
        ),
      );
      return;
    }

    const description = evaluation.source.isUnknown
      ? 'The contents of your clipboard originate from an unknown context and may not match this application’s social expectations. To paste into this application, a contextual equivalent must be established.'
      : 'The contents of your clipboard were composed under a different set of social expectations. To paste into this application, a contextual equivalent must be established.';

    openCompatibilityDialog({
      id: `compat_cv_${Date.now().toString(36)}`,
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

        const reqController = new AbortController();
        const onAbort = () => reqController.abort();
        if (dialogSignal.aborted) {
          reqController.abort();
        } else {
          dialogSignal.addEventListener('abort', onAbort, { once: true });
        }
        controllersRef.current.add(reqController);
        const releasePending = acquirePendingTranslation(reqController);
        const operationId = `op_cv_paste_${bulletId}_${Date.now().toString(36)}`;

        setPendingBulletId(bulletId);
        try {
          const res = await requestTranslation(
            {
              appId: 'resume',
              recipientId: 'default',
              interactionType: 'paste',
              sourceText: pastedRaw,
              sourceClipboardApp: evaluation.source.sourceApp,
              sourceClipboardRecipientId: evaluation.source.sourceRecipientId,
              sourceContextKind: evaluation.source.sourceContextKind,
              sourceRelationshipContext: evaluation.source.sourceRelationship,
              parentEventId: evaluation.source.parentEventId,
              operationId,
              translationExplicitlyRequested: false,
              sessionId,
              requestId: `cv_paste_${Date.now().toString(36)}`,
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
            appId: 'resume',
            recipientId: 'default',
            interactionType: 'paste',
            initiatingOperation: 'paste',
            sourceApp: evaluation.source.isUnknown
              ? 'unknown'
              : evaluation.source.sourceApp ?? 'unknown',
            sourceRecipientId: evaluation.source.sourceRecipientId,
            sourceRelationship: evaluation.source.sourceRelationship,
            sourceContextKind: res.sourceContextKind ?? evaluation.source.sourceContextKind,
            sourceRegister: res.semantics?.sourceRegister,
            destinationApp: 'resume',
            destinationRecipientId: 'default',
            destinationRelationship: 'Recruiters / hiring evaluators',
            destinationRegister: res.destinationRegister ?? res.semantics?.targetRegister,
            sourceText: pastedRaw,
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
            parentEventId: evaluation.source.parentEventId,
          });

          if (recorded) {
            bulletEventIdsRef.current[bulletId] = recorded.id;
          }
          if (res.destinationRegister || res.semantics?.targetRegister) {
            bulletRegistersRef.current[bulletId] =
              res.destinationRegister ?? res.semantics?.targetRegister ?? '';
          }
          bulletOperationIdsRef.current[bulletId] = operationId;
          recordRequestOutcome('completed');

          const liveBullet = rolesRef.current
            .find((r) => r.id === roleId)
            ?.bullets.find((b) => b.id === bulletId);
          const liveText = liveBullet?.text ?? '';
          const canUseRange = liveText === prePasteText;
          const nextCombined = canUseRange
            ? prePasteText.slice(0, start) + res.translatedText + prePasteText.slice(end)
            : liveText
              ? `${liveText} ${res.translatedText}`
              : res.translatedText;

          const hist = (bulletUndoHistoryRef.current[bulletId] ??= []);
          hist.push(liveText);
          if (hist.length > 30) hist.shift();
          lastTranslatedRef.current[bulletId] = nextCombined;

          setRoles((prev) =>
            prev.map((r) =>
              r.id === roleId
                ? {
                    ...r,
                    bullets: r.bullets.map((b) =>
                      b.id === bulletId
                        ? { ...b, text: nextCombined, rawBackup: pastedRaw }
                        : b,
                    ),
                  }
                : r,
            ),
          );

          setLastPasteFeedback({
            roleId,
            bulletId,
            feedback: {
              operationId,
              eventId: recorded?.id,
              originalPastedText: pastedRaw,
              translatedPastedText: res.translatedText,
              unchanged: res.unchanged,
              semantics: res.semantics,
              semanticsStatus: res.semanticsStatus,
              sourceLabel: evaluation.source.sourceLabel,
              destinationLabel: evaluation.destination.destinationLabel,
              isUnknownSource: evaluation.source.isUnknown,
            },
          });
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
          controllersRef.current.delete(reqController);
          if (isSessionGenerationCurrent(sessionGen)) {
            setPendingBulletId((curr) => (curr === bulletId ? null : curr));
          }
        }
      },
    });
  };

  useEffect(() => {
    if (activeAppId === 'resume') {
      const activeRole = roles.find((r) => r.id === focusedBullet?.roleId);
      const activeB = activeRole?.bullets.find((b) => b.id === focusedBullet?.bulletId);
      registerEditorActions('resume', {
        onImportProfile: startProfileImport,
        onCopy: () => {
          if (profileFocused && resumeProfile?.currentDescription) {
            const el = profileTextareaRef.current;
            let selected = resumeProfile.currentDescription;
            if (el && typeof el.selectionStart === 'number' && typeof el.selectionEnd === 'number') {
              if (el.selectionEnd > el.selectionStart) {
                selected = resumeProfile.currentDescription.slice(
                  el.selectionStart,
                  el.selectionEnd,
                );
              }
            }
            if (!selected) return;
            copyToClipboard(selected, 'resume', 'profile-import', {
              sourcePolicyKey: 'resume:profile-import',
              sourceRegister: resumeProfile.lastRegister,
              sourceContextKind: resumeProfile.parentEventId
                ? 'previously_translated_message'
                : 'professional_correspondence',
              parentEventId: resumeProfile.parentEventId,
              wasPreviouslyTranslated: Boolean(resumeProfile.sourceProfileId),
            });
            return;
          }
          if (activeB?.text) {
            const wasTranslated = Boolean(activeB.rawBackup || bulletEventIdsRef.current[activeB.id]);
            copyToClipboard(activeB.text, 'resume', 'default', {
              sourcePolicyKey: 'resume:default',
              sourceRegister: wasTranslated ? bulletRegistersRef.current[activeB.id] : undefined,
              sourceContextKind: wasTranslated
                ? 'previously_translated_message'
                : 'unmediated_personal_composition',
              parentEventId: bulletEventIdsRef.current[activeB.id],
              wasPreviouslyTranslated: wasTranslated,
            });
          }
        },
        onPaste: () => {
          if (!profileFocused && activeRole && activeB) {
            void performBulletPaste(activeRole.id, activeB.id);
          }
        },
        onUndo: () => {
          if (profileFocused) {
            handleProfileUndo();
            return;
          }
          if (!activeRole || !activeB) return;
          undoBullet(activeRole.id, activeB.id);
        },
        onRestoreOriginal: () => {
          if (activeRole && activeB?.rawBackup) {
            const raw = activeB.rawBackup;
            setRoles((prev) =>
              prev.map((r) =>
                r.id === activeRole.id
                  ? {
                      ...r,
                      bullets: r.bullets.map((b) =>
                        b.id === activeB.id ? { ...b, text: raw, rawBackup: undefined } : b,
                      ),
                    }
                  : r,
              ),
            );
          }
        },
        canRestoreOriginal: Boolean(!profileFocused && activeB?.rawBackup),
        onSelectAll: () => {
          if (profileFocused) {
            profileTextareaRef.current?.focus();
            profileTextareaRef.current?.select();
          }
        },
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAppId, focusedBullet, roles, internalClipboard, profileFocused, resumeProfile, startProfileImport, handleProfileUndo]);

  const buildResumeDocument = () => {
    const summaryBlock = resumeProfile?.currentDescription
      ? `PROFILE\n${resumeProfile.currentDescription}\n\n`
      : '';
    return (
      summaryBlock +
      roles
        .map(
          (r) =>
            `${r.title} — ${r.org} (${r.dates})\n` +
            r.bullets
              .filter((b) => b.text.trim())
              .map((b) => `• ${b.text}`)
              .join('\n'),
        )
        .join('\n\n')
    );
  };

  const addBullet = (roleId: string) => {
    const newId = `b_${Date.now()}`;
    setRoles((prev) =>
      prev.map((r) =>
        r.id === roleId ? { ...r, bullets: [...r.bullets, { id: newId, text: '' }] } : r,
      ),
    );
    setFocusedBullet({ roleId, bulletId: newId });
  };

  const removeBullet = (roleId: string, bullet: ResumeBullet) => {
    if (bullet.text.trim()) {
      recordDeletedTrace('resume', 'default', bullet.text);
    }
    setRoles((prev) =>
      prev.map((r) =>
        r.id === roleId
          ? { ...r, bullets: r.bullets.filter((b) => b.id !== bullet.id) }
          : r,
      ),
    );
  };

  return (
    <div className="relative flex-1 min-h-0 flex flex-col bg-[#E8E8EB] text-[#1D1D1F]">
      {submission.open && (
        <SubmissionSheet
          state={submission.state}
          title="Submit Résumé — Design Technologist"
          destinationLabel="Civic Systems Studio"
          onClose={submission.close}
          onRetry={() => void submission.submit(buildResumeDocument())}
        />
      )}
      {/* Toolbar */}
      <div className="h-[40px] shrink-0 px-3.5 border-b border-black/[0.08] bg-[#F5F5F7] flex items-center justify-between text-[12px]">
        <div className="flex items-center gap-3">
          <span className="font-medium text-[#1D1D1F]">Resume_2026.cv</span>
          <span className="text-[#6E6E73]">
            {pendingBulletId ? 'Establishing equivalent…' : 'Saved'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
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
            onClick={() => void submission.submit(buildResumeDocument())}
            disabled={submission.state.status === 'pending'}
            className="px-2.5 py-1 rounded-[5px] bg-[#007AFF] hover:bg-[#0066D6] text-white font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-default"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Submit Résumé…</span>
          </button>
        </div>
      </div>

      {lastPasteFeedback && (
        <PasteFeedbackStrip
          feedback={lastPasteFeedback.feedback}
          onUndo={() => undoBullet(lastPasteFeedback.roleId, lastPasteFeedback.bulletId)}
          onDismiss={() => setLastPasteFeedback(null)}
        />
      )}

      {/* Document Page */}
      <div className="flex-1 overflow-y-auto mac-scroll py-7 px-6">
        <div className="max-w-[650px] min-h-[680px] mx-auto bg-white shadow-[0_2px_14px_rgba(0,0,0,0.1)] px-12 py-11 space-y-6">
          {/* Header */}
          <div className="border-b border-[#1D1D1F] pb-3.5">
            <h1 className="text-[22px] font-semibold tracking-tight text-[#1D1D1F]">
              Alex Rivera
            </h1>
            <p className="text-[12.5px] text-[#48484A] mt-0.5">
              Cambridge, MA · arivera@studio.edu · portfolio.studio.edu
            </p>
          </div>

          {!profileImportDiscovery.promptSeenDestinations.includes('resume') &&
            !profileImportDiscovery.completedDestinations.includes('resume') && (
              <ProfileImportPromptBanner
                onImport={() => {
                  markProfilePromptSeen('resume');
                  startProfileImport();
                }}
                onDismiss={() => markProfilePromptSeen('resume')}
              />
            )}

          {/* Profile / Summary */}
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[#6E6E73]">
                Profile
              </h2>
              {(profileImportDiscovery.promptSeenDestinations.includes('resume') ||
                profileImportDiscovery.completedDestinations.includes('resume')) && (
                <button
                  type="button"
                  onClick={startProfileImport}
                  className="text-[11.5px] text-[#0060DF] hover:underline font-medium cursor-pointer"
                >
                  Import Existing Profile…
                </button>
              )}
            </div>
            <textarea
              ref={profileTextareaRef}
              rows={3}
              value={resumeProfile?.currentDescription ?? ''}
              onFocus={() => setProfileFocused(true)}
              onChange={(e) => {
                const prev = resumeProfile?.currentDescription ?? '';
                profileUndoHistoryRef.current.push(prev);
                if (profileUndoHistoryRef.current.length > 40) {
                  profileUndoHistoryRef.current.shift();
                }
                updateProfileDescription('profile_resume', e.target.value, {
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
                if (!resumeProfile?.currentDescription) return;
                const el = profileTextareaRef.current;
                let selected = resumeProfile.currentDescription;
                if (
                  el &&
                  typeof el.selectionStart === 'number' &&
                  typeof el.selectionEnd === 'number' &&
                  el.selectionEnd > el.selectionStart
                ) {
                  selected = resumeProfile.currentDescription.slice(
                    el.selectionStart,
                    el.selectionEnd,
                  );
                }
                if (!selected) return;
                e.preventDefault();
                e.clipboardData.setData('text/plain', selected);
                copyToClipboard(selected, 'resume', 'profile-import', {
                  sourcePolicyKey: 'resume:profile-import',
                  sourceRegister: resumeProfile.lastRegister,
                  sourceContextKind: resumeProfile.parentEventId
                    ? 'previously_translated_message'
                    : 'professional_correspondence',
                  parentEventId: resumeProfile.parentEventId,
                  wasPreviouslyTranslated: Boolean(resumeProfile.sourceProfileId),
                });
              }}
              placeholder="Summarize your background and practice…"
              className={`w-full text-[13px] leading-[1.55] text-[#1D1D1F] placeholder-[#A1A1A6] bg-transparent border border-black/[0.06] rounded-[6px] px-2.5 py-2 resize-none focus:border-[#007AFF]/45 focus:outline-none ${
                profileJustSettled ? 'mac-text-settled' : ''
              }`}
            />
            {resumeProfile?.lastImportRecord && (
              <ProfileImportFeedbackBanner
                record={resumeProfile.lastImportRecord}
                onUndo={undoResumeProfileImport}
                onDismiss={clearResumeProfileFeedback}
              />
            )}
          </section>

          {/* Education */}
          <section>
            <h2 className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[#6E6E73] mb-2">
              Education
            </h2>
            <div className="flex items-baseline justify-between text-[13px]">
              <div>
                <span className="font-semibold">Harvard Graduate School of Design</span>
                <span className="text-[#48484A]"> — Master in Design Studies</span>
              </div>
              <span className="text-[#6E6E73] text-[12px] tabular-nums">2025 – 2027</span>
            </div>
          </section>

          {/* Experience */}
          <section className="space-y-5">
            <h2 className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[#6E6E73]">
              Experience
            </h2>

            {roles.map((role) => (
              <div key={role.id} className="space-y-2">
                <div className="flex items-baseline justify-between text-[13.5px]">
                  <div>
                    <span className="font-semibold text-[#1D1D1F]">{role.title}</span>
                    <span className="text-[#48484A]"> · {role.org}</span>
                  </div>
                  <span className="text-[12px] text-[#6E6E73] tabular-nums shrink-0">
                    {role.dates}
                  </span>
                </div>

                <ul className="space-y-1.5 pl-4">
                  {role.bullets.map((bullet) => (
                    <li key={bullet.id} className="flex items-start gap-2 group">
                      <span className="text-[#1D1D1F] mt-[5px] text-[10px]">•</span>
                      <input
                        ref={(el) => {
                          bulletInputRefs.current[bullet.id] = el;
                        }}
                        type="text"
                        value={bullet.text}
                        onFocus={() => { setProfileFocused(false); setFocusedBullet({ roleId: role.id, bulletId: bullet.id }); }}
                        onChange={(e) => {
                          const val = e.target.value;
                          const hist = (bulletUndoHistoryRef.current[bullet.id] ??= []);
                          hist.push(bullet.text);
                          if (hist.length > 30) hist.shift();
                          if (val !== lastTranslatedRef.current[bullet.id]) {
                            bulletOperationIdsRef.current[bullet.id] =
                              `op_cv_${bullet.id}_${Date.now().toString(36)}`;
                          }
                          setRoles((prev) =>
                            prev.map((r) =>
                              r.id === role.id
                                ? {
                                    ...r,
                                    bullets: r.bullets.map((b) =>
                                      b.id === bullet.id ? { ...b, text: val } : b,
                                    ),
                                  }
                                : r,
                            ),
                          );
                        }}
                        onCopy={(e) => {
                          if (bullet.text) {
                            e.preventDefault();
                            e.clipboardData.setData('text/plain', bullet.text);
                            const wasTranslated = Boolean(
                              bullet.rawBackup || bulletEventIdsRef.current[bullet.id],
                            );
                            copyToClipboard(bullet.text, 'resume', 'default', {
                              sourcePolicyKey: 'resume:default',
                              sourceRegister: wasTranslated
                                ? bulletRegistersRef.current[bullet.id]
                                : undefined,
                              sourceContextKind: wasTranslated
                                ? 'previously_translated_message'
                                : 'unmediated_personal_composition',
                              parentEventId: bulletEventIdsRef.current[bullet.id],
                              wasPreviouslyTranslated: wasTranslated,
                            });
                          }
                        }}
                        onPaste={(e) => {
                          void performBulletPaste(role.id, bullet.id, e);
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setProfileFocused(false);
                          setFocusedBullet({ roleId: role.id, bulletId: bullet.id });
                          setContextMenu({
                            x: e.clientX,
                            y: e.clientY,
                            items: [
                              {
                                label: 'Undo',
                                shortcut: '⌘Z',
                                onClick: () => undoBullet(role.id, bullet.id),
                              },
                              { divider: true, label: '' },
                              {
                                label: 'Copy',
                                shortcut: '⌘C',
                                onClick: () => {
                                  if (bullet.text) {
                                    const wasTranslated = Boolean(
                                      bullet.rawBackup || bulletEventIdsRef.current[bullet.id],
                                    );
                                    copyToClipboard(bullet.text, 'resume', 'default', {
                                      sourcePolicyKey: 'resume:default',
                                      sourceRegister: wasTranslated
                                        ? bulletRegistersRef.current[bullet.id]
                                        : undefined,
                                      sourceContextKind: wasTranslated
                                        ? 'previously_translated_message'
                                        : 'unmediated_personal_composition',
                                      parentEventId: bulletEventIdsRef.current[bullet.id],
                                      wasPreviouslyTranslated: wasTranslated,
                                    });
                                  }
                                },
                              },
                              {
                                label: 'Paste',
                                shortcut: '⌘V',
                                onClick: () => void performBulletPaste(role.id, bullet.id),
                              },
                              { divider: true, label: '' },
                              {
                                label: 'Select All',
                                shortcut: '⌘A',
                                onClick: () => bulletInputRefs.current[bullet.id]?.select(),
                              },
                            ],
                          });
                        }}
                        onKeyDown={(e) => {
                          // Composition is unmediated; the résumé crosses at Submit.
                          if (e.key === 'Enter') {
                            e.preventDefault();
                          } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
                            e.preventDefault();
                            undoBullet(role.id, bullet.id);
                          }
                        }}
                        placeholder="Describe a task or responsibility…"
                        className="flex-1 text-[13px] leading-[1.5] text-[#1D1D1F] placeholder-[#A1A1A6] bg-transparent border-b border-transparent focus:border-[#007AFF]/40 focus:outline-none py-0.5"
                      />
                      <button
                        type="button"
                        onClick={() => removeBullet(role.id, bullet)}
                        aria-label="Remove bullet"
                        className="opacity-0 group-hover:opacity-100 text-[#6E6E73] hover:text-[#FF3B30] p-0.5 transition-opacity cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  onClick={() => addBullet(role.id)}
                  className="ml-4 text-[12px] text-[#007AFF] hover:text-[#0066D6] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add bullet point</span>
                </button>
              </div>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}
