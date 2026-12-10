/**
 * AudioMixerPanel Component - Kontrast Live Studio
 * Multi-channel broadcast audio mixer with real-time dBFS meters, WASAPI sources,
 * mute/solo, auto-normalize (-3dB), and clean per-input on-demand filters (with PAN inside Filters).
 */

import React, { useState } from 'react';
import {
  Volume2,
  VolumeX,
  Headphones,
  Radio,
  Plus,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { AudioChannel, AudioDspFilters } from '../../types';
import { audioMixer } from '../../engine/audioMixer';
import { ChannelWaveformVisualizer } from './ChannelWaveformVisualizer';
import { ChannelFftAnalyzer } from './ChannelFftAnalyzer';
import { EffectsRackPanel } from './EffectsRackPanel';
import { RangeSlider } from '../common/RangeSlider';

interface AudioMixerPanelProps {
  channels: AudioChannel[];
  onVolumeChange: (id: string, vol: number) => void;
  onToggleMute: (id: string) => void;
  onToggleSolo: (id: string) => void;
  onPanChange: (id: string, pan: number) => void;
  onMonitorChange: (id: string, mode: AudioChannel['monitorMode']) => void;
  onAddAppAudio: () => void;
  onRemoveChannel?: (channelId: string) => void;
  onUpdateDspFilters?: (channelId: string, filters: AudioDspFilters) => void;
  onToggleAutoNormalize?: (channelId: string) => void;
}

function getChannelFilterCounts(dsp?: AudioDspFilters): { total: number; active: number } {
  if (!dsp) return { total: 0, active: 0 };
  if (dsp.effectsChain && dsp.effectsChain.length > 0) {
    return {
      total: dsp.effectsChain.length,
      active: dsp.effectsChain.filter((s) => s.enabled).length,
    };
  }
  const flags = [
    dsp.highPassEnabled,
    dsp.eqEnabled,
    dsp.deEsserEnabled,
    dsp.compressorEnabled,
    dsp.noiseGateEnabled,
    dsp.limiterEnabled,
  ].filter(Boolean).length;
  return { total: flags, active: flags };
}

export const AudioMixerPanel: React.FC<AudioMixerPanelProps> = ({
  channels,
  onVolumeChange,
  onToggleMute,
  onToggleSolo,
  onPanChange,
  onMonitorChange,
  onAddAppAudio,
  onRemoveChannel,
  onUpdateDspFilters,
  onToggleAutoNormalize,
}) => {
  const inputChannels = channels.filter((c) => !c.id.startsWith('master'));
  const [showFiltersDrawer, setShowFiltersDrawer] = useState<boolean>(false);
  const [rackChannelId, setRackChannelId] = useState<string>(() => inputChannels[0]?.id || '');

  const effectiveRackChannelId =
    inputChannels.find((c) => c.id === rackChannelId)?.id || inputChannels[0]?.id || '';

  const handleOpenChannelFilters = (channelId: string) => {
    if (showFiltersDrawer && effectiveRackChannelId === channelId) {
      setShowFiltersDrawer(false);
    } else {
      setRackChannelId(channelId);
      setShowFiltersDrawer(true);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-[#0e1219] min-h-0 select-none">
      {/* Slim Mixer Action Strip */}
      <div className="h-8 px-3 bg-[#0b0e14] border-b border-neutral-800/80 flex items-center justify-between shrink-0 gap-2">
        <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500 whitespace-nowrap min-w-0">
          <span className="text-slate-400">Web Audio Multicanal</span>
          <span className="hidden sm:inline text-slate-700">·</span>
          <span className="hidden sm:inline text-slate-500">EBU R128 (-23 LUFS / -1 dBTP)</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setShowFiltersDrawer((v) => !v)}
            disabled={inputChannels.length === 0}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
              showFiltersDrawer && inputChannels.length > 0
                ? 'bg-[#1a2230] border-neutral-600 text-sky-300'
                : 'bg-[#151b26] hover:bg-neutral-800 border-neutral-700/80 text-slate-300'
            }`}
            title="Exibir ou ocultar painel de filtros de áudio por canal"
          >
            <SlidersHorizontal className="w-3 h-3 text-sky-400" />
            <span>Filtros de Entrada</span>
          </button>

          <button
            onClick={() => audioMixer.playTestTone(1000, 2000)}
            className="flex items-center gap-1 px-2 py-1 rounded bg-[#151b26] hover:bg-neutral-800 text-slate-300 hover:text-sky-300 text-[11px] font-medium border border-neutral-700/80 transition-colors whitespace-nowrap shrink-0"
            title="Reproduzir tom de referência de 1000 Hz em -20 dBFS"
          >
            <Radio className="w-3 h-3 text-sky-400" />
            <span>Tom 1kHz</span>
          </button>

          <button
            onClick={onAddAppAudio}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#151b26] hover:bg-neutral-800 text-slate-200 hover:text-sky-300 text-[11px] font-semibold border border-neutral-700/80 transition-colors whitespace-nowrap shrink-0"
            title="Capturar Áudio de Aba / Janela (Web Audio)"
          >
            <Plus className="w-3 h-3 text-sky-400" />
            <span>Áudio de App</span>
          </button>
        </div>
      </div>

      {/* Main Mixer Body: Clean Channel Strips + On-Demand Per-Input Filter Drawer */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Channel Strips Container */}
        <div className="flex-1 overflow-x-auto p-2.5 flex gap-2 items-stretch min-h-[205px]">
          {inputChannels.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-4 rounded-lg border border-dashed border-neutral-800/80 bg-[#0b0e14]/50">
              <Volume2 className="w-5 h-5 text-slate-600 mb-1.5" />
              <p className="text-xs font-medium text-slate-400">
                Nenhum input de áudio inserido
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 max-w-sm">
                Os canais aparecerão aqui automaticamente conforme você adicionar fontes com áudio ou entradas de aplicativo.
              </p>
            </div>
          ) : (() => {
            const anySolo = inputChannels.some((c) => c.solo);
            return inputChannels.map((ch) => {
              const isMaster = false;
              const isSoloDimmed = anySolo && !ch.solo;
              const peakPct = Math.min(100, Math.max(0, ch.peakLevel * 100));
              const filterCounts = getChannelFilterCounts(ch.dspFilters);
              const isRackSelected = showFiltersDrawer && effectiveRackChannelId === ch.id;

              return (
                <div
                  key={ch.id}
                  className={`w-40 flex flex-col p-2 rounded-lg border shrink-0 transition-colors ${
                    isRackSelected
                      ? 'bg-[#151b26] border-neutral-600'
                      : isMaster
                      ? 'bg-[#0b0e14] border-neutral-800/90'
                      : 'bg-[#0b0e14] border-neutral-800/80'
                  }`}
                >
                  {/* Channel Header */}
                  <div className="mb-1.5 flex items-center justify-between gap-1.5 px-0.5">
                    <div className="min-w-0 flex-1">
                      <span
                        className={`text-xs font-semibold truncate block leading-tight ${
                          isMaster ? 'text-slate-100' : 'text-slate-100'
                        }`}
                        title={ch.name}
                      >
                        {ch.name}
                      </span>
                      <div className="flex items-center gap-1.5 leading-tight">
                        <span className="text-[10px] text-slate-500 font-mono uppercase">
                          {ch.type.replace('_', ' ')}
                        </span>
                        {!isMaster && (
                          <span
                            className={`text-[9px] font-mono font-semibold uppercase ${
                              ch.isProgramActive ? 'text-emerald-400' : 'text-amber-400/80'
                            }`}
                            title={
                              ch.isProgramActive
                                ? 'No Ar (PGM) — enviando áudio para o Master'
                                : 'Em PVW — bloqueado no Master até cortar para o PGM'
                            }
                          >
                            {ch.isProgramActive ? '· PGM' : '· PVW'}
                          </span>
                        )}
                      </div>
                    </div>
                    {filterCounts.active > 0 && (
                      <span
                        className="px-1 py-0.5 rounded bg-[#151b26] border border-neutral-700 text-[9px] font-mono tabular-nums text-sky-300 shrink-0"
                        title={`${filterCounts.active} filtro(s) ativo(s)`}
                      >
                        FX {filterCounts.active}
                      </span>
                    )}
                    {ch.id.startsWith('app_') && onRemoveChannel && (
                      <button
                        type="button"
                        onClick={() => onRemoveChannel(ch.id)}
                        className="p-0.5 rounded text-slate-500 hover:text-rose-400 hover:bg-neutral-800 transition-colors shrink-0"
                        title="Remover canal de Áudio de App"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {/* Real-time Canvas Waveform Visualizer */}
                  <ChannelWaveformVisualizer
                    channel={ch}
                    isMaster={isMaster}
                    isSoloDimmed={isSoloDimmed}
                  />

                  {/* Real-time 24-Band FFT Frequency Equalizer Analyzer */}
                  <ChannelFftAnalyzer
                    channel={ch}
                    isMaster={isMaster}
                    isSoloDimmed={isSoloDimmed}
                  />

                  {/* Fader & Vertical dBFS VU Meter */}
                  <div className="flex-1 flex gap-2 items-center justify-center min-h-[88px] py-0.5">
                    <div className="h-full flex flex-col items-center justify-center relative">
                      <RangeSlider
                        min={0}
                        max={2}
                        step={0.01}
                        value={ch.volume}
                        onChange={(e) => onVolumeChange(ch.id, parseFloat(e.target.value))}
                        onReset={() => onVolumeChange(ch.id, 1.0)}
                        className="h-20 cursor-pointer [writing-mode:vertical-lr] [direction:rtl] [-webkit-appearance:slider-vertical]"
                        title={`Ganho do Canal: ${ch.volume.toFixed(2)} (0.0..2.0, Clique duplo para redefinir em 0.0 dB)`}
                      />
                    </div>

                    {/* Vertical dBFS VU Meter Strip */}
                    <div className="w-4 h-20 bg-[#080a0f] rounded border border-neutral-800/90 flex flex-col justify-end p-0.5 relative overflow-hidden">
                      <div
                        className={`h-1.5 w-full rounded-xs mb-0.5 transition-colors ${
                          ch.isClipping ? 'bg-rose-500' : 'bg-slate-800'
                        }`}
                      />
                      <div className="flex-1 w-full bg-[#06080c] rounded-xs flex flex-col justify-end overflow-hidden relative">
                        <div
                          className="w-full bg-gradient-to-t from-emerald-500 via-sky-400 to-rose-500 transition-all duration-75"
                          style={{ height: `${peakPct}%` }}
                        />
                      </div>
                      <div className="absolute inset-y-0 right-0 flex flex-col justify-between text-[7px] font-mono text-slate-600 pointer-events-none select-none pr-0.5">
                        <span>0</span>
                        <span>-6</span>
                        <span>-18</span>
                        <span>-40</span>
                      </div>
                    </div>
                  </div>

                  {/* Volume dB Readout + Auto-Normalize (-3dB) Toggle */}
                  <div className="my-1.5 flex items-center justify-between gap-1 font-mono text-[11px] px-0.5 tabular-nums">
                    <span className={ch.muted ? 'text-slate-500 line-through' : 'text-slate-200'}>
                      {ch.volumeDb > -60 ? `${ch.volumeDb.toFixed(1)} dB` : '-INF'}
                    </span>
                    <button
                      onClick={() => onToggleAutoNormalize?.(ch.id)}
                      className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold border transition-colors whitespace-nowrap ${
                        ch.autoNormalize
                          ? 'bg-[#1a2230] border-neutral-600 text-sky-300'
                          : 'bg-[#080a0f] border-neutral-800 text-slate-500 hover:text-slate-300 hover:border-neutral-700'
                      }`}
                      title="Normalizar ganho automaticamente para pico alvo de -3.0 dBFS"
                    >
                      NORM -3dB
                    </button>
                  </div>

                  {/* Mute, Solo, Monitor Buttons */}
                  <div className="grid grid-cols-3 gap-1 pt-1 border-t border-neutral-800/80">
                    <button
                      onClick={() => onToggleMute(ch.id)}
                      className={`py-1 rounded text-[11px] font-semibold flex items-center justify-center transition-colors border ${
                        ch.muted
                          ? 'bg-rose-950/70 border-rose-500/70 text-rose-300'
                          : 'bg-[#151b26] border-neutral-700/80 text-slate-300 hover:bg-neutral-800'
                      }`}
                      title="Silenciar Canal"
                    >
                      {ch.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                    </button>

                    <button
                      onClick={() => onToggleSolo(ch.id)}
                      className={`py-1 rounded text-[10px] font-semibold transition-colors border ${
                        ch.solo
                          ? 'bg-[#1a2230] border-neutral-600 text-sky-300'
                          : 'bg-[#151b26] border-neutral-700/80 text-slate-400 hover:bg-neutral-800 hover:text-slate-200'
                      }`}
                      title="Isolar Canal (Solo)"
                    >
                      SOLO
                    </button>

                    <button
                      onClick={() => {
                        const nextMode =
                          ch.monitorMode === 'off'
                            ? 'monitor_and_output'
                            : ch.monitorMode === 'monitor_and_output'
                            ? 'monitor_only'
                            : 'off';
                        onMonitorChange(ch.id, nextMode);
                      }}
                      className={`py-1 rounded text-[10px] font-semibold flex items-center justify-center transition-colors border ${
                        ch.monitorMode !== 'off'
                          ? 'bg-[#1a2230] border-neutral-600 text-sky-300'
                          : 'bg-[#151b26] border-neutral-700/80 text-slate-400 hover:bg-neutral-800 hover:text-slate-200'
                      }`}
                      title={`Monitoração: ${
                        ch.monitorMode === 'off'
                          ? 'Desligada'
                          : ch.monitorMode === 'monitor_and_output'
                          ? 'Monitorar e Enviar na Saída'
                          : 'Apenas Monitorar (Sem Saída)'
                      }`}
                    >
                      <Headphones className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Per-Input On-Demand Filter Trigger */}
                  <button
                    onClick={() => handleOpenChannelFilters(ch.id)}
                    className={`mt-1.5 w-full py-1 px-2 rounded text-[10px] font-mono flex items-center justify-center gap-1.5 border transition-colors whitespace-nowrap ${
                      isRackSelected
                        ? 'bg-[#1d2636] border-neutral-500 text-white font-semibold'
                        : filterCounts.total > 0
                        ? 'bg-[#151b26] border-neutral-700 text-sky-300 hover:bg-neutral-800'
                        : 'bg-[#080a0f] border-neutral-800 text-slate-400 hover:text-sky-300 hover:border-neutral-700'
                    }`}
                    title="Adicionar ou configurar filtros de áudio (PAN, EQ, Compressor, Noise Gate, De-Esser) nesta entrada"
                  >
                    <SlidersHorizontal className="w-2.5 h-2.5 shrink-0" />
                    <span>
                      {filterCounts.total > 0 ? `Filtros (${filterCounts.total})` : '+ Filtro'}
                    </span>
                  </button>
                </div>
              );
            });
          })()}
        </div>

        {/* On-Demand Per-Input Audio Filters Drawer (with PAN inside Filters) */}
        {showFiltersDrawer && inputChannels.length > 0 && (
          <EffectsRackPanel
            channels={inputChannels}
            selectedChannelId={effectiveRackChannelId}
            onSelectChannel={(id) => setRackChannelId(id)}
            onPanChange={onPanChange}
            onUpdateFilters={(id, filters) => {
              onUpdateDspFilters?.(id, filters);
            }}
            onClose={() => setShowFiltersDrawer(false)}
          />
        )}
      </div>
    </div>
  );
};
