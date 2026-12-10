/**
 * StudioSessionClock Component - Kontrast Live Studio
 * Global Studio Session Clock (local time + session elapsed uptime) and On-Air Timer
 * tracking total duration since the first stream or recording started.
 */

import React, { useEffect, useState } from 'react';
import { Clock, RotateCcw } from 'lucide-react';

interface StudioSessionClockProps {
  sessionStartTimestamp: number;
  firstBroadcastStartTimestamp: number | null;
  isLive: boolean;
  isRecording: boolean;
  onResetOnAirTimer?: () => void;
}

function formatHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatWallClock(ms: number): string {
  const d = new Date(ms);
  const hrs = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  const secs = String(d.getSeconds()).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}

export const StudioSessionClock: React.FC<StudioSessionClockProps> = ({
  sessionStartTimestamp,
  firstBroadcastStartTimestamp,
  isLive,
  isRecording,
  onResetOnAirTimer,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showSessionElapsed, setShowSessionElapsed] = useState<boolean>(false);

  useEffect(() => {
    setNowMs(Date.now());
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => clearInterval(interval);
  }, []);

  const sessionElapsedSec = Math.max(0, Math.floor((nowMs - sessionStartTimestamp) / 1000));
  const sessionElapsedStr = formatHms(sessionElapsedSec);
  const wallClockStr = formatWallClock(nowMs);

  const hasBroadcastStarted = firstBroadcastStartTimestamp !== null;
  const onAirElapsedSec = hasBroadcastStarted
    ? Math.max(0, Math.floor((nowMs - firstBroadcastStartTimestamp) / 1000))
    : 0;
  const onAirStr = formatHms(onAirElapsedSec);

  const isActiveBroadcast = isLive || isRecording;

  const timerStatusLabel = isLive
    ? 'NO AR'
    : isRecording
    ? 'GRAV'
    : hasBroadcastStarted
    ? 'DECORRIDO'
    : 'ESPERA';

  const timerContainerClass = isLive
    ? 'bg-rose-950/75 border-rose-500/60 text-rose-200'
    : isRecording
    ? 'bg-amber-950/60 border-amber-500/50 text-amber-200'
    : hasBroadcastStarted
    ? 'bg-[#151b26] border-neutral-700/80 text-slate-200'
    : 'bg-[#080a0f] border-neutral-800/80 text-slate-500';

  const dotClass = isLive
    ? 'bg-rose-500'
    : isRecording
    ? 'bg-amber-400'
    : hasBroadcastStarted
    ? 'bg-sky-400'
    : 'bg-slate-600';

  return (
    <div className="flex items-center gap-1.5 shrink-0 select-none">
      {/* Studio Session Clock */}
      <button
        type="button"
        onClick={() => setShowSessionElapsed((prev) => !prev)}
        className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#080a0f] border border-neutral-800/80 hover:border-neutral-700 text-[11px] font-mono tabular-nums text-slate-300 transition-colors"
        title={`Relógio da Sessão — Local: ${wallClockStr} · Tempo de Sessão: ${sessionElapsedStr} (Clique para alternar)`}
      >
        <Clock className="w-3 h-3 text-sky-400 shrink-0" />
        <span className="text-slate-500 text-[10px] font-semibold">
          {showSessionElapsed ? 'SES' : 'REL'}
        </span>
        <span className="text-slate-100 font-semibold">
          {showSessionElapsed ? sessionElapsedStr : wallClockStr}
        </span>
        <span className="hidden 2xl:inline text-slate-600">·</span>
        <span className="hidden 2xl:inline text-[10px] text-slate-400">
          {showSessionElapsed ? wallClockStr : `SES ${sessionElapsedStr}`}
        </span>
      </button>

      {/* Global On-Air Timer (since first stream or recording started) */}
      <div
        className={`flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-mono tabular-nums transition-colors ${timerContainerClass}`}
        title={
          hasBroadcastStarted
            ? `Timer No Ar: tempo total desde o início da primeira live/gravação (${formatWallClock(
                firstBroadcastStartTimestamp
              )})`
            : 'Timer No Ar: inicia automaticamente na primeira Transmissão ou Gravação'
        }
      >
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
        <span className="text-[10px] font-bold tracking-wider uppercase">
          {timerStatusLabel}
        </span>
        <span className="font-semibold">{onAirStr}</span>
        {isLive && isRecording && (
          <span className="text-[9px] font-bold text-amber-300 border-l border-rose-500/40 pl-1">
            +GRAV
          </span>
        )}
        {hasBroadcastStarted && !isActiveBroadcast && onResetOnAirTimer && (
          <button
            type="button"
            onClick={onResetOnAirTimer}
            className="ml-0.5 p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-700/60 transition-colors"
            title="Zerar Timer No Ar"
          >
            <RotateCcw className="w-2.5 h-2.5" />
          </button>
        )}
      </div>
    </div>
  );
};
