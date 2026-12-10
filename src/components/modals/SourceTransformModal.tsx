/**
 * SourceTransformModal Component - Kontrast Live Studio
 * Precision source transformation editor ("Editar transformação de '...'")
 * supporting Position, Rotation, Size, Alignment, Bounding Box, and 4-side Cropping
 * independently for 16:9 Horizontal and 9:16 Vertical pipelines.
 */

import React, { useEffect, useState } from 'react';
import {
  X,
  ChevronUp,
  ChevronDown,
  Lock,
  PanelTop,
  PanelBottom,
  Maximize2,
  AlignCenter,
  Wand2,
  RotateCcw,
} from 'lucide-react';
import {
  AspectRatioFormat,
  BoundingBoxType,
  MediaSourceConfig,
  SourceTransform,
  StudioSource,
  TransformAlignment,
  VisualFiltersSettings,
} from '../../types';
import { CHROMA_KEY_COLOR_PRESETS } from '../../engine/gpuColorGrader';
import { RangeSlider } from '../common/RangeSlider';

interface SourceTransformModalProps {
  isOpen: boolean;
  source: StudioSource | null;
  initialFormat?: AspectRatioFormat;
  onClose: () => void;
  onUpdateTransform: (
    sourceId: string,
    format: AspectRatioFormat,
    updates: Partial<SourceTransform>
  ) => void;
  onUpdateSourceFilters?: (
    sourceId: string,
    updates: Partial<VisualFiltersSettings>
  ) => void;
  onUpdateMediaConfig?: (sourceId: string, updates: Partial<MediaSourceConfig>) => void;
}

const ALIGNMENT_OPTIONS: { value: TransformAlignment; label: string }[] = [
  { value: 'top_left', label: 'Superior esquerdo' },
  { value: 'top_center', label: 'Superior centro' },
  { value: 'top_right', label: 'Superior direito' },
  { value: 'center_left', label: 'Centro esquerdo' },
  { value: 'center', label: 'Centro' },
  { value: 'center_right', label: 'Centro direito' },
  { value: 'bottom_left', label: 'Inferior esquerdo' },
  { value: 'bottom_center', label: 'Inferior centro' },
  { value: 'bottom_right', label: 'Inferior direito' },
];

const BOUNDS_TYPE_OPTIONS: { value: BoundingBoxType; label: string }[] = [
  { value: 'none', label: 'Sem bordas' },
  { value: 'stretch', label: 'Esticar aos limites' },
  { value: 'scale_inner', label: 'Escalar aos limites interiores' },
  { value: 'scale_outer', label: 'Escalar aos limites exteriores' },
  { value: 'scale_width', label: 'Escalar para largura dos limites' },
  { value: 'scale_height', label: 'Escalar para altura dos limites' },
  { value: 'max_size', label: 'Máximo de tamanho' },
];

interface NumericStepperInputProps {
  value: number;
  decimals: number;
  unit: string;
  step?: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  onChange: (nextVal: number) => void;
}

