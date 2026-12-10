/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StudioScene,
  StudioSource,
  AudioChannel,
  LowerThirdItem,
  TelestratorDrawing,
  TelestratorTool,
  ChatComment,
  StreamDestination,
  RecordingDestination,
  PerformanceMetrics,
  TelemetrySample,
  AspectRatioFormat,
  ColorGradingSettings,
  DockConfig,
  DockId,
  DockZone,
  WorkspacePreset,
  TransitionType,
  TransitionEffectConfig,
  AudioDspFilters,
  StudioAutomationRule,
  AutomationExecutionLog,
  PowerPointDeckConfig,
  MediaSourceConfig,
  StudioSettings,
  DEFAULT_STUDIO_SETTINGS,
  MAX_SIMULTANEOUS_MULTISTREAM,
  FailoverConfig,
  FailoverEvent,
  ZoneSizes,
  ZoneDirections,
  CustomDockPreset,
  StudioProfile,
  SavedSceneTemplate,
  OverlayBindingTarget,
  OverlaySlotState,
  MonitorViewMode,
  SourceTransform,
  VisualFiltersSettings,
} from './types';
import {
  INITIAL_SCENES,
  INITIAL_AUDIO_CHANNELS,
  INITIAL_LOWER_THIRDS,
  INITIAL_CHAT_COMMENTS,
  DEFAULT_COLOR_GRADING,
  DEFAULT_FILTERS,
} from './engine/sampleMedia';
import { broadcastCompositor } from './engine/compositor';
import { audioMixer, AudioBusSnapshot } from './engine/audioMixer';
import { gpuColorGrader } from './engine/gpuColorGrader';
import { whipStreamer } from './engine/whipStreamer';
import { broadcastSoundboard, SOUND_EFFECTS } from './engine/soundboard';
import {
  DEFAULT_DOCKS,
  DEFAULT_ZONE_DIRECTIONS,
  DEFAULT_ZONE_SIZES,
  WORKSPACE_PRESETS,
  migrateDockLayout,
} from './engine/dockPresets';
import { SceneHistorySnapshot, useSceneHistory } from './engine/historyManager';

import { TopBar, WorkspaceTab } from './components/topbar/TopBar';
import { MasterAudioConsole } from './components/audio/MasterAudioConsole';
import { DualMonitorView } from './components/monitors/DualMonitorView';
import { OverlayOptionItem } from './components/monitors/TakeSwitcherColumn';
import { ScenePanel } from './components/scenes/ScenePanel';
import { SourcesPanel } from './components/sources/SourcesPanel';
import { LiveInputsPanel } from './components/sources/LiveInputsPanel';
import {
  ColorGradingPanel,
  ColorInspectorSection,
} from './components/color/ColorGradingPanel';
import { AudioMixerPanel } from './components/audio/AudioMixerPanel';
import { EffectsRackPanel } from './components/audio/EffectsRackPanel';
import { ProductionToolsPanel } from './components/production/ProductionToolsPanel';
import { MultistreamPanel } from './components/streaming/MultistreamPanel';
import { AddSourceModal } from './components/modals/AddSourceModal';
import { SourceTransformModal } from './components/modals/SourceTransformModal';
import { SettingsModal } from './components/modals/SettingsModal';
import { StreamStatsModal } from './components/modals/StreamStatsModal';
import {
  SecondMonitorProjector,
  SecondMonitorProjectorHandle,
  ProjectionOpenOptions,
  ProjectionTarget,
} from './components/modals/SecondMonitorProjector';
import { HotkeysHelpModal } from './components/hotkeys/HotkeysHelpModal';
import { StudioFooter } from './components/footer/StudioFooter';
import { DockContainer, DockDropMode } from './components/dock/DockContainer';
import { TabbedDockGroup } from './components/dock/TabbedDockGroup';
import { FloatingDockWindow } from './components/dock/FloatingDockWindow';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import {
  Monitor,
  Film,
  Layers,
  Sliders,
  Palette,
  Sparkles,
  Share2,
  Tv,
  Radio,
  Scissors,
  Smartphone,
  Activity,
  Columns2,
  Rows2,
} from 'lucide-react';

