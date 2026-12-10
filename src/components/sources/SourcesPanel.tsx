/**
 * SourcesPanel Component - Kontrast Live Studio
 * Clean layer stack with unified Studio Carbon iconography, visibility, lock, grading shortcut, and live PowerPoint deck controller
 */

import React, { useState } from 'react';
import {
  Plus,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Sliders,
  Trash2,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Camera,
  Monitor,
  Music,
  Type,
  Globe,
  Film,
  Image as ImageIcon,
  Grid,
  Copy,
  Network,
  Presentation,
  Play,
  Pause,
  Maximize2,
  Settings2,
} from 'lucide-react';
import {
  MediaSourceConfig,
  PowerPointDeckConfig,
  SourceType,
  StudioSource,
} from '../../types';

interface SourcesPanelProps {
  sources: StudioSource[];
  selectedSourceId: string | null;
  editingBus?: 'preview' | 'program';
  editingSceneName?: string;
  onChangeEditingBus?: (bus: 'preview' | 'program') => void;
  onSelectSource: (sourceId: string | null) => void;
  onAddSourceClick: () => void;
  onToggleVisibility: (sourceId: string) => void;
  onToggleLock: (sourceId: string) => void;
  onDeleteSource: (sourceId: string) => void;
  onDuplicateSource: (sourceId: string) => void;
  onMoveUp: (sourceId: string) => void;
  onMoveDown: (sourceId: string) => void;
  onMoveToTop?: (sourceId: string) => void;
  onMoveToBottom?: (sourceId: string) => void;
  onReorderSource?: (draggedId: string, targetId: string) => void;
  onOpenColorGrading: (sourceId: string) => void;
  onOpenTransform?: (sourceId: string) => void;
  onEditSource?: (sourceId: string) => void;
  onUpdatePowerPointConfig?: (sourceId: string, updates: Partial<PowerPointDeckConfig>) => void;
  onUpdateMediaConfig?: (sourceId: string, updates: Partial<MediaSourceConfig>) => void;
}

