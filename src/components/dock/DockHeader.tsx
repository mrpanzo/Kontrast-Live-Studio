/**
 * DockHeader Component - Kontrast Live Studio
 * Modular panel header with drag-and-drop dock relocation, ordering, minimize, pop-out float, and close controls
 */

import React, { useState } from 'react';
import {
  GripVertical,
  Minus,
  Plus,
  ExternalLink,
  Minimize2,
  X,
  ArrowLeft,
  ArrowRight,
  ArrowDown,
  ArrowUp,
  Monitor,
  Lock,
  MoreHorizontal,
  Columns2,
  Rows2,
} from 'lucide-react';
import { DockConfig, DockZone, ZoneDirection } from '../../types';

interface DockHeaderProps {
  dock: DockConfig;
  icon?: React.ReactNode;
  isUiLocked?: boolean;
  canMoveEarlier?: boolean;
  canMoveLater?: boolean;
  zoneDirection?: ZoneDirection;
  onToggleZoneDirection?: (zone: 'left' | 'center' | 'bottom' | 'right') => void;
  onMoveOrder?: (dockId: string, dir: -1 | 1) => void;
  onToggleCollapse: (dockId: string) => void;
  onToggleFloating: (dockId: string) => void;
  onMoveZone: (dockId: string, zone: DockZone) => void;
  onClose: (dockId: string) => void;
  onStartDragFloating?: (e: React.MouseEvent) => void;
  onDragStartDock?: (dockId: string, e: React.DragEvent) => void;
  onDragEndDock?: () => void;
}

