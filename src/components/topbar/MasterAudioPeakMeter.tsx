/**
 * MasterAudioPeakMeter Component - Kontrast Live Studio
 * Persistent top-bar stereo peak meter summing active output signal levels across all audio channels.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { AudioChannel } from '../../types';

interface MasterAudioPeakMeterProps {
  channels: AudioChannel[];
  onToggleMasterMute: () => void;
  onFocusMixer: () => void;
  orientation?: 'horizontal' | 'vertical';
  className?: string;
}

export const MasterAudioPeakMeter: React.FC<MasterAudioPeakMeterProps> = ({
  channels,
  onToggleMasterMute,
  onFocusMixer,
  orientation = 'horizontal',
  className = '',
}) => {
  const masterChannels = channels.filter((c) => c.id.startsWith('master'));
  const sourceChannels = channels.filter((c) => !c.id.startsWith('master'));

  const isMasterMuted =
    masterChannels.length > 0 && masterChannels.every((m) => m.muted || m.volume <= 0.001);

  // Determine effective master output gain (respecting master_h / master_v unmuted levels)
  const activeMasterGain = isMasterMuted
    ? 0
    : masterChannels.length > 0
    ? Math.max(...masterChannels.map((m) => (m.muted ? 0 : m.volume)))
    : 1;

  // Respect Solo state across source channels
  const anySolo = sourceChannels.some((c) => c.solo);

  // Sum active source channel energy into Stereo L/R with pan weighting
  let sumSqL = 0;
  let sumSqR = 0;
  for (const ch of sourceChannels) {
    if (ch.muted || (anySolo && !ch.solo) || ch.volume <= 0.001) continue;
    const pan = Math.max(-1, Math.min(1, ch.pan || 0));
    const gainL = pan <= 0 ? 1 : 1 - pan * 0.85;
    const gainR = pan >= 0 ? 1 : 1 + pan * 0.85;
    const l = ch.peakLevel * gainL;
    const r = ch.peakLevel * gainR;
    sumSqL += l * l;
    sumSqR += r * r;
  }

  // Combine summed source mix (scaled by master gain) with direct master bus levels
  const directMasterPeak = isMasterMuted
    ? 0
    : Math.max(0, ...masterChannels.map((m) => (m.muted ? 0 : m.peakLevel)));

  const peakL = isMasterMuted
    ? 0
    : Math.min(1.05, Math.max(directMasterPeak, Math.sqrt(sumSqL) * activeMasterGain));
  const peakR = isMasterMuted
    ? 0
    : Math.min(1.05, Math.max(directMasterPeak, Math.sqrt(sumSqR) * activeMasterGain));

  const peakMax = Math.max(peakL, peakR);
  const peakDb = peakMax > 0.001 ? Math.min(0, 20 * Math.log10(peakMax)) : -60;
  const isClipping =
    !isMasterMuted &&
    (peakMax >= 0.98 || masterChannels.some((m) => !m.muted && m.isClipping));

  // Peak-hold tracking with 1.4s hold and smooth decay
  const holdRef = useRef<{ l: number; r: number; tsL: number; tsR: number }>({
    l: 0,
    r: 0,
    tsL: 0,
    tsR: 0,
  });
  const [holdLevels, setHoldLevels] = useState<{ l: number; r: number }>({ l: 0, r: 0 });

  useEffect(() => {
    const now = performance.now();
    const h = holdRef.current;

    if (peakL >= h.l) {
      h.l = Math.min(1, peakL);
      h.tsL = now;
    } else if (now - h.tsL > 1400) {
      h.l = Math.max(peakL, h.l - 0.04);
    }

    if (peakR >= h.r) {
      h.r = Math.min(1, peakR);
      h.tsR = now;
    } else if (now - h.tsR > 1400) {
      h.r = Math.max(peakR, h.r - 0.04);
    }

    setHoldLevels({ l: h.l, r: h.r });
  }, [peakL, peakR]);

  const pctL = Math.min(100, Math.max(0, peakL * 100));
  const pctR = Math.min(100, Math.max(0, peakR * 100));
  const holdPctL = Math.min(98, Math.max(0, holdLevels.l * 100));
  const holdPctR = Math.min(98, Math.max(0, holdLevels.r * 100));

  const containerToneClass = isClipping
    ? 'bg-rose-950/90 border-rose-500/70'
    : isMasterMuted
    ? 'bg-[#080a0f]/95 border-neutral-800/80'
    : 'bg-[#080a0f]/95 border-neutral-800/80 hover:border-neutral-700';

  const dbLabel = isMasterMuted
    ? 'MUDO'
    : isClipping
    ? 'CLIP'
    : peakDb > -59.5
    ? `${peakDb.toFixed(1)}dB`
    : '-INF';

  const dbTextClass = isMasterMuted
    ? 'text-rose-400'
    : isClipping
    ? 'text-rose-400'
    : peakDb > -6
    ? 'text-sky-300'
    : 'text-slate-200 group-hover:text-sky-300';

  if (orientation === 'vertical') {
    return (
      <div
        className={`flex flex-col items-center gap-2 px-2 py-2.5 rounded-xl border shadow-2xl backdrop-blur-md shrink-0 select-none transition-colors ${containerToneClass} ${className}`}
      >
        {/* Numeric Readout + Vertical Stereo Bars (Click to open Audio Mixer) */}
        <button
          type="button"
          onClick={onFocusMixer}
          className="flex flex-col items-center gap-1.5 group cursor-pointer"
          title={`Pico da Saída Master: ${
            isMasterMuted ? 'MUDO' : `${peakDb.toFixed(1)} dBFS`
          } — Clique para abrir o Console de Áudio`}
        >
          <div className="text-center font-mono tabular-nums leading-tight">
            <div className="text-[8px] text-slate-500 uppercase tracking-wider">MASTER</div>
            <div className={`text-[10px] font-bold whitespace-nowrap ${dbTextClass}`}>
              {dbLabel}
            </div>
          </div>

          <div className="flex items-end justify-center gap-2 pt-0.5">
            {/* Left Vertical Channel */}
            <div className="flex flex-col items-center gap-1">
              <div className="relative w-2 h-24 bg-slate-900 rounded-xs overflow-hidden border border-neutral-800/80">
                <div
                  className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-emerald-500 via-sky-400 to-rose-500 transition-all duration-75"
                  style={{ height: `${pctL}%` }}
                />
                {holdPctL > 1 && (
                  <div
                    className="absolute left-0 right-0 h-0.5 bg-slate-100/90"
                    style={{ bottom: `${holdPctL}%` }}
                  />
                )}
              </div>
              <span className="text-[8px] font-mono text-slate-500 leading-none">L</span>
            </div>

            {/* Right Vertical Channel */}
            <div className="flex flex-col items-center gap-1">
              <div className="relative w-2 h-24 bg-slate-900 rounded-xs overflow-hidden border border-neutral-800/80">
                <div
                  className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-emerald-500 via-sky-400 to-rose-500 transition-all duration-75"
                  style={{ height: `${pctR}%` }}
                />
                {holdPctR > 1 && (
                  <div
                    className="absolute left-0 right-0 h-0.5 bg-slate-100/90"
                    style={{ bottom: `${holdPctR}%` }}
                  />
                )}
              </div>
              <span className="text-[8px] font-mono text-slate-500 leading-none">R</span>
            </div>
          </div>
        </button>

        {/* Master Mute Toggle */}
        <button
          type="button"
          onClick={onToggleMasterMute}
          className={`w-full flex items-center justify-center p-1.5 rounded-md border transition-colors shrink-0 ${
            isMasterMuted
              ? 'bg-rose-950/70 border-rose-500/40 text-rose-400 hover:bg-rose-950'
              : 'bg-slate-900/70 border-neutral-800 text-emerald-400 hover:bg-slate-800/80'
          }`}
          title={isMasterMuted ? 'Ativar Áudio da Saída Master' : 'Silenciar Saída Master'}
        >
          {isMasterMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>
      </div>
    );
  }

  return (
    <div
      className={`flex items-center gap-2 px-2 py-1 rounded-md border shrink-0 transition-colors ${containerToneClass} ${className}`}
    >
      {/* Master Mute Toggle */}
      <button
        type="button"
        onClick={onToggleMasterMute}
        className={`p-1 rounded transition-colors shrink-0 ${
          isMasterMuted
            ? 'text-rose-400 hover:bg-rose-950/80'
            : 'text-emerald-400 hover:bg-slate-800/70'
        }`}
        title={isMasterMuted ? 'Ativar Áudio da Saída Master' : 'Silenciar Saída Master'}
      >
        {isMasterMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
      </button>

      {/* Dual Stereo L/R Horizontal Meter + Peak dBFS Readout */}
      <button
        type="button"
        onClick={onFocusMixer}
        className="flex items-center gap-2 text-left group"
        title={`Pico da Saída Master: ${
          isMasterMuted ? 'MUDO' : `${peakDb.toFixed(1)} dBFS`
        } — Clique para abrir o Console de Áudio`}
      >
        <div className="flex flex-col gap-1 w-20 sm:w-24">
          {/* Left Channel Bar */}
          <div className="flex items-center gap-1">
            <span className="text-[8px] font-mono text-slate-500 leading-none w-2">L</span>
            <div className="relative flex-1 h-1.5 bg-slate-900 rounded-xs overflow-hidden border border-neutral-800/80">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 via-sky-400 to-rose-500 transition-all duration-75"
                style={{ width: `${pctL}%` }}
              />
              {holdPctL > 1 && (
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-slate-100/90"
                  style={{ left: `${holdPctL}%` }}
                />
              )}
            </div>
          </div>

          {/* Right Channel Bar */}
          <div className="flex items-center gap-1">
            <span className="text-[8px] font-mono text-slate-500 leading-none w-2">R</span>
            <div className="relative flex-1 h-1.5 bg-slate-900 rounded-xs overflow-hidden border border-neutral-800/80">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 via-sky-400 to-rose-500 transition-all duration-75"
                style={{ width: `${pctR}%` }}
              />
              {holdPctR > 1 && (
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-slate-100/90"
                  style={{ left: `${holdPctR}%` }}
                />
              )}
            </div>
          </div>
        </div>

        {/* Numeric dBFS / Clip Readout */}
        <div className="w-12 text-right font-mono tabular-nums leading-tight shrink-0">
          <div className={`text-[10px] font-bold whitespace-nowrap ${dbTextClass}`}>
            {dbLabel}
          </div>
          <div className="text-[8px] text-slate-500 uppercase tracking-wider">MASTER</div>
        </div>
      </button>
    </div>
  );
};
