/**
 * FloatingDockWindow Component - Kontrast Live Studio
 * Movable, 8-direction resizable detached window for any broadcast panel (Docks)
 */

import React, { useState, useRef, useEffect } from 'react';
import { DockConfig, DockZone } from '../../types';
import { DockHeader } from './DockHeader';

type ResizeDir = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';

interface FloatingDockWindowProps {
  dock: DockConfig;
  icon?: React.ReactNode;
  isUiLocked?: boolean;
  children: React.ReactNode;
  onUpdatePos: (dockId: string, pos: { x: number; y: number; w: number; h: number }) => void;
  onBringToFront: (dockId: string) => void;
  onToggleCollapse: (dockId: string) => void;
  onToggleFloating: (dockId: string) => void;
  onMoveZone: (dockId: string, zone: DockZone) => void;
  onClose: (dockId: string) => void;
  onFloatingDragMove?: (dockId: string, clientX: number, clientY: number) => void;
  onFloatingDragEnd?: (dockId: string, clientX: number, clientY: number) => void;
}

export const FloatingDockWindow: React.FC<FloatingDockWindowProps> = ({
  dock,
  icon,
  isUiLocked = false,
  children,
  onUpdatePos,
  onBringToFront,
  onToggleCollapse,
  onToggleFloating,
  onMoveZone,
  onClose,
  onFloatingDragMove,
  onFloatingDragEnd,
}) => {
  const windowRef = useRef<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });

  const [resizeDir, setResizeDir] = useState<ResizeDir | null>(null);
  const [resizeStart, setResizeStart] = useState({
    mouseX: 0,
    mouseY: 0,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
  });

  const handleStartDrag = (e: React.MouseEvent) => {
    if (isUiLocked) return;
    onBringToFront(dock.id);
    setIsDragging(true);
    setDragOffset({
      x: e.clientX - dock.floatingPos.x,
      y: e.clientY - dock.floatingPos.y,
    });
  };

  const handleStartResize = (dir: ResizeDir, e: React.MouseEvent) => {
    if (isUiLocked) return;
    e.stopPropagation();
    e.preventDefault();
    onBringToFront(dock.id);
    setResizeDir(dir);
    setResizeStart({
      mouseX: e.clientX,
      mouseY: e.clientY,
      x: dock.floatingPos.x,
      y: dock.floatingPos.y,
      w: dock.floatingPos.w,
      h: dock.floatingPos.h,
    });
  };

  useEffect(() => {
    if (!isDragging && !resizeDir) return;

    const handleMouseMove = (e: MouseEvent) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      if (isDragging) {
        const nextX = Math.max(8, Math.min(vw - 120, e.clientX - dragOffset.x));
        const nextY = Math.max(50, Math.min(vh - 60, e.clientY - dragOffset.y));
        onUpdatePos(dock.id, {
          ...dock.floatingPos,
          x: nextX,
          y: nextY,
        });
        onFloatingDragMove?.(dock.id, e.clientX, e.clientY);
        return;
      }

      if (resizeDir) {
        const dx = e.clientX - resizeStart.mouseX;
        const dy = e.clientY - resizeStart.mouseY;
        const minW = 240;
        const minH = 160;
        const maxW = Math.max(minW, vw - 16);
        const maxH = Math.max(minH, vh - 56);

        let nextX = resizeStart.x;
        let nextY = resizeStart.y;
        let nextW = resizeStart.w;
        let nextH = resizeStart.h;

        if (resizeDir.includes('e')) {
          nextW = Math.max(minW, Math.min(vw - resizeStart.x - 8, resizeStart.w + dx));
        }
        if (resizeDir.includes('s')) {
          nextH = Math.max(minH, Math.min(vh - resizeStart.y - 8, resizeStart.h + dy));
        }
        if (resizeDir.includes('w')) {
          const rightEdge = resizeStart.x + resizeStart.w;
          const clampedX = Math.max(8, Math.min(rightEdge - minW, resizeStart.x + dx));
          nextX = clampedX;
          nextW = Math.min(maxW, rightEdge - clampedX);
        }
        if (resizeDir.includes('n')) {
          const bottomEdge = resizeStart.y + resizeStart.h;
          const clampedY = Math.max(50, Math.min(bottomEdge - minH, resizeStart.y + dy));
          nextY = clampedY;
          nextH = Math.min(maxH, bottomEdge - clampedY);
        }

        onUpdatePos(dock.id, {
          x: Math.round(nextX),
          y: Math.round(nextY),
          w: Math.round(nextW),
          h: Math.round(nextH),
        });
      }
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (isDragging) {
        onFloatingDragEnd?.(dock.id, e.clientX, e.clientY);
      }
      setIsDragging(false);
      setResizeDir(null);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, resizeDir, dragOffset, resizeStart, dock, onUpdatePos, onFloatingDragMove, onFloatingDragEnd]);

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const clampedW = Math.min(dock.floatingPos.w, Math.max(240, vw - 16));
  const clampedH = Math.min(dock.floatingPos.h, Math.max(160, vh - 56));
  const clampedX = Math.max(8, Math.min(dock.floatingPos.x, Math.max(8, vw - clampedW - 8)));
  const clampedY = Math.max(50, Math.min(dock.floatingPos.y, Math.max(50, vh - clampedH - 8)));

  const activeCursor =
    isDragging
      ? 'cursor-grabbing'
      : resizeDir === 'n' || resizeDir === 's'
      ? 'cursor-ns-resize'
      : resizeDir === 'e' || resizeDir === 'w'
      ? 'cursor-ew-resize'
      : resizeDir === 'nw' || resizeDir === 'se'
      ? 'cursor-nwse-resize'
      : resizeDir === 'ne' || resizeDir === 'sw'
      ? 'cursor-nesw-resize'
      : '';

  return (
    <>
      {(isDragging || resizeDir) && (
        <div className={`fixed inset-0 z-50 ${activeCursor}`} />
      )}

      <div
        ref={windowRef}
        onMouseDown={() => onBringToFront(dock.id)}
        style={{
          transform: `translate3d(${clampedX}px, ${clampedY}px, 0)`,
          width: `${clampedW}px`,
          height: dock.isCollapsed ? 'auto' : `${clampedH}px`,
          zIndex: Math.max(42, Math.min(49, dock.zIndex || 45)),
        }}
        className="fixed top-0 left-0 flex flex-col bg-[#0e1219]/95 backdrop-blur-md rounded-xl border border-neutral-700/80 shadow-2xl overflow-hidden select-none"
      >
        {/* Header */}
        <DockHeader
          dock={dock}
          icon={icon}
          isUiLocked={isUiLocked}
          onToggleCollapse={onToggleCollapse}
          onToggleFloating={onToggleFloating}
          onMoveZone={onMoveZone}
          onClose={onClose}
          onStartDragFloating={handleStartDrag}
        />

        {/* Body */}
        {!dock.isCollapsed && (
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden relative">
            {children}

            {/* 8-Way Resize Handles (Edges + Corners) */}
            {!isUiLocked && (
              <>
                <div
                  onMouseDown={(e) => handleStartResize('e', e)}
                  className="absolute top-2 bottom-3 right-0 w-1.5 cursor-ew-resize z-30 hover:bg-white/15 transition-colors"
                  title="Arraste para ampliar ou diminuir largura"
                />
                <div
                  onMouseDown={(e) => handleStartResize('w', e)}
                  className="absolute top-2 bottom-3 left-0 w-1.5 cursor-ew-resize z-30 hover:bg-white/15 transition-colors"
                  title="Arraste para ampliar ou diminuir largura"
                />
                <div
                  onMouseDown={(e) => handleStartResize('s', e)}
                  className="absolute bottom-0 left-3 right-3 h-1.5 cursor-ns-resize z-30 hover:bg-white/15 transition-colors"
                  title="Arraste para ampliar ou diminuir altura"
                />
                <div
                  onMouseDown={(e) => handleStartResize('n', e)}
                  className="absolute top-0 left-3 right-3 h-1 cursor-ns-resize z-30 hover:bg-white/15 transition-colors"
                />
                <div
                  onMouseDown={(e) => handleStartResize('nw', e)}
                  className="absolute top-0 left-0 w-3 h-3 cursor-nwse-resize z-30"
                />
                <div
                  onMouseDown={(e) => handleStartResize('ne', e)}
                  className="absolute top-0 right-0 w-3 h-3 cursor-nesw-resize z-30"
                />
                <div
                  onMouseDown={(e) => handleStartResize('sw', e)}
                  className="absolute bottom-0 left-0 w-3 h-3 cursor-nesw-resize z-30"
                />
                <div
                  onMouseDown={(e) => handleStartResize('se', e)}
                  className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize z-30 flex items-center justify-center text-slate-500 hover:text-sky-300"
                  title="Arraste para redimensionar janela"
                >
                  <svg width="8" height="8" viewBox="0 0 8 8" className="fill-current opacity-80">
                    <path d="M7 1v6H1L7 1z" />
                  </svg>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
};
