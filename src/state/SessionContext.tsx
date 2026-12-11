import { mergeEmptiedTrashIds, retainVisibleDeletedTraces } from './semanticTrash';
import { setCapacityExhausted } from '../interactions/capacityGate';
import {
  RESOURCE_PRESSURE_CONFIG,
  combinedPressure,
  conditionsFor,
  contextKey,
  memoryPressure,
  releaseApplicationContexts,
  storagePressure,
} from './resourcePressure';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  AppId,
  ContextualProfile,
  OperationClassification,
  ProfileImportDiscoveryState,
  ProfileImportRecord,
  ProviderId,
  SemanticMetadataStatus,
  SessionLifecycleState,
  SessionTranslationEvent,
  SourceContextKind,
  SystemDiscardedMeaningRecord,
  TranslationRequestCounters,
  TranslationSemantics,
} from '../types/os';
import {
  calculateOperationEmotionalLabor,
  deriveSessionAccounting,
  estimateEventResourceMetadata,
  type SessionDerivedAccounting,
} from './translationAccounting';

export const INACTIVITY_CONFIG = {
  warningAfterMs: 90_000,
  logoutGraceMs: 15_000,
} as const;

export interface DeletedTrace {
  id: string;
  appId: AppId;
  recipientId: string;
  text: string;
  timestamp: number;
}

const SESSION_SCHEMA_VERSION = 2;

const EMPTY_REQUEST_COUNTERS: TranslationRequestCounters = {
  completedOperations: 0,
  intermediateRequests: 0,
  passthroughOperations: 0,
  failedRequests: 0,
  canceledRequests: 0,
  supersededRequests: 0,
};

export const EMPTY_PROFILE_DISCOVERY_STATE: ProfileImportDiscoveryState = {
  hasOpenedImportDialog: false,
  hasCompletedProfileImport: false,
  openedDestinations: [],
  completedDestinations: [],
  promptSeenDestinations: [],
  importCount: 0,
};

export function createInitialProfiles(): ContextualProfile[] {
  const seededAt = Date.now();
  return [
    {
      id: 'profile_resume',
      appId: 'resume',
      context: 'Professional & institutional self-description (Résumé)',
      policyKey: 'resume:profile-import',
      label: 'Résumé',
      currentDescription:
        'Design researcher and architectural designer at the Harvard Graduate School of Design (MDes 2025–2027) combining spatial fabrication, interactive web prototyping, and qualitative inquiry across studio and research environments.',
      timestamp: seededAt,
      status: 'seeded',
      lastRegister: 'Institutional professional summary',
      lastImportRecord: null,
    },
    {
      id: 'profile_dating',
      appId: 'dating',
      context: 'Romantic self-description (Felt)',
      policyKey: 'dating:profile-import',
      label: 'Felt',
      currentDescription:
        'Grad student who still takes photos of weird concrete staircases, drinks too much espresso at studio, and prefers quiet corners over loud bars.',
      timestamp: seededAt,
      status: 'seeded',
      lastRegister: 'Conversational romantic warmth',
      lastImportRecord: null,
    },
    {
      id: 'profile_notes',
      appId: 'notes',
      context: 'Personal unmediated note (Notes)',
      policyKey: 'notes:default',
      label: 'Notes',
      currentDescription:
        'Trying to finish grad school without turning my whole personality into a portfolio. Mostly tired, mildly obsessed with light and odd buildings, figuring out how to pay rent while making work that still feels honest.',
      timestamp: seededAt,
      status: 'seeded',
      lastRegister: 'Unmediated personal reflection',
      lastImportRecord: null,
    },
  ];
}

interface StoredSession {
  schemaVersion: number;
  sessionId: string;
  lifecycleState: SessionLifecycleState;
  hasAcceptedDisclosure: boolean;
  events: SessionTranslationEvent[];
  deletedTraces: DeletedTrace[];
  emptiedDiscardedIds: string[];
  requestCounters: TranslationRequestCounters;
  profiles?: ContextualProfile[];
  profileImportDiscovery?: ProfileImportDiscoveryState;
  /** Contexts translated into whose application has not been closed since. */
  residentContexts?: string[];
  lowPowerMode?: boolean;
  /** Low Power Mode engages once when capacity falls to its threshold. */
  lowPowerAutoApplied?: boolean;
}

