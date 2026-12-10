/**
 * MasterAudioConsole Component - Kontrast Live Studio
 * Compact dual-strip MASTER & FONE corner audio console matching Kontrast's dark slate + sky/emerald/rose palette,
 * with segmented stereo LED meters, hardware vertical faders, live LUFS readout, Master mute, and Headphone toggle.
 */

import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Headphones, SlidersHorizontal } from 'lucide-react';
import { AudioBusSnapshot } from '../../engine/audioMixer';

interface MasterAudioConsoleProps {
  busSnapshot: AudioBusSnapshot;
  isFullMixerOpen?: boolean;
  masterFilterCount?: number;
  isMasterFiltersOpen?: boolean;
  onMasterVolumeChange: (volume: number) => void;
  onToggleMasterMute: () => void;
  onPhoneVolumeChange: (volume: number) => void;
  onTogglePhoneMute: () => void;
  onResetLufs: () => void;
  onOpenFullMixer: () => void;
  onOpenMasterFilters: () => void;
}

const FADER_TAPER = 2.2;

const volumeToRatio = (vol: number): number => {
  const clamped = Math.max(0, Math.min(1, vol));
  return Math.pow(clamped, 1 / FADER_TAPER);
};

const ratioToVolume = (ratio: number): number => {
  const clamped = Math.max(0, Math.min(1, ratio));
  return Math.round(Math.pow(clamped, FADER_TAPER) * 1000) / 1000;
};

const formatDbLabel = (db: number): string => {
  if (db <= -59.5) return '-INF';
  const normalized = Math.abs(db) < 0.05 ? 0 : db;
  return `${normalized.toFixed(1)} dB`;
};

const peakToMeterRatio = (peak: number): number => {
  if (peak <= 0.0008) return 0;
  const db = 20 * Math.log10(peak);
  return Math.max(0, Math.min(1, (db + 54) / 54));
};

interface SegmentedStereoMeterProps {
  peakL: number;
  peakR: number;
  muted: boolean;
}

