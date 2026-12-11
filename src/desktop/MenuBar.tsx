import { Battery, BatteryLow, Check, Wifi } from 'lucide-react';
import { CONTEXTUAL_LANGUAGE_NAMES, NO_CONTEXTUAL_LANGUAGE_LABEL } from '../interactions/contextualLanguage';
import { useEffect, useRef, useState } from 'react';
import { useOS } from '../state/OSContext';
import { useSession } from '../state/SessionContext';
import type { AppId, DesktopWindowState } from '../types/os';

const APP_DISPLAY_NAMES: Record<AppId, string> = {
  finder: 'Finder',
  mail: 'Mail',
  messages: 'Messages',
  dating: 'Felt',
  'cover-letter': 'Pages',
  resume: 'Résumé',
  notes: 'Notes',
  artifact: 'Preview',
  trash: 'Trash',
  'translation-history': 'Translation History',
  'translation-info': 'Translation Info',
  'translation-settings': 'Translation Settings',
};

type MenuKey =
  | 'system'
  | 'app'
  | 'file'
  | 'edit'
  | 'view'
  | 'translate'
  | 'window'
  | 'input-source';

export function MenuBar() {
  const {
    activeAppId,
    desktopFocused,
    windows,
    openApp,
    closeWindow,
    minimizeWindow,
    toggleMaximizeWindow,
    bringAllToFront,
    getActiveEditorActions,
    activeContextLanguage,
    activeTranslationTarget,
    openTranslationInfo,
  } = useOS();
  const { setLogoutConfirmOpen, setDevConsoleOpen, devToolsAvailable, accounting, resourcePressure } = useSession();

  const [openMenu, setOpenMenu] = useState<MenuKey | null>(null);
  const [now, setNow] = useState(() => new Date());
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  const formattedClock =
    now.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }) +
    '  ' +
    now.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });

  const editorActions = getActiveEditorActions();
  const activeWin = desktopFocused ? undefined : windows[activeAppId];
  const displayAppName = desktopFocused ? 'Finder' : APP_DISPLAY_NAMES[activeAppId];
  const openWindows = (Object.values(windows) as DesktopWindowState[]).filter((w) => w.isOpen);

  const canShowOriginal = Boolean(
    activeTranslationTarget?.canShowOriginal && activeTranslationTarget?.onShowOriginal,
  );
  const showOriginalLabel = activeTranslationTarget?.isShowingOriginal
    ? 'Hide Original Expression'
    : 'Show Original Expression';
  const inspectEventId = activeTranslationTarget?.eventId;

  const toggleMenu = (key: MenuKey) => {
    setOpenMenu((prev) => (prev === key ? null : key));
  };

  const hoverSwitch = (key: MenuKey) => {
    if (openMenu !== null && openMenu !== key) {
      setOpenMenu(key);
    }
  };

  const renderMenuButton = (key: MenuKey, label: React.ReactNode, bold = false) => (
    <div className="relative">
      <button
        type="button"
        onClick={() => toggleMenu(key)}
        onMouseEnter={() => hoverSwitch(key)}
        className={`h-[22px] px-2.5 rounded-[4px] text-[13px] leading-none flex items-center whitespace-nowrap transition-colors ${
          bold ? 'font-semibold' : 'font-normal'
        } ${
          openMenu === key ? 'bg-white/25 text-white' : 'text-white/95 hover:bg-white/15'
        }`}
      >
        {label}
      </button>
    </div>
  );

  const inputBadgeText =
    activeContextLanguage.code === 'NONE' ? '—' : activeContextLanguage.code;

  return (
    <header
      ref={barRef}
      className="fixed top-0 left-0 right-0 h-[28px] z-[9000] px-2.5 flex items-center justify-between bg-[#1D2432]/55 backdrop-blur-2xl border-b border-white/10 text-white select-none"
    >
      {/* Left Menu Cluster */}
      <div className="flex items-center gap-0.5 relative">
        {/* System Glyph */}
        <div className="relative">
          {renderMenuButton(
            'system',
            <svg viewBox="0 0 18 18" className="w-[14px] h-[14px] fill-current">
              <circle cx="9" cy="9" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <circle cx="9" cy="9" r="2.1" />
            </svg>,
          )}
          {openMenu === 'system' && (
            <MenuDropdown onClose={() => setOpenMenu(null)}>
              <MenuItem
                label="About This Mac"
                onClick={() => {
                  openApp('finder');
                  setOpenMenu(null);
                }}
              />
              <MenuItem
                label="Translation Settings…"
                onClick={() => {
                  openApp('translation-settings');
                  setOpenMenu(null);
                }}
              />
              <MenuItem
                label="Profiles on This Computer…"
                onClick={() => {
                  window.dispatchEvent(new Event('twimc-profiles'));
                  setOpenMenu(null);
                }}
              />
              <MenuDivider />
              <MenuItem
                label="Log Out Guest…"
                onClick={() => {
                  setLogoutConfirmOpen(true);
                  setOpenMenu(null);
                }}
              />
              <MenuItem
                label="Open Session Log"
                onClick={() => {
                  openApp('artifact');
                  setOpenMenu(null);
                }}
              />
              {devToolsAvailable && (
                <>
                  <MenuDivider />
                  <MenuItem
                    label="Developer Testing Console"
                    shortcut="⇧⌘D"
                    onClick={() => {
                      setDevConsoleOpen(true);
                      setOpenMenu(null);
                    }}
                  />
                </>
              )}
            </MenuDropdown>
          )}
        </div>

        {/* Active App Name */}
        <div className="relative">
          {renderMenuButton('app', displayAppName, true)}
          {openMenu === 'app' && (
            <MenuDropdown onClose={() => setOpenMenu(null)}>
              <MenuItem
                label={`Hide ${displayAppName}`}
                shortcut="⌘H"
                disabled={!activeWin?.isOpen}
                onClick={() => {
                  minimizeWindow(activeAppId);
                  setOpenMenu(null);
                }}
              />
              <MenuItem
                label={`Quit ${displayAppName}`}
                shortcut="⌘Q"
                disabled={!activeWin?.isOpen}
                onClick={() => {
                  closeWindow(activeAppId);
                  setOpenMenu(null);
                }}
              />
            </MenuDropdown>
          )}
        </div>

        {/* File */}
        <div className="relative">
          {renderMenuButton('file', 'File')}
          {openMenu === 'file' && (
            <MenuDropdown onClose={() => setOpenMenu(null)}>
              <MenuItem
                label={
                  !desktopFocused && activeAppId === 'mail'
                    ? 'New Message'
                    : !desktopFocused && activeAppId === 'notes'
                      ? 'New Note'
                      : 'Open Window'
                }
                shortcut="⌘N"
                onClick={() => {
                  if (editorActions?.onNew) {
                    editorActions.onNew();
                  } else {
                    openApp(desktopFocused ? 'finder' : activeAppId);
                  }
                  setOpenMenu(null);
                }}
              />
              <MenuItem
                label="Import Existing Profile…"
                disabled={!editorActions?.onImportProfile}
                onClick={() => {
                  editorActions?.onImportProfile?.();
                  setOpenMenu(null);
                }}
              />
              <MenuItem
                label="Close Window"
                shortcut="⌘W"
                disabled={!activeWin?.isOpen}
                onClick={() => {
                  closeWindow(activeAppId);
                  setOpenMenu(null);
                }}
              />
              <MenuDivider />
              <MenuItem
                label="Open Translation Artifact"
                onClick={() => {
                  openApp('artifact');
                  setOpenMenu(null);
                }}
              />
            </MenuDropdown>
          )}
        </div>

        {/* Edit */}
        <div className="relative">
          {renderMenuButton('edit', 'Edit')}
          {openMenu === 'edit' && (
            <MenuDropdown onClose={() => setOpenMenu(null)}>
              <MenuItem
                label="Undo"
                shortcut="⌘Z"
                disabled={!editorActions?.onUndo}
                onClick={() => {
                  editorActions?.onUndo?.();
                  setOpenMenu(null);
                }}
              />
              <MenuItem
                label="Restore Original Text"
                shortcut="⌥Z"
                disabled={!editorActions?.canRestoreOriginal}
                onClick={() => {
                  editorActions?.onRestoreOriginal?.();
                  setOpenMenu(null);
                }}
              />
              <MenuDivider />
              <MenuItem
                label="Cut"
                shortcut="⌘X"
                disabled={!editorActions?.onCut}
                onClick={() => {
                  editorActions?.onCut?.();
                  setOpenMenu(null);
                }}
              />
              <MenuItem
                label="Copy"
                shortcut="⌘C"
                disabled={!editorActions?.onCopy}
                onClick={() => {
                  editorActions?.onCopy?.();
                  setOpenMenu(null);
                }}
              />
              <MenuItem
                label="Paste"
                shortcut="⌘V"
                disabled={!editorActions?.onPaste}
                onClick={() => {
                  editorActions?.onPaste?.();
                  setOpenMenu(null);
                }}
              />
              <MenuItem
                label="Select All"
                shortcut="⌘A"
                disabled={!editorActions?.onSelectAll}
                onClick={() => {
                  editorActions?.onSelectAll?.();
                  setOpenMenu(null);
                }}
              />
            </MenuDropdown>
          )}
        </div>

        {/* View */}
        <div className="relative">
          {renderMenuButton('view', 'View')}
          {openMenu === 'view' && (
            <MenuDropdown onClose={() => setOpenMenu(null)}>
              <MenuItem
                label={activeWin?.isMaximized ? 'Exit Full Window' : 'Enter Full Window'}
                disabled={!activeWin?.isOpen}
                onClick={() => {
                  toggleMaximizeWindow(activeAppId);
                  setOpenMenu(null);
                }}
              />
              <MenuItem
                label="Toggle Browser Fullscreen"
                onClick={() => {
                  if (!document.fullscreenElement) {
                    document.documentElement.requestFullscreen?.().catch(() => {});
                  } else {
                    document.exitFullscreen?.().catch(() => {});
                  }
                  setOpenMenu(null);
                }}
              />
            </MenuDropdown>
          )}
        </div>

        {/* Translate (Persistent Native System Menu) */}
        <div className="relative">
          {renderMenuButton('translate', 'Translate')}
          {openMenu === 'translate' && (
            <MenuDropdown onClose={() => setOpenMenu(null)} minWidth="min-w-[248px]">
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked="true"
                onClick={() => {
                  setOpenMenu(null);
                  window.dispatchEvent(new Event('twimc-disable'));
                }}
                className="w-full px-3 py-1 text-left text-[13px] flex items-center gap-2 text-[#1D1D1F] rounded-[4px] hover:bg-[#0A84FF] hover:text-white group cursor-default"
              >
                <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />
                <span>Translation Enabled</span>
              </button>
              <MenuDivider />
              <MenuItem
                label={showOriginalLabel}
                disabled={!canShowOriginal}
                onClick={() => {
                  activeTranslationTarget?.onShowOriginal?.();
                  setOpenMenu(null);
                }}
              />
              <MenuItem
                label="Inspect Translation…"
                disabled={!inspectEventId}
                onClick={() => {
                  if (inspectEventId) {
                    openTranslationInfo(inspectEventId, { focus: true });
                    setOpenMenu(null);
                  }
                }}
              />
              <MenuItem
                label="Translation History…"
                onClick={() => {
                  openApp('translation-history');
                  setOpenMenu(null);
                }}
              />
              <MenuDivider />
              <div className="px-3 py-1 text-[12px] text-[#6E6E73] leading-snug cursor-default">
                <div>
                  Current Context:{' '}
                  <span className="font-medium text-[#1D1D1F]">
                    {activeContextLanguage.isEstablished
                      ? `${activeContextLanguage.code} · ${activeContextLanguage.label}`
                      : NO_CONTEXTUAL_LANGUAGE_LABEL}
                  </span>
                </div>
                {activeContextLanguage.isEstablished && activeContextLanguage.recipientLabel && (
                  <div className="text-[11px] text-[#6E6E73] truncate">
                    {activeContextLanguage.recipientLabel}
                  </div>
                )}
              </div>
              <MenuDivider />
              <MenuItem
                label="Translation Settings…"
                onClick={() => {
                  openApp('translation-settings');
                  setOpenMenu(null);
                }}
              />
            </MenuDropdown>
          )}
        </div>

        {/* Window */}
        <div className="relative">
          {renderMenuButton('window', 'Window')}
          {openMenu === 'window' && (
            <MenuDropdown onClose={() => setOpenMenu(null)}>
              <MenuItem
                label="Minimize"
                shortcut="⌘M"
                disabled={!activeWin?.isOpen}
                onClick={() => {
                  minimizeWindow(activeAppId);
                  setOpenMenu(null);
                }}
              />
              <MenuItem
                label="Zoom"
                disabled={!activeWin?.isOpen}
                onClick={() => {
                  toggleMaximizeWindow(activeAppId);
                  setOpenMenu(null);
                }}
              />
              <MenuItem
                label="Bring All to Front"
                onClick={() => {
                  bringAllToFront();
                  setOpenMenu(null);
                }}
              />
              {openWindows.length > 0 && <MenuDivider />}
              {openWindows.map((w) => (
                <MenuItem
                  key={w.id}
                  label={`${!desktopFocused && w.id === activeAppId ? '✓ ' : '   '}${w.title}`}
                  onClick={() => {
                    openApp(w.id);
                    setOpenMenu(null);
                  }}
                />
              ))}
            </MenuDropdown>
          )}
        </div>
      </div>

      {/* Right Status Tray */}
      <div className="flex items-center gap-2.5 pr-1.5 text-[12.5px] font-medium text-white/95 tabular-nums">
        <button aria-label={`Emotional capacity ${accounting.emotionalCapacity}%${resourcePressure.lowPowerMode ? ', Low Power Mode' : accounting.emotionalCapacity <= 20 ? ', low' : ''}. System resources`} title="Battery" onClick={() => window.dispatchEvent(new Event('twimc-resources'))} className={`flex items-center gap-1 text-[11px] ${resourcePressure.lowPowerMode ? 'text-[#FFD60A]' : accounting.emotionalCapacity <= 20 ? 'text-[#FFC266]' : ''}`}>{accounting.emotionalCapacity <= 20 ? <BatteryLow className="w-5 h-5" /> : <Battery className="w-5 h-5" />}{accounting.emotionalCapacity}%</button>
        {/* Contextual Input Source Indicator */}
        <div className="relative">
          <button
            type="button"
            aria-label={`Current input source: ${
              activeContextLanguage.isEstablished
                ? `${activeContextLanguage.code} (${activeContextLanguage.label})`
                : NO_CONTEXTUAL_LANGUAGE_LABEL
            }`}
            title={activeContextLanguage.isEstablished ? `${activeContextLanguage.label} — contextual language selected by recipient` : NO_CONTEXTUAL_LANGUAGE_LABEL}
            onClick={() => toggleMenu('input-source')}
            onMouseEnter={() => hoverSwitch('input-source')}
            className={`h-[19px] px-1.5 rounded-[3.5px] border text-[10.5px] font-semibold tracking-[0.04em] leading-none flex items-center justify-center transition-colors cursor-pointer ${
              openMenu === 'input-source'
                ? 'bg-white text-[#1D1D1F] border-white'
                : 'border-white/55 text-white/95 hover:bg-white/15'
            }`}
          >
            {inputBadgeText}
          </button>

          {openMenu === 'input-source' && (
            <div className="absolute right-0 top-[26px] min-w-[272px] max-w-[320px] py-2.5 px-3 rounded-[8px] bg-[#F6F6F8]/95 backdrop-blur-2xl shadow-[0_12px_32px_rgba(0,0,0,0.28),0_0_0_0.5px_rgba(0,0,0,0.18)] text-[#1D1D1F] z-[9999] text-left">
              <div className="text-[12px] font-semibold text-[#1D1D1F]">
                Current input source:{' '}
                {activeContextLanguage.isEstablished
                  ? `${activeContextLanguage.code} (${activeContextLanguage.label})`
                  : NO_CONTEXTUAL_LANGUAGE_LABEL}
              </div>
              <p className="mt-1 text-[11px] text-[#48484A] leading-snug">
                {activeContextLanguage.determinedBy}
              </p>

              {activeContextLanguage.isEstablished && (
                <div className="mt-2 pt-2 border-t border-black/10 space-y-1 text-[11px]">
                  {activeContextLanguage.appName && (
                    <div className="flex justify-between gap-3">
                      <span className="text-[#6E6E73]">Application</span>
                      <span className="font-medium text-[#1D1D1F] text-right">
                        {activeContextLanguage.appName}
                      </span>
                    </div>
                  )}
                  {activeContextLanguage.recipientLabel && (
                    <div className="flex justify-between gap-3">
                      <span className="text-[#6E6E73]">Context</span>
                      <span className="font-medium text-[#1D1D1F] text-right truncate max-w-[180px]">
                        {activeContextLanguage.recipientLabel}
                      </span>
                    </div>
                  )}
                  {activeContextLanguage.policyDescription && (
                    <div className="flex justify-between gap-3">
                      <span className="text-[#6E6E73]">Condition</span>
                      <span className="font-medium text-[#1D1D1F] text-right">
                        {activeContextLanguage.policyDescription}
                      </span>
                    </div>
                  )}
                </div>
              )}

              <ul className="mt-2 pt-2 border-t border-black/10 space-y-0.5 text-[11.5px]" aria-label="Contextual languages">
                {CONTEXTUAL_LANGUAGE_NAMES.map((l) => {
                  const current = activeContextLanguage.code === l.code;
                  return (
                    <li
                      key={l.code}
                      aria-disabled={!current}
                      className={`flex items-center gap-2 ${current ? 'text-[#1D1D1F] font-medium' : 'text-[#8A8A8E]'}`}
                    >
                      <span className="w-3 text-center" aria-hidden="true">{current ? '✓' : ''}</span>
                      <span className="w-8 text-[10px] tracking-[0.06em]">{l.code}</span>
                      <span className="flex-1">{l.name}</span>
                      {!current && <span className="text-[10px]">Selected by recipient</span>}
                    </li>
                  );
                })}
              </ul>

              <div className="mt-2 pt-1.5 border-t border-black/10 text-[10.5px] text-[#6E6E73]">
                {activeContextLanguage.isUnmediated
                  ? 'Expressions in this context are not translated.'
                  : 'Governed automatically by active destination context.'}
              </div>
            </div>
          )}
        </div>

        <Wifi className="w-3.5 h-3.5 text-white/90" strokeWidth={2.2} />
        <span className="whitespace-nowrap">{formattedClock}</span>
      </div>
    </header>
  );
}

function MenuDropdown({
  children,
  minWidth = 'min-w-[220px]',
}: {
  children: React.ReactNode;
  onClose: () => void;
  minWidth?: string;
}) {
  return (
    <div
      className={`absolute left-0 top-[26px] ${minWidth} py-1 rounded-[8px] bg-[#F6F6F8]/95 backdrop-blur-2xl shadow-[0_12px_32px_rgba(0,0,0,0.28),0_0_0_0.5px_rgba(0,0,0,0.18)] text-[#1D1D1F] z-[9999]`}
    >
      {children}
    </div>
  );
}

function MenuItem({
  label,
  shortcut,
  disabled,
  onClick,
}: {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`w-full px-3 py-1 text-left text-[13px] flex items-center justify-between gap-6 ${
        disabled
          ? 'text-black/30 cursor-default'
          : 'text-[#1D1D1F] hover:bg-[#0A84FF] hover:text-white'
      }`}
    >
      <span className="truncate">{label}</span>
      {shortcut && <span className="text-[11.5px] opacity-65 tabular-nums">{shortcut}</span>}
    </button>
  );
}

function MenuDivider() {
  return <div className="my-1 border-t border-black/10" />;
}