export interface ResourcePressureState {
  residentContexts: string[];
  memory: number;
  storage: number;
  combined: number;
  lowPowerMode: boolean;
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

const STORAGE_KEY = 'twimc_session_v1';

function createSessionId(): string {
  return `sess_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
}

function isCompatibleStage2Event(raw: unknown): raw is SessionTranslationEvent {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Partial<SessionTranslationEvent>;
  return (
    typeof obj.id === 'string' &&
    typeof obj.sessionId === 'string' &&
    typeof obj.appId === 'string' &&
    typeof obj.destinationApp === 'string' &&
    typeof obj.sourceText === 'string' &&
    typeof obj.translatedText === 'string' &&
    typeof obj.semanticsStatus === 'string' &&
    typeof obj.emotionalLaborCost === 'number' &&
    typeof obj.countsAsCompletedOperation === 'boolean' &&
    Boolean(obj.resourceMetadata && typeof obj.resourceMetadata.estimatedRecordBytes === 'number')
  );
}

function loadSession(): StoredSession {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredSession>;
      if (parsed.sessionId && parsed.lifecycleState === 'active' && parsed.hasAcceptedDisclosure) {
        const compatibleEvents =
          parsed.schemaVersion === SESSION_SCHEMA_VERSION && Array.isArray(parsed.events)
            ? parsed.events.filter(isCompatibleStage2Event)
            : [];
        const counters =
          parsed.schemaVersion === SESSION_SCHEMA_VERSION && parsed.requestCounters
            ? { ...EMPTY_REQUEST_COUNTERS, ...parsed.requestCounters }
            : { ...EMPTY_REQUEST_COUNTERS };
        const emptied =
          parsed.schemaVersion === SESSION_SCHEMA_VERSION && Array.isArray(parsed.emptiedDiscardedIds)
            ? parsed.emptiedDiscardedIds.filter((id): id is string => typeof id === 'string')
            : [];

        const compatibleProfiles =
          parsed.schemaVersion === SESSION_SCHEMA_VERSION &&
          Array.isArray(parsed.profiles) &&
          parsed.profiles.length > 0
            ? parsed.profiles
            : createInitialProfiles();
        const discovery =
          parsed.schemaVersion === SESSION_SCHEMA_VERSION && parsed.profileImportDiscovery
            ? {
                ...EMPTY_PROFILE_DISCOVERY_STATE,
                ...parsed.profileImportDiscovery,
              }
            : { ...EMPTY_PROFILE_DISCOVERY_STATE };

        return {
          schemaVersion: SESSION_SCHEMA_VERSION,
          sessionId: parsed.sessionId,
          lifecycleState: 'active',
          hasAcceptedDisclosure: true,
          events: compatibleEvents,
          deletedTraces: Array.isArray(parsed.deletedTraces) ? parsed.deletedTraces : [],
          emptiedDiscardedIds: emptied,
          requestCounters: counters,
          profiles: compatibleProfiles,
          profileImportDiscovery: discovery,
          residentContexts: strings(parsed.residentContexts),
          lowPowerMode: parsed.lowPowerMode === true,
          lowPowerAutoApplied: parsed.lowPowerAutoApplied === true,
        };
      }
    }
  } catch {
    // Ignore storage read errors or incompatible legacy payloads
  }
  return {
    schemaVersion: SESSION_SCHEMA_VERSION,
    sessionId: createSessionId(),
    lifecycleState: 'awaiting_login',
    hasAcceptedDisclosure: false,
    events: [],
    deletedTraces: [],
    emptiedDiscardedIds: [],
    requestCounters: { ...EMPTY_REQUEST_COUNTERS },
    profiles: createInitialProfiles(),
    profileImportDiscovery: { ...EMPTY_PROFILE_DISCOVERY_STATE },
  };
}

export interface RecordTranslationEventInput {
  appId: AppId;
  recipientId: string;
  recipientName?: string;
  interactionType: SessionTranslationEvent['interactionType'];
  initiatingOperation?: SessionTranslationEvent['initiatingOperation'];
  sourceApp?: AppId | 'unknown';
  sourceRecipientId?: string;
  sourceRelationship?: string;
  sourceContextKind?: SourceContextKind;
  sourceRegister?: string;
  destinationApp?: AppId;
  destinationRecipientId?: string;
  destinationRelationship?: string;
  destinationRegister?: string;
  sourceText: string;
  translatedText: string;
  unchanged?: boolean;
  revision: number;
  latencyMs: number;
  policyKey?: string;
  policyVersion: string;
  provider: ProviderId;
  isMock: boolean;
  semantics?: TranslationSemantics | null;
  semanticsStatus?: SemanticMetadataStatus;
  translationExplicitlyRequested?: boolean;
  translationRequiredByContext?: boolean;
  operationId?: string;
  operationClassification?: OperationClassification;
  countsAsCompletedOperation?: boolean;
  parentEventId?: string;
  sourceProfileId?: string;
  destinationProfileId?: string;
}

interface ResetSessionOptions {
  returnToLogin?: boolean;
}

interface SessionContextValue {
  sessionId: string;
  lifecycleState: SessionLifecycleState;
  hasAcceptedDisclosure: boolean;
  acceptDisclosure: () => void;
  enterGuestSession: () => void;
  logoutConfirmOpen: boolean;
  setLogoutConfirmOpen: (open: boolean) => void;
  logoutGuestSession: () => void;
  prepareShutdownSession: () => void;
  /** Memory, storage and Low Power state; relief lowers future costs only. */
  resourcePressure: ResourcePressureState;
  /** Closing an application releases the contexts it holds in memory. */
  releaseApplicationMemory: (appId: AppId) => void;
  setLowPowerMode: (on: boolean) => void;
  events: SessionTranslationEvent[];
  deletedTraces: DeletedTrace[];
  activeDeletedTraces: DeletedTrace[];
  discardedMeanings: SystemDiscardedMeaningRecord[];
  markDiscardedMeaningsEmptied: (ids: string[]) => void;
  requestCounters: TranslationRequestCounters;
  recordRequestOutcome: (outcome: keyof TranslationRequestCounters | 'failed' | 'canceled' | 'superseded' | 'intermediate' | 'passthrough' | 'completed') => void;
  accounting: SessionDerivedAccounting;
  cumulativeEmotionalLabor: number;
  emotionalCapacity: number;
  energyUsageByContext: Record<string, number>;
  energyUsageByApplication: Partial<Record<AppId, number>>;
  recordEvent: (event: RecordTranslationEventInput) => SessionTranslationEvent | null;
  recordDeletedTrace: (appId: AppId, recipientId: string, text: string) => void;
  resetSession: (options?: ResetSessionOptions) => void;
  resetCounter: number;
  pendingTranslationCount: number;
  acquirePendingTranslation: (controller?: AbortController) => () => void;
  getSessionGeneration: () => number;
  isSessionGenerationCurrent: (generation: number) => boolean;
  inactivityWarningOpen: boolean;
  inactivitySecondsRemaining: number;
  continueGuestSession: () => void;
  recordActivity: () => void;
  devConsoleOpen: boolean;
  setDevConsoleOpen: (open: boolean) => void;
  /** True only when the server reports developer tools enabled (never in the exhibition build). */
  devToolsAvailable: boolean;
  devProviderOverride: ProviderId | undefined;
  setDevProviderOverride: (provider: ProviderId | undefined) => void;
  profiles: ContextualProfile[];
  updateProfileDescription: (
    profileId: string,
    nextDescription: string,
    options?: { clearImportFeedback?: boolean },
  ) => void;
  applyProfileImport: (
    destinationProfileId: string,
    importRecord: ProfileImportRecord,
    nextRegister?: string,
  ) => void;
  undoProfileImport: (destinationProfileId: string) => void;
  clearProfileImportFeedback: (destinationProfileId: string) => void;
  profileImportDiscovery: ProfileImportDiscoveryState;
  markProfilePromptSeen: (appId: AppId) => void;
  markProfileImportOpened: (appId: AppId) => void;
  markProfileImportCompleted: (appId: AppId) => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [initial] = useState<StoredSession>(() => loadSession());
  const [sessionId, setSessionId] = useState(initial.sessionId);
  const [lifecycleState, setLifecycleState] = useState<SessionLifecycleState>(
    initial.lifecycleState,
  );
  const [events, setEvents] = useState<SessionTranslationEvent[]>(initial.events);
  const [deletedTraces, setDeletedTraces] = useState<DeletedTrace[]>(initial.deletedTraces);
  const [emptiedDiscardedIds, setEmptiedDiscardedIds] = useState<string[]>(
    initial.emptiedDiscardedIds,
  );
  const [requestCounters, setRequestCounters] = useState<TranslationRequestCounters>(
    initial.requestCounters,
  );
  const [profiles, setProfiles] = useState<ContextualProfile[]>(
    () => initial.profiles ?? createInitialProfiles(),
  );
  const [profileImportDiscovery, setProfileImportDiscovery] =
    useState<ProfileImportDiscoveryState>(
      () => initial.profileImportDiscovery ?? { ...EMPTY_PROFILE_DISCOVERY_STATE },
    );
  const [residentContexts, setResidentContexts] = useState<string[]>(() => initial.residentContexts ?? []);
  const [lowPowerMode, setLowPowerModeState] = useState(() => initial.lowPowerMode === true);
  const [lowPowerAutoApplied, setLowPowerAutoApplied] = useState(() => initial.lowPowerAutoApplied === true);
  // Read synchronously when a translation is recorded, so concurrent completions see current conditions.
  const residentRef = useRef(residentContexts);
  const lowPowerRef = useRef(lowPowerMode);
  const activeDiscardedRef = useRef(0);
  const [resetCounter, setResetCounter] = useState(0);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  const [pendingTranslationCount, setPendingTranslationCount] = useState(0);
  const pendingControllersRef = useRef<Map<string, AbortController | undefined>>(new Map());
  const sessionGenerationRef = useRef(1);
  const sessionIdRef = useRef(initial.sessionId);

  const [inactivityWarningOpen, setInactivityWarningOpen] = useState(false);
  const [inactivitySecondsRemaining, setInactivitySecondsRemaining] = useState(
    Math.ceil(INACTIVITY_CONFIG.logoutGraceMs / 1000),
  );

  const warningTimerRef = useRef<number | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);
  const lastActivityAtRef = useRef<number>(Date.now());
  const lastMouseMoveAtRef = useRef<number>(0);

  const [devConsoleOpen, setDevConsoleOpen] = useState(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('dev') === '1';
    }
    return false;
  });
  const [devProviderOverride, setDevProviderOverride] = useState<ProviderId | undefined>(
    undefined,
  );
  const [devToolsAvailable, setDevToolsAvailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { devTools?: boolean } | null) => {
        if (!cancelled) setDevToolsAvailable(Boolean(data?.devTools));
      })
      .catch(() => {
        if (!cancelled) setDevToolsAvailable(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const hasAcceptedDisclosure = lifecycleState === 'active';

  useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);

  const clearInactivityTimers = useCallback(() => {
    if (warningTimerRef.current !== null) {
      window.clearTimeout(warningTimerRef.current);
      warningTimerRef.current = null;
    }
    if (countdownIntervalRef.current !== null) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
  }, []);

  const abortAllPendingTranslations = useCallback(() => {
    for (const controller of pendingControllersRef.current.values()) {
      try {
        controller?.abort();
      } catch {
        // Ignore abort errors
      }
    }
    pendingControllersRef.current.clear();
    setPendingTranslationCount(0);
  }, []);

  useEffect(() => {
    try {
      if (lifecycleState === 'active') {
        const payload: StoredSession = {
          schemaVersion: SESSION_SCHEMA_VERSION,
          sessionId,
          lifecycleState: 'active',
          hasAcceptedDisclosure: true,
          events,
          deletedTraces,
          emptiedDiscardedIds,
          requestCounters,
          profiles,
          profileImportDiscovery,
          residentContexts,
          lowPowerMode,
          lowPowerAutoApplied,
        };
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } else {
        sessionStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [
    sessionId,
    lifecycleState,
    events,
    deletedTraces,
    emptiedDiscardedIds,
    requestCounters,
    profiles,
    profileImportDiscovery,
    residentContexts,
    lowPowerMode,
    lowPowerAutoApplied,
  ]);

  const resetSession = useCallback(
    (options?: ResetSessionOptions) => {
      const returnToLogin = options?.returnToLogin !== false;
      clearInactivityTimers();
      sessionGenerationRef.current += 1;
      abortAllPendingTranslations();

      const nextId = createSessionId();
      sessionIdRef.current = nextId;
      setInactivityWarningOpen(false);
      setLogoutConfirmOpen(false);
      setInactivitySecondsRemaining(Math.ceil(INACTIVITY_CONFIG.logoutGraceMs / 1000));
      setSessionId(nextId);
      setEvents([]);
      setDeletedTraces([]);
      setEmptiedDiscardedIds([]);
      setRequestCounters({ ...EMPTY_REQUEST_COUNTERS });
      const freshProfiles = createInitialProfiles();
      setProfiles(freshProfiles);
      setProfileImportDiscovery({ ...EMPTY_PROFILE_DISCOVERY_STATE });
      setResidentContexts([]);
      residentRef.current = [];
      setLowPowerModeState(false);
      lowPowerRef.current = false;
      setLowPowerAutoApplied(false);
      setResetCounter((c) => c + 1);

      if (returnToLogin) {
        setLifecycleState('awaiting_login');
        try {
          sessionStorage.removeItem(STORAGE_KEY);
        } catch {
          // Ignore
        }
      } else {
        lastActivityAtRef.current = Date.now();
        setLifecycleState('active');
        try {
          const payload: StoredSession = {
            schemaVersion: SESSION_SCHEMA_VERSION,
            sessionId: nextId,
            lifecycleState: 'active',
            hasAcceptedDisclosure: true,
            events: [],
            deletedTraces: [],
            emptiedDiscardedIds: [],
            requestCounters: { ...EMPTY_REQUEST_COUNTERS },
            profiles: freshProfiles,
            profileImportDiscovery: { ...EMPTY_PROFILE_DISCOVERY_STATE },
          };
          sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
        } catch {
          // Ignore
        }
      }
    },
    [abortAllPendingTranslations, clearInactivityTimers],
  );

  const enterGuestSession = useCallback(() => {
    clearInactivityTimers();
    sessionGenerationRef.current += 1;
    abortAllPendingTranslations();
    const nextId = createSessionId();
    sessionIdRef.current = nextId;
    lastActivityAtRef.current = Date.now();
    setSessionId(nextId);
    setEvents([]);
    setDeletedTraces([]);
    setEmptiedDiscardedIds([]);
    setRequestCounters({ ...EMPTY_REQUEST_COUNTERS });
    setProfiles(createInitialProfiles());
    setProfileImportDiscovery({ ...EMPTY_PROFILE_DISCOVERY_STATE });
    setResidentContexts([]);
    residentRef.current = [];
    setLowPowerModeState(false);
    lowPowerRef.current = false;
    setLowPowerAutoApplied(false);
    setLogoutConfirmOpen(false);
    setInactivityWarningOpen(false);
    setInactivitySecondsRemaining(Math.ceil(INACTIVITY_CONFIG.logoutGraceMs / 1000));
    setLifecycleState('active');
    setResetCounter((c) => c + 1);
  }, [abortAllPendingTranslations, clearInactivityTimers]);

  const logoutGuestSession = useCallback(() => {
    setLifecycleState('ending');
    resetSession({ returnToLogin: true });
  }, [resetSession]);

  // Reserved lifecycle transition for future Disable Translation / shutdown feature
  const prepareShutdownSession = useCallback(() => {
    setLifecycleState('ending');
    resetSession({ returnToLogin: true });
  }, [resetSession]);

  const acquirePendingTranslation = useCallback((controller?: AbortController) => {
    const token = `pend_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    pendingControllersRef.current.set(token, controller);
    setPendingTranslationCount(pendingControllersRef.current.size);
    return () => {
      if (pendingControllersRef.current.delete(token)) {
        setPendingTranslationCount(pendingControllersRef.current.size);
      }
    };
  }, []);

  const getSessionGeneration = useCallback(() => sessionGenerationRef.current, []);

  const isSessionGenerationCurrent = useCallback(
    (generation: number) => sessionGenerationRef.current === generation,
    [],
  );

  const scheduleWarningCheck = useCallback((delayMs: number) => {
    if (warningTimerRef.current !== null) {
      window.clearTimeout(warningTimerRef.current);
    }
    warningTimerRef.current = window.setTimeout(() => {
      warningTimerRef.current = null;
      if (pendingControllersRef.current.size > 0) {
        // Defer warning while a translation request is actively pending
        scheduleWarningCheck(1000);
        return;
      }
      const elapsed = Date.now() - lastActivityAtRef.current;
      if (elapsed < INACTIVITY_CONFIG.warningAfterMs) {
        scheduleWarningCheck(INACTIVITY_CONFIG.warningAfterMs - elapsed);
        return;
      }
      setInactivitySecondsRemaining(Math.ceil(INACTIVITY_CONFIG.logoutGraceMs / 1000));
      setInactivityWarningOpen(true);
    }, delayMs);
  }, []);

  const recordActivity = useCallback(() => {
    if (lifecycleState !== 'active' || inactivityWarningOpen) return;
    lastActivityAtRef.current = Date.now();
    scheduleWarningCheck(INACTIVITY_CONFIG.warningAfterMs);
  }, [inactivityWarningOpen, lifecycleState, scheduleWarningCheck]);

  const continueGuestSession = useCallback(() => {
    setInactivityWarningOpen(false);
    setInactivitySecondsRemaining(Math.ceil(INACTIVITY_CONFIG.logoutGraceMs / 1000));
    lastActivityAtRef.current = Date.now();
    if (countdownIntervalRef.current !== null) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    if (lifecycleState === 'active') {
      scheduleWarningCheck(INACTIVITY_CONFIG.warningAfterMs);
    }
  }, [lifecycleState, scheduleWarningCheck]);

  // Arm inactivity monitoring when guest session is active
  useEffect(() => {
    if (lifecycleState !== 'active') {
      clearInactivityTimers();
      return;
    }
    if (!inactivityWarningOpen) {
      lastActivityAtRef.current = Date.now();
      scheduleWarningCheck(INACTIVITY_CONFIG.warningAfterMs);
    }

    const onUserInteraction = () => {
      recordActivity();
    };
    const onMouseMove = () => {
      const now = Date.now();
      if (now - lastMouseMoveAtRef.current >= 2000) {
        lastMouseMoveAtRef.current = now;
        recordActivity();
      }
    };

    window.addEventListener('pointerdown', onUserInteraction, { passive: true });
    window.addEventListener('keydown', onUserInteraction);
    window.addEventListener('input', onUserInteraction, true);
    window.addEventListener('wheel', onUserInteraction, { passive: true });
    window.addEventListener('touchstart', onUserInteraction, { passive: true });
    window.addEventListener('mousemove', onMouseMove, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', onUserInteraction);
      window.removeEventListener('keydown', onUserInteraction);
      window.removeEventListener('input', onUserInteraction, true);
      window.removeEventListener('wheel', onUserInteraction);
      window.removeEventListener('touchstart', onUserInteraction);
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, [clearInactivityTimers, inactivityWarningOpen, lifecycleState, recordActivity, scheduleWarningCheck]);

  // Grace countdown while inactivity warning is displayed
  useEffect(() => {
    if (lifecycleState !== 'active' || !inactivityWarningOpen) {
      if (countdownIntervalRef.current !== null) {
        window.clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
      return;
    }

    let deadline = Date.now() + INACTIVITY_CONFIG.logoutGraceMs;
    let lastTick = Date.now();
    setInactivitySecondsRemaining(Math.ceil(INACTIVITY_CONFIG.logoutGraceMs / 1000));

    countdownIntervalRef.current = window.setInterval(() => {
      const now = Date.now();
      const dt = now - lastTick;
      lastTick = now;
      if (pendingControllersRef.current.size > 0) {
        // Never auto-terminate while a translation request is pending
        deadline += dt;
        return;
      }
      const remainingMs = deadline - now;
      if (remainingMs <= 0) {
        if (countdownIntervalRef.current !== null) {
          window.clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
        }
        logoutGuestSession();
      } else {
        setInactivitySecondsRemaining(Math.ceil(remainingMs / 1000));
      }
    }, 500);

    return () => {
      if (countdownIntervalRef.current !== null) {
        window.clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
    };
  }, [inactivityWarningOpen, lifecycleState, logoutGuestSession]);

  // Cleanup all timers on unmount
  useEffect(() => {
    return () => {
      clearInactivityTimers();
    };
  }, [clearInactivityTimers]);

  const recordRequestOutcome = useCallback(
    (
      outcome:
        | keyof TranslationRequestCounters
        | 'failed'
        | 'canceled'
        | 'superseded'
        | 'intermediate'
        | 'passthrough'
        | 'completed',
    ) => {
      if (lifecycleState !== 'active') return;
      setRequestCounters((prev) => {
        switch (outcome) {
          case 'failed':
          case 'failedRequests':
            return { ...prev, failedRequests: prev.failedRequests + 1 };
          case 'canceled':
          case 'canceledRequests':
            return { ...prev, canceledRequests: prev.canceledRequests + 1 };
          case 'superseded':
          case 'supersededRequests':
            return { ...prev, supersededRequests: prev.supersededRequests + 1 };
          case 'intermediate':
          case 'intermediateRequests':
            return { ...prev, intermediateRequests: prev.intermediateRequests + 1 };
          case 'passthrough':
          case 'passthroughOperations':
            return { ...prev, passthroughOperations: prev.passthroughOperations + 1 };
          case 'completed':
          case 'completedOperations':
            return { ...prev, completedOperations: prev.completedOperations + 1 };
          default:
            return prev;
        }
      });
    },
    [lifecycleState],
  );

  const recordEvent = useCallback(
    (input: RecordTranslationEventInput): SessionTranslationEvent | null => {
      if (lifecycleState !== 'active') return null;

      const semantics = input.semantics ?? null;
      const semanticsStatus: SemanticMetadataStatus =
        input.semanticsStatus ?? (semantics ? 'available' : 'unavailable');
      const unchanged = input.unchanged ?? input.translatedText === input.sourceText;
      const operationClassification: OperationClassification =
        input.operationClassification ??
        (semanticsStatus === 'passthrough' ? 'passthrough' : 'completed');
      const countsAsCompletedOperation =
        input.countsAsCompletedOperation ?? operationClassification === 'completed';

      const destinationApp = input.destinationApp ?? input.appId;
      const destinationRecipientId = input.destinationRecipientId ?? input.recipientId;
      const sourceApp = input.sourceApp ?? input.appId;

      // Memory, storage and Low Power conditions are fixed now; later relief cannot alter this cost.
      const destinationKey = contextKey(destinationApp, destinationRecipientId);
      const resourceConditions =
        semanticsStatus === 'passthrough'
          ? undefined
          : conditionsFor({
              residentContexts: residentRef.current,
              destinationKey,
              activeDiscardedCount: activeDiscardedRef.current,
              lowPower: lowPowerRef.current,
            });
      const emotionalLaborCost = calculateOperationEmotionalLabor({
        semantics,
        semanticsStatus,
        unchanged,
        countsAsCompletedOperation,
        multiplier: resourceConditions?.multiplier,
      });
      if (resourceConditions && countsAsCompletedOperation && !residentRef.current.includes(destinationKey)) {
        residentRef.current = [...residentRef.current, destinationKey];
        setResidentContexts(residentRef.current);
      }

      const resourceMetadata = estimateEventResourceMetadata({
        sourceText: input.sourceText,
        translatedText: input.translatedText,
        semantics,
        hasProvenanceLink: Boolean(
          input.parentEventId ||
            input.sourceProfileId ||
            (sourceApp !== 'unknown' && sourceApp !== destinationApp),
        ),
      });

      const entry: SessionTranslationEvent = {
        id: `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        sessionId: sessionIdRef.current,
        appId: input.appId,
        recipientId: input.recipientId,
        recipientName: input.recipientName,
        interactionType: input.interactionType,
        initiatingOperation: input.initiatingOperation ?? input.interactionType,
        sourceApp,
        sourceRecipientId: input.sourceRecipientId,
        sourceRelationship: input.sourceRelationship,
        sourceContextKind:
          input.sourceContextKind ??
          (sourceApp === 'notes' ? 'notes' : 'unmediated_personal_composition'),
        sourceRegister: input.sourceRegister ?? semantics?.sourceRegister ?? 'Unavailable',
        destinationApp,
        destinationRecipientId,
        destinationRelationship:
          input.destinationRelationship ?? input.recipientName ?? destinationRecipientId,
        destinationRegister:
          input.destinationRegister ?? semantics?.targetRegister ?? 'Unavailable',
        sourceText: input.sourceText,
        translatedText: input.translatedText,
        unchanged,
        revision: input.revision,
        timestamp: Date.now(),
        latencyMs: input.latencyMs,
        policyKey: input.policyKey ?? `${destinationApp}:${destinationRecipientId}`,
        policyVersion: input.policyVersion,
        provider: input.provider,
        isMock: input.isMock,
        semantics,
        semanticsStatus,
        translationExplicitlyRequested: Boolean(input.translationExplicitlyRequested),
        translationRequiredByContext:
          input.translationRequiredByContext ?? operationClassification !== 'passthrough',
        operationId: input.operationId,
        operationClassification,
        countsAsCompletedOperation,
        parentEventId: input.parentEventId,
        sourceProfileId: input.sourceProfileId,
        destinationProfileId: input.destinationProfileId,
        emotionalLaborCost,
        resourceConditions,
        resourceMetadata,
      };

      setEvents((prev) => [...prev.slice(-199), entry]);
      return entry;
    },
    [lifecycleState],
  );

  const recordDeletedTrace = useCallback(
    (appId: AppId, recipientId: string, text: string) => {
      if (lifecycleState !== 'active') return;
      const trimmed = text.trim();
      if (trimmed.length < 3) return;
      setDeletedTraces((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.text === trimmed && last.appId === appId) {
          return prev;
        }
        return [
          ...prev.slice(-99),
          {
            id: `del_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            appId,
            recipientId,
            text: trimmed,
            timestamp: Date.now(),
          },
        ];
      });
    },
    [lifecycleState],
  );

  const markDiscardedMeaningsEmptied = useCallback(
    (ids: string[]) => {
      if (lifecycleState !== 'active' || ids.length === 0) return;
      setEmptiedDiscardedIds((prev) => mergeEmptiedTrashIds(prev, ids));
    },
    [lifecycleState],
  );

  const updateProfileDescription = useCallback(
    (
      profileId: string,
      nextDescription: string,
      options?: { clearImportFeedback?: boolean },
    ) => {
      if (lifecycleState !== 'active') return;
      const now = Date.now();
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === profileId
            ? {
                ...p,
                currentDescription: nextDescription,
                timestamp: now,
                status: 'participant',
                lastImportRecord: options?.clearImportFeedback ? null : p.lastImportRecord,
              }
            : p,
        ),
      );
    },
    [lifecycleState],
  );

  const applyProfileImport = useCallback(
    (
      destinationProfileId: string,
      importRecord: ProfileImportRecord,
      nextRegister?: string,
    ) => {
      if (lifecycleState !== 'active') return;
      const now = Date.now();
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === destinationProfileId
            ? {
                ...p,
                currentDescription: importRecord.resultingDescription,
                timestamp: now,
                sourceProfileId: importRecord.sourceProfileId,
                parentEventId: importRecord.eventId,
                status: 'participant',
                lastRegister:
                  nextRegister && nextRegister !== 'Unavailable' ? nextRegister : p.lastRegister,
                lastImportRecord: importRecord,
              }
            : p,
        ),
      );
    },
    [lifecycleState],
  );

  const undoProfileImport = useCallback(
    (destinationProfileId: string) => {
      if (lifecycleState !== 'active') return;
      const now = Date.now();
      setProfiles((prev) =>
        prev.map((p) => {
          if (p.id !== destinationProfileId || !p.lastImportRecord) return p;
          return {
            ...p,
            currentDescription: p.lastImportRecord.previousDestinationDescription,
            timestamp: now,
            lastImportRecord: null,
          };
        }),
      );
    },
    [lifecycleState],
  );

  const clearProfileImportFeedback = useCallback((destinationProfileId: string) => {
    setProfiles((prev) =>
      prev.map((p) => (p.id === destinationProfileId ? { ...p, lastImportRecord: null } : p)),
    );
  }, []);

  const markProfilePromptSeen = useCallback(
    (appId: AppId) => {
      if (lifecycleState !== 'active') return;
      setProfileImportDiscovery((prev) =>
        prev.promptSeenDestinations.includes(appId)
          ? prev
          : {
              ...prev,
              promptSeenDestinations: [...prev.promptSeenDestinations, appId],
            },
      );
    },
    [lifecycleState],
  );

  const markProfileImportOpened = useCallback(
    (appId: AppId) => {
      if (lifecycleState !== 'active') return;
      setProfileImportDiscovery((prev) => ({
        ...prev,
        hasOpenedImportDialog: true,
        openedDestinations: prev.openedDestinations.includes(appId)
          ? prev.openedDestinations
          : [...prev.openedDestinations, appId],
      }));
    },
    [lifecycleState],
  );

  const markProfileImportCompleted = useCallback(
    (appId: AppId) => {
      if (lifecycleState !== 'active') return;
      setProfileImportDiscovery((prev) => ({
        ...prev,
        hasOpenedImportDialog: true,
        hasCompletedProfileImport: true,
        openedDestinations: prev.openedDestinations.includes(appId)
          ? prev.openedDestinations
          : [...prev.openedDestinations, appId],
        completedDestinations: prev.completedDestinations.includes(appId)
          ? prev.completedDestinations
          : [...prev.completedDestinations, appId],
        importCount: prev.importCount + 1,
      }));
    },
    [lifecycleState],
  );

  const activeDeletedTraces = useMemo(() => retainVisibleDeletedTraces(deletedTraces, emptiedDiscardedIds), [deletedTraces, emptiedDiscardedIds]);

  const accounting = useMemo(
    () => deriveSessionAccounting(events, activeDeletedTraces, emptiedDiscardedIds, requestCounters),
    [events, activeDeletedTraces, emptiedDiscardedIds, requestCounters],
  );

  activeDiscardedRef.current = accounting.activeDiscardedMeaningCount;

  const releaseApplicationMemory = useCallback(
    (appId: AppId) => {
      if (lifecycleState !== 'active') return;
      const next = releaseApplicationContexts(residentRef.current, appId);
      if (next.length === residentRef.current.length) return;
      residentRef.current = next;
      setResidentContexts(next);
    },
    [lifecycleState],
  );

  const setLowPowerMode = useCallback(
    (on: boolean) => {
      if (lifecycleState !== 'active') return;
      lowPowerRef.current = on;
      setLowPowerModeState(on);
    },
    [lifecycleState],
  );

  useEffect(() => {
    if (lifecycleState !== 'active' || lowPowerAutoApplied) return;
    if (accounting.emotionalCapacity > RESOURCE_PRESSURE_CONFIG.lowPower.threshold) return;
    setLowPowerAutoApplied(true);
    lowPowerRef.current = true;
    setLowPowerModeState(true);
  }, [accounting.emotionalCapacity, lifecycleState, lowPowerAutoApplied]);

  const resourcePressure = useMemo<ResourcePressureState>(() => {
    const memory = memoryPressure(residentContexts.length);
    const storage = storagePressure(accounting.activeDiscardedMeaningCount);
    return { residentContexts, memory, storage, combined: combinedPressure(memory, storage), lowPowerMode };
  }, [residentContexts, accounting.activeDiscardedMeaningCount, lowPowerMode]);

  // Spent emotional capacity closes every operation that requires translation
  // (see capacityGate). A new guest session begins with full capacity.
  const capacityExhausted = lifecycleState === 'active' && accounting.emotionalCapacity <= 0;
  useLayoutEffect(() => {
    setCapacityExhausted(capacityExhausted);
  }, [capacityExhausted]);

  return (
    <SessionContext.Provider
      value={{
        sessionId,
        lifecycleState,
        hasAcceptedDisclosure,
        acceptDisclosure: enterGuestSession,
        enterGuestSession,
        logoutConfirmOpen,
        setLogoutConfirmOpen,
        logoutGuestSession,
        prepareShutdownSession,
        resourcePressure,
        releaseApplicationMemory,
        setLowPowerMode,
        events,
        deletedTraces,
        activeDeletedTraces,
        discardedMeanings: accounting.discardedMeanings,
        markDiscardedMeaningsEmptied,
        requestCounters,
        recordRequestOutcome,
        accounting,
        cumulativeEmotionalLabor: accounting.cumulativeEmotionalLabor,
        emotionalCapacity: accounting.emotionalCapacity,
        energyUsageByContext: accounting.energyUsageByContext,
        energyUsageByApplication: accounting.energyUsageByApplication,
        recordEvent,
        recordDeletedTrace,
        resetSession,
        resetCounter,
        pendingTranslationCount,
        acquirePendingTranslation,
        getSessionGeneration,
        isSessionGenerationCurrent,
        inactivityWarningOpen,
        inactivitySecondsRemaining,
        continueGuestSession,
        recordActivity,
        devConsoleOpen: devConsoleOpen && devToolsAvailable,
        setDevConsoleOpen,
        devToolsAvailable,
        devProviderOverride,
        setDevProviderOverride,
        profiles,
        updateProfileDescription,
        applyProfileImport,
        undoProfileImport,
        clearProfileImportFeedback,
        profileImportDiscovery,
        markProfilePromptSeen,
        markProfileImportOpened,
        markProfileImportCompleted,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}
