/**
 * TopBar Component - Kontrast Live Studio
 * Conforms to Top Bar Contract: Brand mark, Single-line workspace tabs, Primary broadcast action
 */

import React from 'react';
import {
  Radio,
  Video,
  Disc,
  Settings,
  LayoutGrid,
  Check,
  RotateCcw,
  Lock,
  Unlock,
  ChevronDown,
  Keyboard,
  Undo2,
  Redo2,
  Activity,
  ExternalLink,
  Minimize2,
  BookmarkPlus,
  Trash2,
  FolderKanban,
  Plus,
  Edit2,
  Copy,
  Save,
  X,
  Monitor,
  Grid,
} from 'lucide-react';
import {
  PerformanceMetrics,
  DockConfig,
  DockId,
  WorkspacePreset,
  StudioSettings,
  CustomDockPreset,
  StudioProfile,
  MonitorViewMode,
} from '../../types';
import { WORKSPACE_PRESETS } from '../../engine/dockPresets';
import { StudioSessionClock } from './StudioSessionClock';
import { NetworkAlertIndicator } from './NetworkAlertIndicator';
import { PWAInstallButton } from '../common/PWAInstallButton';

export type WorkspaceTab =
  | 'studio'
  | 'live_inputs'
  | 'color_grading'
  | 'audio_mixer'
  | 'production_tools'
  | 'multistream';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  docks: Record<DockId, DockConfig>;
  activePreset: WorkspacePreset;
  isUiLocked: boolean;
  onToggleDock: (dockId: DockId) => void;
  onSelectPreset: (preset: WorkspacePreset) => void;
  onResetLayout: () => void;
  onToggleLockUi: () => void;
  isStreamingHorizontal: boolean;
  isStreamingVertical: boolean;
  isRecordingHorizontal: boolean;
  isRecordingVertical: boolean;
  isVirtualCamActive: boolean;
  metrics: PerformanceMetrics;
  onToggleStreamBoth: () => void;
  onToggleRecordBoth: () => void;
  onToggleVirtualCam: () => void;
  onOpenSettings: () => void;
  onOpenHotkeys?: () => void;
  onOpenStats?: () => void;
  sessionStartTimestamp: number;
  firstBroadcastStartTimestamp: number | null;
  onResetOnAirTimer?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  undoLabel?: string | null;
  redoLabel?: string | null;
  onUndo?: () => void;
  onRedo?: () => void;
  studioSettings: StudioSettings;
  lastOptimizedAt: number | null;
  onOptimizeEncoder: () => void;
  activeStreamCount?: number;
  maxSimultaneousStreams?: number;
  onToggleMultistreamFloating?: () => void;
  onFloatDock?: (dockId: DockId) => void;
  customPresets?: CustomDockPreset[];
  onSaveCustomPreset?: (name: string) => void;
  onApplyCustomPreset?: (presetId: string) => void;
  onDeleteCustomPreset?: (presetId: string) => void;
  profiles?: StudioProfile[];
  activeProfileId?: string;
  onSwitchProfile?: (profileId: string) => void;
  onCreateProfile?: (name: string, mode: 'clone' | 'blank') => void;
  onSaveActiveProfile?: () => void;
  onRenameProfile?: (profileId: string, newName: string) => void;
  onDuplicateProfile?: (profileId: string) => void;
  onDeleteProfile?: (profileId: string) => void;
  monitorViewMode?: MonitorViewMode;
  onChangeMonitorViewMode?: (mode: MonitorViewMode) => void;
  showSafeAreas?: boolean;
  onToggleSafeAreas?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  docks,
  activePreset,
  isUiLocked,
  onToggleDock,
  onSelectPreset,
  onResetLayout,
  onToggleLockUi,
  isStreamingHorizontal,
  isStreamingVertical,
  isRecordingHorizontal,
  isRecordingVertical,
  isVirtualCamActive,
  metrics,
  onToggleStreamBoth,
  onToggleRecordBoth,
  onToggleVirtualCam,
  onOpenSettings,
  onOpenHotkeys,
  onOpenStats,
  sessionStartTimestamp,
  firstBroadcastStartTimestamp,
  onResetOnAirTimer,
  canUndo = false,
  canRedo = false,
  undoLabel = null,
  redoLabel = null,
  onUndo,
  onRedo,
  studioSettings,
  lastOptimizedAt,
  onOptimizeEncoder,
  onFloatDock,
  customPresets = [],
  onSaveCustomPreset,
  onApplyCustomPreset,
  onDeleteCustomPreset,
  profiles = [],
  activeProfileId,
  onSwitchProfile,
  onCreateProfile,
  onSaveActiveProfile,
  onRenameProfile,
  onDuplicateProfile,
  onDeleteProfile,
  monitorViewMode = 'studio_all',
  onChangeMonitorViewMode,
  showSafeAreas = true,
  onToggleSafeAreas,
}) => {
  const [showDocksMenu, setShowDocksMenu] = React.useState(false);
  const [showProfilesMenu, setShowProfilesMenu] = React.useState(false);
  const [showMonitorViewMenu, setShowMonitorViewMenu] = React.useState(false);
  const [newProfileName, setNewProfileName] = React.useState('');
  const [newProfileMode, setNewProfileMode] = React.useState<'clone' | 'blank'>('clone');
  const [editingProfileId, setEditingProfileId] = React.useState<string | null>(null);
  const [editingProfileName, setEditingProfileName] = React.useState('');
  const [justSavedProfile, setJustSavedProfile] = React.useState(false);
  const [customPresetName, setCustomPresetName] = React.useState('');
  const activeProfile = profiles.find((p) => p.id === activeProfileId) || profiles[0];
  const openDocksCount = Object.values(docks).filter((d) => d.isOpen).length;
  const isAnyLive = isStreamingHorizontal || isStreamingVertical;
  const isAnyRecording = isRecordingHorizontal || isRecordingVertical;

  const ZONE_LABELS: Record<string, string> = {
    left: 'Esq',
    center: 'Centro',
    bottom: 'Inf',
    right: 'Dir',
    floating: 'Flut',
  };

  return (
    <header className="min-h-12 bg-[#0b0e14] border-b border-neutral-800/80 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0 z-40 select-none">
      {/* Zone 1: Wordmark, Session Clock & On-Air Timer */}
      <div className="flex items-center gap-3 shrink-0">
        <span className="text-sm font-bold tracking-tight text-slate-100 whitespace-nowrap">
          KONTRAST <span className="text-sky-400 font-semibold">LIVE</span>
        </span>

        <div className="pl-2.5 border-l border-neutral-800/80">
          <StudioSessionClock
            sessionStartTimestamp={sessionStartTimestamp}
            firstBroadcastStartTimestamp={firstBroadcastStartTimestamp}
            isLive={isAnyLive}
            isRecording={isAnyRecording}
            onResetOnAirTimer={onResetOnAirTimer}
          />
        </div>

        {/* Live Broadcast Telemetry */}
        <button
          type="button"
          onClick={onOpenStats}
          className="hidden 2xl:flex items-center gap-2 pl-3 border-l border-neutral-800/80 text-[11px] font-mono tabular-nums text-slate-400 hover:text-sky-300 transition-colors cursor-pointer"
          title="Open Broadcast & System Telemetry"
        >
          <span>{metrics.currentBitrateKbps} kbps</span>
        </button>
      </div>

      {/* Zone 2: Modular Docks, Perfis & Undo/Redo */}
      <div className="flex items-center flex-wrap gap-2 min-w-0">
        {/* Docks Manager Menu */}
        <div className="relative shrink-0 flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setShowDocksMenu(!showDocksMenu);
              setShowProfilesMenu(false);
              setShowMonitorViewMenu(false);
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
              showDocksMenu
                ? 'bg-[#151b26] border-neutral-600 text-sky-300'
                : 'bg-[#080a0f] border-neutral-800/80 text-slate-300 hover:bg-[#151b26] hover:border-neutral-700'
            }`}
            title="Gerenciar módulos acopláveis, janelas flutuantes e layouts"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-sky-400" />
            <span>Módulos</span>
            <span className="text-[11px] font-mono text-slate-400">
              {openDocksCount}/{Object.keys(docks).length}
            </span>
            <ChevronDown className={`w-3 h-3 text-slate-500 transition-transform ${showDocksMenu ? 'rotate-180' : ''}`} />
          </button>

          {/* Quick Lock / Unlock Modular Layout Toggle */}
          <button
            type="button"
            onClick={onToggleLockUi}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono border transition-colors whitespace-nowrap ${
              isUiLocked
                ? 'bg-amber-950/60 border-amber-500/50 text-amber-300'
                : 'bg-[#080a0f] border-neutral-800/80 text-emerald-300 hover:bg-[#151b26]'
            }`}
            title={
              isUiLocked
                ? 'Layout bloqueado — clique para liberar arraste e redimensionamento de módulos'
                : 'Modo modular ativo — clique para travar o layout atual'
            }
          >
            {isUiLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
            <span className="hidden md:inline">{isUiLocked ? 'Travado' : 'Modular'}</span>
          </button>

          {showDocksMenu && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setShowDocksMenu(false)}
              />
              <div className="absolute left-0 top-9 z-50 w-80 max-h-[82vh] overflow-y-auto bg-[#10141d] border border-neutral-700/80 rounded-xl shadow-2xl p-3 text-xs space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-neutral-800">
                  <div>
                    <span className="font-semibold text-slate-200 text-xs block">
                      Módulos do Estúdio
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Arraste cabeçalhos ou divida zonas para reorganizar
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleLockUi}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono border transition-colors shrink-0 ${
                      isUiLocked
                        ? 'bg-amber-950/60 border-amber-500/50 text-amber-300'
                        : 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                    }`}
                    title={isUiLocked ? 'Desbloquear Módulos' : 'Travar Layout'}
                  >
                    {isUiLocked ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
                    <span>{isUiLocked ? 'Travado' : 'Livre'}</span>
                  </button>
                </div>

                <div className="space-y-0.5">
                  {(Object.keys(docks) as DockId[]).map((dockId) => {
                    const dock = docks[dockId];
                    return (
                      <div
                        key={dockId}
                        className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded transition-colors ${
                          dock.isOpen
                            ? 'bg-slate-800/70 text-slate-100'
                            : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onToggleDock(dockId)}
                          className="flex-1 flex items-center gap-2 text-left min-w-0 py-0.5"
                        >
                          <div
                            className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                              dock.isOpen
                                ? 'bg-sky-600 border-sky-500 text-white'
                                : 'bg-[#080a0f] border-neutral-700 text-transparent'
                            }`}
                          >
                            <Check className="w-2.5 h-2.5" />
                          </div>
                          <span className="text-xs truncate">{dock.title}</span>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] font-mono text-slate-500">
                            {dock.isFloating ? 'Flut' : ZONE_LABELS[dock.zone] || dock.zone}
                          </span>
                          {onFloatDock && !isUiLocked && (
                            <button
                              type="button"
                              onClick={() => {
                                onFloatDock(dockId);
                                setShowDocksMenu(false);
                              }}
                                className={`p-1 rounded border transition-colors ${
                                  dock.isOpen && dock.isFloating
                                    ? 'bg-[#1a2230] border-neutral-600 text-sky-300'
                                    : 'bg-[#080a0f] border-neutral-800 text-slate-400 hover:text-cyan-300 hover:border-neutral-700'
                                }`}
                              title={
                                dock.isOpen && dock.isFloating
                                  ? 'Reacoplar módulo ao layout'
                                  : 'Abrir em janela flutuante'
                              }
                            >
                              {dock.isOpen && dock.isFloating ? (
                                <Minimize2 className="w-3 h-3" />
                              ) : (
                                <ExternalLink className="w-3 h-3" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="space-y-1.5 pt-2 border-t border-neutral-800">
                  <span className="text-[10px] font-mono text-slate-500 block px-1">
                    Presets de Estúdio
                  </span>
                  <div className="grid grid-cols-2 gap-1 text-[11px]">
                    {(['standard', 'live_inputs', 'colorist', 'audio_director', 'vertical_first', 'multistream', 'all_docks'] as WorkspacePreset[]).map((presetKey) => (
                      <button
                        type="button"
                        key={presetKey}
                        onClick={() => {
                          onSelectPreset(presetKey);
                          setShowDocksMenu(false);
                        }}
                        className={`px-2 py-1 rounded text-left truncate transition-colors border ${
                          activePreset === presetKey
                            ? 'bg-[#1a2230] border-neutral-600 text-sky-300 font-semibold'
                            : 'bg-[#080a0f] border-neutral-800 text-slate-300 hover:bg-neutral-800/70'
                        }`}
                      >
                        {WORKSPACE_PRESETS[presetKey].label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom Modular Layouts */}
                {onSaveCustomPreset && (
                  <div className="space-y-1.5 pt-2 border-t border-neutral-800">
                    <span className="text-[10px] font-mono text-slate-500 block px-1">
                      Layouts Personalizados
                    </span>
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={customPresetName}
                        onChange={(e) => setCustomPresetName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && customPresetName.trim()) {
                            onSaveCustomPreset(customPresetName.trim());
                            setCustomPresetName('');
                          }
                        }}
                        placeholder="Nome do meu layout..."
                        className="flex-1 bg-[#080a0f] border border-neutral-800 rounded px-2 py-1 text-[11px] text-slate-200 placeholder-slate-600 focus:outline-none focus:border-neutral-600"
                      />
                      <button
                        type="button"
                        disabled={!customPresetName.trim()}
                        onClick={() => {
                          if (!customPresetName.trim()) return;
                          onSaveCustomPreset(customPresetName.trim());
                          setCustomPresetName('');
                        }}
                        className="flex items-center gap-1 px-2 py-1 rounded bg-[#151b26] hover:bg-neutral-800 disabled:opacity-40 disabled:pointer-events-none border border-neutral-700 text-sky-300 text-[11px] font-medium shrink-0"
                        title="Salvar organização atual dos módulos"
                      >
                        <BookmarkPlus className="w-3 h-3" />
                        <span>Salvar</span>
                      </button>
                    </div>

                    {customPresets.length > 0 && (
                      <div className="space-y-1 pt-0.5">
                        {customPresets.map((cp) => (
                          <div
                            key={cp.id}
                            className="flex items-center justify-between gap-1 px-2 py-1 rounded bg-[#080a0f] border border-neutral-800/80"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onApplyCustomPreset?.(cp.id);
                                setShowDocksMenu(false);
                              }}
                              className="flex-1 text-left text-[11px] text-slate-200 hover:text-sky-300 truncate"
                            >
                              {cp.name}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteCustomPreset?.(cp.id)}
                              className="p-0.5 text-slate-500 hover:text-rose-400 transition-colors shrink-0"
                              title="Excluir layout salvo"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-2 border-t border-neutral-800">
                  <button
                    type="button"
                    onClick={() => {
                      onResetLayout();
                      setShowDocksMenu(false);
                    }}
                    className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded bg-[#080a0f] hover:bg-slate-800 border border-neutral-800 text-slate-300 text-xs transition-colors"
                  >
                    <RotateCcw className="w-3 h-3 text-sky-400" />
                    <span>Restaurar Layout Padrão</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Studio Profiles Manager Menu */}
        {onSwitchProfile && (
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowProfilesMenu((v) => !v);
                setShowDocksMenu(false);
                setShowMonitorViewMenu(false);
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                showProfilesMenu
                  ? 'bg-[#151b26] border-emerald-500/60 text-emerald-300'
                  : 'bg-[#080a0f] border-neutral-800/80 text-slate-300 hover:bg-[#151b26] hover:border-neutral-700'
              }`}
              title="Criar, salvar e alternar perfis do estúdio"
            >
              <FolderKanban className="w-3.5 h-3.5 text-emerald-400" />
              <span className="max-w-[120px] truncate">
                {activeProfile ? activeProfile.name : 'Perfis'}
              </span>
              <ChevronDown
                className={`w-3 h-3 text-slate-500 transition-transform ${
                  showProfilesMenu ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showProfilesMenu && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowProfilesMenu(false)}
                />
                <div className="absolute left-0 top-9 z-50 w-80 max-h-[82vh] overflow-y-auto bg-[#10141d] border border-neutral-700/80 rounded-xl shadow-2xl p-3 text-xs space-y-3">
                  {/* Active Profile Banner & Save Action */}
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-neutral-800">
                    <div className="min-w-0">
                      <span className="text-[10px] font-mono text-slate-500 block">
                        Perfil Ativo
                      </span>
                      <span className="font-semibold text-slate-100 text-xs truncate block">
                        {activeProfile?.name || 'Estúdio Padrão'}
                      </span>
                    </div>
                    {onSaveActiveProfile && (
                      <button
                        type="button"
                        onClick={() => {
                          onSaveActiveProfile();
                          setJustSavedProfile(true);
                          setTimeout(() => setJustSavedProfile(false), 1500);
                        }}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors shrink-0 ${
                          justSavedProfile
                            ? 'bg-emerald-600/30 border-emerald-500/60 text-emerald-300'
                            : 'bg-[#151b26] hover:bg-neutral-800 border-neutral-700 text-sky-300'
                        }`}
                        title="Guardar cenas, áudio, layout e configurações atuais neste perfil"
                      >
                        {justSavedProfile ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Save className="w-3 h-3" />
                        )}
                        <span>{justSavedProfile ? 'Salvo!' : 'Salvar Atual'}</span>
                      </button>
                    )}
                  </div>

                  {/* Create New Profile Form */}
                  {onCreateProfile && (
                    <div className="space-y-1.5 bg-[#080a0f] p-2 rounded-lg border border-neutral-800/80">
                      <span className="text-[10px] font-mono text-slate-400 block">
                        Criar Novo Perfil
                      </span>
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={newProfileName}
                          onChange={(e) => setNewProfileName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && newProfileName.trim()) {
                              onCreateProfile(newProfileName.trim(), newProfileMode);
                              setNewProfileName('');
                              setShowProfilesMenu(false);
                            }
                          }}
                          placeholder="Ex: Podcast Semanal, Live 9:16..."
                          className="flex-1 bg-[#10141d] border border-neutral-800 rounded px-2 py-1 text-[11px] text-slate-200 placeholder-slate-600 focus:outline-none focus:border-emerald-500/60"
                        />
                        <button
                          type="button"
                          disabled={!newProfileName.trim()}
                          onClick={() => {
                            if (!newProfileName.trim()) return;
                            onCreateProfile(newProfileName.trim(), newProfileMode);
                            setNewProfileName('');
                            setShowProfilesMenu(false);
                          }}
                          className="flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:pointer-events-none text-white text-[11px] font-semibold shrink-0"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Criar</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1 pt-0.5 text-[10px]">
                        <button
                          type="button"
                          onClick={() => setNewProfileMode('clone')}
                          className={`py-1 px-1.5 rounded border transition-colors ${
                            newProfileMode === 'clone'
                              ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300 font-medium'
                              : 'bg-[#10141d] border-neutral-800 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Clonar Estúdio Atual
                        </button>
                        <button
                          type="button"
                          onClick={() => setNewProfileMode('blank')}
                          className={`py-1 px-1.5 rounded border transition-colors ${
                            newProfileMode === 'blank'
                              ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300 font-medium'
                              : 'bg-[#10141d] border-neutral-800 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Estúdio Limpo
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Saved Profiles List */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-mono text-slate-500 block px-0.5">
                      Perfis Salvos ({profiles.length})
                    </span>
                    <div className="space-y-1">
                      {profiles.map((prof) => {
                        const isCurrent = prof.id === activeProfile?.id;
                        const isEditing = editingProfileId === prof.id;
                        return (
                          <div
                            key={prof.id}
                            className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg border transition-colors ${
                              isCurrent
                                ? 'bg-emerald-950/35 border-emerald-500/50 text-slate-100'
                                : 'bg-[#080a0f] border-neutral-800/80 text-slate-300 hover:border-neutral-700'
                            }`}
                          >
                            {isEditing ? (
                              <div className="flex items-center gap-1 flex-1 min-w-0">
                                <input
                                  type="text"
                                  autoFocus
                                  value={editingProfileName}
                                  onChange={(e) => setEditingProfileName(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && editingProfileName.trim()) {
                                      onRenameProfile?.(prof.id, editingProfileName.trim());
                                      setEditingProfileId(null);
                                    }
                                    if (e.key === 'Escape') setEditingProfileId(null);
                                  }}
                                  className="flex-1 bg-[#10141d] border border-emerald-500/60 rounded px-1.5 py-0.5 text-[11px] text-slate-100 outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editingProfileName.trim()) {
                                      onRenameProfile?.(prof.id, editingProfileName.trim());
                                    }
                                    setEditingProfileId(null);
                                  }}
                                  className="p-0.5 text-emerald-400 hover:text-emerald-300"
                                >
                                  <Check className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingProfileId(null)}
                                  className="p-0.5 text-slate-500 hover:text-slate-300"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!isCurrent) {
                                      onSwitchProfile(prof.id);
                                    }
                                    setShowProfilesMenu(false);
                                  }}
                                  className="flex-1 text-left min-w-0"
                                >
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-medium truncate">
                                      {prof.name}
                                    </span>
                                    {isCurrent && (
                                      <span className="text-[9px] font-mono text-emerald-400 shrink-0">
                                        ATIVO
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[10px] font-mono text-slate-500 block">
                                    {prof.scenes.length}{' '}
                                    {prof.scenes.length === 1 ? 'cena' : 'cenas'} ·{' '}
                                    {new Date(prof.updatedAt).toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                </button>

                                <div className="flex items-center gap-0.5 shrink-0">
                                  {onRenameProfile && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingProfileId(prof.id);
                                        setEditingProfileName(prof.name);
                                      }}
                                      className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800"
                                      title="Renomear perfil"
                                    >
                                      <Edit2 className="w-3 h-3" />
                                    </button>
                                  )}
                                  {onDuplicateProfile && (
                                    <button
                                      type="button"
                                      onClick={() => onDuplicateProfile(prof.id)}
                                      className="p-1 rounded text-slate-400 hover:text-sky-300 hover:bg-slate-800"
                                      title="Duplicar perfil"
                                    >
                                      <Copy className="w-3 h-3" />
                                    </button>
                                  )}
                                  {onDeleteProfile && profiles.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => onDeleteProfile(prof.id)}
                                      className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-slate-800"
                                      title="Excluir perfil"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* Monitor Layout & Safe Areas Menu */}
        {onChangeMonitorViewMode && (
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowMonitorViewMenu((v) => !v);
                setShowDocksMenu(false);
                setShowProfilesMenu(false);
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                showMonitorViewMenu
                  ? 'bg-[#151b26] border-neutral-600 text-sky-300'
                  : 'bg-[#080a0f] border-neutral-800/80 text-slate-300 hover:bg-[#151b26] hover:border-neutral-700'
              }`}
              title="Opções de visualização dos monitores e Safe Areas"
            >
              <Monitor className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>
                {(
                  {
                    studio_all: 'Studio All',
                    pvw_pgm: 'PVW + PGM',
                    both: 'Dual 16:9 + 9:16',
                    horizontal_only: '16:9 Only',
                    vertical_only: '9:16 Only',
                  } as Record<MonitorViewMode, string>
                )[monitorViewMode]}
              </span>
              {showSafeAreas && (
                <span
                  className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0"
                  title="Safe Areas ativo"
                />
              )}
              <ChevronDown
                className={`w-3 h-3 text-slate-500 transition-transform ${
                  showMonitorViewMenu ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showMonitorViewMenu && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowMonitorViewMenu(false)}
                />
                <div className="absolute left-0 top-9 z-50 w-52 bg-[#10141d] border border-neutral-700/80 rounded-xl shadow-2xl p-1.5 text-xs space-y-0.5">
                  <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                    Layout dos Monitores
                  </div>
                  {(
                    [
                      { id: 'studio_all', label: 'Studio All' },
                      { id: 'pvw_pgm', label: 'PVW + PGM' },
                      { id: 'both', label: 'Dual 16:9 + 9:16' },
                      { id: 'horizontal_only', label: '16:9 Only' },
                      { id: 'vertical_only', label: '9:16 Only' },
                    ] as { id: MonitorViewMode; label: string }[]
                  ).map((mode) => {
                    const isActive = monitorViewMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => {
                          onChangeMonitorViewMode(mode.id);
                          setShowMonitorViewMenu(false);
                        }}
                        className={`w-full px-2 py-1.5 rounded-md text-left text-[11px] flex items-center justify-between transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-sky-950/70 text-sky-300 font-semibold'
                            : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                        }`}
                      >
                        <span>{mode.label}</span>
                        {isActive && <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                      </button>
                    );
                  })}

                  {onToggleSafeAreas && (
                    <>
                      <div className="border-t border-neutral-800 my-1" />
                      <button
                        type="button"
                        onClick={onToggleSafeAreas}
                        className={`w-full px-2 py-1.5 rounded-md text-left text-[11px] flex items-center justify-between transition-colors cursor-pointer ${
                          showSafeAreas
                            ? 'bg-slate-800/70 text-sky-300 font-medium'
                            : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                        }`}
                        title="Ativar/desativar Safe Areas e mira central nos monitores"
                      >
                        <span className="flex items-center gap-1.5">
                          <Grid className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          <span>Safe Areas</span>
                        </span>
                        <span
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                            showSafeAreas
                              ? 'bg-[#1a2230] text-sky-300 border border-neutral-600'
                              : 'bg-[#080a0f] text-slate-500 border border-neutral-800'
                          }`}
                        >
                          {showSafeAreas ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* Global Undo / Redo */}
        {onUndo && onRedo && (
          <div className="flex items-center gap-0.5 bg-[#080a0f] p-0.5 rounded-lg border border-neutral-800/80 shrink-0">
            <button
              onClick={onUndo}
              disabled={!canUndo}
              className="p-1.5 rounded-md text-slate-300 hover:text-sky-300 hover:bg-[#151b26] disabled:text-slate-600 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors"
              title={undoLabel ? `Undo: ${undoLabel} (Ctrl+Z)` : 'Undo (Ctrl+Z)'}
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onRedo}
              disabled={!canRedo}
              className="p-1.5 rounded-md text-slate-300 hover:text-sky-300 hover:bg-[#151b26] disabled:text-slate-600 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors"
              title={redoLabel ? `Redo: ${redoLabel} (Ctrl+Shift+Z)` : 'Redo (Ctrl+Shift+Z)'}
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Zone 3: Network Alert & Primary Broadcast Actions */}
      <div className="flex items-center gap-2 shrink-0">
        <NetworkAlertIndicator
          metrics={metrics}
          isLive={isAnyLive}
          studioSettings={studioSettings}
          lastOptimizedAt={lastOptimizedAt}
          onOptimizeEncoder={onOptimizeEncoder}
          onOpenSettings={onOpenSettings}
          onOpenStats={onOpenStats}
        />

        {/* Picture-in-Picture PGM Feed */}
        <button
          onClick={onToggleVirtualCam}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
            isVirtualCamActive
              ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
              : 'bg-[#151b26] border-neutral-800 text-slate-300 hover:border-neutral-700'
          }`}
          title="Abrir/fechar janela flutuante Picture-in-Picture do Programa (PGM)"
        >
          <Video className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">{isVirtualCamActive ? 'PiP Ativo' : 'Saída PiP'}</span>
        </button>

        {/* Master Record */}
        <button
          onClick={onToggleRecordBoth}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
            isAnyRecording
              ? 'bg-rose-950/80 border-rose-500 text-rose-200'
              : 'bg-[#151b26] border-neutral-800 text-slate-200 hover:border-neutral-700'
          }`}
        >
          <Disc className={`w-3.5 h-3.5 ${isAnyRecording ? 'text-rose-400' : 'text-slate-400'}`} />
          <span>{isAnyRecording ? 'Stop Rec' : 'Record'}</span>
        </button>

        {/* Master Live Stream */}
        <button
          onClick={onToggleStreamBoth}
          className={`flex items-center gap-1.5 px-3.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 border ${
            isAnyLive
              ? 'bg-rose-600 hover:bg-rose-700 border-rose-500 text-white'
              : 'bg-sky-600 hover:bg-sky-500 border-transparent text-white'
          }`}
        >
          <Radio className="w-3.5 h-3.5" />
          <span>{isAnyLive ? 'Stop Stream' : 'Go Live'}</span>
        </button>

        {/* Broadcast & System Telemetry */}
        {onOpenStats && (
          <button
            type="button"
            onClick={onOpenStats}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-[#151b26] border border-neutral-800 text-slate-200 hover:border-neutral-600 hover:text-sky-300 transition-colors whitespace-nowrap shrink-0"
            title="Broadcast & System Telemetry (FPS, CPU, GPU, Dropped Frames)"
          >
            <Activity className="w-3.5 h-3.5 text-sky-400" />
            <span>Stats</span>
          </button>
        )}

        {/* Hotkeys */}
        {onOpenHotkeys && (
          <button
            onClick={onOpenHotkeys}
            className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 rounded-md transition-colors border border-transparent hover:border-neutral-800"
            title="Keyboard Shortcuts (?)"
          >
            <Keyboard className="w-4 h-4" />
          </button>
        )}

        {/* Install as Windows / Desktop App */}
        <PWAInstallButton />

        {/* Settings */}
        <button
          onClick={onOpenSettings}
          className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 rounded-md transition-colors border border-transparent hover:border-neutral-800"
          title="Studio Settings & Profiles"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
