/**
 * SoundboardPanel Component - Kontrast Live Studio
 * Virtual Broadcast Soundboard with 8 real-time synthesized FX pads:
 * Applause, Rimshot, Airhorn, Censor Bleep, Sub-Drop, Victory Chime, Sad Trombone, News Stinger
 */

import React, { useState } from 'react';
import {
  Volume2,
  VolumeX,
  Radio,
  Sparkles,
  Zap,
  Flame,
  Laugh,
  Award,
  AlertTriangle,
  Play,
} from 'lucide-react';
import { broadcastSoundboard, SOUND_EFFECTS, SoundEffectId } from '../../engine/soundboard';
import { RangeSlider } from '../common/RangeSlider';

interface SoundboardPanelProps {
  className?: string;
}

export const SoundboardPanel: React.FC<SoundboardPanelProps> = ({ className = '' }) => {
  const [activeTrigger, setActiveTrigger] = useState<SoundEffectId | null>(null);
  const [volume, setVolume] = useState<number>(0.8);

  const handleTrigger = (id: SoundEffectId) => {
    setActiveTrigger(id);
    broadcastSoundboard.play(id);
    setTimeout(() => {
      setActiveTrigger((prev) => (prev === id ? null : prev));
    }, 600);
  };

  const handleVolumeChange = (vol: number) => {
    setVolume(vol);
    broadcastSoundboard.setVolume(vol);
  };

  const getEffectIcon = (id: SoundEffectId) => {
    switch (id) {
      case 'applause':
        return <Award className="w-4 h-4 text-sky-400" />;
      case 'rimshot':
        return <Laugh className="w-4 h-4 text-emerald-400" />;
      case 'airhorn':
        return <Zap className="w-4 h-4 text-amber-400" />;
      case 'censor_bleep':
        return <AlertTriangle className="w-4 h-4 text-rose-400" />;
      case 'sub_drop':
        return <Flame className="w-4 h-4 text-purple-400" />;
      case 'victory':
        return <Sparkles className="w-4 h-4 text-cyan-400" />;
      case 'fail':
        return <Radio className="w-4 h-4 text-yellow-400" />;
      case 'news_stinger':
        return <Play className="w-4 h-4 text-red-500 fill-current" />;
    }
  };

  return (
    <div className={`flex flex-col bg-[#0b0e14] border border-neutral-800/80 rounded-lg overflow-hidden select-none ${className}`}>
      {/* Header */}
      <div className="h-9 px-3 bg-[#080a0f] border-b border-neutral-800/80 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Radio className="w-3.5 h-3.5 text-sky-400" />
          <span className="text-xs font-semibold text-slate-100 uppercase tracking-wider">
            Mesa de Efeitos Sonoros (Soundboard)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Volume2 className="w-3.5 h-3.5 text-slate-400" />
          <RangeSlider
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
            onReset={() => handleVolumeChange(0.8)}
            className="w-20 cursor-pointer"
            title="Ganho Master do Soundboard (Clique duplo para redefinir em 80%)"
          />
          <span className="text-[11px] font-mono tabular-nums text-slate-400 w-8 text-right">
            {Math.round(volume * 100)}%
          </span>
        </div>
      </div>

      {/* Grid of Sound Effect Pads */}
      <div className="p-3.5 grid grid-cols-2 md:grid-cols-4 gap-2.5">
        {SOUND_EFFECTS.map((fx) => {
          const isFired = activeTrigger === fx.id;
          return (
            <button
              key={fx.id}
              onClick={() => handleTrigger(fx.id)}
              className={`p-3 rounded-lg border text-left flex flex-col justify-between transition-all active:scale-95 group relative overflow-hidden ${
                isFired
                  ? 'bg-sky-950/80 border-sky-400 scale-[0.98]'
                  : 'bg-[#0e1219] border-neutral-800/80 hover:bg-[#151b26] hover:border-neutral-700'
              }`}
            >
              {isFired && (
                <div
                  className="absolute inset-0 opacity-15 pointer-events-none"
                  style={{ backgroundColor: fx.accentColor }}
                />
              )}

              <div className="flex items-center justify-between mb-2">
                <div className="p-1.5 rounded bg-[#080a0f] border border-neutral-800">
                  {getEffectIcon(fx.id)}
                </div>
                <kbd className="px-1.5 py-0.5 rounded bg-[#080a0f] border border-neutral-800 text-[10px] font-mono text-slate-400 group-hover:text-slate-200">
                  {fx.hotkey}
                </kbd>
              </div>

              <div>
                <span className="text-xs font-semibold text-slate-200 group-hover:text-white block line-clamp-1">
                  {fx.name}
                </span>
                <span className="text-[10px] text-slate-500 font-mono block mt-0.5">
                  {fx.durationDesc}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Footer Info */}
      <div className="h-7 px-3 bg-[#080a0f] border-t border-neutral-800/80 flex items-center justify-between text-[10px] font-mono text-slate-500 shrink-0">
        <span>Clique no pad ou pressione Alt+1 a Alt+8</span>
        <span className="text-sky-400">ROTEADO PARA O ÁUDIO MASTER DO PROGRAMA</span>
      </div>
    </div>
  );
};
