/**
 * LiveInputsPanel - Real-Time Multiview Scene Thumbnail Switcher
 * Renders real-time 16:9 canvas previews of every studio scene (with full layer hierarchy,
 * transforms, color grading & LUTs), PGM/PVW tally borders, and instant CUT / AUTO transitions.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Zap,
  ArrowRightLeft,
  Film,
  Copy,
  Eye,
  Layers,
  ZoomIn,
} from 'lucide-react';
import { StudioScene } from '../../types';
import { broadcastCompositor } from '../../engine/compositor';
import { RangeSlider } from '../common/RangeSlider';

interface LiveInputsPanelProps {
  scenes: StudioScene[];
  activeSceneId: string;
  previewSceneId?: string | null;
  hasStagedPreview?: boolean;
  stagedPreviewScene?: StudioScene | null;
  onSelectScene: (sceneId: string) => void;
  onCutScene: (sceneId: string) => void;
  onAutoTransitionScene: (sceneId: string) => void;
  onCreateScene: () => void;
  onDuplicateScene: (sceneId: string) => void;
}

type SceneScope = 'all' | 'live_pvw';
type ThumbnailClickTarget = 'pvw' | 'pgm_cut' | 'pgm_auto';

const DEFAULT_THUMB_SIZE = 200;
const MIN_THUMB_SIZE = 120;
const MAX_THUMB_SIZE = 340;
const THUMB_SIZE_STEP = 20;

const THUMB_GRID_CLASSES: Record<number, string> = {
  120: 'grid-cols-[repeat(auto-fill,minmax(min(100%,120px),1fr))]',
  140: 'grid-cols-[repeat(auto-fill,minmax(min(100%,140px),1fr))]',
  160: 'grid-cols-[repeat(auto-fill,minmax(min(100%,160px),1fr))]',
  180: 'grid-cols-[repeat(auto-fill,minmax(min(100%,180px),1fr))]',
  200: 'grid-cols-[repeat(auto-fill,minmax(min(100%,200px),1fr))]',
  220: 'grid-cols-[repeat(auto-fill,minmax(min(100%,220px),1fr))]',
  240: 'grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))]',
  260: 'grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))]',
  280: 'grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))]',
  300: 'grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))]',
  320: 'grid-cols-[repeat(auto-fill,minmax(min(100%,320px),1fr))]',
  340: 'grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))]',
};

const normalizeThumbSize = (raw: number): number => {
  if (!Number.isFinite(raw)) return DEFAULT_THUMB_SIZE;
  const clamped = Math.min(MAX_THUMB_SIZE, Math.max(MIN_THUMB_SIZE, raw));
  return Math.round(clamped / THUMB_SIZE_STEP) * THUMB_SIZE_STEP;
};

export const LiveInputsPanel: React.FC<LiveInputsPanelProps> = ({
  scenes,
  activeSceneId,
  previewSceneId = null,
  hasStagedPreview = false,
  stagedPreviewScene = null,
  onSelectScene,
  onCutScene,
  onAutoTransitionScene,
  onCreateScene,
  onDuplicateScene,
}) => {
  const [scope, setScope] = useState<SceneScope>('all');
  const [clickTarget, setClickTarget] = useState<ThumbnailClickTarget>(() => {
    try {
      const saved = localStorage.getItem('kontrast_multiview_click_target');
      if (saved === 'pvw' || saved === 'pgm_cut' || saved === 'pgm_auto') {
        return saved;
      }
    } catch {}
    return 'pvw';
  });

  const [thumbSize, setThumbSize] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('kontrast_multiview_thumb_size'));
      if (Number.isFinite(saved) && saved >= MIN_THUMB_SIZE && saved <= MAX_THUMB_SIZE) {
        return normalizeThumbSize(saved);
      }
    } catch {}
    return DEFAULT_THUMB_SIZE;
  });

  useEffect(() => {
    try {
      localStorage.setItem('kontrast_multiview_click_target', clickTarget);
    } catch {}
  }, [clickTarget]);

  useEffect(() => {
    try {
      localStorage.setItem('kontrast_multiview_thumb_size', String(thumbSize));
    } catch {}
  }, [thumbSize]);

  const handleThumbnailClick = (sceneId: string) => {
    if (clickTarget === 'pgm_cut') {
      onCutScene(sceneId);
    } else if (clickTarget === 'pgm_auto') {
      onAutoTransitionScene(sceneId);
    } else {
      onSelectScene(sceneId);
    }
  };

  const canvasRefs = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const visibleScenesRef = useRef<StudioScene[]>([]);

  const activeSceneIndex = useMemo(
    () => scenes.findIndex((s) => s.id === activeSceneId),
    [scenes, activeSceneId]
  );

  const effectivePreviewSceneId = useMemo(() => {
    if (previewSceneId && scenes.some((s) => s.id === previewSceneId)) {
      return previewSceneId;
    }
    if (scenes.length <= 1 || activeSceneIndex < 0) return activeSceneId;
    return scenes[(activeSceneIndex + 1) % scenes.length]?.id ?? activeSceneId;
  }, [scenes, activeSceneIndex, previewSceneId, activeSceneId]);

  const indexedScenes = useMemo(
    () =>
      scenes.map((scene, index) => {
        const displayScene =
          hasStagedPreview && stagedPreviewScene && scene.id === stagedPreviewScene.id
            ? stagedPreviewScene
            : scene;
        return {
          sceneNumber: index + 1,
          scene: displayScene,
        };
      }),
    [scenes, hasStagedPreview, stagedPreviewScene]
  );

  const filteredScenes = useMemo(() => {
    if (scope === 'live_pvw') {
      return indexedScenes.filter(
        ({ scene }) =>
          scene.id === activeSceneId || scene.id === effectivePreviewSceneId
      );
    }
    return indexedScenes;
  }, [indexedScenes, scope, activeSceneId, effectivePreviewSceneId]);

  visibleScenesRef.current = filteredScenes.map((entry) => entry.scene);

  // Throttled 15 FPS live scene thumbnail rendering loop
  useEffect(() => {
    let rafId = 0;
    let lastDrawTime = 0;
    const frameIntervalMs = 66; // ~15 FPS for smooth multiview scene previews without CPU contention

    const renderLoop = (now: number) => {
      if (now - lastDrawTime >= frameIntervalMs) {
        lastDrawTime = now;
        const currentScenes = visibleScenesRef.current;
        for (let i = 0; i < currentScenes.length; i++) {
          const sc = currentScenes[i];
          const canvas = canvasRefs.current.get(sc.id);
          if (canvas) {
            broadcastCompositor.renderSceneThumbnail(canvas, sc);
          }
        }
      }
      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const setCanvasRef = (sceneId: string) => (el: HTMLCanvasElement | null) => {
    if (el) {
      canvasRefs.current.set(sceneId, el);
      const targetScene = visibleScenesRef.current.find((sc) => sc.id === sceneId);
      if (targetScene) {
        broadcastCompositor.renderSceneThumbnail(el, targetScene);
      }
    } else {
      canvasRefs.current.delete(sceneId);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#0e1219] text-slate-100 overflow-hidden select-none">
      {/* Toolbar */}
      <div className="h-9 px-3 border-b border-neutral-800/80 bg-[#0b0e14] flex items-center justify-between gap-2 shrink-0 overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          {/* Scope Toggle */}
          <div className="flex items-center bg-[#080a0f] border border-neutral-800/80 rounded-md p-0.5">
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                scope === 'all'
                  ? 'bg-[#151b26] text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Todas as Cenas
            </button>
            <button
              type="button"
              onClick={() => setScope('live_pvw')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                scope === 'live_pvw'
                  ? 'bg-[#151b26] text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              No Ar / Preview
            </button>
          </div>

          {/* Click Target Toggle: PVW (default) or Direct PGM */}
          <div
            className="flex items-center bg-[#080a0f] border border-neutral-800/80 rounded-md p-0.5 gap-0.5"
            title="Define para qual barramento a cena vai ao clicar na miniatura"
          >
            <span className="px-1.5 text-[10px] font-mono text-slate-500 whitespace-nowrap">
              Ao clicar:
            </span>
            <button
              type="button"
              onClick={() => setClickTarget('pvw')}
              className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                clickTarget === 'pvw'
                  ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
              title="Padrão: clicar na miniatura carrega a cena no Preview (PVW)"
            >
              PVW
            </button>
            <button
              type="button"
              onClick={() => setClickTarget('pgm_cut')}
              className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                clickTarget === 'pgm_cut'
                  ? 'bg-rose-950/80 text-rose-300 border border-rose-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
              title="Carregar cena clicada diretamente no Program (PGM) via corte seco (CUT)"
            >
              PGM (Cut)
            </button>
            <button
              type="button"
              onClick={() => setClickTarget('pgm_auto')}
              className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                clickTarget === 'pgm_auto'
                  ? 'bg-[#1a2230] text-sky-300 border border-neutral-600'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
              title="Carregar cena clicada diretamente no Program (PGM) via transição automática (AUTO)"
            >
              PGM (Auto)
            </button>
          </div>
        </div>

        {/* Right Size Slider + Telemetry + New Scene */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div
            className="flex items-center gap-1.5 bg-[#080a0f] border border-neutral-800/80 rounded-md px-2 py-0.5 shrink-0"
            title="Arraste para aumentar ou reduzir o tamanho das miniaturas (duplo clique para restaurar 200px)"
          >
            <ZoomIn className="w-3 h-3 text-slate-400 shrink-0" />
            <RangeSlider
              min={MIN_THUMB_SIZE}
              max={MAX_THUMB_SIZE}
              step={THUMB_SIZE_STEP}
              value={thumbSize}
              size="sm"
              accent="sky"
              className="w-20 sm:w-24"
              aria-label="Tamanho das miniaturas das cenas"
              title={`Tamanho da miniatura: ${thumbSize}px (duplo clique para restaurar ${DEFAULT_THUMB_SIZE}px)`}
              onChange={(e) => setThumbSize(normalizeThumbSize(Number(e.target.value)))}
              onReset={() => setThumbSize(DEFAULT_THUMB_SIZE)}
            />
            <span className="text-[10px] font-mono tabular-nums text-slate-400 w-9 text-right shrink-0">
              {thumbSize}px
            </span>
          </div>

          <div className="hidden md:flex items-center gap-2 text-[11px] font-mono tabular-nums text-slate-400">
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
              PGM
            </span>
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              PVW
            </span>
            <span className="text-slate-700">|</span>
            <span>
              {filteredScenes.length} {filteredScenes.length === 1 ? 'cena' : 'cenas'} · 15fps
            </span>
          </div>

          <button
            type="button"
            onClick={onCreateScene}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3 h-3" />
            <span>Nova Cena</span>
          </button>
        </div>
      </div>

      {/* Live Scene Thumbnails Grid */}
      <div className="flex-1 overflow-y-auto p-2.5">
        {filteredScenes.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 border border-dashed border-neutral-800 rounded-lg bg-[#0b0e14]/60">
            <Film className="w-8 h-8 text-slate-600 mb-2" />
            <p className="text-xs font-semibold text-slate-300">
              Nenhuma cena disponível neste filtro
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Alterne para Todas as Cenas ou crie uma nova cena para visualização ao vivo.
            </p>
            <button
              type="button"
              onClick={onCreateScene}
              className="mt-3 flex items-center gap-1.5 px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nova Cena</span>
            </button>
          </div>
        ) : (
          <div
            className={`grid ${
              THUMB_GRID_CLASSES[thumbSize] ?? THUMB_GRID_CLASSES[DEFAULT_THUMB_SIZE]
            } gap-3`}
          >
            {filteredScenes.map(({ sceneNumber, scene }) => {
              const isProgram = scene.id === activeSceneId;
              const isPreview = scene.id === effectivePreviewSceneId;
              const isStaged = hasStagedPreview && stagedPreviewScene?.id === scene.id;
              const visibleLayerCount = scene.sources.filter(
                (src) => src.horizontalTransform.visible
              ).length;

              const cardBorderClass =
                isProgram && isPreview
                  ? 'border-amber-500 ring-1 ring-amber-500/40 bg-[#17130c]'
                  : isProgram
                  ? 'border-rose-500 ring-1 ring-rose-500/40 bg-[#140c10]'
                  : isPreview
                  ? 'border-emerald-500/85 ring-1 ring-emerald-500/25 bg-[#0b1512]'
                  : 'border-neutral-800 hover:border-neutral-700 bg-[#0b0e14]';

              const tallyLabel =
                isProgram && isPreview
                  ? 'PGM/PVW'
                  : isProgram
                  ? 'PGM'
                  : isPreview
                  ? 'PVW'
                  : 'ESPERA';

              const tallyColorClass =
                isProgram && isPreview
                  ? 'text-amber-400'
                  : isProgram
                  ? 'text-rose-400'
                  : isPreview
                  ? 'text-emerald-400'
                  : 'text-slate-500';

              return (
                <div
                  key={scene.id}
                  className={`@container flex flex-col aspect-square rounded-lg border overflow-hidden transition-colors ${cardBorderClass}`}
                >
                  {/* Card Header: Scene # + Name + Tally */}
                  <div className="px-2 py-1 flex items-center justify-between gap-1.5 border-b border-neutral-800/70 bg-[#090c11] shrink-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[10px] font-mono tabular-nums font-bold text-slate-400 shrink-0">
                        #{String(sceneNumber).padStart(2, '0')}
                      </span>
                      <span
                        className="text-[11px] font-semibold text-slate-100 truncate"
                        title={scene.name}
                      >
                        {scene.name}
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-mono font-bold tracking-wider shrink-0 ${tallyColorClass}`}
                    >
                      {tallyLabel}
                    </span>
                  </div>

                  {/* Live Scene Canvas Preview inside Square Thumbnail */}
                  <div
                    onClick={() => handleThumbnailClick(scene.id)}
                    className="relative flex-1 min-h-0 bg-[#07090e] cursor-pointer overflow-hidden flex items-center justify-center group"
                    title={
                      clickTarget === 'pgm_cut'
                        ? 'Clique para enviar esta cena diretamente ao Program (PGM) via Cut'
                        : clickTarget === 'pgm_auto'
                        ? 'Clique para enviar esta cena diretamente ao Program (PGM) via Auto'
                        : 'Clique para carregar esta cena no Preview (PVW) — use CUT ou AUTO para enviar ao PGM'
                    }
                  >
                    <canvas
                      ref={setCanvasRef(scene.id)}
                      width={384}
                      height={216}
                      className="w-full h-full object-contain block"
                    />

                    {/* Bottom Overlay Tag: Layer Count + Staged PVW indicator */}
                    <div className="absolute bottom-1 left-1 right-1 flex items-center justify-between gap-1 pointer-events-none">
                      <span className="hidden @[155px]:flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#080a0f]/85 border border-neutral-800/80 text-[9px] font-mono text-slate-200 truncate">
                        <Layers className="w-2.5 h-2.5 text-sky-400 shrink-0" />
                        <span>
                          {visibleLayerCount}/{scene.sources.length}{' '}
                          {scene.sources.length === 1 ? 'camada' : 'camadas'}
                        </span>
                      </span>
                      {isStaged && (
                        <span className="px-1 py-0.5 rounded bg-amber-950/90 border border-amber-500/60 text-[9px] font-mono font-semibold text-amber-300 shrink-0">
                          EDIT PVW
                        </span>
                      )}
                    </div>

                    {/* Empty Scene Marker */}
                    {scene.sources.length === 0 && (
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <span className="px-2 py-0.5 rounded bg-[#080a0f]/90 border border-neutral-700 text-[10px] font-mono font-semibold text-slate-400">
                          CENA VAZIA
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Card Footer Controls */}
                  <div className="px-1.5 py-1 flex items-center justify-between gap-1 border-t border-neutral-800/70 bg-[#090c11] shrink-0">
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onCutScene(scene.id)}
                        className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors whitespace-nowrap shrink-0 ${
                          isProgram && !isStaged
                            ? 'bg-rose-600 border-rose-500 text-white'
                            : 'bg-[#151b26] hover:bg-rose-600 border-neutral-700/80 hover:border-rose-500 text-rose-300 hover:text-white'
                        }`}
                        title="Corte direto (CUT) desta cena para o Program (PGM)"
                      >
                        <Zap className="w-2.5 h-2.5" />
                        <span>CUT</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onAutoTransitionScene(scene.id)}
                        className="flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#151b26] hover:bg-sky-600 border border-neutral-700/80 hover:border-transparent text-sky-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
                        title="Executar transição automática (AUTO) desta cena para o Program (PGM)"
                      >
                        <ArrowRightLeft className="w-2.5 h-2.5" />
                        <span>AUTO</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSelectScene(scene.id)}
                        className={`p-1 rounded transition-colors ${
                          isPreview
                            ? 'text-emerald-400 bg-emerald-950/50'
                            : 'text-slate-400 hover:text-emerald-300 hover:bg-slate-800'
                        }`}
                        title="Carregar esta cena no Preview (PVW)"
                      >
                        <Eye className="w-3 h-3" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDuplicateScene(scene.id)}
                        className="p-1 rounded text-slate-400 hover:text-sky-300 hover:bg-slate-800 transition-colors"
                        title="Duplicar cena"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Add Scene Card Tile */}
            <button
              type="button"
              onClick={onCreateScene}
              className="flex flex-col items-center justify-center aspect-square rounded-lg border border-dashed border-neutral-700/80 hover:border-neutral-500 bg-[#0b0e14]/50 hover:bg-[#111724] text-slate-400 hover:text-slate-200 transition-colors p-3 gap-1.5"
            >
              <Plus className="w-5 h-5" />
              <span className="text-[11px] font-semibold">Nova Cena</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
