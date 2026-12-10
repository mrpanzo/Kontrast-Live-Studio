/**
 * EffectsRackPanel Component - Kontrast Live Studio
 * Per-input audio filter drawer (Parametric EQ, De-esser, High-Pass,
 * Compressor, Noise Gate, Brickwall Limiter) synced with AudioDspFilters.
 */

import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Power,
  X,
  SlidersHorizontal,
  RotateCcw,
} from 'lucide-react';
import {
  AudioChannel,
  AudioDspFilters,
  AudioEffectSlot,
  AudioEffectType,
} from '../../types';
import { audioMixer } from '../../engine/audioMixer';
import { RangeSlider } from '../common/RangeSlider';

interface EffectsRackPanelProps {
  channels: AudioChannel[];
  selectedChannelId: string;
  onSelectChannel: (channelId: string) => void;
  onPanChange?: (channelId: string, pan: number) => void;
  onUpdateFilters: (channelId: string, filters: AudioDspFilters) => void;
  onClose: () => void;
  className?: string;
  headerTitle?: string;
}

export const DEFAULT_RACK_DSP: AudioDspFilters = {
  eqEnabled: false,
  eqLow: 0,
  eqMid: 0,
  eqHigh: 0,
  parametricBands: {
    lowFreq: 100,
    lowGain: 0,
    midFreq: 1000,
    midGain: 0,
    midQ: 1.0,
    highFreq: 8000,
    highGain: 0,
  },
  compressorEnabled: false,
  compressorThreshold: -18,
  compressorRatio: 4,
  noiseGateEnabled: false,
  noiseGateThreshold: -42,
  noiseGateAttackMs: 8,
  noiseGateReleaseMs: 180,
  deEsserEnabled: false,
  deEsserFrequency: 6500,
  deEsserThreshold: -24,
  deEsserReduction: 6,
  highPassEnabled: false,
  highPassFreq: 80,
  limiterEnabled: false,
  limiterCeiling: -1.0,
  effectsChain: [],
  activeChainPreset: 'Custom',
};

interface EffectTemplate {
  type: AudioEffectType;
  name: string;
  shortLabel: string;
  defaultParams: Record<string, number>;
}

const EFFECT_TEMPLATES: EffectTemplate[] = [
  {
    type: 'parametric_eq',
    name: 'Parametric EQ (3-Band)',
    shortLabel: 'Parametric EQ',
    defaultParams: {
      lowFreq: 100,
      lowGain: 1.5,
      midFreq: 1200,
      midGain: 2.0,
      midQ: 1.2,
      highFreq: 8000,
      highGain: 1.5,
    },
  },
  {
    type: 'compressor',
    name: 'Dynamics Compressor',
    shortLabel: 'Compressor',
    defaultParams: {
      threshold: -18,
      ratio: 4,
    },
  },
  {
    type: 'noise_gate',
    name: 'Noise Gate',
    shortLabel: 'Noise Gate',
    defaultParams: {
      threshold: -42,
      attackMs: 8,
      releaseMs: 180,
    },
  },
  {
    type: 'de_esser',
    name: 'De-Esser (Sibilance Control)',
    shortLabel: 'De-Esser',
    defaultParams: {
      frequency: 6500,
      threshold: -24,
      reduction: 6,
    },
  },
  {
    type: 'high_pass',
    name: 'High-Pass Filter (Rumble Cut)',
    shortLabel: 'High-Pass',
    defaultParams: {
      frequency: 85,
    },
  },
  {
    type: 'limiter',
    name: 'Brickwall Limiter',
    shortLabel: 'Limiter',
    defaultParams: {
      ceiling: -1.0,
    },
  },
];

interface ChainPreset {
  id: string;
  name: string;
  slots: Omit<AudioEffectSlot, 'id'>[];
}

