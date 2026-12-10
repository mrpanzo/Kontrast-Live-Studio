/**
 * ColorGradingPanel Component - Kontrast Live Studio
 * Professional 3-Way Color Wheels (Lift, Gamma, Gain), Basic Image Adjustments, and 3D LUT Engine
 */

import React, { useRef, useState } from 'react';
import {
  Palette,
  RotateCcw,
  Upload,
  Check,
  Sparkles,
  Sliders,
  Sun,
  Activity,
  Maximize2,
  Lock,
  Unlock,
  ChevronUp,
  ChevronDown,
  AlignCenter,
  Scan,
  ExternalLink,
  PanelTop,
  PanelBottom,
  Wand2,
} from 'lucide-react';
import {
  AspectRatioFormat,
  BoundingBoxType,
  ColorGradingSettings,
  ColorWheelVal,
  MediaSourceConfig,
  SourceTransform,
  StudioSource,
  TransformAlignment,
  VisualFiltersSettings,
} from '../../types';
import { BUILT_IN_LUTS, parseCubeLut } from '../../engine/lutPresets';
import { CHROMA_KEY_COLOR_PRESETS } from '../../engine/gpuColorGrader';
import { VideoScopes } from './VideoScopes';
import { RangeSlider } from '../common/RangeSlider';

export type ColorInspectorSection =
  | 'all'
  | 'transform'
  | 'chroma'
  | 'scopes'
  | 'wheels'
  | 'luts'
  | 'basic';

