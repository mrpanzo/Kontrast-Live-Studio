/**
 * ChannelWaveformVisualizer Component - Kontrast Live Studio
 * Real-time canvas-based waveform & scrolling amplitude envelope visualizer
 * Driven directly by audioMixer meter loop telemetry (waveformSamples, rmsLevel, peakLevel)
 */

import React, { useEffect, useRef, useState } from 'react';
import { AudioChannel } from '../../types';

interface ChannelWaveformVisualizerProps {
  channel: AudioChannel;
  isMaster: boolean;
  isSoloDimmed: boolean;
}

type VisualizerMode = 'wave' | 'history';

const HISTORY_LENGTH = 44;

export const ChannelWaveformVisualizer: React.FC<ChannelWaveformVisualizerProps> = ({
  channel,
  isMaster,
  isSoloDimmed,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const historyRef = useRef<Array<{ rms: number; peak: number }>>(
    Array.from({ length: HISTORY_LENGTH }, () => ({ rms: 0, peak: 0 }))
  );
  const [mode, setMode] = useState<VisualizerMode>('wave');

  const isActive = !channel.muted && !isSoloDimmed && channel.volume > 0.01;

  // Push latest meter loop reading into rolling history ring buffer
  useEffect(() => {
    const nextRms = isActive ? channel.rmsLevel : 0;
    const nextPeak = isActive ? channel.peakLevel : 0;
    const buf = historyRef.current;
    buf.push({ rms: nextRms, peak: nextPeak });
    if (buf.length > HISTORY_LENGTH) {
      buf.shift();
    }
  }, [channel.rmsLevel, channel.peakLevel, channel.waveformSamples, isActive]);

  // Draw canvas waveform whenever meter loop updates channel
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const width = Math.max(100, Math.floor(rect.width || 132));
    const height = Math.max(32, Math.floor(rect.height || 40));
    const dpr = window.devicePixelRatio || 1;

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Background fill
    ctx.fillStyle = '#080a0f';
    ctx.fillRect(0, 0, width, height);

    const midY = height / 2;

    // Subtle reference gridlines (-6dB & 0dB center line)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, height * 0.25);
    ctx.lineTo(width, height * 0.25);
    ctx.moveTo(0, height * 0.75);
    ctx.lineTo(width, height * 0.75);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(width, midY);
    ctx.stroke();

    // Accent palette (Kontrast Blue / Emerald / Rose Clip / Muted Cool Grey)
    const strokeColor = !isActive
      ? '#475569'
      : channel.isClipping
      ? '#f43f5e'
      : isMaster
      ? '#38bdf8'
      : '#10b981';

    const fillRgba = !isActive
      ? 'rgba(71, 85, 105, 0.12)'
      : channel.isClipping
      ? 'rgba(244, 63, 94, 0.22)'
      : isMaster
      ? 'rgba(56, 189, 248, 0.18)'
      : 'rgba(16, 185, 129, 0.18)';

    const history = historyRef.current;

    if (mode === 'history') {
      // Scrolling symmetrical broadcast waveform bars from peak/rms history
      const barStep = width / HISTORY_LENGTH;
      const barW = Math.max(1.5, barStep - 1);

      for (let i = 0; i < history.length; i++) {
        const item = history[i];
        const x = i * barStep;
        const peakH = Math.max(1, item.peak * (height * 0.88));
        const rmsH = Math.max(1, item.rms * (height * 0.88));

        ctx.fillStyle = fillRgba;
        ctx.fillRect(x, midY - peakH / 2, barW, peakH);

        ctx.fillStyle = strokeColor;
        ctx.fillRect(x, midY - rmsH / 2, barW, rmsH);
      }
    } else {
      // Mode 'wave': Background scrolling RMS envelope + Foreground real-time oscilloscope wave
      const stepX = width / (HISTORY_LENGTH - 1);
      ctx.beginPath();
      ctx.moveTo(0, midY);
      for (let i = 0; i < history.length; i++) {
        const x = i * stepX;
        const envH = history[i].peak * (height * 0.44);
        ctx.lineTo(x, midY - envH);
      }
      for (let i = history.length - 1; i >= 0; i--) {
        const x = i * stepX;
        const envH = history[i].peak * (height * 0.44);
        ctx.lineTo(x, midY + envH);
      }
      ctx.closePath();
      ctx.fillStyle = fillRgba;
      ctx.fill();

      // Foreground live waveform trace from audioMixer samples
      const samples = channel.waveformSamples;
      if (!isActive || !samples || samples.length === 0) {
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(0, midY);
        ctx.lineTo(width, midY);
        ctx.stroke();
      } else {
        const count = samples.length;
        const dx = width / (count - 1);

        ctx.save();
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 1.5;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.shadowColor = strokeColor;
        ctx.shadowBlur = channel.isClipping ? 6 : 3;

        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          const x = i * dx;
          const y = midY - samples[i] * (height * 0.44);
          if (i === 0) {
            ctx.moveTo(x, y);
          } else {
            const prevX = (i - 1) * dx;
            const prevY = midY - samples[i - 1] * (height * 0.44);
            const cx = (prevX + x) / 2;
            const cy = (prevY + y) / 2;
            ctx.quadraticCurveTo(prevX, prevY, cx, cy);
          }
        }
        const lastY = midY - samples[count - 1] * (height * 0.44);
        ctx.lineTo(width, lastY);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Muted / Solo-dimmed overlay text
    if (!isActive) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.font = 'bold 8px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        channel.muted ? 'MUDO' : isSoloDimmed ? 'FORA DO SOLO' : 'SILÊNCIO',
        width / 2,
        midY - 4
      );
    }

    ctx.restore();
  }, [channel.waveformSamples, channel.rmsLevel, channel.peakLevel, channel.isClipping, isActive, isMaster, isSoloDimmed, mode, channel.muted]);

  return (
    <div
      onClick={() => setMode((m) => (m === 'wave' ? 'history' : 'wave'))}
      className="relative w-full h-8 rounded border border-neutral-800/80 bg-[#080a0f] overflow-hidden cursor-pointer group mb-1"
      title={`Clique para alternar visualizador (${mode === 'wave' ? 'Osciloscópio (Onda)' : 'Histórico Rolante'})`}
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
      <span className="absolute top-0.5 right-1 text-[8px] font-mono uppercase tracking-wider text-slate-500 group-hover:text-sky-300 transition-colors pointer-events-none">
        {mode === 'wave' ? 'ONDA' : 'ENV'}
      </span>
    </div>
  );
};
