/**
 * BroadcastGraphicsPanel Component - Kontrast Live Studio
 * Professional Live Graphics Engine:
 * - Sports Scoreboard (Placar Desportivo Dinâmico) with match clock & team controls
 * - Breaking News Ticker (Rodapé de Notícias com rolagem contínua)
 * - Instant Replay Slow-Mo Indicator
 */

import React, { useState, useEffect } from 'react';
import {
  Trophy,
  Play,
  Pause,
  RotateCcw,
  Plus,
  Trash2,
  Tv,
  Radio,
  Clock,
  Sparkles,
  Zap,
  Check,
  Video,
  ListPlus,
} from 'lucide-react';
import { SportsScoreboard, NewsTickerConfig, ReplayState } from '../../types';
import { broadcastCompositor } from '../../engine/compositor';
import { RangeSlider } from '../common/RangeSlider';

interface BroadcastGraphicsPanelProps {
  className?: string;
}

const DEFAULT_SCOREBOARD: SportsScoreboard = {
  enabled: false,
  sport: 'soccer',
  teamA: {
    name: 'Time A',
    shortName: 'TMA',
    score: 0,
    color: '#ef4444',
  },
  teamB: {
    name: 'Time B',
    shortName: 'TMB',
    score: 0,
    color: '#10b981',
  },
  period: '1º TEMPO',
  matchMinutes: 0,
  matchSeconds: 0,
  isClockRunning: false,
  style: 'champions_broadcast',
};

const DEFAULT_TICKER: NewsTickerConfig = {
  enabled: false,
  badgeText: 'AO VIVO',
  badgeColor: '#dc2626',
  items: [],
  speed: 90,
  textColor: '#f8fafc',
  bgColor: 'rgba(9, 13, 22, 0.95)',
};

