import { Clock, Monitor, FileText, Folder, HardDrive } from 'lucide-react';
import { useState } from 'react';
import { MacAppIcon } from '../components/AppIcons';
import { useOS } from '../state/OSContext';
import { useSession } from '../state/SessionContext';
import type { AppId } from '../types/os';

interface FinderItem {
  id: string;
  name: string;
  kind: string;
  modified: string;
  size: string;
  appId: AppId;
  folder: 'desktop' | 'documents' | 'applications' | 'recents';
}

const BASE_ITEMS: FinderItem[] = [
  {
    id: 'f-cover',
    name: 'Cover_Letter_Draft.pages',
    kind: 'Pages Document',
    modified: 'Today, 1:42 AM',
    size: '48 KB',
    appId: 'cover-letter',
    folder: 'desktop',
  },
  {
    id: 'f-resume',
    name: 'Resume_2026.cv',
    kind: 'Curriculum Vitae',
    modified: 'Today, 12:18 AM',
    size: '34 KB',
    appId: 'resume',
    folder: 'desktop',
  },
  {
    id: 'f-notes',
    name: 'Scratchpad.notes',
    kind: 'Notes Archive',
    modified: 'Yesterday',
    size: '12 KB',
    appId: 'notes',
    folder: 'documents',
  },
  {
    id: 'f-mail',
    name: 'Mail.app',
    kind: 'Application',
    modified: 'Nov 28, 2026',
    size: '42.4 MB',
    appId: 'mail',
    folder: 'applications',
  },
  {
    id: 'f-messages',
    name: 'Messages.app',
    kind: 'Application',
    modified: 'Nov 28, 2026',
    size: '38.1 MB',
    appId: 'messages',
    folder: 'applications',
  },
  {
    id: 'f-dating',
    name: 'Felt.app',
    kind: 'Application',
    modified: 'Nov 29, 2026',
    size: '61.2 MB',
    appId: 'dating',
    folder: 'applications',
  },
  {
    id: 'f-notes-app',
    name: 'Notes.app',
    kind: 'Application',
    modified: 'Nov 28, 2026',
    size: '24.6 MB',
    appId: 'notes',
    folder: 'applications',
  },
];

export function FinderApp() {
  const { openApp } = useOS();
  const { events } = useSession();
  const [location, setLocation] = useState<'recents' | 'desktop' | 'documents' | 'applications'>(
    'recents',
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const items: FinderItem[] = [
    ...BASE_ITEMS,
    ...(events.length > 0
      ? [
          {
            id: 'f-palimpsest',
            name: 'Translation_Log.palimpsest',
            kind: 'Session Record',
            modified: 'Just now',
            size: `${events.length} entries`,
            appId: 'artifact' as AppId,
            folder: 'documents' as const,
          },
        ]
      : []),
  ];

  const visible =
    location === 'recents' ? items : items.filter((item) => item.folder === location);

  const navItems: Array<{
    id: typeof location;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'recents', label: 'Recents', icon: <Clock className="w-4 h-4 text-[#007AFF]" /> },
    { id: 'desktop', label: 'Desktop', icon: <Monitor className="w-4 h-4 text-[#007AFF]" /> },
    { id: 'documents', label: 'Documents', icon: <FileText className="w-4 h-4 text-[#007AFF]" /> },
    {
      id: 'applications',
      label: 'Applications',
      icon: <Folder className="w-4 h-4 text-[#007AFF]" />,
    },
  ];

  return (
    <div className="flex-1 min-h-0 flex bg-white text-[#1D1D1F]">
      {/* Finder Sidebar */}
      <aside className="w-[180px] shrink-0 bg-[#F2F2F5] border-r border-black/[0.08] p-2.5 space-y-4">
        <div>
          <div className="px-2 py-1 text-[11px] font-semibold text-[#6E6E73]">Favorites</div>
          <div className="space-y-0.5">
            {navItems.map((nav) => (
              <button
                key={nav.id}
                type="button"
                onClick={() => setLocation(nav.id)}
                className={`w-full px-2 py-1.5 rounded-[7px] flex items-center gap-2 text-[13px] transition-colors ${
                  location === nav.id ? 'bg-black/[0.08] font-medium' : 'hover:bg-black/[0.04]'
                }`}
              >
                {nav.icon}
                <span>{nav.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="px-2 py-1 text-[11px] font-semibold text-[#6E6E73]">Locations</div>
          <button
            type="button"
            onClick={() => setLocation('recents')}
            className="w-full px-2 py-1.5 rounded-[7px] flex items-center gap-2 text-[13px] hover:bg-black/[0.04]"
          >
            <HardDrive className="w-4 h-4 text-[#6E6E73]" />
            <span>Macintosh HD</span>
          </button>
        </div>
      </aside>

      {/* File List */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="h-[34px] shrink-0 px-4 border-b border-black/[0.07] bg-[#FAFAFC] flex items-center justify-between text-[12px] text-[#6E6E73]">
          <span className="font-medium capitalize text-[#1D1D1F]">{location}</span>
          <span className="tabular-nums">{visible.length} items</span>
        </div>

        <div className="flex-1 overflow-y-auto mac-scroll">
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead>
              <tr className="border-b border-black/[0.06] text-[#6E6E73] text-[11.5px]">
                <th className="py-1.5 px-4 font-medium">Name</th>
                <th className="py-1.5 px-3 font-medium">Date Modified</th>
                <th className="py-1.5 px-3 font-medium">Size</th>
                <th className="py-1.5 px-3 font-medium">Kind</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.04]">
              {visible.map((item) => {
                const isSelected = selectedId === item.id;
                return (
                  <tr
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    onDoubleClick={() => openApp(item.appId)}
                    className={`cursor-default select-none ${
                      isSelected ? 'bg-[#0A84FF] text-white' : 'hover:bg-black/[0.03]'
                    }`}
                  >
                    <td className="py-2 px-4 flex items-center gap-2.5 font-medium">
                      <MacAppIcon appId={item.appId} size={20} />
                      <span className="truncate">{item.name}</span>
                    </td>
                    <td
                      className={`py-2 px-3 tabular-nums ${
                        isSelected ? 'text-white/85' : 'text-[#6E6E73]'
                      }`}
                    >
                      {item.modified}
                    </td>
                    <td
                      className={`py-2 px-3 tabular-nums ${
                        isSelected ? 'text-white/85' : 'text-[#6E6E73]'
                      }`}
                    >
                      {item.size}
                    </td>
                    <td
                      className={`py-2 px-3 ${
                        isSelected ? 'text-white/85' : 'text-[#6E6E73]'
                      }`}
                    >
                      {item.kind}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
