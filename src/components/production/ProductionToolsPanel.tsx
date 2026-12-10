/**
 * ProductionToolsPanel Component - Kontrast Live Studio
 * On-Screen Telestrator, Broadcast Lower Thirds System, Studio Clocks & Timers,
 * Stream Chat Highlights, Scoreboard, Soundboard, and Automations.
 */

import React, { useState, useEffect } from 'react';
import {
  PenTool,
  Clock,
  Plus,
  Trash2,
  Eye,
  Radio,
  ArrowRight,
  Circle,
  Square,
  Highlighter,
  Trophy,
  Workflow,
  Play,
  Pause,
  RotateCcw,
  Scissors,
} from 'lucide-react';
import {
  LowerThirdItem,
  StudioTimerConfig,
  TelestratorDrawing,
  TelestratorTool,
  ChatComment,
  StudioAutomationRule,
  AutomationExecutionLog,
  StudioScene,
  AudioChannel,
  TransitionEffectConfig,
} from '../../types';
import { BroadcastGraphicsPanel } from './BroadcastGraphicsPanel';
import { SoundboardPanel } from './SoundboardPanel';
import { AutomationsPanel } from './AutomationsPanel';
import { StingerStudioPanel } from './StingerStudioPanel';
import { RangeSlider } from '../common/RangeSlider';

interface ProductionToolsPanelProps {
  lowerThirds: LowerThirdItem[];
  activeLowerThirdId: string | null;
  onToggleLowerThirdOnAir: (id: string) => void;
  onUpdateLowerThird: (item: LowerThirdItem) => void;
  onCreateLowerThird: () => void;
  onDeleteLowerThird: (id: string) => void;

  telestratorTool: TelestratorTool;
  onUpdateTelestratorTool: (tool: Partial<TelestratorTool>) => void;
  drawings: TelestratorDrawing[];
  onClearDrawings: () => void;
  onUndoDrawing: () => void;

  chatComments: ChatComment[];
  onToggleHighlightComment: (id: string) => void;
  onAddComment: (comment: Omit<ChatComment, 'id' | 'timestamp' | 'isHighlighted'>) => void;

  automationRules?: StudioAutomationRule[];
  automationLogs?: AutomationExecutionLog[];
  scenes?: StudioScene[];
  audioChannels?: AudioChannel[];
  onAddAutomationRule?: (rule: StudioAutomationRule) => void;
  onUpdateAutomationRule?: (rule: StudioAutomationRule) => void;
  onDeleteAutomationRule?: (ruleId: string) => void;
  onTestAutomationRule?: (ruleId: string) => void;
  onClearAutomationLogs?: () => void;

  transitionConfig?: TransitionEffectConfig;
  onUpdateTransitionConfig?: (config: TransitionEffectConfig) => void;
  onTriggerStingerTransition?: (config: TransitionEffectConfig) => void;
}

