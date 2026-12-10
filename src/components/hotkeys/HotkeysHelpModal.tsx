/**
 * HotkeysHelpModal Component - Kontrast Live Studio
 * Visual Cheatsheet & Operational Guide for Broadcast Hotkeys & Macro Triggers
 */

import React from 'react';
import {
  Keyboard,
  X,
  Zap,
  Film,
  Play,
  Scissors,
  VolumeX,
  Radio,
  Disc,
  Palette,
  Sparkles,
  Command,
  Undo2,
  Redo2,
} from 'lucide-react';

interface HotkeysHelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface HotkeyItem {
  key: string;
  action: string;
  description: string;
  category: 'Switcher & Transitions' | 'Audio & Production' | 'Broadcast Output';
  icon: React.ReactNode;
}

const SHORTCUTS: HotkeyItem[] = [
  {
    key: '1 – 9',
    action: 'Cue Scene in Preview',
    description: 'Load scene 1–9 into Preview (PVW); hold Shift + 1–9 for direct Hard CUT to Program',
    category: 'Switcher & Transitions',
    icon: <Film className="w-3.5 h-3.5 text-emerald-400" />,
  },
  {
    key: 'Space',
    action: 'Hard CUT',
    description: 'Instant zero-frame cut transitioning Preview (PVW) to Program (PGM)',
    category: 'Switcher & Transitions',
    icon: <Scissors className="w-3.5 h-3.5 text-neutral-300" />,
  },
  {
    key: 'Enter',
    action: 'AUTO Transition',
    description: 'Transition Preview (PVW) to Program (PGM) using active Fade/Slide/Wipe/Stinger effect',
    category: 'Switcher & Transitions',
    icon: <Play className="w-3.5 h-3.5 text-sky-400 fill-current" />,
  },
  {
    key: 'T',
    action: 'Transitions Gallery',
    description: 'Open visual transitions gallery with 60fps thumbnail animations',
    category: 'Switcher & Transitions',
    icon: <Sparkles className="w-3.5 h-3.5 text-purple-400" />,
  },
  {
    key: 'M',
    action: 'Mute Master Audio',
    description: 'Instantly toggle master broadcast audio mute',
    category: 'Audio & Production',
    icon: <VolumeX className="w-3.5 h-3.5 text-rose-400" />,
  },
  {
    key: 'L',
    action: 'Toggle Lower Third',
    description: 'Take speaker title card / lower third on-air or off-air',
    category: 'Audio & Production',
    icon: <Sparkles className="w-3.5 h-3.5 text-indigo-400" />,
  },
  {
    key: 'C',
    action: 'Color Grading & Scopes',
    description: 'Open color wheels, 3D LUTs, and real-time video scopes dock',
    category: 'Audio & Production',
    icon: <Palette className="w-3.5 h-3.5 text-cyan-400" />,
  },
  {
    key: 'Alt + 1 – 8',
    action: 'Trigger Soundboard FX',
    description: 'Instant sound drops (Applause, Rimshot, Airhorn, Censor Bleep, Stinger, etc.)',
    category: 'Audio & Production',
    icon: <Radio className="w-3.5 h-3.5 text-emerald-400" />,
  },
  {
    key: 'Ctrl + S',
    action: 'Toggle Live Multistream',
    description: 'Start or stop streaming to YouTube, TikTok, Twitch, etc.',
    category: 'Broadcast Output',
    icon: <Radio className="w-3.5 h-3.5 text-emerald-400" />,
  },
  {
    key: 'Ctrl + R',
    action: 'Toggle Local Recording',
    description: 'Start or stop ISO recording to WebM video files',
    category: 'Broadcast Output',
    icon: <Disc className="w-3.5 h-3.5 text-rose-400" />,
  },
  {
    key: 'Ctrl + Z',
    action: 'Undo Scene / Source Edit',
    description: 'Revert the last scene or source property change from history',
    category: 'Switcher & Transitions',
    icon: <Undo2 className="w-3.5 h-3.5 text-sky-400" />,
  },
  {
    key: 'Ctrl + Shift + Z',
    action: 'Redo Scene / Source Edit',
    description: 'Reapply a previously undone scene or source property change',
    category: 'Switcher & Transitions',
    icon: <Redo2 className="w-3.5 h-3.5 text-sky-400" />,
  },
  {
    key: '?',
    action: 'Shortcuts Cheatsheet',
    description: 'Toggle this hotkey reference modal at any time',
    category: 'Switcher & Transitions',
    icon: <Keyboard className="w-3.5 h-3.5 text-neutral-400" />,
  },
];

export const HotkeysHelpModal: React.FC<HotkeysHelpModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  const categories = ['Switcher & Transitions', 'Audio & Production', 'Broadcast Output'] as const;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200 select-none">
      <div className="w-full max-w-2xl bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="h-12 px-5 bg-neutral-950 border-b border-neutral-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Keyboard className="w-4 h-4 text-sky-400" />
            <div>
              <h3 className="text-xs font-bold text-neutral-100 uppercase tracking-wider">
                Broadcast Hotkeys & Keyboard Controller
              </h3>
              <p className="text-[10px] text-neutral-500 font-mono">
                Tactile keyboard triggers for live vision mixing & stream production
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1 rounded text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 overflow-y-auto max-h-[70vh]">
          {categories.map((cat) => (
            <div key={cat} className="space-y-2">
              <span className="text-[10px] font-mono font-bold text-neutral-400 uppercase tracking-wider px-1 block">
                {cat}
              </span>
              <div className="space-y-1.5">
                {SHORTCUTS.filter((s) => s.category === cat).map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between p-2 rounded-lg bg-neutral-950/70 border border-neutral-800/80 hover:border-neutral-700 transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 rounded bg-neutral-900 border border-neutral-800">
                        {item.icon}
                      </div>
                      <div>
                        <span className="text-xs font-semibold text-neutral-200 block">
                          {item.action}
                        </span>
                        <span className="text-[10px] text-neutral-500 block">
                          {item.description}
                        </span>
                      </div>
                    </div>

                    <kbd className="px-2.5 py-1 rounded bg-neutral-900 border border-neutral-700 text-sky-300 font-mono text-xs font-bold shadow-xs">
                      {item.key}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="h-10 px-5 bg-neutral-950 border-t border-neutral-800 flex items-center justify-between text-[11px] font-mono text-neutral-500 shrink-0">
          <span>Shortcuts are active when not typing in text fields</span>
          <button
            onClick={onClose}
            className="px-3 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-bold text-xs transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
