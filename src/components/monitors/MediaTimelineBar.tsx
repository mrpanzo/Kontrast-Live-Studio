/**
 * MediaTimelineBar - Broadcast Transport & Scrubbing Timeline for PVW / PGM Monitors
 * Displays beneath PVW or PGM monitors whenever a video or audio file source is loaded.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  RotateCcw,
  Play,
  Pause,
  Repeat,
  Film,
  Music,
} from 'lucide-react';
import { MediaSourceConfig, StudioScene, StudioSource } from '../../types';
import { broadcastCompositor } from '../../engine/compositor';

interface MediaTimelineBarProps {
  scene: StudioScene | null;
  selectedSourceId?: string | null;
  bus: 'pvw' | 'pgm';
  onUpdateMediaConfig?: (
    sourceId: string,
    bus: 'pvw' | 'pgm',
    updates: Partial<MediaSourceConfig>
  ) => void;
}

export function isTimelineMediaSource(source: StudioSource): boolean {
  const isMediaType =
    source.type === 'media_video' ||
    source.type === 'video_playlist' ||
    source.type === 'media_audio';
  if (!isMediaType) return false;
  if (source.horizontalTransform?.visible === false) return false;

  const hasMediaFile =
    Boolean(source.mediaUrl?.trim()) ||
    Boolean(source.playlistItems?.some((item) => Boolean(item.url?.trim()))) ||
    Boolean(broadcastCompositor.getMediaElement(source.id));

  return hasMediaFile;
}

function formatMediaTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const totalSec = Math.floor(seconds);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export const MediaTimelineBar: React.FC<MediaTimelineBarProps> = ({
  scene,
  selectedSourceId = null,
  bus,
  onUpdateMediaConfig,
}) => {
  const mediaSources = useMemo(() => {
    if (!scene) return [];
    const list = scene.sources.filter(isTimelineMediaSource);
    return [...list].sort(
      (a, b) => (b.horizontalTransform?.zIndex ?? 0) - (a.horizontalTransform?.zIndex ?? 0)
    );
  }, [scene]);

  const [manualSourceId, setManualSourceId] = useState<string | null>(null);

  const activeSource = useMemo(() => {
    if (mediaSources.length === 0) return null;
    if (selectedSourceId) {
      const selected = mediaSources.find((s) => s.id === selectedSourceId);
      if (selected) return selected;
    }
    if (manualSourceId) {
      const manual = mediaSources.find((s) => s.id === manualSourceId);
      if (manual) return manual;
    }
    return mediaSources.find((s) => s.horizontalTransform?.visible !== false) ?? mediaSources[0];
  }, [mediaSources, selectedSourceId, manualSourceId]);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const isScrubbingRef = useRef(false);

  const cfg = activeSource?.mediaConfig;
  const loopEnabled = cfg?.loop ?? false;
  const inPointSec = cfg?.inPointSec;
  const outPointSec = cfg?.outPointSec;

  // Ensure media element is registered & bounds synced when source enters PVW/PGM
  useEffect(() => {
    if (!activeSource) return;
    broadcastCompositor.ensureMediaRegistered(activeSource);
    if (activeSource.mediaConfig) {
      broadcastCompositor.setMediaBounds(activeSource.id, {
        inPointSec: activeSource.mediaConfig.inPointSec,
        outPointSec: activeSource.mediaConfig.outPointSec,
        loop: activeSource.mediaConfig.loop,
      });
    }
  }, [
    activeSource?.id,
    activeSource?.mediaUrl,
    activeSource?.mediaConfig?.inPointSec,
    activeSource?.mediaConfig?.outPointSec,
    activeSource?.mediaConfig?.loop,
  ]);

  // Poll real playback telemetry at ~15fps for responsive timecode & scrub bar
  useEffect(() => {
    if (!activeSource) return;

    const syncFromCompositor = () => {
      const state = broadcastCompositor.getMediaPlaybackState(activeSource.id);
      if (state) {
        const effectiveDuration =
          state.duration > 0 ? state.duration : activeSource.mediaConfig?.durationSec || 0;
        if (!isScrubbingRef.current) {
          setCurrentTime(state.currentTime);
        }
        setDuration(effectiveDuration);
        setIsPlaying(!state.paused);
      } else {
        setDuration(activeSource.mediaConfig?.durationSec || 0);
        setIsPlaying(Boolean(activeSource.mediaConfig?.isPlaying));
      }
    };

    syncFromCompositor();
    const timer = window.setInterval(syncFromCompositor, 75);
    return () => window.clearInterval(timer);
  }, [activeSource?.id, activeSource?.mediaConfig?.durationSec, activeSource?.mediaConfig?.isPlaying]);

  const commitMediaUpdate = useCallback(
    (updates: Partial<MediaSourceConfig>) => {
      if (!activeSource) return;
      onUpdateMediaConfig?.(activeSource.id, bus, updates);
    },
    [activeSource, bus, onUpdateMediaConfig]
  );

  const seekToRatio = useCallback(
    (clientX: number) => {
      if (!trackRef.current || !activeSource) return;
      const rect = trackRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const effectiveDur = duration > 0 ? duration : activeSource.mediaConfig?.durationSec || 0;
      const targetTime = effectiveDur > 0 ? ratio * effectiveDur : 0;
      setCurrentTime(targetTime);
      broadcastCompositor.seekMedia(activeSource.id, targetTime);
    },
    [activeSource, duration]
  );

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    isScrubbingRef.current = true;
    setIsScrubbing(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    seekToRatio(e.clientX);
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    seekToRatio(e.clientX);
  };

  const handleTrackPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    isScrubbingRef.current = false;
    setIsScrubbing(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
  };

  if (!activeSource) return null;

  const effectiveDuration = duration > 0 ? duration : cfg?.durationSec || 0;
  const clampedCurrent =
    effectiveDuration > 0 ? Math.max(0, Math.min(effectiveDuration, currentTime)) : Math.max(0, currentTime);
  const remainingSec = Math.max(0, effectiveDuration - clampedCurrent);
  const progressPct =
    effectiveDuration > 0 ? Math.max(0, Math.min(100, (clampedCurrent / effectiveDuration) * 100)) : 0;

  const inPct =
    effectiveDuration > 0 && inPointSec !== undefined
      ? Math.max(0, Math.min(100, (inPointSec / effectiveDuration) * 100))
      : null;
  const outPct =
    effectiveDuration > 0 && outPointSec !== undefined
      ? Math.max(0, Math.min(100, (outPointSec / effectiveDuration) * 100))
      : null;

  const handleRestart = () => {
    const startSec = inPointSec ?? 0;
    broadcastCompositor.restartMediaPlayback(activeSource.id, startSec);
    setCurrentTime(startSec);
    setIsPlaying(true);
    commitMediaUpdate({ isPlaying: true });
  };

  const handleStep = (deltaSec: number) => {
    const minBound = inPointSec ?? 0;
    const maxBound = outPointSec ?? (effectiveDuration > 0 ? effectiveDuration : undefined);
    const updated = broadcastCompositor.stepMedia(activeSource.id, deltaSec, minBound, maxBound);
    if (updated !== null) {
      setCurrentTime(updated);
    } else if (effectiveDuration > 0) {
      setCurrentTime((prev) =>
        Math.max(minBound, Math.min(maxBound ?? effectiveDuration, prev + deltaSec))
      );
    }
  };

  const handleTogglePlay = () => {
    const nextPlaying = !isPlaying;
    if (nextPlaying) {
      if (effectiveDuration > 0 && clampedCurrent >= effectiveDuration - 0.1) {
        broadcastCompositor.seekMedia(activeSource.id, inPointSec ?? 0);
      }
      broadcastCompositor.setMediaPlayback(activeSource.id, true);
    } else {
      broadcastCompositor.setMediaPlayback(activeSource.id, false);
    }
    setIsPlaying(nextPlaying);
    commitMediaUpdate({ isPlaying: nextPlaying });
  };

  const handleToggleLoop = () => {
    const nextLoop = !loopEnabled;
    broadcastCompositor.setMediaLoop(activeSource.id, nextLoop);
    commitMediaUpdate({ loop: nextLoop });
  };

  const handleMarkIn = (e: React.MouseEvent<HTMLButtonElement>) => {
    const isNearExisting =
      inPointSec !== undefined && Math.abs(clampedCurrent - inPointSec) < 0.45;
    const nextIn = e.shiftKey || isNearExisting ? undefined : clampedCurrent;
    const nextOut =
      nextIn !== undefined && outPointSec !== undefined && nextIn >= outPointSec
        ? undefined
        : outPointSec;
    broadcastCompositor.setMediaBounds(activeSource.id, {
      inPointSec: nextIn,
      outPointSec: nextOut,
      loop: loopEnabled,
    });
    commitMediaUpdate({ inPointSec: nextIn, outPointSec: nextOut });
  };

  const handleMarkOut = (e: React.MouseEvent<HTMLButtonElement>) => {
    const isNearExisting =
      outPointSec !== undefined && Math.abs(clampedCurrent - outPointSec) < 0.45;
    const nextOut = e.shiftKey || isNearExisting ? undefined : clampedCurrent;
    const nextIn =
      nextOut !== undefined && inPointSec !== undefined && nextOut <= inPointSec
        ? undefined
        : inPointSec;
    broadcastCompositor.setMediaBounds(activeSource.id, {
      inPointSec: nextIn,
      outPointSec: nextOut,
      loop: loopEnabled,
    });
    commitMediaUpdate({ inPointSec: nextIn, outPointSec: nextOut });
  };

  const handleCue = () => {
    const cueTarget = inPointSec ?? 0;
    broadcastCompositor.cueMedia(activeSource.id, cueTarget);
    setCurrentTime(cueTarget);
    setIsPlaying(false);
    commitMediaUpdate({ isPlaying: false });
  };

  const btnBase =
    'h-6 rounded border text-[10px] font-mono font-semibold transition-colors flex items-center justify-center shrink-0 tabular-nums';

  return (
    <div
      data-testid={`media-timeline-${bus}`}
      className="bg-[#090c11] border-t border-neutral-800/80 px-2 py-1.5 flex items-center gap-1.5 shrink-0 select-none overflow-x-auto"
    >
      {/* Multi-clip switcher badge when >1 video/audio file exists in this scene */}
      {mediaSources.length > 1 && (
        <button
          type="button"
          onClick={() => {
            const idx = mediaSources.findIndex((s) => s.id === activeSource.id);
            const next = mediaSources[(idx + 1) % mediaSources.length];
            if (next) setManualSourceId(next.id);
          }}
          className="h-6 px-1.5 rounded bg-[#131822] hover:bg-slate-800 border border-neutral-700/80 text-[10px] font-mono text-sky-300 flex items-center gap-1 shrink-0 max-w-[96px]"
          title={`Arquivo ativo: ${activeSource.name} (clique para alternar entre ${mediaSources.length} mídias)`}
        >
          {activeSource.type === 'media_audio' ? (
            <Music className="w-2.5 h-2.5 shrink-0" />
          ) : (
            <Film className="w-2.5 h-2.5 shrink-0" />
          )}
          <span className="truncate">{activeSource.name}</span>
        </button>
      )}

      {/* Left Transport Buttons: Restart, -10, -5, Play/Pause, +5, +10 */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={handleRestart}
          className={`${btnBase} w-6 bg-[#131822] hover:bg-slate-800 border-neutral-700/80 text-slate-300 hover:text-white`}
          title={
            inPointSec !== undefined
              ? `Reiniciar do ponto IN (${formatMediaTime(inPointSec)})`
              : 'Reiniciar do início'
          }
          aria-label="Reiniciar"
        >
          <RotateCcw className="w-3 h-3" />
        </button>

        <button
          type="button"
          onClick={() => handleStep(-10)}
          className={`${btnBase} px-1.5 bg-[#131822] hover:bg-slate-800 border-neutral-700/80 text-slate-200`}
          title="Voltar 10 segundos"
        >
          -10
        </button>

        <button
          type="button"
          onClick={() => handleStep(-5)}
          className={`${btnBase} px-1.5 bg-[#131822] hover:bg-slate-800 border-neutral-700/80 text-slate-200`}
          title="Voltar 5 segundos"
        >
          -5
        </button>

        <button
          type="button"
          onClick={handleTogglePlay}
          className={`${btnBase} w-7 ${
            isPlaying
              ? 'bg-[#1a2230] hover:bg-neutral-800 border-neutral-600 text-sky-300'
              : 'bg-[#151b26] hover:bg-neutral-700 border-neutral-600/80 text-white'
          }`}
          title={isPlaying ? 'Pausar' : 'Reproduzir'}
          aria-label={isPlaying ? 'Pausar' : 'Reproduzir'}
        >
          {isPlaying ? (
            <Pause className="w-3 h-3 fill-current" />
          ) : (
            <Play className="w-3 h-3 fill-current ml-0.5" />
          )}
        </button>

        <button
          type="button"
          onClick={() => handleStep(5)}
          className={`${btnBase} px-1.5 bg-[#131822] hover:bg-slate-800 border-neutral-700/80 text-slate-200`}
          title="Avançar 5 segundos"
        >
          +5
        </button>

        <button
          type="button"
          onClick={() => handleStep(10)}
          className={`${btnBase} px-1.5 bg-[#131822] hover:bg-slate-800 border-neutral-700/80 text-slate-200`}
          title="Avançar 10 segundos"
        >
          +10
        </button>
      </div>

      {/* Center Timeline Scrubber + Elapsed / Remaining Timestamps */}
      <div className="flex items-center gap-2 flex-1 min-w-[130px] px-0.5">
        <span className="text-[10px] font-mono tabular-nums text-slate-200 shrink-0 min-w-[28px] text-right">
          {formatMediaTime(clampedCurrent)}
        </span>

        <div
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label={`Timeline de ${activeSource.name}`}
          aria-valuemin={0}
          aria-valuemax={Math.round(effectiveDuration)}
          aria-valuenow={Math.round(clampedCurrent)}
          onPointerDown={handleTrackPointerDown}
          onPointerMove={handleTrackPointerMove}
          onPointerUp={handleTrackPointerUp}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              handleStep(e.shiftKey ? -10 : -1);
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              handleStep(e.shiftKey ? 10 : 1);
            }
          }}
          className="relative flex-1 h-5 flex items-center cursor-pointer touch-none group"
        >
          {/* Base Track */}
          <div className="w-full h-1 rounded-full bg-slate-700/85 relative">
            {/* IN–OUT Highlight Segment */}
            {(inPct !== null || outPct !== null) && (
              <div
                className="absolute top-0 bottom-0 bg-emerald-500/45 rounded-full pointer-events-none"
                style={{
                  left: `${inPct ?? 0}%`,
                  right: `${100 - (outPct ?? 100)}%`,
                }}
              />
            )}

            {/* Played Progress Bar */}
            <div
              className="absolute left-0 top-0 bottom-0 bg-slate-100 rounded-full pointer-events-none"
              style={{ width: `${progressPct}%` }}
            />

            {/* IN Tick Marker */}
            {inPct !== null && (
              <div
                className="absolute -top-1 w-0.5 h-3 bg-emerald-400 rounded-full pointer-events-none"
                style={{ left: `${inPct}%` }}
              />
            )}

            {/* OUT Tick Marker */}
            {outPct !== null && (
              <div
                className="absolute -top-1 w-0.5 h-3 bg-amber-400 rounded-full pointer-events-none"
                style={{ left: `${outPct}%` }}
              />
            )}

            {/* Circular Scrubber Handle */}
            <div
              className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full bg-white shadow transition-transform pointer-events-none ${
                isScrubbing ? 'w-3.5 h-3.5 scale-110' : 'w-2.5 h-2.5 group-hover:scale-125'
              }`}
              style={{ left: `${progressPct}%` }}
            />
          </div>
        </div>

        <span className="text-[10px] font-mono tabular-nums text-slate-300 shrink-0 min-w-[34px]">
          -{formatMediaTime(remainingSec)}
        </span>
      </div>

      {/* Right Broadcast Cluster: Loop, IN, OUT, CUE */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={handleToggleLoop}
          className={`${btnBase} w-6 ${
            loopEnabled
              ? 'bg-[#1a2230] border-neutral-600 text-sky-300'
              : 'bg-[#131822] hover:bg-neutral-800 border-neutral-700/80 text-slate-400 hover:text-slate-200'
          }`}
          title={loopEnabled ? 'Repetição contínua (Loop) ativa' : 'Ativar repetição contínua (Loop)'}
          aria-label="Loop"
        >
          <Repeat className="w-3 h-3" />
        </button>

        <button
          type="button"
          onClick={handleMarkIn}
          className={`${btnBase} px-1.5 ${
            inPointSec !== undefined
              ? 'bg-emerald-950/90 border-emerald-500/70 text-emerald-300'
              : 'bg-[#131822] hover:bg-slate-800 border-neutral-700/80 text-slate-200'
          }`}
          title={
            inPointSec !== undefined
              ? `Ponto IN: ${formatMediaTime(inPointSec)} (Shift+clique ou clique no mesmo ponto para limpar)`
              : 'Marcar ponto IN na posição atual'
          }
        >
          IN
        </button>

        <button
          type="button"
          onClick={handleMarkOut}
          className={`${btnBase} px-1.5 ${
            outPointSec !== undefined
              ? 'bg-amber-950/90 border-amber-500/70 text-amber-300'
              : 'bg-[#131822] hover:bg-slate-800 border-neutral-700/80 text-slate-200'
          }`}
          title={
            outPointSec !== undefined
              ? `Ponto OUT: ${formatMediaTime(outPointSec)} (Shift+clique ou clique no mesmo ponto para limpar)`
              : 'Marcar ponto OUT na posição atual'
          }
        >
          OUT
        </button>

        <button
          type="button"
          onClick={handleCue}
          className={`${btnBase} px-2 bg-[#131822] hover:bg-neutral-800 border-neutral-700/80 hover:border-neutral-600 text-slate-200 hover:text-sky-300`}
          title={
            inPointSec !== undefined
              ? `Preparar (CUE) no ponto IN (${formatMediaTime(inPointSec)}) e pausar`
              : 'Preparar (CUE) no início (0:00) e pausar'
          }
        >
          CUE
        </button>
      </div>
    </div>
  );
};