const CHAIN_PRESETS: ChainPreset[] = [
  {
    id: 'broadcast_vocal',
    name: 'Broadcast Vocal',
    slots: [
      { type: 'high_pass', name: 'High-Pass Filter (Rumble Cut)', enabled: true, params: { frequency: 85 } },
      {
        type: 'parametric_eq',
        name: 'Parametric EQ (3-Band)',
        enabled: true,
        params: { lowFreq: 110, lowGain: 2.0, midFreq: 1400, midGain: 2.5, midQ: 1.1, highFreq: 8500, highGain: 2.0 },
      },
      { type: 'de_esser', name: 'De-Esser (Sibilance Control)', enabled: true, params: { frequency: 6500, threshold: -22, reduction: 6 } },
      { type: 'compressor', name: 'Dynamics Compressor', enabled: true, params: { threshold: -18, ratio: 4 } },
      { type: 'noise_gate', name: 'Noise Gate', enabled: true, params: { threshold: -44, attackMs: 6, releaseMs: 160 } },
    ],
  },
  {
    id: 'podcast_crisp',
    name: 'Podcast Crisp',
    slots: [
      { type: 'high_pass', name: 'High-Pass Filter (Rumble Cut)', enabled: true, params: { frequency: 100 } },
      {
        type: 'parametric_eq',
        name: 'Parametric EQ (3-Band)',
        enabled: true,
        params: { lowFreq: 100, lowGain: -1.5, midFreq: 2000, midGain: 3.0, midQ: 1.4, highFreq: 9000, highGain: 2.5 },
      },
      { type: 'de_esser', name: 'De-Esser (Sibilance Control)', enabled: true, params: { frequency: 7200, threshold: -24, reduction: 5 } },
      { type: 'compressor', name: 'Dynamics Compressor', enabled: true, params: { threshold: -16, ratio: 3.5 } },
    ],
  },
  {
    id: 'de_sibilance',
    name: 'De-Sibilance Focus',
    slots: [
      {
        type: 'parametric_eq',
        name: 'Parametric EQ (3-Band)',
        enabled: true,
        params: { lowFreq: 100, lowGain: 1.0, midFreq: 1000, midGain: 1.5, midQ: 1.0, highFreq: 7500, highGain: -1.0 },
      },
      { type: 'de_esser', name: 'De-Esser (Sibilance Control)', enabled: true, params: { frequency: 6000, threshold: -28, reduction: 8.5 } },
      { type: 'compressor', name: 'Dynamics Compressor', enabled: true, params: { threshold: -20, ratio: 4.5 } },
    ],
  },
  {
    id: 'master_polish',
    name: 'Master Bus Polish',
    slots: [
      {
        type: 'parametric_eq',
        name: 'Parametric EQ (3-Band)',
        enabled: true,
        params: { lowFreq: 90, lowGain: 1.0, midFreq: 1000, midGain: 0.5, midQ: 0.8, highFreq: 10000, highGain: 1.5 },
      },
      { type: 'compressor', name: 'Dynamics Compressor', enabled: true, params: { threshold: -14, ratio: 2.5 } },
      { type: 'limiter', name: 'Brickwall Limiter', enabled: true, params: { ceiling: -1.0 } },
    ],
  },
];

