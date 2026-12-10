/**
 * AudioFiltersModal Component - Kontrast Live Studio
 * Professional Web Audio DSP Processing:
 * - 3-Band Parametric Equalizer (Low Shelf 100Hz, Peaking Mid 1kHz, High Shelf 8kHz)
 * - Dynamics Voice Compressor (Threshold, Ratio, Fast Attack, Auto-Leveling)
 * - Noise Gate (Threshold dB to eliminate ambient fan hum and room noise)
 * - Vocal Preset Profiles & Calibration Tone Generator
 */

import React, { useState } from 'react';
import {
  Sliders,
  Volume2,
  X,
  RotateCcw,
  Sparkles,
  Zap,
  Activity,
  Check,
  Radio,
  Mic,
} from 'lucide-react';
import { AudioChannel, AudioDspFilters } from '../../types';
import { audioMixer } from '../../engine/audioMixer';
import { RangeSlider } from '../common/RangeSlider';

interface AudioFiltersModalProps {
  channel: AudioChannel | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdateFilters: (channelId: string, filters: AudioDspFilters) => void;
}

const DEFAULT_FILTERS: AudioDspFilters = {
  eqEnabled: true,
  eqLow: 0,
  eqMid: 0,
  eqHigh: 0,
  compressorEnabled: true,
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

const VOCAL_PRESETS: { name: string; desc: string; filters: Partial<AudioDspFilters> }[] = [
  {
    name: 'Podcast Vocal Warmth',
    desc: 'Mild low boost (+2dB), clear speech presence (+3dB @ 1kHz), silky highs (+2dB)',
    filters: {
      eqEnabled: true,
      eqLow: 2.5,
      eqMid: 3.0,
      eqHigh: 2.0,
      compressorEnabled: true,
      compressorThreshold: -18,
      compressorRatio: 3.5,
    },
  },
  {
    name: 'Radio Broadcast Punch',
    desc: 'Heavy broadcast compression (6:1) with tight proximity effect (+4dB low)',
    filters: {
      eqEnabled: true,
      eqLow: 4.0,
      eqMid: 1.5,
      eqHigh: 3.5,
      compressorEnabled: true,
      compressorThreshold: -24,
      compressorRatio: 6.0,
    },
  },
  {
    name: 'De-Hum & Clean Speech',
    desc: 'Low cut (-4dB) to remove air conditioner and table vibrations, crisp mid presence',
    filters: {
      eqEnabled: true,
      eqLow: -4.5,
      eqMid: 2.5,
      eqHigh: 1.0,
      compressorEnabled: true,
      compressorThreshold: -16,
      compressorRatio: 4.0,
    },
  },
  {
    name: 'Flat / Bypass',
    desc: 'Linear response without any tonal alteration or compression',
    filters: {
      eqEnabled: false,
      eqLow: 0,
      eqMid: 0,
      eqHigh: 0,
      compressorEnabled: false,
      compressorThreshold: 0,
      compressorRatio: 1,
      noiseGateEnabled: false,
    },
  },
];

export const AudioFiltersModal: React.FC<AudioFiltersModalProps> = ({
  channel,
  isOpen,
  onClose,
  onUpdateFilters,
}) => {
  if (!isOpen || !channel) return null;

  const currentFilters: AudioDspFilters = channel.dspFilters || DEFAULT_FILTERS;

  const update = (partial: Partial<AudioDspFilters>) => {
    const next = { ...currentFilters, ...partial };
    onUpdateFilters(channel.id, next);
    audioMixer.updateDspFilters(channel.id, next);
  };

  const applyPreset = (preset: typeof VOCAL_PRESETS[number]) => {
    update(preset.filters);
  };

  const handleTestTone = (freq: number) => {
    audioMixer.playTestTone(freq, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200 select-none">
      <div className="w-full max-w-3xl bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="h-12 px-5 bg-neutral-950 border-b border-neutral-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-4 h-4 text-emerald-400" />
            <div>
              <h3 className="text-xs font-bold text-neutral-100 uppercase tracking-wider flex items-center gap-2">
                <span>DSP Audio Filters</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-neutral-800 text-emerald-300 border border-neutral-700">
                  {channel.name}
                </span>
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => handleTestTone(1000)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-mono border border-neutral-700 transition-colors"
              title="Play 1 kHz calibration sine tone"
            >
              <Radio className="w-3 h-3 text-emerald-400" />
              <span>1kHz Calib Tone</span>
            </button>

            <button
              onClick={() => update(DEFAULT_FILTERS)}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-mono border border-neutral-700 transition-colors"
              title="Reset all filters to default"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>

            <button
              onClick={onClose}
              className="p-1 rounded text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-6 overflow-y-auto max-h-[75vh]">
          {/* Quick Vocal Presets */}
          <div className="bg-neutral-950/70 p-3 rounded-lg border border-neutral-800">
            <span className="text-[10px] font-mono text-neutral-400 uppercase tracking-wider block mb-2">
              Broadcast Voice Presets:
            </span>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {VOCAL_PRESETS.map((p) => (
                <button
                  key={p.name}
                  onClick={() => applyPreset(p)}
                  className="px-2.5 py-2 rounded bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-left transition-colors group"
                >
                  <div className="text-xs font-bold text-neutral-200 group-hover:text-emerald-300 flex items-center justify-between">
                    <span>{p.name}</span>
                    <Sparkles className="w-3 h-3 text-emerald-400 opacity-60" />
                  </div>
                  <div className="text-[10px] text-neutral-500 mt-0.5 line-clamp-1">
                    {p.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Section 1: 3-Band Parametric Equalizer */}
          <div className="bg-neutral-950/60 rounded-xl border border-neutral-800/80 p-4">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-neutral-800/60">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-bold text-neutral-200 uppercase tracking-wider">
                  1. 3-Band Equalizer (Biquad Filters)
                </span>
              </div>

              <button
                onClick={() => update({ eqEnabled: !currentFilters.eqEnabled })}
                className={`px-2.5 py-0.5 rounded text-[11px] font-bold border transition-colors ${
                  currentFilters.eqEnabled
                    ? 'bg-emerald-950/70 border-emerald-500/70 text-emerald-300'
                    : 'bg-neutral-800 border-neutral-700 text-neutral-400'
                }`}
              >
                {currentFilters.eqEnabled ? 'EQ ACTIVE' : 'EQ BYPASS'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Low Shelf */}
              <div className="space-y-2 bg-neutral-900/80 p-3 rounded-lg border border-neutral-800">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-neutral-300 font-bold">Low Shelf (100 Hz)</span>
                  <span
                    className={`font-bold ${
                      currentFilters.eqLow > 0
                        ? 'text-emerald-400'
                        : currentFilters.eqLow < 0
                        ? 'text-rose-400'
                        : 'text-neutral-400'
                    }`}
                  >
                    {currentFilters.eqLow > 0 ? `+${currentFilters.eqLow.toFixed(1)}` : currentFilters.eqLow.toFixed(1)} dB
                  </span>
                </div>
                <RangeSlider
                  min={-12}
                  max={12}
                  step={0.5}
                  value={currentFilters.eqLow}
                  onChange={(e) => update({ eqLow: parseFloat(e.target.value) })}
                  onReset={() => update({ eqLow: 0 })}
                  className="w-full cursor-pointer accent-emerald-500"
                  title="Low Shelf Gain (Double-click to reset 0 dB)"
                />
                <div className="flex justify-between text-[10px] font-mono text-neutral-500">
                  <span>-12 dB (Cut)</span>
                  <button onClick={() => update({ eqLow: 0 })} className="hover:text-neutral-300">
                    0 dB
                  </button>
                  <span>+12 dB (Warmth)</span>
                </div>
              </div>

              {/* Peaking Mid */}
              <div className="space-y-2 bg-neutral-900/80 p-3 rounded-lg border border-neutral-800">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-neutral-300 font-bold">Mid Peaking (1 kHz)</span>
                  <span
                    className={`font-bold ${
                      currentFilters.eqMid > 0
                        ? 'text-emerald-400'
                        : currentFilters.eqMid < 0
                        ? 'text-rose-400'
                        : 'text-neutral-400'
                    }`}
                  >
                    {currentFilters.eqMid > 0 ? `+${currentFilters.eqMid.toFixed(1)}` : currentFilters.eqMid.toFixed(1)} dB
                  </span>
                </div>
                <RangeSlider
                  min={-12}
                  max={12}
                  step={0.5}
                  value={currentFilters.eqMid}
                  onChange={(e) => update({ eqMid: parseFloat(e.target.value) })}
                  onReset={() => update({ eqMid: 0 })}
                  className="w-full cursor-pointer accent-emerald-500"
                  title="Mid Peaking Gain (Double-click to reset 0 dB)"
                />
                <div className="flex justify-between text-[10px] font-mono text-neutral-500">
                  <span>-12 dB (Hollow)</span>
                  <button onClick={() => update({ eqMid: 0 })} className="hover:text-neutral-300">
                    0 dB
                  </button>
                  <span>+12 dB (Presence)</span>
                </div>
              </div>

              {/* High Shelf */}
              <div className="space-y-2 bg-neutral-900/80 p-3 rounded-lg border border-neutral-800">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-neutral-300 font-bold">High Shelf (8 kHz)</span>
                  <span
                    className={`font-bold ${
                      currentFilters.eqHigh > 0
                        ? 'text-emerald-400'
                        : currentFilters.eqHigh < 0
                        ? 'text-rose-400'
                        : 'text-neutral-400'
                    }`}
                  >
                    {currentFilters.eqHigh > 0 ? `+${currentFilters.eqHigh.toFixed(1)}` : currentFilters.eqHigh.toFixed(1)} dB
                  </span>
                </div>
                <RangeSlider
                  min={-12}
                  max={12}
                  step={0.5}
                  value={currentFilters.eqHigh}
                  onChange={(e) => update({ eqHigh: parseFloat(e.target.value) })}
                  onReset={() => update({ eqHigh: 0 })}
                  className="w-full cursor-pointer accent-emerald-500"
                  title="High Shelf Gain (Double-click to reset 0 dB)"
                />
                <div className="flex justify-between text-[10px] font-mono text-neutral-500">
                  <span>-12 dB (Dark)</span>
                  <button onClick={() => update({ eqHigh: 0 })} className="hover:text-neutral-300">
                    0 dB
                  </button>
                  <span>+12 dB (Air/Crisp)</span>
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Dynamics Voice Compressor */}
          <div className="bg-neutral-950/60 rounded-xl border border-neutral-800/80 p-4">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-neutral-800/60">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-sky-400" />
                <span className="text-xs font-bold text-neutral-200 uppercase tracking-wider">
                  2. Voice Compressor / Auto-Leveler
                </span>
              </div>

              <button
                onClick={() => update({ compressorEnabled: !currentFilters.compressorEnabled })}
                className={`px-2.5 py-0.5 rounded text-[11px] font-bold border transition-colors ${
                  currentFilters.compressorEnabled
                    ? 'bg-sky-950/70 border-sky-500/70 text-sky-300'
                    : 'bg-neutral-800 border-neutral-700 text-neutral-400'
                }`}
              >
                {currentFilters.compressorEnabled ? 'COMPRESSOR ON' : 'COMPRESSOR OFF'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Threshold */}
              <div className="space-y-2 bg-neutral-900/80 p-3 rounded-lg border border-neutral-800">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-neutral-300 font-bold">Compression Threshold</span>
                  <span className="text-sky-300 font-bold">
                    {currentFilters.compressorThreshold.toFixed(1)} dBFS
                  </span>
                </div>
                <RangeSlider
                  min={-48}
                  max={0}
                  step={1}
                  value={currentFilters.compressorThreshold}
                  onChange={(e) => update({ compressorThreshold: parseFloat(e.target.value) })}
                  onReset={() => update({ compressorThreshold: -18 })}
                  className="w-full cursor-pointer accent-sky-500"
                  title="Compression Threshold (Double-click to reset -18 dB)"
                />
                <div className="flex justify-between text-[10px] font-mono text-neutral-500">
                  <span>-48 dB (Heavy)</span>
                  <span>-18 dB (Broadcast Default)</span>
                  <span>0 dB (None)</span>
                </div>
              </div>

              {/* Ratio */}
              <div className="space-y-2 bg-neutral-900/80 p-3 rounded-lg border border-neutral-800">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-neutral-300 font-bold">Compression Ratio</span>
                  <span className="text-sky-300 font-bold">
                    {currentFilters.compressorRatio.toFixed(1)} : 1
                  </span>
                </div>
                <RangeSlider
                  min={1}
                  max={12}
                  step={0.5}
                  value={currentFilters.compressorRatio}
                  onChange={(e) => update({ compressorRatio: parseFloat(e.target.value) })}
                  onReset={() => update({ compressorRatio: 4 })}
                  className="w-full cursor-pointer accent-sky-500"
                  title="Compression Ratio (Double-click to reset 4:1)"
                />
                <div className="flex justify-between text-[10px] font-mono text-neutral-500">
                  <span>1:1 (Linear)</span>
                  <span>4:1 (Voice Standard)</span>
                  <span>12:1 (Hard Limiter)</span>
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Noise Gate */}
          <div className="bg-neutral-950/60 rounded-xl border border-neutral-800/80 p-4">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-neutral-800/60">
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-purple-400" />
                <span className="text-xs font-bold text-neutral-200 uppercase tracking-wider">
                  3. Noise Gate (Ambient Fan & Room Hum Mute)
                </span>
              </div>

              <button
                onClick={() => update({ noiseGateEnabled: !currentFilters.noiseGateEnabled })}
                className={`px-2.5 py-0.5 rounded text-[11px] font-bold border transition-colors ${
                  currentFilters.noiseGateEnabled
                    ? 'bg-purple-950/70 border-purple-500/70 text-purple-300'
                    : 'bg-neutral-800 border-neutral-700 text-neutral-400'
                }`}
              >
                {currentFilters.noiseGateEnabled ? 'GATE ACTIVE' : 'GATE OFF'}
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-2 bg-neutral-900/80 p-3 rounded-lg border border-neutral-800">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-neutral-300 font-bold">Close Threshold (Cutoff)</span>
                  <span className="text-purple-300 font-bold">
                    {currentFilters.noiseGateThreshold.toFixed(1)} dBFS
                  </span>
                </div>
                <RangeSlider
                  min={-70}
                  max={-10}
                  step={1}
                  value={currentFilters.noiseGateThreshold}
                  onChange={(e) => update({ noiseGateThreshold: parseFloat(e.target.value) })}
                  onReset={() => update({ noiseGateThreshold: -42 })}
                  className="w-full cursor-pointer accent-purple-500"
                  title="Close Threshold (Double-click to reset -42 dB)"
                />
                <div className="flex justify-between text-[10px] font-mono text-neutral-500">
                  <span>-70 dB (Very quiet room)</span>
                  <span>-42 dB (Studio Fan/AC)</span>
                  <span>-10 dB (Aggressive)</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2 bg-neutral-900/80 p-3 rounded-lg border border-neutral-800">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-neutral-300 font-bold">Attack Time</span>
                    <span className="text-purple-300 font-bold">
                      {(currentFilters.noiseGateAttackMs ?? 8)} ms
                    </span>
                  </div>
                  <RangeSlider
                    min={1}
                    max={100}
                    step={1}
                    value={currentFilters.noiseGateAttackMs ?? 8}
                    onChange={(e) => update({ noiseGateAttackMs: parseFloat(e.target.value) })}
                    onReset={() => update({ noiseGateAttackMs: 8 })}
                    className="w-full cursor-pointer accent-purple-500"
                    title="Attack Time (Double-click to reset 8 ms)"
                  />
                  <div className="flex justify-between text-[10px] font-mono text-neutral-500">
                    <span>1 ms (Instant)</span>
                    <span>100 ms (Soft Fade-In)</span>
                  </div>
                </div>

                <div className="space-y-2 bg-neutral-900/80 p-3 rounded-lg border border-neutral-800">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-neutral-300 font-bold">Release Time</span>
                    <span className="text-purple-300 font-bold">
                      {(currentFilters.noiseGateReleaseMs ?? 180)} ms
                    </span>
                  </div>
                  <RangeSlider
                    min={20}
                    max={1000}
                    step={10}
                    value={currentFilters.noiseGateReleaseMs ?? 180}
                    onChange={(e) => update({ noiseGateReleaseMs: parseFloat(e.target.value) })}
                    onReset={() => update({ noiseGateReleaseMs: 180 })}
                    className="w-full cursor-pointer accent-purple-500"
                    title="Release Time (Double-click to reset 180 ms)"
                  />
                  <div className="flex justify-between text-[10px] font-mono text-neutral-500">
                    <span>20 ms (Tight Cut)</span>
                    <span>1000 ms (Smooth Tail)</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="h-12 px-5 bg-neutral-950 border-t border-neutral-800 flex items-center justify-between shrink-0 text-xs">
          <span className="text-[11px] font-mono text-neutral-500">
            Real-time Web Audio API Native Graph Processing
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs uppercase tracking-wider shadow-sm transition-all"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
