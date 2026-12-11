import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CompatibilityDialogPhase } from '../components/CompatibilityDialog';
import type { ImportProfileDialogRequest } from '../components/ImportProfileDialog';
import { compatibilityFailureLine } from '../interactions/serviceStatus';
import { failureReasonOf, type FailureReason } from '../interactions/capacityGate';
import {
  resolveClientPolicyKey,
  type CompatibilityDialogRequest,
} from '../interactions/compatibility';
import { deriveContextualLanguage, isExpressionAppId } from '../interactions/contextualLanguage';
import type {
  ActiveTranslationTarget,
  AppId,
  ContextualLanguageDescriptor,
  ContextualProfile,
  DesktopWindowState,
  InternalClipboardItem,
} from '../types/os';
import { useSession } from './SessionContext';
import { DOCK_RESERVE, EDGE, MENU_BAR_H, clampWindowToViewport, viewport } from './windowLayout';

export interface MacNotification {
  id: string;
  appId: AppId;
  title: string;
  subtitle?: string;
  body: string;
  timestamp: number;
}

export interface ContextMenuState {
  x: number;
  y: number;
  items: Array<{
    label: string;
    shortcut?: string;
    disabled?: boolean;
    divider?: boolean;
    onClick?: () => void;
  }>;
}

const INITIAL_WINDOWS: Record<AppId, DesktopWindowState> = {
  finder: {
    id: 'finder',
    title: 'Finder',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    x: 90,
    y: 66,
    width: 780,
    height: 500,
    zIndex: 10,
    minWidth: 520,
    minHeight: 360,
  },
  mail: {
    id: 'mail',
    title: 'Mail',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    x: 130,
    y: 56,
    width: 960,
    height: 600,
    zIndex: 12,
    minWidth: 680,
    minHeight: 440,
  },
  messages: {
    id: 'messages',
    title: 'Messages',
    isOpen: true,
    isMinimized: false,
    isMaximized: false,
    x: 210,
    y: 72,
    width: 820,
    height: 560,
    zIndex: 13,
    minWidth: 580,
    minHeight: 420,
  },
  dating: {
    id: 'dating',
    title: 'Felt',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    x: 520,
    y: 64,
    width: 760,
    height: 580,
    zIndex: 15,
    minWidth: 600,
    minHeight: 460,
  },
  'cover-letter': {
    id: 'cover-letter',
    title: 'Cover_Letter_Draft.pages',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    x: 180,
    y: 52,
    width: 820,
    height: 620,
    zIndex: 11,
    minWidth: 580,
    minHeight: 440,
  },
  resume: {
    id: 'resume',
    title: 'Resume_2026.cv',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    x: 240,
    y: 68,
    width: 800,
    height: 610,
    zIndex: 11,
    minWidth: 580,
    minHeight: 440,
  },
  notes: {
    id: 'notes',
    title: 'Notes',
    isOpen: true,
    isMinimized: false,
    isMaximized: false,
    x: 72,
    y: 84,
    width: 680,
    height: 500,
    zIndex: 14,
    minWidth: 500,
    minHeight: 380,
  },
  artifact: {
    id: 'artifact',
    title: 'Translation_Log.palimpsest',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    x: 150,
    y: 54,
    width: 880,
    height: 600,
    zIndex: 16,
    minWidth: 620,
    minHeight: 440,
  },
  trash: {
    id: 'trash',
    title: 'Trash',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    x: 300,
    y: 120,
    width: 620,
    height: 420,
    zIndex: 11,
    minWidth: 460,
    minHeight: 320,
  },
  'translation-history': {
    id: 'translation-history',
    title: 'Translation History',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    x: 96,
    y: 62,
    width: 710,
    height: 500,
    zIndex: 17,
    minWidth: 540,
    minHeight: 360,
  },
  'translation-info': {
    id: 'translation-info',
    title: 'Translation Info',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    x: 826,
    y: 62,
    width: 470,
    height: 580,
    zIndex: 18,
    minWidth: 380,
    minHeight: 400,
  },
  'translation-settings': {
    id: 'translation-settings',
    title: 'Translation Settings',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    x: 280,
    y: 110,
    width: 520,
    height: 540,
    zIndex: 17,
    minWidth: 440,
    minHeight: 320,
  },
};

