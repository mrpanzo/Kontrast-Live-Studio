/**
 * TransitionGallery Component - Kontrast Live Studio
 * Visual gallery of broadcast transition effects (Fade, Slide, WIPE, Stinger, Cut)
 * Includes real-time 60fps animated thumbnail previews, custom duration controls,
 * wipe/slide direction selectors, and test triggers.
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Sliders,
  Play,
  RotateCcw,
  Check,
  Eye,
  Film,
  Layers,
  ArrowRight,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Circle,
  Columns,
  Flame,
  Zap,
  Clock,
} from 'lucide-react';
import {
  TransitionType,
  TransitionEffectConfig,
  WipeDirection,
  SlideDirection,
  StingerSourceMode,
  CustomStingerAsset,
} from '../../types';
import { broadcastCompositor } from '../../engine/compositor';
import { RangeSlider } from '../common/RangeSlider';
import { WebcamStingerCapture } from './WebcamStingerCapture';

interface TransitionGalleryProps {
  currentConfig: TransitionEffectConfig;
  onUpdateConfig: (config: TransitionEffectConfig) => void;
  onTriggerTransition?: (type: TransitionType) => void;
  onOpenStingerCustomizer?: () => void;
  onClose?: () => void;
}

interface TransitionCardItem {
  id: TransitionType;
  title: string;
  subtitle: string;
  description: string;
  category: 'Broadcast Standard' | 'Geometric' | 'Motion Graphics';
  icon: React.ReactNode;
}

const TRANSITION_ITEMS: TransitionCardItem[] = [
  {
    id: 'fade',
    title: 'Cross Dissolve (Fade)',
    subtitle: 'Smooth Luminance & Alpha Blend',
    description: 'Subtle TV-standard dissolve between outgoing and incoming scenes.',
    category: 'Broadcast Standard',
    icon: <Film className="w-4 h-4 text-sky-400" />,
  },
  {
    id: 'slide',
    title: 'Push / Slide',
    subtitle: 'Directional Spatial Push',
    description: 'Incoming scene displaces the outgoing scene across the selected axis.',
    category: 'Broadcast Standard',
    icon: <ArrowRight className="w-4 h-4 text-sky-400" />,
  },
  {
    id: 'wipe',
    title: 'WIPE (Geometric)',
    subtitle: 'Edge Dividing Mask',
    description: 'Crisp broadcast wipe pattern (Horizontal, Vertical, Iris Circle, or Barn Door).',
    category: 'Geometric',
    icon: <Columns className="w-4 h-4 text-cyan-400" />,
  },
  {
    id: 'stinger',
    title: 'Stinger Motion Graphic',
    subtitle: 'Broadcast Branded Overlay',
    description: 'Dynamic animated ribbon wipe with central insignia and automated cut-point.',
    category: 'Motion Graphics',
    icon: <Sparkles className="w-4 h-4 text-indigo-400" />,
  },
  {
    id: 'zoom',
    title: 'Zoom Crossfade',
    subtitle: 'Dynamic Scale & Dissolve',
    description: 'Smooth optical zoom push into incoming scene with cross-dissolve.',
    category: 'Broadcast Standard',
    icon: <Eye className="w-4 h-4 text-emerald-400" />,
  },
  {
    id: 'cut',
    title: 'Direct Hard Cut',
    subtitle: '0ms Instant Switch',
    description: 'Zero-latency direct switcher cut between camera and media feeds.',
    category: 'Broadcast Standard',
    icon: <Zap className="w-4 h-4 text-coolgrey-400" />,
  },
];

export const TransitionGallery: React.FC<TransitionGalleryProps> = ({
  currentConfig,
  onUpdateConfig,
  onTriggerTransition,
  onOpenStingerCustomizer,
  onClose,
}) => {
  const [selectedType, setSelectedType] = useState<TransitionType>(currentConfig.type);
  const [duration, setDuration] = useState<number>(currentConfig.durationMs);
  const [wipeDir, setWipeDir] = useState<WipeDirection>(currentConfig.wipeDirection);
  const [slideDir, setSlideDir] = useState<SlideDirection>(currentConfig.slideDirection);
  const [cutPoint, setCutPoint] = useState<number>(currentConfig.stingerCutPointPct);
  const [stingerMode, setStingerMode] = useState<StingerSourceMode>(
    currentConfig.stingerSourceMode || 'motion_graphic'
  );
  const [stingerClip, setStingerClip] = useState<CustomStingerAsset | null>(
    currentConfig.stingerCustomClip || null
  );
  const [easing, setEasing] = useState<'linear' | 'easeInOut' | 'easeOut'>(currentConfig.easing);

  // Animated preview time
  const [animProgress, setAnimProgress] = useState<number>(0);
  const previewCanvasRefs = useRef<{ [key: string]: HTMLCanvasElement | null }>({});

  // Preload custom stinger video/webcam asset when active
  useEffect(() => {
    if (
      (stingerMode === 'webcam_clip' || stingerMode === 'video_file') &&
      stingerClip?.dataUrl
    ) {
      broadcastCompositor.preloadStingerAsset(stingerClip.dataUrl);
    }
  }, [stingerMode, stingerClip]);

  // Real-time animation loop for gallery thumbnail previews
  useEffect(() => {
    let frameId: number;
    const startTime = performance.now();

    const loop = (now: number) => {
      const elapsed = (now - startTime) % 2400; // 2.4s cycle
      let p = elapsed / 1800;
      if (p > 1) p = 1; // pause at end for 600ms
      setAnimProgress(p);

      TRANSITION_ITEMS.forEach((item) => {
        const canvas = previewCanvasRefs.current[item.id];
        if (canvas) {
          broadcastCompositor.renderTransitionPreview(
            canvas,
            item.id,
            p,
            'horizontal',
            {
              wipeDirection: wipeDir,
              slideDirection: slideDir,
              stingerCutPointPct: cutPoint,
              stingerSourceMode: stingerMode,
              stingerCustomClip: stingerClip,
            }
          );
        }
      });

      frameId = requestAnimationFrame(loop);
    };

    frameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frameId);
  }, [wipeDir, slideDir, cutPoint, stingerMode, stingerClip]);

  const buildConfig = (overrides: Partial<TransitionEffectConfig> = {}): TransitionEffectConfig => ({
    ...currentConfig,
    type: selectedType,
    durationMs: duration,
    wipeDirection: wipeDir,
    slideDirection: slideDir,
    stingerColor: currentConfig.stingerColor || '#0284c7',
    stingerCutPointPct: cutPoint,
    stingerSourceMode: stingerMode,
    stingerCustomClip: stingerClip,
    softEdge: currentConfig.softEdge ?? 20,
    easing,
    ...overrides,
  });

  const handleApply = () => {
    onUpdateConfig(buildConfig());
  };

  const handleQuickDuration = (ms: number) => {
    setDuration(ms);
    onUpdateConfig(buildConfig({ durationMs: ms }));
  };

  return (
    <div className="flex-1 flex flex-col bg-[#0e1219] border border-neutral-800/80 rounded-lg overflow-hidden select-none">
      {/* Header */}
      <div className="h-10 px-4 bg-[#080a0f] border-b border-neutral-800/80 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-sky-400" />
          <h3 className="text-xs font-semibold text-slate-100 uppercase tracking-wider">
            Broadcast Transitions Gallery
          </h3>
          <span className="text-[10px] font-mono px-1.5 py-0.5 bg-[#0e1219] text-sky-300 border border-neutral-800 rounded">
            GPU Shader
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              handleApply();
              if (onTriggerTransition) onTriggerTransition(selectedType);
            }}
            className="flex items-center gap-1.5 px-3 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs transition-colors border border-sky-500"
          >
            <Play className="w-3 h-3 fill-current" />
            <span>Test Transition</span>
          </button>

          {onClose && (
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-200 text-xs px-2 py-1"
            >
              Close
            </button>
          )}
        </div>
      </div>

      {/* Main Body */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Left: Gallery of Transition Cards */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {TRANSITION_ITEMS.map((item) => {
              const isSelected = selectedType === item.id;

              return (
                <div
                  key={item.id}
                  onClick={() => {
                    setSelectedType(item.id);
                    onUpdateConfig(buildConfig({ type: item.id }));
                  }}
                  className={`group relative flex flex-col rounded-lg border p-3 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#151b26] border-sky-500/70'
                      : 'bg-[#0b0e14] border-neutral-800/80 hover:bg-[#131923] hover:border-neutral-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 rounded bg-[#080a0f] border border-neutral-800">
                        {item.icon}
                      </div>
                      <div>
                        <h4
                          className={`text-xs font-semibold leading-tight ${
                            isSelected ? 'text-sky-300' : 'text-slate-200'
                          }`}
                        >
                          {item.title}
                        </h4>
                        <span className="text-[10px] text-slate-500 font-mono block">
                          {item.subtitle}
                        </span>
                      </div>
                    </div>

                    {isSelected && (
                      <span className="w-2 h-2 rounded-full bg-sky-400" />
                    )}
                  </div>

                  <div className="relative aspect-video w-full rounded overflow-hidden bg-black border border-neutral-800/80 mb-2">
                    <canvas
                      ref={(el) => {
                        previewCanvasRefs.current[item.id] = el;
                      }}
                      width={320}
                      height={180}
                      className="w-full h-full object-cover block"
                    />

                    <div className="absolute bottom-1 left-2 right-2 h-1 bg-slate-900/80 rounded overflow-hidden">
                      <div
                        className="h-full bg-sky-400 transition-all duration-75"
                        style={{ width: `${animProgress * 100}%` }}
                      />
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-400 leading-snug">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Fine-Tuning & Duration Controls Inspector */}
        <div className="w-full lg:w-80 2xl:w-96 bg-[#0b0e14] border-t lg:border-t-0 lg:border-l border-neutral-800/80 p-4 flex flex-col justify-between overflow-y-auto shrink-0 space-y-4">
          <div className="space-y-4 text-xs">
            {/* Active Transition Banner */}
            <div className="bg-neutral-900 p-3 rounded-xl border border-neutral-800">
              <span className="text-[10px] font-mono text-neutral-500 uppercase block mb-1">
                Active Selection:
              </span>
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-sky-300 uppercase tracking-wider">
                  {selectedType}
                </span>
                <span className="font-mono text-neutral-300 text-xs font-semibold">
                  {duration} ms
                </span>
              </div>
            </div>

            {/* Custom Duration Controls */}
            <div className="bg-neutral-900 p-3 rounded-xl border border-neutral-800 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-sky-400" />
                  <span className="font-bold text-neutral-200 uppercase tracking-wider text-[11px]">
                    Transition Duration
                  </span>
                </div>
                <div className="flex items-center gap-1 font-mono text-neutral-200">
                  <input
                    type="number"
                    min={50}
                    max={3000}
                    step={25}
                    value={duration}
                    onChange={(e) => handleQuickDuration(Number(e.target.value))}
                    className="w-16 bg-neutral-950 border border-neutral-700 rounded px-1.5 py-0.5 text-center text-xs text-sky-300 font-bold outline-none"
                  />
                  <span className="text-[10px] text-neutral-500">ms</span>
                </div>
              </div>

              {/* Slider */}
              <RangeSlider
                min={50}
                max={2500}
                step={25}
                value={duration}
                onChange={(e) => handleQuickDuration(parseFloat(e.target.value))}
                onReset={() => handleQuickDuration(400)}
                className="w-full cursor-pointer"
                title="Transition Duration (Double-click to reset 400ms)"
              />

              {/* Quick Preset Buttons */}
              <div className="grid grid-cols-4 gap-1 pt-1 font-mono text-[10px]">
                {[150, 300, 500, 1000].map((ms) => (
                  <button
                    key={ms}
                    onClick={() => handleQuickDuration(ms)}
                    className={`py-1 rounded border text-center transition-colors ${
                      duration === ms
                        ? 'bg-sky-950 border-sky-500 text-sky-300 font-bold'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-neutral-200'
                    }`}
                  >
                    {ms}ms
                  </button>
                ))}
              </div>
            </div>

            {/* Contextual Modifier Controls depending on type */}
            {selectedType === 'wipe' && (
              <div className="bg-neutral-900 p-3 rounded-xl border border-neutral-800 space-y-2">
                <span className="font-bold text-neutral-200 uppercase tracking-wider text-[11px] block">
                  Wipe Geometry Pattern
                </span>
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  {(
                    [
                      { id: 'horizontal', label: 'Horizontal Left-Right' },
                      { id: 'vertical', label: 'Vertical Top-Down' },
                      { id: 'iris', label: 'Iris (Expanding Circle)' },
                      { id: 'barn_door', label: 'Barn Door (Center Split)' },
                    ] as const
                  ).map((w) => (
                    <button
                      key={w.id}
                      onClick={() => {
                        setWipeDir(w.id);
                        onUpdateConfig({ ...currentConfig, wipeDirection: w.id });
                      }}
                      className={`px-2.5 py-1.5 rounded-lg border text-left truncate transition-colors ${
                        wipeDir === w.id
                          ? 'bg-sky-950/70 border-sky-500 text-sky-300 font-semibold'
                          : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-neutral-200'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedType === 'slide' && (
              <div className="bg-neutral-900 p-3 rounded-xl border border-neutral-800 space-y-2">
                <span className="font-bold text-neutral-200 uppercase tracking-wider text-[11px] block">
                  Push Direction
                </span>
                <div className="grid grid-cols-4 gap-1 text-xs">
                  {(['left', 'right', 'up', 'down'] as const).map((dir) => (
                    <button
                      key={dir}
                      onClick={() => {
                        setSlideDir(dir);
                        onUpdateConfig({ ...currentConfig, slideDirection: dir });
                      }}
                      className={`py-1.5 rounded-lg border text-center uppercase font-mono text-[11px] transition-colors ${
                        slideDir === dir
                          ? 'bg-sky-950/70 border-sky-500 text-sky-300 font-semibold'
                          : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-neutral-200'
                      }`}
                    >
                      {dir}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedType === 'stinger' && (
              <div className="bg-neutral-900 p-3 rounded-xl border border-neutral-800 space-y-3">
                {onOpenStingerCustomizer && (
                  <button
                    type="button"
                    onClick={onOpenStingerCustomizer}
                    className="w-full py-2 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 border border-sky-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>Upload Video & Frame Cut Studio</span>
                  </button>
                )}

                <div className="space-y-1.5">
                  <span className="font-bold text-neutral-200 uppercase tracking-wider text-[11px] block">
                    Stinger Source Asset
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setStingerMode('motion_graphic');
                        onUpdateConfig(buildConfig({ stingerSourceMode: 'motion_graphic' }));
                      }}
                      className={`py-1.5 px-2 rounded-lg border text-center transition-colors whitespace-nowrap ${
                        stingerMode === 'motion_graphic'
                          ? 'bg-sky-950/70 border-sky-500 text-sky-300 font-semibold'
                          : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-neutral-200'
                      }`}
                    >
                      Motion Graphic
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStingerMode('webcam_clip');
                        onUpdateConfig(buildConfig({ stingerSourceMode: 'webcam_clip' }));
                      }}
                      className={`py-1.5 px-2 rounded-lg border text-center transition-colors whitespace-nowrap ${
                        stingerMode === 'webcam_clip'
                          ? 'bg-sky-950/70 border-sky-500 text-sky-300 font-semibold'
                          : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-neutral-200'
                      }`}
                    >
                      Webcam Clip
                    </button>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-neutral-800/80">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-neutral-200 uppercase tracking-wider text-[11px]">
                      Stinger Cut Point
                    </span>
                    <span className="font-mono tabular-nums text-sky-300">{cutPoint}%</span>
                  </div>
                  <RangeSlider
                    min={20}
                    max={80}
                    step={5}
                    value={cutPoint}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setCutPoint(val);
                      onUpdateConfig(buildConfig({ stingerCutPointPct: val }));
                    }}
                    onReset={() => {
                      setCutPoint(50);
                      onUpdateConfig(buildConfig({ stingerCutPointPct: 50 }));
                    }}
                    className="w-full cursor-pointer"
                    title="Stinger Cut Point (Double-click to reset 50%)"
                  />
                  <p className="text-[10px] text-neutral-500">
                    Exact frame percentage where Scene A switches to Scene B behind the stinger asset.
                  </p>
                </div>

                {stingerMode === 'webcam_clip' && (
                  <WebcamStingerCapture
                    clip={stingerClip}
                    cutPointPct={cutPoint}
                    onSaveClip={(asset, recommendedDurationMs) => {
                      setStingerClip(asset);
                      setStingerMode('webcam_clip');
                      setDuration(recommendedDurationMs);
                      broadcastCompositor.preloadStingerAsset(asset.dataUrl);
                      onUpdateConfig(
                        buildConfig({
                          type: 'stinger',
                          stingerSourceMode: 'webcam_clip',
                          stingerCustomClip: asset,
                          durationMs: recommendedDurationMs,
                        })
                      );
                    }}
                    onRemoveClip={() => {
                      setStingerClip(null);
                      setStingerMode('motion_graphic');
                      broadcastCompositor.preloadStingerAsset(null);
                      onUpdateConfig(
                        buildConfig({
                          stingerSourceMode: 'motion_graphic',
                          stingerCustomClip: null,
                        })
                      );
                    }}
                    onSyncDuration={(ms) => handleQuickDuration(ms)}
                  />
                )}
              </div>
            )}

            {/* Easing Curve */}
            <div className="bg-neutral-900 p-3 rounded-xl border border-neutral-800 space-y-2">
              <span className="font-bold text-neutral-200 uppercase tracking-wider text-[11px] block">
                Motion Easing Profile
              </span>
              <div className="grid grid-cols-3 gap-1 font-mono text-[11px]">
                {(['easeInOut', 'easeOut', 'linear'] as const).map((curve) => (
                  <button
                    key={curve}
                    onClick={() => {
                      setEasing(curve);
                      onUpdateConfig({ ...currentConfig, easing: curve });
                    }}
                    className={`py-1 rounded border text-center transition-colors ${
                      easing === curve
                        ? 'bg-sky-950/70 border-sky-500 text-sky-300 font-semibold'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-neutral-200'
                    }`}
                  >
                    {curve}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Action Footer */}
          <div className="pt-3 border-t border-neutral-800/80 flex items-center gap-2">
            <button
              onClick={handleApply}
              className="flex-1 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-sm shadow-sky-950/40 transition-all border border-sky-500 flex items-center justify-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Apply As Default</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
