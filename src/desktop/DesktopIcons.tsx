import { useState } from 'react';
import { MacAppIcon } from '../components/AppIcons';
import { useOS } from '../state/OSContext';
import type { AppId } from '../types/os';

interface DesktopShortcut {
  id: string;
  label: string;
  appId: AppId;
  kind: 'folder' | 'doc' | 'app';
}

const DESKTOP_ITEMS: DesktopShortcut[] = [
  { id: 'mac-hd', label: 'Macintosh HD', appId: 'finder', kind: 'folder' },
  { id: 'cover-doc', label: 'Cover_Letter_Draft.pages', appId: 'cover-letter', kind: 'doc' },
  { id: 'resume-doc', label: 'Resume_2026.cv', appId: 'resume', kind: 'doc' },
  { id: 'notes-doc', label: 'Scratchpad.notes', appId: 'notes', kind: 'doc' },
];

export function DesktopIcons() {
  const { openApp } = useOS();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  return (
    <div
      className="absolute top-10 right-4 flex flex-col items-end gap-4 z-[1]"
      onClick={(e) => {
        if (e.target === e.currentTarget) setSelectedId(null);
      }}
    >
      {DESKTOP_ITEMS.map((item) => {
        const isSelected = selectedId === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={(e) => {
              // Public workstation: a single click opens (double-click is not assumed).
              e.stopPropagation();
              setSelectedId(item.id);
              openApp(item.appId);
            }}
            className="w-[92px] flex flex-col items-center gap-1 p-1.5 rounded-[8px] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 group"
          >
            <div
              className={`p-1 rounded-[10px] transition-colors ${
                isSelected ? 'bg-white/25 ring-1 ring-white/40' : 'group-hover:bg-white/10'
              }`}
            >
              <MacAppIcon appId={item.appId} size={48} />
            </div>
            <span
              className={`px-1.5 py-0.5 rounded-[4px] text-[11.5px] font-medium leading-tight text-center text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] max-w-full truncate ${
                isSelected ? 'bg-[#0A84FF]' : ''
              }`}
            >
              {item.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
