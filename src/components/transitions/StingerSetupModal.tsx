/**
 * StingerSetupModal Component - Kontrast Live Studio
 * Dedicated stinger transition customizer with video file upload, webcam capture,
 * frame-by-frame scrubbing preview, and exact frame / SMPTE timecode cut-point editor.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crosshair,
  Film,
  Pause,
  Play,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  CustomStingerAsset,
  StingerSourceMode,
  TransitionEffectConfig,
} from '../../types';
import { broadcastCompositor } from '../../engine/compositor';
import { RangeSlider } from '../common/RangeSlider';
import { WebcamStingerCapture } from './WebcamStingerCapture';

interface StingerSetupModalProps {
  currentConfig: TransitionEffectConfig;
  onUpdateConfig: (config: TransitionEffectConfig) => void;
  onTriggerTransition?: () => void;
  onClose: () => void;
}

const FPS_OPTIONS = [24, 25, 30, 60] as const;
const ACCENT_COLORS = ['#0284c7', '#10b981', '#f59e0b', '#e11d48', '#8b5cf6'] as const;

function formatTimecode(ms: number, fps: number): string {
  const safeMs = Math.max(0, ms);
  const totalSeconds = Math.floor(safeMs / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  const remainderMs = safeMs - totalSeconds * 1000;
  const frames = Math.min(fps - 1, Math.floor((remainderMs / 1000) * fps));
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
}

function parseTimecodeToMs(raw: string, fps: number, maxMs: number): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Support MM:SS:FF or SS:FF
  const colonParts = trimmed.split(':').map((p) => Number(p));
  if (colonParts.some((n) => Number.isNaN(n) || n < 0)) return null;

  let totalMs = 0;
  if (colonParts.length === 3) {
    const [mins, secs, frames] = colonParts;
    totalMs = (mins * 60 + secs) * 1000 + (frames / fps) * 1000;
  } else if (colonParts.length === 2) {
    const [secs, frames] = colonParts;
    totalMs = secs * 1000 + (frames / fps) * 1000;
  } else if (colonParts.length === 1) {
    totalMs = colonParts[0];
  } else {
    return null;
  }

  return Math.max(0, Math.min(maxMs, Math.round(totalMs)));
}

export const StingerSetupModal: React.FC<StingerSetupModalProps> = ({
  currentConfig,
  onUpdateConfig,
  onTriggerTransition,
  onClose,
}) => {
  const [sourceMode, setSourceMode] = useState<StingerSourceMode>(
    currentConfig.stingerSourceMode || 'video_file'
  );
  const [customClip, setCustomClip] = useState<CustomStingerAsset | null>(
    currentConfig.stingerCustomClip || null
  );
  const [savedClips, setSavedClips] = useState<CustomStingerAsset[]>(() =>
    currentConfig.stingerCustomClip ? [currentConfig.stingerCustomClip] : []
  );
  const [durationMs, setDurationMs] = useState<number>(
    Math.max(100, currentConfig.durationMs || 800)
  );
  const [fps, setFps] = useState<number>(
    currentConfig.stingerFps || currentConfig.stingerCustomClip?.fps || 30
  );
  const [cutPointMode, setCutPointMode] = useState<'timecode' | 'frame' | 'percentage'>(
    currentConfig.stingerCutPointMode || 'timecode'
  );
  const [stingerColor, setStingerColor] = useState<string>(
    currentConfig.stingerColor || '#0284c7'
  );

  // Reference timeline length: clip duration when a video/webcam asset is active, else transition durationMs
  const referenceDurationMs = useMemo(() => {
    if (
      (sourceMode === 'video_file' || sourceMode === 'webcam_clip') &&
      customClip?.durationMs &&
      customClip.durationMs > 0
    ) {
      return customClip.durationMs;
    }
    return Math.max(100, durationMs);
  }, [sourceMode, customClip, durationMs]);

  const initialCutMs = useMemo(() => {
    if (
      typeof currentConfig.stingerCutPointMs === 'number' &&
      Number.isFinite(currentConfig.stingerCutPointMs)
    ) {
      return Math.max(0, Math.min(referenceDurationMs, currentConfig.stingerCutPointMs));
    }
    const pct = currentConfig.stingerCutPointPct ?? 50;
    return Math.round((pct / 100) * referenceDurationMs);
  }, [currentConfig.stingerCutPointMs, currentConfig.stingerCutPointPct, referenceDurationMs]);

  const [cutPointMs, setCutPointMs] = useState<number>(initialCutMs);
  const [playheadMs, setPlayheadMs] = useState<number>(initialCutMs);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [timecodeInput, setTimecodeInput] = useState<string>(() =>
    formatTimecode(initialCutMs, currentConfig.stingerFps || 30)
  );
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const hiddenVideoRef = useRef<HTMLVideoElement | null>(null);
  const timelineTrackRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);

  const totalFrames = Math.max(1, Math.round((referenceDurationMs / 1000) * fps));
  const cutPointPct = Math.max(
    0,
    Math.min(100, (cutPointMs / Math.max(1, referenceDurationMs)) * 100)
  );
  const cutPointFrame = Math.min(
    totalFrames,
    Math.max(0, Math.round((cutPointMs / 1000) * fps))
  );
  const playheadFrame = Math.min(
    totalFrames,
    Math.max(0, Math.round((playheadMs / 1000) * fps))
  );

  // Sync timecode string whenever cutPointMs or fps changes
  useEffect(() => {
    setTimecodeInput(formatTimecode(cutPointMs, fps));
  }, [cutPointMs, fps]);

  // Keep config synced in parent
  const emitConfigUpdate = useCallback(
    (overrides: Partial<TransitionEffectConfig> = {}) => {
      const nextDuration = overrides.durationMs ?? durationMs;
      const nextFps = overrides.stingerFps ?? fps;
      const nextClip = overrides.stingerCustomClip !== undefined ? overrides.stingerCustomClip : customClip;
      const nextMode = overrides.stingerSourceMode ?? sourceMode;
      const nextCutMs = overrides.stingerCutPointMs ?? cutPointMs;
      const refDur =
        (nextMode === 'video_file' || nextMode === 'webcam_clip') &&
        nextClip?.durationMs &&
        nextClip.durationMs > 0
          ? nextClip.durationMs
          : nextDuration;
      const nextCutPct =
        overrides.stingerCutPointPct ??
        Math.round(((nextCutMs / Math.max(1, refDur)) * 100) * 100) / 100;
      const nextCutFrame =
        overrides.stingerCutPointFrame ?? Math.round((nextCutMs / 1000) * nextFps);

      onUpdateConfig({
        ...currentConfig,
        type: 'stinger',
        durationMs: nextDuration,
        stingerColor: overrides.stingerColor ?? stingerColor,
        stingerSourceMode: nextMode,
        stingerCustomClip: nextClip,
        stingerCutPointPct: Math.max(0, Math.min(100, nextCutPct)),
        stingerCutPointMs: Math.max(0, Math.min(refDur, nextCutMs)),
        stingerCutPointFrame: Math.max(0, nextCutFrame),
        stingerCutPointMode: overrides.stingerCutPointMode ?? cutPointMode,
        stingerFps: nextFps,
        ...overrides,
      });
    },
    [
      currentConfig,
      cutPointMode,
      cutPointMs,
      customClip,
      durationMs,
      fps,
      onUpdateConfig,
      sourceMode,
      stingerColor,
    ]
  );

  // Maintain hidden HTMLVideoElement synced with selected custom clip
  useEffect(() => {
    if (
      (sourceMode === 'video_file' || sourceMode === 'webcam_clip') &&
      customClip?.dataUrl
    ) {
      broadcastCompositor.preloadStingerAsset(customClip.dataUrl);
      let vid = hiddenVideoRef.current;
      if (!vid) {
        vid = document.createElement('video');
        vid.muted = true;
        vid.playsInline = true;
        vid.preload = 'auto';
        hiddenVideoRef.current = vid;
      }
      if (vid.src !== customClip.dataUrl) {
        vid.onloadedmetadata = () => {
          const targetSec = Math.max(
            0,
            Math.min(
              (vid?.duration || referenceDurationMs / 1000),
              playheadMs / 1000
            )
          );
          if (vid && !isPlaying) {
            try {
              vid.currentTime = targetSec;
            } catch {}
          }
        };
        vid.src = customClip.dataUrl;
        vid.load();
      }
    } else if (hiddenVideoRef.current) {
      hiddenVideoRef.current.pause();
      hiddenVideoRef.current.removeAttribute('src');
      hiddenVideoRef.current.load();
    }
  }, [sourceMode, customClip]);

  // Cleanup hidden video element on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (hiddenVideoRef.current) {
        hiddenVideoRef.current.pause();
        hiddenVideoRef.current.removeAttribute('src');
        hiddenVideoRef.current.load();
        hiddenVideoRef.current = null;
      }
    };
  }, []);

  // Seek hidden video when scrubbed while paused
  useEffect(() => {
    const vid = hiddenVideoRef.current;
    if (!vid || isPlaying) return;
    if (sourceMode !== 'video_file' && sourceMode !== 'webcam_clip') return;

    const targetSec = Math.max(0, Math.min(referenceDurationMs / 1000, playheadMs / 1000));
    if (vid.readyState >= 1 && !vid.seeking && Math.abs(vid.currentTime - targetSec) > 0.008) {
      try {
        vid.currentTime = targetSec;
      } catch {}
    }
  }, [playheadMs, isPlaying, sourceMode, referenceDurationMs]);

  // Playback loop when testing preview inside modal
  useEffect(() => {
    if (!isPlaying) return;
    let lastNow = performance.now();

    const step = (now: number) => {
      const dt = now - lastNow;
      lastNow = now;
      setPlayheadMs((prev) => {
        const next = prev + dt;
        if (next >= referenceDurationMs) {
          return 0;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isPlaying, referenceDurationMs]);

  // Draw live composited Scene A -> Stinger -> Scene B frame on preview canvas
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const drawPreviewFrame = () => {
      const w = canvas.width;
      const h = canvas.height;
      const p = Math.max(0, Math.min(1, playheadMs / Math.max(1, referenceDurationMs)));
      const cutRatio = Math.max(0, Math.min(1, cutPointMs / Math.max(1, referenceDurationMs)));
      const isPostCut = p >= cutRatio;

      // 1. Background scene (PGM Scene A before cut, PVW Scene B at/after cut)
      if (!isPostCut) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.25)';
        ctx.lineWidth = 2;
        ctx.strokeRect(14, 14, w - 28, h - 28);

        ctx.fillStyle = '#fda4af';
        ctx.font = 'bold 18px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('SCENE A · PROGRAM (PGM)', w / 2, h / 2 - 12);
        ctx.fillStyle = '#64748b';
        ctx.font = '12px "JetBrains Mono", monospace';
        ctx.fillText('Outgoing Broadcast Feed', w / 2, h / 2 + 14);
      } else {
        ctx.fillStyle = '#06201a';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(14, 14, w - 28, h - 28);

        ctx.fillStyle = '#6ee7b7';
        ctx.font = 'bold 18px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('SCENE B · PREVIEW (PVW)', w / 2, h / 2 - 12);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '12px "JetBrains Mono", monospace';
        ctx.fillText('Incoming Scene Active After Cut', w / 2, h / 2 + 14);
      }

      // 2. Stinger Overlay (Video file / Webcam clip / Motion graphic)
      const vid = hiddenVideoRef.current;
      if (
        (sourceMode === 'video_file' || sourceMode === 'webcam_clip') &&
        customClip?.dataUrl &&
        vid &&
        vid.readyState >= 2 &&
        vid.videoWidth > 0
      ) {
        const targetSec = Math.max(0, Math.min((vid.duration || referenceDurationMs / 1000), p * (vid.duration || referenceDurationMs / 1000)));
        if (isPlaying && Math.abs(vid.currentTime - targetSec) > 0.08 && !vid.seeking) {
          try {
            vid.currentTime = targetSec;
          } catch {}
        }

        const alphaIn = Math.min(1, p / 0.12);
        const alphaOut = Math.min(1, (1 - p) / 0.12);
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, Math.min(alphaIn, alphaOut)));

        const mediaRatio = vid.videoWidth / Math.max(1, vid.videoHeight);
        const boxRatio = w / h;
        let dw = w;
        let dh = h;
        let dx = 0;
        let dy = 0;
        if (mediaRatio > boxRatio) {
          dh = h;
          dw = h * mediaRatio;
          dx = (w - dw) / 2;
        } else {
          dw = w;
          dh = w / mediaRatio;
          dy = (h - dh) / 2;
        }
        ctx.drawImage(vid, dx, dy, dw, dh);
        ctx.restore();
      } else {
        // Motion graphic ribbon preview
        const travel = p * (w + 300) - 150;
        const ribbonW = w * 0.45;
        const slant = 48;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(travel - slant, 0);
        ctx.lineTo(travel + ribbonW - slant, 0);
        ctx.lineTo(travel + ribbonW + slant, h);
        ctx.lineTo(travel + slant, h);
        ctx.closePath();

        ctx.fillStyle = stingerColor;
        ctx.shadowColor = stingerColor;
        ctx.shadowBlur = 16;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();

        const badgeX = travel + ribbonW / 2;
        const badgeY = h / 2;
        if (badgeX > 0 && badgeX < w) {
          ctx.shadowBlur = 0;
          ctx.fillStyle = '#090b0e';
          ctx.beginPath();
          ctx.arc(badgeX, badgeY, 22, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 9px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('STINGER', badgeX, badgeY);
        }
        ctx.restore();
      }

      // 3. Cut marker flash line if right on cut frame
      if (Math.abs(playheadMs - cutPointMs) <= 1000 / fps) {
        ctx.save();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
        ctx.restore();
      }
    };

    drawPreviewFrame();

    const vid = hiddenVideoRef.current;
    if (vid) {
      const onSeeked = () => drawPreviewFrame();
      vid.addEventListener('seeked', onSeeked);
      vid.addEventListener('loadeddata', onSeeked);
      return () => {
        vid.removeEventListener('seeked', onSeeked);
        vid.removeEventListener('loadeddata', onSeeked);
      };
    }
  }, [playheadMs, cutPointMs, referenceDurationMs, sourceMode, customClip, stingerColor, fps, isPlaying]);

  const applyCutMs = (nextMs: number, syncPlayhead = true) => {
    const clamped = Math.max(0, Math.min(referenceDurationMs, Math.round(nextMs)));
    setCutPointMs(clamped);
    if (syncPlayhead) {
      setIsPlaying(false);
      setPlayheadMs(clamped);
    }
    const nextPct = Math.round(((clamped / Math.max(1, referenceDurationMs)) * 100) * 100) / 100;
    const nextFrame = Math.round((clamped / 1000) * fps);
    emitConfigUpdate({
      stingerCutPointMs: clamped,
      stingerCutPointPct: nextPct,
      stingerCutPointFrame: nextFrame,
    });
  };

  const handleStepFrame = (delta: number) => {
    setIsPlaying(false);
    const frameMs = 1000 / fps;
    const next = Math.max(0, Math.min(referenceDurationMs, Math.round(playheadMs + delta * frameMs)));
    setPlayheadMs(next);
  };

  const handleVideoFileSelected = async (file: File) => {
    if (!file.type.startsWith('video/')) {
      setUploadError('Please upload a valid video file (.mp4, .webm, or .mov).');
      return;
    }

    setUploadError(null);
    setIsLoadingFile(true);

    try {
      const objectUrl = URL.createObjectURL(file);
      const probe = document.createElement('video');
      probe.preload = 'metadata';
      probe.muted = true;
      probe.src = objectUrl;

      const meta = await new Promise<{ durationMs: number; width: number; height: number }>(
        (resolve, reject) => {
          const timer = window.setTimeout(() => {
            reject(new Error('Timed out reading video metadata.'));
          }, 5000);
          probe.onloadedmetadata = () => {
            window.clearTimeout(timer);
            const durMs =
              Number.isFinite(probe.duration) && probe.duration > 0
                ? Math.round(probe.duration * 1000)
                : 1500;
            resolve({
              durationMs: Math.max(200, Math.min(15000, durMs)),
              width: probe.videoWidth || 1920,
              height: probe.videoHeight || 1080,
            });
          };
          probe.onerror = () => {
            window.clearTimeout(timer);
            reject(new Error('Browser could not decode this video format.'));
          };
        }
      );

      // Persist small files (< 3.5MB) as DataURL so they survive page reloads; keep larger clips via ObjectURL
      let clipSrc = objectUrl;
      if (file.size <= 3.5 * 1024 * 1024) {
        clipSrc = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            resolve(typeof reader.result === 'string' && reader.result ? reader.result : objectUrl);
          };
          reader.onerror = () => resolve(objectUrl);
          reader.readAsDataURL(file);
        });
        if (clipSrc !== objectUrl) {
          URL.revokeObjectURL(objectUrl);
        }
      }

      const asset: CustomStingerAsset = {
        id: `stinger_file_${Date.now()}`,
        name: file.name,
        dataUrl: clipSrc,
        durationMs: meta.durationMs,
        mimeType: file.type || 'video/mp4',
        createdAt: Date.now(),
        fps,
        width: meta.width,
        height: meta.height,
      };

      const recommendedDurationMs = Math.min(
        5000,
        Math.max(200, Math.round(meta.durationMs / 25) * 25)
      );
      const midCutMs = Math.round(meta.durationMs / 2);

      setCustomClip(asset);
      setSavedClips((prev) => [asset, ...prev.filter((c) => c.id !== asset.id)].slice(0, 6));
      setSourceMode('video_file');
      setDurationMs(recommendedDurationMs);
      setCutPointMs(midCutMs);
      setPlayheadMs(midCutMs);
      setIsPlaying(false);
      broadcastCompositor.preloadStingerAsset(asset.dataUrl);

      emitConfigUpdate({
        type: 'stinger',
        stingerSourceMode: 'video_file',
        stingerCustomClip: asset,
        durationMs: recommendedDurationMs,
        stingerCutPointMs: midCutMs,
        stingerCutPointPct: 50,
        stingerCutPointFrame: Math.round((midCutMs / 1000) * fps),
      });
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Unable to load the selected video file.'
      );
    } finally {
      setIsLoadingFile(false);
    }
  };

  const handleScrubTimeline = (clientX: number) => {
    const track = timelineTrackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    setIsPlaying(false);
    setPlayheadMs(Math.round(ratio * referenceDurationMs));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm select-none">
      <div className="w-full max-w-5xl max-h-[90vh] bg-[#0e1219] border border-neutral-800/90 rounded-xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="h-11 px-4 bg-[#080a0f] border-b border-neutral-800/80 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Scissors className="w-4 h-4 text-sky-400" />
            <h2 className="text-xs font-semibold text-slate-100 uppercase tracking-wider">
              Stinger Transition Customizer
            </h2>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#151b26] border border-neutral-700/80 text-sky-300">
              {sourceMode === 'video_file'
                ? 'VIDEO FILE'
                : sourceMode === 'webcam_clip'
                ? 'WEBCAM CLIP'
                : 'MOTION GRAPHIC'}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors"
            title="Close Stinger Setup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
          {/* Left: Preview Monitor & Frame-Accurate Timeline */}
          <div className="flex-1 p-4 flex flex-col gap-3 min-w-0 overflow-y-auto bg-[#090c12]">
            <div className="relative aspect-video w-full rounded-lg overflow-hidden bg-black border border-neutral-800/90">
              <canvas
                ref={previewCanvasRef}
                width={640}
                height={360}
                className="w-full h-full object-contain block"
              />

              {/* Top-left Playhead Telemetry */}
              <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 px-2 py-1 rounded bg-slate-950/85 border border-neutral-800 text-[10px] font-mono tabular-nums">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    playheadMs < cutPointMs ? 'bg-rose-400' : 'bg-emerald-400'
                  }`}
                />
                <span className={playheadMs < cutPointMs ? 'text-rose-300' : 'text-emerald-300'}>
                  {playheadMs < cutPointMs ? 'SCENE A (PGM)' : 'SCENE B (PVW)'}
                </span>
                <span className="text-slate-600">|</span>
                <span className="text-slate-200">{formatTimecode(playheadMs, fps)}</span>
                <span className="text-slate-400">F{playheadFrame}</span>
              </div>

              {/* Top-right Cut Marker Badge */}
              <div className="absolute top-2.5 right-2.5 px-2 py-1 rounded bg-slate-950/85 border border-sky-500/40 text-[10px] font-mono text-sky-300 tabular-nums">
                CUT @ {formatTimecode(cutPointMs, fps)} (F{cutPointFrame})
              </div>
            </div>

            {/* Transport & Frame-Step Bar */}
            <div className="flex items-center justify-between gap-2 bg-[#0e1219] border border-neutral-800/80 rounded-lg px-3 py-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isPlaying ? 'Pause' : 'Preview'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleStepFrame(-1)}
                  className="flex items-center gap-1 px-2 py-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-slate-200 text-[11px] font-mono transition-colors"
                  title="Step Back 1 Frame"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>-1f</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleStepFrame(1)}
                  className="flex items-center gap-1 px-2 py-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-slate-200 text-[11px] font-mono transition-colors"
                  title="Step Forward 1 Frame"
                >
                  <span>+1f</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setPlayheadMs(cutPointMs);
                  }}
                  className="px-2 py-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-sky-300 text-[11px] font-medium transition-colors whitespace-nowrap"
                  title="Jump playhead to current Cut Point"
                >
                  Jump to Cut
                </button>
              </div>

              <button
                type="button"
                onClick={() => applyCutMs(playheadMs, false)}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#151b26] hover:bg-sky-950/70 border border-sky-500/50 text-sky-300 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>Set Cut at Playhead</span>
              </button>
            </div>

            {/* Interactive Cut-Point & Playhead Scrubber Track */}
            <div className="bg-[#0e1219] border border-neutral-800/80 rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                <span>00:00:00 (0ms)</span>
                <span className="text-sky-300">
                  Playhead: {Math.round(playheadMs)}ms · Frame {playheadFrame}/{totalFrames}
                </span>
                <span>
                  {formatTimecode(referenceDurationMs, fps)} ({referenceDurationMs}ms)
                </span>
              </div>

              <div
                ref={timelineTrackRef}
                onMouseDown={(e) => {
                  handleScrubTimeline(e.clientX);
                  const onMove = (ev: MouseEvent) => handleScrubTimeline(ev.clientX);
                  const onUp = () => {
                    window.removeEventListener('mousemove', onMove);
                    window.removeEventListener('mouseup', onUp);
                  };
                  window.addEventListener('mousemove', onMove);
                  window.addEventListener('mouseup', onUp);
                }}
                className="relative h-9 rounded-md overflow-hidden border border-neutral-700/80 cursor-ew-resize bg-[#080a0f]"
              >
                {/* Pre-cut (PGM) & Post-cut (PVW) zones */}
                <div
                  className="absolute inset-y-0 left-0 bg-rose-500/15 border-r border-sky-400/60"
                  style={{ width: `${cutPointPct}%` }}
                />
                <div
                  className="absolute inset-y-0 right-0 bg-emerald-500/15"
                  style={{ left: `${cutPointPct}%` }}
                />

                {/* Cut Point Pin */}
                <div
                  className="absolute inset-y-0 w-0.5 bg-sky-400 z-10 pointer-events-none"
                  style={{ left: `${cutPointPct}%` }}
                >
                  <div className="absolute -top-0.5 -translate-x-1/2 px-1 py-0.2 rounded bg-sky-500 text-[9px] font-mono font-bold text-slate-950">
                    CUT
                  </div>
                </div>

                {/* Current Playhead */}
                <div
                  className="absolute inset-y-0 w-0.5 bg-white z-20 pointer-events-none"
                  style={{
                    left: `${Math.max(
                      0,
                      Math.min(100, (playheadMs / Math.max(1, referenceDurationMs)) * 100)
                    )}%`,
                  }}
                />
              </div>
            </div>
          </div>

          {/* Right: Video Upload, Clip Selector & Exact Cut Point Precision Controls */}
          <div className="w-full lg:w-[390px] bg-[#0b0e14] border-t lg:border-t-0 lg:border-l border-neutral-800/80 p-4 overflow-y-auto shrink-0 space-y-4 text-xs">
            {/* Source Type Tabs */}
            <div className="space-y-2">
              <span className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider block">
                Stinger Source
              </span>
              <div className="grid grid-cols-3 gap-1 bg-[#080a0f] border border-neutral-800/80 rounded-lg p-1">
                {(
                  [
                    { id: 'video_file', label: 'Video File', icon: <Upload className="w-3 h-3" /> },
                    { id: 'webcam_clip', label: 'Webcam', icon: <Camera className="w-3 h-3" /> },
                    { id: 'motion_graphic', label: 'Graphic', icon: <Sparkles className="w-3 h-3" /> },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setSourceMode(tab.id);
                      emitConfigUpdate({ stingerSourceMode: tab.id });
                    }}
                    className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                      sourceMode === tab.id
                        ? 'bg-[#151b26] text-sky-300 border border-sky-500/40'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Mode 1: Short Video File Upload & Selection */}
            {sourceMode === 'video_file' && (
              <div className="bg-[#0e1219] border border-neutral-800/80 rounded-lg p-3 space-y-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,video/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleVideoFileSelected(file);
                    e.target.value = '';
                  }}
                />

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) handleVideoFileSelected(file);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border border-dashed rounded-lg p-3.5 text-center cursor-pointer transition-colors ${
                    isDraggingFile
                      ? 'border-sky-400 bg-sky-950/30'
                      : 'border-neutral-700 hover:border-sky-500/60 bg-[#080a0f]'
                  }`}
                >
                  <Upload className="w-5 h-5 text-sky-400 mx-auto mb-1.5" />
                  <p className="text-xs font-medium text-slate-200">
                    {isLoadingFile ? 'Loading video clip...' : 'Upload Short Stinger Video'}
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Drag & drop or click to browse (.MP4, .WebM, .MOV)
                  </p>
                </div>

                {uploadError && (
                  <p className="text-[11px] text-rose-400 bg-rose-950/30 border border-rose-500/40 rounded px-2.5 py-1.5">
                    {uploadError}
                  </p>
                )}

                {customClip && (
                  <div className="bg-[#080a0f] border border-neutral-800 rounded-lg p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Film className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        <span className="text-xs font-medium text-slate-200 truncate">
                          {customClip.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCustomClip(null);
                          setSourceMode('motion_graphic');
                          broadcastCompositor.preloadStingerAsset(null);
                          emitConfigUpdate({
                            stingerSourceMode: 'motion_graphic',
                            stingerCustomClip: null,
                          });
                        }}
                        className="p-1 rounded text-slate-500 hover:text-rose-400 transition-colors"
                        title="Remove clip"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 tabular-nums">
                      <span>
                        {customClip.width ? `${customClip.width}×${customClip.height}` : 'Video'} ·{' '}
                        {(customClip.durationMs / 1000).toFixed(2)}s
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const synced = Math.min(
                            5000,
                            Math.max(150, Math.round(customClip.durationMs / 25) * 25)
                          );
                          setDurationMs(synced);
                          emitConfigUpdate({ durationMs: synced });
                        }}
                        className="text-sky-400 hover:text-sky-300 underline"
                      >
                        Match Duration
                      </button>
                    </div>
                  </div>
                )}

                {savedClips.length > 1 && (
                  <div className="space-y-1">
                    <span className="text-[10px] font-mono text-slate-500 uppercase">
                      Session Stinger Clips
                    </span>
                    <div className="space-y-1 max-h-28 overflow-y-auto">
                      {savedClips.map((clipItem) => {
                        const active = customClip?.id === clipItem.id;
                        return (
                          <button
                            key={clipItem.id}
                            type="button"
                            onClick={() => {
                              setCustomClip(clipItem);
                              broadcastCompositor.preloadStingerAsset(clipItem.dataUrl);
                              emitConfigUpdate({
                                stingerSourceMode: 'video_file',
                                stingerCustomClip: clipItem,
                              });
                            }}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded border text-left text-[11px] transition-colors ${
                              active
                                ? 'bg-[#151b26] border-sky-500/60 text-sky-300'
                                : 'bg-[#080a0f] border-neutral-800 text-slate-300 hover:border-neutral-700'
                            }`}
                          >
                            <span className="truncate">{clipItem.name}</span>
                            <span className="font-mono text-[10px] text-slate-500 shrink-0 ml-2">
                              {(clipItem.durationMs / 1000).toFixed(1)}s
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Mode 2: Webcam Capture */}
            {sourceMode === 'webcam_clip' && (
              <div className="bg-[#0e1219] border border-neutral-800/80 rounded-lg p-3">
                <WebcamStingerCapture
                  clip={customClip}
                  cutPointPct={Math.round(cutPointPct)}
                  onSaveClip={(asset, recommendedDurationMs) => {
                    setCustomClip(asset);
                    setSavedClips((prev) => [asset, ...prev.filter((c) => c.id !== asset.id)].slice(0, 6));
                    setSourceMode('webcam_clip');
                    setDurationMs(recommendedDurationMs);
                    const midMs = Math.round(asset.durationMs / 2);
                    setCutPointMs(midMs);
                    setPlayheadMs(midMs);
                    broadcastCompositor.preloadStingerAsset(asset.dataUrl);
                    emitConfigUpdate({
                      type: 'stinger',
                      stingerSourceMode: 'webcam_clip',
                      stingerCustomClip: asset,
                      durationMs: recommendedDurationMs,
                      stingerCutPointMs: midMs,
                      stingerCutPointPct: 50,
                    });
                  }}
                  onRemoveClip={() => {
                    setCustomClip(null);
                    setSourceMode('motion_graphic');
                    broadcastCompositor.preloadStingerAsset(null);
                    emitConfigUpdate({
                      stingerSourceMode: 'motion_graphic',
                      stingerCustomClip: null,
                    });
                  }}
                  onSyncDuration={(ms) => {
                    setDurationMs(ms);
                    emitConfigUpdate({ durationMs: ms });
                  }}
                />
              </div>
            )}

            {/* Mode 3: Motion Graphic Color */}
            {sourceMode === 'motion_graphic' && (
              <div className="bg-[#0e1219] border border-neutral-800/80 rounded-lg p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-200">
                    Accent Color
                  </span>
                  <span className="font-mono text-[10px] text-slate-400 uppercase">
                    {stingerColor}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {ACCENT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setStingerColor(c);
                        emitConfigUpdate({ stingerColor: c });
                      }}
                      className={`w-6 h-6 rounded-md border transition-transform ${
                        stingerColor === c
                          ? 'border-white scale-110'
                          : 'border-neutral-700 hover:scale-105'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <input
                    type="color"
                    value={stingerColor}
                    onChange={(e) => {
                      setStingerColor(e.target.value);
                      emitConfigUpdate({ stingerColor: e.target.value });
                    }}
                    className="w-7 h-6 bg-transparent border-0 cursor-pointer"
                    title="Custom Stinger Color"
                  />
                </div>
              </div>
            )}

            {/* Exact Cut Point Configuration (Timecode / Frame # / %) */}
            <div className="bg-[#0e1219] border border-neutral-800/80 rounded-lg p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-200 uppercase tracking-wider">
                  Transition Cut Point
                </span>
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-slate-500 font-mono">FPS</span>
                  <select
                    value={fps}
                    onChange={(e) => {
                      const nextFps = Number(e.target.value);
                      setFps(nextFps);
                      emitConfigUpdate({ stingerFps: nextFps });
                    }}
                    className="bg-[#080a0f] border border-neutral-700/80 rounded px-1.5 py-0.5 text-[10px] font-mono text-sky-300 focus:outline-none"
                  >
                    {FPS_OPTIONS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Unit Selector */}
              <div className="grid grid-cols-3 gap-1 bg-[#080a0f] border border-neutral-800 rounded p-0.5 text-[10px] font-mono">
                {(
                  [
                    { id: 'timecode', label: 'Timecode' },
                    { id: 'frame', label: 'Frame #' },
                    { id: 'percentage', label: 'Percent %' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => {
                      setCutPointMode(mode.id);
                      emitConfigUpdate({ stingerCutPointMode: mode.id });
                    }}
                    className={`py-1 rounded transition-colors ${
                      cutPointMode === mode.id
                        ? 'bg-[#151b26] text-sky-300 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              {/* Timecode & Millisecond Controls */}
              {cutPointMode === 'timecode' && (
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-slate-400 block">
                      Timecode (MM:SS:FF)
                    </label>
                    <input
                      type="text"
                      value={timecodeInput}
                      onChange={(e) => setTimecodeInput(e.target.value)}
                      onBlur={() => {
                        const parsed = parseTimecodeToMs(timecodeInput, fps, referenceDurationMs);
                        if (parsed !== null) {
                          applyCutMs(parsed);
                        } else {
                          setTimecodeInput(formatTimecode(cutPointMs, fps));
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          const parsed = parseTimecodeToMs(timecodeInput, fps, referenceDurationMs);
                          if (parsed !== null) applyCutMs(parsed);
                        }
                      }}
                      className="w-full bg-[#080a0f] border border-neutral-700/80 rounded px-2 py-1 text-xs font-mono text-sky-300 tabular-nums focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-slate-400 block">
                      Offset (ms)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={referenceDurationMs}
                      step={10}
                      value={cutPointMs}
                      onChange={(e) => applyCutMs(Number(e.target.value) || 0)}
                      className="w-full bg-[#080a0f] border border-neutral-700/80 rounded px-2 py-1 text-xs font-mono text-slate-200 tabular-nums focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>
              )}

              {/* Exact Frame Number Controls */}
              {cutPointMode === 'frame' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                    <span>Cut Frame ({fps} fps)</span>
                    <span className="tabular-nums">Total: {totalFrames} frames</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyCutMs(((cutPointFrame - 1) / fps) * 1000)}
                      className="px-2 py-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 font-mono text-[11px] text-slate-200"
                    >
                      -1
                    </button>
                    <input
                      type="number"
                      min={0}
                      max={totalFrames}
                      step={1}
                      value={cutPointFrame}
                      onChange={(e) => {
                        const f = Math.max(0, Math.min(totalFrames, Number(e.target.value) || 0));
                        applyCutMs((f / fps) * 1000);
                      }}
                      className="flex-1 bg-[#080a0f] border border-neutral-700/80 rounded px-2 py-1 text-center text-xs font-mono text-sky-300 tabular-nums focus:outline-none focus:border-sky-500"
                    />
                    <button
                      type="button"
                      onClick={() => applyCutMs(((cutPointFrame + 1) / fps) * 1000)}
                      className="px-2 py-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 font-mono text-[11px] text-slate-200"
                    >
                      +1
                    </button>
                  </div>
                </div>
              )}

              {/* Fine Percentage Slider */}
              {cutPointMode === 'percentage' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-slate-400">Position</span>
                    <span className="text-sky-300 tabular-nums">{cutPointPct.toFixed(1)}%</span>
                  </div>
                  <RangeSlider
                    min={0}
                    max={100}
                    step={0.5}
                    value={cutPointPct}
                    onChange={(e) => {
                      const pct = parseFloat(e.target.value);
                      applyCutMs((pct / 100) * referenceDurationMs);
                    }}
                    onReset={() => applyCutMs(referenceDurationMs * 0.5)}
                    className="w-full cursor-pointer"
                  />
                </div>
              )}

              <div className="flex items-center justify-between pt-1.5 border-t border-neutral-800/80 text-[10px] font-mono text-slate-400 tabular-nums">
                <span>Frame {cutPointFrame}</span>
                <span>{formatTimecode(cutPointMs, fps)}</span>
                <span>{cutPointPct.toFixed(1)}%</span>
              </div>
            </div>

            {/* Transition Duration */}
            <div className="bg-[#0e1219] border border-neutral-800/80 rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-sky-400" />
                  <span className="text-[11px] font-semibold text-slate-200 uppercase tracking-wider">
                    Playback Duration
                  </span>
                </div>
                <div className="flex items-center gap-1 font-mono">
                  <input
                    type="number"
                    min={100}
                    max={5000}
                    step={25}
                    value={durationMs}
                    onChange={(e) => {
                      const next = Math.max(100, Math.min(5000, Number(e.target.value) || 500));
                      setDurationMs(next);
                      emitConfigUpdate({ durationMs: next });
                    }}
                    className="w-16 bg-[#080a0f] border border-neutral-700/80 rounded px-1.5 py-0.5 text-center text-xs text-sky-300 tabular-nums focus:outline-none"
                  />
                  <span className="text-[10px] text-slate-500">ms</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="h-12 px-4 bg-[#080a0f] border-t border-neutral-800/80 flex items-center justify-between shrink-0 gap-3">
          <span className="text-[11px] text-slate-400 truncate flex items-center gap-1.5">
            <Video className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>
              Scene switches behind stinger at <strong className="text-sky-300 font-mono">F{cutPointFrame}</strong> ({formatTimecode(cutPointMs, fps)})
            </span>
          </span>

          <div className="flex items-center gap-2 shrink-0">
            {onTriggerTransition && (
              <button
                type="button"
                onClick={() => {
                  emitConfigUpdate({ type: 'stinger' });
                  onTriggerTransition();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Play className="w-3 h-3 text-sky-400" />
                <span>Test Live</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                emitConfigUpdate({ type: 'stinger' });
                onClose();
              }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 border border-sky-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Save & Apply</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