export const DockHeader: React.FC<DockHeaderProps> = ({
  dock,
  icon,
  isUiLocked = false,
  canMoveEarlier = false,
  canMoveLater = false,
  zoneDirection,
  onToggleZoneDirection,
  onMoveOrder,
  onToggleCollapse,
  onToggleFloating,
  onMoveZone,
  onClose,
  onStartDragFloating,
  onDragStartDock,
  onDragEndDock,
}) => {
  const [showZoneMenu, setShowZoneMenu] = useState(false);
  const canDragDocked = !isUiLocked && !dock.isFloating;

  return (
    <div
      draggable={canDragDocked}
      onDragStart={(e) => {
        if (!canDragDocked) {
          e.preventDefault();
          return;
        }
        onDragStartDock?.(dock.id, e);
      }}
      onDragEnd={() => onDragEndDock?.()}
      onMouseDown={dock.isFloating && !isUiLocked ? onStartDragFloating : undefined}
      className={`h-8 px-3 bg-[#10151e] border-b border-neutral-800/90 flex items-center justify-between select-none shrink-0 ${
        isUiLocked
          ? 'cursor-default'
          : dock.isFloating
          ? 'cursor-grab active:cursor-grabbing'
          : 'cursor-grab active:cursor-grabbing hover:bg-[#131a25]'
      }`}
      title={
        isUiLocked
          ? 'Layout bloqueado (desbloqueie em Docks para mover painéis)'
          : dock.isFloating
          ? 'Arraste para mover a janela flutuante'
          : 'Arraste para mover este módulo para outra zona ou reordenar'
      }
    >
      {/* Left: Grip + Icon + Clean Title */}
      <div className="flex items-center gap-2 min-w-0">
        {isUiLocked ? (
          <Lock className="w-3 h-3 text-slate-600 shrink-0" />
        ) : (
          <GripVertical className="w-3 h-3 text-slate-500 shrink-0" />
        )}
        {icon && <span className="shrink-0">{icon}</span>}
        <span className="text-[11px] font-semibold text-slate-200 tracking-wide truncate">
          {dock.title}
        </span>
      </div>

      {/* Right: Modular Controls */}
      <div
        className="flex items-center gap-0.5 shrink-0"
        draggable={false}
        onDragStart={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {!isUiLocked && (
          <>
            {/* Quick Zone Relocation & Order Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowZoneMenu(!showZoneMenu)}
                className="p-1 rounded text-slate-500 hover:text-slate-200 hover:bg-slate-800/70 transition-colors"
                title="Mover ou Reordenar Módulo"
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
              </button>

              {showZoneMenu && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setShowZoneMenu(false)}
                  />
                  <div className="absolute right-0 top-7 z-50 w-48 bg-[#121722] border border-neutral-700/80 rounded-lg shadow-xl p-1 text-xs space-y-0.5">
                    <span className="text-[10px] font-mono text-slate-500 px-2 py-1 block">
                      Posição do módulo
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onMoveZone(dock.id, 'left');
                        setShowZoneMenu(false);
                      }}
                      className={`w-full flex items-center gap-2 px-2 py-1 rounded text-left ${
                        dock.zone === 'left' && !dock.isFloating
                          ? 'bg-slate-800 text-sky-400 font-medium'
                          : 'text-slate-300 hover:bg-slate-800/60'
                      }`}
                    >
                      <ArrowLeft className="w-3 h-3 text-slate-400" />
                      <span>Barra Esquerda</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onMoveZone(dock.id, 'center');
                        setShowZoneMenu(false);
                      }}
                      className={`w-full flex items-center gap-2 px-2 py-1 rounded text-left ${
                        dock.zone === 'center' && !dock.isFloating
                          ? 'bg-slate-800 text-sky-400 font-medium'
                          : 'text-slate-300 hover:bg-slate-800/60'
                      }`}
                    >
                      <Monitor className="w-3 h-3 text-slate-400" />
                      <span>Área Central</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onMoveZone(dock.id, 'bottom');
                        setShowZoneMenu(false);
                      }}
                      className={`w-full flex items-center gap-2 px-2 py-1 rounded text-left ${
                        dock.zone === 'bottom' && !dock.isFloating
                          ? 'bg-neutral-800 text-sky-400 font-medium'
                          : 'text-neutral-300 hover:bg-neutral-800/60'
                      }`}
                    >
                      <ArrowDown className="w-3 h-3 text-neutral-400" />
                      <span>Área Inferior</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onMoveZone(dock.id, 'right');
                        setShowZoneMenu(false);
                      }}
                      className={`w-full flex items-center gap-2 px-2 py-1 rounded text-left ${
                        dock.zone === 'right' && !dock.isFloating
                          ? 'bg-neutral-800 text-sky-400 font-medium'
                          : 'text-neutral-300 hover:bg-neutral-800/60'
                      }`}
                    >
                      <ArrowRight className="w-3 h-3 text-neutral-400" />
                      <span>Barra Direita</span>
                    </button>

                    {!dock.isFloating && onMoveOrder && (canMoveEarlier || canMoveLater) && (
                      <>
                        <div className="h-px bg-neutral-800 my-1" />
                        <span className="text-[10px] font-mono text-slate-500 px-2 py-0.5 block">
                          Ordem na zona
                        </span>
                        {canMoveEarlier && (
                          <button
                            type="button"
                            onClick={() => {
                              onMoveOrder(dock.id, -1);
                              setShowZoneMenu(false);
                            }}
                            className="w-full flex items-center gap-2 px-2 py-1 rounded text-left text-slate-300 hover:bg-slate-800/60"
                          >
                            <ArrowUp className="w-3 h-3 text-slate-400" />
                            <span>Mover Antes</span>
                          </button>
                        )}
                        {canMoveLater && (
                          <button
                            type="button"
                            onClick={() => {
                              onMoveOrder(dock.id, 1);
                              setShowZoneMenu(false);
                            }}
                            className="w-full flex items-center gap-2 px-2 py-1 rounded text-left text-slate-300 hover:bg-slate-800/60"
                          >
                            <ArrowDown className="w-3 h-3 text-slate-400" />
                            <span>Mover Depois</span>
                          </button>
                        )}
                      </>
                    )}

                    {!dock.isFloating &&
                      dock.zone !== 'floating' &&
                      onToggleZoneDirection && (
                        <>
                          <div className="h-px bg-neutral-800 my-1" />
                          <button
                            type="button"
                            onClick={() => {
                              if (dock.zone !== 'floating') {
                                onToggleZoneDirection(dock.zone);
                              }
                              setShowZoneMenu(false);
                            }}
                            className="w-full flex items-center gap-2 px-2 py-1 rounded text-left text-slate-300 hover:bg-slate-800/60"
                          >
                            {zoneDirection === 'horizontal' ? (
                              <>
                                <Rows2 className="w-3 h-3 text-sky-400" />
                                <span>Empilhar Zona (Vertical)</span>
                              </>
                            ) : (
                              <>
                                <Columns2 className="w-3 h-3 text-sky-400" />
                                <span>Lado a Lado (Horizontal)</span>
                              </>
                            )}
                          </button>
                        </>
                      )}

                    <div className="h-px bg-neutral-800 my-1" />
                    <button
                      type="button"
                      onClick={() => {
                        onToggleFloating(dock.id);
                        setShowZoneMenu(false);
                      }}
                      className="w-full flex items-center gap-2 px-2 py-1 rounded text-left text-neutral-300 hover:bg-neutral-800/60"
                    >
                      {dock.isFloating ? (
                        <>
                          <Minimize2 className="w-3 h-3 text-cyan-400" />
                          <span>Acoplar ao Layout</span>
                        </>
                      ) : (
                        <>
                          <ExternalLink className="w-3 h-3 text-cyan-400" />
                          <span>Janela Flutuante</span>
                        </>
                      )}
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Pop-out / Floating Toggle */}
            <button
              type="button"
              onClick={() => onToggleFloating(dock.id)}
              className="p-1 rounded text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800 transition-colors"
              title={dock.isFloating ? 'Acoplar ao Layout' : 'Desacoplar para Janela Flutuante'}
            >
              {dock.isFloating ? (
                <Minimize2 className="w-3 h-3" />
              ) : (
                <ExternalLink className="w-3 h-3" />
              )}
            </button>
          </>
        )}

        {/* Collapse Toggle */}
        {!dock.isFloating && (
          <button
            type="button"
            onClick={() => onToggleCollapse(dock.id)}
            className="p-1 rounded text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800 transition-colors"
            title={dock.isCollapsed ? 'Expandir Painel' : 'Recolher Painel'}
          >
            {dock.isCollapsed ? (
              <Plus className="w-3 h-3" />
            ) : (
              <Minus className="w-3 h-3" />
            )}
          </button>
        )}

        {/* Close Dock (always available for floating windows, even when layout is locked) */}
        {(dock.isFloating || !isUiLocked) && (
          <button
            type="button"
            onClick={() => onClose(dock.id)}
            className="p-1 rounded text-slate-300 hover:text-white hover:bg-rose-600/80 transition-colors"
            title="Fechar janela"
            aria-label="Fechar janela"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
