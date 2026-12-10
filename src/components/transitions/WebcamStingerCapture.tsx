/**
 * WebcamStingerCapture Component - Kontrast Live Studio
 * Captures a short live webcam video clip (WebM/MP4) to act as a custom Stinger transition asset.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Circle,
  RefreshCw,
  Square,
  Trash2,
  Clock,
  AlertCircle,
  Video,
} from 'lucide-react';
import { CustomStingerAsset } from '../../types';

interface WebcamStingerCaptureProps {
  clip: CustomStingerAsset | null | undefined;
  cutPointPct: number;
  onSaveClip: (clip: CustomStingerAsset, recommendedDurationMs: number) => void;
  onRemoveClip: () => void;
  onSyncDuration: (durationMs: number) => void;
}

type CapturePhase = 'idle' | 'requesting' | 'previewing' | 'recording' | 'processing' | 'error';

const CLIP_LENGTH_OPTIONS = [1.5, 2.5, 3.5] as const;

export const WebcamStingerCapture: React.FC<WebcamStingerCaptureProps> = ({
  clip,
  cutPointPct,
  onSaveClip,
  onRemoveClip,
  onSyncDuration,
}) => {
  const [phase, setPhase] = useState<CapturePhase>('idle');
  const [maxDurationSec, setMaxDurationSec] = useState<number>(2.5);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const liveVideoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recStartTimeRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const autoStopTimerRef = useRef<number | null>(null);

  const stopCameraStream = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (autoStopTimerRef.current !== null) {
      window.clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.ondataavailable = null;
        recorderRef.current.onstop = null;
        recorderRef.current.stop();
      } catch {}
    }
    recorderRef.current = null;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, []);

  useEffect(() => {
    if (
      (phase === 'previewing' || phase === 'recording') &&
      liveVideoRef.current &&
      streamRef.current &&
      liveVideoRef.current.srcObject !== streamRef.current
    ) {
      liveVideoRef.current.srcObject = streamRef.current;
      liveVideoRef.current.play().catch(() => {});
    }
  }, [phase]);

  const startCameraPreview = async (deviceIdOverride?: string) => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg('Webcam capture is unavailable in this browser context.');
      setPhase('error');
      return;
    }

    stopCameraStream();
    setErrorMsg(null);
    setPhase('requesting');

    const targetDeviceId = deviceIdOverride ?? selectedDeviceId;

    try {
      const constraints: MediaStreamConstraints = {
        video: targetDeviceId
          ? {
              deviceId: { exact: targetDeviceId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
              frameRate: { ideal: 30 },
            }
          : {
              width: { ideal: 1280 },
              height: { ideal: 720 },
              frameRate: { ideal: 30 },
            },
        audio: false,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      try {
        const allDevices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = allDevices.filter((d) => d.kind === 'videoinput');
        setDevices(videoInputs);
        const activeTrackDeviceId = stream.getVideoTracks()[0]?.getSettings().deviceId;
        if (activeTrackDeviceId) {
          setSelectedDeviceId(activeTrackDeviceId);
        } else if (videoInputs.length > 0 && !targetDeviceId) {
          setSelectedDeviceId(videoInputs[0].deviceId);
        }
      } catch {
        // Non-fatal if enumerateDevices is restricted
      }

      setPhase('previewing');
    } catch (err) {
      stopCameraStream();
      const message =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow webcam access and try again.'
          : err instanceof DOMException && err.name === 'NotFoundError'
            ? 'No webcam device detected on this system.'
            : 'Unable to open webcam stream for stinger capture.';
      setErrorMsg(message);
      setPhase('error');
    }
  };

  const stopRecording = () => {
    if (autoStopTimerRef.current !== null) {
      window.clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      setPhase('processing');
      recorderRef.current.stop();
    }
  };

  const startRecording = () => {
    const stream = streamRef.current;
    if (!stream) return;

    if (typeof MediaRecorder === 'undefined') {
      setErrorMsg('MediaRecorder API is not supported in this browser.');
      setPhase('error');
      return;
    }

    const mimeCandidates = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
      'video/mp4',
    ];
    const supportedMime =
      mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';

    chunksRef.current = [];
    setElapsedMs(0);

    try {
      const recorder = supportedMime
        ? new MediaRecorder(stream, {
            mimeType: supportedMime,
            videoBitsPerSecond: 1_500_000,
          })
        : new MediaRecorder(stream);

      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const recordedMs = Math.max(400, Math.round(performance.now() - recStartTimeRef.current));
        const finalMime = recorder.mimeType || supportedMime || 'video/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        chunksRef.current = [];

        if (blob.size === 0) {
          stopCameraStream();
          setErrorMsg('Captured clip was empty. Please record at least half a second.');
          setPhase('error');
          return;
        }

        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          stopCameraStream();
          if (!dataUrl) {
            setErrorMsg('Failed to encode recorded webcam clip.');
            setPhase('error');
            return;
          }

          const asset: CustomStingerAsset = {
            id: `stinger_${Date.now()}`,
            name: `Webcam Stinger (${(recordedMs / 1000).toFixed(1)}s)`,
            dataUrl,
            durationMs: recordedMs,
            mimeType: finalMime,
            createdAt: Date.now(),
          };
          const recommendedMs = Math.min(2500, Math.max(300, Math.round(recordedMs / 25) * 25));
          setPhase('idle');
          onSaveClip(asset, recommendedMs);
        };
        reader.onerror = () => {
          stopCameraStream();
          setErrorMsg('Could not read captured video clip.');
          setPhase('error');
        };
        reader.readAsDataURL(blob);
      };

      recStartTimeRef.current = performance.now();
      setPhase('recording');
      recorder.start(100);

      const maxMs = maxDurationSec * 1000;
      const tick = () => {
        const currentElapsed = performance.now() - recStartTimeRef.current;
        setElapsedMs(Math.min(maxMs, currentElapsed));
        if (currentElapsed < maxMs && recorder.state === 'recording') {
          rafRef.current = requestAnimationFrame(tick);
        }
      };
      rafRef.current = requestAnimationFrame(tick);

      autoStopTimerRef.current = window.setTimeout(() => {
        stopRecording();
      }, maxMs);
    } catch {
      stopCameraStream();
      setErrorMsg('Failed to start webcam recording.');
      setPhase('error');
    }
  };

  const handleCancelCamera = () => {
    stopCameraStream();
    setErrorMsg(null);
    setPhase('idle');
  };

  const maxMs = maxDurationSec * 1000;
  const recProgressPct = Math.min(100, (elapsedMs / maxMs) * 100);

  return (
    <div className="space-y-2.5 pt-2 border-t border-neutral-800/80">
      {/* State: Idle with Saved Clip */}
      {phase === 'idle' && clip && (
        <div className="space-y-2.5">
          <div className="relative aspect-video w-full rounded-lg overflow-hidden bg-black border border-neutral-800">
            <video
              key={clip.id}
              src={clip.dataUrl}
              autoPlay
              loop
              muted
              playsInline
              className="w-full h-full object-cover block"
            />
            <div className="absolute inset-x-0 bottom-0 h-1 bg-slate-900/90">
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-sky-400"
                style={{ left: `${cutPointPct}%` }}
                title={`Cut Point ${cutPointPct}%`}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
            <span className="truncate font-medium text-slate-200">{clip.name}</span>
            <span className="font-mono tabular-nums text-slate-400 shrink-0">
              {(clip.durationMs / 1000).toFixed(1)}s · Cut {cutPointPct}%
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() =>
                onSyncDuration(Math.min(2500, Math.max(300, Math.round(clip.durationMs / 25) * 25)))
              }
              className="flex items-center justify-center gap-1 py-1.5 px-2 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-slate-200 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0"
              title="Match transition duration to clip length"
            >
              <Clock className="w-3 h-3 text-sky-400" />
              <span>Sync Length</span>
            </button>
            <button
              type="button"
              onClick={() => startCameraPreview()}
              className="flex items-center justify-center gap-1 py-1.5 px-2 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-sky-300 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Re-record</span>
            </button>
            <button
              type="button"
              onClick={onRemoveClip}
              className="flex items-center justify-center gap-1 py-1.5 px-2 rounded bg-[#151b26] hover:bg-rose-950/60 border border-neutral-700/80 hover:border-rose-500/50 text-slate-300 hover:text-rose-300 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3 h-3" />
              <span>Remove</span>
            </button>
          </div>
        </div>
      )}

      {/* State: Idle without Clip */}
      {phase === 'idle' && !clip && (
        <div className="bg-[#080a0f] border border-neutral-800/80 rounded-lg p-3 space-y-2.5 text-center">
          <div className="w-8 h-8 mx-auto rounded-lg bg-[#151b26] border border-neutral-700/80 flex items-center justify-center">
            <Video className="w-4 h-4 text-sky-400" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-200">
              Capture Custom Webcam Stinger
            </p>
            <p className="text-[11px] text-slate-400 leading-snug">
              Record a short camera clip to cover the scene cut between Program transitions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => startCameraPreview()}
            className="w-full py-2 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 border border-sky-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Open Webcam</span>
          </button>
        </div>
      )}

      {/* State: Requesting Camera */}
      {phase === 'requesting' && (
        <div className="bg-[#080a0f] border border-neutral-800/80 rounded-lg p-4 text-center space-y-2">
          <Camera className="w-5 h-5 text-sky-400 mx-auto animate-pulse" />
          <p className="text-xs text-slate-300">Requesting webcam access...</p>
          <button
            type="button"
            onClick={handleCancelCamera}
            className="text-[11px] text-slate-400 hover:text-slate-200 underline"
          >
            Cancel
          </button>
        </div>
      )}

      {/* State: Error */}
      {phase === 'error' && (
        <div className="bg-rose-950/30 border border-rose-500/40 rounded-lg p-3 space-y-2.5">
          <div className="flex items-start gap-2 text-xs text-rose-200">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMsg || 'Webcam capture failed.'}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => startCameraPreview()}
              className="flex-1 py-1.5 px-3 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
            >
              Retry Camera
            </button>
            <button
              type="button"
              onClick={handleCancelCamera}
              className="py-1.5 px-3 rounded bg-[#080a0f] border border-neutral-800 text-slate-400 hover:text-slate-200 text-xs transition-colors whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* State: Live Preview / Recording / Processing */}
      {(phase === 'previewing' || phase === 'recording' || phase === 'processing') && (
        <div className="space-y-2.5">
          {devices.length > 1 && phase === 'previewing' && (
            <select
              value={selectedDeviceId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedDeviceId(nextId);
                startCameraPreview(nextId);
              }}
              className="w-full bg-[#080a0f] border border-neutral-800 rounded px-2 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-sky-500"
            >
              {devices.map((dev, idx) => (
                <option key={dev.deviceId || idx} value={dev.deviceId}>
                  {dev.label || `Camera ${idx + 1}`}
                </option>
              ))}
            </select>
          )}

          <div
            className={`relative aspect-video w-full rounded-lg overflow-hidden bg-black border ${
              phase === 'recording' ? 'border-rose-500' : 'border-neutral-700'
            }`}
          >
            <video
              ref={liveVideoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover block"
            />

            {phase === 'recording' && (
              <div className="absolute top-2 left-2 right-2 flex items-center justify-between text-[11px] font-mono tabular-nums text-white bg-black/70 px-2 py-1 rounded">
                <span className="flex items-center gap-1.5 font-semibold text-rose-400">
                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                  REC
                </span>
                <span>
                  {(elapsedMs / 1000).toFixed(1)}s / {maxDurationSec.toFixed(1)}s
                </span>
              </div>
            )}

            {phase === 'processing' && (
              <div className="absolute inset-0 bg-black/75 flex items-center justify-center text-xs font-medium text-sky-300">
                Saving stinger clip...
              </div>
            )}

            {phase === 'recording' && (
              <div className="absolute inset-x-0 bottom-0 h-1.5 bg-slate-900/90">
                <div
                  className="h-full bg-rose-500 transition-none"
                  style={{ width: `${recProgressPct}%` }}
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-sky-400"
                  style={{ left: `${cutPointPct}%` }}
                />
              </div>
            )}
          </div>

          {phase === 'previewing' && (
            <>
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-400">Max Length</span>
                <div className="grid grid-cols-3 gap-1 font-mono tabular-nums">
                  {CLIP_LENGTH_OPTIONS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setMaxDurationSec(sec)}
                      className={`px-2 py-0.5 rounded border transition-colors ${
                        maxDurationSec === sec
                          ? 'bg-sky-950/70 border-sky-500 text-sky-300 font-semibold'
                          : 'bg-[#080a0f] border-neutral-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={startRecording}
                  className="flex-1 py-2 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 border border-rose-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Circle className="w-3 h-3 fill-current" />
                  <span>Record Clip</span>
                </button>
                <button
                  type="button"
                  onClick={handleCancelCamera}
                  className="py-2 px-3 rounded-lg bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-slate-300 text-xs font-medium transition-colors whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            </>
          )}

          {phase === 'recording' && (
            <button
              type="button"
              onClick={stopRecording}
              className="w-full py-2 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 border border-rose-400 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Stop &amp; Save Clip</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