function createSlotId(type: AudioEffectType): string {
  return `fx_${type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function hydrateEffectsChain(dsp: AudioDspFilters): AudioEffectSlot[] {
  if (dsp.effectsChain && dsp.effectsChain.length > 0) {
    return dsp.effectsChain;
  }
  const derived: AudioEffectSlot[] = [];
  if (dsp.highPassEnabled) {
    derived.push({
      id: `fx_hp_init`,
      type: 'high_pass',
      name: 'High-Pass Filter (Rumble Cut)',
      enabled: true,
      params: { frequency: dsp.highPassFreq ?? 80 },
    });
  }
  if (dsp.eqEnabled || dsp.eqLow !== 0 || dsp.eqMid !== 0 || dsp.eqHigh !== 0) {
    const p = dsp.parametricBands;
    derived.push({
      id: `fx_eq_init`,
      type: 'parametric_eq',
      name: 'Parametric EQ (3-Band)',
      enabled: Boolean(dsp.eqEnabled),
      params: {
        lowFreq: p?.lowFreq ?? 100,
        lowGain: p?.lowGain ?? dsp.eqLow ?? 0,
        midFreq: p?.midFreq ?? 1000,
        midGain: p?.midGain ?? dsp.eqMid ?? 0,
        midQ: p?.midQ ?? 1.0,
        highFreq: p?.highFreq ?? 8000,
        highGain: p?.highGain ?? dsp.eqHigh ?? 0,
      },
    });
  }
  if (dsp.deEsserEnabled) {
    derived.push({
      id: `fx_deess_init`,
      type: 'de_esser',
      name: 'De-Esser (Sibilance Control)',
      enabled: true,
      params: {
        frequency: dsp.deEsserFrequency ?? 6500,
        threshold: dsp.deEsserThreshold ?? -24,
        reduction: dsp.deEsserReduction ?? 6,
      },
    });
  }
  if (dsp.compressorEnabled) {
    derived.push({
      id: `fx_comp_init`,
      type: 'compressor',
      name: 'Dynamics Compressor',
      enabled: true,
      params: {
        threshold: dsp.compressorThreshold ?? -18,
        ratio: dsp.compressorRatio ?? 4,
      },
    });
  }
  if (dsp.noiseGateEnabled) {
    derived.push({
      id: `fx_gate_init`,
      type: 'noise_gate',
      name: 'Noise Gate',
      enabled: true,
      params: {
        threshold: dsp.noiseGateThreshold ?? -42,
        attackMs: dsp.noiseGateAttackMs ?? 8,
        releaseMs: dsp.noiseGateReleaseMs ?? 180,
      },
    });
  }
  if (dsp.limiterEnabled) {
    derived.push({
      id: `fx_lim_init`,
      type: 'limiter',
      name: 'Brickwall Limiter',
      enabled: true,
      params: { ceiling: dsp.limiterCeiling ?? -1.0 },
    });
  }
  return derived;
}

function syncChainToFilters(
  base: AudioDspFilters,
  chain: AudioEffectSlot[],
  presetLabel?: string
): AudioDspFilters {
  const next: AudioDspFilters = {
    ...DEFAULT_RACK_DSP,
    ...base,
    effectsChain: chain,
    activeChainPreset: presetLabel ?? 'Custom',
    highPassEnabled: false,
    eqEnabled: false,
    deEsserEnabled: false,
    compressorEnabled: false,
    noiseGateEnabled: false,
    limiterEnabled: false,
  };

  for (const slot of chain) {
    switch (slot.type) {
      case 'high_pass': {
        next.highPassFreq = slot.params.frequency ?? 80;
        if (slot.enabled) next.highPassEnabled = true;
        break;
      }
      case 'parametric_eq': {
        const lowGain = slot.params.lowGain ?? 0;
        const midGain = slot.params.midGain ?? 0;
        const highGain = slot.params.highGain ?? 0;
        next.eqLow = lowGain;
        next.eqMid = midGain;
        next.eqHigh = highGain;
        next.parametricBands = {
          lowFreq: slot.params.lowFreq ?? 100,
          lowGain,
          midFreq: slot.params.midFreq ?? 1000,
          midGain,
          midQ: slot.params.midQ ?? 1.0,
          highFreq: slot.params.highFreq ?? 8000,
          highGain,
        };
        if (slot.enabled) next.eqEnabled = true;
        break;
      }
      case 'de_esser': {
        next.deEsserFrequency = slot.params.frequency ?? 6500;
        next.deEsserThreshold = slot.params.threshold ?? -24;
        next.deEsserReduction = slot.params.reduction ?? 6;
        if (slot.enabled) next.deEsserEnabled = true;
        break;
      }
      case 'compressor': {
        next.compressorThreshold = slot.params.threshold ?? -18;
        next.compressorRatio = slot.params.ratio ?? 4;
        if (slot.enabled) next.compressorEnabled = true;
        break;
      }
      case 'noise_gate': {
        next.noiseGateThreshold = slot.params.threshold ?? -42;
        next.noiseGateAttackMs = slot.params.attackMs ?? 8;
        next.noiseGateReleaseMs = slot.params.releaseMs ?? 180;
        if (slot.enabled) next.noiseGateEnabled = true;
        break;
      }
      case 'limiter': {
        next.limiterCeiling = slot.params.ceiling ?? -1.0;
        if (slot.enabled) next.limiterEnabled = true;
        break;
      }
    }
  }

  return next;
}

function summarizeSlot(slot: AudioEffectSlot): string {
  switch (slot.type) {
    case 'high_pass':
      return `${Math.round(slot.params.frequency ?? 80)} Hz cutoff`;
    case 'parametric_eq': {
      const l = (slot.params.lowGain ?? 0).toFixed(1);
      const m = (slot.params.midGain ?? 0).toFixed(1);
      const h = (slot.params.highGain ?? 0).toFixed(1);
      return `L ${l} / M ${m} / H ${h} dB`;
    }
    case 'de_esser':
      return `${((slot.params.frequency ?? 6500) / 1000).toFixed(1)} kHz · -${(slot.params.reduction ?? 6).toFixed(1)} dB`;
    case 'compressor':
      return `${Math.round(slot.params.threshold ?? -18)} dB · ${(slot.params.ratio ?? 4).toFixed(1)}:1`;
    case 'noise_gate':
      return `${Math.round(slot.params.threshold ?? -42)} dB · ${Math.round(slot.params.attackMs ?? 8)}/${Math.round(slot.params.releaseMs ?? 180)} ms`;
    case 'limiter':
      return `${(slot.params.ceiling ?? -1.0).toFixed(1)} dBFS ceiling`;
  }
}

export const EffectsRackPanel: React.FC<EffectsRackPanelProps> = ({
  channels,
  selectedChannelId,
  onSelectChannel,
  onPanChange,
  onUpdateFilters,
  onClose,
  className = 'w-[380px] xl:w-[420px] shrink-0 border-l border-neutral-800/80',
  headerTitle = 'Filtros de Áudio',
}) => {
  const channel = channels.find((c) => c.id === selectedChannelId) || channels[0] || null;
  const [expandedSlotId, setExpandedSlotId] = useState<string | null>(null);
  const [selectedAddType, setSelectedAddType] = useState<AudioEffectType>('parametric_eq');

  if (!channel) return null;

  const baseDsp: AudioDspFilters = {
    ...DEFAULT_RACK_DSP,
    ...(channel.dspFilters || {}),
  };
  const chain = hydrateEffectsChain(baseDsp);
  const activeCount = chain.filter((s) => s.enabled).length;
  const grDb = Math.abs(channel.compressorReductionDb || 0);
  const grPct = Math.min(100, (grDb / 24) * 100);
  const gateOpen = baseDsp.noiseGateEnabled ? channel.noiseGateOpen !== false : true;

  const commitChain = (nextChain: AudioEffectSlot[], presetLabel?: string) => {
    const nextFilters = syncChainToFilters(baseDsp, nextChain, presetLabel);
    onUpdateFilters(channel.id, nextFilters);
    audioMixer.updateDspFilters(channel.id, nextFilters);
  };

  const handleLoadPreset = (preset: ChainPreset) => {
    const nextChain: AudioEffectSlot[] = preset.slots.map((s) => ({
      ...s,
      id: createSlotId(s.type),
      params: { ...s.params },
    }));
    commitChain(nextChain, preset.name);
    if (nextChain[0]) setExpandedSlotId(nextChain[0].id);
  };

  const handleAddEffect = (type: AudioEffectType) => {
    const tpl = EFFECT_TEMPLATES.find((t) => t.type === type);
    if (!tpl) return;
    const newSlot: AudioEffectSlot = {
      id: createSlotId(tpl.type),
      type: tpl.type,
      name: tpl.name,
      enabled: true,
      params: { ...tpl.defaultParams },
    };
    const nextChain = [...chain, newSlot];
    commitChain(nextChain, 'Custom');
    setExpandedSlotId(newSlot.id);
  };

  const handleToggleSlot = (slotId: string) => {
    const nextChain = chain.map((s) =>
      s.id === slotId ? { ...s, enabled: !s.enabled } : s
    );
    commitChain(nextChain, baseDsp.activeChainPreset);
  };

  const handleRemoveSlot = (slotId: string) => {
    const nextChain = chain.filter((s) => s.id !== slotId);
    if (expandedSlotId === slotId) setExpandedSlotId(null);
    commitChain(nextChain, 'Custom');
  };

  const handleMoveSlot = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= chain.length) return;
    const nextChain = [...chain];
    const [moved] = nextChain.splice(index, 1);
    nextChain.splice(targetIndex, 0, moved);
    commitChain(nextChain, baseDsp.activeChainPreset);
  };

  const handleParamChange = (slotId: string, key: string, value: number) => {
    const nextChain = chain.map((s) =>
      s.id === slotId ? { ...s, params: { ...s.params, [key]: value } } : s
    );
    commitChain(nextChain, 'Custom');
  };

  const handleClearChain = () => {
    setExpandedSlotId(null);
    commitChain([], 'Bypassed');
  };

  return (
    <aside className={`${className} bg-[#0b0e14] flex flex-col min-h-0 select-none`}>
      {/* Input / Master Filters Header */}
      <div className="h-9 px-3 border-b border-neutral-800/80 flex items-center justify-between gap-2 shrink-0 bg-[#10151e]">
        <div className="flex items-center gap-2 min-w-0">
          <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="text-xs font-semibold text-slate-100 whitespace-nowrap truncate">
            {headerTitle}
          </span>
          <span className="text-[11px] font-mono tabular-nums text-slate-400 whitespace-nowrap">
            · {activeCount}/{chain.length} ativos
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <select
            value={channel.id}
            onChange={(e) => onSelectChannel(e.target.value)}
            className="bg-[#080a0f] border border-neutral-700/80 rounded px-2 py-0.5 text-[11px] font-mono text-slate-200 max-w-[135px] truncate focus:outline-none focus:border-neutral-500"
            title="Switch Audio Input"
          >
            {channels.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <button
            onClick={handleClearChain}
            className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
            title="Clear all filters on this input"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
            title="Close Input Filters"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Add Filter & Chain Presets Bar */}
      <div className="px-3 py-2 border-b border-neutral-800/80 space-y-2 shrink-0 bg-[#0e1219]">
        <div className="flex items-center gap-1.5">
          <select
            value={selectedAddType}
            onChange={(e) => setSelectedAddType(e.target.value as AudioEffectType)}
            className="flex-1 min-w-0 bg-[#080a0f] border border-neutral-800 rounded px-2 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-neutral-600"
            title="Choose filter to add to this audio input"
          >
            {EFFECT_TEMPLATES.map((tpl) => (
              <option key={tpl.type} value={tpl.type}>
                {tpl.name}
              </option>
            ))}
          </select>
          <button
            onClick={() => handleAddEffect(selectedAddType)}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            <Plus className="w-3 h-3" />
            <span>Add Filter</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto">
          <span className="text-[10px] font-mono text-slate-500 whitespace-nowrap shrink-0">
            Presets:
          </span>
          {CHAIN_PRESETS.map((preset) => {
            const isSelected = baseDsp.activeChainPreset === preset.name;
            return (
              <button
                key={preset.id}
                onClick={() => handleLoadPreset(preset)}
                className={`px-2 py-0.5 rounded text-[11px] font-medium border whitespace-nowrap shrink-0 transition-colors ${
                  isSelected
                    ? 'bg-[#1a2230] border-neutral-600 text-sky-300'
                    : 'bg-[#080a0f] border-neutral-800 text-slate-300 hover:border-neutral-700 hover:bg-[#151b26]'
                }`}
                title={`Apply ${preset.name} filter chain to ${channel.name}`}
              >
                {preset.name}
              </button>
            );
          })}
        </div>

        {/* Channel Stereo Pan Control (inside Filters) */}
        {onPanChange && (
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400 bg-[#080a0f] px-2.5 py-1 rounded border border-neutral-800/80">
            <span className="text-slate-400 font-semibold shrink-0">PAN</span>
            <RangeSlider
              min={-1}
              max={1}
              step={0.1}
              value={channel.pan}
              onChange={(e) => onPanChange(channel.id, parseFloat(e.target.value))}
              onReset={() => onPanChange(channel.id, 0)}
              className="flex-1 cursor-pointer"
              title="Balanço Estéreo (Clique duplo para centralizar)"
            />
            <button
              type="button"
              onClick={() => onPanChange(channel.id, 0)}
              className={`w-10 text-right tabular-nums transition-colors ${
                channel.pan === 0
                  ? 'text-slate-400'
                  : 'text-sky-300 hover:text-sky-200 font-semibold'
              }`}
              title="Clique para centralizar o PAN (C)"
            >
              {channel.pan === 0
                ? 'C'
                : `${channel.pan < 0 ? 'E' : 'D'} ${Math.round(Math.abs(channel.pan) * 100)}%`}
            </button>
          </div>
        )}
      </div>

      {/* Signal Chain Filter List */}
      <div className="flex-1 overflow-y-auto divide-y divide-neutral-800/80 min-h-0">
        {chain.length === 0 ? (
          <div className="p-4 text-center space-y-2.5">
            <SlidersHorizontal className="w-5 h-5 text-slate-600 mx-auto" />
            <p className="text-xs text-slate-300">
              No filters on <span className="text-sky-300 font-medium">{channel.name}</span>.
            </p>
            <p className="text-[11px] text-slate-500">
              Add only the filters this input needs without cluttering other channels.
            </p>
            <div className="flex flex-wrap justify-center gap-1.5 pt-1">
              {EFFECT_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.type}
                  onClick={() => handleAddEffect(tpl.type)}
                  className="px-2 py-1 rounded bg-[#151b26] hover:bg-neutral-800 border border-neutral-800 hover:border-neutral-600 text-[11px] text-slate-300 hover:text-sky-300 whitespace-nowrap transition-colors"
                >
                  + {tpl.shortLabel}
                </button>
              ))}
            </div>
          </div>
        ) : (
          chain.map((slot, index) => {
            const isExpanded = expandedSlotId === slot.id;
            return (
              <div
                key={slot.id}
                className={`transition-colors ${
                  slot.enabled ? 'bg-[#0b0e14]' : 'bg-[#080a0f] opacity-70'
                }`}
              >
                {/* Rack Module Row */}
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <button
                    onClick={() => setExpandedSlotId(isExpanded ? null : slot.id)}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left group"
                    title="Click to configure filter parameters"
                  >
                    <span className="text-[10px] font-mono tabular-nums text-slate-500 w-4 shrink-0">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-200 group-hover:text-sky-300 truncate transition-colors">
                        {slot.name}
                      </div>
                      <div className="text-[10px] font-mono tabular-nums text-slate-500 truncate">
                        {summarizeSlot(slot)}
                      </div>
                    </div>
                  </button>

                  {/* Slot Actions: Reorder / Bypass / Delete */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => handleMoveSlot(index, -1)}
                      disabled={index === 0}
                      className="p-1 rounded text-slate-500 hover:text-slate-200 hover:bg-slate-800 disabled:opacity-25 disabled:pointer-events-none transition-colors"
                      title="Move earlier in chain"
                    >
                      <ChevronUp className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => handleMoveSlot(index, 1)}
                      disabled={index === chain.length - 1}
                      className="p-1 rounded text-slate-500 hover:text-slate-200 hover:bg-slate-800 disabled:opacity-25 disabled:pointer-events-none transition-colors"
                      title="Move later in chain"
                    >
                      <ChevronDown className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => handleToggleSlot(slot.id)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold border flex items-center gap-1 transition-colors ${
                        slot.enabled
                          ? 'bg-[#1a2230] border-neutral-600 text-sky-300'
                          : 'bg-[#151b26] border-neutral-800 text-slate-500 hover:text-slate-300'
                      }`}
                      title={slot.enabled ? 'Bypass filter' : 'Enable filter'}
                    >
                      <Power className="w-2.5 h-2.5" />
                      <span>{slot.enabled ? 'ON' : 'BYP'}</span>
                    </button>
                    <button
                      onClick={() => handleRemoveSlot(slot.id)}
                      className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-slate-800 transition-colors"
                      title="Remove filter from input"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Expanded Parameter Controls */}
                {isExpanded && (
                  <div className="px-3 pb-2.5 pt-1.5 border-t border-neutral-800/70 bg-[#0e1219] space-y-2">
                    {slot.type === 'parametric_eq' && (
                      <div className="grid grid-cols-3 gap-2">
                        {/* Low Band */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] font-mono tabular-nums">
                            <span className="text-slate-400">Low {Math.round(slot.params.lowFreq ?? 100)}Hz</span>
                            <span className="text-sky-300">{(slot.params.lowGain ?? 0).toFixed(1)}dB</span>
                          </div>
                          <RangeSlider
                            min={-12}
                            max={12}
                            step={0.5}
                            value={slot.params.lowGain ?? 0}
                            onChange={(e) => handleParamChange(slot.id, 'lowGain', parseFloat(e.target.value))}
                            onReset={() => handleParamChange(slot.id, 'lowGain', 0)}
                            className="w-full h-1 cursor-pointer"
                            title="Low Shelf Gain (Double-click to reset 0 dB)"
                          />
                          <RangeSlider
                            min={40}
                            max={300}
                            step={5}
                            value={slot.params.lowFreq ?? 100}
                            onChange={(e) => handleParamChange(slot.id, 'lowFreq', parseFloat(e.target.value))}
                            onReset={() => handleParamChange(slot.id, 'lowFreq', 100)}
                            className="w-full h-1 accent-slate-500 cursor-pointer"
                            title="Low Shelf Frequency (Double-click to reset 100 Hz)"
                          />
                        </div>

                        {/* Mid Band */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] font-mono tabular-nums">
                            <span className="text-slate-400">Mid {Math.round(slot.params.midFreq ?? 1000)}Hz</span>
                            <span className="text-sky-300">{(slot.params.midGain ?? 0).toFixed(1)}dB</span>
                          </div>
                          <RangeSlider
                            min={-12}
                            max={12}
                            step={0.5}
                            value={slot.params.midGain ?? 0}
                            onChange={(e) => handleParamChange(slot.id, 'midGain', parseFloat(e.target.value))}
                            onReset={() => handleParamChange(slot.id, 'midGain', 0)}
                            className="w-full h-1 cursor-pointer"
                            title="Mid Peaking Gain (Double-click to reset 0 dB)"
                          />
                          <RangeSlider
                            min={300}
                            max={4000}
                            step={50}
                            value={slot.params.midFreq ?? 1000}
                            onChange={(e) => handleParamChange(slot.id, 'midFreq', parseFloat(e.target.value))}
                            onReset={() => handleParamChange(slot.id, 'midFreq', 1000)}
                            className="w-full h-1 accent-slate-500 cursor-pointer"
                            title="Mid Peaking Center Frequency (Double-click to reset 1000 Hz)"
                          />
                        </div>

                        {/* High Band */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] font-mono tabular-nums">
                            <span className="text-slate-400">High {((slot.params.highFreq ?? 8000) / 1000).toFixed(1)}k</span>
                            <span className="text-sky-300">{(slot.params.highGain ?? 0).toFixed(1)}dB</span>
                          </div>
                          <RangeSlider
                            min={-12}
                            max={12}
                            step={0.5}
                            value={slot.params.highGain ?? 0}
                            onChange={(e) => handleParamChange(slot.id, 'highGain', parseFloat(e.target.value))}
                            onReset={() => handleParamChange(slot.id, 'highGain', 0)}
                            className="w-full h-1 cursor-pointer"
                            title="High Shelf Gain (Double-click to reset 0 dB)"
                          />
                          <RangeSlider
                            min={3000}
                            max={16000}
                            step={250}
                            value={slot.params.highFreq ?? 8000}
                            onChange={(e) => handleParamChange(slot.id, 'highFreq', parseFloat(e.target.value))}
                            onReset={() => handleParamChange(slot.id, 'highFreq', 8000)}
                            className="w-full h-1 accent-slate-500 cursor-pointer"
                            title="High Shelf Frequency (Double-click to reset 8000 Hz)"
                          />
                        </div>
                      </div>
                    )}

                    {slot.type === 'de_esser' && (
                      <div className="grid grid-cols-3 gap-2">
                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] font-mono tabular-nums">
                            <span className="text-slate-400">Freq</span>
                            <span className="text-sky-300">{((slot.params.frequency ?? 6500) / 1000).toFixed(1)}kHz</span>
                          </div>
                          <RangeSlider
                            min={4000}
                            max={10000}
                            step={100}
                            value={slot.params.frequency ?? 6500}
                            onChange={(e) => handleParamChange(slot.id, 'frequency', parseFloat(e.target.value))}
                            onReset={() => handleParamChange(slot.id, 'frequency', 6500)}
                            className="w-full h-1 cursor-pointer"
                            title="Sibilance Frequency (Double-click to reset 6.5 kHz)"
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] font-mono tabular-nums">
                            <span className="text-slate-400">Thresh</span>
                            <span className="text-sky-300">{Math.round(slot.params.threshold ?? -24)}dB</span>
                          </div>
                          <RangeSlider
                            min={-48}
                            max={0}
                            step={1}
                            value={slot.params.threshold ?? -24}
                            onChange={(e) => handleParamChange(slot.id, 'threshold', parseFloat(e.target.value))}
                            onReset={() => handleParamChange(slot.id, 'threshold', -24)}
                            className="w-full h-1 cursor-pointer"
                            title="De-Esser Threshold (Double-click to reset -24 dB)"
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] font-mono tabular-nums">
                            <span className="text-slate-400">Cut</span>
                            <span className="text-sky-300">-{((slot.params.reduction ?? 6)).toFixed(1)}dB</span>
                          </div>
                          <RangeSlider
                            min={0}
                            max={12}
                            step={0.5}
                            value={slot.params.reduction ?? 6}
                            onChange={(e) => handleParamChange(slot.id, 'reduction', parseFloat(e.target.value))}
                            onReset={() => handleParamChange(slot.id, 'reduction', 6)}
                            className="w-full h-1 cursor-pointer"
                            title="Sibilance Reduction (Double-click to reset 6.0 dB)"
                          />
                        </div>
                      </div>
                    )}

                    {slot.type === 'high_pass' && (
                      <div className="space-y-1">
                        <div className="flex justify-between text-[10px] font-mono tabular-nums">
                          <span className="text-slate-400">Cutoff Frequency</span>
                          <span className="text-sky-300">{Math.round(slot.params.frequency ?? 85)} Hz</span>
                        </div>
                        <RangeSlider
                          min={40}
                          max={250}
                          step={5}
                          value={slot.params.frequency ?? 85}
                          onChange={(e) => handleParamChange(slot.id, 'frequency', parseFloat(e.target.value))}
                          onReset={() => handleParamChange(slot.id, 'frequency', 85)}
                          className="w-full h-1 cursor-pointer"
                          title="Cutoff Frequency (Double-click to reset 85 Hz)"
                        />
                      </div>
                    )}

                    {slot.type === 'compressor' && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <div className="flex justify-between text-[10px] font-mono tabular-nums">
                              <span className="text-slate-400">Threshold</span>
                              <span className="text-sky-300">{Math.round(slot.params.threshold ?? -18)} dB</span>
                            </div>
                            <RangeSlider
                              min={-60}
                              max={0}
                              step={1}
                              value={slot.params.threshold ?? -18}
                              onChange={(e) => handleParamChange(slot.id, 'threshold', parseFloat(e.target.value))}
                              onReset={() => handleParamChange(slot.id, 'threshold', -18)}
                              className="w-full h-1 cursor-pointer"
                              title="Compressor Threshold (Double-click to reset -18 dB)"
                            />
                          </div>
                          <div className="space-y-1">
                            <div className="flex justify-between text-[10px] font-mono tabular-nums">
                              <span className="text-slate-400">Ratio</span>
                              <span className="text-sky-300">{(slot.params.ratio ?? 4).toFixed(1)}:1</span>
                            </div>
                            <RangeSlider
                              min={1}
                              max={20}
                              step={0.5}
                              value={slot.params.ratio ?? 4}
                              onChange={(e) => handleParamChange(slot.id, 'ratio', parseFloat(e.target.value))}
                              onReset={() => handleParamChange(slot.id, 'ratio', 4)}
                              className="w-full h-1 cursor-pointer"
                              title="Compressor Ratio (Double-click to reset 4.0:1)"
                            />
                          </div>
                        </div>

                        <div className="space-y-0.5">
                          <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500">
                            <span>Gain Reduction</span>
                            <span className={grDb > 0.2 ? 'text-sky-300' : 'text-slate-500'}>
                              -{grDb.toFixed(1)} dB
                            </span>
                          </div>
                          <div className="h-1.5 w-full bg-[#080a0f] rounded-xs border border-neutral-800/80 overflow-hidden flex justify-end">
                            <div
                              className="h-full bg-sky-400 transition-all duration-75"
                              style={{ width: `${slot.enabled ? grPct : 0}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {slot.type === 'noise_gate' && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-[10px] font-mono">
                          <span className="text-slate-400">Gate State</span>
                          <span className={slot.enabled ? (gateOpen ? 'text-emerald-400' : 'text-rose-400') : 'text-slate-500'}>
                            {!slot.enabled ? 'BYPASSED' : gateOpen ? 'OPEN (PASSING)' : 'CLOSED (ATTENUATED)'}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <div className="space-y-1">
                            <div className="flex justify-between text-[10px] font-mono tabular-nums">
                              <span className="text-slate-400">Thresh</span>
                              <span className="text-sky-300">{Math.round(slot.params.threshold ?? -42)}dB</span>
                            </div>
                            <RangeSlider
                              min={-70}
                              max={-10}
                              step={1}
                              value={slot.params.threshold ?? -42}
                              onChange={(e) => handleParamChange(slot.id, 'threshold', parseFloat(e.target.value))}
                              onReset={() => handleParamChange(slot.id, 'threshold', -42)}
                              className="w-full h-1 cursor-pointer"
                              title="Gate Threshold (Double-click to reset -42 dB)"
                            />
                          </div>
                          <div className="space-y-1">
                            <div className="flex justify-between text-[10px] font-mono tabular-nums">
                              <span className="text-slate-400">Attack</span>
                              <span className="text-sky-300">{Math.round(slot.params.attackMs ?? 8)}ms</span>
                            </div>
                            <RangeSlider
                              min={1}
                              max={100}
                              step={1}
                              value={slot.params.attackMs ?? 8}
                              onChange={(e) => handleParamChange(slot.id, 'attackMs', parseFloat(e.target.value))}
                              onReset={() => handleParamChange(slot.id, 'attackMs', 8)}
                              className="w-full h-1 cursor-pointer"
                              title="Attack Time (Double-click to reset 8 ms)"
                            />
                          </div>
                          <div className="space-y-1">
                            <div className="flex justify-between text-[10px] font-mono tabular-nums">
                              <span className="text-slate-400">Release</span>
                              <span className="text-sky-300">{Math.round(slot.params.releaseMs ?? 180)}ms</span>
                            </div>
                            <RangeSlider
                              min={20}
                              max={1000}
                              step={10}
                              value={slot.params.releaseMs ?? 180}
                              onChange={(e) => handleParamChange(slot.id, 'releaseMs', parseFloat(e.target.value))}
                              onReset={() => handleParamChange(slot.id, 'releaseMs', 180)}
                              className="w-full h-1 cursor-pointer"
                              title="Release Time (Double-click to reset 180 ms)"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {slot.type === 'limiter' && (
                      <div className="space-y-1">
                        <div className="flex justify-between text-[10px] font-mono tabular-nums">
                          <span className="text-slate-400">Output Ceiling</span>
                          <span className="text-sky-300">{(slot.params.ceiling ?? -1.0).toFixed(1)} dBFS</span>
                        </div>
                        <RangeSlider
                          min={-6}
                          max={0}
                          step={0.1}
                          value={slot.params.ceiling ?? -1.0}
                          onChange={(e) => handleParamChange(slot.id, 'ceiling', parseFloat(e.target.value))}
                          onReset={() => handleParamChange(slot.id, 'ceiling', -1.0)}
                          className="w-full h-1 cursor-pointer"
                          title="Output Ceiling (Double-click to reset -1.0 dBFS)"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
