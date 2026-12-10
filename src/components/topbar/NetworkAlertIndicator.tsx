/**
 * NetworkAlertIndicator Component - Kontrast Live Studio
 * TopBar visual notification for elevated network latency or bitrate dropping below 70% of target,
 * with a one-click Quick Optimize Encoder action.
 */

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Wifi,
  WifiOff,
  Zap,
  CheckCircle2,
  Activity,
  Sliders,
} from 'lucide-react';
import { PerformanceMetrics, StudioSettings } from '../../types';

interface NetworkAlertIndicatorProps {
  metrics: PerformanceMetrics;
  isLive: boolean;
  studioSettings: StudioSettings;
  lastOptimizedAt: number | null;
  onOptimizeEncoder: () => void;
  onOpenSettings: () => void;
  onOpenStats?: () => void;
}

const ENCODER_LABELS: Record<string, string> = {
  vp9_webrtc: 'WebRTC VP9',
  h264_webrtc: 'WebRTC H.264',
  vp8_webrtc: 'WebRTC VP8',
  av1_webrtc: 'WebRTC AV1',
  nvenc_h264: 'WebRTC H.264',
  nvenc_hevc: 'WebRTC VP9',
  av1: 'WebRTC AV1',
  x264: 'WebRTC VP8',
};

export const NetworkAlertIndicator: React.FC<NetworkAlertIndicatorProps> = ({
  metrics,
  isLive,
  studioSettings,
  lastOptimizedAt,
  onOptimizeEncoder,
  onOpenSettings,
  onOpenStats,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const recentlyOptimized =
    lastOptimizedAt !== null && nowMs - lastOptimizedAt < 6000;

  useEffect(() => {
    if (lastOptimizedAt === null) return;
    setNowMs(Date.now());
    const timer = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current - lastOptimizedAt >= 6500) {
        clearInterval(timer);
      }
    }, 500);
    return () => clearInterval(timer);
  }, [lastOptimizedAt]);

  const latencyMs = Math.round(metrics.networkLatencyMs);
  const baselineMs = Math.max(1, Math.round(metrics.baselineNetworkLatencyMs));
  const latencyDeltaMs = Math.max(0, latencyMs - baselineMs);

  const isOffline = latencyMs >= 900;
  const isLatencyElevated = latencyMs >= 90 || latencyDeltaMs >= 45;

  const hasBitrateTarget = isLive && metrics.targetBitrateKbps > 0;
  const bitratePct = hasBitrateTarget
    ? Math.max(
        0,
        Math.min(100, Math.round((metrics.currentBitrateKbps / metrics.targetBitrateKbps) * 100))
      )
    : 100;
  const isBitrateLow = hasBitrateTarget && bitratePct < 70;

  const hasAlert = isLatencyElevated || isBitrateLow;
  const isCritical =
    isOffline || latencyMs >= 160 || (isBitrateLow && bitratePct < 50);

  const badgeToneClass = isCritical
    ? 'bg-rose-950/85 border-rose-500/80 text-rose-200 hover:bg-rose-950'
    : hasAlert
    ? 'bg-amber-950/80 border-amber-500/75 text-amber-200 hover:bg-amber-950'
    : recentlyOptimized
    ? 'bg-emerald-950/75 border-emerald-500/60 text-emerald-200 hover:bg-emerald-950'
    : 'bg-[#080a0f] border-neutral-800/80 text-slate-300 hover:border-neutral-700';

  const compactSummary = isOffline
    ? 'Sem Rede'
    : isBitrateLow && isLatencyElevated
    ? `Rede ${latencyMs}ms · ${bitratePct}%`
    : isBitrateLow
    ? `Bitrate ${bitratePct}% (<70%)`
    : isLatencyElevated
    ? `Latência ${latencyMs}ms`
    : recentlyOptimized
    ? 'Encoder Otimizado'
    : `${latencyMs}ms`;

  return (
    <div className="relative flex items-center gap-1.5 shrink-0 select-none">
      {/* Primary TopBar Alert / Status Trigger */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className={`flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-mono tabular-nums transition-colors whitespace-nowrap ${badgeToneClass}`}
        title={
          hasAlert
            ? 'Alerta de rede ou bitrate detectado — clique para detalhes ou otimize o encoder'
            : 'Monitor de latência de rede e saúde de bitrate'
        }
      >
        {isOffline ? (
          <WifiOff className="w-3.5 h-3.5 text-rose-400 shrink-0" />
        ) : hasAlert ? (
          <AlertTriangle
            className={`w-3.5 h-3.5 shrink-0 ${
              isCritical ? 'text-rose-400 animate-pulse' : 'text-amber-400 animate-pulse'
            }`}
          />
        ) : recentlyOptimized ? (
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        ) : (
          <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        )}

        <span className="font-semibold">{compactSummary}</span>

        {hasBitrateTarget && !isBitrateLow && !isLatencyElevated && (
          <span className="hidden 2xl:inline text-[10px] text-slate-400">
            · {bitratePct}%
          </span>
        )}
      </button>

      {/* Inspection Popover */}
      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />
          <div className="absolute right-0 top-10 z-50 w-80 bg-[#10141d] border border-neutral-700/80 rounded-xl shadow-2xl p-3.5 text-xs space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-800">
              <div className="flex items-center gap-2">
                {hasAlert ? (
                  <AlertTriangle
                    className={`w-4 h-4 ${isCritical ? 'text-rose-400' : 'text-amber-400'}`}
                  />
                ) : (
                  <Wifi className="w-4 h-4 text-emerald-400" />
                )}
                <span className="font-semibold text-slate-100">
                  {hasAlert ? 'Alerta de Rede & Encoder' : 'Saúde da Rede & Bitrate'}
                </span>
              </div>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase border ${
                  isCritical
                    ? 'bg-rose-950/80 border-rose-500/60 text-rose-300'
                    : hasAlert
                    ? 'bg-amber-950/80 border-amber-500/60 text-amber-300'
                    : 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300'
                }`}
              >
                {isCritical ? 'Crítico' : hasAlert ? 'Atenção' : 'Estável'}
              </span>
            </div>

            {/* Network Latency Card */}
            <div className="p-2.5 rounded-lg bg-[#080a0f] border border-neutral-800/80 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400">Latência de Rede (RTT)</span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    isLatencyElevated
                      ? isCritical
                        ? 'text-rose-400'
                        : 'text-amber-400'
                      : 'text-emerald-400'
                  }`}
                >
                  {isOffline ? 'OFFLINE' : `${latencyMs} ms`}
                </span>
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 tabular-nums">
                <span>Base: {baselineMs} ms</span>
                <span>
                  Variação: {latencyDeltaMs > 0 ? `+${latencyDeltaMs} ms` : '0 ms'}
                </span>
              </div>
              {isLatencyElevated && (
                <p className="text-[10px] text-amber-300/90 pt-0.5">
                  Latência acima do ideal para transmissão ao vivo de baixa latência.
                </p>
              )}
            </div>

            {/* Bitrate Health vs 70% Target Threshold */}
            <div className="p-2.5 rounded-lg bg-[#080a0f] border border-neutral-800/80 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400">Bitrate vs Target</span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    isBitrateLow
                      ? bitratePct < 50
                        ? 'text-rose-400'
                        : 'text-amber-400'
                      : 'text-sky-300'
                  }`}
                >
                  {hasBitrateTarget
                    ? `${metrics.currentBitrateKbps.toLocaleString()} / ${metrics.targetBitrateKbps.toLocaleString()} kbps (${bitratePct}%)`
                    : `${studioSettings.output.videoBitrateKbps.toLocaleString()} kbps alvo`}
                </span>
              </div>

              {/* Bar with 70% threshold marker */}
              <div className="relative h-2 bg-slate-900 rounded overflow-hidden border border-neutral-800">
                <div
                  className={`h-full transition-all duration-300 ${
                    isBitrateLow
                      ? bitratePct < 50
                        ? 'bg-rose-500'
                        : 'bg-amber-400'
                      : 'bg-emerald-400'
                  }`}
                  style={{ width: `${bitratePct}%` }}
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-white/70"
                  style={{ left: '70%' }}
                  title="Limite mínimo recomendado: 70% do target"
                />
              </div>

              <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                <span>Limite alerta: &lt; 70%</span>
                <span>
                  {hasBitrateTarget
                    ? isBitrateLow
                      ? 'Queda crítica de envio'
                      : 'Envio dentro do alvo'
                    : 'Aguardando stream ativo'}
                </span>
              </div>
            </div>

            {/* Active Encoder Profile */}
            <div className="p-2.5 rounded-lg bg-[#080a0f] border border-neutral-800/80 space-y-1 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Encoder Atual</span>
                <span className="font-mono font-semibold text-slate-200">
                  {ENCODER_LABELS[studioSettings.output.videoEncoder]} ·{' '}
                  {studioSettings.output.encoderPreset}
                </span>
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                <span>
                  {studioSettings.output.rateControl} · KF {studioSettings.output.keyframeIntervalSec}s
                </span>
                <span>
                  Bitrate Dinâmico:{' '}
                  <strong
                    className={
                      studioSettings.advanced.dynamicBitrate
                        ? 'text-emerald-400'
                        : 'text-slate-400'
                    }
                  >
                    {studioSettings.advanced.dynamicBitrate ? 'ATIVO' : 'OFF'}
                  </strong>
                </span>
              </div>
            </div>

            {recentlyOptimized && (
              <div className="px-2.5 py-1.5 rounded-lg bg-emerald-950/70 border border-emerald-500/40 text-emerald-300 text-[11px] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Encoder otimizado para baixa latência e estabilidade de rede.
                </span>
              </div>
            )}

            {/* Quick-Click Optimize Encoder CTA + Secondary Links */}
            <div className="space-y-1.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  onOptimizeEncoder();
                }}
                className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs transition-colors border border-sky-400/50"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Otimizar Encoder Agora</span>
              </button>

              <div className="flex items-center gap-1.5">
                {onOpenStats && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      onOpenStats();
                    }}
                    className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded bg-[#080a0f] hover:bg-slate-800 border border-neutral-800 text-slate-300 text-[11px] transition-colors"
                  >
                    <Activity className="w-3 h-3 text-sky-400" />
                    <span>Ver Telemetria</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenSettings();
                  }}
                  className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded bg-[#080a0f] hover:bg-slate-800 border border-neutral-800 text-slate-300 text-[11px] transition-colors"
                >
                  <Sliders className="w-3 h-3 text-slate-400" />
                  <span>Config. Saída</span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