export const SourcesPanel: React.FC<SourcesPanelProps> = ({
  sources,
  selectedSourceId,
  editingBus = 'preview',
  editingSceneName,
  onChangeEditingBus,
  onSelectSource,
  onAddSourceClick,
  onToggleVisibility,
  onToggleLock,
  onDeleteSource,
  onDuplicateSource,
  onMoveUp,
  onMoveDown,
  onMoveToTop,
  onMoveToBottom,
  onReorderSource,
  onOpenColorGrading,
  onOpenTransform,
  onEditSource,
  onUpdatePowerPointConfig,
  onUpdateMediaConfig,
}) => {
  const [contextMenu, setContextMenu] = useState<{
    sourceId: string;
    x: number;
    y: number;
  } | null>(null);
  const [draggedSourceId, setDraggedSourceId] = useState<string | null>(null);
  const [dragOverSourceId, setDragOverSourceId] = useState<string | null>(null);

  // Top-to-bottom layer stack: highest zIndex first (layer above overlaps layer below)
  const orderedSources = React.useMemo(() => {
    return [...sources].sort(
      (a, b) => (b.horizontalTransform?.zIndex ?? 0) - (a.horizontalTransform?.zIndex ?? 0)
    );
  }, [sources]);

  const getSourceIcon = (type: SourceType, isSelected: boolean) => {
    const cls = `w-3.5 h-3.5 ${isSelected ? 'text-sky-400' : 'text-slate-400'}`;
    switch (type) {
      case 'camera':
        return <Camera className={cls} />;
      case 'ndi':
        return <Network className={cls} />;
      case 'powerpoint':
        return (
          <Presentation
            className={`w-3.5 h-3.5 ${isSelected ? 'text-amber-400' : 'text-amber-400/80'}`}
          />
        );
      case 'screen':
      case 'window':
      case 'meeting_app':
        return <Monitor className={cls} />;
      case 'media_audio':
      case 'audio_input':
        return <Music className={cls} />;
      case 'text':
      case 'lower_third':
        return <Type className={cls} />;
      case 'browser':
        return <Globe className={cls} />;
      case 'image':
      case 'photos':
      case 'image_sequence':
        return <ImageIcon className={cls} />;
      case 'media_video':
      case 'video_playlist':
      case 'instant_replay':
        return <Film className={cls} />;
      case 'color_bars':
        return <Grid className={cls} />;
      case 'stream_srt':
      case 'rtmp_feed':
      case 'video_call':
      case 'aux_output':
        return <Network className={cls} />;
      default:
        return <Monitor className={cls} />;
    }
  };

  const stepSlide = (source: StudioSource, delta: number) => {
    if (!onUpdatePowerPointConfig || !source.powerpointConfig) return;
    const total = source.powerpointConfig.slides.length;
    if (total === 0) return;
    const nextIdx = (source.powerpointConfig.currentSlideIndex + delta + total) % total;
    onUpdatePowerPointConfig(source.id, { currentSlideIndex: nextIdx });
  };

  return (
    <div className="flex-1 flex flex-col bg-[#0e1219] min-h-0 select-none">
      {/* Slim Action Bar */}
      <div className="h-8 px-2 bg-[#0b0e14] border-b border-neutral-800/80 flex items-center justify-between gap-1.5 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          {onChangeEditingBus ? (
            <div className="flex items-center bg-[#080a0f] border border-neutral-800 rounded p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => onChangeEditingBus('preview')}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition-colors whitespace-nowrap ${
                  editingBus === 'preview'
                    ? 'bg-emerald-950/80 text-emerald-300'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
                title="Montar e editar fontes no Preview (PVW) antes da transição"
              >
                PVW
              </button>
              <button
                type="button"
                onClick={() => onChangeEditingBus('program')}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition-colors whitespace-nowrap ${
                  editingBus === 'program'
                    ? 'bg-rose-950/80 text-rose-300'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
                title="Editar fontes diretamente no Programa (PGM) ao vivo"
              >
                PGM
              </button>
            </div>
          ) : null}

          <span
            className={`text-[11px] font-mono tabular-nums truncate ${
              editingBus === 'preview' ? 'text-emerald-300/90' : 'text-rose-300/90'
            }`}
            title={editingSceneName}
          >
            {editingSceneName ? `${editingSceneName} (${sources.length})` : `${sources.length} camadas`}
          </span>
        </div>

        <button
          onClick={onAddSourceClick}
          className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#151b26] hover:bg-slate-800 text-slate-200 hover:text-sky-300 border border-neutral-700/80 text-[11px] font-medium transition-colors shrink-0 whitespace-nowrap"
          title="Adicionar Nova Fonte na Cena Selecionada"
        >
          <Plus className="w-3 h-3 text-sky-400" />
          <span>Adicionar Fonte</span>
        </button>
      </div>

      {/* Sources Stack (Top layer overlaps layers below) */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1 min-h-0">
        {orderedSources.length === 0 ? (
          <div className="h-32 flex flex-col items-center justify-center text-center p-4 text-slate-500 text-xs">
            <p>Nenhuma fonte nesta cena.</p>
            <button
              onClick={onAddSourceClick}
              className="mt-2 text-sky-400 hover:text-sky-300 hover:underline"
            >
              + Adicionar primeira fonte
            </button>
          </div>
        ) : (
          orderedSources.map((source, index) => {
            const isSelected = source.id === selectedSourceId;
            const isVisible = source.horizontalTransform.visible;
            const isLocked = source.horizontalTransform.locked;
            const hasGrading = source.colorGrading && source.colorGrading.enabled;
            const ppt = source.type === 'powerpoint' ? source.powerpointConfig : undefined;
            const isDragTarget = dragOverSourceId === source.id && draggedSourceId !== source.id;

            return (
              <div
                key={source.id}
                draggable={Boolean(onReorderSource)}
                onDragStart={() => setDraggedSourceId(source.id)}
                onDragOver={(e) => {
                  if (!onReorderSource || !draggedSourceId) return;
                  e.preventDefault();
                  setDragOverSourceId(source.id);
                }}
                onDragLeave={() => {
                  if (dragOverSourceId === source.id) setDragOverSourceId(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (onReorderSource && draggedSourceId && draggedSourceId !== source.id) {
                    onReorderSource(draggedSourceId, source.id);
                  }
                  setDraggedSourceId(null);
                  setDragOverSourceId(null);
                }}
                onDragEnd={() => {
                  setDraggedSourceId(null);
                  setDragOverSourceId(null);
                }}
                onClick={() => {
                  setContextMenu(null);
                  onSelectSource(source.id);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setContextMenu(null);
                  onSelectSource(source.id);
                  onEditSource?.(source.id);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  onSelectSource(source.id);
                  setContextMenu({ sourceId: source.id, x: e.clientX, y: e.clientY });
                }}
                title={
                  onEditSource
                    ? 'Duplo clique para abrir as opções desta fonte'
                    : undefined
                }
                className={`group flex items-center justify-between p-2 rounded-lg border cursor-pointer transition-colors ${
                  isDragTarget
                    ? 'bg-white/10 border-neutral-400'
                    : isSelected
                    ? 'bg-[#151b26] border-neutral-600'
                    : 'bg-[#0b0e14] border-neutral-800/80 hover:bg-[#131923] hover:border-neutral-700/80'
                }`}
              >
                {/* Source Icon + Name */}
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <div className="p-1.5 rounded bg-[#080a0f] border border-neutral-800 shrink-0">
                    {getSourceIcon(source.type, isSelected)}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p
                        className={`text-xs font-medium truncate ${
                          isSelected ? 'text-sky-300 font-semibold' : 'text-slate-200'
                        }`}
                      >
                        {source.name}
                      </p>
                      {!source.horizontalTransform.visible && source.verticalTransform.visible && (
                        <span
                          className="px-1 py-px rounded bg-emerald-950/70 border border-emerald-500/30 text-emerald-300 text-[9px] font-mono shrink-0"
                          title="Fonte ativa exclusivamente na tela vertical 9:16"
                        >
                          9:16
                        </span>
                      )}
                      {hasGrading && (
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0"
                          title="Cor ajustada"
                        />
                      )}
                    </div>
                    <p className="text-[10px] text-slate-500 truncate tabular-nums">
                      {ppt
                        ? `Slide ${ppt.currentSlideIndex + 1}/${ppt.slides.length} · ${ppt.fileName}`
                        : source.mediaConfig
                        ? `${
                            source.type === 'image'
                              ? 'Foto'
                              : source.type === 'media_video'
                              ? 'Vídeo'
                              : 'Áudio'
                          } · ${source.mediaConfig.fileName}`
                        : source.type === 'ndi'
                        ? `NDI Feed (${source.ndiConfig?.latencyMs ?? 14}ms)`
                        : source.type.replace('_', ' ')}
                    </p>
                  </div>
                </div>

                {/* Layer Controls */}
                <div
                  className="flex items-center gap-0.5 shrink-0"
                  onDoubleClick={(e) => e.stopPropagation()}
                >
                  {source.mediaConfig &&
                    (source.type === 'media_video' ||
                      source.type === 'video_playlist' ||
                      source.type === 'media_audio') &&
                    onUpdateMediaConfig && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateMediaConfig(source.id, {
                            isPlaying: !source.mediaConfig!.isPlaying,
                          });
                        }}
                        className={`p-1 rounded hover:bg-slate-800 ${
                          source.mediaConfig.isPlaying
                            ? 'text-emerald-400 hover:text-emerald-300'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                        title={source.mediaConfig.isPlaying ? 'Pausar Mídia' : 'Reproduzir Mídia'}
                      >
                        {source.mediaConfig.isPlaying ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}

                  {ppt && onUpdatePowerPointConfig && (
                    <>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          stepSlide(source, -1);
                        }}
                        className="p-1 text-amber-300/90 hover:text-amber-200 rounded hover:bg-slate-800"
                        title="Slide Anterior"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          stepSlide(source, 1);
                        }}
                        className="p-1 text-amber-300/90 hover:text-amber-200 rounded hover:bg-slate-800"
                        title="Próximo Slide"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}

                  {onOpenTransform && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenTransform(source.id);
                      }}
                      className="p-1 text-slate-400 hover:text-amber-300 rounded hover:bg-slate-800"
                      title="Editar transformação (Posição, Tamanho, Rotação, Recorte)"
                    >
                      <Maximize2 className="w-3 h-3" />
                    </button>
                  )}

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenColorGrading(source.id);
                    }}
                    className="p-1 text-slate-400 hover:text-sky-300 rounded hover:bg-slate-800"
                    title="Abrir Color Grading e Filtros"
                  >
                    <Sliders className="w-3 h-3" />
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onMoveUp(source.id);
                    }}
                    disabled={index === 0}
                    className="p-1 text-slate-500 hover:text-slate-200 disabled:opacity-30 rounded hover:bg-slate-800"
                    title="Subir camada (sobrepor camada abaixo)"
                  >
                    <ChevronUp className="w-3 h-3" />
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onMoveDown(source.id);
                    }}
                    disabled={index === orderedSources.length - 1}
                    className="p-1 text-slate-500 hover:text-slate-200 disabled:opacity-30 rounded hover:bg-slate-800"
                    title="Descer camada (ficar atrás da camada acima)"
                  >
                    <ChevronDown className="w-3 h-3" />
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleLock(source.id);
                    }}
                    className={`p-1 rounded hover:bg-slate-800 ${
                      isLocked ? 'text-sky-300' : 'text-slate-500 hover:text-slate-300'
                    }`}
                    title={isLocked ? 'Desbloquear Camada' : 'Bloquear Camada'}
                  >
                    {isLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleVisibility(source.id);
                    }}
                    className={`p-1 rounded hover:bg-slate-800 ${
                      isVisible ? 'text-slate-300' : 'text-slate-600'
                    }`}
                    title={isVisible ? 'Ocultar Fonte' : 'Exibir Fonte'}
                  >
                    {isVisible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicateSource(source.id);
                    }}
                    className="p-1 text-slate-500 hover:text-slate-200 rounded hover:bg-slate-800 opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Duplicar Fonte"
                  >
                    <Copy className="w-3 h-3" />
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteSource(source.id);
                    }}
                    className="p-1 text-slate-500 hover:text-rose-400 rounded hover:bg-slate-800 opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Excluir Fonte"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <div
          className="fixed inset-0 z-50"
          onClick={() => setContextMenu(null)}
          onContextMenu={(e) => {
            e.preventDefault();
            setContextMenu(null);
          }}
        >
          <div
            className="fixed w-52 bg-[#0e1219] border border-neutral-700/90 rounded-xl shadow-2xl py-1.5 text-xs text-slate-200"
            style={{
              left: Math.min(contextMenu.x, window.innerWidth - 220),
              top: Math.min(contextMenu.y, window.innerHeight - 220),
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {onEditSource && (
              <button
                type="button"
                onClick={() => {
                  const id = contextMenu.sourceId;
                  setContextMenu(null);
                  onEditSource(id);
                }}
                className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-sky-500/15 hover:text-sky-300 transition-colors"
              >
                <Settings2 className="w-3.5 h-3.5 text-sky-400" />
                <span>Opções do Input...</span>
              </button>
            )}
            {onOpenTransform && (
              <button
                type="button"
                onClick={() => {
                  const id = contextMenu.sourceId;
                  setContextMenu(null);
                  onOpenTransform(id);
                }}
                className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-sky-500/15 hover:text-sky-300 transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5 text-sky-400" />
                <span>Transformar...</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const id = contextMenu.sourceId;
                setContextMenu(null);
                onOpenColorGrading(id);
              }}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-sky-500/15 hover:text-sky-300 transition-colors"
            >
              <Sliders className="w-3.5 h-3.5 text-sky-400" />
              <span>Color Wheels &amp; 3D LUTs...</span>
            </button>
            <div className="my-1 border-t border-neutral-800" />
            <button
              type="button"
              onClick={() => {
                const id = contextMenu.sourceId;
                setContextMenu(null);
                onMoveUp(id);
              }}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-slate-800 transition-colors"
            >
              <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
              <span>Subir Camada</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const id = contextMenu.sourceId;
                setContextMenu(null);
                onMoveDown(id);
              }}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-slate-800 transition-colors"
            >
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              <span>Descer Camada</span>
            </button>
            {onMoveToTop && (
              <button
                type="button"
                onClick={() => {
                  const id = contextMenu.sourceId;
                  setContextMenu(null);
                  onMoveToTop(id);
                }}
                className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-slate-800 transition-colors"
              >
                <ChevronUp className="w-3.5 h-3.5 text-sky-400" />
                <span>Trazer para o Topo</span>
              </button>
            )}
            {onMoveToBottom && (
              <button
                type="button"
                onClick={() => {
                  const id = contextMenu.sourceId;
                  setContextMenu(null);
                  onMoveToBottom(id);
                }}
                className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-slate-800 transition-colors"
              >
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                <span>Enviar para o Fundo</span>
              </button>
            )}
            <div className="my-1 border-t border-neutral-800" />
            <button
              type="button"
              onClick={() => {
                const id = contextMenu.sourceId;
                setContextMenu(null);
                onDuplicateSource(id);
              }}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-slate-800 transition-colors"
            >
              <Copy className="w-3.5 h-3.5 text-slate-400" />
              <span>Duplicar</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const id = contextMenu.sourceId;
                setContextMenu(null);
                onDeleteSource(id);
              }}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-rose-300 hover:bg-rose-950/50 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-400" />
              <span>Excluir</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
