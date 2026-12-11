import React, { useCallback, useRef } from 'react';
import { useOS } from '../state/OSContext';
import type { DesktopWindowState } from '../types/os';

interface WindowFrameProps {
  win: DesktopWindowState;
  isActive: boolean;
  titlebarContent?: React.ReactNode;
  titlebarClassName?: string;
  children: React.ReactNode;
}

export function WindowFrame({
  win,
  isActive,
  titlebarContent,
  titlebarClassName = 'bg-[#F5F5F7]/90 border-b border-black/[0.08]',
  children,
}: WindowFrameProps) {
  const { closeWindow, minimizeWindow, toggleMaximizeWindow, focusWindow, updateWindowGeometry } =
    useOS();
  const launchedRef = useRef(false);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const resizeRef = useRef<{
    startX: number;
    startY: number;
    origW: number;
    origH: number;
    origX: number;
    origY: number;
    dir: 'se' | 'e' | 's' | 'sw' | 'w';
  } | null>(null);

  const handleTitleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if ((e.target as HTMLElement).closest('button, input, textarea, [data-no-drag="true"]')) {
        return;
      }
      focusWindow(win.id);
      if (win.isMaximized) return;

      dragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        origX: win.x,
        origY: win.y,
      };

      const onMove = (ev: MouseEvent) => {
        if (!dragRef.current) return;
        const dx = ev.clientX - dragRef.current.startX;
        const dy = ev.clientY - dragRef.current.startY;
        const maxX = Math.max(0, window.innerWidth - 120);
        const maxY = Math.max(28, window.innerHeight - 80);
        updateWindowGeometry(win.id, {
          x: Math.max(-win.width + 120, Math.min(maxX, dragRef.current.origX + dx)),
          y: Math.max(28, Math.min(maxY, dragRef.current.origY + dy)),
        });
      };

      const onUp = () => {
        dragRef.current = null;
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    [focusWindow, updateWindowGeometry, win.id, win.isMaximized, win.width, win.x, win.y],
  );

  const startResize = useCallback(
    (dir: 'se' | 'e' | 's' | 'sw' | 'w', e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      focusWindow(win.id);
      if (win.isMaximized) return;

      resizeRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        origW: win.width,
        origH: win.height,
        origX: win.x,
        origY: win.y,
        dir,
      };

      const onMove = (ev: MouseEvent) => {
        if (!resizeRef.current) return;
        const { startX, startY, origW, origH, origX, dir: d } = resizeRef.current;
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;

        let nextW = origW;
        let nextH = origH;
        let nextX = origX;

        if (d === 'se' || d === 'e') {
          nextW = Math.max(win.minWidth, origW + dx);
        }
        if (d === 'se' || d === 's' || d === 'sw') {
          nextH = Math.max(win.minHeight, origH + dy);
        }
        if (d === 'w' || d === 'sw') {
          const proposedW = Math.max(win.minWidth, origW - dx);
          nextX = origX + (origW - proposedW);
          nextW = proposedW;
        }

        updateWindowGeometry(win.id, {
          width: nextW,
          height: nextH,
          x: nextX,
        });
      };

      const onUp = () => {
        resizeRef.current = null;
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    [focusWindow, updateWindowGeometry, win.height, win.id, win.isMaximized, win.minHeight, win.minWidth, win.width, win.x, win.y],
  );

  // An application keeps its contents once launched: closing or minimizing hides its
  // window without discarding what was written in it.
  if (win.isOpen) launchedRef.current = true;
  if (!launchedRef.current) return null;
  const hidden = !win.isOpen || win.isMinimized;

  const frameStyle: React.CSSProperties = win.isMaximized
    ? {
        top: 28,
        left: 0,
        width: '100vw',
        height: 'calc(100vh - 28px - 76px)',
        zIndex: win.zIndex,
        display: hidden ? 'none' : undefined,
      }
    : {
        top: win.y,
        left: win.x,
        width: win.width,
        height: win.height,
        zIndex: win.zIndex,
        display: hidden ? 'none' : undefined,
      };

  return (
    <div
      style={frameStyle}
      onMouseDown={() => focusWindow(win.id)}
      onScroll={(e) => {
        // The frame clips its content; if scrollIntoView/focus scrolls it, the
        // title bar and pane shift out of place. Keep it pinned.
        const el = e.currentTarget;
        if (el.scrollTop || el.scrollLeft) { el.scrollTop = 0; el.scrollLeft = 0; }
      }}
      className={`fixed flex flex-col overflow-hidden mac-window-enter ${
        win.isMaximized ? 'rounded-none' : 'rounded-[12px]'
      } ${
        isActive
          ? 'shadow-[0_24px_60px_rgba(0,0,0,0.34),0_0_0_0.5px_rgba(0,0,0,0.28)]'
          : 'shadow-[0_12px_32px_rgba(0,0,0,0.18),0_0_0_0.5px_rgba(0,0,0,0.18)]'
      } bg-white`}
      role="dialog"
      aria-label={win.title}
      aria-hidden={hidden || undefined}
    >
      {/* Titlebar */}
      <div
        onMouseDown={handleTitleMouseDown}
        onDoubleClick={() => toggleMaximizeWindow(win.id)}
        className={`h-[38px] shrink-0 flex items-center px-3.5 select-none backdrop-blur-xl ${titlebarClassName}`}
      >
        {/* macOS Traffic Lights */}
        <div className="group flex items-center gap-[8px] mr-3 shrink-0">
          <button
            type="button"
            aria-label="Close window"
            onClick={(e) => {
              e.stopPropagation();
              closeWindow(win.id);
            }}
            className={`w-[12px] h-[12px] rounded-full flex items-center justify-center transition-colors ${
              isActive
                ? 'bg-[#FF5F57] ring-1 ring-[#E0443E]/50'
                : 'bg-[#D1D1D6] ring-1 ring-black/10 group-hover:bg-[#FF5F57]'
            }`}
          >
            <span className="opacity-0 group-hover:opacity-100 text-[9px] leading-none font-bold text-[#4D0000]">
              ×
            </span>
          </button>
          <button
            type="button"
            aria-label="Minimize window"
            onClick={(e) => {
              e.stopPropagation();
              minimizeWindow(win.id);
            }}
            className={`w-[12px] h-[12px] rounded-full flex items-center justify-center transition-colors ${
              isActive
                ? 'bg-[#FEBC2E] ring-1 ring-[#D89E24]/50'
                : 'bg-[#D1D1D6] ring-1 ring-black/10 group-hover:bg-[#FEBC2E]'
            }`}
          >
            <span className="opacity-0 group-hover:opacity-100 text-[9px] leading-none font-bold text-[#5A3D00]">
              −
            </span>
          </button>
          <button
            type="button"
            aria-label="Maximize window"
            onClick={(e) => {
              e.stopPropagation();
              toggleMaximizeWindow(win.id);
            }}
            className={`w-[12px] h-[12px] rounded-full flex items-center justify-center transition-colors ${
              isActive
                ? 'bg-[#28C840] ring-1 ring-[#1AAB29]/50'
                : 'bg-[#D1D1D6] ring-1 ring-black/10 group-hover:bg-[#28C840]'
            }`}
          >
            <span className="opacity-0 group-hover:opacity-100 text-[8px] leading-none font-bold text-[#004D00]">
              +
            </span>
          </button>
        </div>

        {titlebarContent ? (
          <div className="flex-1 min-w-0 flex items-center">{titlebarContent}</div>
        ) : (
          <div className="flex-1 text-center text-[13px] font-semibold text-[#1D1D1F] truncate pr-12">
            {win.title}
          </div>
        )}
      </div>

      {/* Application Viewport */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white">{children}</div>

      {/* Resize Handles */}
      {!win.isMaximized && (
        <>
          <div
            onMouseDown={(e) => startResize('e', e)}
            className="absolute top-2 right-0 bottom-3 w-1.5 cursor-ew-resize"
          />
          <div
            onMouseDown={(e) => startResize('w', e)}
            className="absolute top-2 left-0 bottom-3 w-1.5 cursor-ew-resize"
          />
          <div
            onMouseDown={(e) => startResize('s', e)}
            className="absolute left-3 right-3 bottom-0 h-1.5 cursor-ns-resize"
          />
          <div
            onMouseDown={(e) => startResize('se', e)}
            className="absolute right-0 bottom-0 w-3.5 h-3.5 cursor-nwse-resize"
          />
          <div
            onMouseDown={(e) => startResize('sw', e)}
            className="absolute left-0 bottom-0 w-3.5 h-3.5 cursor-nesw-resize"
          />
        </>
      )}
    </div>
  );
}
