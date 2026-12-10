/**
 * StudioFooter Component - Kontrast Live Studio
 * Bottom telemetry bar displaying output resolution, bitrate, FPS, CPU, GPU, RAM, Total,
 * Second-Monitor Projector launcher (Multiview, PGM, PVW, Vertical, or any Scene),
 * and Floating Multistream Window trigger.
 */

import React, { useState } from 'react';
import {
  Activity,
  ChevronUp,
  Cpu,
  Gauge,
  Grid,
  HardDrive,
  Layers,
  Maximize2,
  Monitor,
  MonitorPlay,
  Radio,
  Share2,
  Smartphone,
  Tv,
  X,
} from 'lucide-react';
import {
  MAX_SIMULTANEOUS_MULTISTREAM,
  PerformanceMetrics,
  RecordingDestination,
  StreamDestination,
  StudioScene,
  StudioSettings,
} from '../../types';
import {
  ProjectionOpenOptions,
  ProjectionTarget,
} from '../modals/SecondMonitorProjector';

interface StudioFooterProps {
  metrics: PerformanceMetrics;
  studioSettings: StudioSettings;
  destinations: StreamDestination[];
  recordingH: RecordingDestination;
  recordingV: RecordingDestination;
  isVirtualCamActive: boolean;
  scenes: StudioScene[];
  activeSceneId: string;
  projectionTarget: ProjectionTarget | null;
  onSelectProjection: (target: ProjectionTarget | null, opts?: ProjectionOpenOptions) => void;
  onFocusProjection?: () => void;
  isMultistreamFloatingOpen: boolean;
  onToggleMultistreamFloating: () => void;
  onOpenStats?: () => void;
}

