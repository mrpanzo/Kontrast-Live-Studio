/**
 * AutomationsPanel Component - Kontrast Live Studio
 * If-This-Then-That rule builder and live trigger engine interface for scenes, audio, lower thirds, and recording.
 */

import React from 'react';
import {
  Workflow,
  Plus,
  Play,
  Trash2,
  Power,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import {
  AudioChannel,
  AutomationActionType,
  AutomationExecutionLog,
  AutomationTriggerType,
  LowerThirdItem,
  StudioAutomationRule,
  StudioScene,
} from '../../types';
import { RangeSlider } from '../common/RangeSlider';

interface AutomationsPanelProps {
  rules: StudioAutomationRule[];
  executionLogs: AutomationExecutionLog[];
  scenes: StudioScene[];
  audioChannels: AudioChannel[];
  lowerThirds: LowerThirdItem[];
  onAddRule: (rule: StudioAutomationRule) => void;
  onUpdateRule: (rule: StudioAutomationRule) => void;
  onDeleteRule: (ruleId: string) => void;
  onTestRule: (ruleId: string) => void;
  onClearLogs: () => void;
}

const TRIGGER_OPTIONS: { value: AutomationTriggerType; label: string }[] = [
  { value: 'audio_above_threshold', label: 'Audio Input Detected (> Threshold)' },
  { value: 'audio_below_threshold', label: 'Audio Silence Detected (< Threshold)' },
  { value: 'scene_activated', label: 'Scene Switched to Program' },
  { value: 'stream_started', label: 'Live Stream Started' },
  { value: 'stream_stopped', label: 'Live Stream Stopped' },
  { value: 'recording_started', label: 'Recording Started' },
];

const ACTION_OPTIONS: { value: AutomationActionType; label: string }[] = [
  { value: 'switch_scene', label: 'Switch Program Scene' },
  { value: 'toggle_audio_mute', label: 'Set Audio Channel Mute' },
  { value: 'show_lower_third', label: 'Show Lower Third (ON-AIR)' },
  { value: 'hide_lower_third', label: 'Hide Active Lower Third' },
  { value: 'start_recording', label: 'Start Dual ISO Recording' },
  { value: 'stop_recording', label: 'Stop Dual ISO Recording' },
  { value: 'play_test_tone', label: 'Play Cue Chime' },
];

export const AutomationsPanel: React.FC<AutomationsPanelProps> = ({
  rules,
  executionLogs,
  scenes,
  audioChannels,
  lowerThirds,
  onAddRule,
  onUpdateRule,
  onDeleteRule,
  onTestRule,
  onClearLogs,
}) => {
  const defaultMic =
    audioChannels.find((c) => c.type === 'mic') || audioChannels[0];
  const defaultScene = scenes[0];
  const secondaryScene = scenes[1] || scenes[0];
  const defaultLt = lowerThirds[0];

  const activeCount = rules.filter((r) => r.enabled).length;

  const createPresetRule = (preset: 'mic_scene' | 'live_lt' | 'silence_wide') => {
    const id = `auto_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    if (preset === 'mic_scene') {
      onAddRule({
        id,
        name: `If ${defaultMic?.name || 'Mic 1'} speaks, switch to ${defaultScene?.name || 'Scene 1'}`,
        enabled: true,
        triggerType: 'audio_above_threshold',
        triggerChannelId: defaultMic?.id,
        triggerThresholdDb: -24,
        cooldownMs: 3000,
        actionType: 'switch_scene',
        actionSceneId: defaultScene?.id,
        triggerCount: 0,
      });
    } else if (preset === 'live_lt') {
      onAddRule({
        id,
        name: 'On Live Stream Start, trigger Presenter Lower Third',
        enabled: true,
        triggerType: 'stream_started',
        cooldownMs: 5000,
        actionType: 'show_lower_third',
        actionLowerThirdId: defaultLt?.id,
        triggerCount: 0,
      });
    } else {
      onAddRule({
        id,
        name: `If ${defaultMic?.name || 'Mic 1'} is quiet, cut to ${secondaryScene?.name || 'Wide Scene'}`,
        enabled: true,
        triggerType: 'audio_below_threshold',
        triggerChannelId: defaultMic?.id,
        triggerThresholdDb: -48,
        cooldownMs: 5000,
        actionType: 'switch_scene',
        actionSceneId: secondaryScene?.id,
        triggerCount: 0,
      });
    }
  };

  const handleCreateBlank = () => {
    onAddRule({
      id: `auto_${Date.now()}`,
      name: `Automation Rule #${rules.length + 1}`,
      enabled: false,
      triggerType: 'audio_above_threshold',
      triggerChannelId: defaultMic?.id,
      triggerThresholdDb: -24,
      cooldownMs: 3000,
      actionType: 'switch_scene',
      actionSceneId: defaultScene?.id,
      actionChannelId: defaultMic?.id,
      actionMuteState: false,
      actionLowerThirdId: defaultLt?.id,
      triggerCount: 0,
    });
  };

  const getChannelPeakDb = (channelId?: string): number | null => {
    if (!channelId) return null;
    const ch = audioChannels.find((c) => c.id === channelId);
    if (!ch) return null;
    return ch.peakLevel > 0.0001 ? 20 * Math.log10(ch.peakLevel) : -60;
  };

  return (
    <div className="space-y-4">
      {/* Header & Quick Presets */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider flex items-center gap-2">
            <Workflow className="w-3.5 h-3.5 text-sky-400" />
            <span>Studio Automations (If-This-Then-That)</span>
            <span className="text-[11px] font-mono tabular-nums text-slate-400 font-normal normal-case">
              · {activeCount}/{rules.length} active
            </span>
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Automatically switch scenes, toggle audio channels, or trigger graphics from live studio events.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => createPresetRule('mic_scene')}
            className="px-2.5 py-1 rounded bg-[#080a0f] hover:bg-[#151b26] border border-neutral-800 text-[11px] text-slate-300 whitespace-nowrap transition-colors"
            title="Add preset: Mic Audio Detected -> Switch Scene"
          >
            + Mic -&gt; Scene
          </button>
          <button
            onClick={() => createPresetRule('live_lt')}
            className="px-2.5 py-1 rounded bg-[#080a0f] hover:bg-[#151b26] border border-neutral-800 text-[11px] text-slate-300 whitespace-nowrap transition-colors"
            title="Add preset: Stream Started -> Show Lower Third"
          >
            + Live -&gt; Lower Third
          </button>
          <button
            onClick={() => createPresetRule('silence_wide')}
            className="px-2.5 py-1 rounded bg-[#080a0f] hover:bg-[#151b26] border border-neutral-800 text-[11px] text-slate-300 whitespace-nowrap transition-colors"
            title="Add preset: Audio Silence -> Switch Scene"
          >
            + Silence -&gt; Scene
          </button>
          <button
            onClick={handleCreateBlank}
            className="flex items-center gap-1.5 px-3 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold whitespace-nowrap transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Rule</span>
          </button>
        </div>
      </div>

      {/* Rules List */}
      <div className="bg-[#0b0e14] border border-neutral-800/80 rounded-lg divide-y divide-neutral-800/80 overflow-hidden">
        {rules.length === 0 ? (
          <div className="p-6 text-center space-y-2">
            <Workflow className="w-6 h-6 text-slate-600 mx-auto" />
            <p className="text-xs text-slate-300 font-medium">No automation rules configured</p>
            <p className="text-[11px] text-slate-500">
              Create a rule or load a quick preset above to automate scene switching and studio cues.
            </p>
          </div>
        ) : (
          rules.map((rule, idx) => {
            const isAudioTrigger =
              rule.triggerType === 'audio_above_threshold' ||
              rule.triggerType === 'audio_below_threshold';
            const liveDb = isAudioTrigger ? getChannelPeakDb(rule.triggerChannelId) : null;
            const thresholdDb = rule.triggerThresholdDb ?? -24;
            const isTriggerMetNow =
              liveDb !== null &&
              (rule.triggerType === 'audio_above_threshold'
                ? liveDb >= thresholdDb
                : liveDb <= thresholdDb);

            return (
              <div
                key={rule.id}
                className={`p-3 space-y-2.5 transition-colors ${
                  rule.enabled ? 'bg-[#0b0e14]' : 'bg-[#080a0f] opacity-75'
                }`}
              >
                {/* Top Row: Index, Name, Stats, Enable / Test / Delete */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className="text-[10px] font-mono tabular-nums text-slate-500 w-5 shrink-0">
                      #{String(idx + 1).padStart(2, '0')}
                    </span>
                    <input
                      type="text"
                      value={rule.name}
                      onChange={(e) => onUpdateRule({ ...rule, name: e.target.value })}
                      className="flex-1 min-w-0 bg-transparent border-b border-transparent hover:border-neutral-800 focus:border-sky-500 text-xs font-semibold text-slate-100 outline-none py-0.5"
                      placeholder="Rule name..."
                    />
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-mono tabular-nums text-slate-500 hidden sm:inline">
                      Fired {rule.triggerCount || 0}x
                    </span>

                    <button
                      onClick={() => onTestRule(rule.id)}
                      className="flex items-center gap-1 px-2 py-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-[11px] font-medium text-slate-300 hover:text-sky-300 whitespace-nowrap transition-colors"
                      title="Execute THEN action immediately to test rule"
                    >
                      <Play className="w-3 h-3 text-sky-400" />
                      <span>Test</span>
                    </button>

                    <button
                      onClick={() => onUpdateRule({ ...rule, enabled: !rule.enabled })}
                      className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-mono font-semibold border whitespace-nowrap transition-colors ${
                        rule.enabled
                          ? 'bg-sky-950/80 border-sky-500/70 text-sky-300'
                          : 'bg-[#151b26] border-neutral-800 text-slate-500 hover:text-slate-300'
                      }`}
                      title={rule.enabled ? 'Disable automation rule' : 'Enable automation rule'}
                    >
                      <Power className="w-3 h-3" />
                      <span>{rule.enabled ? 'ON' : 'OFF'}</span>
                    </button>

                    <button
                      onClick={() => onDeleteRule(rule.id)}
                      className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-slate-800 transition-colors"
                      title="Delete rule"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* IF -> THEN Rule Builder Row */}
                <div className="grid grid-cols-1 lg:grid-cols-11 gap-2 items-start text-xs">
                  {/* IF (Trigger Block) */}
                  <div className="lg:col-span-5 bg-[#080a0f] border border-neutral-800/80 rounded-lg p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-400">
                        IF (Trigger)
                      </span>
                      {liveDb !== null && (
                        <span
                          className={`text-[10px] font-mono tabular-nums ${
                            isTriggerMetNow ? 'text-emerald-400 font-semibold' : 'text-slate-400'
                          }`}
                        >
                          Live: {liveDb > -59.5 ? `${liveDb.toFixed(1)} dB` : '-INF'}
                        </span>
                      )}
                    </div>

                    <select
                      value={rule.triggerType}
                      onChange={(e) => {
                        const triggerType = e.target.value as AutomationTriggerType;
                        onUpdateRule({
                          ...rule,
                          triggerType,
                          triggerChannelId: rule.triggerChannelId || defaultMic?.id,
                          triggerSceneId: rule.triggerSceneId || defaultScene?.id,
                          triggerThresholdDb: rule.triggerThresholdDb ?? -24,
                        });
                      }}
                      className="w-full bg-[#0e1219] border border-neutral-800 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                    >
                      {TRIGGER_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    {isAudioTrigger && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={rule.triggerChannelId || defaultMic?.id || ''}
                          onChange={(e) =>
                            onUpdateRule({ ...rule, triggerChannelId: e.target.value })
                          }
                          className="bg-[#0e1219] border border-neutral-800 rounded px-2 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-sky-500"
                        >
                          {audioChannels.map((ch) => (
                            <option key={ch.id} value={ch.id}>
                              {ch.name}
                            </option>
                          ))}
                        </select>

                        <div className="flex items-center gap-2 bg-[#0e1219] border border-neutral-800 rounded px-2 py-1">
                          <span className="text-[10px] font-mono text-slate-500">THR</span>
                          <RangeSlider
                            min={-60}
                            max={-3}
                            step={1}
                            value={thresholdDb}
                            onChange={(e) =>
                              onUpdateRule({
                                ...rule,
                                triggerThresholdDb: parseFloat(e.target.value),
                              })
                            }
                            onReset={() =>
                              onUpdateRule({
                                ...rule,
                                triggerThresholdDb: -32,
                              })
                            }
                            className="flex-1 h-1 cursor-pointer"
                            title="Audio Trigger Threshold (Double-click to reset -32 dB)"
                          />
                          <span className="text-[10px] font-mono tabular-nums text-sky-300 w-10 text-right">
                            {thresholdDb}dB
                          </span>
                        </div>
                      </div>
                    )}

                    {rule.triggerType === 'scene_activated' && (
                      <select
                        value={rule.triggerSceneId || defaultScene?.id || ''}
                        onChange={(e) =>
                          onUpdateRule({ ...rule, triggerSceneId: e.target.value })
                        }
                        className="w-full bg-[#0e1219] border border-neutral-800 rounded px-2 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-sky-500"
                      >
                        {scenes.map((sc) => (
                          <option key={sc.id} value={sc.id}>
                            Scene: {sc.name}
                          </option>
                        ))}
                      </select>
                    )}

                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400 pt-0.5">
                      <span>Cooldown</span>
                      <div className="flex items-center gap-2">
                        <RangeSlider
                          min={1000}
                          max={30000}
                          step={500}
                          value={rule.cooldownMs}
                          onChange={(e) =>
                            onUpdateRule({ ...rule, cooldownMs: parseInt(e.target.value, 10) })
                          }
                          onReset={() =>
                            onUpdateRule({ ...rule, cooldownMs: 5000 })
                          }
                          className="w-24 h-1 accent-slate-400 cursor-pointer"
                          title="Rule Cooldown (Double-click to reset 5.0s)"
                        />
                        <span className="tabular-nums text-slate-200 w-9 text-right">
                          {(rule.cooldownMs / 1000).toFixed(1)}s
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Arrow */}
                  <div className="hidden lg:flex lg:col-span-1 items-center justify-center pt-8">
                    <ArrowRight className="w-4 h-4 text-slate-500" />
                  </div>

                  {/* THEN (Action Block) */}
                  <div className="lg:col-span-5 bg-[#080a0f] border border-neutral-800/80 rounded-lg p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400">
                        THEN (Action)
                      </span>
                    </div>

                    <select
                      value={rule.actionType}
                      onChange={(e) => {
                        const actionType = e.target.value as AutomationActionType;
                        onUpdateRule({
                          ...rule,
                          actionType,
                          actionSceneId: rule.actionSceneId || defaultScene?.id,
                          actionChannelId: rule.actionChannelId || defaultMic?.id,
                          actionLowerThirdId: rule.actionLowerThirdId || defaultLt?.id,
                        });
                      }}
                      className="w-full bg-[#0e1219] border border-neutral-800 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                    >
                      {ACTION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    {rule.actionType === 'switch_scene' && (
                      <select
                        value={rule.actionSceneId || defaultScene?.id || ''}
                        onChange={(e) =>
                          onUpdateRule({ ...rule, actionSceneId: e.target.value })
                        }
                        className="w-full bg-[#0e1219] border border-neutral-800 rounded px-2 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-sky-500"
                      >
                        {scenes.map((sc) => (
                          <option key={sc.id} value={sc.id}>
                            Target Scene: {sc.name}
                          </option>
                        ))}
                      </select>
                    )}

                    {rule.actionType === 'toggle_audio_mute' && (
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={rule.actionChannelId || defaultMic?.id || ''}
                          onChange={(e) =>
                            onUpdateRule({ ...rule, actionChannelId: e.target.value })
                          }
                          className="bg-[#0e1219] border border-neutral-800 rounded px-2 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-sky-500"
                        >
                          {audioChannels.map((ch) => (
                            <option key={ch.id} value={ch.id}>
                              {ch.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={rule.actionMuteState ? 'mute' : 'unmute'}
                          onChange={(e) =>
                            onUpdateRule({ ...rule, actionMuteState: e.target.value === 'mute' })
                          }
                          className="bg-[#0e1219] border border-neutral-800 rounded px-2 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-sky-500"
                        >
                          <option value="unmute">Unmute Channel</option>
                          <option value="mute">Mute Channel</option>
                        </select>
                      </div>
                    )}

                    {rule.actionType === 'show_lower_third' && (
                      <select
                        value={rule.actionLowerThirdId || defaultLt?.id || ''}
                        onChange={(e) =>
                          onUpdateRule({ ...rule, actionLowerThirdId: e.target.value })
                        }
                        className="w-full bg-[#0e1219] border border-neutral-800 rounded px-2 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-sky-500"
                      >
                        {lowerThirds.map((lt) => (
                          <option key={lt.id} value={lt.id}>
                            Lower Third: {lt.name} ({lt.title})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Recent Execution Log */}
      <div className="bg-[#0b0e14] border border-neutral-800/80 rounded-lg overflow-hidden">
        <div className="px-3 py-2 border-b border-neutral-800/80 flex items-center justify-between">
          <span className="text-[11px] font-semibold text-slate-300">
            Recent Automation Triggers
          </span>
          {executionLogs.length > 0 && (
            <button
              onClick={onClearLogs}
              className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
        </div>
        {executionLogs.length === 0 ? (
          <div className="px-3 py-3 text-[11px] text-slate-500">
            No triggers executed yet. Enable a rule or click Test to verify automation actions.
          </div>
        ) : (
          <div className="divide-y divide-neutral-800/70 max-h-36 overflow-y-auto">
            {executionLogs.map((log) => (
              <div
                key={log.id}
                className="px-3 py-1.5 flex items-center justify-between gap-3 text-[11px]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono tabular-nums text-slate-500 shrink-0">
                    {log.timestamp}
                  </span>
                  <span className="font-semibold text-sky-300 truncate">{log.ruleName}</span>
                </div>
                <span className="text-slate-400 truncate shrink-0 max-w-[45%]">
                  {log.summary}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
