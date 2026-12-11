import { useTranslationContext } from '../interactions/useTranslationContext';
import { Folder, Plus, Share, Trash2 } from 'lucide-react';
import { RecordedEquivalentsSheet } from '../components/RecordedEquivalentsSheet';
import { useEffect, useState } from 'react';
import { useMediatedText } from '../interactions/useMediatedText';
import { useOS } from '../state/OSContext';
import { useSession } from '../state/SessionContext';

interface NoteItem {
  id: string;
  folder: 'notes' | 'scratchpad';
  title: string;
  /** Authored notes keep their title; only untitled new notes derive one from the first line. */
  explicitTitle?: boolean;
  body: string;
  updatedAt: string;
}

const INITIAL_NOTES_BIO =
  'Trying to finish grad school without turning my whole personality into a portfolio. Mostly tired, mildly obsessed with light and odd buildings, figuring out how to pay rent while making work that still feels honest.';

const INITIAL_NOTES: NoteItem[] = [
  {
    id: 'note-1',
    folder: 'notes',
    title: 'Things I actually want to say',
    explicitTitle: true,
    updatedAt: 'Today, 1:14 AM',
    body: `I'm exhausted and I can't deal with anything else right now.\n\nI haven't slept properly in a week and I'm scared I'm falling behind.\n\nAs per my last email, please read the document I already sent.\n\nI need money and I don't really care what the company does.\n\nI scheduled a meeting and took notes.`,
  },
  {
    id: 'note-bio',
    folder: 'notes',
    title: 'About me (unfiltered)',
    explicitTitle: true,
    updatedAt: 'Yesterday, 11:52 PM',
    body: INITIAL_NOTES_BIO,
  },
  {
    id: 'note-2',
    folder: 'notes',
    title: 'Grocery list',
    explicitTitle: true,
    updatedAt: 'Yesterday, 6:40 PM',
    body: `Oat milk\nSourdough\nLemons\nEspresso beans\nTofu`,
  },
  {
    id: 'note-3',
    folder: 'scratchpad',
    title: 'Studio pinup thoughts',
    explicitTitle: true,
    updatedAt: 'Nov 28, 9:12 PM',
    body: `Why does every review take three hours longer than scheduled?\nNeed to re-export elevations before 9am.`,
  },
];

