/**
 * ChannelFftAnalyzer Component - Kontrast Live Studio
 * Real-time Canvas API 24-band logarithmic visual frequency equalizer (FFT analyzer)
 * driven directly by audioMixer engine spectrumBands telemetry.
 */

import React, { useEffect, useRef } from 'react';
import { AudioChannel } from '../../types';

interface ChannelFftAnalyzerProps {
  channel: AudioChannel;
  isMaster: boolean;
  isSoloDimmed: boolean;
}

const BAND_COUNT = 24;

export const ChannelFftAnalyzer: React.FC<ChannelFftAnalyzerProps> = ({
  channel,
  isMaster,
  isSoloDimmed,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const peakHoldRef = useRef<number[]>(new Array(BAND_COUNT).fill(0));
  const smoothRef = useRef<number[]>(new Array(BAND_COUNT).fill(0));

  const isActive = !channel.muted && !isSoloDimmed && channel.volume > 0.01;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const width = Math.max(100, Math.floor(rect.width || 136));
    const height = Math.max(36, Math.floor(rect.height || 44));
    const dpr = window.devicePixelRatio || 1;

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Background fill
    ctx.fillStyle = '#07090d';
    ctx.fillRect(0, 0, width, height);

    // Subtle dB horizontal reference grid & log frequency vertical markers (100Hz, 1kHz, 10kHz)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, height * 0.35);
    ctx.lineTo(width, height * 0.35);
    ctx.moveTo(0, height * 0.7);
    ctx.lineTo(width, height * 0.7);
    [0.14, 0.5, 0.86].forEach((pos) => {
      const gx = Math.round(width * pos) + 0.5;
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, height - 9);
    });
    ctx.stroke();

    const plotH = height - 10;
    const bands = channel.spectrumBands;
    const peakHolds = peakHoldRef.current;
    const smoothed = smoothRef.current;

    const barGap = 1.5;
    const totalGap = barGap * (BAND_COUNT - 1);
    const barW = Math.max(2, (width - 4 - totalGap) / BAND_COUNT);

    // Bar vertical gradient
    const barGrad = ctx.createLinearGradient(0, plotH, 0, 2);
    if (!isActive) {
      barGrad.addColorStop(0, '#334155');
      barGrad.addColorStop(1, '#475569');
    } else if (isMaster) {
      barGrad.addColorStop(0, '#0284c7');
      barGrad.addColorStop(0.65, '#38bdf8');
      barGrad.addColorStop(0.9, '#f59e0b');
      barGrad.addColorStop(1, '#f43f5e');
    } else {
      barGrad.addColorStop(0, '#059669');
      barGrad.addColorStop(0.65, '#38bdf8');
      barGrad.addColorStop(0.9, '#f59e0b');
      barGrad.addColorStop(1, '#f43f5e');
    }

    for (let i = 0; i < BAND_COUNT; i++) {
      const target = isActive && bands && i < bands.length ? bands[i] : 0;
      // Fast attack, smooth decay
      smoothed[i] =
        target >= smoothed[i]
          ? smoothed[i] + (target - smoothed[i]) * 0.55
          : smoothed[i] * 0.82;

      if (smoothed[i] >= peakHolds[i]) {
        peakHolds[i] = smoothed[i];
      } else {
        peakHolds[i] = Math.max(0, peakHolds[i] - 0.018);
      }

      const bx = 2 + i * (barW + barGap);
      const val = smoothed[i];
      const barH = Math.max(val > 0.01 ? 1.5 : 0, val * (plotH - 3));
      const by = plotH - barH;

      if (barH > 0) {
        ctx.fillStyle = barGrad;
        ctx.fillRect(bx, by, barW, barH);
      }

      // Peak hold cap
      if (peakHolds[i] > 0.03) {
        const capY = Math.max(1, plotH - peakHolds[i] * (plotH - 3) - 1.5);
        ctx.fillStyle = peakHolds[i] > 0.88 ? '#fb7185' : isMaster ? '#7dd3fc' : '#6ee7b7';
        ctx.fillRect(bx, capY, barW, 1.5);
      }
    }

    // Bottom frequency axis legend
    ctx.fillStyle = 'rgba(100, 116, 139, 0.85)';
    ctx.font = '7px "JetBrains Mono", monospace';
    ctx.textBaseline = 'bottom';
    ctx.textAlign = 'left';
    ctx.fillText('80', 3, height - 1);
    ctx.textAlign = 'center';
    ctx.fillText('1k', width * 0.5, height - 1);
    ctx.textAlign = 'right';
    ctx.fillText('12k', width - 3, height - 1);

    if (!isActive) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.5)';
      ctx.font = 'bold 8px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        channel.muted ? 'MUDO' : isSoloDimmed ? 'FORA DO SOLO' : 'FFT INATIVO',
        width / 2,
        plotH / 2
      );
    }

    ctx.restore();
  }, [channel.spectrumBands, channel.muted, channel.volume, isActive, isMaster, isSoloDimmed]);

  return (
    <div
      className="relative w-full h-10 rounded border border-neutral-800/80 bg-[#07090d] overflow-hidden mb-1.5"
      title="Analisador de Espectro de Frequência FFT em 24 Bandas em Tempo Real (80Hz – 12kHz)"
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
      <span className="absolute top-0.5 right-1 text-[8px] font-mono uppercase tracking-wider text-slate-500 pointer-events-none">
        FFT
      </span>
    </div>
  );
};
