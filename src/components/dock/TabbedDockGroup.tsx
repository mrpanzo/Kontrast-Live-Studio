/**
 * TabbedDockGroup Component - Kontrast Live Studio
 * Combines 2+ docks sharing a tabGroup in the same zone into an interactive tabbed panel.
 * Each tab can be clicked, dragged out to another zone/dock, floated, ungrouped, or closed.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  GripVertical,
  Minus,
  Plus,
  SplitSquareHorizontal,
  X,
} from 'lucide-react';
import { DockConfig, DockId } from '../../types';
import { DockDropMode } from './DockContainer';

interface TabbedDockGroupProps {
  groupId: string;
  docks: DockConfig[];
  zoneDirection?: 'vertical' | 'horizontal';
  isUiLocked?: boolean;
  isDragTarget?: boolean;
  isDraggingAny?: boolean;
  getDockIcon: (id: DockId) => React.ReactNode;
  renderDockContent: (id: DockId) => React.ReactNode;
  onToggleCollapseGroup: (dockIds: DockId[]) => void;
  onToggleFloating: (dockId: string) => void;
  onUngroupTab: (dockId: string) => void;
  onClose: (dockId: string) => void;
  onDragStartDock?: (dockId: string, e: React.DragEvent) => void;
  onDragEndDock?: () => void;
  onDragOverDock?: (dockId: string, mode: DockDropMode, e: React.DragEvent) => void;
  onDropOnDock?: (targetDockId: string, mode: DockDropMode, e: React.DragEvent) => void;
}

export const TabbedDockGroup: React.FC<TabbedDockGroupProps> = ({
  groupId,
  docks,
  zoneDirection = 'vertical',
  isUiLocked = false,
  isDragTarget = false,
  isDraggingAny = false,
  getDockIcon,
  renderDockContent,
  onToggleCollapseGroup,
  onToggleFloating,
  onUngroupTab,
  onClose,
  onDragStartDock,
  onDragEndDock,
  onDragOverDock,
  onDropOnDock,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [activeDockId, setActiveDockId] = useState<DockId>(docks[0].id);
  const [hoverMode, setHoverMode] = useState<DockDropMode>('tab');

  useEffect(() => {
    if (!docks.some((d) => d.id === activeDockId) && docks.length > 0) {
      setActiveDockId(docks[0].id);
    }
  }, [docks, activeDockId]);

  if (docks.length === 0) return null;

  const activeDock = docks.find((d) => d.id === activeDockId) || docks[0];
  const isCollapsed = docks.every((d) => d.isCollapsed);
  const maxWeight = Math.max(
    0.15,
    Math.min(8, Math.max(...docks.map((d) => d.flexWeight ?? 1)))
  );

  const computeDropMode = (e: React.DragEvent): DockDropMode => {
    const el = containerRef.current;
    if (!el) return 'tab';
    const rect = el.getBoundingClientRect();
    const ratio =
      zoneDirection === 'horizontal'
        ? (e.clientX - rect.left) / Math.max(1, rect.width)
        : (e.clientY - rect.top) / Math.max(1, rect.height);
    if (ratio < 0.24) return 'before';
    if (ratio > 0.76) return 'after';
    return 'tab';
  };

  return (
    <div
      ref={containerRef}
      data-dock-id={activeDock.id}
      data-tab-group={groupId}
      onDragOver={(e) => {
        if (!isDraggingAny || isUiLocked) return;
        const mode = computeDropMode(e);
        setHoverMode(mode);
        onDragOverDock?.(activeDock.id, mode, e);
      }}
      onDrop={(e) => {
        if (!isDraggingAny || isUiLocked) return;
        const mode = computeDropMode(e);
        onDropOnDock?.(activeDock.id, mode, e);
      }}
      style={
        !isCollapsed
          ? { flexGrow: maxWeight, flexShrink: 1, flexBasis: 0 }
          : undefined
      }
      className={`flex flex-col bg-[#0e1219] border rounded-lg overflow-hidden transition-colors duration-150 relative ${
        isDragTarget
          ? 'border-neutral-500 ring-1 ring-white/20'
          : 'border-neutral-800/90'
      } ${
        isCollapsed
          ? zoneDirection === 'horizontal'
            ? 'shrink-0 h-8 w-64 self-start'
            : 'shrink-0 h-8'
          : 'min-h-0 min-w-0'
      }`}
    >
      {/* Draggable Tab Bar Header */}
      <div className="h-8 px-1.5 bg-[#0b0e14] border-b border-neutral-800/80 flex items-center justify-between gap-1 shrink-0 select-none">
        <div className="flex items-center gap-1 min-w-0 overflow-x-auto no-scrollbar">
          {docks.map((tab) => {
            const isActive = tab.id === activeDock.id;
            return (
              <div
                key={tab.id}
                draggable={!isUiLocked}
                onDragStart={(e) => {
                  if (isUiLocked) {
                    e.preventDefault();
                    return;
                  }
                  onDragStartDock?.(tab.id, e);
                }}
                onDragEnd={() => onDragEndDock?.()}
                onClick={() => setActiveDockId(tab.id)}
                className={`group flex items-center gap-1.5 h-6 px-2 rounded text-[11px] font-medium cursor-pointer transition-colors shrink-0 border ${
                  isActive
                    ? 'bg-[#151b26] border-neutral-700 text-slate-100'
                    : 'bg-transparent border-transparent text-slate-400 hover:bg-neutral-800/60 hover:text-slate-200'
                }`}
                title="Clique para alternar ou arraste esta aba para separar/mover"
              >
                {!isUiLocked && (
                  <GripVertical className="w-2.5 h-2.5 text-slate-600 group-hover:text-slate-400 shrink-0 cursor-grab" />
                )}
                <span className="shrink-0">{getDockIcon(tab.id)}</span>
                <span className="truncate max-w-[130px]">{tab.title}</span>
                {!isUiLocked && (
                  <button
                    type="button"
                    draggable={false}
                    onClick={(e) => {
                      e.stopPropagation();
                      onClose(tab.id);
                    }}
                    className="p-0.5 rounded text-slate-500 hover:text-rose-400 hover:bg-slate-800/80 transition-colors"
                    title={`Fechar ${tab.title}`}
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Active Tab & Group Actions */}
        <div
          className="flex items-center gap-0.5 shrink-0 pl-1 border-l border-neutral-800/80"
          draggable={false}
          onDragStart={(e) => e.stopPropagation()}
        >
          {!isUiLocked && (
            <>
              <button
                type="button"
                onClick={() => onUngroupTab(activeDock.id)}
                className="p-1 rounded text-slate-400 hover:text-sky-300 hover:bg-slate-800/70 transition-colors"
                title="Separar aba ativa em painel próprio"
              >
                <SplitSquareHorizontal className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onToggleFloating(activeDock.id)}
                className="p-1 rounded text-slate-400 hover:text-cyan-300 hover:bg-slate-800/70 transition-colors"
                title="Desacoplar aba ativa para janela flutuante"
              >
                <ExternalLink className="w-3 h-3" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => onToggleCollapseGroup(docks.map((d) => d.id))}
            className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800/70 transition-colors"
            title={isCollapsed ? 'Expandir Grupo' : 'Recolher Grupo'}
          >
            {isCollapsed ? <Plus className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {/* Tab Bodies (keep inactive tabs mounted hidden so canvas/panel state stays live) */}
      {!isCollapsed &&
        docks.map((tab) => (
          <div
            key={tab.id}
            className={
              tab.id === activeDock.id
                ? 'flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden relative'
                : 'hidden'
            }
          >
            {renderDockContent(tab.id)}
          </div>
        ))}

      {/* 3-Way Drop Overlay */}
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
                Adicionar Nova Aba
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