export function NotesApp() {
  const { resetCounter, profiles, updateProfileDescription } = useSession();
  const { activeAppId, registerEditorActions, setContextMenu } = useOS();

  const [notes, setNotes] = useState<NoteItem[]>(INITIAL_NOTES);
  const [selectedFolder, setSelectedFolder] = useState<'all' | 'notes' | 'scratchpad'>('all');
  const [selectedNoteId, setSelectedNoteId] = useState<string>('note-1');
  const [compareOpen, setCompareOpen] = useState(false);

  useEffect(() => {
    setNotes(INITIAL_NOTES);
    setCompareOpen(false);
    setSelectedFolder('all');
    setSelectedNoteId('note-1');
  }, [resetCounter]);

  const notesProfileDescription =
    profiles.find((p) => p.id === 'profile_notes')?.currentDescription ?? INITIAL_NOTES_BIO;

  useEffect(() => {
    setNotes((prev) =>
      prev.map((n) =>
        n.id === 'note-bio' && n.body !== notesProfileDescription
          ? { ...n, body: notesProfileDescription }
          : n,
      ),
    );
  }, [notesProfileDescription]);

  const visibleNotes = notes.filter((n) =>
    selectedFolder === 'all' ? true : n.folder === selectedFolder,
  );
  const activeNote = visibleNotes.find((n) => n.id === selectedNoteId) ?? visibleNotes[0] ?? null;

  // Notes operates with passthrough: true — no computational translation occurs here.
  const mediated = useMediatedText({
    appId: 'notes',
    recipientId: 'default',
    initialText: activeNote?.body ?? '',
    autoTranslateMode: 'none',
    passthrough: true,
  });

  useTranslationContext({ appId: 'notes', recipientId: activeNote?.id });

  // Sync editor content when switching notes
  useEffect(() => {
    mediated.setText(activeNote?.body ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNote?.id]);

  const createNote = () => {
    const newNote: NoteItem = {
      id: `note_${Date.now()}`,
      folder: selectedFolder === 'scratchpad' ? 'scratchpad' : 'notes',
      title: 'New Note',
      body: '',
      updatedAt: 'Just now',
    };
    setNotes((prev) => [newNote, ...prev]);
    setSelectedNoteId(newNote.id);
    setTimeout(() => mediated.textareaRef.current?.focus(), 30);
  };

  useEffect(() => {
    if (activeAppId === 'notes') {
      registerEditorActions('notes', {
        onNew: createNote,
        onCopy: () => mediated.performCopy(),
        onCut: () => mediated.performCut(),
        onPaste: () => void mediated.performPaste(),
        onUndo: () => mediated.performUndo(),
        onSelectAll: () => {
          mediated.textareaRef.current?.focus();
          mediated.textareaRef.current?.select();
        },
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAppId, mediated.text, activeNote?.id]);

  const handleBodyChange = (nextBody: string) => {
    mediated.handleTextChange(nextBody);
    if (!activeNote) return;
    if (activeNote.id === 'note-bio') {
      updateProfileDescription('profile_notes', nextBody);
    }
    const firstLine = nextBody.split('\n')[0]?.trim() || 'New Note';
    setNotes((prev) =>
      prev.map((n) =>
        n.id === activeNote.id
          ? {
              ...n,
              title: n.explicitTitle ? n.title : firstLine.slice(0, 48),
              body: nextBody,
              updatedAt: 'Just now',
            }
          : n,
      ),
    );
  };

  const deleteActiveNote = () => {
    if (!activeNote) return;
    setNotes((prev) => prev.filter((n) => n.id !== activeNote.id));
  };

  return (
    <div className="relative flex-1 min-h-0 flex flex-col bg-[#FFFDF9] text-[#1D1D1F]">
      {compareOpen && <RecordedEquivalentsSheet onClose={() => setCompareOpen(false)} />}
      {/* Notes Toolbar */}
      <div className="h-[40px] shrink-0 px-3 border-b border-black/[0.08] bg-[#F7F5F0] flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={createNote}
            title="New Note"
            className="px-2 py-1 rounded-[6px] hover:bg-black/[0.06] text-[12.5px] font-medium flex items-center gap-1 text-[#1D1D1F] cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#D99B00]" />
            <span>New Note</span>
          </button>
          <button
            type="button"
            onClick={deleteActiveNote}
            disabled={!activeNote}
            title="Delete Note"
            className="p-1.5 rounded-[6px] hover:bg-black/[0.06] text-[#6E6E73] disabled:opacity-30 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          {activeNote?.id === 'note-1' && (
            <button
              type="button"
              onClick={() => setCompareOpen(true)}
              title="Show recorded equivalents of this note in other contexts"
              className="px-2 py-1 rounded-[6px] hover:bg-black/[0.06] text-[12px] font-medium flex items-center gap-1 text-[#1D1D1F] cursor-pointer"
            >
              <Share className="w-3.5 h-3.5 text-[#6E6E73]" />
              <span>Recorded Equivalents…</span>
            </button>
          )}
          <span className="text-[11.5px] text-[#6E6E73]">{activeNote?.updatedAt || ''}</span>
        </div>
      </div>

      {/* 3-Column Notes Layout */}
      <div className="flex-1 min-h-0 flex">
        {/* Folders */}
        <aside className="w-[152px] shrink-0 bg-[#F2F0EB] border-r border-black/[0.08] p-2 space-y-0.5">
          <div className="px-2 py-1 text-[11px] font-semibold text-[#6E6E73]">iCloud</div>
          {(
            [
              { id: 'all', label: 'All iCloud' },
              { id: 'notes', label: 'Notes' },
              { id: 'scratchpad', label: 'Scratchpad' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setSelectedFolder(f.id)}
              className={`w-full px-2.5 py-1.5 rounded-[7px] flex items-center gap-2 text-[12.5px] transition-colors ${
                selectedFolder === f.id
                  ? 'bg-[#E5C669]/40 font-medium text-[#1D1D1F]'
                  : 'hover:bg-black/[0.04]'
              }`}
            >
              <Folder className="w-3.5 h-3.5 text-[#D99B00]" />
              <span className="truncate">{f.label}</span>
            </button>
          ))}
        </aside>

        {/* Notes List */}
        <div className="w-[210px] shrink-0 border-r border-black/[0.08] bg-[#FAF8F4] overflow-y-auto mac-scroll divide-y divide-black/[0.06]">
          {visibleNotes.map((note) => {
            const isSelected = activeNote?.id === note.id;
            return (
              <button
                key={note.id}
                type="button"
                onClick={() => setSelectedNoteId(note.id)}
                className={`w-full px-3 py-2.5 text-left transition-colors ${
                  isSelected ? 'bg-[#F3DF99]/65' : 'hover:bg-black/[0.03]'
                }`}
              >
                <div className="text-[13px] font-semibold text-[#1D1D1F] truncate">
                  {note.title || 'New Note'}
                </div>
                <div className="flex items-center gap-1.5 text-[11.5px] text-[#7A7570] mt-0.5">
                  <span className="shrink-0">{note.updatedAt.split(',')[0]}</span>
                  <span className="truncate opacity-80">
                    {note.body.split('\n').slice(1).join(' ') || note.body}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Unmediated Editor */}
        <div className="flex-1 min-w-0 flex flex-col bg-[#FFFDF9]">
          {activeNote ? (
            <textarea
              ref={(el) => {
                mediated.textareaRef.current = el;
              }}
              value={mediated.text}
              onChange={(e) => handleBodyChange(e.target.value)}
              onCopy={(e) => mediated.performCopy(e)}
              onCut={(e) => mediated.performCut(e)}
              onPaste={(e) => {
                void mediated.performPaste(e);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                setContextMenu({
                  x: e.clientX,
                  y: e.clientY,
                  items: [
                    { label: 'Cut', shortcut: '⌘X', onClick: () => mediated.performCut() },
                    { label: 'Copy', shortcut: '⌘C', onClick: () => mediated.performCopy() },
                    {
                      label: 'Paste',
                      shortcut: '⌘V',
                      onClick: () => void mediated.performPaste(),
                    },
                    { divider: true, label: '' },
                    {
                      label: 'Select All',
                      shortcut: '⌘A',
                      onClick: () => mediated.textareaRef.current?.select(),
                    },
                  ],
                });
              }}
              placeholder="Write anything…"
              className="flex-1 p-6 text-[14px] leading-[1.68] text-[#1D1D1F] bg-transparent resize-none focus:outline-none"
            />
          ) : (
            <div className="flex-1 flex items-center justify-center text-[13px] text-[#6E6E73]">
              Select or create a note
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