/**
 * Opening composition: the source language (Notes, "Things I actually want to say")
 * on the left; one destination (Messages, Mom) on the right.
 */
function buildInitialWindows(): Record<AppId, DesktopWindowState> {
  const { vw, vh } = viewport();
  const usableH = vh - MENU_BAR_H - DOCK_RESERVE;
  const gap = 20;
  const colW = Math.floor((vw - EDGE * 2 - gap) / 2);
  const notesW = Math.max(440, Math.min(640, colW));
  const msgW = Math.max(520, Math.min(800, colW));
  const h = Math.max(380, Math.min(560, usableH - 24));
  const top = MENU_BAR_H + Math.max(14, Math.floor((usableH - h) / 3));
  const next = { ...INITIAL_WINDOWS };
  next.notes = { ...next.notes, x: EDGE + 12, y: top + 18, width: notesW, height: h - 18, zIndex: 14 };
  next.messages = {
    ...next.messages,
    x: Math.max(EDGE + notesW + gap, vw - msgW - EDGE - 12),
    y: top,
    width: msgW,
    height: h,
    zIndex: 15,
  };
  for (const id of Object.keys(next) as AppId[]) {
    next[id] = clampWindowToViewport(next[id], vw, vh);
  }
  return next;
}

export interface ActiveEditorActions {
  onNew?: () => void;
  onImportProfile?: () => void;
  onUndo?: () => void;
  onRestoreOriginal?: () => void;
  canRestoreOriginal?: boolean;
  onSelectAll?: () => void;
  onCopy?: () => void;
  onCut?: () => void;
  onPaste?: () => void;
}

export interface CompatibilityDialogState {
  request: CompatibilityDialogRequest;
  phase: CompatibilityDialogPhase;
  errorMessage: string | null;
  failureReason?: FailureReason;
}

type TranslationTargetMeta = Omit<ActiveTranslationTarget, 'onShowOriginal'>;

interface OSContextValue {
  windows: Record<AppId, DesktopWindowState>;
  activeAppId: AppId;
  desktopFocused: boolean;
  focusDesktop: () => void;
  openApp: (id: AppId) => void;
  closeWindow: (id: AppId) => void;
  minimizeWindow: (id: AppId) => void;
  toggleMaximizeWindow: (id: AppId) => void;
  focusWindow: (id: AppId) => void;
  updateWindowGeometry: (id: AppId, patch: Partial<DesktopWindowState>) => void;
  bringAllToFront: () => void;
  internalClipboard: InternalClipboardItem | null;
  copyToClipboard: (
    text: string,
    sourceApp: AppId,
    sourceRecipientId?: string,
    meta?: Pick<
      InternalClipboardItem,
      | 'sourcePolicyKey'
      | 'sourceRegister'
      | 'sourceContextKind'
      | 'sourceRelationship'
      | 'parentEventId'
      | 'wasPreviouslyTranslated'
    >,
  ) => void;
  notifications: MacNotification[];
  pushNotification: (note: Omit<MacNotification, 'id' | 'timestamp'>) => void;
  dismissNotification: (id: string) => void;
  contextMenu: ContextMenuState | null;
  setContextMenu: (menu: ContextMenuState | null) => void;
  registerEditorActions: (appId: AppId, actions: ActiveEditorActions) => void;
  getActiveEditorActions: () => ActiveEditorActions | undefined;
  registerContextualLanguage: (appId: AppId, descriptor: ContextualLanguageDescriptor) => void;
  activeContextLanguage: ContextualLanguageDescriptor;
  lastWorkspaceContextLanguage: ContextualLanguageDescriptor | null;
  registerTranslationTarget: (appId: AppId, target: ActiveTranslationTarget) => void;
  activeTranslationTarget: ActiveTranslationTarget | null;
  selectedInfoEventId: string | null;
  originalExpressionRequest: number;
  openTranslationInfo: (eventId: string, options?: { focus?: boolean; showOriginal?: boolean }) => void;
  selectTranslationInfoEvent: (eventId: string | null) => void;
  selectedHistoryEventId: string | null;
  setSelectedHistoryEventId: (eventId: string | null) => void;
  apiErrorBanner: string | null;
  setApiErrorBanner: (msg: string | null) => void;
  compatibilityDialog: CompatibilityDialogState | null;
  openCompatibilityDialog: (request: CompatibilityDialogRequest) => void;
  confirmCompatibilityDialog: () => void;
  cancelCompatibilityDialog: () => void;
  importProfileDialog: ImportProfileDialogRequest | null;
  openImportProfileDialog: (request: ImportProfileDialogRequest) => void;
  selectImportProfileSource: (source: ContextualProfile) => void;
  cancelImportProfileDialog: () => void;
}