export const ProductionToolsPanel: React.FC<ProductionToolsPanelProps> = ({
  lowerThirds,
  onToggleLowerThirdOnAir,
  onUpdateLowerThird,
  onCreateLowerThird,
  onDeleteLowerThird,
  telestratorTool,
  onUpdateTelestratorTool,
  drawings,
  onClearDrawings,
  onUndoDrawing,
  chatComments,
  onToggleHighlightComment,
  onAddComment,
  automationRules = [],
  automationLogs = [],
  scenes = [],
  audioChannels = [],
  onAddAutomationRule,
  onUpdateAutomationRule,
  onDeleteAutomationRule,
  onTestAutomationRule,
  onClearAutomationLogs,
  transitionConfig,
  onUpdateTransitionConfig,
  onTriggerStingerTransition,
}) => {
  const [subTab, setSubTab] = useState<
    | 'lower_thirds'
    | 'stinger'
    | 'scoreboard'
    | 'soundboard'
    | 'automations'
    | 'telestrator'
    | 'timers'
    | 'chat'
  >('lower_thirds');

  const [timerConfig, setTimerConfig] = useState<StudioTimerConfig>({
    type: 'countdown',
    format: 'mmss',
    title: 'SEGMENT COUNTDOWN',
    countdownMinutes: 5,
    countdownSeconds: 0,
    currentValueSeconds: 300,
    isRunning: false,
    showMilliseconds: false,
    textColor: '#ffffff',
    bgColor: '#0f172a',
  });

  const [currentTimeStr, setCurrentTimeStr] = useState<string>('');
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTimeStr(now.toLocaleTimeString('en-GB'));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!timerConfig.isRunning) return;
    const interval = setInterval(() => {
      setTimerConfig((prev) => {
        if (prev.type === 'countdown') {
          if (prev.currentValueSeconds <= 1) {
            return { ...prev, currentValueSeconds: 0, isRunning: false };
          }
          return { ...prev, currentValueSeconds: prev.currentValueSeconds - 1 };
        } else {
          return { ...prev, currentValueSeconds: prev.currentValueSeconds + 1 };
        }
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [timerConfig.isRunning, timerConfig.type]);

  const formatTimerDisplay = (totalSec: number) => {
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const [newChatUser, setNewChatUser] = useState('');
  const [newChatText, setNewChatText] = useState('');

  const tabBtnCls = (active: boolean) =>
    `px-2.5 py-1 rounded text-[11px] font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap ${
      active
        ? 'bg-[#151b26] text-sky-300 border border-sky-500/40'
        : 'text-slate-400 hover:text-slate-200 border border-transparent'
    }`;

  return (
    <div className="flex-1 flex flex-col bg-[#0e1219] min-h-0 select-none">
      {/* Unified Sub-nav Tabs */}
      <div className="h-9 px-3 bg-[#0b0e14] border-b border-neutral-800/80 flex items-center justify-between shrink-0 overflow-x-auto">
        <div className="flex items-center gap-1">
          <button onClick={() => setSubTab('lower_thirds')} className={tabBtnCls(subTab === 'lower_thirds')}>
            <span>Lower Thirds</span>
          </button>
          <button onClick={() => setSubTab('stinger')} className={tabBtnCls(subTab === 'stinger')}>
            <Scissors className="w-3 h-3 text-sky-400" />
            <span>Stinger</span>
          </button>
          <button onClick={() => setSubTab('scoreboard')} className={tabBtnCls(subTab === 'scoreboard')}>
            <Trophy className="w-3 h-3" />
            <span>Scoreboard & Ticker</span>
          </button>
          <button onClick={() => setSubTab('soundboard')} className={tabBtnCls(subTab === 'soundboard')}>
            <Radio className="w-3 h-3" />
            <span>Soundboard</span>
          </button>
          <button onClick={() => setSubTab('automations')} className={tabBtnCls(subTab === 'automations')}>
            <Workflow className="w-3 h-3" />
            <span>
              Automations
              {automationRules.some((r) => r.enabled)
                ? ` (${automationRules.filter((r) => r.enabled).length})`
                : ''}
            </span>
          </button>
          <button onClick={() => setSubTab('telestrator')} className={tabBtnCls(subTab === 'telestrator')}>
            <span>Telestrator ({drawings.length})</span>
          </button>
          <button onClick={() => setSubTab('timers')} className={tabBtnCls(subTab === 'timers')}>
            <span>Timers & Clock</span>
          </button>
          <button onClick={() => setSubTab('chat')} className={tabBtnCls(subTab === 'chat')}>
            <span>Stream Chat</span>
          </button>
        </div>
      </div>

      {/* Sub-panel Content */}
      <div className="flex-1 overflow-y-auto p-3.5 min-h-0">
        {subTab === 'stinger' && transitionConfig && onUpdateTransitionConfig && (
          <StingerStudioPanel
            transitionConfig={transitionConfig}
            onUpdateTransitionConfig={onUpdateTransitionConfig}
            onTriggerStingerTransition={onTriggerStingerTransition}
          />
        )}

        {subTab === 'scoreboard' && <BroadcastGraphicsPanel />}

        {subTab === 'soundboard' && <SoundboardPanel />}

        {subTab === 'automations' && (
          <AutomationsPanel
            rules={automationRules}
            executionLogs={automationLogs}
            scenes={scenes}
            audioChannels={audioChannels}
            lowerThirds={lowerThirds}
            onAddRule={(rule) => onAddAutomationRule?.(rule)}
            onUpdateRule={(rule) => onUpdateAutomationRule?.(rule)}
            onDeleteRule={(id) => onDeleteAutomationRule?.(id)}
            onTestRule={(id) => onTestAutomationRule?.(id)}
            onClearLogs={() => onClearAutomationLogs?.()}
          />
        )}

        {/* LOWER THIRDS */}
        {subTab === 'lower_thirds' && (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
                  Broadcast Lower Thirds
                </h4>
                <p className="text-[11px] text-slate-500">
                  Push animated presenter graphics synchronously to 16:9 and 9:16 feeds.
                </p>
              </div>

              <button
                onClick={onCreateLowerThird}
                className="flex items-center gap-1.5 px-3 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Lower Third</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {lowerThirds.map((lt) => {
                const isOnAir = lt.isActive;

                return (
                  <div
                    key={lt.id}
                    className={`p-3 rounded-lg border transition-colors ${
                      isOnAir
                        ? 'bg-[#0b0e14] border-sky-500/70'
                        : 'bg-[#0b0e14] border-neutral-800/80 hover:border-neutral-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-mono uppercase text-sky-400 font-semibold">
                        {lt.template.replace('_', ' ')}
                      </span>
                      <button
                        onClick={() => onDeleteLowerThird(lt.id)}
                        className="text-slate-500 hover:text-rose-400 p-1 rounded hover:bg-slate-800"
                        title="Delete"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="p-2.5 rounded border border-neutral-800 bg-[#080a0f] mb-2.5 relative overflow-hidden">
                      <div
                        className="absolute left-0 top-0 bottom-0 w-1"
                        style={{ backgroundColor: lt.primaryColor }}
                      />
                      <p className="text-sm font-bold text-white pl-2 truncate">{lt.title}</p>
                      <p className="text-xs text-slate-400 pl-2 truncate">
                        {lt.role} {lt.company ? `· ${lt.company}` : ''}
                      </p>
                      {lt.subtitle && (
                        <p
                          className="text-[10px] font-mono font-semibold pl-2 mt-1 truncate"
                          style={{ color: lt.secondaryColor }}
                        >
                          {lt.subtitle}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5 text-xs mb-2.5">
                      <input
                        type="text"
                        value={lt.title}
                        onChange={(e) => onUpdateLowerThird({ ...lt, title: e.target.value })}
                        placeholder="Presenter Name"
                        className="w-full bg-[#080a0f] border border-neutral-800 rounded px-2 py-1 text-slate-200 outline-none focus:border-sky-500"
                      />
                      <input
                        type="text"
                        value={lt.role}
                        onChange={(e) => onUpdateLowerThird({ ...lt, role: e.target.value })}
                        placeholder="Role / Title"
                        className="w-full bg-[#080a0f] border border-neutral-800 rounded px-2 py-1 text-slate-200 outline-none focus:border-sky-500"
                      />
                      <input
                        type="text"
                        value={lt.company}
                        onChange={(e) => onUpdateLowerThird({ ...lt, company: e.target.value })}
                        placeholder="Company / Organization"
                        className="w-full bg-[#080a0f] border border-neutral-800 rounded px-2 py-1 text-slate-200 outline-none focus:border-sky-500"
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs mb-2.5 font-mono">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-slate-500">Color</span>
                        <input
                          type="color"
                          value={lt.primaryColor}
                          onChange={(e) => onUpdateLowerThird({ ...lt, primaryColor: e.target.value })}
                          className="w-5 h-5 rounded border border-neutral-700 bg-transparent cursor-pointer"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-slate-500">Auto-hide</span>
                        <input
                          type="number"
                          min={0}
                          max={60}
                          value={lt.autoHideSeconds}
                          onChange={(e) =>
                            onUpdateLowerThird({ ...lt, autoHideSeconds: Number(e.target.value) })
                          }
                          className="w-12 bg-[#080a0f] border border-neutral-800 rounded px-1.5 py-0.5 text-slate-200 text-center tabular-nums"
                        />
                        <span className="text-[10px] text-slate-500">s</span>
                      </div>
                    </div>

                    <button
                      onClick={() => onToggleLowerThirdOnAir(lt.id)}
                      className={`w-full py-1.5 rounded font-semibold text-xs uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5 border ${
                        isOnAir
                          ? 'bg-rose-600 hover:bg-rose-500 border-rose-500 text-white'
                          : 'bg-[#151b26] hover:bg-slate-800 border-neutral-700/80 text-slate-200'
                      }`}
                    >
                      <Radio className="w-3.5 h-3.5" />
                      <span>{isOnAir ? 'On-Air (Active)' : 'Take On-Air'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TELESTRATOR */}
        {subTab === 'telestrator' && (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
                  Live Screen Telestrator
                </h4>
                <p className="text-[11px] text-slate-500">
                  Draw arrows, highlights, and callout boxes synchronously on 16:9 and 9:16 feeds.
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={onUndoDrawing}
                  disabled={drawings.length === 0}
                  className="px-2.5 py-1 rounded bg-[#151b26] hover:bg-slate-800 disabled:opacity-40 text-slate-300 text-xs border border-neutral-700/80"
                >
                  Undo
                </button>
                <button
                  onClick={onClearDrawings}
                  disabled={drawings.length === 0}
                  className="px-3 py-1 rounded bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 disabled:opacity-40 text-rose-300 text-xs font-semibold"
                >
                  Clear All
                </button>
              </div>
            </div>

            <div className="bg-[#0b0e14] p-3.5 rounded-lg border border-neutral-800/80 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 bg-[#080a0f] p-1 rounded border border-neutral-800">
                <button
                  onClick={() => onUpdateTelestratorTool({ type: 'pen' })}
                  className={`px-2.5 py-1.5 rounded text-xs flex items-center gap-1.5 font-medium ${
                    telestratorTool.type === 'pen'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <PenTool className="w-3.5 h-3.5" />
                  <span>Pen</span>
                </button>
                <button
                  onClick={() => onUpdateTelestratorTool({ type: 'highlighter' })}
                  className={`px-2.5 py-1.5 rounded text-xs flex items-center gap-1.5 font-medium ${
                    telestratorTool.type === 'highlighter'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Highlighter className="w-3.5 h-3.5" />
                  <span>Highlighter</span>
                </button>
                <button
                  onClick={() => onUpdateTelestratorTool({ type: 'arrow' })}
                  className={`px-2.5 py-1.5 rounded text-xs flex items-center gap-1.5 font-medium ${
                    telestratorTool.type === 'arrow'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>Arrow</span>
                </button>
                <button
                  onClick={() => onUpdateTelestratorTool({ type: 'circle' })}
                  className={`px-2.5 py-1.5 rounded text-xs flex items-center gap-1.5 font-medium ${
                    telestratorTool.type === 'circle'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Circle className="w-3.5 h-3.5" />
                  <span>Circle</span>
                </button>
                <button
                  onClick={() => onUpdateTelestratorTool({ type: 'rect' })}
                  className={`px-2.5 py-1.5 rounded text-xs flex items-center gap-1.5 font-medium ${
                    telestratorTool.type === 'rect'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Box</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">Color</span>
                {['#38bdf8', '#ef4444', '#10b981', '#a855f7', '#f8fafc', '#94a3b8'].map((c) => (
                  <button
                    key={c}
                    onClick={() => onUpdateTelestratorTool({ color: c })}
                    className={`w-5 h-5 rounded-full border-2 transition-transform ${
                      telestratorTool.color === c ? 'scale-115 border-white' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>

              <div className="flex items-center gap-2.5">
                <span className="text-xs text-slate-400">Thickness</span>
                <RangeSlider
                  min={2}
                  max={24}
                  value={telestratorTool.strokeWidth}
                  onChange={(e) => onUpdateTelestratorTool({ strokeWidth: Number(e.target.value) })}
                  onReset={() => onUpdateTelestratorTool({ strokeWidth: 4 })}
                  className="w-24 cursor-pointer"
                  title="Brush Thickness (Double-click to reset 4px)"
                />
                <span className="text-xs font-mono tabular-nums text-slate-300 w-8">
                  {telestratorTool.strokeWidth}px
                </span>
              </div>
            </div>
          </div>
        )}

        {/* TIMERS & CLOCKS */}
        {subTab === 'timers' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#0b0e14] p-4 rounded-lg border border-neutral-800/80 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Clock className="w-3.5 h-3.5 text-sky-400" />
                  <span className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
                    Master Studio Clock
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Synchronized studio master clock for broadcast timing.
                </p>
              </div>

              <div className="my-5 text-center">
                <div className="text-4xl font-mono font-bold tracking-wider text-sky-300 tabular-nums">
                  {currentTimeStr}
                </div>
                <p className="text-[11px] font-mono text-slate-500 mt-1.5">
                  RELÓGIO LOCAL DO SISTEMA (24H)
                </p>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-400 border-t border-neutral-800/80 pt-2.5 font-mono">
                <span>DATA: {new Date().toLocaleDateString('pt-BR')}</span>
                <span className="text-sky-400 font-semibold">HORA DO SISTEMA</span>
              </div>
            </div>

            <div className="bg-[#0b0e14] p-4 rounded-lg border border-neutral-800/80 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-sky-400" />
                    <span className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
                      Production Timer
                    </span>
                  </div>

                  <div className="flex items-center bg-[#080a0f] border border-neutral-800 rounded p-0.5 text-xs">
                    <button
                      onClick={() =>
                        setTimerConfig({
                          ...timerConfig,
                          type: 'countdown',
                          currentValueSeconds: timerConfig.countdownMinutes * 60,
                          isRunning: false,
                        })
                      }
                      className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                        timerConfig.type === 'countdown'
                          ? 'bg-[#151b26] text-sky-300'
                          : 'text-slate-400'
                      }`}
                    >
                      Countdown
                    </button>
                    <button
                      onClick={() =>
                        setTimerConfig({
                          ...timerConfig,
                          type: 'stopwatch',
                          currentValueSeconds: 0,
                          isRunning: false,
                        })
                      }
                      className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                        timerConfig.type === 'stopwatch'
                          ? 'bg-[#151b26] text-sky-300'
                          : 'text-slate-400'
                      }`}
                    >
                      Stopwatch
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500">
                  Live segment or interview countdown.
                </p>
              </div>

              <div className="my-4 text-center">
                <div
                  className={`text-4xl font-mono font-bold tracking-wider tabular-nums ${
                    timerConfig.currentValueSeconds <= 30 && timerConfig.type === 'countdown'
                      ? 'text-rose-400'
                      : 'text-sky-300'
                  }`}
                >
                  {formatTimerDisplay(timerConfig.currentValueSeconds)}
                </div>
                <p className="text-[11px] font-mono text-slate-400 mt-1.5">{timerConfig.title}</p>
              </div>

              <div className="flex items-center justify-between border-t border-neutral-800/80 pt-2.5">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() =>
                      setTimerConfig({ ...timerConfig, isRunning: !timerConfig.isRunning })
                    }
                    className={`px-3 py-1 rounded font-semibold text-xs flex items-center gap-1.5 transition-colors border ${
                      timerConfig.isRunning
                        ? 'bg-[#151b26] hover:bg-slate-800 border-neutral-700 text-slate-100'
                        : 'bg-sky-600 hover:bg-sky-500 border-sky-500 text-white'
                    }`}
                  >
                    {timerConfig.isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{timerConfig.isRunning ? 'Pause' : 'Start'}</span>
                  </button>

                  <button
                    onClick={() =>
                      setTimerConfig({
                        ...timerConfig,
                        currentValueSeconds:
                          timerConfig.type === 'countdown'
                            ? timerConfig.countdownMinutes * 60
                            : 0,
                        isRunning: false,
                      })
                    }
                    className="p-1.5 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-800 text-slate-300"
                    title="Reset Timer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>

                {timerConfig.type === 'countdown' && (
                  <div className="flex items-center gap-1.5 text-xs font-mono">
                    {[3, 5, 10, 15].map((mins) => (
                      <button
                        key={mins}
                        onClick={() =>
                          setTimerConfig({
                            ...timerConfig,
                            countdownMinutes: mins,
                            currentValueSeconds: mins * 60,
                            isRunning: false,
                          })
                        }
                        className="px-2 py-0.5 rounded bg-[#080a0f] border border-neutral-800 hover:border-neutral-700 text-slate-300"
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* CHAT & COMMENTS */}
        {subTab === 'chat' && (
          <div className="space-y-3.5">
            <div>
              <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
                Live Stream Chat Highlights
              </h4>
              <p className="text-[11px] text-slate-500">
                Highlight viewer comments onto the live stream as a broadcast callout card.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {chatComments.map((comment) => {
                const isHl = comment.isHighlighted;
                return (
                  <div
                    key={comment.id}
                    className={`p-3 rounded-lg border transition-colors ${
                      isHl
                        ? 'bg-[#0b0e14] border-sky-500/70'
                        : 'bg-[#0b0e14] border-neutral-800/80 hover:border-neutral-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-[#151b26] border border-neutral-700 flex items-center justify-center text-xs font-semibold text-sky-300">
                          {comment.user.charAt(0)}
                        </div>
                        <span className="text-xs font-semibold text-slate-200">{comment.user}</span>
                        <span className="text-[10px] font-mono uppercase text-slate-500">
                          {comment.platform}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono tabular-nums text-slate-500">
                        {comment.timestamp}
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 mb-2.5">{comment.message}</p>

                    <button
                      onClick={() => onToggleHighlightComment(comment.id)}
                      className={`w-full py-1.5 rounded text-xs font-semibold uppercase tracking-wider transition-colors border flex items-center justify-center gap-1.5 ${
                        isHl
                          ? 'bg-sky-600 hover:bg-sky-500 border-sky-500 text-white'
                          : 'bg-[#151b26] hover:bg-slate-800 border-neutral-700/80 text-slate-200'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{isHl ? 'Remove From Stream' : 'Show On Stream'}</span>
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="bg-[#0b0e14] p-2.5 rounded-lg border border-neutral-800/80 flex items-center gap-2 text-xs">
              <input
                type="text"
                placeholder="Viewer Name"
                value={newChatUser}
                onChange={(e) => setNewChatUser(e.target.value)}
                className="w-36 bg-[#080a0f] border border-neutral-800 rounded px-2.5 py-1.5 text-slate-200 outline-none focus:border-sky-500"
              />
              <input
                type="text"
                placeholder="Comment message..."
                value={newChatText}
                onChange={(e) => setNewChatText(e.target.value)}
                className="flex-1 bg-[#080a0f] border border-neutral-800 rounded px-2.5 py-1.5 text-slate-200 outline-none focus:border-sky-500"
              />
              <button
                onClick={() => {
                  if (newChatUser.trim() && newChatText.trim()) {
                    onAddComment({
                      user: newChatUser.trim(),
                      message: newChatText.trim(),
                      avatar: '',
                      platform: 'youtube',
                    });
                    setNewChatUser('');
                    setNewChatText('');
                  }
                }}
                className="px-4 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white font-semibold transition-colors"
              >
                Post
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