const NumericStepperInput: React.FC<NumericStepperInputProps> = ({
  value,
  decimals,
  unit,
  step = 1,
  min,
  max,
  disabled = false,
  onChange,
}) => {
  const formatDisplay = (num: number) => {
    const safe = Number.isFinite(num) ? num : 0;
    const fixed = safe.toFixed(decimals).replace('.', ',');
    return unit === '°' ? `${fixed}°` : `${fixed} ${unit}`;
  };

  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState('');

  const clampValue = (num: number) => {
    let out = num;
    if (typeof min === 'number') out = Math.max(min, out);
    if (typeof max === 'number') out = Math.min(max, out);
    return out;
  };

  const commitDraft = (raw: string) => {
    const cleaned = raw.replace(/[^0-9,.-]/g, '').replace(',', '.');
    const parsed = parseFloat(cleaned);
    if (Number.isFinite(parsed)) {
      onChange(clampValue(parsed));
    }
  };

  const nudge = (delta: number) => {
    if (disabled) return;
    const next = clampValue(Number((value + delta).toFixed(decimals)));
    onChange(next);
  };

  return (
    <div
      className={`flex items-stretch h-9 rounded-lg border overflow-hidden transition-colors ${
        disabled
          ? 'bg-[#080a0f]/70 border-neutral-800/70 text-slate-600 cursor-not-allowed'
          : isFocused
          ? 'bg-[#080a0f] border-sky-500 text-slate-100'
          : 'bg-[#080a0f] border-neutral-800 hover:border-neutral-700 text-slate-100'
      }`}
    >
      <input
        type="text"
        disabled={disabled}
        value={isFocused ? draft : formatDisplay(value)}
        onFocus={() => {
          if (disabled) return;
          setIsFocused(true);
          setDraft(value.toFixed(decimals).replace('.', ','));
        }}
        onChange={(e) => {
          const val = e.target.value;
          setDraft(val);
          const cleaned = val.replace(',', '.');
          if (/^-?\d+(\.\d+)?$/.test(cleaned.trim())) {
            const parsed = parseFloat(cleaned);
            if (Number.isFinite(parsed)) {
              onChange(clampValue(parsed));
            }
          }
        }}
        onBlur={() => {
          commitDraft(draft);
          setIsFocused(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            commitDraft(draft);
            (e.target as HTMLInputElement).blur();
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            nudge(e.shiftKey ? step * 10 : step);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            nudge(-(e.shiftKey ? step * 10 : step));
          }
        }}
        className={`flex-1 min-w-0 bg-transparent px-3 text-xs font-mono tabular-nums focus:outline-none ${
          disabled ? 'text-slate-600 cursor-not-allowed' : 'text-slate-100'
        }`}
      />

      <div
        className={`flex flex-col w-6 border-l shrink-0 ${
          disabled ? 'border-neutral-800/60 bg-[#0b0e14]' : 'border-neutral-800 bg-[#151b26]'
        }`}
      >
        <button
          type="button"
          disabled={disabled}
          onClick={(e) => nudge(e.shiftKey ? step * 10 : step)}
          className={`flex-1 flex items-center justify-center transition-colors ${
            disabled
              ? 'text-slate-600 cursor-not-allowed'
              : 'text-slate-400 hover:bg-slate-800 hover:text-sky-300'
          }`}
          tabIndex={-1}
          title="Aumentar (Shift + clique = x10)"
        >
          <ChevronUp className="w-3 h-3" />
        </button>
        <div className="h-px bg-slate-800" />
        <button
          type="button"
          disabled={disabled}
          onClick={(e) => nudge(-(e.shiftKey ? step * 10 : step))}
          className={`flex-1 flex items-center justify-center transition-colors ${
            disabled
              ? 'text-slate-600 cursor-not-allowed'
              : 'text-slate-400 hover:bg-slate-800 hover:text-sky-300'
          }`}
          tabIndex={-1}
          title="Diminuir (Shift + clique = x10)"
        >
          <ChevronDown className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};

export const SourceTransformModal: React.FC<SourceTransformModalProps> = ({
  isOpen,
  source,
  initialFormat = 'horizontal',
  onClose,
  onUpdateTransform,
  onUpdateSourceFilters,
  onUpdateMediaConfig,
}) => {
  const [format, setFormat] = useState<AspectRatioFormat>(initialFormat);

  useEffect(() => {
    if (isOpen) {
      setFormat(initialFormat);
    }
  }, [isOpen, initialFormat, source?.id]);

  if (!isOpen || !source) return null;

  const transform: SourceTransform =
    format === 'horizontal' ? source.horizontalTransform : source.verticalTransform;

  const isHorizontal = format === 'horizontal';
  const canvasW = isHorizontal ? 1920 : 1080;
  const canvasH = isHorizontal ? 1080 : 1920;

  const baseW = Math.max(1, transform.width || canvasW);
  const baseH = Math.max(1, transform.height || canvasH);
  const currentWidthPx = baseW * transform.scaleX;
  const currentHeightPx = baseH * transform.scaleY;

  const alignment = transform.alignment ?? 'top_left';
  const boundsType = transform.boundsType ?? 'none';
  const boundsDisabled = boundsType === 'none';
  const boundsAlignment = transform.boundsAlignment ?? 'center';
  const boundsWidth = boundsDisabled ? 1 : (transform.boundsWidth ?? canvasW);
  const boundsHeight = boundsDisabled ? 1 : (transform.boundsHeight ?? canvasH);
  const cropToBounds = Boolean(transform.cropToBounds);
  const isLocked = transform.locked;

  const update = (patch: Partial<SourceTransform>) => {
    onUpdateTransform(source.id, format, patch);
  };

  const handleResetTransform = () => {
    update({
      x: 0,
      y: 0,
      width: canvasW,
      height: canvasH,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      cropLeft: 0,
      cropRight: 0,
      cropTop: 0,
      cropBottom: 0,
      alignment: 'top_left',
      boundsType: 'none',
      boundsAlignment: 'center',
      boundsWidth: 1,
      boundsHeight: 1,
      cropToBounds: false,
    });
  };

  const handleBoundsTypeChange = (nextType: BoundingBoxType) => {
    if (nextType === 'none') {
      update({ boundsType: 'none' });
      return;
    }
    const existingW = transform.boundsWidth;
    const existingH = transform.boundsHeight;
    update({
      boundsType: nextType,
      boundsWidth: existingW && existingW > 1 ? existingW : canvasW,
      boundsHeight: existingH && existingH > 1 ? existingH : canvasH,
      boundsAlignment: transform.boundsAlignment ?? 'center',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[660px] max-h-[92vh] bg-[#0e1219] border border-neutral-800/90 rounded-2xl shadow-2xl overflow-hidden flex flex-col text-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Title Bar */}
        <div className="px-5 py-3.5 border-b border-neutral-800/80 bg-[#0b0e14] flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-100 truncate">
            Editar transformação de &lsquo;{source.name}&rsquo;
          </h2>

          <div className="flex items-center gap-2 shrink-0">
            {/* Dual-Canvas Target Switcher */}
            <div className="flex items-center bg-[#080a0f] border border-neutral-800 rounded-lg p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setFormat('horizontal')}
                className={`px-2 py-0.5 rounded font-mono transition-colors ${
                  isHorizontal
                    ? 'bg-sky-600 text-white font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                16:9
              </button>
              <button
                type="button"
                onClick={() => setFormat('vertical')}
                className={`px-2 py-0.5 rounded font-mono transition-colors ${
                  !isHorizontal
                    ? 'bg-sky-600 text-white font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                9:16
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
              title="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <div className="px-6 py-5 space-y-3.5 text-xs overflow-y-auto flex-1">
          {isLocked && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-950/40 border border-amber-500/30 text-amber-200 text-xs">
              <span className="flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-amber-400" />
                Camada bloqueada — os valores não podem ser alterados até desbloquear.
              </span>
              <button
                type="button"
                onClick={() => update({ locked: false })}
                className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-semibold whitespace-nowrap"
              >
                Desbloquear
              </button>
            </div>
          )}

          {!isHorizontal && (
            <div className="rounded-lg bg-[#080a0f] border border-neutral-800/80 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-300">
                Layout rápido 9:16
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() =>
                    update({
                      x: 0,
                      y: 0,
                      width: 1080,
                      height: 960,
                      scaleX: 1,
                      scaleY: 1,
                      rotation: 0,
                      cropLeft: 0,
                      cropRight: 0,
                      cropTop: 0,
                      cropBottom: 0,
                      alignment: 'top_left',
                      boundsType: 'none',
                      cropToBounds: false,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-[11px] text-slate-100 disabled:opacity-40 transition-colors"
                  title="Posicionar na metade superior (1080×960)"
                >
                  <PanelTop className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Por cima (Cima)</span>
                </button>
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() =>
                    update({
                      x: 0,
                      y: 960,
                      width: 1080,
                      height: 960,
                      scaleX: 1,
                      scaleY: 1,
                      rotation: 0,
                      cropLeft: 0,
                      cropRight: 0,
                      cropTop: 0,
                      cropBottom: 0,
                      alignment: 'top_left',
                      boundsType: 'none',
                      cropToBounds: false,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-[11px] text-slate-100 disabled:opacity-40 transition-colors"
                  title="Posicionar na metade inferior (1080×960)"
                >
                  <PanelBottom className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Por baixo (Baixo)</span>
                </button>
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() =>
                    update({
                      x: 0,
                      y: 0,
                      width: 1080,
                      height: 1920,
                      scaleX: 1,
                      scaleY: 1,
                      rotation: 0,
                      cropLeft: 0,
                      cropRight: 0,
                      cropTop: 0,
                      cropBottom: 0,
                      alignment: 'top_left',
                      boundsType: 'none',
                      cropToBounds: false,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-[11px] text-slate-200 disabled:opacity-40 transition-colors"
                >
                  <Maximize2 className="w-3 h-3 text-slate-300" />
                  <span>Tela cheia</span>
                </button>
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() =>
                    update({
                      x: Math.round((canvasW - currentWidthPx) / 2),
                      y: Math.round((canvasH - currentHeightPx) / 2),
                      alignment: 'top_left',
                    })
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-[11px] text-slate-300 disabled:opacity-40 transition-colors"
                >
                  <AlignCenter className="w-3 h-3" />
                  <span>Centralizar</span>
                </button>
              </div>
              {onUpdateMediaConfig &&
                (source.type === 'image' ||
                  source.type === 'media_video' ||
                  source.type === 'video_playlist' ||
                  source.type === 'photos' ||
                  source.type === 'image_sequence' ||
                  source.type === 'powerpoint' ||
                  source.type === 'camera' ||
                  source.type === 'screen' ||
                  source.type === 'window') && (
                  <div className="w-full pt-1.5 mt-0.5 border-t border-neutral-800/70 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">Enquadramento na área</span>
                    <div className="flex items-center bg-[#0b0e14] border border-neutral-800 rounded p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateMediaConfig(source.id, { aspectFit: 'contain' })
                        }
                        className={`px-2 py-0.5 rounded transition-colors ${
                          (source.mediaConfig?.aspectFit ?? 'contain') === 'contain'
                            ? 'bg-emerald-950/80 text-emerald-300 font-semibold'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Inteira (Sem corte)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateMediaConfig(source.id, { aspectFit: 'fill' })
                        }
                        className={`px-2 py-0.5 rounded transition-colors ${
                          source.mediaConfig?.aspectFit === 'fill'
                            ? 'bg-emerald-950/80 text-emerald-300 font-semibold'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Cobrir quadro
                      </button>
                    </div>
                  </div>
                )}
            </div>
          )}

          {/* Posição */}
          <div className="grid grid-cols-[195px_1fr] items-center gap-3">
            <label className="text-right text-slate-300 font-medium">Posição</label>
            <div className="grid grid-cols-2 gap-2.5">
              <NumericStepperInput
                value={transform.x}
                decimals={4}
                unit="px"
                step={1}
                disabled={isLocked}
                onChange={(nextX) => update({ x: nextX })}
              />
              <NumericStepperInput
                value={transform.y}
                decimals={4}
                unit="px"
                step={1}
                disabled={isLocked}
                onChange={(nextY) => update({ y: nextY })}
              />
            </div>
          </div>

          {/* Rotação */}
          <div className="grid grid-cols-[195px_1fr] items-center gap-3">
            <label className="text-right text-slate-300 font-medium">Rotação</label>
            <NumericStepperInput
              value={transform.rotation}
              decimals={2}
              unit="°"
              step={1}
              min={-360}
              max={360}
              disabled={isLocked}
              onChange={(nextRot) => update({ rotation: nextRot })}
            />
          </div>

          {/* Tamanho */}
          <div className="grid grid-cols-[195px_1fr] items-center gap-3">
            <label className="text-right text-slate-300 font-medium">Tamanho</label>
            <div className="grid grid-cols-2 gap-2.5">
              <NumericStepperInput
                value={currentWidthPx}
                decimals={4}
                unit="px"
                step={1}
                min={1}
                disabled={isLocked}
                onChange={(nextW) => update({ scaleX: Math.max(0.01, nextW / baseW) })}
              />
              <NumericStepperInput
                value={currentHeightPx}
                decimals={4}
                unit="px"
                step={1}
                min={1}
                disabled={isLocked}
                onChange={(nextH) => update({ scaleY: Math.max(0.01, nextH / baseH) })}
              />
            </div>
          </div>

          {/* Alinhamento */}
          <div className="grid grid-cols-[195px_1fr] items-center gap-3">
            <label className="text-right text-slate-300 font-medium">Alinhamento</label>
            <select
              value={alignment}
              disabled={isLocked}
              onChange={(e) => update({ alignment: e.target.value as TransformAlignment })}
              className="h-9 w-full rounded-lg bg-[#080a0f] border border-neutral-800 hover:border-neutral-700 focus:border-sky-500 px-3 text-xs text-slate-100 focus:outline-none disabled:opacity-50"
            >
              {ALIGNMENT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Tipo da caixa delimitadora */}
          <div className="grid grid-cols-[195px_1fr] items-center gap-3">
            <label className="text-right text-slate-300 font-medium">
              Tipo da caixa delimitadora
            </label>
            <select
              value={boundsType}
              disabled={isLocked}
              onChange={(e) => handleBoundsTypeChange(e.target.value as BoundingBoxType)}
              className="h-9 w-full rounded-lg bg-[#080a0f] border border-neutral-800 hover:border-neutral-700 focus:border-sky-500 px-3 text-xs text-slate-100 focus:outline-none disabled:opacity-50"
            >
              {BOUNDS_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Alinhamento na caixa delimitadora */}
          <div className="grid grid-cols-[195px_1fr] items-center gap-3">
            <label
              className={`text-right font-medium ${
                boundsDisabled ? 'text-slate-500' : 'text-slate-300'
              }`}
            >
              Alinhamento na caixa delimitadora
            </label>
            <select
              value={boundsAlignment}
              disabled={isLocked || boundsDisabled}
              onChange={(e) => update({ boundsAlignment: e.target.value as TransformAlignment })}
              className="h-9 w-full rounded-lg bg-[#080a0f] border border-neutral-800 hover:border-neutral-700 focus:border-sky-500 px-3 text-xs text-slate-100 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {ALIGNMENT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Tamanho da caixa delimitadora */}
          <div className="grid grid-cols-[195px_1fr] items-center gap-3">
            <label
              className={`text-right font-medium ${
                boundsDisabled ? 'text-slate-500' : 'text-slate-300'
              }`}
            >
              Tamanho da caixa delimitadora
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <NumericStepperInput
                value={boundsWidth}
                decimals={4}
                unit="px"
                step={1}
                min={1}
                disabled={isLocked || boundsDisabled}
                onChange={(nextW) => update({ boundsWidth: nextW })}
              />
              <NumericStepperInput
                value={boundsHeight}
                decimals={4}
                unit="px"
                step={1}
                min={1}
                disabled={isLocked || boundsDisabled}
                onChange={(nextH) => update({ boundsHeight: nextH })}
              />
            </div>
          </div>

          {/* Cortar para caixa delimitadora */}
          <div className="grid grid-cols-[195px_1fr] items-center gap-3 pt-0.5">
            <div />
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none text-xs text-slate-200">
              <input
                type="checkbox"
                checked={cropToBounds}
                disabled={isLocked}
                onChange={(e) => update({ cropToBounds: e.target.checked })}
                className="w-4 h-4 rounded border-neutral-700 bg-[#080a0f] text-sky-500 focus:ring-sky-500 focus:ring-offset-0 cursor-pointer"
              />
              <span>Cortar para caixa delimitadora</span>
            </label>
          </div>

          {/* Cortar (Esquerda / Direita / Cima / Baixo) */}
          <div className="grid grid-cols-[195px_1fr] items-start gap-3 pt-1">
            <label className="text-right text-slate-300 font-medium pt-2">Cortar</label>
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-4">
                <div className="grid grid-cols-[64px_1fr] items-center gap-2">
                  <span className="text-right text-slate-400">Esquerda</span>
                  <NumericStepperInput
                    value={transform.cropLeft}
                    decimals={0}
                    unit="px"
                    step={1}
                    min={0}
                    disabled={isLocked}
                    onChange={(nextVal) => update({ cropLeft: Math.max(0, Math.round(nextVal)) })}
                  />
                </div>
                <div className="grid grid-cols-[56px_1fr] items-center gap-2">
                  <span className="text-right text-slate-400">Direita</span>
                  <NumericStepperInput
                    value={transform.cropRight}
                    decimals={0}
                    unit="px"
                    step={1}
                    min={0}
                    disabled={isLocked}
                    onChange={(nextVal) => update({ cropRight: Math.max(0, Math.round(nextVal)) })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="grid grid-cols-[64px_1fr] items-center gap-2">
                  <span className="text-right text-slate-400">Cima</span>
                  <NumericStepperInput
                    value={transform.cropTop}
                    decimals={0}
                    unit="px"
                    step={1}
                    min={0}
                    disabled={isLocked}
                    onChange={(nextVal) => update({ cropTop: Math.max(0, Math.round(nextVal)) })}
                  />
                </div>
                <div className="grid grid-cols-[56px_1fr] items-center gap-2">
                  <span className="text-right text-slate-400">Baixo</span>
                  <NumericStepperInput
                    value={transform.cropBottom}
                    decimals={0}
                    unit="px"
                    step={1}
                    min={0}
                    disabled={isLocked}
                    onChange={(nextVal) => update({ cropBottom: Math.max(0, Math.round(nextVal)) })}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Efeito Chroma Key (Fundo Verde · WebGL) */}
          {onUpdateSourceFilters && (
            <div className="pt-2 border-t border-neutral-800/80 space-y-2.5">
              <div className="grid grid-cols-[195px_1fr] items-center gap-3">
                <label className="text-right text-slate-300 font-medium flex items-center justify-end gap-1.5">
                  <Wand2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Chroma Key (WebGL)</span>
                </label>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2.5 cursor-pointer select-none text-xs text-slate-200">
                    <input
                      type="checkbox"
                      checked={Boolean(source.filters?.chromaKeyEnabled)}
                      onChange={(e) =>
                        onUpdateSourceFilters(source.id, {
                          chromaKeyEnabled: e.target.checked,
                        })
                      }
                      className="w-4 h-4 rounded border-neutral-700 bg-[#080a0f] text-emerald-500 focus:ring-emerald-500 focus:ring-offset-0 cursor-pointer"
                    />
                    <span>Ativar remoção de fundo (Greenscreen / Bluescreen)</span>
                  </label>

                  {source.filters?.chromaKeyEnabled && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSourceFilters(source.id, {
                          chromaKeyColor: '#00FF00',
                          chromaSimilarity: 40,
                          chromaSmoothness: 10,
                          chromaSpillReduction: 30,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-[11px] text-slate-300"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Padrão</span>
                    </button>
                  )}
                </div>
              </div>

              {source.filters?.chromaKeyEnabled && (
                <div className="grid grid-cols-[195px_1fr] items-start gap-3">
                  <div />
                  <div className="rounded-xl bg-[#080a0f] border border-neutral-800/80 p-3 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {CHROMA_KEY_COLOR_PRESETS.map((preset) => {
                          const isSelected =
                            (source.filters?.chromaKeyColor || '#00FF00').toUpperCase() ===
                            preset.hex;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() =>
                                onUpdateSourceFilters(source.id, {
                                  chromaKeyColor: preset.hex,
                                })
                              }
                              className={`flex items-center gap-1.5 px-2 py-1 rounded text-[11px] border transition-colors ${
                                isSelected
                                  ? 'bg-[#151b26] border-emerald-500/70 text-emerald-300 font-semibold'
                                  : 'bg-[#0b0e14] border-neutral-800 text-slate-300 hover:border-neutral-700'
                              }`}
                            >
                              <span
                                className="w-2.5 h-2.5 rounded-sm border border-white/20"
                                style={{ backgroundColor: preset.hex }}
                              />
                              <span>{preset.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      <label className="flex items-center gap-1.5 text-[11px] font-mono text-slate-300 cursor-pointer">
                        <input
                          type="color"
                          value={source.filters?.chromaKeyColor || '#00FF00'}
                          onChange={(e) =>
                            onUpdateSourceFilters(source.id, {
                              chromaKeyColor: e.target.value.toUpperCase(),
                            })
                          }
                          className="w-6 h-5 rounded border border-neutral-700 bg-transparent cursor-pointer p-0"
                        />
                        <span className="text-emerald-300 uppercase">
                          {source.filters?.chromaKeyColor || '#00FF00'}
                        </span>
                      </label>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-400">Similaridade</span>
                          <span className="font-mono text-emerald-300">
                            {source.filters?.chromaSimilarity ?? 40}%
                          </span>
                        </div>
                        <RangeSlider
                          min={0}
                          max={100}
                          step={1}
                          value={source.filters?.chromaSimilarity ?? 40}
                          onChange={(e) =>
                            onUpdateSourceFilters(source.id, {
                              chromaSimilarity: parseFloat(e.target.value),
                            })
                          }
                          onReset={() =>
                            onUpdateSourceFilters(source.id, { chromaSimilarity: 40 })
                          }
                          className="w-full cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-400">Suavização</span>
                          <span className="font-mono text-emerald-300">
                            {source.filters?.chromaSmoothness ?? 10}%
                          </span>
                        </div>
                        <RangeSlider
                          min={0}
                          max={100}
                          step={1}
                          value={source.filters?.chromaSmoothness ?? 10}
                          onChange={(e) =>
                            onUpdateSourceFilters(source.id, {
                              chromaSmoothness: parseFloat(e.target.value),
                            })
                          }
                          onReset={() =>
                            onUpdateSourceFilters(source.id, { chromaSmoothness: 10 })
                          }
                          className="w-full cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-400">Spill</span>
                          <span className="font-mono text-emerald-300">
                            {source.filters?.chromaSpillReduction ?? 30}%
                          </span>
                        </div>
                        <RangeSlider
                          min={0}
                          max={100}
                          step={1}
                          value={source.filters?.chromaSpillReduction ?? 30}
                          onChange={(e) =>
                            onUpdateSourceFilters(source.id, {
                              chromaSpillReduction: parseFloat(e.target.value),
                            })
                          }
                          onReset={() =>
                            onUpdateSourceFilters(source.id, {
                              chromaSpillReduction: 30,
                            })
                          }
                          className="w-full cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-neutral-800/80 bg-[#0b0e14] flex items-center justify-between">
          <button
            type="button"
            disabled={isLocked}
            onClick={handleResetTransform}
            className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-slate-200 disabled:opacity-40 transition-colors"
          >
            Redefinir
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-500 border border-sky-500 text-white transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
