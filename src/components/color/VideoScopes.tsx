/**
 * VideoScopes Component - Kontrast Live Studio
 * Real-time Broadcast Video Scopes using density-accumulated phosphor rendering:
 * - Luminance Waveform Monitor (0–100 IRE)
 * - RGB Parade (Red, Green, Blue channels side-by-side)
 * - Vectorscope (Polar U/V chroma plot with 75% SMPTE color targets & skin tone axis)
 * - RGB & Luma Histogram with clipping indicators
 * - Quad View (All scopes simultaneously)
 */

import React, { useState, useEffect, useRef } from 'react';
import { Activity } from 'lucide-react';
import { AspectRatioFormat } from '../../types';
import { broadcastCompositor } from '../../engine/compositor';
import { RangeSlider } from '../common/RangeSlider';

export type ScopeMode = 'waveform' | 'parade' | 'vectorscope' | 'histogram' | 'quad';
export type ScopeSignalBus = 'program' | 'preview';

interface VideoScopesProps {
  initialFormat?: AspectRatioFormat;
  defaultSignalBus?: ScopeSignalBus;
  className?: string;
}

interface ScopeWorkBuffers {
  traceCanvas: HTMLCanvasElement;
  traceCtx: CanvasRenderingContext2D;
  hits: Uint16Array;
  hitsR: Uint16Array;
  hitsG: Uint16Array;
  hitsB: Uint16Array;
  imageData: ImageData | null;
}

