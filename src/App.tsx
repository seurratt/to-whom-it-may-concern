import { ExhibitionSystem } from './desktop/ExhibitionSystem';
import { ProviderFailureOverlay } from './desktop/ProviderFailureOverlay';
import { ContextLanguageHUD } from './desktop/ContextLanguageHUD';
import { ProfilesSheet } from './desktop/ProfilesSheet';
import { useEffect } from 'react';
import { CoverLetterApp } from './applications/CoverLetterApp';
import { DatingApp } from './applications/DatingApp';
import { EditorialArtifactApp } from './applications/EditorialArtifactApp';
import { FinderApp } from './applications/FinderApp';
import { MailApp } from './applications/MailApp';
import { MessagesApp } from './applications/MessagesApp';
import { NotesApp } from './applications/NotesApp';
import { ResumeApp } from './applications/ResumeApp';
import { TranslationHistoryApp } from './applications/TranslationHistoryApp';
import { TranslationInfoApp } from './applications/TranslationInfoApp';
import { TranslationSettingsApp } from './applications/TranslationSettingsApp';
import { TrashApp } from './applications/TrashApp';
import { CompatibilityDialog } from './components/CompatibilityDialog';
import { ImportProfileDialog } from './components/ImportProfileDialog';
import { ContextMenu } from './desktop/ContextMenu';
import { DisplayInstability } from './desktop/DisplayInstability';
import { DesktopIcons } from './desktop/DesktopIcons';
import { DesktopWelcome } from './desktop/DesktopWelcome';
import { DisclosureSheet } from './desktop/DisclosureSheet';
import { Dock } from './desktop/Dock';
import { MenuBar } from './desktop/MenuBar';
import { NotificationStack } from './desktop/NotificationStack';
import { SessionModals } from './desktop/SessionModals';
import { WindowFrame } from './desktop/WindowFrame';
import { DevConsoleModal } from './developer/DevConsoleModal';
import { OSProvider, useOS } from './state/OSContext';
import { SessionProvider, useSession } from './state/SessionContext';