interface ColorGradingPanelProps {
  source: StudioSource | null;
  editingBus?: 'preview' | 'program';
  sceneName?: string;
  hasStagedPreview?: boolean;
  onChangeEditingBus?: (bus: 'preview' | 'program') => void;
  onUpdateColorGrading: (sourceId: string, settings: ColorGradingSettings) => void;
  onUpdateSourceFilters?: (
    sourceId: string,
    updates: Partial<VisualFiltersSettings>
  ) => void;
  onUpdateSourceTransform?: (
    sourceId: string,
    format: AspectRatioFormat,
    updates: Partial<SourceTransform>
  ) => void;
  onUpdateMediaConfig?: (
    sourceId: string,
    updates: Partial<MediaSourceConfig>
  ) => void;
  activeSection?: ColorInspectorSection;
  onChangeSection?: (section: ColorInspectorSection) => void;
  onPopOutTransformModal?: (sourceId: string, format: AspectRatioFormat) => void;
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

interface TransformStepperProps {
  value: number;
  decimals: number;
  unit: string;
  step?: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  onChange: (nextVal: number) => void;
}

const TransformStepper: React.FC<TransformStepperProps> = ({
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
      className={`flex items-stretch h-8 rounded-md border overflow-hidden transition-colors ${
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
        className={`flex-1 min-w-0 bg-transparent px-2 text-[11px] font-mono tabular-nums focus:outline-none ${
          disabled ? 'text-slate-600 cursor-not-allowed' : 'text-slate-100'
        }`}
      />
      <div
        className={`flex flex-col w-5 border-l shrink-0 ${
          disabled ? 'border-neutral-800/60 bg-[#0b0e14]' : 'border-neutral-800 bg-[#151b26]'
        }`}
      >
        <button
          type="button"
          disabled={disabled}
          onClick={(e) => nudge(e.shiftKey ? step * 10 : step)}
          className="flex-1 flex items-center justify-center text-slate-400 hover:text-sky-300 hover:bg-slate-800 disabled:opacity-30"
          tabIndex={-1}
          title="Aumentar (Shift + clique = x10)"
        >
          <ChevronUp className="w-2.5 h-2.5" />
        </button>
        <div className="h-px bg-slate-800" />
        <button
          type="button"
          disabled={disabled}
          onClick={(e) => nudge(-(e.shiftKey ? step * 10 : step))}
          className="flex-1 flex items-center justify-center text-slate-400 hover:text-sky-300 hover:bg-slate-800 disabled:opacity-30"
          tabIndex={-1}
          title="Diminuir (Shift + clique = x10)"
        >
          <ChevronDown className="w-2.5 h-2.5" />
        </button>
      </div>
    </div>
  );
};

export const ColorGradingPanel: React.FC<ColorGradingPanelProps> = ({
  source,
  editingBus = 'preview',
  sceneName,
  hasStagedPreview = false,
  onChangeEditingBus,
  onUpdateColorGrading,
  onUpdateSourceFilters,
  onUpdateSourceTransform,
  onUpdateMediaConfig,
  activeSection: controlledSection,
  onChangeSection,
  onPopOutTransformModal,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [internalSection, setInternalSection] = useState<ColorInspectorSection>('all');
  const [transformFormat, setTransformFormat] = useState<AspectRatioFormat>('horizontal');
  const [lutError, setLutError] = useState<string | null>(null);

  const activeSection = controlledSection ?? internalSection;
  const setActiveSection = (next: ColorInspectorSection) => {
    setInternalSection(next);
    onChangeSection?.(next);
  };

  if (!source) {
    return (
      <div className="@container flex-1 flex flex-col bg-[#0e1219] select-none overflow-y-auto">
        <div className="h-9 px-3 bg-[#0b0e14] border-b border-neutral-800/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {onChangeEditingBus && (
              <div className="flex items-center bg-[#080a0f] border border-neutral-800 rounded p-0.5 font-mono text-[10px] shrink-0">
                <button
                  type="button"
                  onClick={() => onChangeEditingBus('preview')}
                  className={`px-1.5 py-0.5 rounded transition-colors ${
                    editingBus === 'preview'
                      ? 'bg-emerald-950/80 text-emerald-300 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  PVW
                </button>
                <button
                  type="button"
                  onClick={() => onChangeEditingBus('program')}
                  className={`px-1.5 py-0.5 rounded transition-colors ${
                    editingBus === 'program'
                      ? 'bg-rose-950/80 text-rose-300 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  PGM
                </button>
              </div>
            )}
            <Palette className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="text-xs font-semibold text-slate-200 truncate">
              Nenhuma fonte selecionada
            </span>
          </div>
          <span className="text-[11px] font-mono text-slate-500 truncate">
            Selecione uma fonte no {editingBus === 'preview' ? 'PVW' : 'PGM'} para ajustar cor
          </span>
        </div>
        <div className="p-3">
          <VideoScopes defaultSignalBus={editingBus} />
        </div>
      </div>
    );
  }

  const cg = source.colorGrading;
  const flt = source.filters;
  const isHorizontal = transformFormat === 'horizontal';
  const canvasW = isHorizontal ? 1920 : 1080;
  const canvasH = isHorizontal ? 1080 : 1920;
  const tf: SourceTransform = isHorizontal
    ? source.horizontalTransform
    : source.verticalTransform;
  const baseW = Math.max(1, tf.width || canvasW);
  const baseH = Math.max(1, tf.height || canvasH);
  const currentWidthPx = baseW * tf.scaleX;
  const currentHeightPx = baseH * tf.scaleY;
  const tfAlignment = tf.alignment ?? 'top_left';
  const tfBoundsType = tf.boundsType ?? 'none';
  const tfBoundsDisabled = tfBoundsType === 'none';
  const tfBoundsAlignment = tf.boundsAlignment ?? 'center';
  const tfBoundsWidth = tfBoundsDisabled ? 1 : (tf.boundsWidth ?? canvasW);
  const tfBoundsHeight = tfBoundsDisabled ? 1 : (tf.boundsHeight ?? canvasH);
  const tfCropToBounds = Boolean(tf.cropToBounds);

  const update = (partial: Partial<ColorGradingSettings>) => {
    onUpdateColorGrading(source.id, {
      ...cg,
      enabled: partial.enabled !== undefined ? partial.enabled : true,
      ...partial,
    });
  };

  const updateFilters = (partial: Partial<VisualFiltersSettings>) => {
    onUpdateSourceFilters?.(source.id, partial);
  };

  const updateTransform = (patch: Partial<SourceTransform>) => {
    onUpdateSourceTransform?.(source.id, transformFormat, patch);
  };

  const handleResetTransform = () => {
    updateTransform({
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

  const handleCenterTransform = () => {
    updateTransform({
      x: Math.round((canvasW - currentWidthPx) / 2),
      y: Math.round((canvasH - currentHeightPx) / 2),
      alignment: 'top_left',
    });
  };

  const handleFitTransform = () => {
    updateTransform({
      x: 0,
      y: 0,
      width: canvasW,
      height: canvasH,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      alignment: 'top_left',
    });
  };

  const handleBoundsTypeChange = (nextType: BoundingBoxType) => {
    if (nextType === 'none') {
      updateTransform({ boundsType: 'none' });
      return;
    }
    updateTransform({
      boundsType: nextType,
      boundsWidth: tf.boundsWidth && tf.boundsWidth > 1 ? tf.boundsWidth : canvasW,
      boundsHeight: tf.boundsHeight && tf.boundsHeight > 1 ? tf.boundsHeight : canvasH,
      boundsAlignment: tf.boundsAlignment ?? 'center',
    });
  };

  const resetAll = () => {
    setLutError(null);
    onUpdateColorGrading(source.id, {
      enabled: true,
      exposure: 0,
      contrast: 0,
      saturation: 0,
      brightness: 0,
      temperature: 0,
      tint: 0,
      highlights: 0,
      shadows: 0,
      hue: 0,
      lift: { r: 0, g: 0, b: 0, luma: 0 },
      gamma: { r: 0, g: 0, b: 0, luma: 0 },
      gain: { r: 0, g: 0, b: 0, luma: 0 },
      lutEnabled: false,
      lutId: 'broadcast_rec709',
      lutName: 'Broadcast Limpo Rec.709',
      lutIntensity: 1.0,
    });
  };

  const handleCustomCubeUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLutError(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      try {
        const parsed = parseCubeLut(text, file.name);
        BUILT_IN_LUTS.push(parsed);
        update({
          lutEnabled: true,
          lutId: parsed.id,
          lutName: parsed.name,
          lutIntensity: 1.0,
        });
      } catch {
        setLutError('Formato de arquivo LUT .cube inválido. Envie uma tabela 3D .cube válida.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="@container flex-1 flex flex-col bg-[#0e1219] overflow-y-auto select-none">
      {/* Compact Source & Bus Bar */}
      <div className="h-9 px-3 bg-[#0b0e14] border-b border-neutral-800/80 flex items-center justify-between shrink-0 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {onChangeEditingBus ? (
            <div className="flex items-center bg-[#080a0f] border border-neutral-800 rounded p-0.5 font-mono text-[10px] shrink-0">
              <button
                type="button"
                onClick={() => onChangeEditingBus('preview')}
                className={`px-1.5 py-0.5 rounded transition-colors ${
                  editingBus === 'preview'
                    ? 'bg-emerald-950/80 text-emerald-300 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Editar no Preview (PVW) — só vai para o PGM após transição"
              >
                PVW
              </button>
              <button
                type="button"
                onClick={() => onChangeEditingBus('program')}
                className={`px-1.5 py-0.5 rounded transition-colors ${
                  editingBus === 'program'
                    ? 'bg-rose-950/80 text-rose-300 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Editar diretamente ao vivo no Program (PGM)"
              >
                PGM
              </button>
            </div>
          ) : (
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold border shrink-0 ${
                editingBus === 'preview'
                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                  : 'bg-rose-950/60 border-rose-500/40 text-rose-300'
              }`}
            >
              {editingBus === 'preview' ? 'PVW' : 'PGM'}
            </span>
          )}
          <span className="text-xs font-semibold text-slate-100 truncate" title={sceneName ? `${sceneName} · ${source.name}` : source.name}>
            {source.name}
          </span>
          {hasStagedPreview && editingBus === 'preview' && (
            <span className="hidden @[400px]:inline text-[10px] font-mono text-amber-300 shrink-0">
              · Pendente Cut/Auto
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => update({ enabled: !cg.enabled })}
            className={`px-2.5 py-0.5 rounded text-[11px] font-mono font-semibold border transition-colors ${
              cg.enabled
                ? 'bg-sky-950/70 border-sky-500/60 text-sky-300'
                : 'bg-[#151b26] border-neutral-700/80 text-slate-400'
            }`}
          >
            {cg.enabled ? 'GRADE ATIVO' : 'BYPASS'}
          </button>

          <button
            onClick={resetAll}
            className="flex items-center gap-1 px-2.5 py-0.5 rounded bg-[#151b26] hover:bg-slate-800 text-slate-300 hover:text-white text-[11px] font-medium border border-neutral-700/80 transition-colors"
            title="Redefinir todos os valores de cor"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Redefinir</span>
          </button>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex items-center gap-1 px-3 py-1.5 bg-[#080a0f] border-b border-neutral-800/80 text-[11px] shrink-0 overflow-x-auto">
        <button
          onClick={() => setActiveSection('all')}
          className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap ${
            activeSection === 'all'
              ? 'bg-[#151b26] text-sky-300 border border-sky-500/40'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          Todos os Painéis
        </button>
        {onUpdateSourceTransform && (
          <button
            onClick={() => setActiveSection('transform')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap ${
              activeSection === 'transform'
                ? 'bg-[#151b26] text-sky-300 border border-sky-500/40'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Maximize2 className="w-3 h-3 text-sky-400" />
            <span>Transformar</span>
          </button>
        )}
        {onUpdateSourceFilters && (
          <button
            onClick={() => setActiveSection('chroma')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap ${
              activeSection === 'chroma'
                ? 'bg-[#151b26] text-emerald-300 border border-emerald-500/40'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Wand2 className="w-3 h-3 text-emerald-400" />
            <span>Chroma Key</span>
            {flt?.chromaKeyEnabled && (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
            )}
          </button>
        )}
        <button
          onClick={() => setActiveSection('scopes')}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap ${
            activeSection === 'scopes'
              ? 'bg-[#151b26] text-sky-300 border border-sky-500/40'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <Activity className="w-3 h-3 text-sky-400" />
          <span>Scopes</span>
        </button>
        <button
          onClick={() => setActiveSection('wheels')}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap ${
            activeSection === 'wheels'
              ? 'bg-[#151b26] text-sky-300 border border-sky-500/40'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <Sun className="w-3 h-3 text-sky-400" />
          <span>Rodas de Cor</span>
        </button>
        <button
          onClick={() => setActiveSection('luts')}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap ${
            activeSection === 'luts'
              ? 'bg-[#151b26] text-sky-300 border border-sky-500/40'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <Sparkles className="w-3 h-3 text-sky-400" />
          <span>3D LUTs</span>
        </button>
        <button
          onClick={() => setActiveSection('basic')}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap ${
            activeSection === 'basic'
              ? 'bg-[#151b26] text-sky-300 border border-sky-500/40'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <Sliders className="w-3 h-3 text-sky-400" />
          <span>Imagem</span>
        </button>
      </div>

      <div className="p-3.5 space-y-4">
        {/* Section 0: Source Transformation (inline with live preview visibility) */}
        {onUpdateSourceTransform && (activeSection === 'all' || activeSection === 'transform') && (
          <div className="bg-[#0b0e14] rounded-lg border border-neutral-800/80 p-3.5 space-y-3">
            {/* Header + 16:9 / 9:16 switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-neutral-800/80">
              <div className="flex items-center gap-2 min-w-0">
                <Maximize2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="text-xs font-semibold text-slate-200 uppercase tracking-wider truncate">
                  Transformação da Fonte
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="flex items-center bg-[#080a0f] border border-neutral-800 rounded p-0.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => setTransformFormat('horizontal')}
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
                    onClick={() => setTransformFormat('vertical')}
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
                  onClick={() => updateTransform({ locked: !tf.locked })}
                  className={`p-1 rounded border transition-colors ${
                    tf.locked
                      ? 'bg-amber-950/60 border-amber-500/40 text-amber-300'
                      : 'bg-[#151b26] border-neutral-700/80 text-slate-400 hover:text-slate-200'
                  }`}
                  title={tf.locked ? 'Desbloquear transformação' : 'Bloquear transformação'}
                >
                  {tf.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                </button>

                {onPopOutTransformModal && (
                  <button
                    type="button"
                    onClick={() => onPopOutTransformModal(source.id, transformFormat)}
                    className="p-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-slate-400 hover:text-sky-300 transition-colors"
                    title="Abrir em janela separada"
                  >
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {tf.locked && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-amber-950/40 border border-amber-500/30 text-[11px] text-amber-200">
                <span className="flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-amber-400 shrink-0" />
                  Camada bloqueada para edição neste formato.
                </span>
                <button
                  type="button"
                  onClick={() => updateTransform({ locked: false })}
                  className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 font-semibold shrink-0"
                >
                  Desbloquear
                </button>
              </div>
            )}

            {/* Quick Framing Actions */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={tf.locked}
                onClick={handleFitTransform}
                className="flex items-center gap-1 px-2 py-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-[11px] text-slate-200 disabled:opacity-40 transition-colors"
              >
                <Scan className="w-3 h-3 text-sky-400" />
                <span>Ajustar à tela</span>
              </button>
              <button
                type="button"
                disabled={tf.locked}
                onClick={handleCenterTransform}
                className="flex items-center gap-1 px-2 py-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-[11px] text-slate-200 disabled:opacity-40 transition-colors"
              >
                <AlignCenter className="w-3 h-3 text-sky-400" />
                <span>Centralizar</span>
              </button>
              {!isHorizontal && (
                <>
                  <button
                    type="button"
                    disabled={tf.locked}
                    onClick={() =>
                      updateTransform({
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
                    className="flex items-center gap-1 px-2 py-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-[11px] text-slate-200 disabled:opacity-40 transition-colors"
                    title="Metade superior da tela vertical (1080×960)"
                  >
                    <PanelTop className="w-3 h-3 text-emerald-400" />
                    <span>Por cima</span>
                  </button>
                  <button
                    type="button"
                    disabled={tf.locked}
                    onClick={() =>
                      updateTransform({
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
                    className="flex items-center gap-1 px-2 py-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-[11px] text-slate-200 disabled:opacity-40 transition-colors"
                    title="Metade inferior da tela vertical (1080×960)"
                  >
                    <PanelBottom className="w-3 h-3 text-emerald-400" />
                    <span>Por baixo</span>
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={tf.locked}
                onClick={() => updateTransform({ rotation: (tf.rotation + 90) % 360 })}
                className="px-2 py-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-[11px] text-slate-200 disabled:opacity-40 transition-colors"
              >
                +90°
              </button>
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
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateMediaConfig(source.id, {
                        aspectFit:
                          source.mediaConfig?.aspectFit === 'fill' ? 'contain' : 'fill',
                      })
                    }
                    className="px-2 py-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-[11px] text-slate-200 transition-colors"
                    title="Alternar entre imagem inteira e preencher quadro"
                  >
                    {source.mediaConfig?.aspectFit === 'fill' ? 'Cobrir' : 'Inteira'}
                  </button>
                )}
              <button
                type="button"
                disabled={tf.locked}
                onClick={handleResetTransform}
                className="flex items-center gap-1 px-2 py-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-[11px] text-slate-300 hover:text-white disabled:opacity-40 ml-auto transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Redefinir</span>
              </button>
            </div>

            {/* Posição & Tamanho */}
            <div className="grid grid-cols-1 @[420px]:grid-cols-2 gap-2.5">
              <div className="bg-[#080a0f] border border-neutral-800/80 rounded-lg p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-slate-300">Posição (X / Y)</span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {canvasW}×{canvasH}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <TransformStepper
                    value={tf.x}
                    decimals={2}
                    unit="px"
                    step={2}
                    disabled={tf.locked}
                    onChange={(nextX) => updateTransform({ x: nextX })}
                  />
                  <TransformStepper
                    value={tf.y}
                    decimals={2}
                    unit="px"
                    step={2}
                    disabled={tf.locked}
                    onChange={(nextY) => updateTransform({ y: nextY })}
                  />
                </div>
              </div>

              <div className="bg-[#080a0f] border border-neutral-800/80 rounded-lg p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-slate-300">Tamanho (L / A)</span>
                  <span className="font-mono text-[10px] text-sky-400">
                    {Math.round(tf.scaleX * 100)}%
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <TransformStepper
                    value={currentWidthPx}
                    decimals={2}
                    unit="px"
                    step={4}
                    min={1}
                    disabled={tf.locked}
                    onChange={(nextW) =>
                      updateTransform({ scaleX: Math.max(0.01, nextW / baseW) })
                    }
                  />
                  <TransformStepper
                    value={currentHeightPx}
                    decimals={2}
                    unit="px"
                    step={4}
                    min={1}
                    disabled={tf.locked}
                    onChange={(nextH) =>
                      updateTransform({ scaleY: Math.max(0.01, nextH / baseH) })
                    }
                  />
                </div>
              </div>
            </div>

            {/* Escala Proporcional & Rotação */}
            <div className="grid grid-cols-1 @[420px]:grid-cols-2 gap-2.5">
              <div className="bg-[#080a0f] border border-neutral-800/80 rounded-lg p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-slate-300">Escala Uniforme</span>
                  <span className="font-mono text-sky-300 tabular-nums">
                    {Math.round(tf.scaleX * 100)}%
                  </span>
                </div>
                <RangeSlider
                  min={0.1}
                  max={2.5}
                  step={0.01}
                  disabled={tf.locked}
                  value={tf.scaleX}
                  onChange={(e) => {
                    const s = parseFloat(e.target.value);
                    updateTransform({ scaleX: s, scaleY: s });
                  }}
                  onReset={() => updateTransform({ scaleX: 1, scaleY: 1 })}
                  className="w-full cursor-pointer"
                  title="Escala proporcional (Duplo clique para 100%)"
                />
              </div>

              <div className="bg-[#080a0f] border border-neutral-800/80 rounded-lg p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-slate-300">Rotação</span>
                  <span className="font-mono text-sky-300 tabular-nums">
                    {tf.rotation.toFixed(1)}°
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <RangeSlider
                    min={-180}
                    max={180}
                    step={0.5}
                    disabled={tf.locked}
                    value={tf.rotation}
                    onChange={(e) =>
                      updateTransform({ rotation: parseFloat(e.target.value) })
                    }
                    onReset={() => updateTransform({ rotation: 0 })}
                    className="flex-1 cursor-pointer"
                    title="Rotação (Duplo clique para 0°)"
                  />
                  <div className="w-24 shrink-0">
                    <TransformStepper
                      value={tf.rotation}
                      decimals={2}
                      unit="°"
                      step={1}
                      min={-360}
                      max={360}
                      disabled={tf.locked}
                      onChange={(nextRot) => updateTransform({ rotation: nextRot })}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Alinhamento & Caixa Delimitadora */}
            <div className="bg-[#080a0f] border border-neutral-800/80 rounded-lg p-2.5 space-y-2">
              <div className="grid grid-cols-1 @[420px]:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-300 font-medium block">
                    Alinhamento
                  </label>
                  <select
                    value={tfAlignment}
                    disabled={tf.locked}
                    onChange={(e) =>
                      updateTransform({ alignment: e.target.value as TransformAlignment })
                    }
                    className="h-8 w-full rounded-md bg-[#0b0e14] border border-neutral-800 hover:border-neutral-700 focus:border-sky-500 px-2.5 text-[11px] text-slate-100 focus:outline-none disabled:opacity-50"
                  >
                    {ALIGNMENT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-slate-300 font-medium block">
                    Caixa delimitadora
                  </label>
                  <select
                    value={tfBoundsType}
                    disabled={tf.locked}
                    onChange={(e) =>
                      handleBoundsTypeChange(e.target.value as BoundingBoxType)
                    }
                    className="h-8 w-full rounded-md bg-[#0b0e14] border border-neutral-800 hover:border-neutral-700 focus:border-sky-500 px-2.5 text-[11px] text-slate-100 focus:outline-none disabled:opacity-50"
                  >
                    {BOUNDS_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {!tfBoundsDisabled && (
                <div className="grid grid-cols-1 @[420px]:grid-cols-2 gap-2.5 pt-1 border-t border-neutral-800/60">
                  <div className="space-y-1">
                    <label className="text-[11px] text-slate-400 block">
                      Alinhamento na caixa
                    </label>
                    <select
                      value={tfBoundsAlignment}
                      disabled={tf.locked}
                      onChange={(e) =>
                        updateTransform({
                          boundsAlignment: e.target.value as TransformAlignment,
                        })
                      }
                      className="h-8 w-full rounded-md bg-[#0b0e14] border border-neutral-800 hover:border-neutral-700 focus:border-sky-500 px-2.5 text-[11px] text-slate-100 focus:outline-none"
                    >
                      {ALIGNMENT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] text-slate-400 block">
                      Tamanho da caixa (L / A)
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <TransformStepper
                        value={tfBoundsWidth}
                        decimals={0}
                        unit="px"
                        step={4}
                        min={1}
                        disabled={tf.locked}
                        onChange={(nextW) => updateTransform({ boundsWidth: nextW })}
                      />
                      <TransformStepper
                        value={tfBoundsHeight}
                        decimals={0}
                        unit="px"
                        step={4}
                        min={1}
                        disabled={tf.locked}
                        onChange={(nextH) => updateTransform({ boundsHeight: nextH })}
                      />
                    </div>
                  </div>
                </div>
              )}

              <label className="inline-flex items-center gap-2 pt-0.5 cursor-pointer select-none text-[11px] text-slate-300">
                <input
                  type="checkbox"
                  checked={tfCropToBounds}
                  disabled={tf.locked}
                  onChange={(e) => updateTransform({ cropToBounds: e.target.checked })}
                  className="w-3.5 h-3.5 rounded border-neutral-700 bg-[#0b0e14] text-sky-500 focus:ring-sky-500 focus:ring-offset-0 cursor-pointer"
                />
                <span>Cortar para caixa delimitadora</span>
              </label>
            </div>

            {/* Cortar (Esquerda / Direita / Cima / Baixo) */}
            <div className="bg-[#080a0f] border border-neutral-800/80 rounded-lg p-2.5 space-y-2">
              <span className="text-[11px] font-medium text-slate-300 block">
                Cortar (Recorte em pixels)
              </span>
              <div className="grid grid-cols-2 @[420px]:grid-cols-4 gap-2">
                <div className="space-y-1">
                  <span className="text-[10px] text-slate-400 block">Esquerda</span>
                  <TransformStepper
                    value={tf.cropLeft}
                    decimals={0}
                    unit="px"
                    step={2}
                    min={0}
                    disabled={tf.locked}
                    onChange={(v) =>
                      updateTransform({ cropLeft: Math.max(0, Math.round(v)) })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] text-slate-400 block">Direita</span>
                  <TransformStepper
                    value={tf.cropRight}
                    decimals={0}
                    unit="px"
                    step={2}
                    min={0}
                    disabled={tf.locked}
                    onChange={(v) =>
                      updateTransform({ cropRight: Math.max(0, Math.round(v)) })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] text-slate-400 block">Cima</span>
                  <TransformStepper
                    value={tf.cropTop}
                    decimals={0}
                    unit="px"
                    step={2}
                    min={0}
                    disabled={tf.locked}
                    onChange={(v) =>
                      updateTransform({ cropTop: Math.max(0, Math.round(v)) })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] text-slate-400 block">Baixo</span>
                  <TransformStepper
                    value={tf.cropBottom}
                    decimals={0}
                    unit="px"
                    step={2}
                    min={0}
                    disabled={tf.locked}
                    onChange={(v) =>
                      updateTransform({ cropBottom: Math.max(0, Math.round(v)) })
                    }
                  />
                </div>
              </div>
            </div>

            {onUpdateSourceFilters && (
              <div className="bg-[#080a0f] border border-neutral-800/80 rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wand2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="text-[11px] font-medium text-slate-200">
                    Filtro Chroma Key (Fundo Verde · WebGL)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateFilters({ chromaKeyEnabled: !flt?.chromaKeyEnabled })
                    }
                    className={`px-2.5 py-1 rounded text-[11px] font-mono font-semibold border transition-colors ${
                      flt?.chromaKeyEnabled
                        ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-300'
                        : 'bg-[#151b26] border-neutral-700/80 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {flt?.chromaKeyEnabled ? 'CHROMA ATIVO' : 'DESATIVADO'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSection('chroma')}
                    className="px-2 py-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-[11px] text-sky-300 transition-colors"
                  >
                    Ajustar
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Section 0B: WebGL Chroma Key (Greenscreen / Bluescreen) */}
        {onUpdateSourceFilters && (activeSection === 'all' || activeSection === 'chroma') && (
          <div className="bg-[#0b0e14] rounded-lg border border-neutral-800/80 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-neutral-800/80">
              <div className="flex items-center gap-2">
                <Wand2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
                  Chroma Key (WebGL)
                </span>
                <span className="text-[10px] font-mono text-slate-500">Shader YCbCr</span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    updateFilters({ chromaKeyEnabled: !flt?.chromaKeyEnabled })
                  }
                  className={`px-2.5 py-1 rounded text-[11px] font-mono font-semibold border transition-colors ${
                    flt?.chromaKeyEnabled
                      ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-300'
                      : 'bg-[#151b26] border-neutral-700/80 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {flt?.chromaKeyEnabled ? 'CHROMA ATIVO' : 'DESATIVADO'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateFilters({
                      chromaKeyColor: '#00FF00',
                      chromaSimilarity: 40,
                      chromaSmoothness: 10,
                      chromaSpillReduction: 30,
                    })
                  }
                  className="flex items-center gap-1 px-2 py-1 rounded bg-[#151b26] hover:bg-slate-800 text-slate-300 hover:text-white text-[11px] border border-neutral-700/80 transition-colors"
                  title="Redefinir parâmetros do Chroma Key"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Redefinir</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#080a0f] p-2.5 rounded-lg border border-neutral-800/80">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-slate-300 mr-1">Cor-chave:</span>
                {CHROMA_KEY_COLOR_PRESETS.map((preset) => {
                  const isActive =
                    (flt?.chromaKeyColor || '#00FF00').toUpperCase() === preset.hex;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        updateFilters({
                          chromaKeyEnabled: true,
                          chromaKeyColor: preset.hex,
                        })
                      }
                      className={`flex items-center gap-1.5 px-2 py-1 rounded text-[11px] border transition-colors ${
                        isActive
                          ? 'bg-[#151b26] border-emerald-500/70 text-emerald-300 font-semibold'
                          : 'bg-[#0b0e14] border-neutral-800 text-slate-300 hover:border-neutral-700'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-sm border border-white/20 shrink-0"
                        style={{ backgroundColor: preset.hex }}
                      />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>

              <label className="flex items-center gap-2 text-[11px] font-mono text-slate-300 cursor-pointer">
                <span className="text-slate-400">Personalizada:</span>
                <input
                  type="color"
                  value={flt?.chromaKeyColor || '#00FF00'}
                  onChange={(e) =>
                    updateFilters({
                      chromaKeyEnabled: true,
                      chromaKeyColor: e.target.value.toUpperCase(),
                    })
                  }
                  className="w-7 h-6 rounded border border-neutral-700 bg-transparent cursor-pointer p-0"
                />
                <span className="text-emerald-300 uppercase">
                  {flt?.chromaKeyColor || '#00FF00'}
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 @[420px]:grid-cols-3 gap-2.5">
              <SliderControl
                label="Similaridade"
                min={0}
                max={100}
                step={1}
                value={flt?.chromaSimilarity ?? 40}
                unit="%"
                onChange={(val) =>
                  updateFilters({ chromaKeyEnabled: true, chromaSimilarity: val })
                }
                onReset={() => updateFilters({ chromaSimilarity: 40 })}
              />
              <SliderControl
                label="Suavização de Borda"
                min={0}
                max={100}
                step={1}
                value={flt?.chromaSmoothness ?? 10}
                unit="%"
                onChange={(val) =>
                  updateFilters({ chromaKeyEnabled: true, chromaSmoothness: val })
                }
                onReset={() => updateFilters({ chromaSmoothness: 10 })}
              />
              <SliderControl
                label="Redução de Spill"
                min={0}
                max={100}
                step={1}
                value={flt?.chromaSpillReduction ?? 30}
                unit="%"
                onChange={(val) =>
                  updateFilters({ chromaKeyEnabled: true, chromaSpillReduction: val })
                }
                onReset={() => updateFilters({ chromaSpillReduction: 30 })}
              />
            </div>
          </div>
        )}

        {/* Real-time Video Scopes */}
        {(activeSection === 'all' || activeSection === 'scopes') && (
          <VideoScopes defaultSignalBus={editingBus} />
        )}

        {/* Section 1: 3-Way Color Wheels */}
        {(activeSection === 'all' || activeSection === 'wheels') && (
          <div className="bg-[#0b0e14] rounded-lg border border-neutral-800/80 p-3.5">
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-neutral-800/80">
              <div className="flex items-center gap-2">
                <Sun className="w-3.5 h-3.5 text-sky-400" />
                <span className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
                  Rodas de Cor 3-Vias (Lift / Gamma / Gain)
                </span>
              </div>
              <span className="text-[11px] font-mono text-slate-500">Shader GPU</span>
            </div>

            <div className="grid grid-cols-1 @[520px]:grid-cols-3 gap-3">
              <ColorWheelControl
                title="1. Lift (Sombras)"
                subtitle="Pedestal / Equilíbrio de Pretos"
                value={cg.lift}
                onChange={(val) => update({ lift: val })}
                onReset={() => update({ lift: { r: 0, g: 0, b: 0, luma: 0 } })}
              />

              <ColorWheelControl
                title="2. Gamma (Meios-Tons)"
                subtitle="Tons de Pele / Exposição"
                value={cg.gamma}
                onChange={(val) => update({ gamma: val })}
                onReset={() => update({ gamma: { r: 0, g: 0, b: 0, luma: 0 } })}
              />

              <ColorWheelControl
                title="3. Gain (Altas Luzes)"
                subtitle="Balanço de Branco / Realces"
                value={cg.gain}
                onChange={(val) => update({ gain: val })}
                onReset={() => update({ gain: { r: 0, g: 0, b: 0, luma: 0 } })}
              />
            </div>
          </div>
        )}

        {/* Section 2: 3D LUT Management */}
        {(activeSection === 'all' || activeSection === 'luts') && (
          <div className="bg-[#0b0e14] rounded-lg border border-neutral-800/80 p-3.5">
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-neutral-800/80">
              <div className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                <span className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
                  Motor 3D LUT (.cube)
                </span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".cube"
                  onChange={handleCustomCubeUpload}
                  className="hidden"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#151b26] hover:bg-slate-800 text-slate-200 text-xs font-medium border border-neutral-700/80 transition-colors"
                >
                  <Upload className="w-3 h-3 text-sky-400" />
                  <span>Importar .cube</span>
                </button>
              </div>
            </div>

            {lutError && (
              <div className="mb-3 px-3 py-2 rounded border border-rose-500/40 bg-rose-950/30 text-xs text-rose-300 flex items-center justify-between">
                <span>{lutError}</span>
                <button onClick={() => setLutError(null)} className="text-[11px] underline ml-2">
                  Dispensar
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 @[460px]:grid-cols-3 @[720px]:grid-cols-6 gap-2 mb-3">
              {BUILT_IN_LUTS.map((lut) => {
                const isSelected = cg.lutEnabled && cg.lutId === lut.id;
                const categoryLabel =
                  lut.category === 'broadcast'
                    ? 'broadcast'
                    : lut.category === 'cinematic'
                    ? 'cinematográfico'
                    : lut.category === 'film_emulation'
                    ? 'emulação de filme'
                    : 'criativo';
                return (
                  <button
                    key={lut.id}
                    onClick={() =>
                      update({
                        lutEnabled: true,
                        lutId: lut.id,
                        lutName: lut.name,
                      })
                    }
                    className={`p-2.5 rounded-lg border text-left flex flex-col justify-between transition-colors ${
                      isSelected
                        ? 'bg-[#151b26] border-sky-500/60'
                        : 'bg-[#080a0f] border-neutral-800/80 hover:bg-[#131923] hover:border-neutral-700'
                    }`}
                  >
                    <div>
                      <span className="text-[10px] uppercase font-mono text-sky-400 font-semibold block mb-1">
                        {categoryLabel}
                      </span>
                      <p className="text-xs font-semibold text-slate-200 line-clamp-1">{lut.name}</p>
                      <p className="text-[10px] text-slate-500 mt-1 line-clamp-2">{lut.description}</p>
                    </div>
                    {isSelected && (
                      <div className="flex items-center gap-1 text-[10px] font-semibold text-sky-300 mt-2">
                        <Check className="w-3 h-3" />
                        <span>Aplicada</span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#080a0f] p-2.5 rounded-lg border border-neutral-800/80">
              <div className="flex items-center gap-3 flex-1 min-w-[180px] max-w-md">
                <span className="text-xs font-medium text-slate-300 whitespace-nowrap">
                  Intensidade da LUT
                </span>
                <RangeSlider
                  min={0}
                  max={1}
                  step={0.01}
                  value={cg.lutIntensity}
                  onChange={(e) => update({ lutIntensity: parseFloat(e.target.value) })}
                  onReset={() => update({ lutIntensity: 1.0 })}
                  className="flex-1 cursor-pointer"
                  title="Intensidade da LUT (Duplo clique para 100%)"
                />
                <span className="text-xs font-mono tabular-nums text-sky-300 w-10 text-right">
                  {Math.round(cg.lutIntensity * 100)}%
                </span>
              </div>

              <button
                onClick={() => update({ lutEnabled: !cg.lutEnabled })}
                className={`px-3 py-1 rounded text-xs font-mono font-semibold border transition-colors ${
                  cg.lutEnabled
                    ? 'bg-sky-950/70 border-sky-500/60 text-sky-300'
                    : 'bg-[#151b26] border-neutral-700/80 text-slate-400'
                }`}
              >
                {cg.lutEnabled ? 'LUT ATIVA' : 'LUT DESL.'}
              </button>
            </div>
          </div>
        )}

        {/* Section 3: Basic Image Adjustments */}
        {(activeSection === 'all' || activeSection === 'basic') && (
          <div className="bg-[#0b0e14] rounded-lg border border-neutral-800/80 p-3.5">
            <div className="flex items-center gap-2 mb-3 pb-2 border-b border-neutral-800/80">
              <Sliders className="w-3.5 h-3.5 text-sky-400" />
              <span className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
                Ajustes Básicos de Imagem
              </span>
            </div>

            <div className="grid grid-cols-1 @[420px]:grid-cols-2 @[680px]:grid-cols-3 gap-2.5">
              <SliderControl
                label="Exposição"
                min={-2}
                max={2}
                step={0.05}
                value={cg.exposure}
                unit="EV"
                onChange={(val) => update({ exposure: val })}
                onReset={() => update({ exposure: 0 })}
              />
              <SliderControl
                label="Contraste"
                min={-50}
                max={50}
                step={1}
                value={cg.contrast}
                unit="%"
                onChange={(val) => update({ contrast: val })}
                onReset={() => update({ contrast: 0 })}
              />
              <SliderControl
                label="Saturação"
                min={-100}
                max={100}
                step={1}
                value={cg.saturation}
                unit="%"
                onChange={(val) => update({ saturation: val })}
                onReset={() => update({ saturation: 0 })}
              />
              <SliderControl
                label="Luminância"
                min={-50}
                max={50}
                step={1}
                value={cg.brightness}
                unit="%"
                onChange={(val) => update({ brightness: val })}
                onReset={() => update({ brightness: 0 })}
              />
              <SliderControl
                label="Temperatura (Kelvin)"
                min={-100}
                max={100}
                step={1}
                value={cg.temperature}
                unit=""
                onChange={(val) => update({ temperature: val })}
                onReset={() => update({ temperature: 0 })}
              />
              <SliderControl
                label="Matiz Verde/Magenta"
                min={-100}
                max={100}
                step={1}
                value={cg.tint}
                unit=""
                onChange={(val) => update({ tint: val })}
                onReset={() => update({ tint: 0 })}
              />
              <SliderControl
                label="Altas Luzes"
                min={-100}
                max={100}
                step={1}
                value={cg.highlights}
                unit="%"
                onChange={(val) => update({ highlights: val })}
                onReset={() => update({ highlights: 0 })}
              />
              <SliderControl
                label="Sombras"
                min={-100}
                max={100}
                step={1}
                value={cg.shadows}
                unit="%"
                onChange={(val) => update({ shadows: val })}
                onReset={() => update({ shadows: 0 })}
              />
              <SliderControl
                label="Desvio de Matiz (Hue)"
                min={0}
                max={360}
                step={1}
                value={cg.hue}
                unit="°"
                onChange={(val) => update({ hue: val })}
                onReset={() => update({ hue: 0 })}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface ColorWheelControlProps {
  title: string;
  subtitle: string;
  value: ColorWheelVal;
  onChange: (val: ColorWheelVal) => void;
  onReset: () => void;
}

const ColorWheelControl: React.FC<ColorWheelControlProps> = ({
  title,
  subtitle,
  value,
  onChange,
  onReset,
}) => {
  const wheelRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const lastWheelTapRef = useRef<{ time: number; x: number; y: number }>({
    time: 0,
    x: 0,
    y: 0,
  });
  const lastWheelUpTimeRef = useRef<number>(0);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const now = performance.now();
    const prev = lastWheelTapRef.current;
    const dist = Math.hypot(e.clientX - prev.x, e.clientY - prev.y);
    if (
      e.button === 0 &&
      lastWheelUpTimeRef.current >= prev.time &&
      now - prev.time < 380 &&
      dist <= 10
    ) {
      e.preventDefault();
      lastWheelTapRef.current = { time: 0, x: 0, y: 0 };
      setIsDragging(false);
      onChange({ ...value, r: 0, g: 0, b: 0 });
      return;
    }

    lastWheelTapRef.current = { time: now, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    handlePointerMove(e);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!wheelRef.current) return;
    const rect = wheelRef.current.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const px = e.clientX - rect.left - cx;
    const py = e.clientY - rect.top - cy;

    const radius = rect.width / 2;
    const dist = Math.sqrt(px * px + py * py);
    const mag = Math.min(1, dist / radius) * 0.5;
    // CSS conic-gradient 0deg is at 12 o'clock (Red), 120deg at 4 o'clock (Green), 240deg at 8 o'clock (Blue)
    const theta = Math.atan2(px, -py);

    const r = mag * Math.cos(theta);
    const g = mag * Math.cos(theta - (2 * Math.PI) / 3);
    const b = mag * Math.cos(theta + (2 * Math.PI) / 3);

    onChange({
      ...value,
      r: Math.round(r * 100) / 100,
      g: Math.round(g * 100) / 100,
      b: Math.round(b * 100) / 100,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    lastWheelUpTimeRef.current = performance.now();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDragging(false);
  };

  const dotX = 50 + ((value.g - value.b) / 1.73205) * 84;
  const dotY = 50 - value.r * 84;

  return (
    <div className="min-w-0 overflow-hidden flex flex-col items-center bg-[#080a0f] p-3 rounded-lg border border-neutral-800/80 text-center">
      <div className="flex items-center justify-between gap-2 w-full mb-1 min-w-0">
        <span className="text-xs font-semibold text-slate-200 truncate">{title}</span>
        <button
          onClick={onReset}
          className="text-[10px] text-slate-500 hover:text-slate-300 font-mono shrink-0"
        >
          Zerar
        </button>
      </div>
      <p className="text-[10px] text-slate-500 mb-3 w-full text-left truncate">{subtitle}</p>

      <div
        ref={wheelRef}
        onPointerDown={handlePointerDown}
        onPointerMove={isDragging ? handlePointerMove : undefined}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={() => onChange({ ...value, r: 0, g: 0, b: 0 })}
        title="Arraste para ajustar o balanço de cor (Duplo clique para centralizar)"
        className="w-full max-w-[132px] aspect-square mx-auto rounded-full relative cursor-crosshair border-2 border-neutral-700 shadow-inner overflow-hidden select-none touch-none shrink-0"
        style={{
          background:
            'radial-gradient(circle, #808080 0%, transparent 70%), conic-gradient(from 0deg, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
        }}
      >
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-full h-px bg-black/40" />
          <div className="h-full w-px bg-black/40 absolute" />
        </div>

        <div
          className="absolute w-3.5 h-3.5 rounded-full border-2 border-white bg-black/50 shadow-md -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          style={{
            left: `${Math.max(5, Math.min(95, dotX))}%`,
            top: `${Math.max(5, Math.min(95, dotY))}%`,
          }}
        />
      </div>

      <div className="w-full mt-3 flex items-center gap-2 min-w-0">
        <span className="text-[10px] font-mono text-slate-400 shrink-0">Y</span>
        <RangeSlider
          min={-1}
          max={1}
          step={0.02}
          value={value.luma}
          onChange={(e) => onChange({ ...value, luma: parseFloat(e.target.value) })}
          onReset={() => onChange({ ...value, luma: 0 })}
          className="flex-1 min-w-0 cursor-pointer"
          title="Deslocamento de Luminância (Duplo clique para 0)"
        />
        <span className="text-[10px] font-mono tabular-nums text-slate-300 w-9 text-right shrink-0">
          {value.luma > 0 ? `+${value.luma}` : value.luma}
        </span>
      </div>

      <div className="w-full mt-2 grid grid-cols-3 gap-1 text-[9px] font-mono tabular-nums">
        <div className="bg-[#0e1219] p-1 rounded text-rose-400 truncate">R {value.r}</div>
        <div className="bg-[#0e1219] p-1 rounded text-emerald-400 truncate">G {value.g}</div>
        <div className="bg-[#0e1219] p-1 rounded text-sky-400 truncate">B {value.b}</div>
      </div>
    </div>
  );
};

interface SliderControlProps {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  unit: string;
  onChange: (val: number) => void;
  onReset: () => void;
}

const SliderControl: React.FC<SliderControlProps> = ({
  label,
  min,
  max,
  step,
  value,
  unit,
  onChange,
  onReset,
}) => {
  return (
    <div className="flex flex-col gap-1.5 bg-[#080a0f] p-2.5 rounded-lg border border-neutral-800/80">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-300">{label}</span>
        <div className="flex items-center gap-1.5 font-mono tabular-nums">
          <span className="text-sky-300 font-semibold">
            {value > 0 ? `+${value}` : value}
            {unit}
          </span>
          <button
            onClick={onReset}
            className="text-[10px] text-slate-500 hover:text-slate-300"
            title="Redefinir parâmetro"
          >
            ↺
          </button>
        </div>
      </div>
      <RangeSlider
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        onReset={onReset}
        className="w-full cursor-pointer"
        title={`${label} (Duplo clique para redefinir)`}
      />
    </div>
  );
};