export const VideoScopes: React.FC<VideoScopesProps> = ({
  initialFormat = 'horizontal',
  defaultSignalBus = 'program',
  className = '',
}) => {
  const [scopeMode, setScopeMode] = useState<ScopeMode>('waveform');
  const [format, setFormat] = useState<AspectRatioFormat>(initialFormat);
  const [signalBus, setSignalBus] = useState<ScopeSignalBus>(defaultSignalBus);
  const [graticuleIntensity, setGraticuleIntensity] = useState<number>(0.55);
  const [traceIntensity, setTraceIntensity] = useState<number>(0.85);
  const [showSkinLine, setShowSkinLine] = useState<boolean>(true);
  const [liveStatus, setLiveStatus] = useState<{
    hasSignal: boolean;
    fps: number;
    peakIre: number;
  }>({
    hasSignal: false,
    fps: 0,
    peakIre: 0,
  });

  useEffect(() => {
    setSignalBus(defaultSignalBus);
  }, [defaultSignalBus]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const workBuffersRef = useRef<ScopeWorkBuffers | null>(null);

  useEffect(() => {
    let animId = 0;
    let isDisposed = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!workBuffersRef.current && typeof document !== 'undefined') {
      const traceCanvas = document.createElement('canvas');
      traceCanvas.width = canvas.width;
      traceCanvas.height = canvas.height;
      const traceCtx = traceCanvas.getContext('2d');
      if (traceCtx) {
        const size = canvas.width * canvas.height;
        workBuffersRef.current = {
          traceCanvas,
          traceCtx,
          hits: new Uint16Array(size),
          hitsR: new Uint16Array(size),
          hitsG: new Uint16Array(size),
          hitsB: new Uint16Array(size),
          imageData: traceCtx.createImageData(canvas.width, canvas.height),
        };
      }
    }

    const work = workBuffersRef.current;
    const isVerticalProgram = format === 'vertical' && signalBus === 'program';
    const sampleW = isVerticalProgram ? 90 : 160;
    const sampleH = isVerticalProgram ? 160 : 90;

    let fpsFrames = 0;
    let fpsWindowStart = performance.now();
    let lastStatusPush = 0;

    const render = (now: number) => {
      if (isDisposed) return;

      const pixels = broadcastCompositor.sampleFramePixels(
        format,
        sampleW,
        sampleH,
        signalBus
      );

      const w = canvas.width;
      const h = canvas.height;

      // Clear with broadcast scope carbon background
      ctx.fillStyle = '#070a10';
      ctx.fillRect(0, 0, w, h);

      if (!pixels || pixels.length === 0) {
        drawStandbyScreen(ctx, w, h, graticuleIntensity, signalBus);
        if (now - lastStatusPush > 450) {
          lastStatusPush = now;
          setLiveStatus({ hasSignal: false, fps: 0, peakIre: 0 });
        }
        animId = requestAnimationFrame(render);
        return;
      }

      fpsFrames++;
      let maxLuma = 0;
      for (let i = 0; i < pixels.length; i += 16) {
        const luma = 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
        if (luma > maxLuma) maxLuma = luma;
      }

      if (now - lastStatusPush > 450) {
        const elapsed = Math.max(1, now - fpsWindowStart);
        const measuredFps = Math.min(60, Math.round((fpsFrames * 1000) / elapsed));
        fpsFrames = 0;
        fpsWindowStart = now;
        lastStatusPush = now;
        setLiveStatus({
          hasSignal: true,
          fps: measuredFps,
          peakIre: Math.round((maxLuma / 255) * 100),
        });
      }

      switch (scopeMode) {
        case 'waveform':
          drawWaveform(
            ctx,
            work,
            pixels,
            sampleW,
            sampleH,
            0,
            0,
            w,
            h,
            graticuleIntensity,
            traceIntensity
          );
          break;
        case 'parade':
          drawRgbParade(
            ctx,
            work,
            pixels,
            sampleW,
            sampleH,
            0,
            0,
            w,
            h,
            graticuleIntensity,
            traceIntensity
          );
          break;
        case 'vectorscope':
          drawVectorscope(
            ctx,
            work,
            pixels,
            sampleW,
            sampleH,
            0,
            0,
            w,
            h,
            graticuleIntensity,
            traceIntensity,
            showSkinLine
          );
          break;
        case 'histogram':
          drawHistogram(ctx, pixels, sampleW, sampleH, 0, 0, w, h, graticuleIntensity);
          break;
        case 'quad': {
          const hw = Math.floor(w / 2);
          const hh = Math.floor(h / 2);
          drawWaveform(
            ctx,
            work,
            pixels,
            sampleW,
            sampleH,
            0,
            0,
            hw,
            hh,
            graticuleIntensity,
            traceIntensity
          );
          drawRgbParade(
            ctx,
            work,
            pixels,
            sampleW,
            sampleH,
            hw,
            0,
            w - hw,
            hh,
            graticuleIntensity,
            traceIntensity
          );
          drawVectorscope(
            ctx,
            work,
            pixels,
            sampleW,
            sampleH,
            0,
            hh,
            hw,
            h - hh,
            graticuleIntensity,
            traceIntensity,
            showSkinLine
          );
          drawHistogram(ctx, pixels, sampleW, sampleH, hw, hh, w - hw, h - hh, graticuleIntensity);

          // Quadrant crosshair divider
          ctx.strokeStyle = 'rgba(30, 41, 59, 0.9)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(hw + 0.5, 0);
          ctx.lineTo(hw + 0.5, h);
          ctx.moveTo(0, hh + 0.5);
          ctx.lineTo(w, hh + 0.5);
          ctx.stroke();
          break;
        }
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      isDisposed = true;
      cancelAnimationFrame(animId);
    };
  }, [scopeMode, format, signalBus, graticuleIntensity, traceIntensity, showSkinLine]);

  return (
    <div
      className={`flex flex-col bg-[#0b0e14] border border-neutral-800/80 rounded-lg overflow-hidden select-none ${className}`}
    >
      {/* Top Row: Title + Bus + Format + Grid */}
      <div className="px-2.5 py-1.5 bg-[#080a0f] border-b border-neutral-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="font-semibold text-slate-200 text-[11px] whitespace-nowrap">
            Video Scopes
          </span>
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              liveStatus.hasSignal ? 'bg-emerald-400' : 'bg-amber-400'
            }`}
            title={liveStatus.hasSignal ? 'Live compositor feed' : 'Waiting for signal'}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {/* Program / Preview Bus Selector */}
          <div className="flex items-center bg-[#0e1219] border border-neutral-800 rounded p-0.5 font-mono text-[10px]">
            <button
              onClick={() => setSignalBus('program')}
              className={`px-1.5 py-0.5 rounded transition-colors ${
                signalBus === 'program'
                  ? 'bg-[#151b26] text-rose-300 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Monitorar saída Program (PGM)"
            >
              PGM
            </button>
            <button
              onClick={() => setSignalBus('preview')}
              className={`px-1.5 py-0.5 rounded transition-colors ${
                signalBus === 'preview'
                  ? 'bg-[#151b26] text-emerald-300 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Monitorar saída Preview (PVW)"
            >
              PVW
            </button>
          </div>

          {/* 16:9 / 9:16 Selector (when inspecting Program) */}
          {signalBus === 'program' && (
            <div className="flex items-center bg-[#0e1219] border border-neutral-800 rounded p-0.5 font-mono text-[10px]">
              <button
                onClick={() => setFormat('horizontal')}
                className={`px-1.5 py-0.5 rounded transition-colors ${
                  format === 'horizontal'
                    ? 'bg-[#151b26] text-sky-300 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                16:9
              </button>
              <button
                onClick={() => setFormat('vertical')}
                className={`px-1.5 py-0.5 rounded transition-colors ${
                  format === 'vertical'
                    ? 'bg-[#151b26] text-sky-300 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                9:16
              </button>
            </div>
          )}

          {(scopeMode === 'vectorscope' || scopeMode === 'quad') && (
            <button
              onClick={() => setShowSkinLine(!showSkinLine)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono border transition-colors whitespace-nowrap ${
                showSkinLine
                  ? 'bg-sky-950/60 border-sky-600/60 text-sky-300'
                  : 'bg-[#0e1219] border-neutral-800 text-slate-500'
              }`}
              title="Toggle I-Line (Skin Tone indicator axis at 57°)"
            >
              57°
            </button>
          )}

          <div className="flex items-center gap-1 font-mono text-[10px] text-slate-400 pl-0.5">
            <span>Grid</span>
            <RangeSlider
              min={0.15}
              max={1}
              step={0.05}
              value={graticuleIntensity}
              onChange={(e) => setGraticuleIntensity(parseFloat(e.target.value))}
              onReset={() => setGraticuleIntensity(0.55)}
              className="w-12 cursor-pointer"
              title="Graticule Intensity (Double-click to reset)"
            />
          </div>

          <div className="hidden @[360px]:flex items-center gap-1 font-mono text-[10px] text-slate-400">
            <span>Gain</span>
            <RangeSlider
              min={0.3}
              max={1.5}
              step={0.05}
              value={traceIntensity}
              onChange={(e) => setTraceIntensity(parseFloat(e.target.value))}
              onReset={() => setTraceIntensity(0.85)}
              className="w-12 cursor-pointer"
              title="Trace Phosphor Gain (Double-click to reset)"
            />
          </div>
        </div>
      </div>

      {/* Second Row: Full-Width Scope Mode Tabs */}
      <div className="px-2.5 py-1 bg-[#0b0e14] border-b border-neutral-800/80 grid grid-cols-5 gap-1 font-mono text-[10px]">
        {(
          [
            { id: 'waveform', label: 'Waveform' },
            { id: 'parade', label: 'Parade' },
            { id: 'vectorscope', label: 'Vector' },
            { id: 'histogram', label: 'Hist' },
            { id: 'quad', label: 'Quad' },
          ] as const
        ).map((mode) => (
          <button
            key={mode.id}
            onClick={() => setScopeMode(mode.id)}
            className={`py-1 rounded text-center transition-colors uppercase truncate ${
              scopeMode === mode.id
                ? 'bg-[#151b26] text-sky-300 font-semibold border border-sky-500/40'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            {mode.label}
          </button>
        ))}
      </div>

      {/* Main Scopes Canvas (explicit aspect box prevents height collapse in scroll containers) */}
      <div className="relative w-full aspect-[16/9] min-h-[200px] bg-[#070a10] p-1.5">
        <canvas
          ref={canvasRef}
          width={720}
          height={405}
          className="w-full h-full block rounded"
        />
      </div>

      {/* Footer Info Strip */}
      <div className="h-6 px-2.5 bg-[#080a0f] border-t border-neutral-800/80 flex items-center justify-between text-[10px] font-mono text-slate-500 shrink-0 gap-2">
        <div className="flex items-center gap-2.5 truncate">
          <span>IRE 0–100 [700 mV]</span>
          <span className="hidden @[340px]:inline text-slate-600">BT.709</span>
          {liveStatus.hasSignal && (
            <span className="text-slate-400">PEAK: {liveStatus.peakIre} IRE</span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              liveStatus.hasSignal ? 'bg-emerald-400' : 'bg-amber-400'
            }`}
          />
          <span className={liveStatus.hasSignal ? 'text-sky-400' : 'text-amber-400'}>
            {liveStatus.hasSignal
              ? `${signalBus === 'preview' ? 'PVW' : format === 'vertical' ? 'PGM 9:16' : 'PGM 16:9'} · ${liveStatus.fps} FPS`
              : 'STANDBY'}
          </span>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// STANDBY & PHOSPHOR RENDERING HELPERS
// ==========================================

function drawStandbyScreen(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  graticuleAlpha: number,
  signalBus: ScopeSignalBus
) {
  ctx.strokeStyle = `rgba(56, 189, 248, ${graticuleAlpha * 0.16})`;
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const y = Math.round((h * i) / 4) + 0.5;
    ctx.beginPath();
    ctx.moveTo(24, y);
    ctx.lineTo(w - 24, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#64748b';
  ctx.font = '12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    `STANDBY (${signalBus.toUpperCase()}) — AGUARDANDO SINAL DE VÍDEO`,
    w / 2,
    h / 2
  );
}

function ensureRegionImageData(
  work: ScopeWorkBuffers,
  plotW: number,
  plotH: number
): ImageData {
  if (
    !work.imageData ||
    work.imageData.width !== plotW ||
    work.imageData.height !== plotH
  ) {
    work.imageData = work.traceCtx.createImageData(plotW, plotH);
  }
  return work.imageData;
}

/**
 * 1. Luminance Waveform Monitor (0–100 IRE)
 */
function drawWaveform(
  ctx: CanvasRenderingContext2D,
  work: ScopeWorkBuffers | null,
  pixels: Uint8ClampedArray,
  sampleW: number,
  sampleH: number,
  x0: number,
  y0: number,
  w: number,
  h: number,
  graticuleAlpha: number,
  traceGain: number
) {
  const marginL = 36;
  const marginR = 12;
  const marginT = 22;
  const marginB = 18;
  const plotW = Math.max(32, Math.floor(w - marginL - marginR));
  const plotH = Math.max(32, Math.floor(h - marginT - marginB));

  ctx.fillStyle = '#94a3b8';
  ctx.font = '10px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('LUMINANCE WAVEFORM (IRE)', x0 + marginL, y0 + 14);

  const ireLevels = [100, 80, 60, 40, 20, 7.5, 0];
  ctx.lineWidth = 1;

  ireLevels.forEach((ire) => {
    const yNorm = 1 - ire / 100;
    const y = Math.round(y0 + marginT + yNorm * (plotH - 1)) + 0.5;

    ctx.strokeStyle =
      ire === 100 || ire === 0
        ? `rgba(56, 189, 248, ${Math.min(1, graticuleAlpha * 0.85)})`
        : ire === 7.5
        ? `rgba(244, 63, 94, ${Math.min(1, graticuleAlpha * 0.65)})`
        : `rgba(148, 163, 184, ${graticuleAlpha * 0.25})`;

    ctx.beginPath();
    if (ire === 7.5) ctx.setLineDash([3, 3]);
    else ctx.setLineDash([]);
    ctx.moveTo(x0 + marginL, y);
    ctx.lineTo(x0 + marginL + plotW, y);
    ctx.stroke();

    ctx.fillStyle = ire === 100 ? '#38bdf8' : ire === 7.5 ? '#f43f5e' : '#64748b';
    ctx.textAlign = 'right';
    ctx.fillText(`${ire}`, x0 + marginL - 5, y + 3);
  });
  ctx.setLineDash([]);

  if (!work) return;
  const totalCells = plotW * plotH;
  const hits = work.hits;
  hits.fill(0, 0, totalCells);

  const spanX = Math.max(1, Math.ceil(plotW / sampleW));
  for (let px = 0; px < sampleW; px++) {
    const baseCol = Math.min(plotW - 1, Math.floor((px / sampleW) * plotW));
    for (let py = 0; py < sampleH; py++) {
      const idx = (py * sampleW + px) * 4;
      const luma =
        0.2126 * pixels[idx] + 0.7152 * pixels[idx + 1] + 0.0722 * pixels[idx + 2];
      const row = Math.min(
        plotH - 1,
        Math.max(0, Math.round((1 - luma / 255) * (plotH - 1)))
      );
      const rowOffset = row * plotW;
      for (let dx = 0; dx < spanX && baseCol + dx < plotW; dx++) {
        hits[rowOffset + baseCol + dx]++;
      }
    }
  }

  const imgData = ensureRegionImageData(work, plotW, plotH);
  const data = imgData.data;
  const gainScale = 46 * traceGain;

  for (let i = 0; i < totalCells; i++) {
    const count = hits[i];
    const p = i * 4;
    if (count === 0) {
      data[p + 3] = 0;
    } else {
      const intensity = Math.min(1, Math.sqrt(count) * (gainScale / 255) + 0.32 * traceGain);
      const core = Math.max(0, (intensity - 0.55) / 0.45);
      data[p] = Math.round(56 + core * 185);
      data[p + 1] = Math.round(189 + core * 60);
      data[p + 2] = 248;
      data[p + 3] = Math.min(255, Math.round(intensity * 255));
    }
  }

  work.traceCtx.putImageData(imgData, 0, 0);
  ctx.drawImage(
    work.traceCanvas,
    0,
    0,
    plotW,
    plotH,
    x0 + marginL,
    y0 + marginT,
    plotW,
    plotH
  );
}

/**
 * 2. RGB Parade (Red, Green, Blue side-by-side)
 */
function drawRgbParade(
  ctx: CanvasRenderingContext2D,
  work: ScopeWorkBuffers | null,
  pixels: Uint8ClampedArray,
  sampleW: number,
  sampleH: number,
  x0: number,
  y0: number,
  w: number,
  h: number,
  graticuleAlpha: number,
  traceGain: number
) {
  const marginL = 32;
  const marginR = 12;
  const marginT = 22;
  const marginB = 18;
  const plotW = Math.max(48, Math.floor(w - marginL - marginR));
  const plotH = Math.max(32, Math.floor(h - marginT - marginB));

  ctx.fillStyle = '#94a3b8';
  ctx.font = '10px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('RGB PARADE (R / G / B)', x0 + marginL, y0 + 14);

  const colW = Math.floor(plotW / 3);
  const channels = [
    { name: 'RED', labelColor: '#ef4444' },
    { name: 'GREEN', labelColor: '#22c55e' },
    { name: 'BLUE', labelColor: '#3b82f6' },
  ];

  channels.forEach((ch, cIdx) => {
    const colX0 = x0 + marginL + cIdx * colW;

    ctx.fillStyle = ch.labelColor;
    ctx.font = '9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(ch.name, colX0 + colW / 2, y0 + marginT - 4);

    if (cIdx > 0) {
      ctx.strokeStyle = `rgba(148, 163, 184, ${graticuleAlpha * 0.45})`;
      ctx.beginPath();
      ctx.moveTo(colX0 + 0.5, y0 + marginT);
      ctx.lineTo(colX0 + 0.5, y0 + marginT + plotH);
      ctx.stroke();
    }
  });

  // Reference IRE lines across full Parade
  [0, 50, 100].forEach((ire) => {
    const y = Math.round(y0 + marginT + (1 - ire / 100) * (plotH - 1)) + 0.5;
    ctx.strokeStyle = `rgba(148, 163, 184, ${graticuleAlpha * (ire === 50 ? 0.2 : 0.35)})`;
    ctx.beginPath();
    ctx.moveTo(x0 + marginL, y);
    ctx.lineTo(x0 + marginL + plotW, y);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = '9px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${ire}`, x0 + marginL - 5, y + 3);
  });

  if (!work) return;
  const totalCells = plotW * plotH;
  const hitsR = work.hitsR;
  const hitsG = work.hitsG;
  const hitsB = work.hitsB;
  hitsR.fill(0, 0, totalCells);
  hitsG.fill(0, 0, totalCells);
  hitsB.fill(0, 0, totalCells);

  const spanX = Math.max(1, Math.ceil(colW / sampleW));
  for (let px = 0; px < sampleW; px++) {
    const localCol = Math.min(colW - 1, Math.floor((px / sampleW) * colW));
    for (let py = 0; py < sampleH; py++) {
      const idx = (py * sampleW + px) * 4;
      const rRow = Math.round((1 - pixels[idx] / 255) * (plotH - 1));
      const gRow = Math.round((1 - pixels[idx + 1] / 255) * (plotH - 1));
      const bRow = Math.round((1 - pixels[idx + 2] / 255) * (plotH - 1));

      const rOff = rRow * plotW + localCol;
      const gOff = gRow * plotW + colW + localCol;
      const bOff = bRow * plotW + colW * 2 + localCol;
      for (let dx = 0; dx < spanX; dx++) {
        if (localCol + dx < colW) {
          hitsR[rOff + dx]++;
          hitsG[gOff + dx]++;
          if (colW * 2 + localCol + dx < plotW) hitsB[bOff + dx]++;
        }
      }
    }
  }

  const imgData = ensureRegionImageData(work, plotW, plotH);
  const data = imgData.data;
  const gainScale = 52 * traceGain;

  for (let i = 0; i < totalCells; i++) {
    const cR = hitsR[i];
    const cG = hitsG[i];
    const cB = hitsB[i];
    const p = i * 4;
    if (cR > 0) {
      const t = Math.min(1, Math.sqrt(cR) * (gainScale / 255) + 0.34 * traceGain);
      const core = Math.max(0, (t - 0.55) / 0.45);
      data[p] = 248;
      data[p + 1] = Math.round(80 + core * 150);
      data[p + 2] = Math.round(80 + core * 150);
      data[p + 3] = Math.min(255, Math.round(t * 255));
    } else if (cG > 0) {
      const t = Math.min(1, Math.sqrt(cG) * (gainScale / 255) + 0.34 * traceGain);
      const core = Math.max(0, (t - 0.55) / 0.45);
      data[p] = Math.round(60 + core * 170);
      data[p + 1] = 232;
      data[p + 2] = Math.round(110 + core * 120);
      data[p + 3] = Math.min(255, Math.round(t * 255));
    } else if (cB > 0) {
      const t = Math.min(1, Math.sqrt(cB) * (gainScale / 255) + 0.34 * traceGain);
      const core = Math.max(0, (t - 0.55) / 0.45);
      data[p] = Math.round(80 + core * 150);
      data[p + 1] = Math.round(145 + core * 95);
      data[p + 2] = 250;
      data[p + 3] = Math.min(255, Math.round(t * 255));
    } else {
      data[p + 3] = 0;
    }
  }

  work.traceCtx.putImageData(imgData, 0, 0);
  ctx.drawImage(
    work.traceCanvas,
    0,
    0,
    plotW,
    plotH,
    x0 + marginL,
    y0 + marginT,
    plotW,
    plotH
  );
}

/**
 * 3. Vectorscope (Polar Chroma Phase with 75% SMPTE color targets & Skin Tone line)
 */
function drawVectorscope(
  ctx: CanvasRenderingContext2D,
  work: ScopeWorkBuffers | null,
  pixels: Uint8ClampedArray,
  _sampleW: number,
  _sampleH: number,
  x0: number,
  y0: number,
  w: number,
  h: number,
  graticuleAlpha: number,
  traceGain: number,
  showSkinLine: boolean
) {
  const cx = x0 + w / 2;
  const cy = y0 + h / 2 + 8;
  const radius = Math.max(28, Math.min(w, h) * 0.39);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '10px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('VECTORSCOPE (CHROMA & HUE)', x0 + 14, y0 + 14);

  // Outer circles (100% saturation and 75% SMPTE saturation)
  ctx.lineWidth = 1;
  ctx.strokeStyle = `rgba(56, 189, 248, ${graticuleAlpha * 0.4})`;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = `rgba(148, 163, 184, ${graticuleAlpha * 0.25})`;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.75, 0, Math.PI * 2);
  ctx.stroke();

  // Crosshairs
  ctx.strokeStyle = `rgba(148, 163, 184, ${graticuleAlpha * 0.25})`;
  ctx.beginPath();
  ctx.moveTo(cx - radius, cy);
  ctx.lineTo(cx + radius, cy);
  ctx.moveTo(cx, cy - radius);
  ctx.lineTo(cx, cy + radius);
  ctx.stroke();

  // 75% SMPTE Color Targets
  const targets = [
    { label: 'R', u: 0.51, v: 0.61, color: '#ef4444' },
    { label: 'Mg', u: 0.29, v: -0.52, color: '#ec4899' },
    { label: 'B', u: -0.22, v: -0.67, color: '#3b82f6' },
    { label: 'Cy', u: -0.51, v: -0.61, color: '#06b6d4' },
    { label: 'G', u: -0.29, v: 0.52, color: '#22c55e' },
    { label: 'Yl', u: 0.22, v: 0.67, color: '#eab308' },
  ];

  targets.forEach((tgt) => {
    const tx = cx + tgt.u * radius * 0.75;
    const ty = cy - tgt.v * radius * 0.75;
    ctx.strokeStyle = tgt.color;
    ctx.strokeRect(tx - 4, ty - 4, 8, 8);
    ctx.fillStyle = tgt.color;
    ctx.font = '8px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(tgt.label, tx, ty - 6);
  });

  // Skin Tone Line (I-Axis at 57°)
  if (showSkinLine) {
    const angleRad = (57 * Math.PI) / 180;
    const skinX = cx - Math.sin(angleRad) * radius;
    const skinY = cy - Math.cos(angleRad) * radius;

    ctx.strokeStyle = 'rgba(251, 146, 60, 0.75)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(skinX, skinY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#fb923c';
    ctx.font = '8px monospace';
    ctx.textAlign = 'right';
    ctx.fillText('SKIN 57°', skinX - 4, skinY);
  }

  if (!work) return;
  const boxSize = Math.max(40, Math.ceil(radius * 2 + 8));
  const halfBox = boxSize / 2;
  const totalCells = boxSize * boxSize;
  const hits = work.hits;
  const hitsR = work.hitsR;
  const hitsG = work.hitsG;
  const hitsB = work.hitsB;
  hits.fill(0, 0, totalCells);
  hitsR.fill(0, 0, totalCells);
  hitsG.fill(0, 0, totalCells);
  hitsB.fill(0, 0, totalCells);

  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];

    // BT.601/709 UV projection scaled cleanly to vectorscope circle
    const u = -0.14713 * r - 0.28886 * g + 0.436 * b;
    const v = 0.615 * r - 0.51499 * g - 0.10001 * b;

    const px = Math.round(halfBox + (u / 128) * radius);
    const py = Math.round(halfBox - (v / 128) * radius);

    if (px >= 0 && px < boxSize && py >= 0 && py < boxSize) {
      const off = py * boxSize + px;
      hits[off]++;
      hitsR[off] += r;
      hitsG[off] += g;
      hitsB[off] += b;
    }
  }

  const imgData = ensureRegionImageData(work, boxSize, boxSize);
  const data = imgData.data;
  const gainScale = 42 * traceGain;

  for (let i = 0; i < totalCells; i++) {
    const c = hits[i];
    const p = i * 4;
    if (c === 0) {
      data[p + 3] = 0;
    } else {
      const alphaNorm = Math.min(1, Math.sqrt(c) * (gainScale / 255) + 0.42 * traceGain);
      const avgR = hitsR[i] / c;
      const avgG = hitsG[i] / c;
      const avgB = hitsB[i] / c;
      // Blend pixel's actual hue with phosphor cyan so desaturated neutrals glow cleanly
      data[p] = Math.min(255, Math.round(avgR * 0.65 + 72));
      data[p + 1] = Math.min(255, Math.round(avgG * 0.65 + 150));
      data[p + 2] = Math.min(255, Math.round(avgB * 0.65 + 170));
      data[p + 3] = Math.min(255, Math.round(alphaNorm * 255));
    }
  }

  work.traceCtx.putImageData(imgData, 0, 0);
  ctx.drawImage(
    work.traceCanvas,
    0,
    0,
    boxSize,
    boxSize,
    cx - halfBox,
    cy - halfBox,
    boxSize,
    boxSize
  );
}

/**
 * 4. RGB & Luma Histogram
 */
function drawHistogram(
  ctx: CanvasRenderingContext2D,
  pixels: Uint8ClampedArray,
  sampleW: number,
  sampleH: number,
  x0: number,
  y0: number,
  w: number,
  h: number,
  graticuleAlpha: number
) {
  const marginL = 24;
  const marginR = 12;
  const marginT = 22;
  const marginB = 18;
  const plotW = Math.max(40, w - marginL - marginR);
  const plotH = Math.max(32, h - marginT - marginB);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '10px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('HISTOGRAM (R / G / B / LUMA)', x0 + marginL, y0 + 14);

  const rHist = new Uint32Array(256);
  const gHist = new Uint32Array(256);
  const bHist = new Uint32Array(256);
  const yHist = new Uint32Array(256);

  let maxCount = 1;
  const totalPixels = Math.max(1, sampleW * sampleH);

  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const luma = Math.min(255, Math.max(0, Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b)));

    rHist[r]++;
    gHist[g]++;
    bHist[b]++;
    yHist[luma]++;

    if (yHist[luma] > maxCount) maxCount = yHist[luma];
    if (rHist[r] > maxCount) maxCount = rHist[r];
    if (gHist[g] > maxCount) maxCount = gHist[g];
    if (bHist[b] > maxCount) maxCount = bHist[b];
  }

  // Graticule grid
  ctx.strokeStyle = `rgba(148, 163, 184, ${graticuleAlpha * 0.25})`;
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 + marginL, y0 + marginT, plotW, plotH);

  for (let q = 1; q < 4; q++) {
    const gx = x0 + marginL + (plotW * q) / 4;
    ctx.beginPath();
    ctx.moveTo(gx, y0 + marginT);
    ctx.lineTo(gx, y0 + marginT + plotH);
    ctx.stroke();
  }

  const logMax = Math.log1p(maxCount);
  const drawChannelHist = (hist: Uint32Array, strokeColor: string, fillColor: string) => {
    ctx.beginPath();
    const baseY = y0 + marginT + plotH;
    ctx.moveTo(x0 + marginL, baseY);

    for (let bin = 0; bin < 256; bin++) {
      const x = x0 + marginL + (bin / 255) * plotW;
      const count = hist[bin];
      // Log + sqrt blend prevents flat spikes from hiding subtle midtones
      const logNorm = logMax > 0 ? Math.log1p(count) / logMax : 0;
      const normH = Math.min(plotH, logNorm * plotH * 0.94);
      const y = baseY - normH;
      ctx.lineTo(x, y);
    }

    ctx.lineTo(x0 + marginL + plotW, baseY);
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.25;
    ctx.stroke();
  };

  drawChannelHist(rHist, 'rgba(239, 68, 68, 0.85)', 'rgba(239, 68, 68, 0.16)');
  drawChannelHist(gHist, 'rgba(34, 197, 94, 0.85)', 'rgba(34, 197, 94, 0.16)');
  drawChannelHist(bHist, 'rgba(59, 130, 246, 0.85)', 'rgba(59, 130, 246, 0.16)');
  drawChannelHist(yHist, 'rgba(241, 245, 249, 0.9)', 'rgba(241, 245, 249, 0.08)');

  const crushedPct = ((yHist[0] / totalPixels) * 100).toFixed(1);
  const clippedPct = ((yHist[255] / totalPixels) * 100).toFixed(1);

  ctx.font = '9px monospace';
  ctx.fillStyle = parseFloat(crushedPct) > 5 ? '#f43f5e' : '#64748b';
  ctx.textAlign = 'left';
  ctx.fillText(`Crush: ${crushedPct}%`, x0 + marginL + 6, y0 + marginT + 13);

  ctx.fillStyle = parseFloat(clippedPct) > 5 ? '#f43f5e' : '#64748b';
  ctx.textAlign = 'right';
  ctx.fillText(`Clip: ${clippedPct}%`, x0 + marginL + plotW - 6, y0 + marginT + 13);
}
