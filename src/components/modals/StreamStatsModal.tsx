/**
 * StreamStatsModal Component - Kontrast Live Studio
 * Comprehensive live broadcast, encoder, CPU, GPU, FPS, dropped frames, and audio telemetry pop-up
 */

import React, { useEffect, useRef } from 'react';
import {
  Activity,
  Cpu,
  Gauge,
  HardDrive,
  Radio,
  RotateCcw,
  Volume2,
  X,
  AlertTriangle,
  CheckCircle2,
  Disc,
  Video,
  Network,
} from 'lucide-react';
import {
  AudioChannel,
  PerformanceMetrics,
  RecordingDestination,
  StreamDestination,
  StudioScene,
  TelemetrySample,
} from '../../types';
import { gpuColorGrader } from '../../engine/gpuColorGrader';
import { audioMixer } from '../../engine/audioMixer';
import { broadcastCompositor } from '../../engine/compositor';

interface StreamStatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  metrics: PerformanceMetrics;
  history: TelemetrySample[];
  destinations: StreamDestination[];
  recordingH: RecordingDestination;
  recordingV: RecordingDestination;
  isVirtualCamActive: boolean;
  activeScene: StudioScene | null;
  scenesCount: number;
  audioChannels: AudioChannel[];
  onResetCounters: () => void;
}

