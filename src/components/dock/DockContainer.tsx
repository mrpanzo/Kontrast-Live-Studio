/**
 * DockContainer Component - Kontrast Live Studio
 * Wraps docked panels in their designated layout zones with collapsible, drag-reorder, and 3-way drop targets (before / tab / after)
 */

import React, { useRef, useState } from 'react';
import { DockConfig, DockZone } from '../../types';
import { DockHeader } from './DockHeader';

export type DockDropMode = 'before' | 'tab' | 'after';

interface DockContainerProps {
  dock: DockConfig;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  hideHeader?: boolean;
  zoneDirection?: 'vertical' | 'horizontal';
  isUiLocked?: boolean;
  canMoveEarlier?: boolean;
  canMoveLater?: boolean;
  isDragTarget?: boolean;
  isDraggingAny?: boolean;
  onToggleZoneDirection?: (zone: 'left' | 'center' | 'bottom' | 'right') => void;
  onMoveOrder?: (dockId: string, dir: -1 | 1) => void;
  onToggleCollapse: (dockId: string) => void;
  onToggleFloating: (dockId: string) => void;
  onMoveZone: (dockId: string, zone: DockZone) => void;
  onClose: (dockId: string) => void;
  onDragStartDock?: (dockId: string, e: React.DragEvent) => void;
  onDragEndDock?: () => void;
  onDragOverDock?: (dockId: string, mode: DockDropMode, e: React.DragEvent) => void;
  onDropOnDock?: (targetDockId: string, mode: DockDropMode, e: React.DragEvent) => void;
}

export const DockContainer: React.FC<DockContainerProps> = ({
  dock,
  icon,
  children,
  className = '',
  hideHeader = false,
  zoneDirection = 'vertical',
  isUiLocked = false,
  canMoveEarlier = false,
  canMoveLater = false,
  isDragTarget = false,
  isDraggingAny = false,
  onToggleZoneDirection,
  onMoveOrder,
  onToggleCollapse,
  onToggleFloating,
  onMoveZone,
  onClose,
  onDragStartDock,
  onDragEndDock,
  onDragOverDock,
  onDropOnDock,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hoverMode, setHoverMode] = useState<DockDropMode>('tab');

  if (!dock.isOpen || dock.isFloating) return null;

  const isExpanded = hideHeader || !dock.isCollapsed;
  const flexWeight = Math.max(0.15, Math.min(8, dock.flexWeight ?? 1));

  const computeDropMode = (e: React.DragEvent): DockDropMode => {
    const el = containerRef.current;
    if (!el) return 'tab';
    const rect = el.getBoundingClientRect();
    const ratio =
      zoneDirection === 'horizontal'
        ? (e.clientX - rect.left) / Math.max(1, rect.width)
        : (e.clientY - rect.top) / Math.max(1, rect.height);
    if (ratio < 0.28) return 'before';
    if (ratio > 0.72) return 'after';
    return 'tab';
  };

  return (
    <div
      ref={containerRef}
      data-dock-id={dock.id}
      onDragOver={(e) => {
        if (!isDraggingAny || isUiLocked) return;
        const mode = computeDropMode(e);
        setHoverMode(mode);
        onDragOverDock?.(dock.id, mode, e);
      }}
      onDrop={(e) => {
        if (!isDraggingAny || isUiLocked) return;
        const mode = computeDropMode(e);
        onDropOnDock?.(dock.id, mode, e);
      }}
      style={
        isExpanded
          ? {
              flexGrow: flexWeight,
              flexShrink: 1,
              flexBasis: 0,
              ...(dock.id === 'master_meter' && zoneDirection === 'horizontal'
                ? { minWidth: '214px' }
                : {}),
            }
          : undefined
      }
      className={`flex flex-col bg-[#0e1219] border rounded-lg overflow-hidden transition-colors duration-150 relative ${
        isDragTarget
          ? 'border-neutral-500 ring-1 ring-white/20'
          : 'border-neutral-800/90'
      } ${
        !isExpanded
          ? zoneDirection === 'horizontal'
            ? 'shrink-0 h-8 w-44 self-start'
            : 'shrink-0 h-8'
          : 'min-h-0 min-w-0'
      } ${className}`}
    >
      {/* Dock Header */}
      {!hideHeader && (
        <DockHeader
          dock={dock}
          icon={icon}
          isUiLocked={isUiLocked}
          canMoveEarlier={canMoveEarlier}
          canMoveLater={canMoveLater}
          zoneDirection={zoneDirection}
          onToggleZoneDirection={onToggleZoneDirection}
          onMoveOrder={onMoveOrder}
          onToggleCollapse={onToggleCollapse}
          onToggleFloating={onToggleFloating}
          onMoveZone={onMoveZone}
          onClose={onClose}
          onDragStartDock={onDragStartDock}
          onDragEndDock={onDragEndDock}
        />
      )}

      {/* Dock Content */}
      {(hideHeader || !dock.isCollapsed) && (
        <div className="flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden relative">
          {children}
        </div>
      )}

      {/* 3-Way Drop Indicator Overlay (Non-shifting) */}
      {isDragTarget && isDraggingAny && !isUiLocked && (
        <div className="absolute inset-0 pointer-events-none z-40">
          {hoverMode === 'before' && (
            <div
              className={`absolute bg-white/10 border-neutral-400 ${
                zoneDirection === 'horizontal'
                  ? 'top-0 bottom-0 left-0 w-1/3 border-l-4'
                  : 'top-0 left-0 right-0 h-1/3 border-t-4'
              } flex items-center justify-center`}
            >
              <span className="px-2 py-0.5 rounded bg-[#080a0f]/95 border border-neutral-600 text-[10px] font-mono text-slate-200 shadow">
                Inserir Antes
              </span>
            </div>
          )}

          {hoverMode === 'tab' && (
            <div className="absolute inset-1.5 rounded-md bg-emerald-500/15 border-2 border-dashed border-emerald-400/80 flex items-center justify-center">
              <span className="px-2.5 py-1 rounded-md bg-[#080a0f]/95 border border-emerald-400/70 text-[10px] font-mono font-semibold text-emerald-300 shadow-lg">
                Agrupar em Abas
              </span>
            </div>
          )}

          {hoverMode === 'after' && (
            <div
              className={`absolute bg-white/10 border-neutral-400 ${
                zoneDirection === 'horizontal'
                  ? 'top-0 bottom-0 right-0 w-1/3 border-r-4'
                  : 'bottom-0 left-0 right-0 h-1/3 border-b-4'
              } flex items-center justify-center`}
            >
              <span className="px-2 py-0.5 rounded bg-[#080a0f]/95 border border-neutral-600 text-[10px] font-mono text-slate-200 shadow">
                Inserir Depois
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