const SegmentedStereoMeter: React.FC<SegmentedStereoMeterProps> = ({
  peakL,
  peakR,
  muted,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [segmentCount, setSegmentCount] = useState<number>(30);
  const holdRef = useRef<{ l: number; r: number; tsL: number; tsR: number }>({
    l: 0,
    r: 0,
    tsL: 0,
    tsR: 0,
  });
  const [holdRatios, setHoldRatios] = useState<{ l: number; r: number }>({ l: 0, r: 0 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateCount = () => {
      const h = el.clientHeight;
      if (h > 0) {
        setSegmentCount(Math.max(14, Math.min(96, Math.floor(h / 5))));
      }
    };
    updateCount();
    const ro = new ResizeObserver(updateCount);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const ratioL = muted ? 0 : peakToMeterRatio(peakL);
  const ratioR = muted ? 0 : peakToMeterRatio(peakR);

  useEffect(() => {
    const now = performance.now();
    const h = holdRef.current;
    if (ratioL >= h.l) {
      h.l = ratioL;
      h.tsL = now;
    } else if (now - h.tsL > 1100) {
      h.l = Math.max(ratioL, h.l - 0.045);
    }

    if (ratioR >= h.r) {
      h.r = ratioR;
      h.tsR = now;
    } else if (now - h.tsR > 1100) {
      h.r = Math.max(ratioR, h.r - 0.045);
    }
    setHoldRatios({ l: h.l, r: h.r });
  }, [ratioL, ratioR]);

  const litCountL = Math.round(ratioL * segmentCount);
  const litCountR = Math.round(ratioR * segmentCount);
  const holdIdxL =
    holdRatios.l > 0.02
      ? Math.min(segmentCount - 1, Math.floor(holdRatios.l * segmentCount))
      : -1;
  const holdIdxR =
    holdRatios.r > 0.02
      ? Math.min(segmentCount - 1, Math.floor(holdRatios.r * segmentCount))
      : -1;

  const renderChannelColumn = (litCount: number, holdIdx: number, channelKey: string) => (
    <div className="flex flex-col-reverse justify-between gap-[1px] w-[6px] h-full">
      {Array.from({ length: segmentCount }, (_, idx) => {
        const zonePos = (idx + 1) / segmentCount;
        const isLit = idx < litCount || idx === holdIdx;
        let colorClass: string;
        if (zonePos > 0.92) {
          colorClass = isLit ? 'bg-rose-500' : 'bg-rose-950/45';
        } else if (zonePos > 0.82) {
          colorClass = isLit ? 'bg-amber-400' : 'bg-amber-950/40';
        } else if (zonePos > 0.6) {
          colorClass = isLit ? 'bg-sky-400' : 'bg-sky-950/45';
        } else {
          colorClass = isLit ? 'bg-emerald-500' : 'bg-emerald-950/40';
        }
        return (
          <div
            key={`${channelKey}_${idx}`}
            className={`w-full flex-1 min-h-[1.5px] rounded-[0.5px] transition-colors duration-75 ${colorClass}`}
          />
        );
      })}
    </div>
  );

  return (
    <div
      ref={containerRef}
      className="flex items-stretch justify-center gap-[3px] h-full px-1 py-1 rounded bg-[#080a0f] border border-neutral-800/90 shrink-0"
      aria-hidden="true"
    >
      {renderChannelColumn(litCountL, holdIdxL, 'L')}
      {renderChannelColumn(litCountR, holdIdxR, 'R')}
    </div>
  );
};

interface VerticalChannelFaderProps {
  volume: number;
  label: string;
  onChange: (volume: number) => void;
}

const VerticalChannelFader: React.FC<VerticalChannelFaderProps> = ({
  volume,
  label,
  onChange,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<boolean>(false);

  const ratio = volumeToRatio(volume);
  const capH = 20;
  const capCenterBottom = `calc(${capH / 2}px + (100% - ${capH}px) * ${ratio})`;

  const updateFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const usableH = Math.max(1, rect.height - capH);
    const offsetFromBottom = rect.bottom - capH / 2 - clientY;
    const nextRatio = Math.max(0, Math.min(1, offsetFromBottom / usableH));
    onChange(ratioToVolume(nextRatio));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientY(e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateFromClientY(e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const step = e.deltaY < 0 ? 0.03 : -0.03;
    onChange(ratioToVolume(ratio + step));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(ratioToVolume(ratio + 0.03));
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange(ratioToVolume(ratio - 0.03));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(1.0);
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(0);
    }
  };

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(ratio * 100)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDoubleClick={() => onChange(1.0)}
      onWheel={handleWheel}
      onKeyDown={handleKeyDown}
      title={`${label} (clique duplo para redefinir em 0.0 dB)`}
      className="relative w-7 h-full flex items-center justify-center cursor-ns-resize touch-none select-none group focus:outline-none focus-visible:ring-1 focus-visible:ring-neutral-500/60 rounded"
    >
      {/* Recessed Vertical Hardware Groove */}
      <div className="relative w-[9px] h-full rounded-full studio-fader-groove-vertical overflow-hidden pointer-events-none">
        <div
          className="absolute left-[1px] right-[1px] bottom-[1px] rounded-full studio-fader-fill-sky-v"
          style={{
            height:
              ratio <= 0.005
                ? '0px'
                : `calc(${capH / 2 - 1}px + (100% - ${capH}px) * ${ratio})`,
          }}
        />
      </div>

      {/* Physical Mixing Console Vertical Fader Cap */}
      <div
        className="absolute left-1/2 -translate-x-1/2 translate-y-1/2 w-[22px] h-[20px] rounded-[6px] p-[2px] studio-fader-cap pointer-events-none z-10 transition-transform duration-75 group-hover:brightness-110"
        style={{ bottom: capCenterBottom }}
      >
        <div className="w-full h-full rounded-[4px] studio-fader-cap-core flex flex-col items-center justify-center gap-[2px]">
          <span className="w-2.5 h-[1.5px] rounded-full studio-fader-ridge-h" />
          <span className="w-2.5 h-[1.5px] rounded-full studio-fader-ridge-h" />
          <span className="w-2.5 h-[1.5px] rounded-full studio-fader-ridge-h" />
        </div>
      </div>
    </div>
  );
};

export const MasterAudioConsole: React.FC<MasterAudioConsoleProps> = ({
  busSnapshot,
  isFullMixerOpen = false,
  masterFilterCount = 0,
  isMasterFiltersOpen = false,
  onMasterVolumeChange,
  onToggleMasterMute,
  onPhoneVolumeChange,
  onTogglePhoneMute,
  onResetLufs,
  onOpenFullMixer,
  onOpenMasterFilters,
}) => {
  const {
    masterVolume,
    masterVolumeDb,
    masterMuted,
    masterPeakL,
    masterPeakR,
    masterLufs,
    phoneVolume,
    phoneVolumeDb,
    phoneMuted,
    phonePeakL,
    phonePeakR,
  } = busSnapshot;

  const lufsLabel =
    masterMuted || masterLufs <= -59 ? '-- LUFS' : `${masterLufs} LUFS`;

  return (
    <div className="flex-1 w-full h-full min-h-0 bg-[#0e1219] p-2 flex items-stretch justify-center overflow-hidden select-none">
      <div className="grid grid-cols-2 gap-1.5 w-full max-w-[260px] h-full min-h-0">
        {/* MASTER Strip */}
        <div className="bg-[#0b0e14] border border-neutral-800/90 rounded-lg p-1.5 flex flex-col min-h-0 min-w-0">
          <div className="text-[11px] font-semibold tracking-wider text-slate-100 text-center mb-1 shrink-0">
            MASTER
          </div>

          <div className="flex-1 min-h-[68px] flex items-stretch justify-center gap-2 px-0.5">
            <SegmentedStereoMeter
              peakL={masterPeakL}
              peakR={masterPeakR}
              muted={masterMuted}
            />
            <VerticalChannelFader
              volume={masterVolume}
              label="Volume Master"
              onChange={onMasterVolumeChange}
            />
          </div>

          <div
            className={`text-[11px] font-mono tabular-nums text-center my-1 shrink-0 whitespace-nowrap ${
              masterMuted ? 'text-rose-400 line-through' : 'text-slate-200'
            }`}
          >
            {formatDbLabel(masterVolumeDb)}
          </div>

          <div className="flex flex-col gap-1 shrink-0">
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={onOpenFullMixer}
                className={`h-6 rounded border flex items-center justify-center transition-colors ${
                  isFullMixerOpen
                    ? 'bg-[#1a2230] border-neutral-600 text-sky-300 hover:bg-neutral-800'
                    : 'bg-[#151b26] border-neutral-700/80 text-slate-300 hover:bg-neutral-800 hover:text-sky-300'
                }`}
                title="Abrir / Destacar Mixer de Áudio Completo"
                aria-label="Abrir / Destacar Mixer de Áudio Completo"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={onOpenMasterFilters}
                className={`h-6 rounded border flex items-center justify-center gap-1 text-[10px] font-mono font-semibold transition-colors whitespace-nowrap ${
                  isMasterFiltersOpen || masterFilterCount > 0
                    ? 'bg-[#1a2230] border-neutral-600 text-sky-300 hover:bg-neutral-800'
                    : 'bg-[#151b26] border-neutral-700/80 text-slate-300 hover:bg-neutral-800 hover:text-sky-300'
                }`}
                title={
                  masterFilterCount > 0
                    ? `Filtros no Master (${masterFilterCount} ativo${masterFilterCount > 1 ? 's' : ''}) — Clique para configurar`
                    : 'Aplicar filtros de áudio no Master (EQ, Compressor, Limiter, High-Pass, Noise Gate, PAN)'
                }
                aria-label="Aplicar filtros no Master"
              >
                <SlidersHorizontal className="w-3 h-3 shrink-0" />
                <span>{masterFilterCount > 0 ? `FX ${masterFilterCount}` : 'FX'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleMasterMute}
              className={`w-full h-6 rounded border text-[11px] font-semibold flex items-center justify-center transition-colors whitespace-nowrap ${
                masterMuted
                  ? 'bg-rose-950/70 border-rose-500/70 text-rose-300 hover:bg-rose-900/70'
                  : 'bg-[#151b26] border-neutral-700/80 text-slate-200 hover:bg-neutral-800'
              }`}
              title={masterMuted ? 'Ativar saída Master' : 'Silenciar saída Master (Mudo)'}
            >
              Mudo
            </button>

            <button
              type="button"
              onClick={onResetLufs}
              className="w-full h-6 rounded border bg-[#151b26] hover:bg-neutral-800 border-neutral-700/80 text-slate-300 hover:text-slate-100 text-[11px] font-mono tabular-nums flex items-center justify-center transition-colors whitespace-nowrap"
              title="Loudness integrado (ITU-R BS.1770 / EBU R128) — Clique para reiniciar medição"
            >
              {lufsLabel}
            </button>
          </div>
        </div>

        {/* FONE Strip */}
        <div className="bg-[#0b0e14] border border-neutral-800/90 rounded-lg p-1.5 flex flex-col min-h-0 min-w-0">
          <div className="text-[11px] font-semibold tracking-wider text-slate-100 text-center mb-1 shrink-0">
            FONE
          </div>

          <div className="flex-1 min-h-[68px] flex items-stretch justify-center gap-2 px-0.5">
            <SegmentedStereoMeter
              peakL={phonePeakL}
              peakR={phonePeakR}
              muted={phoneMuted}
            />
            <VerticalChannelFader
              volume={phoneVolume}
              label="Volume do Fone"
              onChange={onPhoneVolumeChange}
            />
          </div>

          <div
            className={`text-[11px] font-mono tabular-nums text-center my-1 shrink-0 whitespace-nowrap ${
              phoneMuted ? 'text-rose-400 line-through' : 'text-slate-200'
            }`}
          >
            {formatDbLabel(phoneVolumeDb)}
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={onTogglePhoneMute}
              className={`w-full h-6 rounded border flex items-center justify-center transition-colors ${
                phoneMuted
                  ? 'bg-rose-950/70 border-rose-500/70 text-rose-300 hover:bg-rose-900/70'
                  : 'bg-[#1a2230] border-neutral-700/80 text-sky-300 hover:bg-neutral-800'
              }`}
              title={
                phoneMuted
                  ? 'Fones silenciados — Clique para ativar monitoração local'
                  : 'Monitoração nos fones ativa — Clique para silenciar fones sem afetar a transmissão'
              }
              aria-label={phoneMuted ? 'Ativar Fone' : 'Silenciar Fone'}
            >
              <Headphones className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