export const BroadcastGraphicsPanel: React.FC<BroadcastGraphicsPanelProps> = ({
  className = '',
}) => {
  const [activeTab, setActiveTab] = useState<'scoreboard' | 'ticker' | 'replay'>('scoreboard');

  // Scoreboard State
  const [scoreboard, setScoreboard] = useState<SportsScoreboard>(() => {
    return broadcastCompositor.getScoreboard() || DEFAULT_SCOREBOARD;
  });

  // News Ticker State
  const [ticker, setTicker] = useState<NewsTickerConfig>(() => {
    return broadcastCompositor.getNewsTicker() || DEFAULT_TICKER;
  });
  const [newHeadline, setNewHeadline] = useState<string>('');

  // Replay State
  const [replay, setReplay] = useState<ReplayState>(() => {
    return broadcastCompositor.getReplayState() || { isActive: false, speed: 0.5, label: 'REPLAY' };
  });

  // Sync with Compositor
  useEffect(() => {
    broadcastCompositor.setScoreboard(scoreboard);
  }, [scoreboard]);

  useEffect(() => {
    broadcastCompositor.setNewsTicker(ticker);
  }, [ticker]);

  useEffect(() => {
    broadcastCompositor.setReplayState(replay);
  }, [replay]);

  // Match clock tick
  useEffect(() => {
    if (!scoreboard.enabled || !scoreboard.isClockRunning) return;
    const interval = setInterval(() => {
      setScoreboard((prev) => {
        let sec = prev.matchSeconds + 1;
        let min = prev.matchMinutes;
        if (sec >= 60) {
          sec = 0;
          min += 1;
        }
        return {
          ...prev,
          matchMinutes: min,
          matchSeconds: sec,
        };
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [scoreboard.enabled, scoreboard.isClockRunning]);

  // Scoreboard Handlers
  const handleScoreChange = (team: 'A' | 'B', delta: number) => {
    setScoreboard((prev) => {
      const targetTeam = team === 'A' ? 'teamA' : 'teamB';
      const curScore = prev[targetTeam].score;
      return {
        ...prev,
        [targetTeam]: {
          ...prev[targetTeam],
          score: Math.max(0, curScore + delta),
        },
      };
    });
  };

  const handleAddHeadline = () => {
    if (!newHeadline.trim()) return;
    setTicker((prev) => ({
      ...prev,
      items: [...prev.items, newHeadline.trim()],
    }));
    setNewHeadline('');
  };

  const handleRemoveHeadline = (index: number) => {
    setTicker((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }));
  };

  return (
    <div className={`flex flex-col bg-[#0b0e14] border border-neutral-800/80 rounded-lg overflow-hidden select-none ${className}`}>
      {/* Header & Tabs */}
      <div className="h-10 px-3 bg-[#080a0f] border-b border-neutral-800/80 flex items-center justify-between shrink-0 gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <Trophy className="w-3.5 h-3.5 text-sky-400" />
            <span className="text-xs font-semibold text-slate-100 uppercase tracking-wider whitespace-nowrap">
              Broadcast Graphics
            </span>
          </div>

          <div className="flex items-center bg-[#0e1219] border border-neutral-800 rounded p-0.5 font-mono text-[11px] overflow-x-auto">
            <button
              onClick={() => setActiveTab('scoreboard')}
              className={`px-2.5 py-0.5 rounded transition-colors uppercase whitespace-nowrap ${
                activeTab === 'scoreboard'
                  ? 'bg-[#151b26] text-sky-300 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Scoreboard
            </button>
            <button
              onClick={() => setActiveTab('ticker')}
              className={`px-2.5 py-0.5 rounded transition-colors uppercase whitespace-nowrap ${
                activeTab === 'ticker'
                  ? 'bg-[#151b26] text-sky-300 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              News Ticker
            </button>
            <button
              onClick={() => setActiveTab('replay')}
              className={`px-2.5 py-0.5 rounded transition-colors uppercase whitespace-nowrap ${
                activeTab === 'replay'
                  ? 'bg-[#151b26] text-sky-300 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Instant Replay
            </button>
          </div>
        </div>

        {/* Global On-Air Indicator */}
        <div className="flex items-center gap-2 font-mono text-xs shrink-0">
          {activeTab === 'scoreboard' && (
            <button
              onClick={() => setScoreboard((prev) => ({ ...prev, enabled: !prev.enabled }))}
              className={`px-3 py-1 rounded font-semibold border transition-colors whitespace-nowrap ${
                scoreboard.enabled
                  ? 'bg-sky-600 border-sky-500 text-white'
                  : 'bg-[#151b26] border-neutral-700/80 text-slate-400'
              }`}
            >
              {scoreboard.enabled ? 'SCOREBOARD ON-AIR' : 'SCOREBOARD OFF'}
            </button>
          )}

          {activeTab === 'ticker' && (
            <button
              onClick={() => setTicker((prev) => ({ ...prev, enabled: !prev.enabled }))}
              className={`px-3 py-1 rounded font-semibold border transition-colors whitespace-nowrap ${
                ticker.enabled
                  ? 'bg-rose-600 border-rose-500 text-white'
                  : 'bg-[#151b26] border-neutral-700/80 text-slate-400'
              }`}
            >
              {ticker.enabled ? 'TICKER ON-AIR' : 'TICKER OFF'}
            </button>
          )}

          {activeTab === 'replay' && (
            <button
              onClick={() => setReplay((prev) => ({ ...prev, isActive: !prev.isActive }))}
              className={`px-3 py-1 rounded font-semibold border transition-colors whitespace-nowrap ${
                replay.isActive
                  ? 'bg-rose-600 border-rose-500 text-white'
                  : 'bg-[#151b26] border-neutral-700/80 text-slate-400'
              }`}
            >
              {replay.isActive ? 'REPLAY ON-AIR' : 'REPLAY OFF'}
            </button>
          )}
        </div>
      </div>

      {/* Tab 1: Sports Scoreboard */}
      {activeTab === 'scoreboard' && (
        <div className="p-4 space-y-4 overflow-y-auto">
          {/* Quick Score Control Bar */}
          <div className="bg-neutral-950/80 p-4 rounded-xl border border-neutral-800/80 grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Team A Box */}
            <div className="p-3 rounded-lg bg-neutral-900 border border-neutral-800 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={scoreboard.teamA.color}
                    onChange={(e) =>
                      setScoreboard((prev) => ({
                        ...prev,
                        teamA: { ...prev.teamA, color: e.target.value },
                      }))
                    }
                    className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                    title="Team A Color"
                  />
                  <input
                    type="text"
                    value={scoreboard.teamA.name}
                    onChange={(e) =>
                      setScoreboard((prev) => ({
                        ...prev,
                        teamA: { ...prev.teamA, name: e.target.value },
                      }))
                    }
                    className="bg-neutral-950 border border-neutral-800 rounded px-2 py-0.5 text-xs text-neutral-200 font-bold w-36"
                    placeholder="Team A Name"
                  />
                  <input
                    type="text"
                    maxLength={3}
                    value={scoreboard.teamA.shortName}
                    onChange={(e) =>
                      setScoreboard((prev) => ({
                        ...prev,
                        teamA: { ...prev.teamA, shortName: e.target.value.toUpperCase() },
                      }))
                    }
                    className="bg-neutral-950 border border-neutral-800 rounded px-1.5 py-0.5 text-xs text-neutral-200 font-mono text-center w-12"
                    placeholder="SLB"
                  />
                </div>

                {/* Score Controls */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleScoreChange('A', -1)}
                    className="w-7 h-7 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-bold text-sm flex items-center justify-center border border-neutral-700"
                  >
                    -
                  </button>
                  <span className="text-2xl font-mono font-bold text-sky-400 w-8 text-center">
                    {scoreboard.teamA.score}
                  </span>
                  <button
                    onClick={() => handleScoreChange('A', 1)}
                    className="w-7 h-7 rounded bg-sky-600 hover:bg-sky-500 text-white font-bold text-sm flex items-center justify-center shadow-xs"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Team B Box */}
            <div className="p-3 rounded-lg bg-neutral-900 border border-neutral-800 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={scoreboard.teamB.color}
                    onChange={(e) =>
                      setScoreboard((prev) => ({
                        ...prev,
                        teamB: { ...prev.teamB, color: e.target.value },
                      }))
                    }
                    className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                    title="Team B Color"
                  />
                  <input
                    type="text"
                    value={scoreboard.teamB.name}
                    onChange={(e) =>
                      setScoreboard((prev) => ({
                        ...prev,
                        teamB: { ...prev.teamB, name: e.target.value },
                      }))
                    }
                    className="bg-neutral-950 border border-neutral-800 rounded px-2 py-0.5 text-xs text-neutral-200 font-bold w-36"
                    placeholder="Team B Name"
                  />
                  <input
                    type="text"
                    maxLength={3}
                    value={scoreboard.teamB.shortName}
                    onChange={(e) =>
                      setScoreboard((prev) => ({
                        ...prev,
                        teamB: { ...prev.teamB, shortName: e.target.value.toUpperCase() },
                      }))
                    }
                    className="bg-neutral-950 border border-neutral-800 rounded px-1.5 py-0.5 text-xs text-neutral-200 font-mono text-center w-12"
                    placeholder="SCP"
                  />
                </div>

                {/* Score Controls */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleScoreChange('B', -1)}
                    className="w-7 h-7 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-bold text-sm flex items-center justify-center border border-neutral-700"
                  >
                    -
                  </button>
                  <span className="text-2xl font-mono font-bold text-sky-400 w-8 text-center">
                    {scoreboard.teamB.score}
                  </span>
                  <button
                    onClick={() => handleScoreChange('B', 1)}
                    className="w-7 h-7 rounded bg-sky-600 hover:bg-sky-500 text-white font-bold text-sm flex items-center justify-center shadow-xs"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Match Clock & Period Controls */}
          <div className="bg-neutral-950/70 p-3 rounded-lg border border-neutral-800 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Clock className="w-4 h-4 text-neutral-400" />
              <span className="text-xs font-bold text-neutral-300 uppercase">Match Clock:</span>
              <div className="flex items-center gap-1 font-mono text-base font-bold bg-neutral-900 border border-neutral-800 px-3 py-1 rounded text-sky-400">
                <span>{String(scoreboard.matchMinutes).padStart(2, '0')}</span>
                <span>:</span>
                <span>{String(scoreboard.matchSeconds).padStart(2, '0')}</span>
              </div>

              <button
                onClick={() =>
                  setScoreboard((prev) => ({ ...prev, isClockRunning: !prev.isClockRunning }))
                }
                className={`flex items-center gap-1 px-3 py-1 rounded text-xs font-semibold border transition-colors ${
                  scoreboard.isClockRunning
                    ? 'bg-amber-950/60 border-amber-500/60 text-amber-300'
                    : 'bg-emerald-950/60 border-emerald-500/60 text-emerald-300'
                }`}
              >
                {scoreboard.isClockRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
                <span>{scoreboard.isClockRunning ? 'PAUSE' : 'START'}</span>
              </button>

              <button
                onClick={() =>
                  setScoreboard((prev) => ({
                    ...prev,
                    matchMinutes: 0,
                    matchSeconds: 0,
                    isClockRunning: false,
                  }))
                }
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs border border-neutral-700"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Clock</span>
              </button>
            </div>

            {/* Period Selector */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-neutral-400 font-mono">PERIOD:</span>
              <select
                value={scoreboard.period}
                onChange={(e) => setScoreboard((prev) => ({ ...prev, period: e.target.value }))}
                className="bg-neutral-900 border border-neutral-800 text-neutral-200 text-xs rounded px-2.5 py-1 font-mono"
              >
                <option value="1º TEMPO">1º TEMPO</option>
                <option value="2º TEMPO">2º TEMPO</option>
                <option value="INTERVALO">INTERVALO</option>
                <option value="PRORROGAÇÃO">PRORROGAÇÃO</option>
                <option value="1ST QUARTER">1ST QUARTER (Q1)</option>
                <option value="2ND QUARTER">2ND QUARTER (Q2)</option>
                <option value="MAP 1">MAP 1 (ESPORTS)</option>
                <option value="FINAL">FINAL</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Live News Ticker */}
      {activeTab === 'ticker' && (
        <div className="p-4 space-y-4 overflow-y-auto">
          {/* Ticker Settings */}
          <div className="bg-neutral-950/70 p-3 rounded-lg border border-neutral-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              <span className="text-neutral-400 font-mono">Badge Text:</span>
              <input
                type="text"
                value={ticker.badgeText}
                onChange={(e) => setTicker((prev) => ({ ...prev, badgeText: e.target.value }))}
                className="bg-neutral-900 border border-neutral-800 rounded px-2 py-1 text-neutral-200 font-bold uppercase w-36"
              />

              <span className="text-neutral-400 font-mono ml-2">Badge Color:</span>
              <input
                type="color"
                value={ticker.badgeColor}
                onChange={(e) => setTicker((prev) => ({ ...prev, badgeColor: e.target.value }))}
                className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-neutral-400 font-mono">Scroll Speed:</span>
              <RangeSlider
                min={40}
                max={200}
                step={10}
                value={ticker.speed}
                onChange={(e) => setTicker((prev) => ({ ...prev, speed: parseInt(e.target.value, 10) }))}
                onReset={() => setTicker((prev) => ({ ...prev, speed: DEFAULT_TICKER.speed }))}
                className="w-24 cursor-pointer accent-sky-500"
                title="Scroll Speed (Double-click to reset 90px/s)"
              />
              <span className="text-neutral-300 font-mono w-10 text-right">{ticker.speed}px/s</span>
            </div>
          </div>

          {/* Add Headline Input */}
          <div className="flex gap-2">
            <input
              type="text"
              value={newHeadline}
              onChange={(e) => setNewHeadline(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddHeadline()}
              placeholder="Digite uma nova notícia para rolar no rodapé da transmissão..."
              className="flex-1 bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-sky-500"
            />
            <button
              onClick={handleAddHeadline}
              className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar Notícia</span>
            </button>
          </div>

          {/* Headlines List */}
          <div className="space-y-2">
            <span className="text-[10px] font-mono text-neutral-500 uppercase tracking-wider block">
              Notícias no Rodapé ({ticker.items.length}):
            </span>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {ticker.items.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-2.5 rounded-lg bg-neutral-950/60 border border-neutral-800 text-xs group"
                >
                  <span className="text-neutral-200">{item}</span>
                  <button
                    onClick={() => handleRemoveHeadline(idx)}
                    className="p-1 rounded text-neutral-500 hover:text-rose-400 hover:bg-neutral-850 opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Remover notícia"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: On-Screen Replay Graphic Badge */}
      {activeTab === 'replay' && (
        <div className="p-4 space-y-4 overflow-y-auto text-xs">
          <div className="bg-neutral-950/80 p-4 rounded-xl border border-neutral-800 space-y-4">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div>
                <span className="font-bold text-neutral-200 text-sm block">
                  Selo Gráfico "REPLAY" no Ar
                </span>
                <span className="text-[11px] text-neutral-500 block mt-0.5">
                  Exibe o selo visual no canto superior do programa ao reproduzir trechos gravados
                </span>
              </div>

              <div className="flex items-center gap-2">
                {(['REPLAY', 'DESTAQUE', 'MELHOR JOGADA'] as const).map((lbl) => (
                  <button
                    key={lbl}
                    onClick={() => setReplay((prev) => ({ ...prev, label: lbl }))}
                    className={`px-2.5 py-1 rounded text-[11px] font-mono border transition-colors ${
                      replay.label === lbl
                        ? 'bg-rose-950/70 border-rose-500 text-rose-300 font-bold'
                        : 'bg-neutral-900 border-neutral-800 text-neutral-400'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