export default function App() {
  // Modular Docks State
  const [docks, setDocks] = useState<Record<DockId, DockConfig>>(() => {
    try {
      const saved = localStorage.getItem('kontrast_dock_layout');
      if (saved) {
        return migrateDockLayout(JSON.parse(saved));
      }
    } catch {}
    return DEFAULT_DOCKS;
  });

  const loadSavedStudioState = () => {
    try {
      const raw = localStorage.getItem('kontrast_studio_state_v1');
      if (raw) return JSON.parse(raw);
    } catch {}
    return null;
  };
  const savedStudio = useRef(loadSavedStudioState()).current;

  const [activePreset, setActivePreset] = useState<WorkspacePreset>(
    savedStudio?.activePreset || 'standard'
  );
  const [isUiLocked, setIsUiLocked] = useState<boolean>(
    Boolean(savedStudio?.isUiLocked)
  );
  const [highestZIndex, setHighestZIndex] = useState<number>(25);
  const [zoneSizes, setZoneSizes] = useState<ZoneSizes>(() => {
    try {
      const saved = localStorage.getItem('kontrast_zone_sizes_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<ZoneSizes>;
        return {
          leftWidth: Math.max(180, Math.min(1100, Number(parsed.leftWidth) || DEFAULT_ZONE_SIZES.leftWidth)),
          rightWidth: Math.max(200, Math.min(1100, Number(parsed.rightWidth) || DEFAULT_ZONE_SIZES.rightWidth)),
          bottomHeight: Math.max(110, Math.min(800, Number(parsed.bottomHeight) || DEFAULT_ZONE_SIZES.bottomHeight)),
        };
      }
    } catch {}
    return DEFAULT_ZONE_SIZES;
  });
  const [zoneDirections, setZoneDirections] = useState<ZoneDirections>(() => {
    try {
      const saved = localStorage.getItem('kontrast_zone_directions_v1');
      if (saved) {
        return { ...DEFAULT_ZONE_DIRECTIONS, ...JSON.parse(saved) };
      }
    } catch {}
    return DEFAULT_ZONE_DIRECTIONS;
  });
  const [customPresets, setCustomPresets] = useState<CustomDockPreset[]>(() => {
    try {
      const saved = localStorage.getItem('kontrast_custom_dock_presets_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const [draggingDockId, setDraggingDockId] = useState<DockId | null>(null);
  const [dragOverZone, setDragOverZone] = useState<DockZone | null>(null);
  const [dragOverDockId, setDragOverDockId] = useState<DockId | null>(null);
  const [floatingSnapZone, setFloatingSnapZone] = useState<'left' | 'center' | 'bottom' | 'right' | null>(null);
  const [resizingZone, setResizingZone] = useState<'left' | 'right' | 'bottom' | null>(null);
  const [resizingSplit, setResizingSplit] = useState<{
    firstIds: DockId[];
    secondIds: DockId[];
    direction: 'vertical' | 'horizontal';
    startPos: number;
    firstSize: number;
    secondSize: number;
    totalWeight: number;
  } | null>(null);
  const resizeStartRef = useRef<{ x: number; y: number; sizes: ZoneSizes }>({
    x: 0,
    y: 0,
    sizes: DEFAULT_ZONE_SIZES,
  });

  const [studioSettings, setStudioSettings] = useState<StudioSettings>(() => {
    try {
      const raw = localStorage.getItem('kontrast_studio_settings_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StudioSettings>;
        return {
          ...DEFAULT_STUDIO_SETTINGS,
          ...parsed,
          general: { ...DEFAULT_STUDIO_SETTINGS.general, ...parsed.general },
          streamService: { ...DEFAULT_STUDIO_SETTINGS.streamService, ...parsed.streamService },
          output: {
            ...DEFAULT_STUDIO_SETTINGS.output,
            ...parsed.output,
            recordingAudioTracks: {
              ...DEFAULT_STUDIO_SETTINGS.output.recordingAudioTracks!,
              ...(parsed.output?.recordingAudioTracks || {}),
            },
          },
          audio: {
            ...DEFAULT_STUDIO_SETTINGS.audio,
            ...parsed.audio,
            busOutputs: {
              ...DEFAULT_STUDIO_SETTINGS.audio.busOutputs!,
              ...(parsed.audio?.busOutputs || {}),
            },
            busesEnabled: {
              ...DEFAULT_STUDIO_SETTINGS.audio.busesEnabled!,
              ...(parsed.audio?.busesEnabled || {}),
            },
            busMatrix: {
              ...DEFAULT_STUDIO_SETTINGS.audio.busMatrix!,
              ...(parsed.audio?.busMatrix || {}),
            },
          },
          video: { ...DEFAULT_STUDIO_SETTINGS.video, ...parsed.video },
          hotkeys: {
            ...DEFAULT_STUDIO_SETTINGS.hotkeys,
            ...parsed.hotkeys,
            bindings: {
              ...DEFAULT_STUDIO_SETTINGS.hotkeys.bindings,
              ...(parsed.hotkeys?.bindings || {}),
            },
          },
          accessibility: { ...DEFAULT_STUDIO_SETTINGS.accessibility, ...parsed.accessibility },
          advanced: { ...DEFAULT_STUDIO_SETTINGS.advanced, ...parsed.advanced },
          remoteControl: {
            ...DEFAULT_STUDIO_SETTINGS.remoteControl!,
            ...(parsed.remoteControl || {}),
          },
          remoteOperator: {
            ...DEFAULT_STUDIO_SETTINGS.remoteOperator!,
            ...(parsed.remoteOperator || {}),
          },
          failover: { ...DEFAULT_STUDIO_SETTINGS.failover!, ...(parsed.failover || {}) },
          ndi: { ...DEFAULT_STUDIO_SETTINGS.ndi!, ...(parsed.ndi || {}) },
          media: { ...DEFAULT_STUDIO_SETTINGS.media!, ...(parsed.media || {}) },
          performance: {
            ...DEFAULT_STUDIO_SETTINGS.performance!,
            ...(parsed.performance || {}),
          },
          guides: {
            ...DEFAULT_STUDIO_SETTINGS.guides!,
            ...(parsed.guides || {}),
            monitors: {
              program: {
                ...DEFAULT_STUDIO_SETTINGS.guides!.monitors.program,
                ...(parsed.guides?.monitors?.program || {}),
              },
              preview: {
                ...DEFAULT_STUDIO_SETTINGS.guides!.monitors.preview,
                ...(parsed.guides?.monitors?.preview || {}),
              },
              vertical: {
                ...DEFAULT_STUDIO_SETTINGS.guides!.monitors.vertical,
                ...(parsed.guides?.monitors?.vertical || {}),
              },
            },
          },
        };
      }
    } catch {}
    return DEFAULT_STUDIO_SETTINGS;
  });

  const studioSettingsRef = useRef(studioSettings);
  studioSettingsRef.current = studioSettings;

  // Auto-save dock layout & zone sizes
  useEffect(() => {
    try {
      localStorage.setItem('kontrast_dock_layout', JSON.stringify(docks));
    } catch {}
  }, [docks]);

  useEffect(() => {
    try {
      localStorage.setItem('kontrast_zone_sizes_v1', JSON.stringify(zoneSizes));
    } catch {}
  }, [zoneSizes]);

  useEffect(() => {
    try {
      localStorage.setItem('kontrast_zone_directions_v1', JSON.stringify(zoneDirections));
    } catch {}
  }, [zoneDirections]);

  useEffect(() => {
    try {
      localStorage.setItem('kontrast_custom_dock_presets_v1', JSON.stringify(customPresets));
    } catch {}
  }, [customPresets]);

  useEffect(() => {
    if (!resizingZone) return;
    const handleMouseMove = (e: MouseEvent) => {
      const { x, y, sizes } = resizeStartRef.current;
      const maxSideW = Math.max(360, Math.round(window.innerWidth * 0.72));
      const maxBottomH = Math.max(240, Math.round(window.innerHeight * 0.75));
      if (resizingZone === 'left') {
        const nextW = Math.max(180, Math.min(maxSideW, sizes.leftWidth + (e.clientX - x)));
        setZoneSizes((prev) => ({ ...prev, leftWidth: Math.round(nextW) }));
      } else if (resizingZone === 'right') {
        const nextW = Math.max(200, Math.min(maxSideW, sizes.rightWidth + (x - e.clientX)));
        setZoneSizes((prev) => ({ ...prev, rightWidth: Math.round(nextW) }));
      } else if (resizingZone === 'bottom') {
        const nextH = Math.max(110, Math.min(maxBottomH, sizes.bottomHeight + (y - e.clientY)));
        setZoneSizes((prev) => ({ ...prev, bottomHeight: Math.round(nextH) }));
      }
    };
    const handleMouseUp = () => setResizingZone(null);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [resizingZone]);

  useEffect(() => {
    if (!resizingSplit) return;
    const handleMouseMove = (e: MouseEvent) => {
      const delta =
        resizingSplit.direction === 'vertical'
          ? e.clientY - resizingSplit.startPos
          : e.clientX - resizingSplit.startPos;
      const totalPx = Math.max(112, resizingSplit.firstSize + resizingSplit.secondSize);
      const minPx = Math.min(56, totalPx * 0.14);
      const nextFirstPx = Math.max(minPx, Math.min(totalPx - minPx, resizingSplit.firstSize + delta));
      const nextSecondPx = totalPx - nextFirstPx;
      const w1 = (nextFirstPx / totalPx) * resizingSplit.totalWeight;
      const w2 = (nextSecondPx / totalPx) * resizingSplit.totalWeight;

      setDocks((prev) => {
        const next = { ...prev };
        resizingSplit.firstIds.forEach((id) => {
          next[id] = { ...next[id], flexWeight: w1 };
        });
        resizingSplit.secondIds.forEach((id) => {
          next[id] = { ...next[id], flexWeight: w2 };
        });
        return next;
      });
    };
    const handleMouseUp = () => setResizingSplit(null);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [resizingSplit]);

  // Navigation & Workspace Mode
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('studio');
  const [monitorViewMode, setMonitorViewMode] = useState<MonitorViewMode>('studio_all');
  const [showSafeAreas, setShowSafeAreas] = useState<boolean>(true);
  const [tBarValue, setTBarValue] = useState<number>(0);

  // Scenes & Sources with Global Undo/Redo History Stack
  const {
    snapshot: sceneSnapshot,
    commit: commitSceneHistory,
    replaceTransient: replaceSceneTransient,
    undo: undoSceneHistory,
    redo: redoSceneHistory,
    reset: resetSceneHistory,
    canUndo,
    canRedo,
    undoLabel,
    redoLabel,
  } = useSceneHistory((() => {
    const initialScenes: StudioScene[] = savedStudio?.scenes?.length ? savedStudio.scenes : INITIAL_SCENES;
    const initialActiveId = savedStudio?.activeSceneId || initialScenes[0].id;
    const initialActiveIdx = initialScenes.findIndex((s: StudioScene) => s.id === initialActiveId);
    const initialPreviewScene =
      initialScenes.length > 1 && initialActiveIdx >= 0
        ? initialScenes[(initialActiveIdx + 1) % initialScenes.length]
        : initialScenes[0];
    return {
      scenes: initialScenes,
      activeSceneId: initialActiveId,
      selectedSourceId: initialPreviewScene?.sources?.[0]?.id || null,
    };
  })());

  const { scenes, activeSceneId, selectedSourceId } = sceneSnapshot;
  const setSelectedSourceId = (id: string | null) => {
    replaceSceneTransient((prev) => ({ ...prev, selectedSourceId: id }));
  };

  // Broadcast Transition Configuration
  const [transitionConfig, setTransitionConfig] = useState<TransitionEffectConfig>(
    savedStudio?.transitionConfig || {
      type: 'fade',
      durationMs: 300,
      wipeDirection: 'horizontal',
      slideDirection: 'left',
      stingerColor: '#0284c7',
      stingerCutPointPct: 50,
      stingerSourceMode: 'motion_graphic',
      stingerCustomClip: null,
      softEdge: 20,
      easing: 'easeInOut',
    }
  );

  // Keep custom stinger video/webcam clip preloaded in compositor
  useEffect(() => {
    if (
      (transitionConfig.stingerSourceMode === 'webcam_clip' ||
        transitionConfig.stingerSourceMode === 'video_file') &&
      transitionConfig.stingerCustomClip?.dataUrl
    ) {
      broadcastCompositor.preloadStingerAsset(transitionConfig.stingerCustomClip.dataUrl);
    } else {
      broadcastCompositor.preloadStingerAsset(null);
    }
  }, [transitionConfig.stingerSourceMode, transitionConfig.stingerCustomClip]);

  // Audio Channels (start with Master channels only; source channels are created when audio/media inputs are added)
  const LEGACY_DEMO_CHANNEL_IDS = new Set([
    'ch_mic_host',
    'ch_mic_guest',
    'ch_wasapi_desktop',
    'ch_app_music',
    'ch_ndi_network',
  ]);
  const getInitialAudioChannels = (): AudioChannel[] => {
    const validSourceAudioIds = new Set<string>();
    scenes.forEach((sc) =>
      sc.sources.forEach((src) => {
        if (src.audioChannelId) validSourceAudioIds.add(src.audioChannelId);
      })
    );
    const saved = savedStudio?.audioChannels as AudioChannel[] | undefined;
    if (Array.isArray(saved) && saved.length > 0) {
      const filtered = saved.filter((ch) => {
        if (LEGACY_DEMO_CHANNEL_IDS.has(ch.id)) return false;
        if (ch.id.startsWith('master')) return true;
        if (ch.id.startsWith('app_')) return true;
        return validSourceAudioIds.has(ch.id);
      });
      if (filtered.some((ch) => ch.id.startsWith('master'))) {
        return filtered;
      }
    }
    return INITIAL_AUDIO_CHANNELS;
  };
  const initialAudioChannelsRef = useRef<AudioChannel[] | null>(null);
  if (!initialAudioChannelsRef.current) {
    initialAudioChannelsRef.current = getInitialAudioChannels();
  }
  const [audioChannels, setAudioChannels] = useState<AudioChannel[]>(
    initialAudioChannelsRef.current
  );
  const [audioBusSnapshot, setAudioBusSnapshot] = useState<AudioBusSnapshot>(() =>
    audioMixer.getBusSnapshot()
  );
  const [audioConfigRevision, setAudioConfigRevision] = useState(0);

  // Production Tools: Lower Thirds
  const [lowerThirds, setLowerThirds] = useState<LowerThirdItem[]>(
    savedStudio?.lowerThirds?.length ? savedStudio.lowerThirds : INITIAL_LOWER_THIRDS
  );
  const [activeLowerThirdId, setActiveLowerThirdId] = useState<string | null>(null);

  // Production Tools: Telestrator
  const [telestratorTool, setTelestratorTool] = useState<TelestratorTool>({
    type: 'arrow',
    color: '#38bdf8',
    strokeWidth: 6,
    opacity: 0.9,
  });
  const [drawings, setDrawings] = useState<TelestratorDrawing[]>([]);

  // Production Tools: Live Stream Chat
  const [chatComments, setChatComments] = useState<ChatComment[]>(INITIAL_CHAT_COMMENTS);
  const [highlightedCommentId, setHighlightedCommentId] = useState<string | null>(null);

  // Switcher Column: FTB, Overlay 1-4 Slots, & Audio Auto-Cut
  const [isFadeToBlack, setIsFadeToBlack] = useState<boolean>(false);
  const [overlaySlots, setOverlaySlots] = useState<OverlaySlotState[]>([
    { slot: 1, target: null },
    { slot: 2, target: null },
    { slot: 3, target: null },
    { slot: 4, target: null },
  ]);
  const [overlayUiRevision, setOverlayUiRevision] = useState<number>(0);
  const [autoCutEnabled, setAutoCutEnabled] = useState<boolean>(false);
  const [autoCutThresholdDb, setAutoCutThresholdDb] = useState<number>(-26);
  const [autoCutCooldownMs, setAutoCutCooldownMs] = useState<number>(2500);
  const [autoCutMapping, setAutoCutMapping] = useState<Record<string, string>>({});
  const lastAutoCutAtRef = useRef<number>(0);

  // Production Tools: Studio Automations (If-This-Then-That)
  const DEFAULT_AUTOMATION_RULES: StudioAutomationRule[] = [];
  const [automationRules, setAutomationRules] = useState<StudioAutomationRule[]>(
    savedStudio?.automationRules?.length ? savedStudio.automationRules : DEFAULT_AUTOMATION_RULES
  );
  const [automationLogs, setAutomationLogs] = useState<AutomationExecutionLog[]>([]);

  // Multistream & Recording
  const DEFAULT_BACKUP_URLS: Record<StreamDestination['platform'], string> = {
    custom_whip: '',
    youtube: '',
    tiktok: '',
    twitch: '',
    facebook: '',
    instagram: '',
    custom_rtmp: '',
    custom_srt: '',
  };

  const DEFAULT_DESTINATIONS: StreamDestination[] = [
    {
      id: 'dest_1',
      name: 'Live WHIP 16:9',
      platform: 'custom_whip',
      targetFormat: 'horizontal',
      serverUrl: '',
      backupServerUrl: '',
      streamKey: '',
      bitrateKbps: 6000,
      audioBitrateKbps: 160,
      audioMixBus: 'master',
      fps: 60,
      encoder: 'vp9_webrtc',
      includeInGlobalStream: true,
      isConfigured: false,
      isStreaming: false,
      streamDurationSeconds: 0,
      bytesSent: 0,
      failoverEnabled: true,
      connectionState: 'standby',
      activeServerRole: 'primary',
      reconnectAttempts: 0,
      lastFailoverAt: null,
    },
    {
      id: 'dest_2',
      name: 'Live WHIP Vertical 9:16',
      platform: 'custom_whip',
      targetFormat: 'vertical',
      serverUrl: '',
      backupServerUrl: '',
      streamKey: '',
      bitrateKbps: 4500,
      audioBitrateKbps: 160,
      audioMixBus: 'master',
      fps: 60,
      encoder: 'vp9_webrtc',
      includeInGlobalStream: false,
      isConfigured: false,
      isStreaming: false,
      streamDurationSeconds: 0,
      bytesSent: 0,
      failoverEnabled: true,
      connectionState: 'standby',
      activeServerRole: 'primary',
      reconnectAttempts: 0,
      lastFailoverAt: null,
    },
  ];
  const [destinations, setDestinations] = useState<StreamDestination[]>(
    savedStudio?.destinations?.length
      ? savedStudio.destinations.map((d: StreamDestination) => ({
          ...d,
          backupServerUrl: d.backupServerUrl || DEFAULT_BACKUP_URLS[d.platform] || '',
          audioBitrateKbps: d.audioBitrateKbps ?? 160,
          audioMixBus: d.audioMixBus ?? 'master',
          includeInGlobalStream: d.includeInGlobalStream ?? true,
          isConfigured:
            d.isConfigured ??
            Boolean(
              d.serverUrl?.trim() &&
                (d.serverUrl.trim().toLowerCase().startsWith('http') || d.streamKey?.trim())
            ),
          isStreaming: false,
          connectionState: 'standby',
          activeServerRole: 'primary',
          reconnectAttempts: 0,
        }))
      : DEFAULT_DESTINATIONS
  );
  const [multistreamLimitAlert, setMultistreamLimitAlert] = useState<string | null>(null);
  const [projectionTarget, setProjectionTarget] = useState<ProjectionTarget | null>(null);
  const projectorRef = useRef<SecondMonitorProjectorHandle | null>(null);
  const handleSelectProjection = useCallback(
    (nextTarget: ProjectionTarget | null, opts?: ProjectionOpenOptions) => {
      if (!nextTarget) {
        projectorRef.current?.closeWindowSync();
        setProjectionTarget(null);
        return;
      }
      projectorRef.current?.openWindowSync(opts);
      setProjectionTarget(nextTarget);
    },
    []
  );
  const [failoverConfig, setFailoverConfig] = useState<FailoverConfig>({
    enabled: true,
    maxReconnectAttempts: 2,
    reconnectIntervalSec: 3,
    autoSwitchToBackup: true,
  });
  const [failoverEvents, setFailoverEvents] = useState<FailoverEvent[]>([]);
  const failoverConfigRef = useRef<FailoverConfig>(failoverConfig);
  failoverConfigRef.current = failoverConfig;
  const failoverTickMapRef = useRef<Record<string, number>>({});

  useEffect(() => {
    if (!multistreamLimitAlert) return;
    const timer = setTimeout(() => setMultistreamLimitAlert(null), 4500);
    return () => clearTimeout(timer);
  }, [multistreamLimitAlert]);

  // Saved Scenes Library ("Guardadas") & Studio Profiles ("Perfis")
  const [savedScenes, setSavedScenes] = useState<SavedSceneTemplate[]>(() => {
    try {
      const raw = localStorage.getItem('kontrast_saved_scenes_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [activeProfileId, setActiveProfileId] = useState<string>(() => {
    try {
      return localStorage.getItem('kontrast_active_profile_id_v1') || 'profile_default';
    } catch {
      return 'profile_default';
    }
  });

  const [profiles, setProfiles] = useState<StudioProfile[]>(() => {
    try {
      const raw = localStorage.getItem('kontrast_studio_profiles_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return [
      {
        id: 'profile_default',
        name: 'Estúdio Padrão',
        updatedAt: Date.now(),
        scenes: JSON.parse(JSON.stringify(scenes)),
        activeSceneId,
        audioChannels: JSON.parse(JSON.stringify(audioChannels)),
        lowerThirds: JSON.parse(JSON.stringify(lowerThirds)),
        destinations: JSON.parse(JSON.stringify(destinations)),
        transitionConfig: JSON.parse(JSON.stringify(transitionConfig)),
        studioSettings: JSON.parse(JSON.stringify(studioSettings)),
        docks: JSON.parse(JSON.stringify(docks)),
        zoneSizes: { ...zoneSizes },
      },
    ];
  });

  useEffect(() => {
    try {
      localStorage.setItem('kontrast_saved_scenes_v1', JSON.stringify(savedScenes));
    } catch {}
  }, [savedScenes]);

  useEffect(() => {
    try {
      localStorage.setItem('kontrast_active_profile_id_v1', activeProfileId);
    } catch {}
  }, [activeProfileId]);

  useEffect(() => {
    try {
      localStorage.setItem('kontrast_studio_profiles_v1', JSON.stringify(profiles));
    } catch {}
  }, [profiles]);

  const [recordingH, setRecordingH] = useState<RecordingDestination>({
    format: 'horizontal',
    isRecording: false,
    durationSeconds: 0,
    fileSizeBytes: 0,
    resolution: '1920x1080',
    container: 'webm',
  });

  const [recordingV, setRecordingV] = useState<RecordingDestination>({
    format: 'vertical',
    isRecording: false,
    durationSeconds: 0,
    fileSizeBytes: 0,
    resolution: '1080x1920',
    container: 'webm',
  });

  // Global Studio Session Clock & On-Air Timer (since first stream or recording started)
  const sessionStartTimestamp = useRef<number>(Date.now()).current;
  const [firstBroadcastStartTimestamp, setFirstBroadcastStartTimestamp] = useState<number | null>(
    null
  );

  // Diagnostics & Performance Metrics (real browser measurements only)
  const [metrics, setMetrics] = useState<PerformanceMetrics>({
    fps: 0,
    targetFps: 60,
    cpuUsagePct: 0,
    gpuUsagePct: 0,
    memoryUsageMb: 0,
    droppedFrames: 0,
    totalFrames: 0,
    renderLatencyMs: 0,
    audioLatencyMs: 0,
    currentBitrateKbps: 0,
    targetBitrateKbps: 0,
    networkLatencyMs: 0,
    baselineNetworkLatencyMs: 0,
  });
  const [telemetryHistory, setTelemetryHistory] = useState<TelemetrySample[]>([]);
  const [lastEncoderOptimizeAt, setLastEncoderOptimizeAt] = useState<number | null>(null);
  const recBytesTrackerRef = useRef<{ lastBytes: number; lastAt: number }>({
    lastBytes: 0,
    lastAt: Date.now(),
  });
  const whipBitrateKbpsRef = useRef<Record<string, number>>({});
  const networkTelemetryRef = useRef<{
    networkLatencyMs: number;
    baselineNetworkLatencyMs: number;
    downlinkKbps: number | null;
  }>({
    networkLatencyMs: 0,
    baselineNetworkLatencyMs: 0,
    downlinkKbps: null,
  });

  // Modals
  const [isAddSourceOpen, setIsAddSourceOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [isVirtualCamActive, setIsVirtualCamActive] = useState(false);
  const [isHotkeysOpen, setIsHotkeysOpen] = useState(false);
  const [isMasterFiltersOpen, setIsMasterFiltersOpen] = useState(false);
  const [masterFiltersChannelId, setMasterFiltersChannelId] = useState<string>('master_h');
  const [isTransitionsGalleryOpen, setIsTransitionsGalleryOpen] = useState(false);
  const [colorInspectorTab, setColorInspectorTab] = useState<ColorInspectorSection>('all');
  const [transformTarget, setTransformTarget] = useState<{
    sourceId: string;
    sceneId?: string;
    format?: AspectRatioFormat;
  } | null>(null);
  const [editingSourceTarget, setEditingSourceTarget] = useState<{
    sourceId: string;
    sceneId?: string;
  } | null>(null);
  const [pendingVerticalAddTarget, setPendingVerticalAddTarget] = useState<{
    bus: 'pvw' | 'pgm';
    verticalTransform: Partial<SourceTransform>;
    slotLabel?: string;
    initialVerticalPreset?: 'full' | 'top_half' | 'bottom_half' | 'custom';
  } | null>(null);

  useEffect(() => {
    if (!isMasterFiltersOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMasterFiltersOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMasterFiltersOpen]);

  // Canvas references
  const horizontalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const verticalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pipVideoRef = useRef<HTMLVideoElement | null>(null);
  const pipStreamRef = useRef<MediaStream | null>(null);

  // Preview (PVW) Scene State & Editing Bus
  const [previewSceneId, setPreviewSceneId] = useState<string>(() => {
    const curScenes = sceneSnapshot.scenes;
    const curIdx = curScenes.findIndex((s) => s.id === sceneSnapshot.activeSceneId);
    return (
      curScenes[(curIdx + 1) % curScenes.length]?.id ||
      curScenes[0]?.id ||
      sceneSnapshot.activeSceneId
    );
  });
  const [editingBus, setEditingBus] = useState<'preview' | 'program'>('preview');
  const [stagedPreviewScene, setStagedPreviewScene] = useState<StudioScene | null>(null);

  const activeScene = scenes.find((s) => s.id === activeSceneId) || scenes[0] || null;
  const activeIdx = scenes.findIndex((s) => s.id === activeSceneId);
  const fallbackPreviewScene =
    scenes.length > 1 && activeIdx >= 0
      ? scenes[(activeIdx + 1) % scenes.length]
      : activeScene;
  const basePreviewScene =
    scenes.find((s) => s.id === previewSceneId) ||
    fallbackPreviewScene ||
    activeScene;
  const hasStagedPreview = Boolean(
    stagedPreviewScene &&
      basePreviewScene &&
      stagedPreviewScene.id === basePreviewScene.id &&
      basePreviewScene.id === activeSceneId
  );
  const previewScene =
    hasStagedPreview && stagedPreviewScene ? stagedPreviewScene : basePreviewScene;
  const editingScene =
    editingBus === 'preview' ? previewScene || activeScene : activeScene;
  const editingSceneId = editingScene?.id || activeSceneId;

  const activeLowerThird = lowerThirds.find((lt) => lt.id === activeLowerThirdId) || null;
  const highlightedComment = chatComments.find((c) => c.id === highlightedCommentId) || null;
  const transformModalSource = transformTarget
    ? (transformTarget.sceneId
        ? transformTarget.sceneId === previewScene?.id
          ? previewScene.sources
          : scenes.find((sc) => sc.id === transformTarget.sceneId)?.sources
        : editingScene?.sources
      )?.find((s) => s.id === transformTarget.sourceId) ||
      scenes.flatMap((sc) => sc.sources).find((s) => s.id === transformTarget.sourceId) ||
      null
    : null;

  const editingModalSource = editingSourceTarget
    ? (editingSourceTarget.sceneId
        ? editingSourceTarget.sceneId === previewScene?.id
          ? previewScene.sources
          : scenes.find((sc) => sc.id === editingSourceTarget.sceneId)?.sources
        : editingScene?.sources
      )?.find((s) => s.id === editingSourceTarget.sourceId) ||
      scenes.flatMap((sc) => sc.sources).find((s) => s.id === editingSourceTarget.sourceId) ||
      null
    : null;

  // State refs for render loop
  const sceneRef = useRef(activeScene);
  sceneRef.current = activeScene;
  const previewSceneRef = useRef(previewScene);
  previewSceneRef.current = previewScene;
  const ltRef = useRef(activeLowerThird);
  ltRef.current = activeLowerThird;
  const drawRef = useRef(drawings);
  drawRef.current = drawings;
  const commentRef = useRef(highlightedComment);
  commentRef.current = highlightedComment;
  const destinationsRef = useRef(destinations);
  destinationsRef.current = destinations;
  const recordingHRef = useRef(recordingH);
  recordingHRef.current = recordingH;
  const recordingVRef = useRef(recordingV);
  recordingVRef.current = recordingV;
  const virtualCamRef = useRef(isVirtualCamActive);
  virtualCamRef.current = isVirtualCamActive;
  const audioChannelsRef = useRef(audioChannels);
  audioChannelsRef.current = audioChannels;

  // Strictly gate Master audio: only sources currently live on PGM (activeScene)
  // are allowed to route audio into Master; PVW sources remain silent in Master until cut.
  useEffect(() => {
    const pgmChannelIds = new Set<string>();
    if (activeScene) {
      activeScene.sources.forEach((src) => {
        if (src.audioChannelId) {
          pgmChannelIds.add(src.audioChannelId);
        }
      });
    }
    audioMixer.syncProgramChannels(pgmChannelIds);
  }, [activeScene, scenes, activeSceneId, audioChannels]);

  // Initialize Compositor & Audio Engine
  useEffect(() => {
    if (horizontalCanvasRef.current) {
      broadcastCompositor.initHorizontalCanvas(horizontalCanvasRef.current);
    }
    if (verticalCanvasRef.current) {
      broadcastCompositor.initVerticalCanvas(verticalCanvasRef.current);
    }
    if (previewCanvasRef.current) {
      broadcastCompositor.initPreviewCanvas(previewCanvasRef.current);
    }

    broadcastCompositor.startRenderLoop(
      () => sceneRef.current,
      () => ltRef.current,
      () => drawRef.current,
      () => commentRef.current,
        ({ fps, droppedFrames, totalFrames, renderLatencyMs }) => {
          const curScene = sceneRef.current;
          const visibleSources = curScene
            ? curScene.sources.filter((s) => s.horizontalTransform.visible)
            : [];
          const activeGradedSources = visibleSources.filter(
            (s) => s.colorGrading.enabled || s.filters?.chromaKeyEnabled
          ).length;
          const activeStreams = destinationsRef.current.filter((d) => d.isStreaming);
          const isRecH = recordingHRef.current.isRecording;
          const isRecV = recordingVRef.current.isRecording;

          // Real frame budget utilization (%) relative to target frame duration
          const settingsSnapshot = studioSettingsRef.current;
          const targetFpsVal = Math.max(1, settingsSnapshot.video.fps || 60);
          const frameBudgetMs = 1000 / targetFpsVal;
          const cpuUsagePct = Math.min(
            100,
            Math.max(0, Math.round((renderLatencyMs / frameBudgetMs) * 100))
          );

          // Real WebGL fragment grading pipeline load (0 when idle or unsupported)
          const gpuInfo = gpuColorGrader.getGpuInfo();
          const gpuUsagePct =
            gpuInfo.webglSupported && activeGradedSources > 0 ? cpuUsagePct : 0;

          // Real JS heap memory (0 -> N/D in UI when browser hides performance.memory)
          const perfMem = (
            performance as unknown as { memory?: { usedJSHeapSize?: number } }
          ).memory;
          const memoryUsageMb = perfMem?.usedJSHeapSize
            ? Math.round(perfMem.usedJSHeapSize / (1024 * 1024))
            : 0;

          // Real measured throughput: active WHIP RTCPeerConnection outbound-rtp + MediaRecorder bytes
          const totalRecBytes =
            (recordingHRef.current.fileSizeBytes || 0) +
            (recordingVRef.current.fileSizeBytes || 0);
          const nowMs = Date.now();
          let recBitrateKbps = 0;
          if (isRecH || isRecV) {
            const elapsedSec = Math.max(
              0.25,
              (nowMs - recBytesTrackerRef.current.lastAt) / 1000
            );
            const deltaBytes = Math.max(0, totalRecBytes - recBytesTrackerRef.current.lastBytes);
            recBitrateKbps = Math.round((deltaBytes * 8) / (elapsedSec * 1000));
            recBytesTrackerRef.current = { lastBytes: totalRecBytes, lastAt: nowMs };
          } else {
            recBytesTrackerRef.current = { lastBytes: 0, lastAt: nowMs };
          }
          const whipTotalBitrateKbps = activeStreams.reduce(
            (sum, d) => sum + (whipBitrateKbpsRef.current[d.id] || 0),
            0
          );
          const currentBitrateKbps = whipTotalBitrateKbps + recBitrateKbps;
          const targetBitrateKbps = activeStreams.reduce((sum, d) => sum + d.bitrateKbps, 0);

          const netStats = networkTelemetryRef.current;
          const ctxLatencySec = audioMixer.getAudioContext()?.baseLatency;
          const audioLatencyMs = ctxLatencySec
            ? Math.round(ctxLatencySec * 1000 * 10) / 10
            : 0;

          setMetrics((prev) => ({
            ...prev,
            fps,
            targetFps: targetFpsVal,
            droppedFrames,
            totalFrames,
            renderLatencyMs,
            cpuUsagePct,
            gpuUsagePct,
            memoryUsageMb,
            audioLatencyMs,
            currentBitrateKbps,
            targetBitrateKbps,
            networkLatencyMs: netStats.networkLatencyMs,
            baselineNetworkLatencyMs: netStats.baselineNetworkLatencyMs,
          }));

          setTelemetryHistory((prev) => [
            ...prev.slice(-29),
            {
              timestamp: Date.now(),
              fps,
              cpuUsagePct,
              gpuUsagePct,
              renderLatencyMs,
              bitrateKbps: currentBitrateKbps,
            },
          ]);
        },
      () => previewSceneRef.current
    );

    // Initialize audio mixer channels (Master channels + any user-added inputs)
    const initialChannels: AudioChannel[] =
      initialAudioChannelsRef.current || INITIAL_AUDIO_CHANNELS;
    initialChannels.forEach((ch) => {
      audioMixer.registerChannel(ch);
    });

    audioMixer.startMeterLoop((updated) => {
      setAudioChannels(updated);
      setAudioBusSnapshot(audioMixer.getBusSnapshot());
    });

    // Initialize NDI network source listeners
    const initialScenes: StudioScene[] = savedStudio?.scenes?.length ? savedStudio.scenes : INITIAL_SCENES;
    initialScenes.forEach((sc) => {
      sc.sources.forEach((src) => {
        if (src.type === 'ndi' && src.ndiConfig) {
          broadcastCompositor.initNdiSourceListener(src.id, src.ndiConfig);
        }
      });
    });

    return () => {
      broadcastCompositor.stopRenderLoop();
      audioMixer.stopMeterLoop();
      initialScenes.forEach((sc) => {
        sc.sources.forEach((src) => {
          if (src.type === 'ndi') {
            broadcastCompositor.stopNdiSourceListener(src.id);
          }
        });
      });
    };
  }, []);

  // Re-attach monitor canvas refs whenever any monitor dock toggles open/closed/collapsed/floating/zone/tabGroup/viewMode
  useEffect(() => {
    if (horizontalCanvasRef.current) {
      broadcastCompositor.initHorizontalCanvas(horizontalCanvasRef.current);
    }
    if (verticalCanvasRef.current) {
      broadcastCompositor.initVerticalCanvas(verticalCanvasRef.current);
    }
    if (previewCanvasRef.current) {
      broadcastCompositor.initPreviewCanvas(previewCanvasRef.current);
    }
  }, [docks, monitorViewMode]);

  // Keep compositor media/stream elements strictly synced with existing sources (prevents orphan audio after delete/undo/switch)
  useEffect(() => {
    const validSourceIds = new Set<string>();
    const validAudioChannelIds = new Set<string>();
    scenes.forEach((sc) =>
      sc.sources.forEach((src) => {
        validSourceIds.add(src.id);
        if (src.audioChannelId) validAudioChannelIds.add(src.audioChannelId);
      })
    );
    stagedPreviewScene?.sources.forEach((src) => {
      validSourceIds.add(src.id);
      if (src.audioChannelId) validAudioChannelIds.add(src.audioChannelId);
    });
    broadcastCompositor.syncActiveSourceIds(validSourceIds);

    const orphanChannelIds: string[] = [];
    audioChannelsRef.current.forEach((ch) => {
      if (ch.id.startsWith('master') || ch.id.startsWith('app_')) return;
      if (!validAudioChannelIds.has(ch.id)) {
        orphanChannelIds.push(ch.id);
      }
    });
    if (orphanChannelIds.length > 0) {
      orphanChannelIds.forEach((id) => audioMixer.unregisterChannel(id));
      setAudioChannels((prev) => prev.filter((c) => !orphanChannelIds.includes(c.id)));
      setAudioConfigRevision((r) => r + 1);
    }
  }, [scenes, stagedPreviewScene]);

  // Auto-save studio production state (debounced to avoid excessive serialization)
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const persistedAudio = audioChannels.map(
          ({
            peakLevel,
            rmsLevel,
            isClipping,
            waveformSamples,
            spectrumBands,
            compressorReductionDb,
            noiseGateOpen,
            ...rest
          }) => ({
            ...rest,
            peakLevel: 0,
            rmsLevel: 0,
            isClipping: false,
          })
        );
        const stateSnapshot = {
          activePreset,
          isUiLocked,
          scenes,
          activeSceneId,
          transitionConfig,
          lowerThirds: lowerThirds.map((lt) => ({ ...lt, isActive: false })),
          destinations: destinations.map((d) => ({ ...d, isStreaming: false })),
          audioChannels: persistedAudio,
          automationRules: automationRules.map(({ lastTriggeredAt, ...rest }) => rest),
        };
        localStorage.setItem('kontrast_studio_state_v1', JSON.stringify(stateSnapshot));
      } catch {}
    }, 600);
    return () => clearTimeout(timer);
  }, [activePreset, isUiLocked, scenes, activeSceneId, transitionConfig, lowerThirds, destinations, audioConfigRevision, audioChannels.length, automationRules]);

  // Recording timer tick (duration seconds)
  useEffect(() => {
    if (!recordingH.isRecording && !recordingV.isRecording) return;
    const interval = setInterval(() => {
      if (recordingH.isRecording) {
        setRecordingH((prev) => ({
          ...prev,
          durationSeconds: prev.durationSeconds + 1,
        }));
      }
      if (recordingV.isRecording) {
        setRecordingV((prev) => ({
          ...prev,
          durationSeconds: prev.durationSeconds + 1,
        }));
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [recordingH.isRecording, recordingV.isRecording]);

  // Slide/Photo/Sequence Auto-Advance Timer for active scene decks
  const autoPlayPptKey = activeScene?.sources
    .filter(
      (s) =>
        (s.type === 'powerpoint' || s.type === 'photos' || s.type === 'image_sequence') &&
        s.powerpointConfig?.isAutoPlaying &&
        (s.powerpointConfig?.autoAdvanceSec ?? 0) > 0 &&
        (s.powerpointConfig?.slides.length ?? 0) > 1
    )
    .map((s) => `${s.id}:${s.powerpointConfig?.autoAdvanceSec}`)
    .join('|');

  useEffect(() => {
    if (!autoPlayPptKey) return;
    const timers: ReturnType<typeof setInterval>[] = [];

    sceneRef.current?.sources.forEach((src) => {
      if (
        (src.type === 'powerpoint' || src.type === 'photos' || src.type === 'image_sequence') &&
        src.powerpointConfig?.isAutoPlaying &&
        src.powerpointConfig.autoAdvanceSec > 0 &&
        src.powerpointConfig.slides.length > 1
      ) {
        const intervalMs = src.powerpointConfig.autoAdvanceSec * 1000;
        const sourceId = src.id;
        const t = setInterval(() => {
          replaceSceneTransient((prev) => ({
            ...prev,
            scenes: prev.scenes.map((sc) => ({
              ...sc,
              sources: sc.sources.map((s) => {
                if (s.id !== sourceId || !s.powerpointConfig || s.powerpointConfig.slides.length === 0) {
                  return s;
                }
                const total = s.powerpointConfig.slides.length;
                return {
                  ...s,
                  powerpointConfig: {
                    ...s.powerpointConfig,
                    currentSlideIndex: (s.powerpointConfig.currentSlideIndex + 1) % total,
                  },
                };
              }),
            })),
          }));
        }, intervalMs);
        timers.push(t);
      }
    });

    return () => {
      timers.forEach((t) => clearInterval(t));
    };
  }, [autoPlayPptKey]);

  // Live Multistream telemetry tick (duration, bytes sent, dynamic bitrate)
  const hasActiveStreams = destinations.some((d) => d.isStreaming);
  const hasAnyBroadcastActive =
    hasActiveStreams || recordingH.isRecording || recordingV.isRecording;

  useEffect(() => {
    if (hasAnyBroadcastActive && firstBroadcastStartTimestamp === null) {
      setFirstBroadcastStartTimestamp(Date.now());
    }
  }, [hasAnyBroadcastActive, firstBroadcastStartTimestamp]);

  // Real Screen Wake Lock while streaming or recording (honoring studioSettings.advanced.preventSleepWhileStreaming)
  useEffect(() => {
    const shouldLock =
      Boolean(studioSettings.advanced.preventSleepWhileStreaming) && hasAnyBroadcastActive;
    const navWithWakeLock = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (!shouldLock || !navWithWakeLock.wakeLock) return;

    let sentinel: { release: () => Promise<void> } | null = null;
    let cancelled = false;

    const acquire = async () => {
      try {
        const lock = await navWithWakeLock.wakeLock!.request('screen');
        if (cancelled) {
          await lock.release().catch(() => {});
        } else {
          sentinel = lock;
        }
      } catch {
        // Wake lock permission or battery-saver rejection; ignore safely
      }
    };

    void acquire();
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && !sentinel) {
        void acquire();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (sentinel) {
        void sentinel.release().catch(() => {});
        sentinel = null;
      }
    };
  }, [hasAnyBroadcastActive, studioSettings.advanced.preventSleepWhileStreaming]);

  // Real Live Captions via Browser Web Speech API (SpeechRecognition)
  const activeCaptionSourceKey = activeScene?.sources
    .filter((s) => s.type === 'text' && s.liveCaptionConfig)
    .map((s) => `${s.id}:${s.liveCaptionConfig?.language || 'Português (Brasil)'}`)
    .join('|');

  useEffect(() => {
    if (!activeCaptionSourceKey) return;
    const SpeechRecCtor =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRecCtor) return;

    const firstLangLabel = activeCaptionSourceKey.split('|')[0]?.split(':')[1] || '';
    const bcpLang =
      firstLangLabel === 'Inglês (EUA)' || firstLangLabel === 'en-US'
        ? 'en-US'
        : firstLangLabel === 'Espanhol' || firstLangLabel === 'es-ES'
        ? 'es-ES'
        : 'pt-BR';

    const recognition = new SpeechRecCtor() as {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: ((ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };

    recognition.lang = bcpLang;
    recognition.continuous = true;
    recognition.interimResults = true;
    let stopped = false;

    recognition.onresult = (ev) => {
      let transcript = '';
      for (let i = Math.max(0, ev.resultIndex); i < ev.results.length; i++) {
        transcript += ev.results[i][0]?.transcript || '';
      }
      const cleanText = transcript.trim();
      if (!cleanText) return;
      const targetIds = new Set(activeCaptionSourceKey.split('|').map((item) => item.split(':')[0]));
      replaceSceneTransient((prev) => ({
        ...prev,
        scenes: prev.scenes.map((sc) => ({
          ...sc,
          sources: sc.sources.map((src) =>
            targetIds.has(src.id)
              ? { ...src, textContent: cleanText.slice(-160) }
              : src
          ),
        })),
      }));
    };

    recognition.onerror = () => {
      // Stop cleanly if microphone permission or network speech service rejects
    };

    recognition.onend = () => {
      if (!stopped) {
        try {
          recognition.start();
        } catch {
          // Ignore already-started/stopped races
        }
      }
    };

    try {
      recognition.start();
    } catch {
      // Ignore startup failure if browser blocks speech API
    }

    return () => {
      stopped = true;
      try {
        recognition.stop();
      } catch {
        // Ignore
      }
    };
  }, [activeCaptionSourceKey]);

  // Real Network RTT & Downlink Telemetry Probe
  useEffect(() => {
    let isCancelled = false;

    const measureNetwork = async () => {
      const nav = navigator as Navigator & {
        connection?: { rtt?: number; downlink?: number };
      };
      const connRtt = typeof nav.connection?.rtt === 'number' ? nav.connection.rtt : 0;
      const downlinkKbps =
        typeof nav.connection?.downlink === 'number' && nav.connection.downlink > 0
          ? Math.round(nav.connection.downlink * 1000)
          : null;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        networkTelemetryRef.current.networkLatencyMs = 0;
        networkTelemetryRef.current.downlinkKbps = 0;
        return;
      }

      let probeRttMs = connRtt;
      try {
        const start = performance.now();
        const res = await fetch(window.location.origin + '/', {
          method: 'HEAD',
          cache: 'no-store',
        });
        if (res.ok || res.status >= 200) {
          const elapsed = Math.max(1, Math.round(performance.now() - start));
          probeRttMs = connRtt > 0 ? Math.max(elapsed, connRtt) : elapsed;
        }
      } catch {
        probeRttMs = connRtt;
      }

      if (isCancelled) return;
      const prevBaseline = networkTelemetryRef.current.baselineNetworkLatencyMs;
      const nextBaseline =
        probeRttMs > 0
          ? prevBaseline > 0
            ? Math.min(Math.round(prevBaseline * 0.9 + probeRttMs * 0.1), probeRttMs)
            : probeRttMs
          : prevBaseline;
      networkTelemetryRef.current = {
        networkLatencyMs: probeRttMs,
        baselineNetworkLatencyMs: nextBaseline,
        downlinkKbps,
      };
    };

    measureNetwork();
    const interval = setInterval(measureNetwork, 3000);
    window.addEventListener('online', measureNetwork);
    window.addEventListener('offline', measureNetwork);
    return () => {
      isCancelled = true;
      clearInterval(interval);
      window.removeEventListener('online', measureNetwork);
      window.removeEventListener('offline', measureNetwork);
    };
  }, []);

  const appendFailoverEvent = (
    dest: StreamDestination,
    type: FailoverEvent['type'],
    message: string
  ) => {
    const ev: FailoverEvent = {
      id: `fo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      destinationId: dest.id,
      destinationName: dest.name,
      type,
      message,
      timestamp: new Date().toLocaleTimeString('pt-BR'),
    };
    setFailoverEvents((prev) => [ev, ...prev].slice(0, 20));
  };

  useEffect(() => {
    if (!hasActiveStreams) {
      whipBitrateKbpsRef.current = {};
      return;
    }
    let cancelled = false;
    const interval = setInterval(async () => {
      const currentList = destinationsRef.current;
      const cfg = failoverConfigRef.current;
      const statsList = await Promise.all(
        currentList.map(async (d) => (d.isStreaming ? whipStreamer.pollStats(d.id) : null))
      );
      if (cancelled) return;

      const generatedEvents: FailoverEvent[] = [];
      const pushEvent = (
        dest: StreamDestination,
        type: FailoverEvent['type'],
        message: string
      ) => {
        generatedEvents.push({
          id: `fo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          destinationId: dest.id,
          destinationName: dest.name,
          type,
          message,
          timestamp: new Date().toLocaleTimeString('pt-BR'),
        });
      };

      const nextList = currentList.map((d, idx) => {
        if (!d.isStreaming) {
          delete whipBitrateKbpsRef.current[d.id];
          return d;
        }
        const stats = statsList[idx];
        if (!stats) {
          return {
            ...d,
            streamDurationSeconds: d.streamDurationSeconds + 1,
          };
        }

        whipBitrateKbpsRef.current[d.id] = stats.bitrateKbps;

        let nextConnState: StreamDestination['connectionState'] =
          stats.connectionState === 'connected'
            ? d.activeServerRole === 'backup'
              ? 'backup_active'
              : 'connected'
            : stats.connectionState === 'connecting' || stats.connectionState === 'disconnected'
            ? 'reconnecting'
            : 'dropped';

        if (
          (stats.connectionState === 'failed' || stats.connectionState === 'disconnected') &&
          cfg.enabled &&
          d.failoverEnabled !== false
        ) {
          const ticks = (failoverTickMapRef.current[d.id] || 0) + 1;
          failoverTickMapRef.current[d.id] = ticks;
          if (ticks >= cfg.reconnectIntervalSec) {
            failoverTickMapRef.current[d.id] = 0;
            const attempts = d.reconnectAttempts || 0;
            if (attempts < cfg.maxReconnectAttempts) {
              const nextAttempt = attempts + 1;
              pushEvent(
                d,
                'reconnecting',
                `${d.name}: reconectando WHIP (${nextAttempt}/${cfg.maxReconnectAttempts})...`
              );
              void whipStreamer.startSession(d);
              return {
                ...d,
                bytesSent: stats.bytesSent,
                connectionState: 'reconnecting' as const,
                reconnectAttempts: nextAttempt,
                streamDurationSeconds: d.streamDurationSeconds + 1,
              };
            } else if (
              cfg.autoSwitchToBackup &&
              d.backupServerUrl?.trim() &&
              d.activeServerRole !== 'backup' &&
              whipStreamer.isWhipUrl(d.backupServerUrl)
            ) {
              pushEvent(
                d,
                'switched_backup',
                `${d.name}: failover automático para backup WHIP (${d.backupServerUrl})`
              );
              void whipStreamer.startSession({ ...d, serverUrl: d.backupServerUrl });
              return {
                ...d,
                bytesSent: stats.bytesSent,
                connectionState: 'backup_active' as const,
                activeServerRole: 'backup' as const,
                reconnectAttempts: 0,
                lastFailoverAt: Date.now(),
                streamDurationSeconds: d.streamDurationSeconds + 1,
              };
            }
          }
        } else if (stats.connectionState === 'connected') {
          failoverTickMapRef.current[d.id] = 0;
        }

        return {
          ...d,
          bytesSent: stats.bytesSent,
          connectionState: nextConnState,
          streamDurationSeconds: d.streamDurationSeconds + 1,
        };
      });

      setDestinations(nextList);
      if (generatedEvents.length > 0) {
        setFailoverEvents((prev) => [...generatedEvents.reverse(), ...prev].slice(0, 20));
      }
    }, 1000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [hasActiveStreams]);

  // Lower Third auto-hide timer tick
  useEffect(() => {
    if (!activeLowerThirdId) return;
    const item = lowerThirds.find((lt) => lt.id === activeLowerThirdId);
    if (!item || !item.autoHideSeconds || item.autoHideSeconds <= 0) return;

    const timer = setTimeout(() => {
      setActiveLowerThirdId(null);
      setLowerThirds((prev) =>
        prev.map((lt) => (lt.id === activeLowerThirdId ? { ...lt, isActive: false } : lt))
      );
    }, item.autoHideSeconds * 1000);

    return () => clearTimeout(timer);
  }, [activeLowerThirdId, lowerThirds]);

  // --- Handlers ---
  // Strictly executes a Program (PGM) broadcast transition on explicit user/automation trigger.
  const executeBroadcastTransition = (
    targetSceneId: string,
    forceCut = false,
    overrideConfig?: TransitionEffectConfig
  ) => {
    const stagedMatch =
      stagedPreviewScene && stagedPreviewScene.id === targetSceneId
        ? stagedPreviewScene
        : null;

    if (targetSceneId === activeSceneId && !stagedMatch) return;

    const fromScene = scenes.find((s) => s.id === activeSceneId) || activeScene;
    const toScene = stagedMatch || scenes.find((s) => s.id === targetSceneId);

    if (!toScene) return;

    const commitProgramSwitch = () => {
      audioMixer.resumeAudioContext();
      const syncIdsForScene = (sceneToSync: StudioScene) => {
        const ids = new Set<string>();
        sceneToSync.sources.forEach((src) => {
          if (src.audioChannelId) ids.add(src.audioChannelId);
        });
        audioMixer.syncProgramChannels(ids);
      };

      if (stagedMatch && targetSceneId === activeSceneId) {
        syncIdsForScene(stagedMatch);
        commitSceneHistory(
          (prev) => ({
            ...prev,
            scenes: prev.scenes.map((sc) =>
              sc.id === targetSceneId ? stagedMatch : sc
            ),
          }),
          { label: `Apply PVW Grading/Edits to ${toScene.name}` }
        );
        setStagedPreviewScene(null);
        return;
      }

      syncIdsForScene(toScene);
      const prevProgramId = activeSceneId;
      const stagedPrevProgram =
        stagedPreviewScene && stagedPreviewScene.id === prevProgramId
          ? stagedPreviewScene
          : null;
      const prevProgramScene =
        stagedPrevProgram || scenes.find((s) => s.id === prevProgramId);
      setStagedPreviewScene(null);
      replaceSceneTransient((prev) => ({
        ...prev,
        scenes: stagedPrevProgram
          ? prev.scenes.map((sc) =>
              sc.id === prevProgramId ? stagedPrevProgram : sc
            )
          : prev.scenes,
        activeSceneId: targetSceneId,
        selectedSourceId:
          editingBus === 'program'
            ? toScene.sources?.[0]?.id || null
            : prevProgramScene?.sources?.[0]?.id || null,
      }));
      if (prevProgramId && prevProgramId !== targetSceneId) {
        setPreviewSceneId(prevProgramId);
      }

      // Dispatch NDI bidirectional tally lights over network (Program vs Preview)
      scenes.forEach((sc) => {
        const isProgram = sc.id === targetSceneId;
        const isPreview = sc.id === prevProgramId;
        sc.sources.forEach((src) => {
          if (src.type === 'ndi') {
            broadcastCompositor.setNdiTally(src.id, isProgram, isPreview);
          }
        });
      });
    };

    audioMixer.resumeAudioContext();
    const effectiveConfig = overrideConfig || transitionConfig;
    if (forceCut || effectiveConfig.type === 'cut') {
      broadcastCompositor.setPendingSwitchedScene(toScene, fromScene);
      broadcastCompositor.clearTransition();
      commitProgramSwitch();
    } else if (fromScene) {
      broadcastCompositor.startTransition(fromScene, toScene, effectiveConfig, () => {
        commitProgramSwitch();
      });
    } else {
      broadcastCompositor.setPendingSwitchedScene(toScene, fromScene);
      commitProgramSwitch();
    }
  };

  // Strictly updates the Preview (PVW) bus state/canvas without altering Program (PGM).
  const handleCuePreviewScene = (sceneId: string) => {
    if (stagedPreviewScene && stagedPreviewScene.id !== sceneId) {
      setStagedPreviewScene((curr) =>
        curr && curr.id === sceneId ? curr : null
      );
    }
    setPreviewSceneId(sceneId);
    setEditingBus('preview');
    const cuedScene =
      stagedPreviewScene && stagedPreviewScene.id === sceneId
        ? stagedPreviewScene
        : scenes.find((s) => s.id === sceneId);
    setSelectedSourceId(cuedScene?.sources?.[0]?.id || null);

    scenes.forEach((sc) => {
      const isProgram = sc.id === activeSceneId;
      const isPreview = sc.id === sceneId;
      sc.sources.forEach((src) => {
        if (src.type === 'ndi') {
          broadcastCompositor.setNdiTally(src.id, isProgram, isPreview);
        }
      });
    });
  };

  const handleCreateScene = (customName?: string, copyFromPreview?: boolean) => {
    const safeName =
      typeof customName === 'string' && customName.trim()
        ? customName.trim()
        : `Cena ${scenes.length + 1}`;
    const sourceOrigin = copyFromPreview ? previewScene || activeScene : null;
    const clonedSources: StudioSource[] = sourceOrigin
      ? sourceOrigin.sources.map((src, idx) => {
          const newSrcId = `src_${Date.now()}_${idx}_${Math.random().toString(36).substr(2, 4)}`;
          const cloned: StudioSource = {
            ...JSON.parse(JSON.stringify(src)),
            id: newSrcId,
          };
          if (cloned.type === 'ndi' && cloned.ndiConfig) {
            broadcastCompositor.initNdiSourceListener(cloned.id, cloned.ndiConfig);
          }
          return cloned;
        })
      : [];
    const newScene: StudioScene = {
      id: `scene_${Date.now()}`,
      name: safeName,
      sources: clonedSources,
    };
    commitSceneHistory(
      (prev) => ({
        ...prev,
        scenes: [...prev.scenes, newScene],
        selectedSourceId: clonedSources[0]?.id || null,
      }),
      { label: `Create ${newScene.name}` }
    );
    setPreviewSceneId(newScene.id);
    setEditingBus('preview');
  };

  const handleSaveSceneTemplate = (sceneId: string) => {
    const target =
      (hasStagedPreview && previewScene?.id === sceneId ? previewScene : null) ||
      scenes.find((s) => s.id === sceneId);
    if (!target) return;
    const clonedScene: StudioScene = JSON.parse(JSON.stringify(target));
    const template: SavedSceneTemplate = {
      id: `saved_scene_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      name: target.name,
      savedAt: Date.now(),
      scene: clonedScene,
    };
    setSavedScenes((prev) => [template, ...prev.slice(0, 29)]);
  };

  const handleLoadSavedScene = (templateId: string) => {
    const template = savedScenes.find((t) => t.id === templateId);
    if (!template) return;
    const existingChannelIds = new Set(audioChannels.map((ch) => ch.id));
    const newlyCreatedChannels: AudioChannel[] = [];

    const clonedSources: StudioSource[] = template.scene.sources.map((src, idx) => {
      const newSrcId = `src_${Date.now()}_${idx}_${Math.random().toString(36).substr(2, 4)}`;
      const cloned: StudioSource = {
        ...JSON.parse(JSON.stringify(src)),
        id: newSrcId,
      };
      if (cloned.type === 'ndi' && cloned.ndiConfig) {
        broadcastCompositor.initNdiSourceListener(cloned.id, cloned.ndiConfig);
      }
      const needsChannel =
        cloned.type === 'ndi' ||
        cloned.type === 'media_video' ||
        cloned.type === 'video_playlist' ||
        cloned.type === 'media_audio' ||
        cloned.type === 'audio_input' ||
        cloned.type === 'camera';
      if (needsChannel && (!cloned.audioChannelId || !existingChannelIds.has(cloned.audioChannelId))) {
        const chId = `ch_${newSrcId}`;
        const newCh: AudioChannel = {
          id: chId,
          name: cloned.name,
          type:
            cloned.type === 'ndi'
              ? 'ndi'
              : cloned.type === 'media_video' || cloned.type === 'video_playlist' || cloned.type === 'media_audio'
              ? 'media'
              : 'mic',
          volume: 0.85,
          volumeDb: -1.4,
          muted: false,
          solo: false,
          pan: 0,
          monitorMode: 'monitor_and_output',
          peakLevel: 0,
          rmsLevel: 0,
          isClipping: false,
        };
        audioMixer.registerChannel(newCh);
        newlyCreatedChannels.push(newCh);
        existingChannelIds.add(chId);
        cloned.audioChannelId = chId;
      }
      return cloned;
    });

    if (newlyCreatedChannels.length > 0) {
      setAudioChannels((prev) => [...prev, ...newlyCreatedChannels]);
      setAudioConfigRevision((r) => r + 1);
    }

    const loadedScene: StudioScene = {
      id: `scene_${Date.now()}`,
      name: template.name,
      sources: clonedSources,
    };

    commitSceneHistory(
      (prev) => ({
        ...prev,
        scenes: [...prev.scenes, loadedScene],
        selectedSourceId: clonedSources[0]?.id || null,
      }),
      { label: `Load Saved Scene ${loadedScene.name}` }
    );
    setPreviewSceneId(loadedScene.id);
    setEditingBus('preview');
  };

  const handleUpdateSavedScene = (templateId: string) => {
    const sourceScene = previewScene || activeScene;
    if (!sourceScene) return;
    const cloned: StudioScene = JSON.parse(JSON.stringify(sourceScene));
    setSavedScenes((prev) =>
      prev.map((t) =>
        t.id === templateId
          ? { ...t, savedAt: Date.now(), scene: cloned }
          : t
      )
    );
  };

  const handleDeleteSavedScene = (templateId: string) => {
    setSavedScenes((prev) => prev.filter((t) => t.id !== templateId));
  };

  const handleDuplicateScene = (sceneId: string) => {
    const target = scenes.find((s) => s.id === sceneId);
    if (!target) return;
    const duplicate: StudioScene = {
      ...target,
      id: `scene_${Date.now()}`,
      name: `${target.name} (Copy)`,
      sources: target.sources.map((src) => ({
        ...src,
        id: `src_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      })),
    };
    commitSceneHistory(
      (prev) => ({
        ...prev,
        scenes: [...prev.scenes, duplicate],
        selectedSourceId: null,
      }),
      { label: `Duplicate ${target.name}` }
    );
    setPreviewSceneId(duplicate.id);
    setEditingBus('preview');
  };

  const handleDeleteScene = (sceneId: string) => {
    if (scenes.length <= 1) return;
    const target = scenes.find((s) => s.id === sceneId);
    const remaining = scenes.filter((s) => s.id !== sceneId);
    if (target) {
      target.sources.forEach((src) => {
        const usedInRemaining = remaining.some((sc) =>
          sc.sources.some((s) => s.id === src.id)
        );
        if (!usedInRemaining) {
          broadcastCompositor.stopMediaStream(src.id);
          broadcastCompositor.stopNdiSourceListener(src.id);
        }
        if (src.audioChannelId && !src.audioChannelId.startsWith('master')) {
          const chUsedInRemaining = remaining.some((sc) =>
            sc.sources.some((s) => s.audioChannelId === src.audioChannelId)
          );
          if (!chUsedInRemaining) {
            audioMixer.unregisterChannel(src.audioChannelId);
            setAudioChannels((prev) => prev.filter((c) => c.id !== src.audioChannelId));
          }
        }
      });
    }
    if (stagedPreviewScene?.id === sceneId) {
      setStagedPreviewScene(null);
    }
    commitSceneHistory(
      (prev) => {
        if (prev.scenes.length <= 1) return prev;
        const filtered = prev.scenes.filter((s) => s.id !== sceneId);
        return {
          scenes: filtered,
          activeSceneId: prev.activeSceneId === sceneId ? filtered[0].id : prev.activeSceneId,
          selectedSourceId: prev.activeSceneId === sceneId ? null : prev.selectedSourceId,
        };
      },
      { label: `Delete ${target?.name || 'Scene'}` }
    );
    if (previewSceneId === sceneId && remaining.length > 0) {
      const nextActive = activeSceneId === sceneId ? remaining[0].id : activeSceneId;
      const nextPreview = remaining.find((s) => s.id !== nextActive) || remaining[0];
      setPreviewSceneId(nextPreview.id);
    }
  };

  const handleRenameScene = (sceneId: string, newName: string) => {
    commitSceneHistory(
      (prev) => ({
        ...prev,
        scenes: prev.scenes.map((s) => (s.id === sceneId ? { ...s, name: newName } : s)),
      }),
      { label: `Rename Scene to ${newName}` }
    );
  };

  const updateEditingSceneSafely = (
    updater: (scene: StudioScene) => StudioScene,
    historyMeta: { label: string; coalesceKey?: string; coalesceWindowMs?: number },
    overrideSelectedSourceId?: string | null
  ) => {
    const targetSceneId = editingSceneId;
    if (editingBus === 'preview' && targetSceneId === activeSceneId) {
      setStagedPreviewScene((prevStaged) => {
        const base =
          prevStaged && prevStaged.id === targetSceneId
            ? prevStaged
            : previewScene || activeScene;
        return base ? updater(base) : prevStaged;
      });
      if (overrideSelectedSourceId !== undefined) {
        setSelectedSourceId(overrideSelectedSourceId);
      }
      return;
    }

    commitSceneHistory(
      (prev) => ({
        ...prev,
        scenes: prev.scenes.map((sc) => (sc.id === targetSceneId ? updater(sc) : sc)),
        ...(overrideSelectedSourceId !== undefined
          ? { selectedSourceId: overrideSelectedSourceId }
          : {}),
      }),
      historyMeta
    );
    if (stagedPreviewScene && stagedPreviewScene.id === targetSceneId) {
      setStagedPreviewScene((prevStaged) =>
        prevStaged && prevStaged.id === targetSceneId ? updater(prevStaged) : prevStaged
      );
    }
  };

  const updatePreviewSceneSafely = (
    updater: (scene: StudioScene) => StudioScene,
    historyMeta: { label: string; coalesceKey?: string; coalesceWindowMs?: number }
  ) => {
    const targetSceneId = previewScene?.id || activeSceneId;
    if (editingBus !== 'preview') {
      setEditingBus('preview');
    }
    if (targetSceneId === activeSceneId) {
      setStagedPreviewScene((prevStaged) => {
        const base =
          prevStaged && prevStaged.id === targetSceneId
            ? prevStaged
            : previewScene || activeScene;
        return base ? updater(base) : prevStaged;
      });
      return;
    }

    commitSceneHistory(
      (prev) => ({
        ...prev,
        scenes: prev.scenes.map((sc) => (sc.id === targetSceneId ? updater(sc) : sc)),
      }),
      historyMeta
    );
  };

  const getTopToBottomSources = (list: StudioSource[]): StudioSource[] => {
    return [...list].sort(
      (a, b) => (b.horizontalTransform?.zIndex ?? 0) - (a.horizontalTransform?.zIndex ?? 0)
    );
  };

  const normalizeLayerHierarchy = (orderedTopToBottom: StudioSource[]): StudioSource[] => {
    const total = orderedTopToBottom.length;
    return orderedTopToBottom.map((src, idx) => {
      const z = total - idx;
      return {
        ...src,
        horizontalTransform: { ...src.horizontalTransform, zIndex: z },
        verticalTransform: { ...src.verticalTransform, zIndex: z },
      };
    });
  };

  // Source Operations
  const handleAddSource = (newSource: StudioSource, stream?: MediaStream) => {
    if (stream) {
      broadcastCompositor.registerMediaStream(newSource.id, stream);
      // If stream has audio, connect to audio mixer
      if (stream.getAudioTracks().length > 0) {
        const monitorMode: AudioChannel['monitorMode'] =
          newSource.captureConfig?.audioOutputMode === 'Monitorar e enviar para saída' ||
          newSource.type === 'audio_input'
            ? 'monitor_only'
            : 'off';
        const chType: AudioChannel['type'] =
          newSource.audioCaptureConfig?.mode === 'desktop' ||
          newSource.audioCaptureConfig?.mode === 'app'
            ? 'app'
            : 'mic';
        const newAudioCh: AudioChannel = {
          id: `ch_${newSource.id}`,
          name: newSource.type === 'audio_input' ? newSource.name : `${newSource.name} Audio`,
          type: chType,
          volume: 0.85,
          volumeDb: -1.4,
          muted: false,
          solo: false,
          pan: 0,
          monitorMode,
          peakLevel: 0,
          rmsLevel: 0,
          isClipping: false,
        };
        audioMixer.registerChannel(newAudioCh, stream);
        setAudioChannels((prev) => [...prev, newAudioCh]);
        newSource.audioChannelId = newAudioCh.id;
      }
    }

    // Register local Video / Playlist / Audio sources and route their audio into the Audio Mixer
    if ((newSource.type === 'media_video' || newSource.type === 'video_playlist') && newSource.mediaUrl) {
      const videoEl = broadcastCompositor.registerVideoFile(
        newSource.id,
        newSource.mediaUrl,
        newSource.mediaConfig?.loop ?? true,
        newSource.mediaConfig?.isPlaying ?? true
      );
      const newAudioCh: AudioChannel = {
        id: `ch_${newSource.id}`,
        name: `${newSource.name} (Vídeo)`,
        type: 'media',
        volume: 0.85,
        volumeDb: -1.4,
        muted: false,
        solo: false,
        pan: 0,
        monitorMode: 'monitor_and_output',
        peakLevel: 0,
        rmsLevel: 0,
        isClipping: false,
      };
      audioMixer.registerChannel(newAudioCh, undefined, videoEl);
      setAudioChannels((prev) => [...prev, newAudioCh]);
      newSource.audioChannelId = newAudioCh.id;
    } else if (newSource.type === 'media_audio' && newSource.mediaUrl) {
      const audioEl = broadcastCompositor.registerAudioFile(
        newSource.id,
        newSource.mediaUrl,
        newSource.mediaConfig?.loop ?? true,
        newSource.mediaConfig?.isPlaying ?? true
      );
      const newAudioCh: AudioChannel = {
        id: `ch_${newSource.id}`,
        name: `${newSource.name}`,
        type: 'media',
        volume: 0.85,
        volumeDb: -1.4,
        muted: false,
        solo: false,
        pan: 0,
        monitorMode: 'monitor_and_output',
        peakLevel: 0,
        rmsLevel: 0,
        isClipping: false,
      };
      audioMixer.registerChannel(newAudioCh, undefined, audioEl);
      setAudioChannels((prev) => [...prev, newAudioCh]);
      newSource.audioChannelId = newAudioCh.id;
    }

    // If source is an NDI Network Source, initialize listener & register its audio channel
    if (newSource.type === 'ndi' && newSource.ndiConfig) {
      broadcastCompositor.initNdiSourceListener(newSource.id, newSource.ndiConfig);
      if (!newSource.audioChannelId) {
        const newAudioCh: AudioChannel = {
          id: `ch_${newSource.id}`,
          name: `${newSource.name} (NDI)`,
          type: 'ndi',
          volume: 0.8,
          volumeDb: -2.0,
          muted: false,
          solo: false,
          pan: 0,
          monitorMode: 'off',
          peakLevel: 0,
          rmsLevel: 0,
          isClipping: false,
        };
        audioMixer.registerChannel(newAudioCh);
        setAudioChannels((prev) => [...prev, newAudioCh]);
        newSource.audioChannelId = newAudioCh.id;
      }
    }

    const addTarget = pendingVerticalAddTarget;
    if (addTarget) {
      const targetScene =
        addTarget.bus === 'pvw' ? previewScene || activeScene : activeScene;
      const maxExistingZ = targetScene
        ? Math.max(0, ...targetScene.sources.map((s) => s.verticalTransform.zIndex ?? 0))
        : 0;
      const resolvedVerticalTransform: SourceTransform = {
        ...newSource.verticalTransform,
        ...addTarget.verticalTransform,
        visible: true,
        zIndex:
          addTarget.verticalTransform.zIndex !== undefined
            ? addTarget.verticalTransform.zIndex
            : maxExistingZ + 1,
      };
      const targetedSource: StudioSource = {
        ...newSource,
        verticalTransform: resolvedVerticalTransform,
      };

      setPendingVerticalAddTarget(null);
      if (addTarget.bus === 'pvw') {
        setEditingBus('preview');
        updatePreviewSceneSafely(
          (sc) => {
            const maxH = Math.max(
              0,
              ...sc.sources.map((s) => s.horizontalTransform.zIndex ?? 0)
            );
            const readySrc: StudioSource = {
              ...targetedSource,
              horizontalTransform: {
                ...targetedSource.horizontalTransform,
                visible: false,
                zIndex: maxH + 1,
              },
            };
            return { ...sc, sources: [readySrc, ...sc.sources] };
          },
          { label: `Add ${newSource.name} (9:16)` }
        );
        setSelectedSourceId(targetedSource.id);
      } else {
        const targetSceneId = activeSceneId;
        const addSourceToScene = (sc: StudioScene): StudioScene => {
          const maxH = Math.max(
            0,
            ...sc.sources.map((s) => s.horizontalTransform.zIndex ?? 0)
          );
          const readySrc: StudioSource = {
            ...targetedSource,
            horizontalTransform: {
              ...targetedSource.horizontalTransform,
              visible: false,
              zIndex: maxH + 1,
            },
          };
          return { ...sc, sources: [readySrc, ...sc.sources] };
        };
        commitSceneHistory(
          (prev) => ({
            ...prev,
            scenes: prev.scenes.map((sc) =>
              sc.id === targetSceneId ? addSourceToScene(sc) : sc
            ),
            selectedSourceId: targetedSource.id,
          }),
          { label: `Add ${newSource.name} (9:16)` }
        );
        if (stagedPreviewScene && stagedPreviewScene.id === targetSceneId) {
          setStagedPreviewScene((prevStaged) =>
            prevStaged && prevStaged.id === targetSceneId
              ? addSourceToScene(prevStaged)
              : prevStaged
          );
        }
      }
      return;
    }

    updateEditingSceneSafely(
      (sc) => ({
        ...sc,
        sources: normalizeLayerHierarchy([newSource, ...getTopToBottomSources(sc.sources)]),
      }),
      { label: `Add ${newSource.name}` },
      newSource.id
    );
  };

  const handleOpenAddSourceForVerticalSlot = (
    bus: 'pvw' | 'pgm',
    verticalTransform: Partial<SourceTransform>,
    slotLabel?: string,
    initialVerticalPreset: 'full' | 'top_half' | 'bottom_half' | 'custom' = 'custom'
  ) => {
    setEditingSourceTarget(null);
    setPendingVerticalAddTarget({
      bus,
      verticalTransform,
      slotLabel,
      initialVerticalPreset,
    });
    setIsAddSourceOpen(true);
  };

  const handleCloneSourceToVerticalSlot = (
    sourceId: string,
    fromSceneId: string,
    bus: 'pvw' | 'pgm',
    verticalPatch: Partial<SourceTransform>
  ) => {
    const sourceScene =
      (fromSceneId === previewScene?.id ? previewScene : null) ||
      scenes.find((sc) => sc.id === fromSceneId) ||
      previewScene ||
      activeScene;
    const orig = sourceScene?.sources.find((s) => s.id === sourceId);
    if (!orig) return;

    const clonedId = `src_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const liveStream =
      orig.mediaStream instanceof MediaStream
        ? orig.mediaStream
        : broadcastCompositor.getMediaStream(orig.id);
    const clonedStream = liveStream ? liveStream.clone() : null;
    if (clonedStream) {
      broadcastCompositor.registerMediaStream(clonedId, clonedStream);
    }
    if ((orig.type === 'media_video' || orig.type === 'video_playlist') && orig.mediaUrl) {
      broadcastCompositor.registerVideoFile(
        clonedId,
        orig.mediaUrl,
        orig.mediaConfig?.loop ?? true,
        orig.mediaConfig?.isPlaying ?? true,
        true
      );
    } else if (orig.type === 'ndi' && orig.ndiConfig) {
      broadcastCompositor.initNdiSourceListener(clonedId, orig.ndiConfig);
    }

    const targetScene = bus === 'pvw' ? previewScene || activeScene : activeScene;
    const maxV = targetScene
      ? Math.max(0, ...targetScene.sources.map((s) => s.verticalTransform.zIndex ?? 0))
      : 0;
    const maxH = targetScene
      ? Math.max(0, ...targetScene.sources.map((s) => s.horizontalTransform.zIndex ?? 0))
      : 0;

    const clonedSource: StudioSource = {
      ...orig,
      id: clonedId,
      audioChannelId: undefined,
      mediaElement: undefined,
      mediaStream: clonedStream,
      horizontalTransform: {
        ...orig.horizontalTransform,
        visible: false,
        zIndex: maxH + 1,
      },
      verticalTransform: {
        ...orig.verticalTransform,
        ...verticalPatch,
        visible: true,
        locked: false,
        zIndex:
          verticalPatch.zIndex !== undefined ? verticalPatch.zIndex : maxV + 1,
      },
    };

    applySceneBusMutation(
      bus,
      (sc) => ({
        ...sc,
        sources: [clonedSource, ...sc.sources],
      }),
      { label: `Usar ${orig.name} no Layout 9:16` }
    );
    setSelectedSourceId(clonedId);
  };

  const handleUpdateSource = (updatedSource: StudioSource, newStream?: MediaStream) => {
    const prevSource = editingModalSource;
    if (newStream) {
      broadcastCompositor.stopMediaStream(updatedSource.id);
      broadcastCompositor.registerMediaStream(updatedSource.id, newStream);
      if (newStream.getAudioTracks().length > 0 && updatedSource.audioChannelId) {
        const ch = audioChannels.find((c) => c.id === updatedSource.audioChannelId);
        if (ch) audioMixer.registerChannel(ch, newStream);
      }
    }

    if (
      (updatedSource.type === 'media_video' || updatedSource.type === 'video_playlist') &&
      updatedSource.mediaUrl &&
      updatedSource.mediaUrl !== prevSource?.mediaUrl
    ) {
      const videoEl = broadcastCompositor.registerVideoFile(
        updatedSource.id,
        updatedSource.mediaUrl,
        updatedSource.mediaConfig?.loop ?? true,
        updatedSource.mediaConfig?.isPlaying ?? true
      );
      if (updatedSource.audioChannelId) {
        const ch = audioChannels.find((c) => c.id === updatedSource.audioChannelId);
        if (ch) audioMixer.registerChannel(ch, undefined, videoEl);
      }
    } else if (
      updatedSource.type === 'media_audio' &&
      updatedSource.mediaUrl &&
      updatedSource.mediaUrl !== prevSource?.mediaUrl
    ) {
      const audioEl = broadcastCompositor.registerAudioFile(
        updatedSource.id,
        updatedSource.mediaUrl,
        updatedSource.mediaConfig?.loop ?? true,
        updatedSource.mediaConfig?.isPlaying ?? true
      );
      if (updatedSource.audioChannelId) {
        const ch = audioChannels.find((c) => c.id === updatedSource.audioChannelId);
        if (ch) audioMixer.registerChannel(ch, undefined, audioEl);
      }
    } else if (
      (updatedSource.type === 'media_video' ||
        updatedSource.type === 'video_playlist' ||
        updatedSource.type === 'media_audio') &&
      prevSource?.mediaUrl &&
      !updatedSource.mediaUrl?.trim()
    ) {
      broadcastCompositor.stopMediaFile(updatedSource.id);
    } else if (updatedSource.type === 'ndi' && updatedSource.ndiConfig) {
      broadcastCompositor.initNdiSourceListener(updatedSource.id, updatedSource.ndiConfig);
    }

    if (updatedSource.audioChannelId && prevSource && updatedSource.name !== prevSource.name) {
      setAudioChannels((prev) =>
        prev.map((ch) =>
          ch.id === updatedSource.audioChannelId ? { ...ch, name: updatedSource.name } : ch
        )
      );
    }

    const targetSceneId = editingSourceTarget?.sceneId || editingSceneId;
    if (
      (editingBus === 'preview' && targetSceneId === activeSceneId) ||
      (hasStagedPreview && targetSceneId === stagedPreviewScene?.id)
    ) {
      setStagedPreviewScene((prevStaged) => {
        const base =
          prevStaged && prevStaged.id === targetSceneId
            ? prevStaged
            : previewScene || activeScene;
        if (!base) return prevStaged;
        return {
          ...base,
          sources: base.sources.map((src) =>
            src.id === updatedSource.id ? updatedSource : src
          ),
        };
      });
    } else {
      commitSceneHistory(
        (prev) => ({
          ...prev,
          scenes: prev.scenes.map((sc) =>
            sc.id === targetSceneId
              ? {
                  ...sc,
                  sources: sc.sources.map((src) =>
                    src.id === updatedSource.id ? updatedSource : src
                  ),
                }
              : sc
          ),
        }),
        { label: `Editar ${updatedSource.name}` }
      );
      if (stagedPreviewScene && stagedPreviewScene.id === targetSceneId) {
        setStagedPreviewScene((prevStaged) =>
          prevStaged && prevStaged.id === targetSceneId
            ? {
                ...prevStaged,
                sources: prevStaged.sources.map((src) =>
                  src.id === updatedSource.id ? updatedSource : src
                ),
              }
            : prevStaged
        );
      }
    }
  };

  const handleToggleVisibility = (sourceId: string) => {
    updateEditingSceneSafely(
      (sc) => ({
        ...sc,
        sources: sc.sources.map((src) => {
          if (src.id !== sourceId) return src;
          const cur = src.horizontalTransform.visible;
          return {
            ...src,
            horizontalTransform: { ...src.horizontalTransform, visible: !cur },
            verticalTransform: { ...src.verticalTransform, visible: !cur },
          };
        }),
      }),
      { label: 'Toggle Source Visibility' }
    );
  };

  const handleToggleLock = (sourceId: string) => {
    updateEditingSceneSafely(
      (sc) => ({
        ...sc,
        sources: sc.sources.map((src) => {
          if (src.id !== sourceId) return src;
          const cur = src.horizontalTransform.locked;
          return {
            ...src,
            horizontalTransform: { ...src.horizontalTransform, locked: !cur },
            verticalTransform: { ...src.verticalTransform, locked: !cur },
          };
        }),
      }),
      { label: 'Toggle Source Lock' }
    );
  };

  const handleDeleteSource = (sourceId: string) => {
    const targetSceneId = editingSceneId;
    const targetSrc =
      editingScene?.sources.find((src) => src.id === sourceId) ||
      scenes.flatMap((sc) => sc.sources).find((src) => src.id === sourceId);

    const usedInOtherScene = scenes.some(
      (sc) => sc.id !== targetSceneId && sc.sources.some((src) => src.id === sourceId)
    );

    if (targetSrc?.audioChannelId && !targetSrc.audioChannelId.startsWith('master')) {
      const stillUsedElsewhere = scenes.some((sc) =>
        sc.sources.some(
          (src) => src.id !== sourceId && src.audioChannelId === targetSrc.audioChannelId
        )
      );
      if (!stillUsedElsewhere) {
        audioMixer.unregisterChannel(targetSrc.audioChannelId);
        setAudioChannels((prev) => prev.filter((c) => c.id !== targetSrc.audioChannelId));
      }
    }

    if (!usedInOtherScene) {
      broadcastCompositor.stopMediaStream(sourceId);
      broadcastCompositor.stopNdiSourceListener(sourceId);
    }

    // Also strip from stagedPreviewScene if it matches targetSceneId so PGM & PVW stay consistent
    if (stagedPreviewScene && stagedPreviewScene.id === targetSceneId) {
      setStagedPreviewScene((prevStaged) =>
        prevStaged && prevStaged.id === targetSceneId
          ? { ...prevStaged, sources: prevStaged.sources.filter((src) => src.id !== sourceId) }
          : prevStaged
      );
    }

    // Always commit removal to scenes so activeScene (PGM) never keeps a ghost copy playing audio
    commitSceneHistory(
      (prev) => ({
        ...prev,
        scenes: prev.scenes.map((sc) =>
          sc.id === targetSceneId
            ? { ...sc, sources: sc.sources.filter((src) => src.id !== sourceId) }
            : sc
        ),
        ...(selectedSourceId === sourceId ? { selectedSourceId: null } : {}),
      }),
      { label: `Delete ${targetSrc?.name || 'Source'}` }
    );

    if (editingSourceTarget?.sourceId === sourceId) {
      setEditingSourceTarget(null);
    }
    if (transformTarget?.sourceId === sourceId) {
      setTransformTarget(null);
    }
  };

  const handleDuplicateSource = (sourceId: string) => {
    updateEditingSceneSafely(
      (sc) => {
        const ordered = getTopToBottomSources(sc.sources);
        const idx = ordered.findIndex((s) => s.id === sourceId);
        if (idx < 0) return sc;
        const target = ordered[idx];
        const duplicate: StudioSource = {
          ...target,
          id: `src_${Date.now()}`,
          name: `${target.name} (Copy)`,
          horizontalTransform: {
            ...target.horizontalTransform,
            x: target.horizontalTransform.x + 30,
            y: target.horizontalTransform.y + 30,
          },
          verticalTransform: {
            ...target.verticalTransform,
            x: target.verticalTransform.x + 20,
            y: target.verticalTransform.y + 20,
          },
        };
        const nextOrdered = [...ordered];
        nextOrdered.splice(idx, 0, duplicate);
        return {
          ...sc,
          sources: normalizeLayerHierarchy(nextOrdered),
        };
      },
      { label: 'Duplicate Source' }
    );
  };

  const handleMoveSource = (
    sourceId: string,
    direction: 'up' | 'down' | 'top' | 'bottom'
  ) => {
    updateEditingSceneSafely(
      (sc) => {
        const ordered = getTopToBottomSources(sc.sources);
        const idx = ordered.findIndex((s) => s.id === sourceId);
        if (idx < 0) return sc;
        let newIdx = idx;
        if (direction === 'up') newIdx = idx - 1;
        else if (direction === 'down') newIdx = idx + 1;
        else if (direction === 'top') newIdx = 0;
        else if (direction === 'bottom') newIdx = ordered.length - 1;

        if (newIdx < 0 || newIdx >= ordered.length || newIdx === idx) return sc;
        const nextOrdered = [...ordered];
        const [moved] = nextOrdered.splice(idx, 1);
        nextOrdered.splice(newIdx, 0, moved);
        return { ...sc, sources: normalizeLayerHierarchy(nextOrdered) };
      },
      { label: `Reorder Source ${direction}` }
    );
  };

  const handleReorderSource = (draggedId: string, targetId: string) => {
    if (draggedId === targetId) return;
    updateEditingSceneSafely(
      (sc) => {
        const ordered = getTopToBottomSources(sc.sources);
        const fromIdx = ordered.findIndex((s) => s.id === draggedId);
        const toIdx = ordered.findIndex((s) => s.id === targetId);
        if (fromIdx < 0 || toIdx < 0) return sc;
        const nextOrdered = [...ordered];
        const [moved] = nextOrdered.splice(fromIdx, 1);
        nextOrdered.splice(toIdx, 0, moved);
        return { ...sc, sources: normalizeLayerHierarchy(nextOrdered) };
      },
      { label: 'Reorder Source Layer' }
    );
  };

  const handleUpdateColorGrading = (sourceId: string, settings: ColorGradingSettings) => {
    updateEditingSceneSafely(
      (sc) => ({
        ...sc,
        sources: sc.sources.map((src) =>
          src.id === sourceId ? { ...src, colorGrading: settings } : src
        ),
      }),
      {
        label: 'Update Color Grading',
        coalesceKey: `cg:${editingSceneId}:${sourceId}`,
        coalesceWindowMs: 650,
      }
    );
  };

  const handleUpdateSourceFilters = (
    sourceId: string,
    updates: Partial<VisualFiltersSettings>
  ) => {
    updateEditingSceneSafely(
      (sc) => ({
        ...sc,
        sources: sc.sources.map((src) =>
          src.id === sourceId
            ? { ...src, filters: { ...(src.filters ?? DEFAULT_FILTERS), ...updates } }
            : src
        ),
      }),
      {
        label: 'Update Chroma Key / Visual Filters',
        coalesceKey: `flt:${editingSceneId}:${sourceId}`,
        coalesceWindowMs: 650,
      }
    );
  };

  const handleUpdateSourceTransform = (
    sourceId: string,
    format: AspectRatioFormat,
    updates: Partial<StudioSource['horizontalTransform']>
  ) => {
    updateEditingSceneSafely(
      (sc) => ({
        ...sc,
        sources: sc.sources.map((src) => {
          if (src.id !== sourceId) return src;
          if (format === 'horizontal') {
            return { ...src, horizontalTransform: { ...src.horizontalTransform, ...updates } };
          }
          return { ...src, verticalTransform: { ...src.verticalTransform, ...updates } };
        }),
      }),
      {
        label: 'Transform Source Layer',
        coalesceKey: `tf:${editingSceneId}:${sourceId}:${format}`,
        coalesceWindowMs: 650,
      }
    );
  };

  const handleOpenSourceTransformPanel = (
    sourceId: string,
    sceneId?: string,
    format: AspectRatioFormat = 'horizontal',
    bus: 'preview' | 'program' = 'preview'
  ) => {
    setSelectedSourceId(sourceId);
    if (bus === 'program') {
      setEditingBus('program');
    } else if (sceneId) {
      setPreviewSceneId(sceneId);
      setEditingBus('preview');
      if (stagedPreviewScene && stagedPreviewScene.id !== sceneId) {
        setStagedPreviewScene(null);
      }
    }
    if (format === 'vertical') {
      setTransformTarget({
        sourceId,
        format: 'vertical',
        sceneId: bus === 'program' ? activeSceneId : sceneId || previewScene?.id,
      });
      return;
    }
    setColorInspectorTab('transform');
    handleOpenDock('color');
  };

  const handleUpdatePreviewSourceTransform = (
    sourceId: string,
    updates: Partial<StudioSource['horizontalTransform']>
  ) => {
    const targetId = previewScene?.id || activeSceneId;
    updatePreviewSceneSafely(
      (sc) => ({
        ...sc,
        sources: sc.sources.map((src) =>
          src.id === sourceId
            ? { ...src, horizontalTransform: { ...src.horizontalTransform, ...updates } }
            : src
        ),
      }),
      {
        label: 'Transform PVW Source',
        coalesceKey: `pvw-tf:${targetId}:${sourceId}`,
        coalesceWindowMs: 500,
      }
    );
  };

  const handleTogglePreviewVisibility = (sourceId: string) => {
    updatePreviewSceneSafely(
      (sc) => ({
        ...sc,
        sources: sc.sources.map((src) => {
          if (src.id !== sourceId) return src;
          const cur = src.horizontalTransform.visible;
          return {
            ...src,
            horizontalTransform: { ...src.horizontalTransform, visible: !cur },
            verticalTransform: { ...src.verticalTransform, visible: !cur },
          };
        }),
      }),
      { label: 'Toggle PVW Source Visibility' }
    );
  };

  const handleTogglePreviewLock = (sourceId: string) => {
    updatePreviewSceneSafely(
      (sc) => ({
        ...sc,
        sources: sc.sources.map((src) => {
          if (src.id !== sourceId) return src;
          const cur = src.horizontalTransform.locked;
          return {
            ...src,
            horizontalTransform: { ...src.horizontalTransform, locked: !cur },
            verticalTransform: { ...src.verticalTransform, locked: !cur },
          };
        }),
      }),
      { label: 'Toggle PVW Source Lock' }
    );
  };

  const handleMovePreviewSource = (sourceId: string, direction: 'up' | 'down') => {
    updatePreviewSceneSafely(
      (sc) => {
        const ordered = getTopToBottomSources(sc.sources);
        const idx = ordered.findIndex((s) => s.id === sourceId);
        if (idx < 0) return sc;
        const newIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (newIdx < 0 || newIdx >= ordered.length) return sc;
        const nextOrdered = [...ordered];
        const [moved] = nextOrdered.splice(idx, 1);
        nextOrdered.splice(newIdx, 0, moved);
        return { ...sc, sources: normalizeLayerHierarchy(nextOrdered) };
      },
      { label: `Reorder PVW Source ${direction}` }
    );
  };

  const applySceneBusMutation = (
    bus: 'pvw' | 'pgm',
    updater: (scene: StudioScene) => StudioScene,
    historyMeta: { label: string; coalesceKey?: string; coalesceWindowMs?: number }
  ) => {
    if (bus === 'pvw') {
      updatePreviewSceneSafely(updater, historyMeta);
      return;
    }
    const targetSceneId = activeSceneId;
    commitSceneHistory(
      (prev) => ({
        ...prev,
        scenes: prev.scenes.map((sc) => (sc.id === targetSceneId ? updater(sc) : sc)),
      }),
      historyMeta
    );
    if (stagedPreviewScene && stagedPreviewScene.id === targetSceneId) {
      setStagedPreviewScene((prevStaged) =>
        prevStaged && prevStaged.id === targetSceneId ? updater(prevStaged) : prevStaged
      );
    }
  };

  const handleUpdateBusSourceTransform = (
    sourceId: string,
    bus: 'pvw' | 'pgm',
    format: AspectRatioFormat,
    updates: Partial<StudioSource['horizontalTransform']>
  ) => {
    const targetId = bus === 'pvw' ? previewScene?.id || activeSceneId : activeSceneId;
    applySceneBusMutation(
      bus,
      (sc) => ({
        ...sc,
        sources: sc.sources.map((src) => {
          if (src.id !== sourceId) return src;
          return format === 'horizontal'
            ? { ...src, horizontalTransform: { ...src.horizontalTransform, ...updates } }
            : { ...src, verticalTransform: { ...src.verticalTransform, ...updates } };
        }),
      }),
      {
        label: `Transform ${bus.toUpperCase()} ${format === 'vertical' ? '9:16' : '16:9'}`,
        coalesceKey: `${bus}-tf:${targetId}:${sourceId}:${format}`,
        coalesceWindowMs: 500,
      }
    );
  };

  const handleBatchUpdateBusTransforms = (
    bus: 'pvw' | 'pgm',
    format: AspectRatioFormat,
    patches: { sourceId: string; updates: Partial<StudioSource['horizontalTransform']> }[],
    label = 'Aplicar Layout 9:16'
  ) => {
    if (patches.length === 0) return;
    const patchMap = new Map(patches.map((p) => [p.sourceId, p.updates]));
    applySceneBusMutation(
      bus,
      (sc) => ({
        ...sc,
        sources: sc.sources.map((src) => {
          const patch = patchMap.get(src.id);
          if (!patch) return src;
          return format === 'horizontal'
            ? { ...src, horizontalTransform: { ...src.horizontalTransform, ...patch } }
            : { ...src, verticalTransform: { ...src.verticalTransform, ...patch } };
        }),
      }),
      { label }
    );
  };

  const handleToggleBusFormatVisibility = (
    sourceId: string,
    bus: 'pvw' | 'pgm',
    format: AspectRatioFormat
  ) => {
    applySceneBusMutation(
      bus,
      (sc) => ({
        ...sc,
        sources: sc.sources.map((src) => {
          if (src.id !== sourceId) return src;
          if (format === 'horizontal') {
            return {
              ...src,
              horizontalTransform: {
                ...src.horizontalTransform,
                visible: !src.horizontalTransform.visible,
              },
            };
          }
          return {
            ...src,
            verticalTransform: {
              ...src.verticalTransform,
              visible: !src.verticalTransform.visible,
            },
          };
        }),
      }),
      { label: `Visibilidade ${format === 'vertical' ? '9:16' : '16:9'}` }
    );
  };

  const handleToggleBusFormatLock = (
    sourceId: string,
    bus: 'pvw' | 'pgm',
    format: AspectRatioFormat
  ) => {
    applySceneBusMutation(
      bus,
      (sc) => ({
        ...sc,
        sources: sc.sources.map((src) => {
          if (src.id !== sourceId) return src;
          if (format === 'horizontal') {
            return {
              ...src,
              horizontalTransform: {
                ...src.horizontalTransform,
                locked: !src.horizontalTransform.locked,
              },
            };
          }
          return {
            ...src,
            verticalTransform: {
              ...src.verticalTransform,
              locked: !src.verticalTransform.locked,
            },
          };
        }),
      }),
      { label: `Bloqueio ${format === 'vertical' ? '9:16' : '16:9'}` }
    );
  };

  const handleMoveBusFormatSource = (
    sourceId: string,
    bus: 'pvw' | 'pgm',
    format: AspectRatioFormat,
    direction: 'up' | 'down'
  ) => {
    applySceneBusMutation(
      bus,
      (sc) => {
        const key = format === 'horizontal' ? 'horizontalTransform' : 'verticalTransform';
        const ordered = [...sc.sources].sort(
          (a, b) => (b[key]?.zIndex ?? 0) - (a[key]?.zIndex ?? 0)
        );
        const idx = ordered.findIndex((s) => s.id === sourceId);
        if (idx < 0) return sc;
        const newIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (newIdx < 0 || newIdx >= ordered.length) return sc;
        const nextOrdered = [...ordered];
        const [moved] = nextOrdered.splice(idx, 1);
        nextOrdered.splice(newIdx, 0, moved);
        const zById = new Map<string, number>();
        const total = nextOrdered.length;
        nextOrdered.forEach((s, i) => zById.set(s.id, total - i));
        return {
          ...sc,
          sources: sc.sources.map((s) => {
            const nextZ = zById.get(s.id);
            if (nextZ === undefined) return s;
            return format === 'horizontal'
              ? { ...s, horizontalTransform: { ...s.horizontalTransform, zIndex: nextZ } }
              : { ...s, verticalTransform: { ...s.verticalTransform, zIndex: nextZ } };
          }),
        };
      },
      { label: `Ordem Camada ${format === 'vertical' ? '9:16' : '16:9'}` }
    );
  };

  const handleUpdatePreviewSourceText = (sourceId: string, textContent: string) => {
    updatePreviewSceneSafely(
      (sc) => ({
        ...sc,
        sources: sc.sources.map((src) =>
          src.id === sourceId ? { ...src, textContent } : src
        ),
      }),
      { label: 'Edit PVW Source Text' }
    );
  };

  const handleUpdatePreviewMediaPlaying = (sourceId: string, isPlaying: boolean) => {
    broadcastCompositor.setMediaPlayback(sourceId, isPlaying);
    updatePreviewSceneSafely(
      (sc) => ({
        ...sc,
        sources: sc.sources.map((src) =>
          src.id === sourceId && src.mediaConfig
            ? { ...src, mediaConfig: { ...src.mediaConfig, isPlaying } }
            : src
        ),
      }),
      { label: isPlaying ? 'Play PVW Media' : 'Pause PVW Media' }
    );
  };

  const handleUpdatePowerPointConfig = (
    sourceId: string,
    updates: Partial<PowerPointDeckConfig>
  ) => {
    updateEditingSceneSafely(
      (sc) => ({
        ...sc,
        sources: sc.sources.map((src) => {
          if (src.id !== sourceId || !src.powerpointConfig) return src;
          return {
            ...src,
            powerpointConfig: {
              ...src.powerpointConfig,
              ...updates,
            },
          };
        }),
      }),
      {
        label: 'Update Presentation Slide',
        coalesceKey: `ppt:${editingSceneId}:${sourceId}`,
        coalesceWindowMs: 400,
      }
    );
  };

  const handleUpdateMediaConfig = (
    sourceId: string,
    updates: Partial<MediaSourceConfig>
  ) => {
    if (typeof updates.isPlaying === 'boolean') {
      broadcastCompositor.setMediaPlayback(sourceId, updates.isPlaying);
    }
    if (typeof updates.durationSec === 'number') {
      broadcastCompositor.restartMediaPlayback(sourceId);
    }
    if (typeof updates.loop === 'boolean') {
      broadcastCompositor.setMediaLoop(sourceId, updates.loop);
    }

    updateEditingSceneSafely(
      (sc) => ({
        ...sc,
        sources: sc.sources.map((src) => {
          if (src.id !== sourceId || !src.mediaConfig) return src;
          return {
            ...src,
            mediaConfig: {
              ...src.mediaConfig,
              ...updates,
            },
          };
        }),
      }),
      {
        label: 'Update Media Source',
        coalesceKey: `media:${editingSceneId}:${sourceId}`,
        coalesceWindowMs: 400,
      }
    );
  };

  const handleUpdateBusMediaConfig = (
    sourceId: string,
    bus: 'pvw' | 'pgm',
    updates: Partial<MediaSourceConfig>
  ) => {
    const targetScene = bus === 'pvw' ? previewScene || activeScene : activeScene;
    const targetSource = targetScene?.sources.find((s) => s.id === sourceId);
    const mergedCfg: MediaSourceConfig | undefined = targetSource?.mediaConfig
      ? { ...targetSource.mediaConfig, ...updates }
      : undefined;

    if (typeof updates.isPlaying === 'boolean') {
      broadcastCompositor.setMediaPlayback(sourceId, updates.isPlaying);
    }
    if (typeof updates.loop === 'boolean') {
      broadcastCompositor.setMediaLoop(sourceId, updates.loop);
    }
    if (mergedCfg && targetSource && targetSource.type !== 'image') {
      broadcastCompositor.setMediaBounds(sourceId, {
        inPointSec: mergedCfg.inPointSec,
        outPointSec: mergedCfg.outPointSec,
        loop: mergedCfg.loop,
      });
    }

    if (!targetScene) return;
    const applySourceUpdates = (sc: StudioScene): StudioScene => ({
      ...sc,
      sources: sc.sources.map((src) => {
        if (src.id !== sourceId) return src;
        const baseCfg: MediaSourceConfig = src.mediaConfig ?? {
          fileName: src.name,
          mimeType: src.type === 'media_audio' ? 'audio/mpeg' : 'video/mp4',
          aspectFit: 'contain',
          loop: false,
          isPlaying: true,
        };
        return {
          ...src,
          mediaConfig: {
            ...baseCfg,
            ...updates,
          },
        };
      }),
    });

    if (bus === 'pvw') {
      updatePreviewSceneSafely(applySourceUpdates, {
        label: 'Timeline Mídia PVW',
        coalesceKey: `media-pvw:${targetScene.id}:${sourceId}`,
        coalesceWindowMs: 350,
      });
    } else {
      commitSceneHistory(
        (prev) => ({
          ...prev,
          scenes: prev.scenes.map((sc) =>
            sc.id === targetScene.id ? applySourceUpdates(sc) : sc
          ),
        }),
        {
          label: 'Timeline Mídia PGM',
          coalesceKey: `media-pgm:${targetScene.id}:${sourceId}`,
          coalesceWindowMs: 350,
        }
      );
      if (hasStagedPreview && stagedPreviewScene?.id === targetScene.id) {
        setStagedPreviewScene((prevStaged) =>
          prevStaged && prevStaged.id === targetScene.id
            ? applySourceUpdates(prevStaged)
            : prevStaged
        );
      }
    }
  };

  const syncRestoredSnapshotSideEffects = (restored: SceneHistorySnapshot) => {
    const pgmChannelIds = new Set<string>();
    restored.scenes.forEach((sc) => {
      const isProgram = sc.id === restored.activeSceneId;
      sc.sources.forEach((src) => {
        if (isProgram && src.audioChannelId) {
          pgmChannelIds.add(src.audioChannelId);
        }
        if (src.type === 'ndi') {
          if (src.ndiConfig) {
            broadcastCompositor.initNdiSourceListener(src.id, src.ndiConfig);
          }
          broadcastCompositor.setNdiTally(src.id, isProgram, !isProgram);
        }
        if ((src.type === 'media_video' || src.type === 'media_audio') && src.mediaConfig) {
          broadcastCompositor.setMediaLoop(src.id, src.mediaConfig.loop);
          broadcastCompositor.setMediaPlayback(src.id, src.mediaConfig.isPlaying);
        }
      });
    });
    audioMixer.syncProgramChannels(pgmChannelIds);
  };

  const handleUndo = () => {
    const restored = undoSceneHistory();
    if (restored) {
      syncRestoredSnapshotSideEffects(restored);
    }
  };

  const handleRedo = () => {
    const restored = redoSceneHistory();
    if (restored) {
      syncRestoredSnapshotSideEffects(restored);
    }
  };

  // Audio Operations
  const handleVolumeChange = (id: string, vol: number) => {
    audioMixer.updateVolume(id, vol);
    const db = vol > 0.001 ? Math.round(20 * Math.log10(vol) * 10) / 10 : -60;
    if (id.startsWith('master')) {
      setAudioChannels((prev) =>
        prev.map((c) => (c.id.startsWith('master') ? { ...c, volume: vol, volumeDb: db } : c))
      );
      setAudioBusSnapshot(audioMixer.getBusSnapshot());
      return;
    }
    setAudioChannels(
      audioChannels.map((c) => (c.id === id ? { ...c, volume: vol, volumeDb: db } : c))
    );
  };

  const handleToggleMute = (id: string) => {
    const isMuted = audioMixer.toggleMute(id);
    if (id.startsWith('master')) {
      setAudioChannels((prev) =>
        prev.map((c) => (c.id.startsWith('master') ? { ...c, muted: isMuted } : c))
      );
      setAudioBusSnapshot(audioMixer.getBusSnapshot());
      return;
    }
    setAudioChannels(audioChannels.map((c) => (c.id === id ? { ...c, muted: isMuted } : c)));
  };

  const handleMasterVolumeChange = (vol: number) => {
    audioMixer.setMasterVolume(vol);
    const db = vol > 0.001 ? Math.round(20 * Math.log10(vol) * 10) / 10 : -60;
    setAudioChannels((prev) =>
      prev.map((c) => (c.id.startsWith('master') ? { ...c, volume: vol, volumeDb: db } : c))
    );
    setAudioBusSnapshot((prev) => ({ ...prev, masterVolume: vol, masterVolumeDb: db }));
  };

  const handleToggleMasterMute = () => {
    const masters = audioChannels.filter((c) => c.id.startsWith('master'));
    const allMuted = masters.length > 0 && masters.every((m) => m.muted);
    const nextMuted = !allMuted;
    audioMixer.setMasterMuted(nextMuted);
    setAudioChannels((prev) =>
      prev.map((c) => (c.id.startsWith('master') ? { ...c, muted: nextMuted } : c))
    );
    setAudioBusSnapshot((prev) => ({ ...prev, masterMuted: nextMuted }));
    setAudioConfigRevision((r) => r + 1);
  };

  const handlePhoneVolumeChange = (vol: number) => {
    audioMixer.setPhoneVolume(vol);
    const db = vol > 0.001 ? Math.round(20 * Math.log10(vol) * 10) / 10 : -60;
    setAudioBusSnapshot((prev) => ({ ...prev, phoneVolume: vol, phoneVolumeDb: db }));
  };

  const handleTogglePhoneMute = () => {
    const nextMuted = audioMixer.togglePhoneMute();
    setAudioBusSnapshot((prev) => ({ ...prev, phoneMuted: nextMuted }));
  };

  const handleResetLufs = () => {
    audioMixer.resetLufs();
    setAudioBusSnapshot((prev) => ({ ...prev, masterLufs: -60 }));
  };

  const handleToggleSolo = (id: string) => {
    const isSolo = audioMixer.toggleSolo(id);
    setAudioChannels(audioChannels.map((c) => (c.id === id ? { ...c, solo: isSolo } : c)));
  };

  const handlePanChange = (id: string, pan: number) => {
    audioMixer.setPan(id, pan);
    if (id.startsWith('master')) {
      setAudioChannels((prev) =>
        prev.map((c) => (c.id.startsWith('master') ? { ...c, pan } : c))
      );
      setAudioConfigRevision((r) => r + 1);
      return;
    }
    setAudioChannels((prev) => prev.map((c) => (c.id === id ? { ...c, pan } : c)));
    setAudioConfigRevision((r) => r + 1);
  };

  const handleMonitorChange = (id: string, mode: AudioChannel['monitorMode']) => {
    audioMixer.setMonitorMode(id, mode);
    setAudioChannels(audioChannels.map((c) => (c.id === id ? { ...c, monitorMode: mode } : c)));
  };

  const handleAddAppAudio = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) return;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.getVideoTracks().forEach((vt) => {
        vt.stop();
        stream.removeTrack(vt);
      });
      const trackLabel = audioTracks[0]?.label?.trim();
      const newChannel: AudioChannel = {
        id: `app_${Date.now()}`,
        name: trackLabel || 'Áudio de Aba / Sistema',
        type: 'app',
        volume: 0.8,
        volumeDb: -2.0,
        muted: false,
        solo: false,
        pan: 0,
        monitorMode: 'monitor_only',
        peakLevel: 0,
        rmsLevel: 0,
        isClipping: false,
      };
      audioMixer.registerChannel(newChannel, stream);
      setAudioChannels((prev) => [...prev, newChannel]);
      setAudioConfigRevision((r) => r + 1);
    } catch {
      // User cancelled browser audio capture picker
    }
  };

  const handleRemoveAppAudio = (channelId: string) => {
    if (!channelId.startsWith('app_')) return;
    audioMixer.unregisterChannel(channelId);
    setAudioChannels((prev) => prev.filter((c) => c.id !== channelId));
    setAudioConfigRevision((r) => r + 1);
  };

  const handleUpdateDspFilters = (channelId: string, filters: AudioDspFilters) => {
    audioMixer.updateDspFilters(channelId, filters);
    if (channelId.startsWith('master')) {
      setAudioChannels((prev) =>
        prev.map((c) => (c.id.startsWith('master') ? { ...c, dspFilters: filters } : c))
      );
    } else {
      setAudioChannels((prev) =>
        prev.map((c) => (c.id === channelId ? { ...c, dspFilters: filters } : c))
      );
    }
    setAudioConfigRevision((r) => r + 1);
  };

  const handleToggleAutoNormalize = (channelId: string) => {
    const enabled = audioMixer.toggleAutoNormalize(channelId);
    setAudioChannels((prev) =>
      prev.map((c) => (c.id === channelId ? { ...c, autoNormalize: enabled } : c))
    );
    setAudioConfigRevision((r) => r + 1);
  };

  // Lower Third Operations
  const handleToggleLowerThirdOnAir = (id: string) => {
    if (activeLowerThirdId === id) {
      setActiveLowerThirdId(null);
      setLowerThirds(lowerThirds.map((lt) => ({ ...lt, isActive: false })));
    } else {
      setActiveLowerThirdId(id);
      setLowerThirds(lowerThirds.map((lt) => ({ ...lt, isActive: lt.id === id })));
    }
  };

  const handleUpdateLowerThird = (item: LowerThirdItem) => {
    setLowerThirds(lowerThirds.map((lt) => (lt.id === item.id ? item : lt)));
  };

  const handleCreateLowerThird = () => {
    const newLt: LowerThirdItem = {
      id: `lt_${Date.now()}`,
      name: 'New Lower Third',
      title: 'Speaker Name',
      role: 'Broadcast Role',
      company: 'Organization',
      subtitle: 'Live Stream Segment',
      template: 'broadcast_news',
      primaryColor: '#38bdf8',
      secondaryColor: '#1e293b',
      textColor: '#ffffff',
      isActive: false,
      autoHideSeconds: 8,
    };
    setLowerThirds([...lowerThirds, newLt]);
  };

  const handleDeleteLowerThird = (id: string) => {
    setLowerThirds(lowerThirds.filter((lt) => lt.id !== id));
    if (activeLowerThirdId === id) setActiveLowerThirdId(null);
  };

  // Telestrator Operations
  const handleClearDrawings = () => setDrawings([]);
  const handleUndoDrawing = () => setDrawings(drawings.slice(0, -1));

  // Chat Operations
  const handleToggleHighlightComment = (id: string) => {
    if (highlightedCommentId === id) {
      setHighlightedCommentId(null);
      setChatComments(chatComments.map((c) => ({ ...c, isHighlighted: false })));
    } else {
      setHighlightedCommentId(id);
      setChatComments(chatComments.map((c) => ({ ...c, isHighlighted: c.id === id })));
    }
  };

  const handleAddComment = (commentData: Omit<ChatComment, 'id' | 'timestamp' | 'isHighlighted'>) => {
    const newComment: ChatComment = {
      ...commentData,
      id: `chat_${Date.now()}`,
      timestamp: new Date().toLocaleTimeString('en-GB'),
      isHighlighted: false,
    };
    setChatComments([newComment, ...chatComments]);
  };

  // Studio Automations (If-This-Then-That) Execution & Management
  const executeAutomationAction = (rule: StudioAutomationRule, sourceLabel: string) => {
    const now = Date.now();
    const timestamp = new Date().toLocaleTimeString('en-GB');
    let summary = '';

    switch (rule.actionType) {
      case 'switch_scene': {
        const targetScene = scenes.find((s) => s.id === rule.actionSceneId) || scenes[0];
        if (targetScene) {
          executeBroadcastTransition(targetScene.id, false);
          summary = `${sourceLabel} -> Switched to ${targetScene.name}`;
        }
        break;
      }
      case 'toggle_audio_mute': {
        const targetCh = audioChannels.find((c) => c.id === rule.actionChannelId);
        if (targetCh) {
          const muted = Boolean(rule.actionMuteState);
          audioMixer.setChannelMuted(targetCh.id, muted);
          setAudioChannels((prev) =>
            prev.map((c) => (c.id === targetCh.id ? { ...c, muted } : c))
          );
          summary = `${sourceLabel} -> ${muted ? 'Muted' : 'Unmuted'} ${targetCh.name}`;
        }
        break;
      }
      case 'show_lower_third': {
        const targetLt = lowerThirds.find((l) => l.id === rule.actionLowerThirdId) || lowerThirds[0];
        if (targetLt) {
          setActiveLowerThirdId(targetLt.id);
          setLowerThirds((prev) =>
            prev.map((lt) => ({ ...lt, isActive: lt.id === targetLt.id }))
          );
          summary = `${sourceLabel} -> Lower Third ON-AIR (${targetLt.name})`;
        }
        break;
      }
      case 'hide_lower_third': {
        setActiveLowerThirdId(null);
        setLowerThirds((prev) => prev.map((lt) => ({ ...lt, isActive: false })));
        summary = `${sourceLabel} -> Lower Third OFF-AIR`;
        break;
      }
      case 'start_recording': {
        if (!recordingH.isRecording) handleToggleRecord('horizontal');
        if (!recordingV.isRecording) handleToggleRecord('vertical');
        summary = `${sourceLabel} -> Started Dual Recording`;
        break;
      }
      case 'stop_recording': {
        if (recordingH.isRecording) handleToggleRecord('horizontal');
        if (recordingV.isRecording) handleToggleRecord('vertical');
        summary = `${sourceLabel} -> Stopped Dual Recording`;
        break;
      }
      case 'play_test_tone': {
        audioMixer.playTestTone(880, 180);
        summary = `${sourceLabel} -> Cue Chime (880 Hz)`;
        break;
      }
    }

    if (!summary) return;

    setAutomationRules((prev) =>
      prev.map((r) =>
        r.id === rule.id
          ? { ...r, lastTriggeredAt: now, triggerCount: (r.triggerCount || 0) + 1 }
          : r
      )
    );
    setAutomationLogs((prev) =>
      [
        {
          id: `log_${now}_${Math.random().toString(36).slice(2, 5)}`,
          ruleId: rule.id,
          ruleName: rule.name,
          timestamp,
          summary,
        },
        ...prev,
      ].slice(0, 12)
    );
  };

  const prevAutoStateRef = useRef<{
    isLive: boolean;
    isRecording: boolean;
    activeSceneId: string;
    audioMatched: Record<string, boolean>;
  }>({
    isLive: false,
    isRecording: false,
    activeSceneId: activeSceneId,
    audioMatched: {},
  });

  useEffect(() => {
    const isLiveNow = destinations.some((d) => d.isStreaming);
    const isRecNow = recordingH.isRecording || recordingV.isRecording;
    const prev = prevAutoStateRef.current;
    const now = Date.now();

    for (const rule of automationRules) {
      if (!rule.enabled) {
        delete prev.audioMatched[rule.id];
        continue;
      }

      const cooldownElapsed = now - (rule.lastTriggeredAt || 0) >= (rule.cooldownMs || 2000);
      let shouldFire = false;

      if (rule.triggerType === 'audio_above_threshold' || rule.triggerType === 'audio_below_threshold') {
        const ch = audioChannels.find((c) => c.id === rule.triggerChannelId);
        if (ch && !ch.muted && ch.volume > 0.001) {
          const db = ch.peakLevel > 0.0001 ? 20 * Math.log10(ch.peakLevel) : -60;
          const thr = rule.triggerThresholdDb ?? -24;
          const matchedNow =
            rule.triggerType === 'audio_above_threshold' ? db >= thr : db <= thr;
          const wasMatched = Boolean(prev.audioMatched[rule.id]);
          prev.audioMatched[rule.id] = matchedNow;
          if (matchedNow && !wasMatched && cooldownElapsed) {
            shouldFire = true;
          }
        } else {
          prev.audioMatched[rule.id] = false;
        }
      } else if (rule.triggerType === 'stream_started') {
        if (isLiveNow && !prev.isLive && cooldownElapsed) shouldFire = true;
      } else if (rule.triggerType === 'stream_stopped') {
        if (!isLiveNow && prev.isLive && cooldownElapsed) shouldFire = true;
      } else if (rule.triggerType === 'recording_started') {
        if (isRecNow && !prev.isRecording && cooldownElapsed) shouldFire = true;
      } else if (rule.triggerType === 'scene_activated') {
        if (
          activeSceneId !== prev.activeSceneId &&
          activeSceneId === rule.triggerSceneId &&
          cooldownElapsed
        ) {
          shouldFire = true;
        }
      }

      if (shouldFire) {
        executeAutomationAction(rule, 'Auto Trigger');
      }
    }

    prev.isLive = isLiveNow;
    prev.isRecording = isRecNow;
    prev.activeSceneId = activeSceneId;
  }, [audioChannels, activeSceneId, destinations, recordingH.isRecording, recordingV.isRecording, automationRules]);

  // Automatic Audio-Driven Scene Switching ("Auto corte")
  useEffect(() => {
    if (!autoCutEnabled || scenes.length < 2) return;
    const now = Date.now();
    if (now - lastAutoCutAtRef.current < autoCutCooldownMs) return;

    const sourceChannels = audioChannels.filter((c) => !c.id.startsWith('master'));
    if (sourceChannels.length === 0) return;

    let loudestChannel: AudioChannel | null = null;
    let loudestDb = -Infinity;

    for (const ch of sourceChannels) {
      if (ch.muted || ch.volume <= 0.001) continue;
      const db = ch.peakLevel > 0.0001 ? 20 * Math.log10(ch.peakLevel) : -60;
      if (db >= autoCutThresholdDb && db > loudestDb) {
        loudestDb = db;
        loudestChannel = ch;
      }
    }

    if (!loudestChannel) return;
    const chIdx = sourceChannels.findIndex((c) => c.id === loudestChannel.id);
    const mappedSceneId =
      autoCutMapping[loudestChannel.id] ||
      scenes[chIdx % scenes.length]?.id ||
      activeSceneId;

    if (mappedSceneId && mappedSceneId !== activeSceneId) {
      lastAutoCutAtRef.current = now;
      executeBroadcastTransition(mappedSceneId, false);
    }
  }, [
    autoCutEnabled,
    autoCutThresholdDb,
    autoCutCooldownMs,
    autoCutMapping,
    audioChannels,
    scenes,
    activeSceneId,
  ]);

  const handleAddAutomationRule = (rule: StudioAutomationRule) => {
    setAutomationRules((prev) => [...prev, rule]);
  };

  const handleUpdateAutomationRule = (updated: StudioAutomationRule) => {
    setAutomationRules((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
  };

  const handleDeleteAutomationRule = (ruleId: string) => {
    setAutomationRules((prev) => prev.filter((r) => r.id !== ruleId));
  };

  const handleTestAutomationRule = (ruleId: string) => {
    const rule = automationRules.find((r) => r.id === ruleId);
    if (rule) executeAutomationAction(rule, 'Manual Test');
  };

  const handleClearAutomationLogs = () => setAutomationLogs([]);

  // Recording & Streaming
  const handleToggleRecord = (format: AspectRatioFormat) => {
    if (format === 'horizontal') {
      if (recordingH.isRecording) {
        broadcastCompositor.stopRecording('horizontal');
        setRecordingH((prev) => ({ ...prev, isRecording: false }));
      } else {
        const ok = broadcastCompositor.startRecording(
          'horizontal',
          (blob) => {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `kontrast_16x9_broadcast_${Date.now()}.webm`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
          },
          (totalBytes) => {
            setRecordingH((prev) => ({ ...prev, fileSizeBytes: totalBytes }));
          }
        );
        if (ok) {
          setRecordingH((prev) => ({ ...prev, isRecording: true, durationSeconds: 0, fileSizeBytes: 0 }));
        }
      }
    } else {
      if (recordingV.isRecording) {
        broadcastCompositor.stopRecording('vertical');
        setRecordingV((prev) => ({ ...prev, isRecording: false }));
      } else {
        const ok = broadcastCompositor.startRecording(
          'vertical',
          (blob) => {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `kontrast_9x16_vertical_${Date.now()}.webm`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
          },
          (totalBytes) => {
            setRecordingV((prev) => ({ ...prev, fileSizeBytes: totalBytes }));
          }
        );
        if (ok) {
          setRecordingV((prev) => ({ ...prev, isRecording: true, durationSeconds: 0, fileSizeBytes: 0 }));
        }
      }
    }
  };

  const startRealWhipDestination = async (dest: StreamDestination) => {
    const res = await whipStreamer.startSession(dest, (pcState) => {
      setDestinations((prev) =>
        prev.map((d) =>
          d.id === dest.id && d.isStreaming
            ? {
                ...d,
                connectionState:
                  pcState === 'connected'
                    ? 'connected'
                    : pcState === 'connecting' || pcState === 'disconnected'
                    ? 'reconnecting'
                    : 'dropped',
              }
            : d
        )
      );
    });
    if (!res.ok) {
      setMultistreamLimitAlert(
        res.error || 'Configure um endpoint WebRTC WHIP (https://) válido para transmitir.'
      );
      setDocks((prev) => ({
        ...prev,
        multistream: { ...prev.multistream, isOpen: true },
      }));
      return false;
    }
    delete failoverTickMapRef.current[dest.id];
    setDestinations((prev) =>
      prev.map((d) =>
        d.id === dest.id
          ? {
              ...d,
              isStreaming: true,
              connectionState: 'connected',
              activeServerRole: 'primary',
              reconnectAttempts: 0,
              streamDurationSeconds: 0,
              bytesSent: 0,
            }
          : d
      )
    );
    return true;
  };

  const handleToggleStream = async (format: AspectRatioFormat) => {
    const anyInFormat = destinations.some((d) => d.targetFormat === format && d.isStreaming);
    if (anyInFormat) {
      setMultistreamLimitAlert(null);
      const toStop = destinations.filter((d) => d.targetFormat === format && d.isStreaming);
      await Promise.all(toStop.map((d) => whipStreamer.stopSession(d.id)));
      setDestinations((prev) =>
        prev.map((d) => {
          if (d.targetFormat !== format) return d;
          delete failoverTickMapRef.current[d.id];
          delete whipBitrateKbpsRef.current[d.id];
          return {
            ...d,
            isStreaming: false,
            connectionState: 'standby',
            activeServerRole: 'primary',
            reconnectAttempts: 0,
          };
        })
      );
      return;
    }

    const activeOtherCount = destinations.filter(
      (d) => d.targetFormat !== format && d.isStreaming
    ).length;
    const remainingSlots = Math.max(0, MAX_SIMULTANEOUS_MULTISTREAM - activeOtherCount);
    const candidates = destinations.filter((d) => d.targetFormat === format && !d.isStreaming);

    if (remainingSlots === 0 && candidates.length > 0) {
      setMultistreamLimitAlert(
        `Limite de capacidade atingido: máximo de ${MAX_SIMULTANEOUS_MULTISTREAM} plataformas em simultâneo. Pare um destino ativo para liberar vaga.`
      );
      return;
    }

    setMultistreamLimitAlert(null);
    const toStart = candidates.slice(0, remainingSlots);
    for (const dest of toStart) {
      await startRealWhipDestination(dest);
    }
  };

  const handleToggleStreamBoth = async () => {
    const anyStreaming = destinations.some((d) => d.isStreaming);
    if (anyStreaming) {
      setMultistreamLimitAlert(null);
      failoverTickMapRef.current = {};
      whipBitrateKbpsRef.current = {};
      await whipStreamer.stopAll();
      setDestinations((prev) =>
        prev.map((d) => ({
          ...d,
          isStreaming: false,
          connectionState: 'standby',
          activeServerRole: 'primary',
          reconnectAttempts: 0,
        }))
      );
      return;
    }

    const checked = destinations.filter((d) => d.includeInGlobalStream ?? true);
    const fallback =
      checked.length > 0 ? checked : destinations.length > 0 ? [destinations[0]] : [];
    const toStart = fallback.slice(0, MAX_SIMULTANEOUS_MULTISTREAM);

    if (fallback.length > MAX_SIMULTANEOUS_MULTISTREAM) {
      setMultistreamLimitAlert(
        `Iniciados os ${MAX_SIMULTANEOUS_MULTISTREAM} primeiros destinos marcados (limite máximo de ${MAX_SIMULTANEOUS_MULTISTREAM} em simultâneo).`
      );
    } else {
      setMultistreamLimitAlert(null);
    }

    failoverTickMapRef.current = {};
    for (const dest of toStart) {
      await startRealWhipDestination(dest);
    }
  };

  const handleRestorePrimaryServer = async (destinationId: string) => {
    const target = destinations.find((d) => d.id === destinationId);
    if (!target) return;
    delete failoverTickMapRef.current[destinationId];
    if (target.isStreaming) {
      await whipStreamer.startSession(target);
    }
    setDestinations((prev) =>
      prev.map((d) =>
        d.id === destinationId
          ? {
              ...d,
              connectionState: d.isStreaming ? 'connected' : 'standby',
              activeServerRole: 'primary',
              reconnectAttempts: 0,
            }
          : d
      )
    );
    appendFailoverEvent(
      target,
      'manual_restore',
      `${target.name}: restaurado manualmente para o servidor WHIP primário.`
    );
  };

  const handleToggleRecordBoth = () => {
    const anyRecording = recordingH.isRecording || recordingV.isRecording;
    if (anyRecording) {
      if (recordingH.isRecording) handleToggleRecord('horizontal');
      if (recordingV.isRecording) handleToggleRecord('vertical');
    } else {
      handleToggleRecord('horizontal');
      handleToggleRecord('vertical');
    }
  };

  const cleanupPipSession = useCallback(() => {
    if (pipStreamRef.current) {
      pipStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      });
      pipStreamRef.current = null;
    }
    if (pipVideoRef.current) {
      try {
        pipVideoRef.current.srcObject = null;
        pipVideoRef.current.remove();
      } catch {
        // Ignore
      }
      pipVideoRef.current = null;
    }
    setIsVirtualCamActive(false);
  }, []);

  const handleToggleVirtualCam = async () => {
    if (isVirtualCamActive || document.pictureInPictureElement) {
      if (document.pictureInPictureElement) {
        try {
          await document.exitPictureInPicture();
        } catch {
          // Ignore
        }
      }
      cleanupPipSession();
      return;
    }

    if (!document.pictureInPictureEnabled) {
      setMultistreamLimitAlert('Picture-in-Picture não é suportado ou está bloqueado neste navegador.');
      return;
    }

    const stream = broadcastCompositor.getVirtualCameraStream('horizontal');
    if (!stream || stream.getVideoTracks().length === 0) {
      setMultistreamLimitAlert('Canvas do Programa (PGM) indisponível para saída Picture-in-Picture.');
      return;
    }

    try {
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;
      video.className = 'fixed w-px h-px opacity-0 pointer-events-none';
      video.srcObject = stream;
      document.body.appendChild(video);

      pipVideoRef.current = video;
      pipStreamRef.current = stream;

      video.addEventListener(
        'leavepictureinpicture',
        () => {
          cleanupPipSession();
        },
        { once: true }
      );

      await video.play();
      await video.requestPictureInPicture();
      setIsVirtualCamActive(true);
    } catch (err) {
      cleanupPipSession();
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível abrir a janela Picture-in-Picture.';
      setMultistreamLimitAlert(`Saída PiP: ${msg}`);
    }
  };

  const handleToggleFadeToBlack = () => {
    const next = !isFadeToBlack;
    setIsFadeToBlack(next);
    broadcastCompositor.setFadeToBlack(next);
  };

  const buildOverlayOptions = (): OverlayOptionItem[] => {
    void overlayUiRevision;
    const items: OverlayOptionItem[] = lowerThirds.map((lt) => ({
      key: `lt_${lt.id}`,
      label: lt.title ? `${lt.name} (${lt.title})` : lt.name,
      category: 'Lower Third',
      target: { kind: 'lower_third', id: lt.id, label: lt.name },
      isActive: activeLowerThirdId === lt.id,
    }));

    items.push({
      key: 'ov_chat',
      label: 'Chat em Destaque',
      category: 'Broadcast',
      target: { kind: 'chat', label: 'Chat em Destaque' },
      isActive: Boolean(highlightedCommentId),
    });

    const sb = broadcastCompositor.getScoreboard();
    items.push({
      key: 'ov_scoreboard',
      label: 'Placar Esportivo',
      category: 'Broadcast',
      target: { kind: 'scoreboard', label: 'Placar Esportivo' },
      isActive: Boolean(sb?.enabled),
    });

    const nt = broadcastCompositor.getNewsTicker();
    items.push({
      key: 'ov_ticker',
      label: 'Ticker de Notícias',
      category: 'Broadcast',
      target: { kind: 'ticker', label: 'Ticker de Notícias' },
      isActive: Boolean(nt?.enabled),
    });

    const rp = broadcastCompositor.getReplayState();
    items.push({
      key: 'ov_replay',
      label: 'Replay Instantâneo',
      category: 'Broadcast',
      target: { kind: 'replay', label: 'Replay' },
      isActive: Boolean(rp?.isActive),
    });

    return items;
  };

  const handleAssignOverlaySlot = (slot: 1 | 2 | 3 | 4, target: OverlayBindingTarget | null) => {
    setOverlaySlots((prev) => prev.map((s) => (s.slot === slot ? { ...s, target } : s)));
  };

  const handleToggleOverlaySlot = (slot: 1 | 2 | 3 | 4) => {
    const found = overlaySlots.find((s) => s.slot === slot);
    if (!found?.target) return;
    const t = found.target;

    switch (t.kind) {
      case 'lower_third': {
        handleToggleLowerThirdOnAir(t.id);
        break;
      }
      case 'chat': {
        if (highlightedCommentId) {
          handleToggleHighlightComment(highlightedCommentId);
        } else if (chatComments[0]) {
          handleToggleHighlightComment(chatComments[0].id);
        }
        break;
      }
      case 'scoreboard': {
        const cur = broadcastCompositor.getScoreboard();
        if (cur) {
          broadcastCompositor.setScoreboard({ ...cur, enabled: !cur.enabled });
        } else {
          broadcastCompositor.setScoreboard({
            enabled: true,
            sport: 'soccer',
            teamA: { name: 'Time A', shortName: 'TMA', score: 0, color: '#ef4444' },
            teamB: { name: 'Time B', shortName: 'TMB', score: 0, color: '#3b82f6' },
            period: '1º TEMPO',
            matchMinutes: 0,
            matchSeconds: 0,
            isClockRunning: false,
            style: 'champions_broadcast',
          });
        }
        setOverlayUiRevision((r) => r + 1);
        break;
      }
      case 'ticker': {
        const cur = broadcastCompositor.getNewsTicker();
        if (cur) {
          broadcastCompositor.setNewsTicker({ ...cur, enabled: !cur.enabled });
        } else {
          broadcastCompositor.setNewsTicker({
            enabled: true,
            badgeText: 'AO VIVO',
            badgeColor: '#dc2626',
            items: ['TRANSMISSÃO AO VIVO — KONTRAST LIVE STUDIO'],
            speed: 80,
            textColor: '#f8fafc',
            bgColor: 'rgba(9, 13, 22, 0.95)',
          });
        }
        setOverlayUiRevision((r) => r + 1);
        break;
      }
      case 'replay': {
        const cur = broadcastCompositor.getReplayState();
        if (cur) {
          broadcastCompositor.setReplayState({ ...cur, isActive: !cur.isActive });
        } else {
          broadcastCompositor.setReplayState({
            isActive: true,
            speed: 0.5,
            label: 'REPLAY',
          });
        }
        setOverlayUiRevision((r) => r + 1);
        break;
      }
    }
  };

  // Transitions (Cut, Auto, T-Bar) — Explicit User Triggers
  const handleTransitionCut = () => {
    const targetScene =
      hasStagedPreview && previewScene
        ? previewScene
        : previewScene && previewScene.id !== activeSceneId
        ? previewScene
        : scenes[(scenes.findIndex((s) => s.id === activeSceneId) + 1) % scenes.length];
    if (targetScene && (targetScene.id !== activeSceneId || hasStagedPreview)) {
      executeBroadcastTransition(targetScene.id, true);
    }
  };

  const handleTransitionAuto = () => {
    const targetScene =
      hasStagedPreview && previewScene
        ? previewScene
        : previewScene && previewScene.id !== activeSceneId
        ? previewScene
        : scenes[(scenes.findIndex((s) => s.id === activeSceneId) + 1) % scenes.length];
    if (targetScene && (targetScene.id !== activeSceneId || hasStagedPreview)) {
      executeBroadcastTransition(targetScene.id, false);
    }
  };

  const handleTBarChange = (progress: number) => {
    const stagedMatch =
      hasStagedPreview && stagedPreviewScene && stagedPreviewScene.id === activeSceneId
        ? stagedPreviewScene
        : null;
    const nextScene =
      stagedMatch ||
      (previewScene && previewScene.id !== activeSceneId
        ? previewScene
        : scenes[(scenes.findIndex((s) => s.id === activeSceneId) + 1) % scenes.length]);
    const fromScene = activeScene;

    if (!nextScene || !fromScene || (nextScene.id === fromScene.id && !stagedMatch)) return;

    if (progress >= 1) {
      audioMixer.resumeAudioContext();
      const nextPgmIds = new Set<string>();
      nextScene.sources.forEach((src) => {
        if (src.audioChannelId) nextPgmIds.add(src.audioChannelId);
      });
      audioMixer.syncProgramChannels(nextPgmIds);
      broadcastCompositor.setPendingSwitchedScene(nextScene, fromScene);
      broadcastCompositor.clearTransition();
      if (stagedMatch && nextScene.id === activeSceneId) {
        commitSceneHistory(
          (prev) => ({
            ...prev,
            scenes: prev.scenes.map((sc) =>
              sc.id === activeSceneId ? stagedMatch : sc
            ),
          }),
          { label: `Apply PVW Grading/Edits to ${nextScene.name}` }
        );
        setStagedPreviewScene(null);
        return;
      }

      const prevProgramId = fromScene.id;
      const stagedPrevProgram =
        stagedPreviewScene && stagedPreviewScene.id === prevProgramId
          ? stagedPreviewScene
          : null;
      const prevProgramScene =
        stagedPrevProgram || scenes.find((s) => s.id === prevProgramId);
      setStagedPreviewScene(null);
      replaceSceneTransient((prev) => ({
        ...prev,
        scenes: stagedPrevProgram
          ? prev.scenes.map((sc) =>
              sc.id === prevProgramId ? stagedPrevProgram : sc
            )
          : prev.scenes,
        activeSceneId: nextScene.id,
        selectedSourceId:
          editingBus === 'program'
            ? nextScene.sources?.[0]?.id || null
            : prevProgramScene?.sources?.[0]?.id || null,
      }));
      if (prevProgramId !== nextScene.id) {
        setPreviewSceneId(prevProgramId);
      }
      scenes.forEach((sc) => {
        const isProgram = sc.id === nextScene.id;
        const isPreview = sc.id === prevProgramId;
        sc.sources.forEach((src) => {
          if (src.type === 'ndi') {
            broadcastCompositor.setNdiTally(src.id, isProgram, isPreview);
          }
        });
      });
    } else if (progress <= 0) {
      broadcastCompositor.clearTransition();
    } else {
      broadcastCompositor.setManualTBar(fromScene, nextScene, transitionConfig, progress);
    }
  };

  // Global Broadcast Keyboard Controller & Shortcuts (via latest ref to prevent stale preview/scene state)
  const keyboardHandlersRef = useRef({
    scenes,
    audioChannels,
    lowerThirds,
    activeLowerThirdId,
    handleUndo,
    handleRedo,
    handleCuePreviewScene,
    executeBroadcastTransition,
    handleTransitionCut,
    handleTransitionAuto,
    handleToggleMute,
    handleToggleLowerThirdOnAir,
    handleToggleStreamBoth,
    handleToggleRecordBoth,
  });
  keyboardHandlersRef.current = {
    scenes,
    audioChannels,
    lowerThirds,
    activeLowerThirdId,
    handleUndo,
    handleRedo,
    handleCuePreviewScene,
    executeBroadcastTransition,
    handleTransitionCut,
    handleTransitionAuto,
    handleToggleMute,
    handleToggleLowerThirdOnAir,
    handleToggleStreamBoth,
    handleToggleRecordBoth,
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!studioSettingsRef.current.hotkeys.enableGlobalHotkeys) return;
      const h = keyboardHandlersRef.current;
      const target = e.target as HTMLElement | null;
      const isTextEditingTarget =
        target &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          (target.tagName === 'INPUT' &&
            !['range', 'checkbox', 'radio', 'button', 'color'].includes(
              (target as HTMLInputElement).type
            )));

      if (studioSettingsRef.current.hotkeys.disableWhileTyping && isTextEditingTarget) {
        return;
      }

      // Ctrl+Z / Cmd+Z: Undo | Ctrl+Shift+Z / Cmd+Shift+Z: Redo
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z') {
        if (isTextEditingTarget) return;
        e.preventDefault();
        if (e.shiftKey) {
          h.handleRedo();
        } else {
          h.handleUndo();
        }
        return;
      }

      // Ignore remaining shortcuts if focus is in any input, textarea, select, or editable element
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      // 1 - 9: Cue Scene in Preview (Shift+1-9 for direct Hard CUT to Program)
      if (!e.ctrlKey && !e.altKey && !e.metaKey && e.key >= '1' && e.key <= '9') {
        const idx = parseInt(e.key, 10) - 1;
        if (idx < h.scenes.length) {
          e.preventDefault();
          if (e.shiftKey) {
            h.executeBroadcastTransition(h.scenes[idx].id, true);
          } else {
            h.handleCuePreviewScene(h.scenes[idx].id);
          }
        }
      }

      // Alt + 1 - 8: Trigger Soundboard Audio FX
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key >= '1' && e.key <= '8') {
        const soundIdx = parseInt(e.key, 10) - 1;
        if (soundIdx < SOUND_EFFECTS.length) {
          e.preventDefault();
          broadcastSoundboard.play(SOUND_EFFECTS[soundIdx].id);
        }
      }

      // Space: Hard CUT (Preview -> Program)
      if (e.code === 'Space' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        h.handleTransitionCut();
      }

      // Enter: Auto Transition (Preview -> Program)
      if (e.code === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        h.handleTransitionAuto();
      }

      // M: Mute Master Audio
      if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        const master =
          h.audioChannels.find((c) => c.id.startsWith('master')) || h.audioChannels[0];
        if (master) h.handleToggleMute(master.id);
      }

      // L: Lower Third On-Air toggle
      if ((e.key === 'l' || e.key === 'L') && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        if (h.lowerThirds.length > 0) {
          h.handleToggleLowerThirdOnAir(h.activeLowerThirdId || h.lowerThirds[0].id);
        }
      }

      // C: Open Color Grading & Video Scopes Dock (targeting Preview PVW bus)
      if ((e.key === 'c' || e.key === 'C') && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setEditingBus('preview');
        setDocks((prev) => ({
          ...prev,
          color: { ...prev.color, isOpen: true },
        }));
      }

      // T: Open Visual Transitions Gallery
      if ((e.key === 't' || e.key === 'T') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setIsTransitionsGalleryOpen((prev) => !prev);
      }

      // Ctrl+S: Toggle Live Multistream
      if ((e.key === 's' || e.key === 'S') && (e.ctrlKey || e.metaKey) && !e.altKey) {
        e.preventDefault();
        h.handleToggleStreamBoth();
      }

      // Ctrl+R: Toggle ISO Recording
      if ((e.key === 'r' || e.key === 'R') && (e.ctrlKey || e.metaKey) && !e.altKey) {
        e.preventDefault();
        h.handleToggleRecordBoth();
      }

      // ?: Open Hotkeys Cheatsheet
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setIsHotkeysOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleSaveStudioSettings = (nextSettings: StudioSettings) => {
    setStudioSettings(nextSettings);
    try {
      localStorage.setItem('kontrast_studio_settings_v1', JSON.stringify(nextSettings));
    } catch {}

    const targetFps = Math.round(nextSettings.video.fps);
    setMetrics((prev) => ({ ...prev, targetFps }));

    const nextContainer = nextSettings.output.recordingFormat === 'mp4' ? 'mp4' : 'webm';
    setRecordingH((prev) =>
      prev.isRecording
        ? prev
        : {
            ...prev,
            resolution: nextSettings.video.outputResolutionH,
            container: nextContainer,
          }
    );
    setRecordingV((prev) =>
      prev.isRecording
        ? prev
        : {
            ...prev,
            resolution: nextSettings.video.verticalResolution,
            container: nextContainer,
          }
    );

    if (nextSettings.streamService.multistreamSync && nextSettings.output.mode === 'simple') {
      const mappedEncoder: StreamDestination['encoder'] =
        nextSettings.output.videoEncoder === 'h264_webrtc' ||
        nextSettings.output.videoEncoder === 'vp8_webrtc' ||
        nextSettings.output.videoEncoder === 'av1_webrtc' ||
        nextSettings.output.videoEncoder === 'vp9_webrtc'
          ? nextSettings.output.videoEncoder
          : 'vp9_webrtc';
      setDestinations((prev) =>
        prev.map((d) => ({
          ...d,
          bitrateKbps: nextSettings.output.videoBitrateKbps,
          fps: targetFps,
          encoder: mappedEncoder,
        }))
      );
    }
  };

  // One-click encoder optimization for elevated latency or <70% bitrate drops
  const handleOptimizeEncoder = () => {
    const netStats = networkTelemetryRef.current;
    const currentVideoBitrate = studioSettings.output.videoBitrateKbps;
    const activeStreamCount = Math.max(
      1,
      destinations.filter((d) => d.isStreaming).length
    );

    let recommendedBitrate = currentVideoBitrate;
    if (netStats.downlinkKbps !== null && netStats.downlinkKbps > 0) {
      const perStreamCap = Math.floor((netStats.downlinkKbps * 0.8) / activeStreamCount);
      recommendedBitrate = Math.max(1200, Math.min(currentVideoBitrate, perStreamCap));
    } else if (netStats.networkLatencyMs >= 90 && currentVideoBitrate > 3500) {
      recommendedBitrate = Math.max(2000, Math.round((currentVideoBitrate * 0.75) / 100) * 100);
    }

    const optimizedSettings: StudioSettings = {
      ...studioSettings,
      streamService: {
        ...studioSettings.streamService,
        hardwareAccelEnabled: true,
      },
      output: {
        ...studioSettings.output,
        videoEncoder: 'vp9_webrtc',
        encoderPreset: 'P3',
        rateControl: 'CBR',
        keyframeIntervalSec: 2,
        lookAhead: false,
        psychoVisualTuning: false,
        videoBitrateKbps: recommendedBitrate,
      },
      advanced: {
        ...studioSettings.advanced,
        dynamicBitrate: true,
        lowLatencyNetworking: true,
      },
    };

    handleSaveStudioSettings(optimizedSettings);
    setDestinations((prev) =>
      prev.map((d) => {
        const nextDestBitrate =
          netStats.downlinkKbps !== null && netStats.downlinkKbps > 0
            ? Math.max(1200, Math.min(d.bitrateKbps, recommendedBitrate))
            : netStats.networkLatencyMs >= 90 && d.bitrateKbps > 3500
            ? Math.max(2000, Math.round((d.bitrateKbps * 0.75) / 100) * 100)
            : d.bitrateKbps;
        return {
          ...d,
          encoder: 'vp9_webrtc',
          bitrateKbps: nextDestBitrate,
        };
      })
    );
    setLastEncoderOptimizeAt(Date.now());
  };

  // Export / Import Profile & Factory Reset
  const handleExportProfile = () => {
    const profile = {
      version: '1.0.0',
      exportDate: new Date().toISOString(),
      scenes,
      audioChannels,
      lowerThirds,
      destinations,
      transitionConfig,
      studioSettings,
    };
    const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kontrast_live_studio_profile_${Date.now()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const handleImportProfile = (jsonText: string): boolean => {
    try {
      const data = JSON.parse(jsonText);
      if (!data || typeof data !== 'object') return false;
      if (Array.isArray(data.scenes) && data.scenes.length > 0) {
        commitSceneHistory(
          () => ({
            scenes: data.scenes,
            activeSceneId: data.scenes[0].id,
            selectedSourceId: null,
          }),
          { label: 'Import Studio Profile' }
        );
      }
      if (Array.isArray(data.lowerThirds)) setLowerThirds(data.lowerThirds);
      if (Array.isArray(data.destinations)) setDestinations(data.destinations);
      if (data.transitionConfig) setTransitionConfig(data.transitionConfig);
      if (data.studioSettings) handleSaveStudioSettings(data.studioSettings);
      return true;
    } catch {
      return false;
    }
  };

  const sanitizePersistedChannels = (channels: AudioChannel[]): AudioChannel[] =>
    channels.map(
      ({
        peakLevel,
        rmsLevel,
        isClipping,
        waveformSamples,
        spectrumBands,
        compressorReductionDb,
        noiseGateOpen,
        ...rest
      }) => ({
        ...rest,
        peakLevel: 0,
        rmsLevel: 0,
        isClipping: false,
      })
    );

  const buildCurrentProfileSnapshot = (id: string, name: string): StudioProfile => ({
    id,
    name,
    updatedAt: Date.now(),
    scenes: JSON.parse(JSON.stringify(scenes)),
    activeSceneId,
    audioChannels: sanitizePersistedChannels(audioChannels),
    lowerThirds: JSON.parse(JSON.stringify(lowerThirds.map((lt) => ({ ...lt, isActive: false })))),
    destinations: JSON.parse(
      JSON.stringify(
        destinations.map((d) => ({
          ...d,
          isStreaming: false,
          connectionState: 'standby',
          reconnectAttempts: 0,
        }))
      )
    ),
    transitionConfig: JSON.parse(JSON.stringify(transitionConfig)),
    studioSettings: JSON.parse(JSON.stringify(studioSettings)),
    docks: JSON.parse(JSON.stringify(docks)),
    zoneSizes: { ...zoneSizes },
    zoneDirections: { ...zoneDirections },
  });

  const applyProfileSnapshot = (profile: StudioProfile) => {
    setStagedPreviewScene(null);
    scenes.forEach((sc) => {
      sc.sources.forEach((src) => {
        if (src.type === 'ndi') {
          broadcastCompositor.stopNdiSourceListener(src.id);
        }
      });
    });

    audioMixer.unregisterAllNonMasterChannels();

    const nextScenes: StudioScene[] =
      Array.isArray(profile.scenes) && profile.scenes.length > 0
        ? JSON.parse(JSON.stringify(profile.scenes))
        : JSON.parse(JSON.stringify(INITIAL_SCENES));
    const profileValidAudioIds = new Set<string>();
    nextScenes.forEach((sc) => {
      sc.sources.forEach((src) => {
        if (src.audioChannelId) profileValidAudioIds.add(src.audioChannelId);
        if (src.type === 'ndi' && src.ndiConfig) {
          broadcastCompositor.initNdiSourceListener(src.id, src.ndiConfig);
        }
      });
    });

    const filteredChannels = (profile.audioChannels || []).filter((ch) => {
      if (LEGACY_DEMO_CHANNEL_IDS.has(ch.id)) return false;
      if (ch.id.startsWith('master')) return true;
      if (ch.id.startsWith('app_')) return true;
      return profileValidAudioIds.has(ch.id);
    });
    const nextChannels: AudioChannel[] = filteredChannels.some((ch) =>
      ch.id.startsWith('master')
    )
      ? sanitizePersistedChannels(filteredChannels)
      : INITIAL_AUDIO_CHANNELS;
    nextChannels.forEach((ch) => audioMixer.registerChannel(ch));
    setAudioChannels(nextChannels);
    setAudioConfigRevision((r) => r + 1);
    const nextActiveId = nextScenes.some((s) => s.id === profile.activeSceneId)
      ? profile.activeSceneId
      : nextScenes[0].id;
    const nextPreviewScene =
      nextScenes.find((s) => s.id !== nextActiveId) || nextScenes[0];
    const nextPgmChannelIds = new Set<string>();
    nextScenes
      .find((s) => s.id === nextActiveId)
      ?.sources.forEach((src) => {
        if (src.audioChannelId) nextPgmChannelIds.add(src.audioChannelId);
      });
    audioMixer.syncProgramChannels(nextPgmChannelIds);

    resetSceneHistory(
      {
        scenes: nextScenes,
        activeSceneId: nextActiveId,
        selectedSourceId: nextPreviewScene?.sources?.[0]?.id || null,
      },
      `Perfil: ${profile.name}`
    );
    setPreviewSceneId(nextPreviewScene.id);
    setEditingBus('preview');

    if (Array.isArray(profile.lowerThirds)) {
      setLowerThirds(JSON.parse(JSON.stringify(profile.lowerThirds)));
    }
    setActiveLowerThirdId(null);

    if (Array.isArray(profile.destinations)) {
      setDestinations(JSON.parse(JSON.stringify(profile.destinations)));
    }
    if (profile.transitionConfig) {
      setTransitionConfig(JSON.parse(JSON.stringify(profile.transitionConfig)));
    }
    if (profile.studioSettings) {
      handleSaveStudioSettings(JSON.parse(JSON.stringify(profile.studioSettings)));
    }
    if (profile.docks) {
      setDocks(migrateDockLayout(profile.docks));
    }
    if (profile.zoneSizes) {
      setZoneSizes({ ...profile.zoneSizes });
    }
    if (profile.zoneDirections) {
      setZoneDirections({ ...DEFAULT_ZONE_DIRECTIONS, ...profile.zoneDirections });
    }
  };

  const handleSaveActiveProfile = () => {
    setProfiles((prev) => {
      const existing = prev.find((p) => p.id === activeProfileId);
      if (!existing) {
        const snapshot = buildCurrentProfileSnapshot(activeProfileId, 'Estúdio Padrão');
        return [snapshot, ...prev];
      }
      const updated = buildCurrentProfileSnapshot(existing.id, existing.name);
      return prev.map((p) => (p.id === existing.id ? updated : p));
    });
  };

  const handleCreateProfile = (name: string, mode: 'clone' | 'blank') => {
    const currentSnapshot = profiles.find((p) => p.id === activeProfileId)
      ? buildCurrentProfileSnapshot(
          activeProfileId,
          profiles.find((p) => p.id === activeProfileId)!.name
        )
      : null;

    const newId = `profile_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
    const newProfile: StudioProfile =
      mode === 'clone'
        ? buildCurrentProfileSnapshot(newId, name)
        : {
            id: newId,
            name,
            updatedAt: Date.now(),
            scenes: [
              {
                id: `scene_${Date.now()}`,
                name: 'Cena 1',
                sources: [],
              },
            ],
            activeSceneId: '',
            audioChannels: JSON.parse(JSON.stringify(INITIAL_AUDIO_CHANNELS)),
            lowerThirds: JSON.parse(JSON.stringify(INITIAL_LOWER_THIRDS)),
            destinations: JSON.parse(JSON.stringify(DEFAULT_DESTINATIONS)),
            transitionConfig: JSON.parse(JSON.stringify(transitionConfig)),
            studioSettings: JSON.parse(JSON.stringify(studioSettings)),
            docks: JSON.parse(JSON.stringify(docks)),
            zoneSizes: { ...zoneSizes },
          };
    if (mode === 'blank') {
      newProfile.activeSceneId = newProfile.scenes[0].id;
    }

    setProfiles((prev) => {
      const savedPrev = currentSnapshot
        ? prev.map((p) => (p.id === activeProfileId ? currentSnapshot : p))
        : prev;
      return [newProfile, ...savedPrev];
    });
    setActiveProfileId(newId);
    applyProfileSnapshot(newProfile);
  };

  const handleSwitchProfile = (profileId: string) => {
    if (profileId === activeProfileId) return;
    const target = profiles.find((p) => p.id === profileId);
    if (!target) return;
    const currentEntry = profiles.find((p) => p.id === activeProfileId);
    if (currentEntry) {
      const currentSnapshot = buildCurrentProfileSnapshot(
        currentEntry.id,
        currentEntry.name
      );
      setProfiles((prev) =>
        prev.map((p) => (p.id === currentEntry.id ? currentSnapshot : p))
      );
    }
    setActiveProfileId(profileId);
    applyProfileSnapshot(target);
  };

  const handleRenameProfile = (profileId: string, newName: string) => {
    setProfiles((prev) =>
      prev.map((p) =>
        p.id === profileId ? { ...p, name: newName, updatedAt: Date.now() } : p
      )
    );
  };

  const handleDuplicateProfile = (profileId: string) => {
    const target = profiles.find((p) => p.id === profileId);
    if (!target) return;
    const newId = `profile_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
    const cloned: StudioProfile =
      profileId === activeProfileId
        ? buildCurrentProfileSnapshot(newId, `${target.name} (Cópia)`)
        : {
            ...JSON.parse(JSON.stringify(target)),
            id: newId,
            name: `${target.name} (Cópia)`,
            updatedAt: Date.now(),
          };
    setProfiles((prev) => [...prev, cloned]);
  };

  const handleDeleteProfile = (profileId: string) => {
    if (profiles.length <= 1) return;
    const remaining = profiles.filter((p) => p.id !== profileId);
    setProfiles(remaining);
    if (activeProfileId === profileId && remaining.length > 0) {
      const next = remaining[0];
      setActiveProfileId(next.id);
      applyProfileSnapshot(next);
    }
  };

  const handleResetFactory = () => {
    localStorage.removeItem('kontrast_studio_state_v1');
    localStorage.removeItem('kontrast_studio_settings_v1');
    localStorage.removeItem('kontrast_dock_layout');
    localStorage.removeItem('kontrast_dock_layout_v2');
    localStorage.removeItem('kontrast_zone_sizes_v1');
    localStorage.removeItem('kontrast_zone_sizes_v2');
    localStorage.removeItem('kontrast_zone_directions_v1');
    setDocks(DEFAULT_DOCKS);
    setZoneSizes(DEFAULT_ZONE_SIZES);
    setZoneDirections(DEFAULT_ZONE_DIRECTIONS);
    setActivePreset('standard');
    setIsUiLocked(false);
    setStudioSettings(DEFAULT_STUDIO_SETTINGS);
    audioMixer.unregisterAllNonMasterChannels();
    setAudioChannels(INITIAL_AUDIO_CHANNELS);
    resetSceneHistory(
      {
        scenes: INITIAL_SCENES,
        activeSceneId: INITIAL_SCENES[0].id,
        selectedSourceId: null,
      },
      'Factory Reset'
    );
    setLowerThirds(INITIAL_LOWER_THIRDS);
    setActiveLowerThirdId(null);
    setDestinations(DEFAULT_DESTINATIONS);
    setTransitionConfig({
      type: 'fade',
      durationMs: 300,
      wipeDirection: 'horizontal',
      slideDirection: 'left',
      stingerColor: '#0284c7',
      stingerCutPointPct: 50,
      stingerSourceMode: 'motion_graphic',
      stingerCustomClip: null,
      softEdge: 20,
      easing: 'easeInOut',
    });
    broadcastCompositor.preloadStingerAsset(null);
    const resetProfile: StudioProfile = {
      id: 'profile_default',
      name: 'Estúdio Padrão',
      updatedAt: Date.now(),
      scenes: JSON.parse(JSON.stringify(INITIAL_SCENES)),
      activeSceneId: INITIAL_SCENES[0].id,
      audioChannels: JSON.parse(JSON.stringify(INITIAL_AUDIO_CHANNELS)),
      lowerThirds: JSON.parse(JSON.stringify(INITIAL_LOWER_THIRDS)),
      destinations: JSON.parse(JSON.stringify(DEFAULT_DESTINATIONS)),
      transitionConfig: {
        type: 'fade',
        durationMs: 300,
        wipeDirection: 'horizontal',
        slideDirection: 'left',
        stingerColor: '#0284c7',
        stingerCutPointPct: 50,
        stingerSourceMode: 'motion_graphic',
        stingerCustomClip: null,
        softEdge: 20,
        easing: 'easeInOut',
      },
      studioSettings: DEFAULT_STUDIO_SETTINGS,
      docks: DEFAULT_DOCKS,
      zoneSizes: DEFAULT_ZONE_SIZES,
    };
    setProfiles([resetProfile]);
    setActiveProfileId('profile_default');
  };

  // Modular Dock Handlers
  const handleToggleDock = (dockId: DockId) => {
    setDocks((prev) => ({
      ...prev,
      [dockId]: {
        ...prev[dockId],
        isOpen: !prev[dockId].isOpen,
      },
    }));
  };

  const handleOpenDock = (dockId: DockId) => {
    setDocks((prev) => ({
      ...prev,
      [dockId]: {
        ...prev[dockId],
        isOpen: true,
      },
    }));
  };

  const handleToggleMultistreamFloating = () => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const w = Math.min(920, Math.max(360, vw - 48));
    const h = Math.min(640, Math.max(340, vh - 110));
    const x = Math.max(24, Math.round((vw - w) / 2));
    const y = Math.max(54, Math.round((vh - h) / 2));
    const nextZ = Math.max(48, Math.min(49, highestZIndex + 1));
    setHighestZIndex(nextZ);

    setDocks((prev) => {
      const current = prev.multistream;
      const shouldClose = current.isOpen && current.isFloating;
      return {
        ...prev,
        multistream: {
          ...current,
          title: 'Multistream & Encoders',
          isOpen: !shouldClose,
          isFloating: !shouldClose ? true : current.isFloating,
          isCollapsed: false,
          floatingPos: !shouldClose ? { x, y, w, h } : current.floatingPos,
          zIndex: nextZ,
        },
      };
    });
  };

  const handleToggleCollapse = (dockId: string) => {
    const id = dockId as DockId;
    setDocks((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        isCollapsed: !prev[id].isCollapsed,
      },
    }));
  };

  const handleToggleFloating = (dockId: string) => {
    if (isUiLocked) return;
    const id = dockId as DockId;
    const nextZ = Math.max(42, Math.min(49, highestZIndex + 1));
    setHighestZIndex(nextZ);
    setActivePreset('custom');
    setDocks((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        isOpen: true,
        isFloating: !prev[id].isFloating,
        isCollapsed: false,
        zIndex: nextZ,
      },
    }));
  };

  const handleFloatDock = (dockId: DockId) => {
    if (isUiLocked) return;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const w = Math.min(780, Math.max(340, vw - 64));
    const h = Math.min(540, Math.max(300, vh - 110));
    const x = Math.max(24, Math.round((vw - w) / 2));
    const y = Math.max(60, Math.round((vh - h) / 2));
    setActivePreset('custom');
    setDocks((prev) => {
      const cur = prev[dockId];
      const willFloat = !(cur.isOpen && cur.isFloating);
      return {
        ...prev,
        [dockId]: {
          ...cur,
          isOpen: true,
          isFloating: willFloat,
          isCollapsed: false,
          floatingPos: willFloat ? { x, y, w, h } : cur.floatingPos,
          zIndex: 47,
        },
      };
    });
  };

  const handleMoveZone = (dockId: string, zone: DockZone) => {
    if (isUiLocked) return;
    const id = dockId as DockId;
    setActivePreset('custom');
    setDocks((prev) => {
      const zoneItems = (Object.keys(prev) as DockId[])
        .map((k) => prev[k])
        .filter((d) => d.id !== id && d.zone === zone && !d.isFloating);
      const maxOrder = zoneItems.reduce((m, d) => Math.max(m, d.order ?? 0), -1);
      const nextDock: DockConfig = {
        ...prev[id],
        isOpen: true,
        zone,
        isFloating: false,
        isCollapsed: false,
        order: maxOrder + 1,
      };
      delete nextDock.tabGroup;
      return {
        ...prev,
        [id]: nextDock,
      };
    });
  };

  const handleToggleZoneDirection = (zone: 'left' | 'center' | 'bottom' | 'right') => {
    if (isUiLocked) return;
    setActivePreset('custom');
    setZoneDirections((prev) => ({
      ...prev,
      [zone]: prev[zone] === 'horizontal' ? 'vertical' : 'horizontal',
    }));
  };

  const handleUngroupTab = (dockId: string) => {
    if (isUiLocked) return;
    const id = dockId as DockId;
    setActivePreset('custom');
    setDocks((prev) => {
      const target = prev[id];
      if (!target) return prev;
      const copy = { ...target };
      delete copy.tabGroup;
      return { ...prev, [id]: copy };
    });
  };

  const handleToggleCollapseGroup = (dockIds: DockId[]) => {
    setDocks((prev) => {
      const allCollapsed = dockIds.every((id) => prev[id]?.isCollapsed);
      const next = { ...prev };
      dockIds.forEach((id) => {
        if (next[id]) {
          next[id] = { ...next[id], isCollapsed: !allCollapsed };
        }
      });
      return next;
    });
  };

  const handleMoveOrder = (dockId: string, dir: -1 | 1) => {
    if (isUiLocked) return;
    const id = dockId as DockId;
    setActivePreset('custom');
    setDocks((prev) => {
      const target = prev[id];
      if (!target || target.isFloating) return prev;
      const siblings = (Object.keys(prev) as DockId[])
        .map((k) => prev[k])
        .filter((d) => d.isOpen && !d.isFloating && d.zone === target.zone)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      const idx = siblings.findIndex((d) => d.id === id);
      const swapIdx = idx + dir;
      if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return prev;

      const updated = { ...prev };
      const reordered = [...siblings];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(swapIdx, 0, moved);
      reordered.forEach((item, i) => {
        updated[item.id] = { ...updated[item.id], order: i };
      });
      return updated;
    });
  };

  const handleDragStartDock = (dockId: string, e: React.DragEvent) => {
    if (isUiLocked) {
      e.preventDefault();
      return;
    }
    const id = dockId as DockId;
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
    requestAnimationFrame(() => {
      setDraggingDockId(id);
    });
  };

  const handleDragEndDock = () => {
    setDraggingDockId(null);
    setDragOverZone(null);
    setDragOverDockId(null);
  };

  const handleDragOverDock = (targetDockId: string, _mode: DockDropMode, e: React.DragEvent) => {
    if (isUiLocked || !draggingDockId || draggingDockId === targetDockId) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    const target = docks[targetDockId as DockId];
    if (target) {
      setDragOverDockId(target.id);
      setDragOverZone(target.zone);
    }
  };

  const handleDropOnDock = (targetDockId: string, mode: DockDropMode, e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isUiLocked) {
      handleDragEndDock();
      return;
    }
    const sourceId = (draggingDockId || (e.dataTransfer.getData('text/plain') as DockId)) as DockId;
    const targetId = targetDockId as DockId;
    if (!sourceId || !docks[sourceId] || !docks[targetId] || sourceId === targetId) {
      handleDragEndDock();
      return;
    }

    setActivePreset('custom');
    setDocks((prev) => {
      const targetDock = prev[targetId];
      const targetZone = targetDock.zone;
      const updated = { ...prev };

      if (mode === 'tab') {
        const groupId = targetDock.tabGroup || `tg_${targetId}_${Date.now().toString(36)}`;
        updated[targetId] = { ...targetDock, tabGroup: groupId };
        updated[sourceId] = {
          ...prev[sourceId],
          isOpen: true,
          isFloating: false,
          isCollapsed: false,
          zone: targetZone,
          order: targetDock.order ?? 0,
          tabGroup: groupId,
        };
        return updated;
      }

      const siblings = (Object.keys(prev) as DockId[])
        .map((k) => prev[k])
        .filter((d) => d.isOpen && !d.isFloating && d.zone === targetZone && d.id !== sourceId)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

      const targetIdx = siblings.findIndex((d) => d.id === targetId);
      const insertIdx =
        targetIdx >= 0 ? (mode === 'after' ? targetIdx + 1 : targetIdx) : siblings.length;
      const movedDock: DockConfig = {
        ...prev[sourceId],
        isOpen: true,
        isFloating: false,
        isCollapsed: false,
        zone: targetZone,
      };
      delete movedDock.tabGroup;
      siblings.splice(insertIdx, 0, movedDock);
      siblings.forEach((item, idx) => {
        updated[item.id] = { ...item, order: idx };
      });
      return updated;
    });

    handleDragEndDock();
  };

  const handleDropOnZone = (zone: DockZone, e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isUiLocked) {
      handleDragEndDock();
      return;
    }
    const sourceId = (draggingDockId || (e.dataTransfer.getData('text/plain') as DockId)) as DockId;
    if (sourceId && docks[sourceId]) {
      if (zone === 'floating') {
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
        const cur = docks[sourceId];
        const w = Math.min(cur.floatingPos.w || 520, vw - 40);
        const h = Math.min(cur.floatingPos.h || 380, vh - 90);
        const x = Math.max(16, Math.min(vw - w - 16, Math.round(e.clientX - w / 2)));
        const y = Math.max(56, Math.min(vh - h - 16, Math.round(e.clientY - 16)));
        setActivePreset('custom');
        setDocks((prev) => ({
          ...prev,
          [sourceId]: {
            ...prev[sourceId],
            isOpen: true,
            isFloating: true,
            isCollapsed: false,
            floatingPos: { x, y, w, h },
            zIndex: Math.max(44, Math.min(49, highestZIndex + 1)),
          },
        }));
      } else {
        handleMoveZone(sourceId, zone);
      }
    }
    handleDragEndDock();
  };

  const detectFloatingSnapZone = (
    clientX: number,
    clientY: number
  ): 'left' | 'center' | 'bottom' | 'right' | null => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (clientX <= 76) return 'left';
    if (clientX >= vw - 76) return 'right';
    if (clientY >= vh - 86) return 'bottom';
    if (clientY >= 48 && clientY <= 96 && clientX > vw * 0.25 && clientX < vw * 0.75) {
      return 'center';
    }
    return null;
  };

  const handleFloatingDragMove = (_dockId: string, clientX: number, clientY: number) => {
    setFloatingSnapZone(detectFloatingSnapZone(clientX, clientY));
  };

  const handleFloatingDragEnd = (dockId: string, clientX: number, clientY: number) => {
    const targetZone = detectFloatingSnapZone(clientX, clientY);
    setFloatingSnapZone(null);
    if (targetZone) {
      handleMoveZone(dockId, targetZone);
    }
  };

  const handleStartZoneResize = (zone: 'left' | 'right' | 'bottom', e: React.MouseEvent) => {
    if (isUiLocked) return;
    e.preventDefault();
    resizeStartRef.current = { x: e.clientX, y: e.clientY, sizes: zoneSizes };
    setResizingZone(zone);
  };

  const handleStartSplitResize = (
    firstIds: DockId[],
    secondIds: DockId[],
    firstWeight: number,
    secondWeight: number,
    direction: 'vertical' | 'horizontal',
    e: React.MouseEvent
  ) => {
    if (isUiLocked || firstIds.length === 0 || secondIds.length === 0) return;
    e.preventDefault();
    const el1 = document.querySelector(`[data-dock-id="${firstIds[0]}"]`) as HTMLElement | null;
    const el2 = document.querySelector(`[data-dock-id="${secondIds[0]}"]`) as HTMLElement | null;
    const rect1 = el1?.getBoundingClientRect();
    const rect2 = el2?.getBoundingClientRect();
    const firstSize =
      direction === 'vertical' ? rect1?.height ?? 200 : rect1?.width ?? 300;
    const secondSize =
      direction === 'vertical' ? rect2?.height ?? 200 : rect2?.width ?? 300;
    const totalWeight = firstWeight + secondWeight;
    setResizingSplit({
      firstIds,
      secondIds,
      direction,
      startPos: direction === 'vertical' ? e.clientY : e.clientX,
      firstSize,
      secondSize,
      totalWeight,
    });
  };

  const handleResetSplitResize = (firstIds: DockId[], secondIds: DockId[]) => {
    if (isUiLocked) return;
    setDocks((prev) => {
      const next = { ...prev };
      [...firstIds, ...secondIds].forEach((id) => {
        if (next[id]) next[id] = { ...next[id], flexWeight: 1 };
      });
      return next;
    });
  };

  const handleSaveCustomPreset = (name: string) => {
    const clonedDocks = JSON.parse(JSON.stringify(docks)) as Record<DockId, DockConfig>;
    const newPreset: CustomDockPreset = {
      id: `custom_${Date.now()}`,
      name,
      docks: clonedDocks,
      zoneSizes: { ...zoneSizes },
      zoneDirections: { ...zoneDirections },
      createdAt: Date.now(),
    };
    setCustomPresets((prev) => [newPreset, ...prev.slice(0, 9)]);
    setActivePreset('custom');
  };

  const handleApplyCustomPreset = (presetId: string) => {
    const found = customPresets.find((p) => p.id === presetId);
    if (!found) return;
    setDocks(migrateDockLayout(found.docks));
    if (found.zoneSizes) {
      setZoneSizes(found.zoneSizes);
    }
    if (found.zoneDirections) {
      setZoneDirections({ ...DEFAULT_ZONE_DIRECTIONS, ...found.zoneDirections });
    }
    setActivePreset('custom');
  };

  const handleDeleteCustomPreset = (presetId: string) => {
    setCustomPresets((prev) => prev.filter((p) => p.id !== presetId));
  };

  const handleCloseDock = (dockId: string) => {
    const id = dockId as DockId;
    setDocks((prev) => {
      const target = prev[id];
      if (!target) return prev;
      if (isUiLocked && !target.isFloating) return prev;
      const copy = { ...target, isOpen: false };
      delete copy.tabGroup;
      return {
        ...prev,
        [id]: copy,
      };
    });
  };

  const handleUpdateFloatingPos = (dockId: string, pos: { x: number; y: number; w: number; h: number }) => {
    const id = dockId as DockId;
    setDocks((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        floatingPos: pos,
      },
    }));
  };

  const handleBringToFront = (dockId: string) => {
    const id = dockId as DockId;
    const nextZ = highestZIndex + 1;
    setHighestZIndex(nextZ);
    setDocks((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        zIndex: nextZ,
      },
    }));
  };

  const handleSelectPreset = (preset: WorkspacePreset) => {
    setActivePreset(preset);
    setZoneDirections(DEFAULT_ZONE_DIRECTIONS);
    const presetConfig = WORKSPACE_PRESETS[preset];
    if (presetConfig) {
      setDocks((prev) => presetConfig.apply(prev));
    }
  };

  const handleResetLayout = () => {
    setActivePreset('standard');
    setDocks(DEFAULT_DOCKS);
    setZoneSizes(DEFAULT_ZONE_SIZES);
    setZoneDirections(DEFAULT_ZONE_DIRECTIONS);
    localStorage.removeItem('kontrast_dock_layout');
    localStorage.removeItem('kontrast_zone_sizes_v1');
    localStorage.removeItem('kontrast_zone_directions_v1');
  };

  const handleChangeMonitorViewMode = (mode: MonitorViewMode) => {
    setMonitorViewMode(mode);
    setDocks((prev) => ({
      ...prev,
      pvw_monitor: {
        ...prev.pvw_monitor,
        isOpen: mode === 'studio_all' || mode === 'pvw_pgm',
      },
      switcher: {
        ...prev.switcher,
        isOpen: mode === 'studio_all' || mode === 'pvw_pgm',
      },
      pgm_monitor: {
        ...prev.pgm_monitor,
        isOpen:
          mode === 'studio_all' ||
          mode === 'pvw_pgm' ||
          mode === 'both' ||
          mode === 'horizontal_only',
      },
      vertical_monitor: {
        ...prev.vertical_monitor,
        isOpen: mode === 'studio_all' || mode === 'both' || mode === 'vertical_only',
      },
    }));
  };

  const getDockIcon = (id: DockId) => {
    switch (id) {
      case 'pvw_monitor':
        return <Monitor className="w-3.5 h-3.5 text-emerald-400" />;
      case 'switcher':
        return <Scissors className="w-3.5 h-3.5 text-sky-400" />;
      case 'pgm_monitor':
        return <Radio className="w-3.5 h-3.5 text-rose-400" />;
      case 'vertical_monitor':
        return <Smartphone className="w-3.5 h-3.5 text-sky-400" />;
      case 'scenes':
        return <Film className="w-3.5 h-3.5 text-slate-400" />;
      case 'sources':
        return <Layers className="w-3.5 h-3.5 text-slate-400" />;
      case 'inputs':
        return <Tv className="w-3.5 h-3.5 text-sky-400" />;
      case 'mixer':
        return <Sliders className="w-3.5 h-3.5 text-sky-400" />;
      case 'master_meter':
        return <Activity className="w-3.5 h-3.5 text-emerald-400" />;
      case 'color':
        return <Palette className="w-3.5 h-3.5 text-sky-400" />;
      case 'tools':
        return <Sparkles className="w-3.5 h-3.5 text-slate-400" />;
      case 'multistream':
        return <Share2 className="w-3.5 h-3.5 text-sky-400" />;
      default:
        return null;
    }
  };

  const renderDockContent = (id: DockId) => {
    const monitorPaneProps = {
      horizontalCanvasRef,
      verticalCanvasRef,
      previewCanvasRef,
      activeScene,
      previewScene,
      scenes,
      audioChannels,
      hasStagedPreview,
      selectedSourceId,
      onSelectSource: setSelectedSourceId,
      onSelectPreviewSource: (srcId: string | null) => {
        setEditingBus('preview');
        setSelectedSourceId(srcId);
      },
      isStreamingHorizontal: isStreamingH,
      isStreamingVertical: isStreamingV,
      isRecordingHorizontal: recordingH.isRecording,
      isRecordingVertical: recordingV.isRecording,
      onToggleStream: handleToggleStream,
      onToggleRecord: handleToggleRecord,
      onTransitionCut: handleTransitionCut,
      onTransitionAuto: handleTransitionAuto,
      transitionConfig,
      onUpdateTransitionConfig: setTransitionConfig,
      onTBarChange: handleTBarChange,
      controlledTBarValue: tBarValue,
      onTBarProgressChange: setTBarValue,
      isFadeToBlack,
      onToggleFadeToBlack: handleToggleFadeToBlack,
      overlaySlots,
      overlayOptions: buildOverlayOptions(),
      onToggleOverlaySlot: handleToggleOverlaySlot,
      onAssignOverlaySlot: handleAssignOverlaySlot,
      autoCutEnabled,
      onToggleAutoCut: () => setAutoCutEnabled((v) => !v),
      autoCutThresholdDb,
      onChangeAutoCutThresholdDb: setAutoCutThresholdDb,
      autoCutCooldownMs,
      onChangeAutoCutCooldownMs: setAutoCutCooldownMs,
      autoCutMapping,
      onChangeAutoCutMapping: (chId: string, scId: string) =>
        setAutoCutMapping((prev) => ({ ...prev, [chId]: scId })),
      isGalleryOpen: isTransitionsGalleryOpen,
      onToggleGallery: setIsTransitionsGalleryOpen,
      isVirtualCamActive,
      onUpdateSourceTransform: handleUpdateSourceTransform,
      onUpdatePreviewSourceTransform: handleUpdatePreviewSourceTransform,
      onUpdateBusSourceTransform: handleUpdateBusSourceTransform,
      onBatchUpdateBusTransforms: handleBatchUpdateBusTransforms,
      onToggleBusFormatVisibility: handleToggleBusFormatVisibility,
      onToggleBusFormatLock: handleToggleBusFormatLock,
      onMoveBusFormatSource: handleMoveBusFormatSource,
      onOpenAddSourceForVerticalSlot: handleOpenAddSourceForVerticalSlot,
      onCloneSourceToVerticalSlot: handleCloneSourceToVerticalSlot,
      onOpenTransform: (
        sourceId: string,
        format: AspectRatioFormat = 'horizontal',
        bus: 'pvw' | 'pgm' = 'pvw'
      ) =>
        handleOpenSourceTransformPanel(
          sourceId,
          bus === 'pgm' ? activeSceneId : previewScene?.id,
          format,
          bus === 'pgm' ? 'program' : 'preview'
        ),
      onOpenColorGrading: (sourceId: string) => {
        setEditingBus('preview');
        setSelectedSourceId(sourceId);
        setColorInspectorTab('wheels');
        handleOpenDock('color');
      },
      onEditSourceOptions: (sourceId: string) => {
        setSelectedSourceId(sourceId);
        setIsAddSourceOpen(false);
        setEditingSourceTarget({ sourceId, sceneId: previewScene?.id });
      },
      onTogglePreviewVisibility: handleTogglePreviewVisibility,
      onTogglePreviewLock: handleTogglePreviewLock,
      onMovePreviewSource: handleMovePreviewSource,
      onUpdatePreviewSourceText: handleUpdatePreviewSourceText,
      onUpdatePreviewMediaPlaying: handleUpdatePreviewMediaPlaying,
      onUpdateBusMediaConfig: handleUpdateBusMediaConfig,
      onUpdatePowerPointConfig: handleUpdatePowerPointConfig,
      viewMode: monitorViewMode,
      showSafeAreas,
      guidesConfig: studioSettings.guides,
    };

    switch (id) {
      case 'pvw_monitor':
        return <DualMonitorView {...monitorPaneProps} pane="pvw" />;
      case 'switcher':
        return <DualMonitorView {...monitorPaneProps} pane="switcher" />;
      case 'pgm_monitor':
        return <DualMonitorView {...monitorPaneProps} pane="pgm" />;
      case 'vertical_monitor':
        return <DualMonitorView {...monitorPaneProps} pane="vertical" />;
      case 'master_meter': {
        const masterChannel =
          audioChannels.find((c) => c.id === 'master_h') ||
          audioChannels.find((c) => c.id.startsWith('master'));
        const masterDsp = masterChannel?.dspFilters;
        const masterActiveFilterCount = masterDsp
          ? masterDsp.effectsChain && masterDsp.effectsChain.length > 0
            ? masterDsp.effectsChain.filter((s) => s.enabled).length
            : [
                masterDsp.highPassEnabled,
                masterDsp.eqEnabled,
                masterDsp.deEsserEnabled,
                masterDsp.compressorEnabled,
                masterDsp.noiseGateEnabled,
                masterDsp.limiterEnabled,
              ].filter(Boolean).length
          : 0;
        return (
          <MasterAudioConsole
            busSnapshot={audioBusSnapshot}
            isFullMixerOpen={docks.mixer.isOpen && !docks.mixer.isCollapsed}
            masterFilterCount={masterActiveFilterCount}
            isMasterFiltersOpen={isMasterFiltersOpen}
            onMasterVolumeChange={handleMasterVolumeChange}
            onToggleMasterMute={handleToggleMasterMute}
            onPhoneVolumeChange={handlePhoneVolumeChange}
            onTogglePhoneMute={handleTogglePhoneMute}
            onResetLufs={handleResetLufs}
            onOpenFullMixer={() => {
              if (!docks.mixer.isOpen || docks.mixer.isCollapsed) {
                handleOpenDock('mixer');
              } else {
                handleToggleFloating('mixer');
              }
            }}
            onOpenMasterFilters={() => {
              setMasterFiltersChannelId(masterChannel?.id || 'master_h');
              setIsMasterFiltersOpen((prev) => !prev);
            }}
          />
        );
      }
      case 'scenes':
        return (
          <ScenePanel
            scenes={scenes}
            activeSceneId={activeSceneId}
            previewSceneId={previewScene?.id ?? null}
            savedScenes={savedScenes}
            onSelectScene={handleCuePreviewScene}
            onCreateScene={handleCreateScene}
            onDuplicateScene={handleDuplicateScene}
            onDeleteScene={handleDeleteScene}
            onRenameScene={handleRenameScene}
            onSaveSceneTemplate={handleSaveSceneTemplate}
            onLoadSavedScene={handleLoadSavedScene}
            onUpdateSavedScene={handleUpdateSavedScene}
            onDeleteSavedScene={handleDeleteSavedScene}
          />
        );
      case 'sources':
        return (
          <SourcesPanel
            sources={editingScene ? editingScene.sources : []}
            selectedSourceId={selectedSourceId}
            editingBus={editingBus}
            editingSceneName={editingScene?.name}
            onChangeEditingBus={setEditingBus}
            onSelectSource={setSelectedSourceId}
            onAddSourceClick={() => {
              setEditingSourceTarget(null);
              setIsAddSourceOpen(true);
            }}
            onToggleVisibility={handleToggleVisibility}
            onToggleLock={handleToggleLock}
            onDeleteSource={handleDeleteSource}
            onDuplicateSource={handleDuplicateSource}
            onMoveUp={(id) => handleMoveSource(id, 'up')}
            onMoveDown={(id) => handleMoveSource(id, 'down')}
            onMoveToTop={(id) => handleMoveSource(id, 'top')}
            onMoveToBottom={(id) => handleMoveSource(id, 'bottom')}
            onReorderSource={handleReorderSource}
            onOpenColorGrading={(id) => {
              setSelectedSourceId(id);
              setColorInspectorTab('wheels');
              handleOpenDock('color');
            }}
            onOpenTransform={(sourceId) =>
              handleOpenSourceTransformPanel(sourceId, editingSceneId)
            }
            onEditSource={(sourceId) => {
              setSelectedSourceId(sourceId);
              setIsAddSourceOpen(false);
              setEditingSourceTarget({ sourceId, sceneId: editingSceneId });
            }}
            onUpdatePowerPointConfig={handleUpdatePowerPointConfig}
            onUpdateMediaConfig={handleUpdateMediaConfig}
          />
        );
      case 'inputs':
        return (
          <LiveInputsPanel
            scenes={scenes}
            activeSceneId={activeSceneId}
            previewSceneId={previewScene?.id ?? null}
            hasStagedPreview={hasStagedPreview}
            stagedPreviewScene={stagedPreviewScene}
            onSelectScene={handleCuePreviewScene}
            onCutScene={(sceneId) => executeBroadcastTransition(sceneId, true)}
            onAutoTransitionScene={(sceneId) => executeBroadcastTransition(sceneId, false)}
            onCreateScene={() => handleCreateScene()}
            onDuplicateScene={handleDuplicateScene}
          />
        );
      case 'mixer':
        return (
          <AudioMixerPanel
            channels={audioChannels}
            onVolumeChange={handleVolumeChange}
            onToggleMute={handleToggleMute}
            onToggleSolo={handleToggleSolo}
            onPanChange={handlePanChange}
            onMonitorChange={handleMonitorChange}
            onAddAppAudio={handleAddAppAudio}
            onRemoveChannel={handleRemoveAppAudio}
            onUpdateDspFilters={handleUpdateDspFilters}
            onToggleAutoNormalize={handleToggleAutoNormalize}
          />
        );
      case 'color':
        return (
          <ColorGradingPanel
            source={selectedSource}
            editingBus={editingBus}
            sceneName={editingScene?.name}
            hasStagedPreview={hasStagedPreview}
            onChangeEditingBus={(bus) => {
              setEditingBus(bus);
              const target = bus === 'preview' ? previewScene : activeScene;
              if (target && !target.sources.some((s) => s.id === selectedSourceId)) {
                setSelectedSourceId(target.sources[0]?.id || null);
              }
            }}
            onUpdateColorGrading={handleUpdateColorGrading}
            onUpdateSourceFilters={handleUpdateSourceFilters}
            onUpdateSourceTransform={handleUpdateSourceTransform}
            onUpdateMediaConfig={(sourceId, updates) =>
              handleUpdateBusMediaConfig(
                sourceId,
                editingBus === 'preview' ? 'pvw' : 'pgm',
                updates
              )
            }
            activeSection={colorInspectorTab}
            onChangeSection={setColorInspectorTab}
            onPopOutTransformModal={(sourceId, format) =>
              setTransformTarget({ sourceId, format })
            }
          />
        );
      case 'tools':
        return (
          <ProductionToolsPanel
            lowerThirds={lowerThirds}
            activeLowerThirdId={activeLowerThirdId}
            onToggleLowerThirdOnAir={handleToggleLowerThirdOnAir}
            onUpdateLowerThird={handleUpdateLowerThird}
            onCreateLowerThird={handleCreateLowerThird}
            onDeleteLowerThird={handleDeleteLowerThird}
            telestratorTool={telestratorTool}
            onUpdateTelestratorTool={(t) => setTelestratorTool({ ...telestratorTool, ...t })}
            drawings={drawings}
            onClearDrawings={handleClearDrawings}
            onUndoDrawing={handleUndoDrawing}
            chatComments={chatComments}
            onToggleHighlightComment={handleToggleHighlightComment}
            onAddComment={handleAddComment}
            automationRules={automationRules}
            automationLogs={automationLogs}
            scenes={scenes}
            audioChannels={audioChannels}
            onAddAutomationRule={handleAddAutomationRule}
            onUpdateAutomationRule={handleUpdateAutomationRule}
            onDeleteAutomationRule={handleDeleteAutomationRule}
            onTestAutomationRule={handleTestAutomationRule}
            onClearAutomationLogs={handleClearAutomationLogs}
            transitionConfig={transitionConfig}
            onUpdateTransitionConfig={setTransitionConfig}
            onTriggerStingerTransition={(cfg) => {
              const targetScene =
                hasStagedPreview && previewScene
                  ? previewScene
                  : previewScene && previewScene.id !== activeSceneId
                  ? previewScene
                  : scenes[(scenes.findIndex((s) => s.id === activeSceneId) + 1) % scenes.length];
              if (targetScene && (targetScene.id !== activeSceneId || hasStagedPreview)) {
                executeBroadcastTransition(targetScene.id, false, cfg);
              }
            }}
          />
        );
      case 'multistream':
        return (
          <MultistreamPanel
            destinations={destinations}
            recordingH={recordingH}
            recordingV={recordingV}
            metrics={metrics}
            maxSimultaneousStreams={MAX_SIMULTANEOUS_MULTISTREAM}
            limitAlert={multistreamLimitAlert}
            onClearLimitAlert={() => setMultistreamLimitAlert(null)}
            onToggleDestinationStream={async (id) => {
              const target = destinations.find((d) => d.id === id);
              if (!target) return;
              if (target.isStreaming) {
                await whipStreamer.stopSession(id);
                delete failoverTickMapRef.current[id];
                delete whipBitrateKbpsRef.current[id];
                setMultistreamLimitAlert(null);
                setDestinations((prev) =>
                  prev.map((d) =>
                    d.id === id
                      ? {
                          ...d,
                          isStreaming: false,
                          connectionState: 'standby',
                          activeServerRole: 'primary',
                          reconnectAttempts: 0,
                        }
                      : d
                  )
                );
                return;
              }
              const activeCount = destinations.filter((d) => d.isStreaming).length;
              if (activeCount >= MAX_SIMULTANEOUS_MULTISTREAM) {
                setMultistreamLimitAlert(
                  `Limite de capacidade atingido: máximo de ${MAX_SIMULTANEOUS_MULTISTREAM} plataformas em simultâneo. Pare uma transmissão ativa para iniciar outra.`
                );
                return;
              }
              setMultistreamLimitAlert(null);
              await startRealWhipDestination(target);
            }}
            onStartAllSimultaneous={async () => {
              const remainingSlots =
                MAX_SIMULTANEOUS_MULTISTREAM -
                destinations.filter((d) => d.isStreaming).length;
              if (destinations.length > MAX_SIMULTANEOUS_MULTISTREAM) {
                setMultistreamLimitAlert(
                  `Capacidade máxima de ${MAX_SIMULTANEOUS_MULTISTREAM} plataformas simultâneas ativada.`
                );
              } else {
                setMultistreamLimitAlert(null);
              }
              const candidates = destinations.filter((d) => !d.isStreaming).slice(0, remainingSlots);
              for (const dest of candidates) {
                await startRealWhipDestination(dest);
              }
            }}
            onStopAllStreams={async () => {
              setMultistreamLimitAlert(null);
              failoverTickMapRef.current = {};
              whipBitrateKbpsRef.current = {};
              await whipStreamer.stopAll();
              setDestinations((prev) =>
                prev.map((d) => ({
                  ...d,
                  isStreaming: false,
                  connectionState: 'standby',
                  activeServerRole: 'primary',
                  reconnectAttempts: 0,
                }))
              );
            }}
            onUpdateDestination={(updated) => {
              setDestinations((prev) =>
                prev.map((d) => (d.id === updated.id ? updated : d))
              );
            }}
            onApplyBitratePreset={(bitrateKbps) => {
              setDestinations((prev) => {
                const hasLive = prev.some((d) => d.isStreaming);
                return prev.map((d) =>
                  !hasLive || d.isStreaming ? { ...d, bitrateKbps } : d
                );
              });
            }}
            onAddDestination={(platform = 'custom_whip') => {
              const presets: Record<
                StreamDestination['platform'],
                {
                  serverUrl: string;
                  backupServerUrl: string;
                  targetFormat: AspectRatioFormat;
                  bitrateKbps: number;
                }
              > = {
                custom_whip: {
                  serverUrl: '',
                  backupServerUrl: '',
                  targetFormat: 'horizontal',
                  bitrateKbps: 6000,
                },
                youtube: {
                  serverUrl: 'rtmp://a.rtmp.youtube.com/live2',
                  backupServerUrl: DEFAULT_BACKUP_URLS.youtube,
                  targetFormat: 'horizontal',
                  bitrateKbps: 6000,
                },
                twitch: {
                  serverUrl: 'rtmp://live.twitch.tv/app',
                  backupServerUrl: DEFAULT_BACKUP_URLS.twitch,
                  targetFormat: 'horizontal',
                  bitrateKbps: 6000,
                },
                tiktok: {
                  serverUrl: 'rtmp://live-push.tiktok.com/live',
                  backupServerUrl: DEFAULT_BACKUP_URLS.tiktok,
                  targetFormat: 'vertical',
                  bitrateKbps: 4500,
                },
                facebook: {
                  serverUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/',
                  backupServerUrl: DEFAULT_BACKUP_URLS.facebook,
                  targetFormat: 'horizontal',
                  bitrateKbps: 4500,
                },
                instagram: {
                  serverUrl: 'rtmps://live-upload.instagram.com:443/rtmp/',
                  backupServerUrl: DEFAULT_BACKUP_URLS.instagram,
                  targetFormat: 'vertical',
                  bitrateKbps: 4500,
                },
                custom_rtmp: {
                  serverUrl: 'rtmp://live.custom.com/app',
                  backupServerUrl: DEFAULT_BACKUP_URLS.custom_rtmp,
                  targetFormat: 'horizontal',
                  bitrateKbps: 6000,
                },
                custom_srt: {
                  serverUrl: 'srt://ingest.custom.com:9000?mode=caller',
                  backupServerUrl: DEFAULT_BACKUP_URLS.custom_srt,
                  targetFormat: 'horizontal',
                  bitrateKbps: 6000,
                },
              };
              const preset = presets[platform];
              const newDest: StreamDestination = {
                id: `dest_${Date.now()}`,
                name: `Destino ${destinations.length + 1}`,
                platform,
                targetFormat: preset.targetFormat,
                serverUrl: preset.serverUrl,
                backupServerUrl: preset.backupServerUrl,
                streamKey: '',
                bitrateKbps: preset.bitrateKbps,
                audioBitrateKbps: 160,
                audioMixBus: 'master',
                fps: 60,
                encoder: destinations[0]?.encoder || 'vp9_webrtc',
                includeInGlobalStream: false,
                isConfigured: false,
                isStreaming: false,
                streamDurationSeconds: 0,
                bytesSent: 0,
                failoverEnabled: true,
                connectionState: 'standby',
                activeServerRole: 'primary',
                reconnectAttempts: 0,
                lastFailoverAt: null,
              };
              setDestinations((prev) => [...prev, newDest]);
            }}
            onDeleteDestination={async (id) => {
              await whipStreamer.stopSession(id);
              delete failoverTickMapRef.current[id];
              delete whipBitrateKbpsRef.current[id];
              setDestinations((prev) => prev.filter((d) => d.id !== id));
            }}
            onToggleRecordH={() => handleToggleRecord('horizontal')}
            onToggleRecordV={() => handleToggleRecord('vertical')}
            failoverConfig={failoverConfig}
            onUpdateFailoverConfig={setFailoverConfig}
            failoverEvents={failoverEvents}
            onClearFailoverEvents={() => setFailoverEvents([])}
            onRestorePrimaryServer={handleRestorePrimaryServer}
            onClose={() => handleCloseDock('multistream')}
          />
        );
      default:
        return null;
    }
  };

  const selectedSource =
    editingScene?.sources.find((s) => s.id === selectedSourceId) ||
    editingScene?.sources[0] ||
    null;
  const isStreamingH = destinations.some((d) => d.targetFormat === 'horizontal' && d.isStreaming);
  const isStreamingV = destinations.some((d) => d.targetFormat === 'vertical' && d.isStreaming);

  // Filter and sort docks for each docked zone
  const sortByOrder = (a: DockConfig, b: DockConfig) => (a.order ?? 99) - (b.order ?? 99);

  const leftDocks = (Object.keys(docks) as DockId[])
    .map((id) => docks[id])
    .filter((d) => d.isOpen && !d.isFloating && d.zone === 'left')
    .sort(sortByOrder);

  const centerDocks = (Object.keys(docks) as DockId[])
    .map((id) => docks[id])
    .filter((d) => d.isOpen && !d.isFloating && d.zone === 'center')
    .sort(sortByOrder);

  const bottomDocks = (Object.keys(docks) as DockId[])
    .map((id) => docks[id])
    .filter((d) => d.isOpen && !d.isFloating && d.zone === 'bottom')
    .sort(sortByOrder);

  const rightDocks = (Object.keys(docks) as DockId[])
    .map((id) => docks[id])
    .filter((d) => d.isOpen && !d.isFloating && d.zone === 'right')
    .sort(sortByOrder);

  const floatingDocks = (Object.keys(docks) as DockId[])
    .map((id) => docks[id])
    .filter((d) => d.isOpen && d.isFloating);

  type ZoneEntry =
    | {
        kind: 'single';
        dock: DockConfig;
        dockIds: DockId[];
        isCollapsed: boolean;
        flexWeight: number;
      }
    | {
        kind: 'group';
        groupId: string;
        docks: DockConfig[];
        dockIds: DockId[];
        isCollapsed: boolean;
        flexWeight: number;
      };

  const buildZoneEntries = (zoneDocks: DockConfig[]): ZoneEntry[] => {
    const groupedMap = new Map<string, DockConfig[]>();
    zoneDocks.forEach((d) => {
      if (d.tabGroup) {
        const arr = groupedMap.get(d.tabGroup) || [];
        arr.push(d);
        groupedMap.set(d.tabGroup, arr);
      }
    });

    const emittedGroups = new Set<string>();
    const entries: ZoneEntry[] = [];
    zoneDocks.forEach((d) => {
      if (d.tabGroup) {
        const members = groupedMap.get(d.tabGroup) || [];
        if (members.length >= 2) {
          if (emittedGroups.has(d.tabGroup)) return;
          emittedGroups.add(d.tabGroup);
          entries.push({
            kind: 'group',
            groupId: d.tabGroup,
            docks: members,
            dockIds: members.map((m) => m.id),
            isCollapsed: members.every((m) => m.isCollapsed),
            flexWeight: Math.max(...members.map((m) => m.flexWeight ?? 1)),
          });
          return;
        }
      }
      entries.push({
        kind: 'single',
        dock: d,
        dockIds: [d.id],
        isCollapsed: d.isCollapsed,
        flexWeight: d.flexWeight ?? 1,
      });
    });
    return entries;
  };

  const renderZoneEntries = (
    zone: 'left' | 'center' | 'bottom' | 'right',
    zoneDocks: DockConfig[]
  ) => {
    const dir = zoneDirections[zone];
    const entries = buildZoneEntries(zoneDocks);

    return entries.map((entry, idx) => {
      const nextEntry = entries[idx + 1];
      const showSplitter =
        !isUiLocked && nextEntry && !entry.isCollapsed && !nextEntry.isCollapsed;
      const isActiveSplit =
        resizingSplit?.firstIds[0] === entry.dockIds[0] &&
        resizingSplit?.secondIds[0] === nextEntry?.dockIds[0];

      return (
        <React.Fragment
          key={entry.kind === 'group' ? `grp_${entry.groupId}` : entry.dock.id}
        >
          {entry.kind === 'group' ? (
            <TabbedDockGroup
              groupId={entry.groupId}
              docks={entry.docks}
              zoneDirection={dir}
              isUiLocked={isUiLocked}
              isDragTarget={entry.dockIds.includes(dragOverDockId as DockId)}
              isDraggingAny={Boolean(draggingDockId)}
              getDockIcon={getDockIcon}
              renderDockContent={renderDockContent}
              onToggleCollapseGroup={handleToggleCollapseGroup}
              onToggleFloating={handleToggleFloating}
              onUngroupTab={handleUngroupTab}
              onClose={handleCloseDock}
              onDragStartDock={handleDragStartDock}
              onDragEndDock={handleDragEndDock}
              onDragOverDock={handleDragOverDock}
              onDropOnDock={handleDropOnDock}
            />
          ) : (
            <DockContainer
              dock={entry.dock}
              icon={getDockIcon(entry.dock.id)}
              isUiLocked={isUiLocked}
              zoneDirection={dir}
              onToggleZoneDirection={handleToggleZoneDirection}
              canMoveEarlier={idx > 0}
              canMoveLater={idx < entries.length - 1}
              isDragTarget={dragOverDockId === entry.dock.id}
              isDraggingAny={Boolean(draggingDockId)}
              onMoveOrder={handleMoveOrder}
              onToggleCollapse={handleToggleCollapse}
              onToggleFloating={handleToggleFloating}
              onMoveZone={handleMoveZone}
              onClose={handleCloseDock}
              onDragStartDock={handleDragStartDock}
              onDragEndDock={handleDragEndDock}
              onDragOverDock={handleDragOverDock}
              onDropOnDock={handleDropOnDock}
            >
              {renderDockContent(entry.dock.id)}
            </DockContainer>
          )}

          {showSplitter && (
            <div
              onMouseDown={(e) =>
                handleStartSplitResize(
                  entry.dockIds,
                  nextEntry.dockIds,
                  entry.flexWeight,
                  nextEntry.flexWeight,
                  dir,
                  e
                )
              }
              onDoubleClick={() =>
                handleResetSplitResize(entry.dockIds, nextEntry.dockIds)
              }
              className={`${
                dir === 'vertical'
                  ? 'h-1.5 cursor-row-resize'
                  : 'w-1.5 cursor-col-resize'
              } shrink-0 rounded group flex items-center justify-center transition-colors select-none ${
                isActiveSplit ? 'bg-white/15' : 'hover:bg-white/10'
              }`}
              title="Arraste para ampliar ou diminuir os módulos (duplo clique para igualar)"
            >
              <span
                className={`rounded-full transition-all ${
                  dir === 'vertical'
                    ? isActiveSplit
                      ? 'h-0.5 w-14 bg-neutral-400'
                      : 'h-0.5 w-9 bg-neutral-700/80 group-hover:w-14 group-hover:bg-neutral-400'
                    : isActiveSplit
                    ? 'w-0.5 h-12 bg-neutral-400'
                    : 'w-0.5 h-8 bg-neutral-700/80 group-hover:h-12 group-hover:bg-neutral-400'
                }`}
              />
            </div>
          )}
        </React.Fragment>
      );
    });
  };

  const renderZoneDirectionBadge = (
    zone: 'left' | 'center' | 'bottom' | 'right',
    count: number
  ) => {
    if (isUiLocked || count < 2) return null;
    const isHoriz = zoneDirections[zone] === 'horizontal';
    return (
      <button
        type="button"
        onClick={() => handleToggleZoneDirection(zone)}
        className={`absolute ${
          zone === 'bottom' ? 'bottom-2 left-2' : 'bottom-2 right-2'
        } z-20 p-1 rounded-md bg-[#0b0e14]/90 hover:bg-neutral-800 border border-neutral-700/70 text-slate-400 hover:text-slate-200 shadow-md opacity-55 hover:opacity-100 transition-all`}
        title={
          isHoriz
            ? 'Alternar zona para empilhamento Vertical'
            : 'Alternar zona para lado a lado Horizontal'
        }
      >
        {isHoriz ? <Rows2 className="w-3 h-3" /> : <Columns2 className="w-3 h-3" />}
      </button>
    );
  };

  const effectiveMonitorViewMode: MonitorViewMode = (() => {
    const pvw = docks.pvw_monitor.isOpen;
    const pgm = docks.pgm_monitor.isOpen;
    const vert = docks.vertical_monitor.isOpen;
    if (pvw && pgm && vert) return 'studio_all';
    if (pvw && pgm && !vert) return 'pvw_pgm';
    if (!pvw && pgm && vert) return 'both';
    if (!pvw && pgm && !vert) return 'horizontal_only';
    if (!pvw && !pgm && vert) return 'vertical_only';
    return monitorViewMode;
  })();

  const isMonitorDockMounted = (dockId: DockId): boolean => {
    const dock = docks[dockId];
    if (!dock.isOpen) return false;
    if (dock.isFloating) return !dock.isCollapsed;
    if (dock.tabGroup) {
      const groupMembers = (Object.values(docks) as DockConfig[]).filter(
        (d) =>
          d.isOpen &&
          !d.isFloating &&
          d.zone === dock.zone &&
          d.tabGroup === dock.tabGroup
      );
      if (groupMembers.length >= 2) {
        return !groupMembers.every((m) => m.isCollapsed);
      }
    }
    return !dock.isCollapsed;
  };

  return (
    <div className="flex flex-col h-screen w-screen bg-[#080a0f] text-slate-100 overflow-hidden font-sans">
      {/* 1. Header Bar */}
      <TopBar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab === 'live_inputs') handleSelectPreset('live_inputs');
          else if (tab === 'color_grading') {
            setEditingBus('preview');
            if (previewScene && !previewScene.sources.some((s) => s.id === selectedSourceId)) {
              setSelectedSourceId(previewScene.sources[0]?.id || null);
            }
            handleSelectPreset('colorist');
          }
          else if (tab === 'audio_mixer') handleSelectPreset('audio_director');
          else if (tab === 'production_tools') handleSelectPreset('vertical_first');
          else if (tab === 'multistream') handleSelectPreset('multistream');
          else if (tab === 'studio') handleSelectPreset('standard');
        }}
        docks={docks}
        activePreset={activePreset}
        isUiLocked={isUiLocked}
        onToggleDock={handleToggleDock}
        onSelectPreset={handleSelectPreset}
        onResetLayout={handleResetLayout}
        onToggleLockUi={() => setIsUiLocked(!isUiLocked)}
        isStreamingHorizontal={isStreamingH}
        isStreamingVertical={isStreamingV}
        isRecordingHorizontal={recordingH.isRecording}
        isRecordingVertical={recordingV.isRecording}
        isVirtualCamActive={isVirtualCamActive}
        metrics={metrics}
        onToggleStreamBoth={handleToggleStreamBoth}
        onToggleRecordBoth={handleToggleRecordBoth}
        onToggleVirtualCam={handleToggleVirtualCam}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenHotkeys={() => setIsHotkeysOpen(true)}
        onOpenStats={() => setIsStatsOpen(true)}
        sessionStartTimestamp={sessionStartTimestamp}
        firstBroadcastStartTimestamp={firstBroadcastStartTimestamp}
        onResetOnAirTimer={() => setFirstBroadcastStartTimestamp(null)}
        canUndo={canUndo}
        canRedo={canRedo}
        undoLabel={undoLabel}
        redoLabel={redoLabel}
        onUndo={handleUndo}
        onRedo={handleRedo}
        studioSettings={studioSettings}
        lastOptimizedAt={lastEncoderOptimizeAt}
        onOptimizeEncoder={handleOptimizeEncoder}
        activeStreamCount={destinations.filter((d) => d.isStreaming).length}
        maxSimultaneousStreams={MAX_SIMULTANEOUS_MULTISTREAM}
        onToggleMultistreamFloating={handleToggleMultistreamFloating}
        onFloatDock={handleFloatDock}
        customPresets={customPresets}
        onSaveCustomPreset={handleSaveCustomPreset}
        onApplyCustomPreset={handleApplyCustomPreset}
        onDeleteCustomPreset={handleDeleteCustomPreset}
        profiles={profiles}
        activeProfileId={activeProfileId}
        onSwitchProfile={handleSwitchProfile}
        onCreateProfile={handleCreateProfile}
        onSaveActiveProfile={handleSaveActiveProfile}
        onRenameProfile={handleRenameProfile}
        onDuplicateProfile={handleDuplicateProfile}
        onDeleteProfile={handleDeleteProfile}
        monitorViewMode={effectiveMonitorViewMode}
        onChangeMonitorViewMode={handleChangeMonitorViewMode}
        showSafeAreas={
          Boolean(
            studioSettings.guides?.monitors.program.show ||
              studioSettings.guides?.monitors.preview.show ||
              studioSettings.guides?.monitors.vertical.show
          ) || showSafeAreas
        }
        onToggleSafeAreas={() => {
          const currentAny = Boolean(
            studioSettings.guides?.monitors.program.show ||
              studioSettings.guides?.monitors.preview.show ||
              studioSettings.guides?.monitors.vertical.show
          );
          const nextShow = !currentAny;
          setShowSafeAreas(nextShow);
          if (studioSettings.guides) {
            handleSaveStudioSettings({
              ...studioSettings,
              guides: {
                ...studioSettings.guides,
                monitors: {
                  program: { ...studioSettings.guides.monitors.program, show: nextShow },
                  preview: { ...studioSettings.guides.monitors.preview, show: nextShow },
                  vertical: { ...studioSettings.guides.monitors.vertical, show: nextShow },
                },
              },
            });
          }
        }}
      />

      {/* 2. Fully Modular Workspace Viewport */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative bg-[#080a0f]">
        {/* Left Dock Zone */}
        {leftDocks.length > 0 && (
          <aside
            onDragOver={(e) => {
              if (!draggingDockId || isUiLocked) return;
              e.preventDefault();
              setDragOverZone('left');
            }}
            onDragLeave={() => setDragOverZone((z) => (z === 'left' ? null : z))}
            onDrop={(e) => handleDropOnZone('left', e)}
            style={{ width: `${zoneSizes.leftWidth}px` }}
            className={`flex ${
              zoneDirections.left === 'horizontal' ? 'flex-row overflow-x-auto' : 'flex-col overflow-y-auto'
            } shrink-0 border-r gap-1 p-1.5 bg-[#080a0f] min-h-0 relative transition-colors ${
              dragOverZone === 'left'
                ? 'border-neutral-500 bg-white/5'
                : 'border-neutral-800/80'
            }`}
          >
            {renderZoneEntries('left', leftDocks)}
            {renderZoneDirectionBadge('left', leftDocks.length)}
          </aside>
        )}

        {/* Left Column Resizer */}
        {leftDocks.length > 0 && !isUiLocked && (
          <div
            onMouseDown={(e) => handleStartZoneResize('left', e)}
            onDoubleClick={() => setZoneSizes((p) => ({ ...p, leftWidth: DEFAULT_ZONE_SIZES.leftWidth }))}
            className={`w-1.5 shrink-0 cursor-col-resize group flex items-center justify-center transition-colors select-none ${
              resizingZone === 'left' ? 'bg-white/15' : 'hover:bg-white/10'
            }`}
            title="Arraste para ampliar ou diminuir a coluna esquerda (clique duplo para restaurar)"
          >
            <span
              className={`w-0.5 rounded-full transition-all ${
                resizingZone === 'left'
                  ? 'h-12 bg-neutral-400'
                  : 'h-8 bg-neutral-700/80 group-hover:h-12 group-hover:bg-neutral-400'
              }`}
            />
          </div>
        )}

        {/* Center Main Work Area */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-[#080a0f] p-1.5 gap-1 relative">
          {/* Center Upper Section */}
          <div
            onDragOver={(e) => {
              if (!draggingDockId || isUiLocked) return;
              e.preventDefault();
              setDragOverZone('center');
            }}
            onDragLeave={() => setDragOverZone((z) => (z === 'center' ? null : z))}
            onDrop={(e) => handleDropOnZone('center', e)}
            className={`flex-1 flex ${
              zoneDirections.center === 'horizontal' ? 'flex-row' : 'flex-col'
            } min-h-0 min-w-0 gap-1 relative rounded-lg transition-colors ${
              dragOverZone === 'center' ? 'ring-1 ring-neutral-400/60 bg-white/[0.03]' : ''
            }`}
          >
            {centerDocks.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-500 bg-[#0e1219] rounded-lg border border-dashed border-neutral-800/80">
                <Monitor className="w-10 h-10 text-slate-600 mb-2" />
                <p className="text-sm font-semibold text-slate-200">Área Central Livre</p>
                <p className="text-xs text-slate-500 mt-1">
                  Arraste qualquer módulo para cá ou restaure os Monitores abaixo.
                </p>
                <button
                  onClick={() => handleChangeMonitorViewMode('studio_all')}
                  className="mt-3 px-3 py-1.5 bg-[#151b26] hover:bg-neutral-800 text-slate-200 text-xs font-semibold rounded border border-neutral-700/80 transition-colors"
                >
                  Restaurar Monitores ao Centro
                </button>
              </div>
            ) : (
              <>
                {renderZoneEntries('center', centerDocks)}
                {renderZoneDirectionBadge('center', centerDocks.length)}
              </>
            )}
          </div>

          {/* Bottom Shelf Resizer */}
          {bottomDocks.length > 0 && !isUiLocked && (
            <div
              onMouseDown={(e) => handleStartZoneResize('bottom', e)}
              onDoubleClick={() => setZoneSizes((p) => ({ ...p, bottomHeight: DEFAULT_ZONE_SIZES.bottomHeight }))}
              className={`h-1.5 shrink-0 cursor-row-resize rounded group flex items-center justify-center transition-colors select-none ${
                resizingZone === 'bottom' ? 'bg-white/15' : 'bg-neutral-900/50 hover:bg-white/10'
              }`}
              title="Arraste para ampliar ou diminuir a área inferior (clique duplo para restaurar)"
            >
              <span
                className={`h-0.5 rounded-full transition-all ${
                  resizingZone === 'bottom'
                    ? 'w-16 bg-neutral-400'
                    : 'w-10 bg-neutral-700/80 group-hover:w-16 group-hover:bg-neutral-400'
                }`}
              />
            </div>
          )}

          {/* Bottom Shelf Section */}
          {bottomDocks.length > 0 && (
            <div
              onDragOver={(e) => {
                if (!draggingDockId || isUiLocked) return;
                e.preventDefault();
                setDragOverZone('bottom');
              }}
              onDragLeave={() => setDragOverZone((z) => (z === 'bottom' ? null : z))}
              onDrop={(e) => handleDropOnZone('bottom', e)}
              style={{ height: `${zoneSizes.bottomHeight}px` }}
              className={`shrink-0 flex ${
                zoneDirections.bottom === 'horizontal' ? 'flex-row' : 'flex-col overflow-y-auto'
              } gap-1 pt-0.5 min-h-0 rounded-lg relative transition-colors ${
                dragOverZone === 'bottom' ? 'ring-1 ring-neutral-400/60 bg-white/[0.03]' : ''
              }`}
            >
              {renderZoneEntries('bottom', bottomDocks)}
              {renderZoneDirectionBadge('bottom', bottomDocks.length)}
            </div>
          )}
        </main>

        {/* Right Column Resizer */}
        {rightDocks.length > 0 && !isUiLocked && (
          <div
            onMouseDown={(e) => handleStartZoneResize('right', e)}
            onDoubleClick={() => setZoneSizes((p) => ({ ...p, rightWidth: DEFAULT_ZONE_SIZES.rightWidth }))}
            className={`w-1.5 shrink-0 cursor-col-resize group flex items-center justify-center transition-colors select-none ${
              resizingZone === 'right' ? 'bg-white/15' : 'hover:bg-white/10'
            }`}
            title="Arraste para ampliar ou diminuir a coluna direita (clique duplo para restaurar)"
          >
            <span
              className={`w-0.5 rounded-full transition-all ${
                resizingZone === 'right'
                  ? 'h-12 bg-neutral-400'
                  : 'h-8 bg-neutral-700/80 group-hover:h-12 group-hover:bg-neutral-400'
              }`}
            />
          </div>
        )}

        {/* Right Dock Column */}
        {rightDocks.length > 0 && (
          <aside
            onDragOver={(e) => {
              if (!draggingDockId || isUiLocked) return;
              e.preventDefault();
              setDragOverZone('right');
            }}
            onDragLeave={() => setDragOverZone((z) => (z === 'right' ? null : z))}
            onDrop={(e) => handleDropOnZone('right', e)}
            style={{
              width: `${
                rightDocks.length === 1 && rightDocks[0].id === 'master_meter'
                  ? Math.max(228, Math.min(zoneSizes.rightWidth, 252))
                  : zoneSizes.rightWidth
              }px`,
            }}
            className={`flex ${
              zoneDirections.right === 'horizontal' ? 'flex-row overflow-x-auto' : 'flex-col overflow-y-auto'
            } shrink-0 border-l gap-1 p-1.5 bg-[#080a0f] min-h-0 relative transition-colors ${
              dragOverZone === 'right'
                ? 'border-neutral-500 bg-white/5'
                : 'border-neutral-800/80'
            }`}
          >
            {renderZoneEntries('right', rightDocks)}
            {renderZoneDirectionBadge('right', rightDocks.length)}
          </aside>
        )}

        {/* Pointer-Shield Overlay during zone/module resizing */}
        {(resizingZone || resizingSplit) && (
          <div
            className={`fixed inset-0 z-50 select-none ${
              resizingZone === 'bottom' || resizingSplit?.direction === 'vertical'
                ? 'cursor-row-resize'
                : 'cursor-col-resize'
            }`}
          />
        )}

        {/* Floating Drop Bar while dragging any docked module */}
        {draggingDockId && !isUiLocked && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverZone('floating');
            }}
            onDragLeave={() => setDragOverZone((z) => (z === 'floating' ? null : z))}
            onDrop={(e) => handleDropOnZone('floating', e)}
            className={`absolute top-2 left-1/2 -translate-x-1/2 z-40 px-4 py-1.5 rounded-full border-2 border-dashed text-[11px] font-mono shadow-xl backdrop-blur-md transition-colors ${
              dragOverZone === 'floating'
                ? 'border-neutral-300 bg-neutral-900/90 text-slate-100 scale-105'
                : 'border-neutral-600 bg-[#080a0f]/90 text-slate-300'
            }`}
          >
            Solte aqui para Janela Flutuante
          </div>
        )}

        {/* Snap-to-Dock Indicators while dragging a Floating Window */}
        {floatingSnapZone && !isUiLocked && (
          <div
            className={`fixed z-50 pointer-events-none rounded-xl border-2 border-dashed border-neutral-400 bg-white/10 flex items-center justify-center text-xs font-mono font-semibold text-slate-200 shadow-2xl ${
              floatingSnapZone === 'left'
                ? 'top-14 bottom-2 left-2 w-48'
                : floatingSnapZone === 'right'
                ? 'top-14 bottom-2 right-2 w-48'
                : floatingSnapZone === 'bottom'
                ? 'left-20 right-20 bottom-2 h-36'
                : 'top-14 left-1/4 right-1/4 h-28'
            }`}
          >
            Solte para acoplar em{' '}
            {floatingSnapZone === 'left'
              ? 'Barra Esquerda'
              : floatingSnapZone === 'right'
              ? 'Barra Direita'
              : floatingSnapZone === 'bottom'
              ? 'Área Inferior'
              : 'Área Central'}
          </div>
        )}

        {/* Non-Shifting Floating Drop Zone Overlays for Empty Zones While Dragging */}
        {draggingDockId && !isUiLocked && leftDocks.length === 0 && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverZone('left');
            }}
            onDragLeave={() => setDragOverZone((z) => (z === 'left' ? null : z))}
            onDrop={(e) => handleDropOnZone('left', e)}
            className={`absolute top-2 bottom-2 left-2 w-24 z-30 rounded-lg border-2 border-dashed flex items-center justify-center p-2 text-center text-[11px] font-mono transition-colors ${
              dragOverZone === 'left'
                ? 'border-neutral-400 bg-neutral-900/80 text-slate-100'
                : 'border-neutral-600 bg-[#080a0f]/85 text-slate-300'
            }`}
          >
            Solte à Esquerda
          </div>
        )}

        {draggingDockId && !isUiLocked && rightDocks.length === 0 && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverZone('right');
            }}
            onDragLeave={() => setDragOverZone((z) => (z === 'right' ? null : z))}
            onDrop={(e) => handleDropOnZone('right', e)}
            className={`absolute top-2 bottom-2 right-2 w-24 z-30 rounded-lg border-2 border-dashed flex items-center justify-center p-2 text-center text-[11px] font-mono transition-colors ${
              dragOverZone === 'right'
                ? 'border-neutral-400 bg-neutral-900/80 text-slate-100'
                : 'border-neutral-600 bg-[#080a0f]/85 text-slate-300'
            }`}
          >
            Solte à Direita
          </div>
        )}

        {draggingDockId && !isUiLocked && bottomDocks.length === 0 && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverZone('bottom');
            }}
            onDragLeave={() => setDragOverZone((z) => (z === 'bottom' ? null : z))}
            onDrop={(e) => handleDropOnZone('bottom', e)}
            className={`absolute left-28 right-28 bottom-2 h-20 z-30 rounded-lg border-2 border-dashed flex items-center justify-center p-2 text-center text-[11px] font-mono transition-colors ${
              dragOverZone === 'bottom'
                ? 'border-neutral-400 bg-neutral-900/80 text-slate-100'
                : 'border-neutral-600 bg-[#080a0f]/85 text-slate-300'
            }`}
          >
            Solte na Área Inferior
          </div>
        )}

        {/* Floating Windows Overlay Layer */}
        {floatingDocks.map((dock) => (
          <FloatingDockWindow
            key={dock.id}
            dock={dock}
            icon={getDockIcon(dock.id)}
            isUiLocked={isUiLocked}
            onUpdatePos={handleUpdateFloatingPos}
            onBringToFront={handleBringToFront}
            onToggleCollapse={handleToggleCollapse}
            onToggleFloating={handleToggleFloating}
            onMoveZone={handleMoveZone}
            onClose={handleCloseDock}
            onFloatingDragMove={handleFloatingDragMove}
            onFloatingDragEnd={handleFloatingDragEnd}
          >
            {renderDockContent(dock.id)}
          </FloatingDockWindow>
        ))}

        {/* Independent Hidden Canvas Fallbacks (Keep Compositor Active when individual monitor docks close/collapse) */}
        {!isMonitorDockMounted('pgm_monitor') && (
          <canvas ref={horizontalCanvasRef} width={1920} height={1080} className="hidden" />
        )}
        {!isMonitorDockMounted('vertical_monitor') && (
          <canvas ref={verticalCanvasRef} width={1080} height={1920} className="hidden" />
        )}
        {!isMonitorDockMounted('pvw_monitor') && (
          <canvas ref={previewCanvasRef} width={1920} height={1080} className="hidden" />
        )}
      </div>

      {/* 3. Studio Telemetry & Output Footer */}
      <StudioFooter
        metrics={metrics}
        studioSettings={studioSettings}
        destinations={destinations}
        recordingH={recordingH}
        recordingV={recordingV}
        isVirtualCamActive={isVirtualCamActive}
        scenes={scenes}
        activeSceneId={activeSceneId}
        projectionTarget={projectionTarget}
        onSelectProjection={handleSelectProjection}
        onFocusProjection={() => projectorRef.current?.focusWindowSync()}
        isMultistreamFloatingOpen={docks.multistream.isOpen && docks.multistream.isFloating}
        onToggleMultistreamFloating={handleToggleMultistreamFloating}
        onOpenStats={() => setIsStatsOpen(true)}
      />

      {/* Second Monitor / Multiview / Scene Projector */}
      <SecondMonitorProjector
        ref={projectorRef}
        target={projectionTarget}
        onChangeTarget={setProjectionTarget}
        onClose={() => setProjectionTarget(null)}
        scenes={scenes}
        activeSceneId={activeSceneId}
        previewSceneId={previewScene?.id || previewSceneId}
        horizontalCanvasRef={horizontalCanvasRef}
        previewCanvasRef={previewCanvasRef}
        verticalCanvasRef={verticalCanvasRef}
        fps={studioSettings.video.fps}
      />

      {/* Modals */}
      <AddSourceModal
        isOpen={isAddSourceOpen || Boolean(editingModalSource)}
        onClose={() => {
          setIsAddSourceOpen(false);
          setEditingSourceTarget(null);
          setPendingVerticalAddTarget(null);
        }}
        onAddSource={handleAddSource}
        editingSource={editingModalSource}
        onUpdateSource={handleUpdateSource}
        initialVerticalSlotPreset={pendingVerticalAddTarget?.initialVerticalPreset}
        initialVerticalTransform={pendingVerticalAddTarget?.verticalTransform}
        targetVerticalLabel={pendingVerticalAddTarget?.slotLabel}
      />

      <SourceTransformModal
        isOpen={Boolean(transformTarget && transformModalSource)}
        source={transformModalSource}
        initialFormat={transformTarget?.format ?? 'horizontal'}
        onClose={() => setTransformTarget(null)}
        onUpdateTransform={handleUpdateSourceTransform}
        onUpdateSourceFilters={handleUpdateSourceFilters}
        onUpdateMediaConfig={(sourceId, updates) =>
          handleUpdateBusMediaConfig(
            sourceId,
            editingBus === 'preview' ? 'pvw' : 'pgm',
            updates
          )
        }
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={studioSettings}
        onSaveSettings={handleSaveStudioSettings}
        onExportProfile={handleExportProfile}
        onImportProfile={handleImportProfile}
        onResetFactory={handleResetFactory}
        metrics={metrics}
        isAnyLive={isStreamingH || isStreamingV}
        isAnyRecording={recordingH.isRecording || recordingV.isRecording}
        onOptimizeEncoder={handleOptimizeEncoder}
        audioChannels={audioChannels}
        onUpdateMasterVolume={(vol) => {
          const master = audioChannels.find((c) => c.id.startsWith('master'));
          if (master) handleVolumeChange(master.id, vol);
        }}
        onToggleMasterMute={handleToggleMasterMute}
      />

      <HotkeysHelpModal
        isOpen={isHotkeysOpen}
        onClose={() => setIsHotkeysOpen(false)}
      />

      <StreamStatsModal
        isOpen={isStatsOpen}
        onClose={() => setIsStatsOpen(false)}
        metrics={metrics}
        history={telemetryHistory}
        destinations={destinations}
        recordingH={recordingH}
        recordingV={recordingV}
        isVirtualCamActive={isVirtualCamActive}
        activeScene={activeScene}
        scenesCount={scenes.length}
        audioChannels={audioChannels}
        onResetCounters={() => {
          broadcastCompositor.resetMetrics();
          setMetrics((prev) => ({ ...prev, droppedFrames: 0, totalFrames: 0 }));
        }}
      />

      {isMasterFiltersOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsMasterFiltersOpen(false)}
        >
          <div
            className="w-full max-w-[500px] h-[540px] max-h-[82vh] bg-[#0b0e14] border border-neutral-700/80 rounded-xl shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <EffectsRackPanel
              channels={audioChannels}
              selectedChannelId={
                audioChannels.some((c) => c.id === masterFiltersChannelId)
                  ? masterFiltersChannelId
                  : audioChannels.find((c) => c.id === 'master_h')?.id || audioChannels[0]?.id || 'master_h'
              }
              onSelectChannel={setMasterFiltersChannelId}
              onPanChange={handlePanChange}
              onUpdateFilters={handleUpdateDspFilters}
              onClose={() => setIsMasterFiltersOpen(false)}
              className="w-full flex-1 min-h-0"
              headerTitle="Filtros de Áudio · Master"
            />
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