const OSContext = createContext<OSContextValue | null>(null);

export function OSProvider({ children }: { children: React.ReactNode }) {
  const { resetCounter, events, sessionId, releaseApplicationMemory } = useSession();
  const [windows, setWindows] = useState<Record<AppId, DesktopWindowState>>(buildInitialWindows);
  const [activeAppId, setActiveAppId] = useState<AppId>('messages');
  const [desktopFocused, setDesktopFocused] = useState(false);
  const [internalClipboard, setInternalClipboard] = useState<InternalClipboardItem | null>(null);
  const [notifications, setNotifications] = useState<MacNotification[]>([]);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [apiErrorBanner, setApiErrorBanner] = useState<string | null>(null);
  const [compatibilityDialog, setCompatibilityDialog] = useState<CompatibilityDialogState | null>(
    null,
  );
  const [importProfileDialog, setImportProfileDialog] =
    useState<ImportProfileDialogRequest | null>(null);
  const [originalExpressionRequest, setOriginalExpressionRequest] = useState(0);
  const [selectedInfoEventId, setSelectedInfoEventId] = useState<string | null>(null);
  const [selectedHistoryEventId, setSelectedHistoryEventId] = useState<string | null>(null);
  const [appContexts, setAppContexts] = useState<
    Partial<Record<AppId, ContextualLanguageDescriptor>>
  >({});
  const [lastWorkspaceAppId, setLastWorkspaceAppId] = useState<AppId | null>('messages');
  const [translationTargets, setTranslationTargets] = useState<
    Partial<Record<AppId, TranslationTargetMeta>>
  >({});

  const topZRef = useRef(20);
  const editorActionsRef = useRef<Partial<Record<AppId, ActiveEditorActions>>>({});
  const translationHandlersRef = useRef<Partial<Record<AppId, () => void>>>({});
  const notificationTimersRef = useRef<Set<number>>(new Set());
  const compatibilityAbortRef = useRef<AbortController | null>(null);
  const compatibilityHadFailureRef = useRef(false);

  useLayoutEffect(() => {
    if (resetCounter === 0) return;
    for (const timer of notificationTimersRef.current) {
      window.clearTimeout(timer);
    }
    notificationTimersRef.current.clear();
    if (compatibilityAbortRef.current) {
      compatibilityAbortRef.current.abort();
      compatibilityAbortRef.current = null;
    }
    compatibilityHadFailureRef.current = false;
    topZRef.current = 20;
    editorActionsRef.current = {};
    translationHandlersRef.current = {};
    setWindows(buildInitialWindows());
    setActiveAppId('messages');
    setDesktopFocused(false);
    setInternalClipboard(null);
    setNotifications([]);
    setContextMenu(null);
    setApiErrorBanner(null);
    setCompatibilityDialog(null);
    setImportProfileDialog(null);
    setSelectedInfoEventId(null);
    setSelectedHistoryEventId(null);
    setAppContexts({});
    setLastWorkspaceAppId('messages');
    setTranslationTargets({});
  }, [resetCounter]);

  // Keep every window inside the display when the viewport changes (kiosk resize, projector).
  useEffect(() => {
    const onResize = () => {
      const { vw, vh } = viewport();
      setWindows((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const id of Object.keys(prev) as AppId[]) {
          const clamped = clampWindowToViewport(prev[id], vw, vh);
          if (clamped !== prev[id]) {
            next[id] = clamped;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    };
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const timers = notificationTimersRef.current;
    return () => {
      for (const timer of timers) {
        window.clearTimeout(timer);
      }
      timers.clear();
      if (compatibilityAbortRef.current) {
        compatibilityAbortRef.current.abort();
        compatibilityAbortRef.current = null;
      }
    };
  }, []);

  const focusDesktop = useCallback(() => {
    setDesktopFocused(true);
    setActiveAppId('finder');
  }, []);

  const focusWindow = useCallback((id: AppId) => {
    topZRef.current += 1;
    const nextZ = topZRef.current;
    setDesktopFocused(false);
    if (isExpressionAppId(id)) {
      setLastWorkspaceAppId(id);
    }
    setWindows((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        isMinimized: false,
        zIndex: nextZ,
      },
    }));
    setActiveAppId(id);
  }, []);

  const openApp = useCallback((id: AppId) => {
    topZRef.current += 1;
    const nextZ = topZRef.current;
    setDesktopFocused(false);
    if (isExpressionAppId(id)) {
      setLastWorkspaceAppId(id);
    }
    setWindows((prev) => {
      const { vw, vh } = viewport();
      const w = clampWindowToViewport(prev[id], vw, vh);
      return {
        ...prev,
        [id]: {
          ...w,
          isOpen: true,
          isMinimized: false,
          zIndex: nextZ,
        },
      };
    });
    setActiveAppId(id);
  }, []);

  const closeWindow = useCallback((id: AppId) => {
    // Closing an application releases the contexts it holds; its contents are kept.
    releaseApplicationMemory(id);
    setWindows((prev) => {
      const next = {
        ...prev,
        [id]: {
          ...prev[id],
          isOpen: false,
          isMinimized: false,
        },
      };
      const openOthers = (Object.values(next) as DesktopWindowState[])
        .filter((w) => w.isOpen && !w.isMinimized)
        .sort((a, b) => b.zIndex - a.zIndex);
      setActiveAppId(openOthers[0]?.id ?? 'finder');
      setDesktopFocused(openOthers.length === 0);
      const topExpression = openOthers.find((w) => isExpressionAppId(w.id));
      setLastWorkspaceAppId((prevWs) => {
        if (!topExpression) return null;
        if (prevWs === id || !prevWs) return topExpression.id;
        return prevWs;
      });
      return next;
    });
  }, [releaseApplicationMemory]);

  const minimizeWindow = useCallback((id: AppId) => {
    setWindows((prev) => {
      const next = {
        ...prev,
        [id]: {
          ...prev[id],
          isMinimized: true,
        },
      };
      const openOthers = (Object.values(next) as DesktopWindowState[])
        .filter((w) => w.isOpen && !w.isMinimized)
        .sort((a, b) => b.zIndex - a.zIndex);
      setActiveAppId(openOthers[0]?.id ?? 'finder');
      setDesktopFocused(openOthers.length === 0);
      const topExpression = openOthers.find((w) => isExpressionAppId(w.id));
      setLastWorkspaceAppId((prevWs) => {
        if (!topExpression) return null;
        if (prevWs === id || !prevWs) return topExpression.id;
        return prevWs;
      });
      return next;
    });
  }, []);

  const toggleMaximizeWindow = useCallback((id: AppId) => {
    topZRef.current += 1;
    const nextZ = topZRef.current;
    setDesktopFocused(false);
    if (isExpressionAppId(id)) {
      setLastWorkspaceAppId(id);
    }
    setWindows((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        isMaximized: !prev[id].isMaximized,
        zIndex: nextZ,
      },
    }));
    setActiveAppId(id);
  }, []);

  const updateWindowGeometry = useCallback(
    (id: AppId, patch: Partial<DesktopWindowState>) => {
      setWindows((prev) => ({
        ...prev,
        [id]: {
          ...prev[id],
          ...patch,
        },
      }));
    },
    [],
  );

  const bringAllToFront = useCallback(() => {
    setWindows((prev) => {
      const sorted = (Object.values(prev) as DesktopWindowState[])
        .filter((w) => w.isOpen)
        .sort((a, b) => a.zIndex - b.zIndex);
      const next = { ...prev };
      for (const w of sorted) {
        topZRef.current += 1;
        next[w.id] = { ...w, isMinimized: false, zIndex: topZRef.current };
      }
      return next;
    });
  }, []);

  const copyToClipboard = useCallback(
    (
      text: string,
      sourceApp: AppId,
      sourceRecipientId?: string,
      meta?: Pick<
        InternalClipboardItem,
        | 'sourcePolicyKey'
        | 'sourceRegister'
        | 'sourceContextKind'
        | 'sourceRelationship'
        | 'parentEventId'
        | 'wasPreviouslyTranslated'
      >,
    ) => {
      if (!text) return;
      setInternalClipboard({
        text,
        sourceApp,
        sourceRecipientId,
        sourcePolicyKey:
          meta?.sourcePolicyKey ?? resolveClientPolicyKey(sourceApp, sourceRecipientId),
        sourceRegister: meta?.sourceRegister,
        sourceContextKind: meta?.sourceContextKind,
        sourceRelationship: meta?.sourceRelationship,
        parentEventId: meta?.parentEventId,
        wasPreviouslyTranslated: meta?.wasPreviouslyTranslated,
        copiedAt: Date.now(),
      });
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).catch(() => {
          // Ignore clipboard write denial inside sandboxed iframes
        });
      }
    },
    [],
  );

  const openCompatibilityDialog = useCallback((request: CompatibilityDialogRequest) => {
    if (compatibilityAbortRef.current) {
      compatibilityAbortRef.current.abort();
      compatibilityAbortRef.current = null;
    }
    compatibilityHadFailureRef.current = false;
    setCompatibilityDialog({
      request,
      phase: 'prompt',
      errorMessage: null,
    });
  }, []);

  const cancelCompatibilityDialog = useCallback(() => {
    if (compatibilityAbortRef.current) {
      compatibilityAbortRef.current.abort();
      compatibilityAbortRef.current = null;
    }
    const current = compatibilityDialog;
    const hadFailure = compatibilityHadFailureRef.current;
    compatibilityHadFailureRef.current = false;
    setCompatibilityDialog(null);
    current?.request.onCancel?.(hadFailure);
  }, [compatibilityDialog]);

  const confirmCompatibilityDialog = useCallback(() => {
    if (!compatibilityDialog || compatibilityDialog.phase === 'translating') return;
    const { request } = compatibilityDialog;
    if (compatibilityAbortRef.current) {
      compatibilityAbortRef.current.abort();
    }
    const controller = new AbortController();
    compatibilityAbortRef.current = controller;

    setCompatibilityDialog((prev) =>
      prev && prev.request.id === request.id
        ? { ...prev, phase: 'translating', errorMessage: null, failureReason: undefined }
        : prev,
    );

    void request
      .onEstablish(controller.signal)
      .then(() => {
        if (compatibilityAbortRef.current === controller) {
          compatibilityAbortRef.current = null;
        }
        compatibilityHadFailureRef.current = false;
        setCompatibilityDialog((prev) =>
          prev && prev.request.id === request.id ? null : prev,
        );
      })
      .catch((err: unknown) => {
        if (compatibilityAbortRef.current === controller) {
          compatibilityAbortRef.current = null;
        }
        const errObj = err as Error & { name?: string };
        if (controller.signal.aborted || errObj?.name === 'AbortError' || errObj?.name === 'SessionEndedError') {
          return;
        }
        compatibilityHadFailureRef.current = true;
        setCompatibilityDialog((prev) =>
          prev && prev.request.id === request.id
            ? {
                ...prev,
                phase: 'failed',
                errorMessage: compatibilityFailureLine(request.operationKind),
                failureReason: failureReasonOf(err),
              }
            : prev,
        );
      });
  }, [compatibilityDialog]);

  const openImportProfileDialog = useCallback((request: ImportProfileDialogRequest) => {
    setImportProfileDialog(request);
  }, []);

  const selectImportProfileSource = useCallback(
    (source: ContextualProfile) => {
      const current = importProfileDialog;
      setImportProfileDialog(null);
      current?.onSelect(source);
    },
    [importProfileDialog],
  );

  const cancelImportProfileDialog = useCallback(() => {
    const current = importProfileDialog;
    setImportProfileDialog(null);
    current?.onCancel?.();
  }, [importProfileDialog]);

  const dismissNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const pushNotification = useCallback(
    (note: Omit<MacNotification, 'id' | 'timestamp'>) => {
      const id = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setNotifications((prev) => [...prev.slice(-2), { ...note, id, timestamp: Date.now() }]);
      const timer = window.setTimeout(() => {
        notificationTimersRef.current.delete(timer);
        setNotifications((prev) => prev.filter((n) => n.id !== id));
      }, 4500);
      notificationTimersRef.current.add(timer);
    },
    [],
  );

  const registerEditorActions = useCallback((appId: AppId, actions: ActiveEditorActions) => {
    editorActionsRef.current[appId] = actions;
  }, []);

  const getActiveEditorActions = useCallback(() => {
    if (desktopFocused) return undefined;
    return editorActionsRef.current[activeAppId];
  }, [activeAppId, desktopFocused]);

  const registerContextualLanguage = useCallback(
    (appId: AppId, descriptor: ContextualLanguageDescriptor) => {
      setAppContexts((prev) => {
        const cur = prev[appId];
        if (
          cur &&
          cur.code === descriptor.code &&
          cur.label === descriptor.label &&
          cur.determinedBy === descriptor.determinedBy &&
          cur.appName === descriptor.appName &&
          cur.recipientLabel === descriptor.recipientLabel &&
          cur.policyKey === descriptor.policyKey &&
          cur.policyDescription === descriptor.policyDescription &&
          cur.isUnmediated === descriptor.isUnmediated &&
          cur.isEstablished === descriptor.isEstablished
        ) {
          return prev;
        }
        return { ...prev, [appId]: descriptor };
      });
    },
    [],
  );

  const activeContextLanguage = useMemo<ContextualLanguageDescriptor>(() => {
    if (desktopFocused) {
      return deriveContextualLanguage({ appId: 'finder', isDesktopFocused: true });
    }
    const activeWin = windows[activeAppId];
    if (!activeWin || !activeWin.isOpen || activeWin.isMinimized) {
      return deriveContextualLanguage({ appId: 'finder', isDesktopFocused: true });
    }
    if (!isExpressionAppId(activeAppId)) {
      return deriveContextualLanguage({ appId: activeAppId });
    }
    return appContexts[activeAppId] ?? deriveContextualLanguage({ appId: activeAppId });
  }, [activeAppId, appContexts, desktopFocused, windows]);

  const lastWorkspaceContextLanguage = useMemo<ContextualLanguageDescriptor | null>(() => {
    if (!lastWorkspaceAppId) return null;
    const wsWin = windows[lastWorkspaceAppId];
    if (!wsWin || !wsWin.isOpen || wsWin.isMinimized) return null;
    return appContexts[lastWorkspaceAppId] ?? deriveContextualLanguage({ appId: lastWorkspaceAppId });
  }, [appContexts, lastWorkspaceAppId, windows]);

  const registerTranslationTarget = useCallback(
    (appId: AppId, target: ActiveTranslationTarget) => {
      if (target.onShowOriginal) {
        translationHandlersRef.current[appId] = target.onShowOriginal;
      } else {
        delete translationHandlersRef.current[appId];
      }
      const nextMeta: TranslationTargetMeta = {
        eventId: target.eventId,
        canShowOriginal: Boolean(target.canShowOriginal),
        isShowingOriginal: Boolean(target.isShowingOriginal),
      };
      setTranslationTargets((prev) => {
        const cur = prev[appId];
        if (
          cur &&
          cur.eventId === nextMeta.eventId &&
          Boolean(cur.canShowOriginal) === Boolean(nextMeta.canShowOriginal) &&
          Boolean(cur.isShowingOriginal) === Boolean(nextMeta.isShowingOriginal)
        ) {
          return prev;
        }
        return { ...prev, [appId]: nextMeta };
      });
    },
    [],
  );

  const activeTranslationTarget = useMemo<ActiveTranslationTarget | null>(() => {
    if (desktopFocused) return null;
    const activeWin = windows[activeAppId];
    if (!activeWin || !activeWin.isOpen || activeWin.isMinimized) return null;

    const exists = (id?: string | null) => Boolean(id && events.some((event) => event.id === id && event.sessionId === sessionId));

    if (activeAppId === 'translation-info') {
      return exists(selectedInfoEventId)
        ? { eventId: selectedInfoEventId!, canShowOriginal: false }
        : null;
    }
    if (activeAppId === 'translation-history') {
      return exists(selectedHistoryEventId)
        ? { eventId: selectedHistoryEventId!, canShowOriginal: false }
        : null;
    }

    const meta = translationTargets[activeAppId];
    if (!meta || !exists(meta.eventId)) return null;
    return {
      eventId: meta.eventId,
      canShowOriginal: meta.canShowOriginal,
      isShowingOriginal: meta.isShowingOriginal,
      onShowOriginal: () => translationHandlersRef.current[activeAppId]?.(),
    };
  }, [
    activeAppId,
    desktopFocused,
    selectedHistoryEventId,
    selectedInfoEventId,
    events,
    sessionId,
    translationTargets,
    windows,
  ]);

  const openTranslationInfo = useCallback(
    (eventId: string, options?: { focus?: boolean; showOriginal?: boolean }) => {
      setSelectedInfoEventId(eventId);
      if (options?.showOriginal) setOriginalExpressionRequest((value) => value + 1);
      if (options?.focus !== false) {
        openApp('translation-info');
      }
    },
    [openApp],
  );

  const selectTranslationInfoEvent = useCallback((eventId: string | null) => {
    setSelectedInfoEventId(eventId);
  }, []);

  return (
    <OSContext.Provider
      value={{
        windows,
        activeAppId,
        desktopFocused,
        focusDesktop,
        openApp,
        closeWindow,
        minimizeWindow,
        toggleMaximizeWindow,
        focusWindow,
        updateWindowGeometry,
        bringAllToFront,
        internalClipboard,
        copyToClipboard,
        notifications,
        pushNotification,
        dismissNotification,
        contextMenu,
        setContextMenu,
        registerEditorActions,
        getActiveEditorActions,
        registerContextualLanguage,
        activeContextLanguage,
        lastWorkspaceContextLanguage,
        registerTranslationTarget,
        activeTranslationTarget,
        selectedInfoEventId,
        originalExpressionRequest,
        openTranslationInfo,
        selectTranslationInfoEvent,
        selectedHistoryEventId,
        setSelectedHistoryEventId,
        apiErrorBanner,
        setApiErrorBanner,
        compatibilityDialog,
        openCompatibilityDialog,
        confirmCompatibilityDialog,
        cancelCompatibilityDialog,
        importProfileDialog,
        openImportProfileDialog,
        selectImportProfileSource,
        cancelImportProfileDialog,
      }}
    >
      {children}
    </OSContext.Provider>
  );
}

export function useOS(): OSContextValue {
  const ctx = useContext(OSContext);
  if (!ctx) throw new Error('useOS must be used inside OSProvider');
  return ctx;
}