const formatDuration = (sec: number): string => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s
    .toString()
    .padStart(2, '0')}`;
};

const formatBytes = (bytes: number): string => {
  if (bytes <= 0) return '0.0 MB';
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const StreamStatsModal: React.FC<StreamStatsModalProps> = ({
  isOpen,
  onClose,
  metrics,
  history,
  destinations,
  recordingH,
  recordingV,
  isVirtualCamActive,
  activeScene,
  scenesCount,
  audioChannels,
  onResetCounters,
}) => {
  const chartCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  // Draw rolling 30s FPS / CPU / GPU telemetry chart on Canvas
  useEffect(() => {
    if (!isOpen) return;
    const canvas = chartCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle horizontal reference lines (25%, 50%, 75%)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 3; i++) {
      const y = Math.round((h * i) / 4) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    if (history.length < 2) return;

    const drawSeries = (
      values: number[],
      maxVal: number,
      strokeColor: string,
      fillColor?: string
    ) => {
      ctx.save();
      ctx.beginPath();
      const count = values.length;
      values.forEach((val, idx) => {
        const x = (idx / Math.max(1, count - 1)) * w;
        const norm = Math.max(0, Math.min(1, val / maxVal));
        const y = h - norm * (h - 10) - 5;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });

      if (fillColor) {
        ctx.save();
        ctx.lineTo(w, h);
        ctx.lineTo(0, h);
        ctx.closePath();
        ctx.fillStyle = fillColor;
        ctx.fill();
        ctx.restore();
      }

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    };

    // CPU (%)
    drawSeries(
      history.map((s) => s.cpuUsagePct),
      100,
      '#38bdf8',
      'rgba(56, 189, 248, 0.08)'
    );
    // GPU (%)
    drawSeries(
      history.map((s) => s.gpuUsagePct),
      100,
      '#a855f7'
    );
    // FPS scaled to 0-70 range
    drawSeries(
      history.map((s) => s.fps),
      Math.max(60, metrics.targetFps + 10),
      '#10b981'
    );
  }, [isOpen, history, metrics.targetFps]);

  if (!isOpen) return null;

  const cpuCores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  const gpuInfo = gpuColorGrader.getGpuInfo();
  const ndiStats = broadcastCompositor.getActiveNdiStatsList();
  const audioSampleRate = audioMixer.getSampleRate();

  const activeStreams = destinations.filter((d) => d.isStreaming);
  const configuredBitrateKbps = destinations.reduce((sum, d) => sum + d.bitrateKbps, 0);
  const totalBytesSent = destinations.reduce((sum, d) => sum + d.bytesSent, 0);

  const dropRatioPct =
    metrics.totalFrames > 0
      ? ((metrics.droppedFrames / metrics.totalFrames) * 100).toFixed(2)
      : '0.00';
  const dropNumeric = parseFloat(dropRatioPct);

  const dropHealth =
    dropNumeric >= 1.0
      ? { label: 'Frame Loss', textClass: 'text-rose-400', barClass: 'bg-rose-500' }
      : metrics.droppedFrames > 0
        ? { label: 'Minor Skips', textClass: 'text-amber-400', barClass: 'bg-amber-500' }
        : { label: 'Nominal', textClass: 'text-emerald-400', barClass: 'bg-emerald-500' };

  const visibleSourcesCount =
    activeScene?.sources.filter((s) => s.horizontalTransform.visible).length || 0;
  const totalSourcesCount = activeScene?.sources.length || 0;
  const liveAudioCount = audioChannels.filter((c) => !c.muted).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl bg-[#0e1219] border border-neutral-800 rounded-xl shadow-2xl flex flex-col overflow-hidden max-h-[88vh]">
        {/* Header */}
        <div className="h-12 px-5 bg-[#0b0e14] border-b border-neutral-800/80 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Activity className="w-4 h-4 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-xs font-bold text-slate-100 uppercase tracking-wider truncate">
                Broadcast &amp; System Telemetry
              </h3>
              <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      activeStreams.length > 0 ? 'bg-rose-500 animate-pulse' : 'bg-emerald-500'
                    }`}
                  />
                  {activeStreams.length > 0
                    ? `LIVE · ${activeStreams.length} stream(s)`
                    : 'ENGINE ACTIVE · STANDBY'}
                </span>
                <span className="text-slate-700">·</span>
                <span>Dual 16:9 / 9:16 Compositor</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onResetCounters}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-slate-300 hover:text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              title="Reset dropped frame and total frame counters"
            >
              <RotateCcw className="w-3 h-3 text-sky-400" />
              <span>Reset Counters</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              aria-label="Close telemetry popup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 space-y-4 overflow-y-auto text-xs">
          {/* Primary 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* 1. FPS & Frame Timing */}
            <div className="bg-[#080a0f] border border-neutral-800/80 rounded-lg p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="font-medium">Frame Rate</span>
                <Gauge className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <div className="flex items-baseline justify-between font-mono tabular-nums">
                <span className="text-xl font-bold text-slate-100">
                  {metrics.fps}
                  <span className="text-xs font-normal text-slate-500 ml-1">
                    / {metrics.targetFps} FPS
                  </span>
                </span>
                <span
                  className={`text-[11px] font-semibold ${
                    metrics.fps >= metrics.targetFps * 0.9 ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {metrics.renderLatencyMs.toFixed(1)} ms
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-200"
                  style={{
                    width: `${Math.min(100, (metrics.fps / Math.max(1, metrics.targetFps)) * 100)}%`,
                  }}
                />
              </div>
              <p className="text-[10px] font-mono tabular-nums text-slate-500">
                Frame budget: {metrics.renderLatencyMs.toFixed(1)} / 16.7 ms
              </p>
            </div>

            {/* 2. Dropped / Skipped Frames */}
            <div className="bg-[#080a0f] border border-neutral-800/80 rounded-lg p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="font-medium">Dropped Frames</span>
                {metrics.droppedFrames > 0 ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                )}
              </div>
              <div className="flex items-baseline justify-between font-mono tabular-nums">
                <span className={`text-xl font-bold ${dropHealth.textClass}`}>
                  {metrics.droppedFrames.toLocaleString()}
                </span>
                <span className={`text-[11px] font-semibold ${dropHealth.textClass}`}>
                  {dropRatioPct}% ({dropHealth.label})
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${dropHealth.barClass}`}
                  style={{ width: `${Math.max(4, Math.min(100, dropNumeric * 10))}%` }}
                />
              </div>
              <p className="text-[10px] font-mono tabular-nums text-slate-500">
                Total rendered: {metrics.totalFrames.toLocaleString()} frames
              </p>
            </div>

            {/* 3. Frame Budget */}
            <div className="bg-[#080a0f] border border-neutral-800/80 rounded-lg p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="font-medium">Frame Budget Load</span>
                <Cpu className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <div className="flex items-baseline justify-between font-mono tabular-nums">
                <span className="text-xl font-bold text-sky-300">{metrics.cpuUsagePct}%</span>
                <span className="text-[11px] text-slate-400">{cpuCores} cores</span>
              </div>
              <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${
                    metrics.cpuUsagePct > 80
                      ? 'bg-rose-500'
                      : metrics.cpuUsagePct > 60
                        ? 'bg-amber-500'
                        : 'bg-sky-500'
                  }`}
                  style={{ width: `${Math.min(100, metrics.cpuUsagePct)}%` }}
                />
              </div>
              <p className="text-[10px] font-mono tabular-nums text-slate-500 truncate">
                {metrics.memoryUsageMb > 0
                  ? `JS Heap: ${metrics.memoryUsageMb} MB`
                  : 'JS Heap: N/D nesta engine'}
              </p>
            </div>

            {/* 4. WebGL Grading Load */}
            <div className="bg-[#080a0f] border border-neutral-800/80 rounded-lg p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="font-medium">WebGL Grading Load</span>
                <HardDrive className="w-3.5 h-3.5 text-purple-400" />
              </div>
              <div className="flex items-baseline justify-between font-mono tabular-nums">
                <span className="text-xl font-bold text-purple-300">{metrics.gpuUsagePct}%</span>
                <span className="text-[11px] text-slate-400">
                  {gpuInfo.webglSupported ? 'WebGL On' : '2D Mode'}
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${
                    metrics.gpuUsagePct > 85
                      ? 'bg-rose-500'
                      : metrics.gpuUsagePct > 65
                        ? 'bg-amber-500'
                        : 'bg-purple-500'
                  }`}
                  style={{ width: `${Math.min(100, metrics.gpuUsagePct)}%` }}
                />
              </div>
              <p
                className="text-[10px] font-mono text-slate-500 truncate"
                title={gpuInfo.rendererName}
              >
                {gpuInfo.rendererName}
              </p>
            </div>
          </div>

          {/* Rolling 30s Performance Timeline Chart */}
          <div className="bg-[#080a0f] border border-neutral-800/80 rounded-lg p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">
                Real-Time Performance History (Last 30s)
              </span>
              <div className="flex items-center gap-4 text-[11px] font-mono tabular-nums">
                <span className="flex items-center gap-1.5 text-emerald-400">
                  <span className="w-2.5 h-0.5 bg-emerald-400 inline-block" />
                  FPS ({metrics.fps})
                </span>
                <span className="flex items-center gap-1.5 text-sky-400">
                  <span className="w-2.5 h-0.5 bg-sky-400 inline-block" />
                  Frame ({metrics.cpuUsagePct}%)
                </span>
                <span className="flex items-center gap-1.5 text-purple-400">
                  <span className="w-2.5 h-0.5 bg-purple-400 inline-block" />
                  WebGL ({metrics.gpuUsagePct}%)
                </span>
              </div>
            </div>

            <div className="relative h-28 w-full bg-[#06080c] border border-neutral-800/70 rounded overflow-hidden">
              <canvas
                ref={chartCanvasRef}
                width={780}
                height={112}
                className="w-full h-full block"
              />
            </div>
          </div>

          {/* Detailed Subsystem Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Left: Engine, Audio, Recording & Composition */}
            <div className="bg-[#080a0f] border border-neutral-800/80 rounded-lg p-3.5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-neutral-800/80">
                <span className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
                  Engine &amp; Capture Pipeline
                </span>
                <span className="text-[11px] font-mono text-slate-500">1080p60 + 9:16</span>
              </div>

              <div className="space-y-2 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Active Program Scene</span>
                  <span className="font-mono text-slate-200 tabular-nums">
                    {activeScene?.name || 'None'} · {visibleSourcesCount}/{totalSourcesCount} sources ({scenesCount} scenes)
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Color Shader &amp; LUTs</span>
                  <span className="font-mono text-slate-200 tabular-nums">
                    {gpuInfo.webglSupported ? 'WebGL Fragment' : 'CPU Fallback'} · {gpuInfo.cachedLuts} cached LUTs
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                    Audio Engine Sync
                  </span>
                  <span className="font-mono text-slate-200 tabular-nums">
                    {metrics.audioLatencyMs > 0 ? `${metrics.audioLatencyMs} ms` : '—'} · {(audioSampleRate / 1000).toFixed(1)} kHz · {liveAudioCount}/{audioChannels.length} live
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Disc className={`w-3.5 h-3.5 ${recordingH.isRecording ? 'text-rose-400' : 'text-slate-500'}`} />
                    ISO Recording (16:9)
                  </span>
                  <span
                    className={`font-mono tabular-nums ${
                      recordingH.isRecording ? 'text-rose-300 font-semibold' : 'text-slate-400'
                    }`}
                  >
                    {recordingH.isRecording
                      ? `REC ${formatDuration(recordingH.durationSeconds)} · ${recordingH.resolution}`
                      : `Standby · ${recordingH.resolution} (${recordingH.container.toUpperCase()})`}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Disc className={`w-3.5 h-3.5 ${recordingV.isRecording ? 'text-rose-400' : 'text-slate-500'}`} />
                    ISO Recording (9:16)
                  </span>
                  <span
                    className={`font-mono tabular-nums ${
                      recordingV.isRecording ? 'text-rose-300 font-semibold' : 'text-slate-400'
                    }`}
                  >
                    {recordingV.isRecording
                      ? `REC ${formatDuration(recordingV.durationSeconds)} · ${recordingV.resolution}`
                      : `Standby · ${recordingV.resolution} (${recordingV.container.toUpperCase()})`}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Video className={`w-3.5 h-3.5 ${isVirtualCamActive ? 'text-emerald-400' : 'text-slate-500'}`} />
                    Picture-in-Picture Feed
                  </span>
                  <span
                    className={`font-mono ${
                      isVirtualCamActive ? 'text-emerald-400 font-semibold' : 'text-slate-400'
                    }`}
                  >
                    {isVirtualCamActive ? 'Active (1920×1080 PiP)' : 'Inactive'}
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Streaming Bitrate & Destinations */}
            <div className="bg-[#080a0f] border border-neutral-800/80 rounded-lg p-3.5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-neutral-800/80">
                <span className="text-xs font-semibold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 text-sky-400" />
                  Stream Outputs &amp; Bitrate
                </span>
                <span className="text-[11px] font-mono tabular-nums text-sky-300 font-semibold">
                  {metrics.currentBitrateKbps.toLocaleString()} kbps active
                </span>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                <span>Configured Target: {configuredBitrateKbps.toLocaleString()} kbps</span>
                <span>Session Sent: {formatBytes(totalBytesSent)}</span>
              </div>

              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {destinations.map((dest) => (
                  <div
                    key={dest.id}
                    className="flex items-center justify-between px-2.5 py-2 rounded bg-[#0b0e14] border border-neutral-800/70 gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-slate-200 truncate">{dest.name}</span>
                        <span className="text-[10px] font-mono text-slate-500 shrink-0">
                          {dest.targetFormat === 'horizontal' ? '16:9' : '9:16'}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-500 block truncate">
                        {dest.encoder.toUpperCase()} · {dest.bitrateKbps} kbps @ {dest.fps}fps
                      </span>
                    </div>

                    <div className="text-right font-mono tabular-nums shrink-0">
                      <span
                        className={`text-[10px] font-semibold block ${
                          dest.isStreaming ? 'text-rose-400' : 'text-slate-500'
                        }`}
                      >
                        {dest.isStreaming
                          ? `LIVE · ${formatDuration(dest.streamDurationSeconds)}`
                          : 'OFFLINE'}
                      </span>
                      <span className="text-[10px] text-slate-500 block">
                        {formatBytes(dest.bytesSent)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Active NDI Network Sources (only shown if NDI inputs exist) */}
          {ndiStats.length > 0 && (
            <div className="bg-[#080a0f] border border-neutral-800/80 rounded-lg p-3.5 space-y-2.5">
              <div className="flex items-center justify-between pb-2 border-b border-neutral-800/80">
                <span className="text-xs font-semibold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                  <Network className="w-3.5 h-3.5 text-sky-400" />
                  NDI Network Receivers
                </span>
                <span className="text-[11px] font-mono text-slate-500">
                  {ndiStats.length} active feed(s)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ndiStats.map((ndi) => (
                  <div
                    key={ndi.sourceId}
                    className="flex items-center justify-between p-2 rounded bg-[#0b0e14] border border-neutral-800/70 font-mono text-[11px] tabular-nums"
                  >
                    <div className="min-w-0">
                      <span className="text-slate-200 font-semibold block truncate">
                        {ndi.sourceName}
                      </span>
                      <span className="text-[10px] text-slate-500 block">{ndi.ipAddress}</span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-sky-300 block">
                        {ndi.receivedFps} FPS · {ndi.bitrateMbps} Mbps
                      </span>
                      <span className="text-[10px] text-slate-500 block">
                        Buf {ndi.bufferLatencyMs} ms · Drop {ndi.droppedPackets}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="h-10 px-5 bg-[#0b0e14] border-t border-neutral-800/80 flex items-center justify-between text-[11px] font-mono text-slate-500 shrink-0">
          <span>Telemetry refreshes at 1 Hz from live WebGL/Canvas compositor &amp; encoder loop</span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-slate-200 font-semibold text-xs transition-colors whitespace-nowrap"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
