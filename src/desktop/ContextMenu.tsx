import { useEffect, useRef } from 'react';
import { useOS } from '../state/OSContext';

export function ContextMenu() {
  const { contextMenu, setContextMenu } = useOS();
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setContextMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [setContextMenu]);

  if (!contextMenu) return null;

  const clampedX = Math.min(contextMenu.x, window.innerWidth - 210);
  const clampedY = Math.min(contextMenu.y, window.innerHeight - 220);

  return (
    <div
      ref={menuRef}
      style={{ top: clampedY, left: clampedX }}
      className="fixed z-[9800] min-w-[196px] py-1 rounded-[8px] bg-[#F6F6F8]/95 backdrop-blur-2xl shadow-[0_14px_34px_rgba(0,0,0,0.28),0_0_0_0.5px_rgba(0,0,0,0.18)] text-[#1D1D1F] select-none"
    >
      {contextMenu.items.map((item, idx) =>
        item.divider ? (
          <div key={idx} className="my-1 border-t border-black/10" />
        ) : (
          <button
            key={idx}
            type="button"
            disabled={item.disabled}
            onClick={() => {
              item.onClick?.();
              setContextMenu(null);
            }}
            className={`w-full px-3 py-1 text-left text-[13px] flex items-center justify-between gap-4 ${
              item.disabled
                ? 'text-black/30 cursor-default'
                : 'text-[#1D1D1F] hover:bg-[#0A84FF] hover:text-white'
            }`}
          >
            <span>{item.label}</span>
            {item.shortcut && <span className="text-[11px] opacity-65">{item.shortcut}</span>}
          </button>
        ),
      )}
    </div>
  );
}
