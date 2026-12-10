/**
 * TakeSwitcherColumn Component - Kontrast Live Studio
 * Center broadcast take/transition column positioned between Preview (PVW) and Program (PGM)
 * Includes: Live clock + stereo L/R audio bars, AUTO, CUT, 2x2 transition presets (Fade, Wipe, Stinger 1, Zoom),
 * FTB (Fade to Black), 2x2 Overlay slots (1-4), Audio Auto-Corte toggle, "... Mais" drawer, and horizontal T-Bar fader.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  EyeOff,
  Mic,
  MicOff,
  MoreHorizontal,
  Sparkles,
  Scissors,
  Sliders,
  X,
  Check,
  Radio,
  MessageSquare,
  Trophy,
  Newspaper,
  RotateCcw,
  Type,
} from 'lucide-react';
import {
  AudioChannel,
  LowerThirdItem,
  OverlayBindingTarget,
  OverlaySlotState,
  SlideDirection,
  StudioScene,
  TransitionEffectConfig,
  TransitionType,
  WipeDirection,
} from '../../types';
import { RangeSlider } from '../common/RangeSlider';

export interface OverlayOptionItem {
  key: string;
  label: string;
  category: 'Lower Third' | 'Broadcast';
  target: OverlayBindingTarget;
  isActive: boolean;
}

interface TakeSwitcherColumnProps {
  previewScene: StudioScene | null;
  activeScene: StudioScene | null;
  scenes: StudioScene[];
  audioChannels: AudioChannel[];
  transitionConfig: TransitionEffectConfig;
  onUpdateTransitionConfig: (config: TransitionEffectConfig) => void;
  onTransitionCut: () => void;
  onTransitionAuto: () => void;
  tBarValue: number;
  onTBarProgressChange: (progress: number) => void;
  isFadeToBlack: boolean;
  onToggleFadeToBlack: () => void;
  overlaySlots: OverlaySlotState[];
  overlayOptions: OverlayOptionItem[];
  onToggleOverlaySlot: (slot: 1 | 2 | 3 | 4) => void;
  onAssignOverlaySlot: (slot: 1 | 2 | 3 | 4, target: OverlayBindingTarget | null) => void;
  autoCutEnabled: boolean;
  onToggleAutoCut: () => void;
  autoCutThresholdDb: number;
  onChangeAutoCutThresholdDb: (db: number) => void;
  autoCutCooldownMs: number;
  onChangeAutoCutCooldownMs: (ms: number) => void;
  autoCutMapping: Record<string, string>;
  onChangeAutoCutMapping: (channelId: string, sceneId: string) => void;
  onOpenGallery: () => void;
  onOpenStingerSetup: () => void;
  lowerThirds?: LowerThirdItem[];
}

function formatDurationSeconds(ms: number): string {
  const sec = Math.max(0.05, ms / 1000);
  if (Number.isInteger(sec)) return `${sec} s`;
  const formatted = sec.toFixed(2).replace(/0$/, '').replace('.', ',');
  return `${formatted} s`;
}

function getTransitionDisplayLabel(type: TransitionType): string {
  switch (type) {
    case 'fade':
      return 'Fade';
    case 'wipe':
      return 'Wipe';
    case 'stinger':
      return 'Stinger 1';
    case 'zoom':
      return 'Zoom';
    case 'slide':
      return 'Slide';
    case 'cut':
      return 'Cut';
    default:
      return 'Fade';
  }
}

export const TakeSwitcherColumn: React.FC<TakeSwitcherColumnProps> = ({
  previewScene,
  activeScene,
  scenes,
  audioChannels,
  transitionConfig,
  onUpdateTransitionConfig,
  onTransitionCut,
  onTransitionAuto,
  tBarValue,
  onTBarProgressChange,
  isFadeToBlack,
  onToggleFadeToBlack,
  overlaySlots,
  overlayOptions,
  onToggleOverlaySlot,
  onAssignOverlaySlot,
  autoCutEnabled,
  onToggleAutoCut,
  autoCutThresholdDb,
  onChangeAutoCutThresholdDb,
  autoCutCooldownMs,
  onChangeAutoCutCooldownMs,
  autoCutMapping,
  onChangeAutoCutMapping,
  onOpenGallery,
  onOpenStingerSetup,
}) => {
  // Live wall clock HH:MM:SS
  const [clockStr, setClockStr] = useState<string>(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(
      2,
      '0'
    )}:${String(d.getSeconds()).padStart(2, '0')}`;
  });

  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setClockStr(
        `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(
          2,
          '0'
        )}:${String(d.getSeconds()).padStart(2, '0')}`
      );
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, []);

  // Remember per-preset durations for quick 2x2 cards
  const [presetDurations, setPresetDurations] = useState<{
    fade: number;
    wipe: number;
    stinger: number;
    zoom: number;
  }>({
    fade: transitionConfig.type === 'fade' ? transitionConfig.durationMs : 500,
    wipe: transitionConfig.type === 'wipe' ? transitionConfig.durationMs : 750,
    stinger: transitionConfig.type === 'stinger' ? transitionConfig.durationMs : 900,
    zoom: transitionConfig.type === 'zoom' ? transitionConfig.durationMs : 1000,
  });

  useEffect(() => {
    if (
      transitionConfig.type === 'fade' ||
      transitionConfig.type === 'wipe' ||
      transitionConfig.type === 'stinger' ||
      transitionConfig.type === 'zoom'
    ) {
      setPresetDurations((prev) =>
        prev[transitionConfig.type as 'fade' | 'wipe' | 'stinger' | 'zoom'] ===
        transitionConfig.durationMs
          ? prev
          : { ...prev, [transitionConfig.type]: transitionConfig.durationMs }
      );
    }
  }, [transitionConfig.type, transitionConfig.durationMs]);

  // Compute stereo L/R master levels matching MasterAudioPeakMeter
  const { pctL, pctR, isClipping } = useMemo(() => {
    const masterChannels = audioChannels.filter((c) => c.id.startsWith('master'));
    const sourceChannels = audioChannels.filter((c) => !c.id.startsWith('master'));
    const isMuted =
      masterChannels.length > 0 && masterChannels.every((m) => m.muted || m.volume <= 0.001);
    const activeGain = isMuted
      ? 0
      : masterChannels.length > 0
      ? Math.max(...masterChannels.map((m) => (m.muted ? 0 : m.volume)))
      : 1;
    const anySolo = sourceChannels.some((c) => c.solo);

    let sumSqL = 0;
    let sumSqR = 0;
    for (const ch of sourceChannels) {
      if (ch.muted || (anySolo && !ch.solo) || ch.volume <= 0.001) continue;
      const pan = Math.max(-1, Math.min(1, ch.pan || 0));
      const gainL = pan <= 0 ? 1 : 1 - pan * 0.85;
      const gainR = pan >= 0 ? 1 : 1 + pan * 0.85;
      sumSqL += ch.peakLevel * gainL * (ch.peakLevel * gainL);
      sumSqR += ch.peakLevel * gainR * (ch.peakLevel * gainR);
    }

    const directMasterPeak = isMuted
      ? 0
      : Math.max(0, ...masterChannels.map((m) => (m.muted ? 0 : m.peakLevel)));
    const peakL = isMuted
      ? 0
      : Math.min(1.05, Math.max(directMasterPeak, Math.sqrt(sumSqL) * activeGain));
    const peakR = isMuted
      ? 0
      : Math.min(1.05, Math.max(directMasterPeak, Math.sqrt(sumSqR) * activeGain));
    const clip =
      !isMuted &&
      (Math.max(peakL, peakR) >= 0.98 || masterChannels.some((m) => !m.muted && m.isClipping));

    return {
      pctL: Math.min(100, Math.max(0, peakL * 100)),
      pctR: Math.min(100, Math.max(0, peakR * 100)),
      isClipping: clip,
    };
  }, [audioChannels]);

  // Overlay slot selector popover & "... Mais" menu state
  const [editingOverlaySlot, setEditingOverlaySlot] = useState<1 | 2 | 3 | 4 | null>(null);
  const [isMoreOpen, setIsMoreOpen] = useState<boolean>(false);
  const columnRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!editingOverlaySlot && !isMoreOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (columnRef.current && !columnRef.current.contains(e.target as Node)) {
        setEditingOverlaySlot(null);
        setIsMoreOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [editingOverlaySlot, isMoreOpen]);

  // T-Bar Horizontal Hardware-Style Fader (rests right at 0%, scrubs left->100%, then flips left->right)
  const [faderRestSide, setFaderRestSide] = useState<'right' | 'left'>('right');
  const trackRef = useRef<HTMLDivElement | null>(null);
  const isDraggingTBarRef = useRef(false);

  const handlePct =
    faderRestSide === 'right'
      ? Math.max(0, Math.min(100, (1 - tBarValue) * 100))
      : Math.max(0, Math.min(100, tBarValue * 100));

  const updateTBarFromClientX = (clientX: number, commitOnEnd = false) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pad = 15;
    const usable = Math.max(1, rect.width - pad * 2);
    const rawPct = Math.max(0, Math.min(1, (clientX - (rect.left + pad)) / usable));
    const progress = faderRestSide === 'right' ? 1 - rawPct : rawPct;

    if (progress >= 0.985) {
      onTBarProgressChange(1);
      if (commitOnEnd || isDraggingTBarRef.current) {
        isDraggingTBarRef.current = false;
        setFaderRestSide((prev) => (prev === 'right' ? 'left' : 'right'));
      }
    } else {
      onTBarProgressChange(Math.max(0, Math.min(0.98, progress)));
    }
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!isDraggingTBarRef.current) return;
      updateTBarFromClientX(e.clientX, false);
    };
    const onUp = (e: PointerEvent) => {
      if (!isDraggingTBarRef.current) return;
      updateTBarFromClientX(e.clientX, true);
      isDraggingTBarRef.current = false;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  });

  const handleSelectTransitionPreset = (type: 'fade' | 'wipe' | 'stinger' | 'zoom') => {
    const nextDuration = presetDurations[type];
    onUpdateTransitionConfig({
      ...transitionConfig,
      type,
      durationMs: nextDuration,
    });
  };

  const getOverlayOptionIcon = (kind: OverlayBindingTarget['kind']) => {
    switch (kind) {
      case 'lower_third':
        return <Type className="w-3 h-3 text-amber-400 shrink-0" />;
      case 'chat':
        return <MessageSquare className="w-3 h-3 text-sky-400 shrink-0" />;
      case 'scoreboard':
        return <Trophy className="w-3 h-3 text-emerald-400 shrink-0" />;
      case 'ticker':
        return <Newspaper className="w-3 h-3 text-rose-400 shrink-0" />;
      case 'replay':
        return <RotateCcw className="w-3 h-3 text-violet-400 shrink-0" />;
    }
  };

  const nonMasterAudioChannels = audioChannels.filter((c) => !c.id.startsWith('master'));
  const previewTitle = previewScene?.name || 'Preview';
  const activeTransitionLabel = getTransitionDisplayLabel(transitionConfig.type);
  const activeDurationLabel = formatDurationSeconds(transitionConfig.durationMs);

  return (
    <div
      ref={columnRef}
      className="w-full h-full flex-1 min-w-0 min-h-0 overflow-y-auto flex flex-col justify-between bg-[#0e1219] p-2.5 gap-1.5 select-none relative"
    >
      {/* 1. Top Wall Clock & Stereo Audio Bars */}
      <div className="flex flex-col items-center gap-1.5 pb-0.5">
        <div
          className="text-[20px] xl:text-[22px] font-semibold tracking-wider font-mono tabular-nums text-slate-100 leading-none"
          title="Horário Local do Estúdio"
        >
          {clockStr}
        </div>
        <div className="w-full flex flex-col gap-[2px]" title="Medidor Master Estéreo (L / R)">
          <div className="w-full h-[4px] bg-[#07090e] rounded-full overflow-hidden border border-neutral-800/70">
            <div
              className={`h-full transition-all duration-75 rounded-full ${
                isClipping
                  ? 'bg-rose-500'
                  : 'bg-gradient-to-r from-emerald-500 via-sky-400 to-amber-400'
              }`}
              style={{ width: `${pctL}%` }}
            />
          </div>
          <div className="w-full h-[4px] bg-[#07090e] rounded-full overflow-hidden border border-neutral-800/70">
            <div
              className={`h-full transition-all duration-75 rounded-full ${
                isClipping
                  ? 'bg-rose-500'
                  : 'bg-gradient-to-r from-emerald-500 via-sky-400 to-amber-400'
              }`}
              style={{ width: `${pctR}%` }}
            />
          </div>
        </div>
      </div>

      {/* 2. Primary AUTO Button */}
      <button
        type="button"
        onClick={onTransitionAuto}
        className="w-full rounded-lg bg-sky-600 hover:bg-sky-500 active:scale-[0.99] border border-transparent text-white px-2.5 py-2 flex flex-col justify-between text-left transition-all shadow-sm cursor-pointer"
        title={`Executar transição ${activeTransitionLabel} (${activeDurationLabel}) do Preview para o Program (Enter)`}
      >
        <div className="w-full flex items-start justify-between gap-1">
          <span className="text-[15px] font-extrabold tracking-tight leading-none">AUTO</span>
          <span className="text-[9px] font-semibold opacity-80 leading-none">Enter</span>
        </div>
        <div className="mt-1.5 text-[10px] font-semibold truncate text-sky-100 leading-tight">
          {previewTitle} · {activeTransitionLabel}{' '}
          {transitionConfig.type !== 'cut' ? activeDurationLabel : ''}
        </div>
      </button>

      {/* 3. CUT Button */}
      <button
        type="button"
        onClick={onTransitionCut}
        className="w-full rounded-lg bg-[#151a22] hover:bg-[#1b222d] active:scale-[0.99] border border-neutral-700/80 hover:border-neutral-600 text-slate-100 px-2.5 py-1.5 flex flex-col justify-between text-left transition-all cursor-pointer"
        title="Corte seco imediato do Preview para o Program (Espaço)"
      >
        <div className="w-full flex items-start justify-between gap-1">
          <span className="text-[15px] font-extrabold tracking-tight leading-none">CUT</span>
          <span className="text-[9px] text-slate-400 font-medium leading-none">Espaço</span>
        </div>
        <div className="mt-1 text-[10px] text-slate-400 leading-tight">corte seco</div>
      </button>

      {/* 4. 2x2 Transition Presets (Fade, Wipe, Stinger 1, Zoom) */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => handleSelectTransitionPreset('fade')}
          className={`rounded-md px-2 py-1.5 border flex items-center justify-between text-[11px] transition-colors cursor-pointer ${
            transitionConfig.type === 'fade'
              ? 'bg-[#1a2230] border-neutral-600 text-sky-200 font-semibold'
              : 'bg-[#12161e] border-neutral-800/90 hover:border-neutral-700 text-slate-300'
          }`}
        >
          <span className="truncate">Fade</span>
          <span className="text-[10px] text-slate-400 font-mono tabular-nums ml-1 shrink-0">
            {formatDurationSeconds(
              transitionConfig.type === 'fade' ? transitionConfig.durationMs : presetDurations.fade
            )}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectTransitionPreset('wipe')}
          className={`rounded-md px-2 py-1.5 border flex items-center justify-between text-[11px] transition-colors cursor-pointer ${
            transitionConfig.type === 'wipe'
              ? 'bg-[#1a2230] border-neutral-600 text-sky-200 font-semibold'
              : 'bg-[#12161e] border-neutral-800/90 hover:border-neutral-700 text-slate-300'
          }`}
        >
          <span className="truncate">Wipe</span>
          <span className="text-[10px] text-slate-400 font-mono tabular-nums ml-1 shrink-0">
            {formatDurationSeconds(
              transitionConfig.type === 'wipe' ? transitionConfig.durationMs : presetDurations.wipe
            )}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectTransitionPreset('stinger')}
          onDoubleClick={onOpenStingerSetup}
          title="Selecionar Stinger 1 (clique duplo para configurar)"
          className={`rounded-md px-2 py-1.5 border flex items-center justify-between text-[11px] transition-colors cursor-pointer ${
            transitionConfig.type === 'stinger'
              ? 'bg-[#1a2230] border-neutral-600 text-sky-200 font-semibold'
              : 'bg-[#12161e] border-neutral-800/90 hover:border-neutral-700 text-slate-300'
          }`}
        >
          <span className="truncate">Stinger 1</span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectTransitionPreset('zoom')}
          className={`rounded-md px-2 py-1.5 border flex items-center justify-between text-[11px] transition-colors cursor-pointer ${
            transitionConfig.type === 'zoom'
              ? 'bg-[#1a2230] border-neutral-600 text-sky-200 font-semibold'
              : 'bg-[#12161e] border-neutral-800/90 hover:border-neutral-700 text-slate-300'
          }`}
        >
          <span className="truncate">Zoom</span>
          <span className="text-[10px] text-slate-400 font-mono tabular-nums ml-1 shrink-0">
            {formatDurationSeconds(
              transitionConfig.type === 'zoom' ? transitionConfig.durationMs : presetDurations.zoom
            )}
          </span>
        </button>
      </div>

      {/* 5. FTB (Fade To Black) Button */}
      <button
        type="button"
        onClick={onToggleFadeToBlack}
        className={`w-full rounded-md py-1.5 px-2 border flex items-center justify-center gap-1.5 text-xs font-bold tracking-wide transition-all cursor-pointer ${
          isFadeToBlack
            ? 'bg-rose-600 hover:bg-rose-500 border-rose-400 text-white shadow-[0_0_12px_rgba(244,63,94,0.45)]'
            : 'bg-[#12161e] hover:bg-[#191f2a] border-neutral-800/90 hover:border-neutral-700 text-slate-200'
        }`}
        title="Fade To Black (escurece suavemente a saída Program 16:9 e 9:16)"
      >
        <EyeOff className="w-3.5 h-3.5" />
        <span>{isFadeToBlack ? 'FTB ATIVO' : 'FTB'}</span>
      </button>

      {/* 6. 2x2 Overlay Slots (Overlay 1 .. 4) */}
      <div className="grid grid-cols-2 gap-1.5 relative">
        {overlaySlots.map((slotObj) => {
          const matchedOption = slotObj.target
            ? overlayOptions.find((opt) => {
                if (slotObj.target?.kind === 'lower_third' && opt.target.kind === 'lower_third') {
                  return opt.target.id === slotObj.target.id;
                }
                return opt.target.kind === slotObj.target?.kind;
              })
            : null;
          const isOnAir = Boolean(matchedOption?.isActive);
          const subtitle = slotObj.target
            ? isOnAir
              ? `NO AR · ${slotObj.target.label}`
              : slotObj.target.label
            : 'livre';

          return (
            <button
              key={slotObj.slot}
              type="button"
              onClick={() => {
                if (!slotObj.target) {
                  setEditingOverlaySlot((prev) => (prev === slotObj.slot ? null : slotObj.slot));
                  setIsMoreOpen(false);
                } else {
                  onToggleOverlaySlot(slotObj.slot);
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                setEditingOverlaySlot(slotObj.slot);
                setIsMoreOpen(false);
              }}
              title={
                slotObj.target
                  ? `Clique para ativar/desativar "${slotObj.target.label}" · Botão direito para trocar`
                  : `Clique para vincular um gráfico ao Overlay ${slotObj.slot}`
              }
              className={`rounded-md px-2 py-1 border text-left transition-colors cursor-pointer min-w-0 ${
                isOnAir
                  ? 'bg-amber-500/20 border-amber-400/80 text-amber-200'
                  : slotObj.target
                  ? 'bg-[#151b26] border-neutral-700 hover:border-neutral-500 text-slate-200'
                  : 'bg-[#11151c] border-neutral-800/90 hover:border-neutral-700 text-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold leading-tight truncate">
                  Overlay {slotObj.slot}
                </span>
                {isOnAir && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />}
              </div>
              <div
                className={`text-[9px] truncate leading-tight mt-0.5 ${
                  isOnAir ? 'text-amber-300 font-semibold' : 'text-slate-500'
                }`}
              >
                {subtitle}
              </div>
            </button>
          );
        })}

        {/* Overlay Assignment Popover */}
        {editingOverlaySlot !== null && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-full left-0 right-0 mb-1.5 z-40 bg-[#0b0e14] border border-neutral-700 rounded-lg shadow-2xl p-2 space-y-1.5"
          >
            <div className="flex items-center justify-between border-b border-neutral-800 pb-1">
              <span className="text-[10px] font-bold text-slate-200 uppercase tracking-wide">
                Vincular Overlay {editingOverlaySlot}
              </span>
              <button
                type="button"
                onClick={() => setEditingOverlaySlot(null)}
                className="text-slate-400 hover:text-white p-0.5"
              >
                <X className="w-3 h-3" />
              </button>
            </div>

            <div className="max-h-40 overflow-y-auto space-y-1 pr-0.5">
              {overlayOptions.map((opt) => {
                const currentTarget = overlaySlots.find((s) => s.slot === editingOverlaySlot)?.target;
                const isBoundHere =
                  currentTarget &&
                  currentTarget.kind === opt.target.kind &&
                  (currentTarget.kind !== 'lower_third' ||
                    (opt.target.kind === 'lower_third' && currentTarget.id === opt.target.id));

                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      onAssignOverlaySlot(editingOverlaySlot, opt.target);
                      setEditingOverlaySlot(null);
                    }}
                    className={`w-full px-2 py-1 rounded text-left text-[11px] flex items-center justify-between gap-1.5 transition-colors ${
                      isBoundHere
                        ? 'bg-sky-600/25 border border-sky-500/50 text-sky-200'
                        : 'bg-[#121720] hover:bg-slate-800 text-slate-300 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {getOverlayOptionIcon(opt.target.kind)}
                      <span className="truncate">{opt.label}</span>
                    </div>
                    {isBoundHere && <Check className="w-3 h-3 text-sky-400 shrink-0" />}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  onAssignOverlaySlot(editingOverlaySlot, null);
                  setEditingOverlaySlot(null);
                }}
                className="w-full px-2 py-1 rounded text-left text-[10px] text-slate-400 hover:text-rose-300 hover:bg-rose-950/30 transition-colors"
              >
                Deixar livre (limpar slot)
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 7. Bottom Row: Auto Corte + ... Mais */}
      <div className="flex items-center gap-1.5 relative">
        <button
          type="button"
          onClick={onToggleAutoCut}
          className={`flex-1 min-w-0 rounded-full border px-2 py-1 flex items-center gap-1.5 text-[10px] font-medium transition-colors cursor-pointer ${
            autoCutEnabled
              ? 'bg-emerald-950/80 border-emerald-500/70 text-emerald-300'
              : 'bg-[#11151c] hover:bg-[#171d27] border-neutral-800/90 text-slate-400 hover:text-slate-200'
          }`}
          title={
            autoCutEnabled
              ? 'Auto corte por áudio ativo — clique para desligar'
              : 'Ativar corte automático de cenas por áudio (podcast/mesa redonda)'
          }
        >
          {autoCutEnabled ? (
            <Mic className="w-3 h-3 text-emerald-400 shrink-0" />
          ) : (
            <MicOff className="w-3 h-3 text-slate-500 shrink-0" />
          )}
          <span className="truncate">
            {autoCutEnabled ? 'Auto corte ativo' : 'Auto corte desligado'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setIsMoreOpen((v) => !v);
            setEditingOverlaySlot(null);
          }}
          className={`shrink-0 rounded-full border px-2 py-1 flex items-center gap-1 text-[10px] font-semibold transition-colors cursor-pointer ${
            isMoreOpen
              ? 'bg-[#1a2230] border-neutral-600 text-sky-300'
              : 'bg-[#11151c] hover:bg-[#171d27] border-neutral-800/90 text-slate-200'
          }`}
          title="Mais opções de transição, duração, Galeria, Stinger e Auto Corte"
        >
          <MoreHorizontal className="w-3 h-3" />
          <span>Mais</span>
        </button>

        {/* "... Mais" Advanced Popover */}
        {isMoreOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-full right-0 mb-1.5 w-64 z-40 bg-[#0b0e14] border border-neutral-700 rounded-lg shadow-2xl p-2.5 space-y-2.5 text-[11px]"
          >
            <div className="flex items-center justify-between border-b border-neutral-800 pb-1.5">
              <div className="flex items-center gap-1.5 font-bold text-slate-100 text-[11px]">
                <Sliders className="w-3.5 h-3.5 text-sky-400" />
                <span>Transição & Auto Corte</span>
              </div>
              <button
                type="button"
                onClick={() => setIsMoreOpen(false)}
                className="text-slate-400 hover:text-white p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Duration & Quick Times */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>Duração da Transição</span>
                <span className="font-mono text-sky-300">{transitionConfig.durationMs} ms</span>
              </div>
              <div className="flex items-center gap-1">
                {[250, 500, 750, 1000, 1500].map((ms) => (
                  <button
                    key={ms}
                    type="button"
                    onClick={() =>
                      onUpdateTransitionConfig({ ...transitionConfig, durationMs: ms })
                    }
                    className={`flex-1 py-0.5 rounded text-[9px] font-mono border ${
                      transitionConfig.durationMs === ms
                        ? 'bg-sky-600/30 border-sky-500 text-sky-200'
                        : 'bg-[#121720] border-neutral-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {ms >= 1000 ? `${ms / 1000}s` : `${ms}`}
                  </button>
                ))}
              </div>
            </div>

            {/* Extra Transition Mode: Slide + Wipe/Slide Directions */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateTransitionConfig({ ...transitionConfig, type: 'slide' })
                }
                className={`px-2 py-1 rounded border text-[10px] font-medium ${
                  transitionConfig.type === 'slide'
                    ? 'bg-sky-600/25 border-sky-500 text-sky-200'
                    : 'bg-[#121720] border-neutral-800 text-slate-300 hover:border-neutral-700'
                }`}
              >
                Usar Slide
              </button>
              <select
                value={
                  transitionConfig.type === 'slide'
                    ? transitionConfig.slideDirection
                    : transitionConfig.wipeDirection
                }
                onChange={(e) => {
                  if (transitionConfig.type === 'slide') {
                    onUpdateTransitionConfig({
                      ...transitionConfig,
                      slideDirection: e.target.value as SlideDirection,
                    });
                  } else {
                    onUpdateTransitionConfig({
                      ...transitionConfig,
                      wipeDirection: e.target.value as WipeDirection,
                    });
                  }
                }}
                className="bg-[#121720] border border-neutral-800 rounded px-1.5 py-1 text-[10px] text-slate-200 focus:outline-none"
                title="Direção do Wipe / Slide"
              >
                {transitionConfig.type === 'slide' ? (
                  <>
                    <option value="left">Slide Esquerda</option>
                    <option value="right">Slide Direita</option>
                    <option value="up">Slide Cima</option>
                    <option value="down">Slide Baixo</option>
                  </>
                ) : (
                  <>
                    <option value="horizontal">Wipe Horiz.</option>
                    <option value="vertical">Wipe Vert.</option>
                    <option value="iris">Wipe Iris</option>
                    <option value="barn_door">Barn Door</option>
                  </>
                )}
              </select>
            </div>

            {/* Gallery & Stinger */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setIsMoreOpen(false);
                  onOpenGallery();
                }}
                className="flex items-center justify-center gap-1 px-2 py-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-slate-200 text-[10px] font-medium"
              >
                <Sparkles className="w-3 h-3 text-sky-400" />
                <span>Galeria</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsMoreOpen(false);
                  onOpenStingerSetup();
                }}
                className="flex items-center justify-center gap-1 px-2 py-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-slate-200 text-[10px] font-medium"
              >
                <Scissors className="w-3 h-3 text-sky-400" />
                <span>Stinger</span>
              </button>
            </div>

            {/* Auto Corte Audio Threshold & Scene Mapping */}
            <div className="border-t border-neutral-800 pt-2 space-y-1.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-slate-300 font-semibold flex items-center gap-1">
                  <Radio className="w-3 h-3 text-emerald-400" />
                  Auto Corte (Áudio)
                </span>
                <span className="font-mono text-emerald-300">{autoCutThresholdDb} dB</span>
              </div>
              <RangeSlider
                min={-48}
                max={-6}
                step={1}
                accent="emerald"
                value={autoCutThresholdDb}
                onChange={(e) => onChangeAutoCutThresholdDb(Number(e.target.value))}
                onReset={() => onChangeAutoCutThresholdDb(-28)}
                className="w-full cursor-pointer"
                title="Limiar de Auto Corte (Duplo clique para -28 dB)"
              />
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>Intervalo mínimo:</span>
                <select
                  value={autoCutCooldownMs}
                  onChange={(e) => onChangeAutoCutCooldownMs(Number(e.target.value))}
                  className="bg-[#121720] border border-neutral-800 rounded px-1.5 py-0.5 text-[10px] text-slate-200"
                >
                  <option value={1500}>1,5 s</option>
                  <option value={2500}>2,5 s</option>
                  <option value={4000}>4,0 s</option>
                  <option value={6000}>6,0 s</option>
                </select>
              </div>

              {nonMasterAudioChannels.length > 0 ? (
                <div className="max-h-24 overflow-y-auto space-y-1 pt-1">
                  {nonMasterAudioChannels.map((ch, idx) => (
                    <div key={ch.id} className="flex items-center justify-between gap-1 text-[10px]">
                      <span className="truncate text-slate-400 max-w-[95px]">{ch.name}</span>
                      <select
                        value={
                          autoCutMapping[ch.id] ||
                          scenes[idx % Math.max(1, scenes.length)]?.id ||
                          activeScene?.id ||
                          ''
                        }
                        onChange={(e) => onChangeAutoCutMapping(ch.id, e.target.value)}
                        className="flex-1 bg-[#121720] border border-neutral-800 rounded px-1 py-0.5 text-[10px] text-slate-200 truncate"
                      >
                        {scenes.map((sc) => (
                          <option key={sc.id} value={sc.id}>
                            {sc.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[9px] text-slate-500 leading-snug">
                  Adicione uma entrada de áudio/microfone para associar canais às cenas.
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 8. Bottom Horizontal T-Bar Physical Fader */}
      {(() => {
        const ratio = handlePct / 100;
        const capW = 30;
        const capCenterLeft = `calc(${capW / 2}px + (100% - ${capW}px) * ${ratio})`;
        const fillWidth =
          ratio <= 0.005
            ? '0px'
            : `calc(${capW / 2 - 1}px + (100% - ${capW}px) * ${ratio})`;

        return (
          <div
            ref={trackRef}
            onPointerDown={(e) => {
              e.preventDefault();
              isDraggingTBarRef.current = true;
              updateTBarFromClientX(e.clientX, false);
            }}
            onDoubleClick={() => {
              onTBarProgressChange(0);
            }}
            className="w-full h-5 flex items-center relative cursor-ew-resize select-none group"
            title={`T-Bar manual (${Math.round(tBarValue * 100)}%) — arraste para misturar PVW → PGM (duplo clique para zerar)`}
          >
            {/* Recessed Groove */}
            <div className="w-full h-[9px] rounded-full studio-fader-groove overflow-hidden relative pointer-events-none">
              <div
                className="absolute top-[1px] bottom-[1px] left-[1px] rounded-full studio-fader-fill-sky"
                style={{ width: fillWidth }}
              />
            </div>

            {/* Physical Frosted-Bevel Cap with 6 Knurled Grooves */}
            <div
              style={{ left: capCenterLeft }}
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[30px] h-[18px] rounded-full p-[2.5px] studio-fader-cap pointer-events-none z-10 transition-[filter] duration-75 group-hover:brightness-110"
            >
              <div className="w-full h-full rounded-full studio-fader-cap-core flex items-center justify-center gap-[2px]">
                <span className="w-[1.5px] h-[7px] rounded-full studio-fader-ridge-v" />
                <span className="w-[1.5px] h-[7px] rounded-full studio-fader-ridge-v" />
                <span className="w-[1.5px] h-[7px] rounded-full studio-fader-ridge-v" />
                <span className="w-[1.5px] h-[7px] rounded-full studio-fader-ridge-v" />
                <span className="w-[1.5px] h-[7px] rounded-full studio-fader-ridge-v" />
                <span className="w-[1.5px] h-[7px] rounded-full studio-fader-ridge-v" />
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