function DesktopShell() {
  const {
    windows,
    activeAppId,
    desktopFocused,
    focusDesktop,
    openApp,
    closeWindow,
    minimizeWindow,
    setContextMenu,
    compatibilityDialog,
    confirmCompatibilityDialog,
    cancelCompatibilityDialog,
    importProfileDialog,
    selectImportProfileSource,
    cancelImportProfileDialog,
  } = useOS();
  const { lifecycleState, setDevConsoleOpen, devToolsAvailable, setLogoutConfirmOpen, accounting } = useSession();
  // the desktop loses colour as emotional capacity is spent (wallpaper only; UI contrast unchanged).
  const capacity = Math.max(0, Math.min(100, accounting.emotionalCapacity));
  const wallpaperFilter = `saturate(${(0.3 + 0.7 * (capacity / 100)).toFixed(2)}) brightness(${(0.82 + 0.18 * (capacity / 100)).toFixed(2)})`;
  const isSessionActive = lifecycleState === 'active';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
        if (!devToolsAvailable) return;
        e.preventDefault();
        setDevConsoleOpen(true);
      } else if (!isSessionActive || desktopFocused) {
        return;
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'w') {
        if (windows[activeAppId]?.isOpen) {
          e.preventDefault();
          closeWindow(activeAppId);
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'm') {
        if (windows[activeAppId]?.isOpen) {
          e.preventDefault();
          minimizeWindow(activeAppId);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeAppId,
    closeWindow,
    desktopFocused,
    devToolsAvailable,
    isSessionActive,
    minimizeWindow,
    setDevConsoleOpen,
    windows,
  ]);

  return (
    <div
      className="relative w-screen h-screen overflow-hidden bg-[#0B0C0E]"
      onMouseDown={(e) => {
        if (isSessionActive && e.target === e.currentTarget) {
          focusDesktop();
        }
      }}
      onContextMenu={(e) => {
        if (isSessionActive && e.target === e.currentTarget) {
          e.preventDefault();
          focusDesktop();
          setContextMenu({
            x: e.clientX,
            y: e.clientY,
            items: [
              { label: 'Open Finder', onClick: () => openApp('finder') },
              { label: 'Open Notes', onClick: () => openApp('notes') },
              { divider: true, label: '' },
              { label: 'Translation History…', onClick: () => openApp('translation-history') },
              { label: 'Translation Settings…', onClick: () => openApp('translation-settings') },
              { divider: true, label: '' },
              { label: 'Log Out Guest…', onClick: () => setLogoutConfirmOpen(true) },
            ],
          });
        }
      }}
    >
      {isSessionActive && (
        <>
          {/* macOS Wallpaper */}
          <img
            src="/src/assets/images/macos_wallpaper_1796032906871.jpg"
            alt=""
            referrerPolicy="no-referrer"
            style={{ filter: wallpaperFilter }}
            className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none transition-[filter] duration-[2500ms]"
          />
          <DisplayInstability />

          <MenuBar />
          <DesktopIcons />
          <DesktopWelcome />
          <NotificationStack />
          <ContextLanguageHUD />
          <ProfilesSheet />

          {/* Open Application Windows */}
          <WindowFrame win={windows.finder} isActive={!desktopFocused && activeAppId === 'finder'}>
            <FinderApp />
          </WindowFrame>

          <WindowFrame win={windows.mail} isActive={!desktopFocused && activeAppId === 'mail'}>
            <MailApp />
          </WindowFrame>

          <WindowFrame
            win={windows.messages}
            isActive={!desktopFocused && activeAppId === 'messages'}
          >
            <MessagesApp />
          </WindowFrame>

          <WindowFrame win={windows.dating} isActive={!desktopFocused && activeAppId === 'dating'}>
            <DatingApp />
          </WindowFrame>

          <WindowFrame
            win={windows['cover-letter']}
            isActive={!desktopFocused && activeAppId === 'cover-letter'}
          >
            <CoverLetterApp />
          </WindowFrame>

          <WindowFrame win={windows.resume} isActive={!desktopFocused && activeAppId === 'resume'}>
            <ResumeApp />
          </WindowFrame>

          <WindowFrame win={windows.notes} isActive={!desktopFocused && activeAppId === 'notes'}>
            <NotesApp />
          </WindowFrame>

          <WindowFrame
            win={windows.artifact}
            isActive={!desktopFocused && activeAppId === 'artifact'}
          >
            <EditorialArtifactApp />
          </WindowFrame>

          <WindowFrame win={windows.trash} isActive={!desktopFocused && activeAppId === 'trash'}>
            <TrashApp />
          </WindowFrame>

          <WindowFrame
            win={windows['translation-history']}
            isActive={!desktopFocused && activeAppId === 'translation-history'}
          >
            <TranslationHistoryApp />
          </WindowFrame>

          <WindowFrame
            win={windows['translation-info']}
            isActive={!desktopFocused && activeAppId === 'translation-info'}
          >
            <TranslationInfoApp />
          </WindowFrame>

          <WindowFrame
            win={windows['translation-settings']}
            isActive={!desktopFocused && activeAppId === 'translation-settings'}
          >
            <TranslationSettingsApp />
          </WindowFrame>

          <Dock />
          <ContextMenu />
        </>
      )}

      <ExhibitionSystem />
      <ProviderFailureOverlay />
      <DisclosureSheet />
      <SessionModals />
      {isSessionActive && importProfileDialog && (
        <ImportProfileDialog
          request={importProfileDialog}
          onSelect={selectImportProfileSource}
          onCancel={cancelImportProfileDialog}
        />
      )}
      {isSessionActive && compatibilityDialog && (
        <CompatibilityDialog
          request={compatibilityDialog.request}
          phase={compatibilityDialog.phase}
          errorMessage={compatibilityDialog.errorMessage}
          failureReason={compatibilityDialog.failureReason}
          onEstablish={confirmCompatibilityDialog}
          onCancel={cancelCompatibilityDialog}
        />
      )}
      <DevConsoleModal />
    </div>
  );
}

export default function App() {
  return (
    <SessionProvider>
      <OSProvider>
        <DesktopShell />
      </OSProvider>
    </SessionProvider>
  );
}