const formatTotalData = (bytes: number): string => {
  if (bytes <= 0) return '0 MB';
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const formatRam = (mb: number): string => {
  if (mb <= 0) return 'N/D';
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  return `${mb} MB`;
};

export const StudioFooter: React.FC<StudioFooterProps> = ({
  metrics,
  studioSettings,
  destinations,
  recordingH,
  recordingV,
  isVirtualCamActive,
  scenes,
  activeSceneId,
  projectionTarget,
  onSelectProjection,
  onFocusProjection,
  isMultistreamFloatingOpen,
  onToggleMultistreamFloating,
  onOpenStats,
}) => {
  const [showProjectMenu, setShowProjectMenu] = useState(false);

  const activeStreams = destinations.filter((d) => d.isStreaming);
  const activeStreamBitrate = activeStreams.reduce((sum, d) => sum + d.bitrateKbps, 0);
  const configuredBitrate =
    destinations[0]?.bitrateKbps ?? studioSettings.output.videoBitrateKbps;
  const displayBitrate =
    recordingH.isRecording || recordingV.isRecording || activeStreams.length > 0
      ? metrics.currentBitrateKbps
      : configuredBitrate;

  const totalOutputBitrateKbps =
    recordingH.isRecording || recordingV.isRecording ? metrics.currentBitrateKbps : 0;

  const totalBytes =
    destinations.reduce((sum, d) => sum + (d.bytesSent || 0), 0) +
    (recordingH.fileSizeBytes || 0) +
    (recordingV.fileSizeBytes || 0);

  const activeOutputsCount =
    activeStreams.length +
    (recordingH.isRecording ? 1 : 0) +
    (recordingV.isRecording ? 1 : 0) +
    (isVirtualCamActive ? 1 : 0) +
    (projectionTarget ? 1 : 0);

  const resolutionLabel = studioSettings.video.outputResolutionH.replace('x', '×');
  const fpsHealthy = metrics.fps >= metrics.targetFps - 3;

  const projectionLabel = projectionTarget
    ? projectionTarget.kind === 'multiview'
      ? 'Multiview'
      : projectionTarget.kind === 'pgm'
      ? 'PGM'
      : projectionTarget.kind === 'pvw'
      ? 'PVW'
      : projectionTarget.kind === 'vertical'
      ? '9:16'
      : scenes.find((s) => s.id === projectionTarget.sceneId)?.name || 'Cena'
    : null;

  return (
    <footer className="h-8 shrink-0 bg-[#0b0e14] border-t border-neutral-800/90 px-3 flex items-center justify-between gap-3 text-[11px] font-mono select-none relative z-30">
      {/* Output & System Telemetry */}
      <div
        onClick={onOpenStats}
        className={`flex items-center gap-2.5 lg:gap-3.5 overflow-x-auto no-scrollbar min-w-0 ${
          onOpenStats ? 'cursor-pointer hover:opacity-95' : ''
        }`}
        title="Clique para abrir estatísticas detalhadas de transmissão e hardware"
      >
        {/* Output Resolution */}
        <div className="flex items-center gap-1.5 shrink-0">
          <Monitor className="w-3 h-3 text-sky-400" />
          <span className="text-slate-500">Saída</span>
          <span className="text-slate-100 font-semibold tabular-nums">
            {resolutionLabel}
          </span>
        </div>

        <span className="text-slate-800 shrink-0">|</span>

        {/* Bitrate */}
        <div className="flex items-center gap-1.5 shrink-0">
          <Gauge
            className={`w-3 h-3 ${
              activeStreams.length > 0 ? 'text-rose-400' : 'text-sky-400'
            }`}
          />
          <span className="text-slate-500">Bitrate</span>
          <span
            className={`font-semibold tabular-nums ${
              activeStreams.length > 0 ? 'text-sky-300' : 'text-slate-200'
            }`}
          >
            {displayBitrate} kbps
          </span>
        </div>

        <span className="text-slate-800 shrink-0">|</span>

        {/* FPS */}
        <div className="flex items-center gap-1.5 shrink-0">
          <Activity
            className={`w-3 h-3 ${
              fpsHealthy ? 'text-emerald-400' : 'text-amber-400'
            }`}
          />
          <span className="text-slate-500">FPS</span>
          <span
            className={`font-semibold tabular-nums ${
              fpsHealthy ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {metrics.fps}
            <span className="text-slate-500 font-normal">/{metrics.targetFps}</span>
          </span>
        </div>

        <span className="text-slate-800 shrink-0">|</span>

        {/* Frame Budget */}
        <div className="flex items-center gap-1.5 shrink-0">
          <Cpu className="w-3 h-3 text-slate-400" />
          <span className="text-slate-500">Frame</span>
          <span
            className={`font-semibold tabular-nums ${
              metrics.cpuUsagePct > 80
                ? 'text-rose-400'
                : metrics.cpuUsagePct > 60
                ? 'text-amber-300'
                : 'text-slate-200'
            }`}
          >
            {metrics.cpuUsagePct}%
          </span>
        </div>

        <span className="text-slate-800 shrink-0">|</span>

        {/* WebGL */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-slate-500">WebGL</span>
          <span
            className={`font-semibold tabular-nums ${
              metrics.gpuUsagePct > 85
                ? 'text-rose-400'
                : metrics.gpuUsagePct > 65
                ? 'text-amber-300'
                : 'text-sky-300'
            }`}
          >
            {metrics.gpuUsagePct}%
          </span>
        </div>

        <span className="text-slate-800 shrink-0">|</span>

        {/* RAM */}
        <div className="flex items-center gap-1.5 shrink-0">
          <HardDrive className="w-3 h-3 text-slate-400" />
          <span className="text-slate-500">RAM</span>
          <span className="text-slate-200 font-semibold tabular-nums">
            {formatRam(metrics.memoryUsageMb)}
          </span>
        </div>

        <span className="text-slate-800 shrink-0">|</span>

        {/* Total */}
        <div
          className="flex items-center gap-1.5 shrink-0"
          title={`Saídas ativas: ${activeOutputsCount} · Bitrate total: ${totalOutputBitrateKbps} kbps · Dados enviados/gravados: ${formatTotalData(totalBytes)}`}
        >
          <Layers className="w-3 h-3 text-sky-400" />
          <span className="text-slate-500">Total</span>
          <span className="text-slate-100 font-semibold tabular-nums">
            {activeOutputsCount}{' '}
            <span className="text-slate-400 font-normal">
              {activeOutputsCount === 1 ? 'saída' : 'saídas'}
            </span>
            {totalOutputBitrateKbps > 0 && (
              <span className="text-sky-300 font-semibold">
                {' '}
                · {totalOutputBitrateKbps} kbps
              </span>
            )}
            <span className="text-slate-400 font-normal">
              {' '}
              · {formatTotalData(totalBytes)}
            </span>
          </span>
        </div>
      </div>

      {/* Right Buttons: Projetar 2º Monitor & Multistream Flutuante */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Second Monitor Projector Selector */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowProjectMenu((v) => !v)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-sans font-semibold transition-colors whitespace-nowrap ${
              projectionTarget
                ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-300 hover:bg-emerald-900/60'
                : 'bg-[#151b26] hover:bg-slate-800 border-neutral-700/80 text-slate-200'
            }`}
            title="Projetar Multiview, PGM, PVW ou qualquer cena em um 2º monitor"
          >
            <MonitorPlay className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>
              {projectionLabel ? `Projetando: ${projectionLabel}` : 'Projetar 2º Monitor'}
            </span>
            <ChevronUp
              className={`w-3 h-3 text-slate-400 transition-transform ${
                showProjectMenu ? 'rotate-180' : ''
              }`}
            />
          </button>

          {showProjectMenu && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setShowProjectMenu(false)}
              />
              <div className="absolute right-0 bottom-full mb-1.5 z-50 w-76 bg-[#10141d] border border-neutral-700/90 rounded-xl shadow-2xl p-1.5 font-sans text-xs space-y-0.5">
                <div className="px-2 py-1 flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                    Projetar (Janela Móvel)
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">
                    Tela Cheia
                  </span>
                </div>

                {/* Multiview */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProjection({ kind: 'multiview' });
                      setShowProjectMenu(false);
                    }}
                    className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 transition-colors ${
                      projectionTarget?.kind === 'multiview'
                        ? 'bg-sky-950/70 text-sky-300 font-semibold'
                        : 'text-slate-200 hover:bg-slate-800/80'
                    }`}
                    title="Abrir Multiview em janela móvel (arraste para outro monitor)"
                  >
                    <Grid className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span className="truncate">Multiview (PVW + PGM + Cenas)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProjection({ kind: 'multiview' }, { fullscreen: true });
                      setShowProjectMenu(false);
                    }}
                    className="p-1.5 rounded-lg bg-[#151b26] hover:bg-sky-600 border border-neutral-800 hover:border-sky-500 text-slate-300 hover:text-white transition-colors shrink-0"
                    title="Projetar Multiview em Tela Cheia"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* PGM */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProjection({ kind: 'pgm' });
                      setShowProjectMenu(false);
                    }}
                    className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 transition-colors ${
                      projectionTarget?.kind === 'pgm'
                        ? 'bg-rose-950/70 text-rose-200 font-semibold'
                        : 'text-slate-200 hover:bg-slate-800/80'
                    }`}
                    title="Abrir PGM 16:9 em janela móvel (arraste para outro monitor)"
                  >
                    <Radio className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    <span className="truncate">PGM (Programa 16:9)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProjection({ kind: 'pgm' }, { fullscreen: true });
                      setShowProjectMenu(false);
                    }}
                    className="p-1.5 rounded-lg bg-[#151b26] hover:bg-sky-600 border border-neutral-800 hover:border-sky-500 text-slate-300 hover:text-white transition-colors shrink-0"
                    title="Projetar PGM 16:9 em Tela Cheia"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* PVW */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProjection({ kind: 'pvw' });
                      setShowProjectMenu(false);
                    }}
                    className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 transition-colors ${
                      projectionTarget?.kind === 'pvw'
                        ? 'bg-emerald-950/70 text-emerald-200 font-semibold'
                        : 'text-slate-200 hover:bg-slate-800/80'
                    }`}
                    title="Abrir PVW 16:9 em janela móvel (arraste para outro monitor)"
                  >
                    <Tv className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">PVW (Preview 16:9)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProjection({ kind: 'pvw' }, { fullscreen: true });
                      setShowProjectMenu(false);
                    }}
                    className="p-1.5 rounded-lg bg-[#151b26] hover:bg-sky-600 border border-neutral-800 hover:border-sky-500 text-slate-300 hover:text-white transition-colors shrink-0"
                    title="Projetar PVW 16:9 em Tela Cheia"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Vertical 9:16 */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProjection({ kind: 'vertical' });
                      setShowProjectMenu(false);
                    }}
                    className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 transition-colors ${
                      projectionTarget?.kind === 'vertical'
                        ? 'bg-sky-950/70 text-sky-300 font-semibold'
                        : 'text-slate-200 hover:bg-slate-800/80'
                    }`}
                    title="Abrir Vertical 9:16 em janela móvel (arraste para outro monitor)"
                  >
                    <Smartphone className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span className="truncate">Vertical 9:16 (PGM)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProjection({ kind: 'vertical' }, { fullscreen: true });
                      setShowProjectMenu(false);
                    }}
                    className="p-1.5 rounded-lg bg-[#151b26] hover:bg-sky-600 border border-neutral-800 hover:border-sky-500 text-slate-300 hover:text-white transition-colors shrink-0"
                    title="Projetar Vertical 9:16 em Tela Cheia"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {scenes.length > 0 && (
                  <>
                    <div className="border-t border-neutral-800 my-1" />
                    <div className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                      Cenas Individuais
                    </div>
                    <div className="max-h-40 overflow-y-auto space-y-0.5">
                      {scenes.map((sc) => {
                        const isProjScene =
                          projectionTarget?.kind === 'scene' &&
                          projectionTarget.sceneId === sc.id;
                        const isLiveScene = sc.id === activeSceneId;
                        return (
                          <div key={sc.id} className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onSelectProjection({ kind: 'scene', sceneId: sc.id });
                                setShowProjectMenu(false);
                              }}
                              className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors ${
                                isProjScene
                                  ? 'bg-sky-950/70 text-sky-300 font-semibold'
                                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                              }`}
                              title={`Abrir ${sc.name} em janela móvel (arraste para outro monitor)`}
                            >
                              <span className="truncate">{sc.name}</span>
                              {isLiveScene && (
                                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-rose-950/80 border border-rose-500/40 text-rose-300 shrink-0">
                                  PGM
                                </span>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectProjection(
                                  { kind: 'scene', sceneId: sc.id },
                                  { fullscreen: true }
                                );
                                setShowProjectMenu(false);
                              }}
                              className="p-1.5 rounded-lg bg-[#151b26] hover:bg-sky-600 border border-neutral-800 hover:border-sky-500 text-slate-300 hover:text-white transition-colors shrink-0"
                              title={`Projetar ${sc.name} em Tela Cheia`}
                            >
                              <Maximize2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}

                {projectionTarget && (
                  <>
                    <div className="border-t border-neutral-800 my-1" />
                    <div className="flex items-center gap-1">
                      {onFocusProjection && (
                        <button
                          type="button"
                          onClick={() => {
                            onFocusProjection();
                            setShowProjectMenu(false);
                          }}
                          className="flex-1 px-2.5 py-1.5 rounded-lg text-left flex items-center gap-1.5 text-sky-300 hover:bg-sky-950/50 font-medium transition-colors"
                        >
                          <MonitorPlay className="w-3.5 h-3.5 shrink-0" />
                          <span>Focar Janela</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onSelectProjection(projectionTarget, { fullscreen: true });
                          setShowProjectMenu(false);
                        }}
                        className="px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 text-slate-200 hover:bg-sky-600 font-medium transition-colors"
                        title="Ativar ou alternar Tela Cheia na janela atual"
                      >
                        <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Tela Cheia</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectProjection(null);
                        setShowProjectMenu(false);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 text-rose-300 hover:bg-rose-950/60 font-medium transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Encerrar Projeção</span>
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>

        {/* Multistream Floating Window Button */}
        <button
          type="button"
          onClick={onToggleMultistreamFloating}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-sans font-semibold transition-colors whitespace-nowrap ${
            isMultistreamFloatingOpen
              ? 'bg-[#1a2230] border-neutral-600 text-sky-300'
              : activeStreams.length > 0
              ? 'bg-rose-950/60 border-rose-500/60 text-rose-200 hover:bg-rose-950/80'
              : 'bg-[#151b26] hover:bg-neutral-800 border-neutral-700/80 text-slate-200'
          }`}
          title="Abrir janela flutuante idêntica ao módulo Multistream & Encoders"
        >
          <Share2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span>Multistream &amp; Encoders</span>
          {activeStreams.length > 0 && (
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-rose-600 text-white tabular-nums">
              {activeStreams.length}/{MAX_SIMULTANEOUS_MULTISTREAM}
            </span>
          )}
        </button>
      </div>
    </footer>
  );
};
