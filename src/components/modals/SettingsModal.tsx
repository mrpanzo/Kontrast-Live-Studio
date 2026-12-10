/**
 * SettingsModal Component - Kontrast Live Studio
 * Studio Settings dialog matching the multi-tab layout, search bar (Ctrl+F),
 * Audio routing matrix, Recording presets, Remote Control/Operator, Failover,
 * NDI, Media folder, Performance, Safe Guides, Integrations, Hotkeys, and Advanced diagnostics.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Settings,
  Volume2,
  Circle,
  Network,
  Globe,
  Search,
  Folder,
  Monitor,
  LayoutGrid,
  Plug,
  Keyboard,
  Code2,
  Download,
  Upload,
  RotateCcw,
  Check,
  AlertCircle,
  ChevronUp,
  ChevronDown,
  FolderOpen,
  Copy,
  RefreshCw,
  Clock,
  SlidersHorizontal,
  Play,
  Square,
  Save,
  Radio,
  Cpu,
} from 'lucide-react';
import {
  AudioChannel,
  DEFAULT_GUIDE_FLAGS,
  DEFAULT_STUDIO_SETTINGS,
  GuideMonitorFlags,
  PerformanceMetrics,
  StudioSettings,
} from '../../types';
import { RangeSlider } from '../common/RangeSlider';

export type SettingsTabId =
  | 'geral'
  | 'audio'
  | 'gravacao'
  | 'equipamentos_rede'
  | 'midias'
  | 'desempenho'
  | 'guias'
  | 'integracoes'
  | 'atalhos'
  | 'avancado';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: StudioSettings;
  onSaveSettings: (nextSettings: StudioSettings) => void;
  onExportProfile: () => void;
  onImportProfile: (jsonString: string) => boolean;
  onResetFactory?: () => void;
  metrics?: PerformanceMetrics;
  isAnyLive?: boolean;
  isAnyRecording?: boolean;
  onOptimizeEncoder?: () => void;
  audioChannels?: AudioChannel[];
  onUpdateMasterVolume?: (vol: number) => void;
  onToggleMasterMute?: () => void;
}

interface NavItemDef {
  id: SettingsTabId;
  label: string;
  keywords: string[];
  icon: React.ComponentType<{ className?: string }>;
  dotColor?: string;
}

const NAV_ITEMS: NavItemDef[] = [
  {
    id: 'geral',
    label: 'Geral',
    keywords: ['densidade', 'idioma', 'alertas', 'duplo clique', 'formato', 'video', 'resolucao', 'fps', 'exportar', 'importar'],
    icon: Settings,
  },
  {
    id: 'audio',
    label: 'Áudio',
    keywords: ['fones', 'operador', 'master', 'bus', 'latencia', 'matriz', 'cabos virtuais', 'dispositivos', 'silenciar'],
    icon: Volume2,
  },
  {
    id: 'gravacao',
    label: 'Gravação',
    keywords: ['pasta', 'onde salvar', 'mp4', 'mov', 'mkv', 'qualidade', 'faixas', 'audio', 'queda de energia'],
    icon: Circle,
    dotColor: 'text-slate-200 fill-slate-200',
  },
  {
    id: 'equipamentos_rede',
    label: 'Equipamentos e rede',
    keywords: ['adaptador', 'gpu', 'webgl', 'placa de video', 'bitrate dinamico', 'hardware'],
    icon: Search,
  },
  {
    id: 'midias',
    label: 'Mídias',
    keywords: ['pasta', 'midias', 'vinhetas', 'cortes', 'animacoes'],
    icon: Folder,
  },
  {
    id: 'desempenho',
    label: 'Desempenho',
    keywords: ['otimizar', 'miniaturas', 'economia', 'ia', 'cpu', 'gpu', 'memoria', 'fps'],
    icon: Monitor,
  },
  {
    id: 'guias',
    label: 'Guias',
    keywords: ['margem', 'segura', 'acao', 'titulo', 'tercos', 'cruz', 'vertical', 'reels', 'tiktok', 'opacidade'],
    icon: LayoutGrid,
  },
  {
    id: 'integracoes',
    label: 'Integrações',
    keywords: ['reconexao', 'atraso', 'delay', 'websocket', 'midi', 'stream deck', 'prioridade'],
    icon: Plug,
  },
  {
    id: 'atalhos',
    label: 'Atalhos',
    keywords: ['teclas', 'hotkeys', 'cut', 'auto', 'espaco', 'enter', 'teclado'],
    icon: Keyboard,
  },
  {
    id: 'avancado',
    label: 'Avançado',
    keywords: ['diagnostico', 'navegador interno', 'aceleracao', 'sha-256', 'versao', 'fabrica', 'reset'],
    icon: Code2,
  },
];

const VIDEO_FORMAT_PRESETS: {
  id: string;
  label: string;
  baseResolutionH: StudioSettings['video']['baseResolutionH'];
  outputResolutionH: StudioSettings['video']['outputResolutionH'];
  fps: StudioSettings['video']['fps'];
}[] = [
  { id: '2160p60', label: '2160p60 (4K UHD)', baseResolutionH: '3840x2160', outputResolutionH: '1920x1080', fps: 60 },
  { id: '2160p30', label: '2160p30 (4K UHD)', baseResolutionH: '3840x2160', outputResolutionH: '1920x1080', fps: 30 },
  { id: '1440p60', label: '1440p60 (QHD)', baseResolutionH: '2560x1440', outputResolutionH: '1920x1080', fps: 60 },
  { id: '1080p60', label: '1080p60', baseResolutionH: '1920x1080', outputResolutionH: '1920x1080', fps: 60 },
  { id: '1080p59.94', label: '1080p59.94', baseResolutionH: '1920x1080', outputResolutionH: '1920x1080', fps: 59.94 },
  { id: '1080p50', label: '1080p50', baseResolutionH: '1920x1080', outputResolutionH: '1920x1080', fps: 50 },
  { id: '1080p30', label: '1080p30', baseResolutionH: '1920x1080', outputResolutionH: '1920x1080', fps: 30 },
  { id: '1080p24', label: '1080p24', baseResolutionH: '1920x1080', outputResolutionH: '1920x1080', fps: 24 },
  { id: '900p60', label: '900p60 (1600×900)', baseResolutionH: '1920x1080', outputResolutionH: '1600x900', fps: 60 },
  { id: '720p60', label: '720p60 (1280×720)', baseResolutionH: '1280x720', outputResolutionH: '1280x720', fps: 60 },
  { id: '720p30', label: '720p30 (1280×720)', baseResolutionH: '1280x720', outputResolutionH: '1280x720', fps: 30 },
  { id: '480p30', label: '480p30 (852×480)', baseResolutionH: '1280x720', outputResolutionH: '852x480', fps: 30 },
];

const HOTKEY_LABELS: { key: string; label: string; desc: string }[] = [
  { key: 'cut', label: 'Corte Direto (Hard CUT)', desc: 'Envia Preview (PVW) imediatamente para Program (PGM)' },
  { key: 'auto', label: 'Transição AUTO', desc: 'Executa a transição configurada (Fade/Slide/Wipe/Stinger)' },
  { key: 'transitions', label: 'Galeria de Transições', desc: 'Abre ou fecha o seletor visual de transições' },
  { key: 'muteMaster', label: 'Silenciar Áudio Master', desc: 'Ativa ou desativa o mudo no barramento Master' },
  { key: 'lowerThird', label: 'Alternar Lower Third', desc: 'Exibe ou oculta o GC / Lower Third no ar' },
  { key: 'colorGrading', label: 'Color Grading & Escopos', desc: 'Abre o painel de correção de cor e escopos' },
  { key: 'streamToggle', label: 'Iniciar / Parar Multistream', desc: 'Alterna transmissão simultânea 16:9 e 9:16' },
  { key: 'recordToggle', label: 'Iniciar / Parar Gravação ISO', desc: 'Alterna gravação local simultânea horizontal/vertical' },
  { key: 'undo', label: 'Desfazer Alteração', desc: 'Reverte a última edição em cena ou fonte' },
  { key: 'redo', label: 'Refazer Alteração', desc: 'Reaplica uma edição desfeita no histórico' },
];

const GUIDE_ROWS: {
  key: keyof GuideMonitorFlags;
  label: string;
  supportsVertical: boolean;
  supportsHorizontal: boolean;
}[] = [
  { key: 'show', label: 'Mostrar', supportsHorizontal: true, supportsVertical: true },
  { key: 'actionSafe93', label: 'Área de ação (93%)', supportsHorizontal: true, supportsVertical: false },
  { key: 'titleSafe90', label: 'Área de título (90%)', supportsHorizontal: true, supportsVertical: false },
  { key: 'centerCut43', label: 'Corte 4:3 (centro)', supportsHorizontal: true, supportsVertical: false },
  { key: 'customMargin', label: 'Margem personalizada', supportsHorizontal: true, supportsVertical: true },
  { key: 'ruleOfThirds', label: 'Regra dos terços', supportsHorizontal: true, supportsVertical: true },
  { key: 'centerCross', label: 'Cruz do centro', supportsHorizontal: true, supportsVertical: true },
  { key: 'crop916', label: 'Recorte 9:16 (Reels, Shorts, TikTok)', supportsHorizontal: true, supportsVertical: false },
  { key: 'crop11', label: 'Recorte 1:1 (quadrado)', supportsHorizontal: true, supportsVertical: true },
  { key: 'crop45', label: 'Recorte 4:5 (feed)', supportsHorizontal: true, supportsVertical: true },
];

function hydrateSettings(src: StudioSettings): StudioSettings {
  const cloned = JSON.parse(JSON.stringify(src)) as StudioSettings;
  return {
    ...DEFAULT_STUDIO_SETTINGS,
    ...cloned,
    general: { ...DEFAULT_STUDIO_SETTINGS.general, ...cloned.general },
    streamService: { ...DEFAULT_STUDIO_SETTINGS.streamService, ...cloned.streamService },
    output: {
      ...DEFAULT_STUDIO_SETTINGS.output,
      ...cloned.output,
      recordingAudioTracks: {
        ...DEFAULT_STUDIO_SETTINGS.output.recordingAudioTracks!,
        ...(cloned.output?.recordingAudioTracks || {}),
      },
    },
    audio: {
      ...DEFAULT_STUDIO_SETTINGS.audio,
      ...cloned.audio,
      busOutputs: {
        ...DEFAULT_STUDIO_SETTINGS.audio.busOutputs!,
        ...(cloned.audio?.busOutputs || {}),
      },
      busesEnabled: {
        ...DEFAULT_STUDIO_SETTINGS.audio.busesEnabled!,
        ...(cloned.audio?.busesEnabled || {}),
      },
      busMatrix: {
        ...DEFAULT_STUDIO_SETTINGS.audio.busMatrix!,
        ...(cloned.audio?.busMatrix || {}),
      },
    },
    video: { ...DEFAULT_STUDIO_SETTINGS.video, ...cloned.video },
    hotkeys: {
      ...DEFAULT_STUDIO_SETTINGS.hotkeys,
      ...cloned.hotkeys,
      bindings: {
        ...DEFAULT_STUDIO_SETTINGS.hotkeys.bindings,
        ...(cloned.hotkeys?.bindings || {}),
      },
    },
    accessibility: { ...DEFAULT_STUDIO_SETTINGS.accessibility, ...cloned.accessibility },
    advanced: { ...DEFAULT_STUDIO_SETTINGS.advanced, ...cloned.advanced },
    remoteControl: { ...DEFAULT_STUDIO_SETTINGS.remoteControl!, ...(cloned.remoteControl || {}) },
    remoteOperator: { ...DEFAULT_STUDIO_SETTINGS.remoteOperator!, ...(cloned.remoteOperator || {}) },
    failover: { ...DEFAULT_STUDIO_SETTINGS.failover!, ...(cloned.failover || {}) },
    ndi: { ...DEFAULT_STUDIO_SETTINGS.ndi!, ...(cloned.ndi || {}) },
    media: { ...DEFAULT_STUDIO_SETTINGS.media!, ...(cloned.media || {}) },
    performance: { ...DEFAULT_STUDIO_SETTINGS.performance!, ...(cloned.performance || {}) },
    guides: {
      ...DEFAULT_STUDIO_SETTINGS.guides!,
      ...(cloned.guides || {}),
      monitors: {
        program: {
          ...DEFAULT_GUIDE_FLAGS,
          ...(cloned.guides?.monitors?.program || {}),
        },
        preview: {
          ...DEFAULT_GUIDE_FLAGS,
          ...(cloned.guides?.monitors?.preview || {}),
        },
        vertical: {
          ...DEFAULT_GUIDE_FLAGS,
          actionSafe93: false,
          titleSafe90: false,
          ...(cloned.guides?.monitors?.vertical || {}),
        },
      },
    },
  };
}

function resolveVideoFormatId(video: StudioSettings['video']): string {
  const height = Number(video.outputResolutionH.split('x')[1] || 1080);
  const baseHeight = Number(video.baseResolutionH.split('x')[1] || 1080);
  const effectiveHeight = baseHeight > 1080 ? baseHeight : height;
  const candidate = VIDEO_FORMAT_PRESETS.find(
    (p) =>
      p.fps === video.fps &&
      (Number(p.outputResolutionH.split('x')[1]) === effectiveHeight ||
        Number(p.baseResolutionH.split('x')[1]) === effectiveHeight)
  );
  if (candidate) return candidate.id;
  return `${height}p${video.fps}`;
}

interface NumberUnitStepperProps {
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  onChange: (val: number) => void;
}

const NumberUnitStepper: React.FC<NumberUnitStepperProps> = ({
  value,
  min,
  max,
  step,
  suffix = '',
  onChange,
}) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState('');
  const clamp = (n: number) => Math.max(min, Math.min(max, n));

  return (
    <div className="flex items-stretch h-9 rounded-lg border border-neutral-800 hover:border-neutral-700 focus-within:border-sky-500 bg-[#080a0f] overflow-hidden transition-colors">
      <input
        type="text"
        value={focused ? draft : suffix ? `${value}${suffix}` : `${value}`}
        onFocus={() => {
          setFocused(true);
          setDraft(String(value));
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          const num = parseInt(e.target.value.replace(/[^\d-]/g, ''), 10);
          if (Number.isFinite(num)) onChange(clamp(num));
        }}
        onBlur={() => {
          const num = parseInt(draft.replace(/[^\d-]/g, ''), 10);
          if (Number.isFinite(num)) onChange(clamp(num));
          setFocused(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            onChange(clamp(value + (e.shiftKey ? step * 5 : step)));
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            onChange(clamp(value - (e.shiftKey ? step * 5 : step)));
          } else if (e.key === 'Enter') {
            (e.target as HTMLInputElement).blur();
          }
        }}
        className="flex-1 min-w-0 bg-transparent px-3 text-xs font-mono text-slate-100 tabular-nums focus:outline-none"
      />
      <div className="flex flex-col w-6 border-l border-neutral-800 bg-[#111620] shrink-0">
        <button
          type="button"
          onClick={(e) => onChange(clamp(value + (e.shiftKey ? step * 5 : step)))}
          className="flex-1 flex items-center justify-center text-slate-400 hover:bg-slate-800 hover:text-sky-300"
          tabIndex={-1}
        >
          <ChevronUp className="w-3 h-3" />
        </button>
        <div className="h-px bg-slate-800" />
        <button
          type="button"
          onClick={(e) => onChange(clamp(value - (e.shiftKey ? step * 5 : step)))}
          className="flex-1 flex items-center justify-center text-slate-400 hover:bg-slate-800 hover:text-sky-300"
          tabIndex={-1}
        >
          <ChevronDown className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};

interface StudioCheckProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  disabled?: boolean;
  ariaLabel?: string;
}

const StudioCheck: React.FC<StudioCheckProps> = ({
  checked,
  onChange,
  label,
  disabled = false,
  ariaLabel,
}) => (
  <label
    className={`inline-flex items-center gap-2.5 select-none ${
      disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
    }`}
  >
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel || label}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`w-[17px] h-[17px] rounded-[4px] border flex items-center justify-center transition-colors shrink-0 ${
        checked
          ? 'bg-sky-500 border-sky-400 text-[#070a0f]'
          : 'bg-[#080a0f] border-neutral-700 hover:border-neutral-500 text-transparent'
      }`}
    >
      <Check className="w-3 h-3 stroke-[3]" />
    </button>
    {label && <span className="text-xs text-slate-200">{label}</span>}
  </label>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSaveSettings,
  onExportProfile,
  onImportProfile,
  onResetFactory,
  metrics,
  isAnyLive = false,
  isAnyRecording = false,
  onOptimizeEncoder,
  audioChannels,
  onUpdateMasterVolume,
  onToggleMasterMute,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTabId>('geral');
  const [draft, setDraft] = useState<StudioSettings>(() => hydrateSettings(settings));
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingFormatId, setPendingFormatId] = useState<string>(() =>
    resolveVideoFormatId(settings.video)
  );
  const [pendingVerticalRes, setPendingVerticalRes] = useState<
    StudioSettings['video']['verticalResolution']
  >(settings.video.verticalResolution);
  const [pendingRecSnapshot, setPendingRecSnapshot] = useState<string>('');
  const [recordingSavedNotice, setRecordingSavedNotice] = useState(false);
  const [formatAppliedNotice, setFormatAppliedNotice] = useState(false);

  // Audio device detection + tone test
  const [audioOutputDevices, setAudioOutputDevices] = useState<string[]>([
    'Padrão do Sistema',
    'Nenhuma saída física',
  ]);
  const [isTestingHeadphone, setIsTestingHeadphone] = useState(false);
  const [showVirtualCableGuide, setShowVirtualCableGuide] = useState(false);
  const testToneCtxRef = useRef<AudioContext | null>(null);
  const testToneTimerRef = useRef<number | null>(null);

  const [hardwareSummary, setHardwareSummary] = useState<{
    cores: number;
    gpu: string;
    videoInputs: number;
    audioInputs: number;
    audioOutputs: number;
  }>({
    cores: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8,
    gpu: 'WebGL2 Hardware Accelerated Pipeline',
    videoInputs: 0,
    audioInputs: 0,
    audioOutputs: 0,
  });

  // Hotkeys, import/export, diagnostics, reset
  const [hotkeyFilter, setHotkeyFilter] = useState('');
  const [recordingHotkeyKey, setRecordingHotkeyKey] = useState<string | null>(null);
  const [importStatus, setImportStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [copiedDiagnostics, setCopiedDiagnostics] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync draft when modal opens
  useEffect(() => {
    if (isOpen) {
      const hydrated = hydrateSettings(settings);
      setDraft(hydrated);
      setPendingFormatId(resolveVideoFormatId(hydrated.video));
      setPendingVerticalRes(hydrated.video.verticalResolution);
      setPendingRecSnapshot(JSON.stringify(hydrated.output));
      setRecordingHotkeyKey(null);
      setConfirmReset(false);
      setStatusFeedback(null);
      setFormatAppliedNotice(false);
      setRecordingSavedNotice(false);
    }
  }, [isOpen, settings]);

  // Ctrl+F focuses modal search bar when open
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === 'Escape' && !recordingHotkeyKey) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, recordingHotkeyKey]);

  // Hotkey capture listener
  useEffect(() => {
    if (!recordingHotkeyKey) return;
    const handleKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
      const parts: string[] = [];
      if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
      if (e.altKey) parts.push('Alt');
      if (e.shiftKey) parts.push('Shift');
      const keyLabel = e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key;
      parts.push(keyLabel);
      const combo = parts.join(' + ');
      const next = hydrateSettings(draft);
      next.hotkeys.bindings[recordingHotkeyKey] = combo;
      setDraft(next);
      onSaveSettings(next);
      setRecordingHotkeyKey(null);
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [recordingHotkeyKey, draft, onSaveSettings]);

  // Enumerate local media devices when Audio or Hardware tab is active
  const refreshLocalDevices = async () => {
    try {
      let gpuName = 'WebGL2 GPU Pipeline';
      try {
        const canvas = document.createElement('canvas');
        const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
        if (gl) {
          const dbg = gl.getExtension('WEBGL_debug_renderer_info');
          if (dbg) {
            gpuName = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || gpuName;
          }
        }
      } catch {}

      if (navigator.mediaDevices?.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const outs = devices
          .filter((d) => d.kind === 'audiooutput' && d.label)
          .map((d) => d.label);
        const videoCount = devices.filter((d) => d.kind === 'videoinput').length;
        const audioInCount = devices.filter((d) => d.kind === 'audioinput').length;
        const audioOutCount = devices.filter((d) => d.kind === 'audiooutput').length;

        setAudioOutputDevices([
          'Nenhuma saída física',
          'Padrão do Sistema',
          ...outs,
        ]);
        setHardwareSummary({
          cores: navigator.hardwareConcurrency || 8,
          gpu: String(gpuName),
          videoInputs: videoCount,
          audioInputs: audioInCount,
          audioOutputs: audioOutCount,
        });
      }
    } catch {}
  };

  useEffect(() => {
    if (isOpen) {
      void refreshLocalDevices();
    }
    return () => {
      if (testToneTimerRef.current) window.clearTimeout(testToneTimerRef.current);
      if (testToneCtxRef.current) {
        testToneCtxRef.current.close().catch(() => {});
        testToneCtxRef.current = null;
      }
    };
  }, [isOpen]);

  const stopHeadphoneTest = () => {
    if (testToneTimerRef.current) {
      window.clearTimeout(testToneTimerRef.current);
      testToneTimerRef.current = null;
    }
    if (testToneCtxRef.current) {
      testToneCtxRef.current.close().catch(() => {});
      testToneCtxRef.current = null;
    }
    setIsTestingHeadphone(false);
  };

  const startHeadphoneTest = () => {
    stopHeadphoneTest();
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const vol = ((draft.audio.headphoneVolume ?? 100) / 100) * 0.14;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.75);
      gain.gain.setValueAtTime(vol, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.5);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 1.5);
      testToneCtxRef.current = ctx;
      setIsTestingHeadphone(true);
      testToneTimerRef.current = window.setTimeout(() => {
        stopHeadphoneTest();
      }, 1500);
    } catch {}
  };

  // Helper that updates draft AND persists immediately for instant-effect studio controls
  const commitSettings = (updater: (prev: StudioSettings) => StudioSettings, flash?: string) => {
    setDraft((prev) => {
      const next = updater(hydrateSettings(prev));
      onSaveSettings(next);
      return next;
    });
    if (flash) {
      setStatusFeedback(flash);
      window.setTimeout(() => setStatusFeedback(null), 1800);
    }
  };

  const filteredNavItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return NAV_ITEMS;
    return NAV_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.keywords.some((kw) => kw.includes(q))
    );
  }, [searchQuery]);

  if (!isOpen) return null;

  const isRecordingDirty = JSON.stringify(draft.output) !== pendingRecSnapshot;
  const masterChannel = audioChannels?.find((c) => c.id.startsWith('master'));

  const inputClass =
    'h-9 w-full rounded-lg bg-[#080a0f] border border-neutral-800 hover:border-neutral-700 focus:border-sky-500 px-3 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none transition-colors';
  const selectClass =
    'h-9 w-full rounded-lg bg-[#080a0f] border border-neutral-800 hover:border-neutral-700 focus:border-sky-500 px-3 text-xs text-slate-100 focus:outline-none transition-colors';
  const btnSecondary =
    'inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-xs font-medium text-slate-100 transition-colors whitespace-nowrap shrink-0';
  const sectionHeaderClass =
    'flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400';

  const handleApplyVideoFormat = () => {
    const preset = VIDEO_FORMAT_PRESETS.find((p) => p.id === pendingFormatId);
    if (!preset) return;
    commitSettings((prev) => ({
      ...prev,
      video: {
        ...prev.video,
        baseResolutionH: preset.baseResolutionH,
        outputResolutionH: preset.outputResolutionH,
        verticalResolution: pendingVerticalRes,
        fps: preset.fps,
      },
    }));
    setFormatAppliedNotice(true);
    window.setTimeout(() => setFormatAppliedNotice(false), 2000);
  };

  const handleSaveRecording = () => {
    onSaveSettings(hydrateSettings(draft));
    setPendingRecSnapshot(JSON.stringify(draft.output));
    setRecordingSavedNotice(true);
    window.setTimeout(() => setRecordingSavedNotice(false), 2000);
  };

  const handlePickFolder = async (target: 'recording' | 'media') => {
    const win = window as unknown as {
      showDirectoryPicker?: () => Promise<{ name: string }>;
    };
    if (win.showDirectoryPicker) {
      try {
        const handle = await win.showDirectoryPicker();
        if (handle?.name) {
          if (target === 'recording') {
            setDraft((p) => ({
              ...p,
              output: { ...p.output, recordingFolder: handle.name },
            }));
          } else {
            commitSettings((p) => ({
              ...p,
              media: { ...p.media!, mediaFolder: handle.name },
            }));
          }
          return;
        }
      } catch {
        return;
      }
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const ok = onImportProfile(String(ev.target?.result || ''));
      setImportStatus(ok ? 'success' : 'error');
      window.setTimeout(() => setImportStatus('idle'), 3000);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCopyDiagnostics = async () => {
    const payload = {
      app: 'Kontrast Live Studio',
      version: '2.4.0',
      userAgent: navigator.userAgent,
      resolutionH: draft.video.outputResolutionH,
      resolutionV: draft.video.verticalResolution,
      fps: draft.video.fps,
      encoder: draft.output.videoEncoder,
      hardware: hardwareSummary,
      metrics: metrics || null,
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopiedDiagnostics(true);
      window.setTimeout(() => setCopiedDiagnostics(false), 2000);
    } catch {}
  };

  const currentVideoFormatLabel = resolveVideoFormatId(draft.video);

  const recordingQualityTier = draft.output.recordingQualityTier ?? 'same_as_stream';
  const recordingBitrateDisplay =
    recordingQualityTier === 'high'
      ? { video: 38000, audio: 320, gbPerHour: '17 GB' }
      : recordingQualityTier === 'smaller'
      ? { video: 14000, audio: 192, gbPerHour: '6.4 GB' }
      : recordingQualityTier === 'lossless'
      ? { video: 375000, audio: 1536, gbPerHour: '168 GB' }
      : {
          video: draft.output.videoBitrateKbps,
          audio: draft.output.audioBitrateKbps,
          gbPerHour: `${(((draft.output.videoBitrateKbps + draft.output.audioBitrateKbps) * 3600) / (8 * 1024 * 1024)).toFixed(1)} GB`,
        };

  const filteredHotkeys = HOTKEY_LABELS.filter(
    (h) =>
      !hotkeyFilter.trim() ||
      h.label.toLowerCase().includes(hotkeyFilter.toLowerCase()) ||
      h.desc.toLowerCase().includes(hotkeyFilter.toLowerCase())
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[1040px] h-[740px] max-h-[92vh] bg-[#0b0e14] border border-neutral-800/90 rounded-xl shadow-2xl overflow-hidden flex flex-col text-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Window Chrome */}
        <div className="h-10 px-4 bg-[#080a0f] border-b border-neutral-800/80 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-5 h-5 rounded bg-sky-500/20 border border-sky-500/40 flex items-center justify-center shrink-0">
              <Play className="w-3 h-3 text-sky-400 fill-sky-400" />
            </div>
            <h2 className="text-xs font-semibold text-slate-100 tracking-tight">
              Configurações
            </h2>
            {statusFeedback && (
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                <Check className="w-3 h-3" />
                {statusFeedback}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
            title="Fechar"
            aria-label="Fechar configurações"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Full-Width Settings Search Bar */}
        <div className="px-3.5 py-2.5 bg-[#0b0e14] border-b border-neutral-800/60 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                const val = e.target.value;
                setSearchQuery(val);
                if (val.trim()) {
                  const first = NAV_ITEMS.find(
                    (it) =>
                      it.label.toLowerCase().includes(val.toLowerCase()) ||
                      it.keywords.some((k) => k.includes(val.toLowerCase()))
                  );
                  if (first) setActiveTab(first.id);
                }
              }}
              placeholder="Buscar nas configurações (Ctrl+F)"
              className="w-full h-9 pl-9 pr-8 rounded-lg bg-[#080a0f] border border-neutral-800 hover:border-neutral-700 focus:border-sky-500 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200"
                title="Limpar busca"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Main Split Workspace */}
        <div className="flex-1 flex min-h-0 px-3.5 pb-2 gap-4">
          {/* Left Navigation Rail */}
          <aside className="w-48 sm:w-52 bg-[#080a0f] border border-neutral-800/80 rounded-xl p-1.5 flex flex-col gap-0.5 shrink-0 overflow-y-auto">
            {filteredNavItems.length === 0 ? (
              <div className="p-3 text-[11px] text-slate-500 text-center">
                Nenhuma categoria encontrada.
              </div>
            ) : (
              filteredNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full flex items-center gap-2.5 text-left px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-[#101622] border-sky-500/60 text-sky-300'
                        : 'bg-transparent border-transparent text-slate-300 hover:bg-[#11151e] hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        item.dotColor
                          ? item.id === 'gravacao' && isAnyRecording
                            ? 'text-rose-500 fill-rose-500'
                            : item.dotColor
                          : isActive
                          ? 'text-sky-400'
                          : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })
            )}
          </aside>

          {/* Right Scrollable Settings Content */}
          <div className="flex-1 min-w-0 overflow-y-auto pr-2 py-1 space-y-5">
            {/* ==================== TAB 1: GERAL ==================== */}
            {activeTab === 'geral' && (
              <div className="space-y-5 max-w-3xl">
                <h3 className="text-base font-semibold text-slate-100">Geral</h3>

                {/* DENSIDADE DOS CONTROLES */}
                <div className="space-y-1.5">
                  <div className={sectionHeaderClass}>
                    <LayoutGrid className="w-3.5 h-3.5 text-slate-400" />
                    <span>Densidade dos controles</span>
                  </div>
                  <select
                    value={draft.accessibility.uiScale}
                    onChange={(e) =>
                      commitSettings(
                        (p) => ({
                          ...p,
                          accessibility: {
                            ...p.accessibility,
                            uiScale: e.target.value as StudioSettings['accessibility']['uiScale'],
                          },
                        }),
                        'Densidade atualizada'
                      )
                    }
                    className={`${selectClass} max-w-md`}
                  >
                    <option value="compact">Compacto</option>
                    <option value="standard">Padrão atual</option>
                    <option value="comfortable">Confortável</option>
                  </select>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Compacto reduz espaços; confortável aumenta os alvos e os cards. A mudança é salva neste computador e vale imediatamente.
                  </p>
                </div>

                {/* IDIOMA */}
                <div className="space-y-1.5">
                  <div className={sectionHeaderClass}>
                    <Globe className="w-3.5 h-3.5 text-slate-400" />
                    <span>Idioma</span>
                  </div>
                  <select
                    value={draft.general.language}
                    onChange={(e) =>
                      commitSettings(
                        (p) => ({
                          ...p,
                          general: {
                            ...p.general,
                            language: e.target.value as StudioSettings['general']['language'],
                          },
                        }),
                        'Idioma salvo'
                      )
                    }
                    className={`${selectClass} max-w-md`}
                  >
                    <option value="pt-BR">Português</option>
                    <option value="en-US">English</option>
                    <option value="es-ES">Español</option>
                  </select>
                </div>

                {/* SISTEMA DE ALERTAS */}
                <div className="space-y-2.5">
                  <div className={sectionHeaderClass}>
                    <AlertCircle className="w-3.5 h-3.5 text-slate-400" />
                    <span>Sistema de alertas</span>
                  </div>

                  <StudioCheck
                    checked={Boolean(draft.general.alertsEnabled)}
                    onChange={(checked) =>
                      commitSettings((p) => ({
                        ...p,
                        general: { ...p.general, alertsEnabled: checked },
                      }))
                    }
                    label="Ligar o sistema de alertas (luzes, selos e avisos na mesa)"
                  />

                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Quando desligado, só os alertas essenciais de operação continuam visíveis na barra principal. Os 3 alertas de saúde abaixo têm cada um a sua chave.
                  </p>

                  <div className="space-y-2 pt-1">
                    <span className="text-xs font-medium text-slate-200 block">
                      Alertas de saúde da live e da gravação
                    </span>
                    <div className="flex flex-col gap-2">
                      <StudioCheck
                        checked={draft.general.healthAlertNetwork ?? true}
                        onChange={(checked) =>
                          commitSettings((p) => ({
                            ...p,
                            general: { ...p.general, healthAlertNetwork: checked },
                          }))
                        }
                        label="Rede: quadros perdidos, internet lenta e reconexão"
                      />
                      <StudioCheck
                        checked={draft.general.healthAlertEncoder ?? true}
                        onChange={(checked) =>
                          commitSettings((p) => ({
                            ...p,
                            general: { ...p.general, healthAlertEncoder: checked },
                          }))
                        }
                        label="Codificador sobrecarregado (quadros pulados)"
                      />
                      <StudioCheck
                        checked={draft.general.healthAlertSystem ?? true}
                        onChange={(checked) =>
                          commitSettings((p) => ({
                            ...p,
                            general: { ...p.general, healthAlertSystem: checked },
                          }))
                        }
                        label="PC sobrecarregado (quadros atrasados)"
                      />
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Ligados por padrão, mesmo com o sistema de alertas desligado: aparecem só na faixa de aviso embaixo do topo, sem janela, quando a live ou a gravação perde quadros.
                    </p>
                  </div>
                </div>

                {/* DUPLO CLIQUE NO INPUT */}
                <div className="space-y-1.5">
                  <div className={sectionHeaderClass}>
                    <Play className="w-3 h-3 text-slate-400 fill-slate-400" />
                    <span>Duplo clique no input</span>
                  </div>
                  <select
                    value={draft.general.inputDoubleClickAction ?? 'go_program'}
                    onChange={(e) =>
                      commitSettings(
                        (p) => ({
                          ...p,
                          general: {
                            ...p.general,
                            inputDoubleClickAction: e.target.value as NonNullable<
                              StudioSettings['general']['inputDoubleClickAction']
                            >,
                          },
                        }),
                        'Ação salva'
                      )
                    }
                    className={`${selectClass} max-w-md`}
                  >
                    <option value="go_program">Pôr no ar (GO: ao Programa e tocar)</option>
                    <option value="send_preview">Enviar ao Preview (PVW)</option>
                    <option value="edit_scene">Editar propriedades da cena</option>
                  </select>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    O clique simples continua mandando o input ao Preview. A escolha é salva neste computador e vale na hora.
                  </p>
                </div>

                {/* FORMATO DE VÍDEO */}
                <div className="space-y-2">
                  <div className={sectionHeaderClass}>
                    <Monitor className="w-3.5 h-3.5 text-slate-400" />
                    <span>Formato de vídeo</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={pendingFormatId}
                      onChange={(e) => setPendingFormatId(e.target.value)}
                      className={`${selectClass} max-w-xs`}
                    >
                      {VIDEO_FORMAT_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>

                    <select
                      value={pendingVerticalRes}
                      onChange={(e) =>
                        setPendingVerticalRes(
                          e.target.value as StudioSettings['video']['verticalResolution']
                        )
                      }
                      className={`${selectClass} w-44`}
                      title="Resolução dedicada da saída Vertical 9:16"
                    >
                      <option value="1080x1920">Vertical 1080×1920</option>
                      <option value="720x1280">Vertical 720×1280</option>
                    </select>

                    <button
                      type="button"
                      disabled={isAnyLive || isAnyRecording}
                      onClick={handleApplyVideoFormat}
                      className={`${btnSecondary} ${
                        isAnyLive || isAnyRecording
                          ? 'opacity-45 cursor-not-allowed'
                          : 'hover:border-sky-500/60 hover:text-sky-300'
                      }`}
                    >
                      Aplicar formato
                    </button>

                    {formatAppliedNotice && (
                      <span className="text-[11px] text-emerald-400 font-medium inline-flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" />
                        Aplicado
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-300 font-mono tabular-nums">
                    Formato atual: {currentVideoFormatLabel} ({draft.video.outputResolutionH.replace('x', '×')} · {draft.video.fps}fps · Vertical {draft.video.verticalResolution.replace('x', '×')})
                  </p>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    O formato vale para a saída principal, a gravação, a transmissão e as saídas externas. Só pode ser trocado com tudo parado.
                  </p>
                </div>

                {/* PREFERÊNCIAS DESTE COMPUTADOR */}
                <div className="space-y-2 pb-2">
                  <div className={sectionHeaderClass}>
                    <Save className="w-3.5 h-3.5 text-slate-400" />
                    <span>Preferências deste computador</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={onExportProfile} className={btnSecondary}>
                      <Download className="w-3.5 h-3.5 text-sky-400" />
                      <span>Exportar...</span>
                    </button>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json"
                      onChange={handleImportFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className={btnSecondary}
                    >
                      <Upload className="w-3.5 h-3.5 text-sky-400" />
                      <span>Importar...</span>
                    </button>

                    {importStatus === 'success' && (
                      <span className="text-[11px] text-emerald-400 font-medium">
                        Preferências importadas com sucesso.
                      </span>
                    )}
                    {importStatus === 'error' && (
                      <span className="text-[11px] text-rose-400 font-medium">
                        Arquivo inválido.
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Um arquivo com os equipamentos e IPs, o idioma, o tamanho dos inputs, a gravação e a qualidade da transmissão, para levar a outro computador ou guardar de cópia. O destino e a chave da transmissão nunca vão no arquivo.
                  </p>
                </div>
              </div>
            )}

            {/* ==================== TAB 2: ÁUDIO ==================== */}
            {activeTab === 'audio' && (
              <div className="space-y-5 max-w-4xl">
                <h3 className="text-base font-semibold text-slate-100">Áudio</h3>

                {/* FONES DO OPERADOR */}
                <div className="space-y-3">
                  <div className={sectionHeaderClass}>
                    <Volume2 className="w-3.5 h-3.5 text-slate-400" />
                    <span>Fones do operador</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] items-center gap-2.5">
                    <label className="text-xs text-slate-300">Dispositivo</label>
                    <select
                      value={draft.audio.headphoneDevice ?? 'Padrão do Sistema'}
                      onChange={(e) =>
                        commitSettings((p) => ({
                          ...p,
                          audio: {
                            ...p.audio,
                            headphoneDevice: e.target.value,
                            monitoringDevice: e.target.value,
                          },
                        }))
                      }
                      className={selectClass}
                    >
                      {audioOutputDevices
                        .filter((d) => d !== 'Nenhuma saída física')
                        .map((dev) => (
                          <option key={dev} value={dev}>
                            {dev}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="sm:pl-[160px]">
                    <StudioCheck
                      checked={Boolean(draft.audio.headphoneEnabled)}
                      onChange={(checked) =>
                        commitSettings((p) => ({
                          ...p,
                          audio: { ...p.audio, headphoneEnabled: checked },
                        }))
                      }
                      label="Ligar escuta no fone (Master e Solo)"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr_44px] items-center gap-2.5">
                    <label className="text-xs text-slate-300">Volume dos fones</label>
                    <RangeSlider
                      min={0}
                      max={100}
                      step={1}
                      value={draft.audio.headphoneVolume ?? 100}
                      accent="sky"
                      onChange={(e) =>
                        commitSettings((p) => ({
                          ...p,
                          audio: { ...p.audio, headphoneVolume: Number(e.target.value) },
                        }))
                      }
                      onReset={() =>
                        commitSettings((p) => ({
                          ...p,
                          audio: { ...p.audio, headphoneVolume: 100 },
                        }))
                      }
                    />
                    <span className="text-xs font-mono tabular-nums text-slate-400 text-right">
                      {draft.audio.headphoneVolume ?? 100}%
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-400">
                    Escuta {draft.audio.headphoneEnabled ? 'ligada neste dispositivo.' : 'desligada. Ligue acima para ouvir neste dispositivo.'} O volume e o botão FONE controlam toda a escuta local, incluindo Solo. A gravação e a transmissão permanecem independentes.
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={startHeadphoneTest}
                      disabled={isTestingHeadphone}
                      className={`${btnSecondary} ${isTestingHeadphone ? 'opacity-50' : ''}`}
                    >
                      <Play className="w-3 h-3 text-sky-400" />
                      <span>Testar fone · 1,5 s</span>
                    </button>
                    <button
                      type="button"
                      onClick={stopHeadphoneTest}
                      disabled={!isTestingHeadphone}
                      className={`${btnSecondary} ${!isTestingHeadphone ? 'opacity-50' : ''}`}
                    >
                      <Square className="w-3 h-3 text-slate-400" />
                      <span>Parar teste</span>
                    </button>
                  </div>

                  <div className="text-[11px] text-slate-400 space-y-0.5 font-mono">
                    <p>
                      Dispositivo aberto: {draft.audio.headphoneEnabled ? draft.audio.headphoneDevice : 'Nenhum'} · {draft.audio.sampleRateHz} Hz · {draft.audio.channels === 'stereo' ? 'Stereo' : draft.audio.channels}
                    </p>
                    <p>
                      Saídas detectadas no sistema: {hardwareSummary.audioOutputs} · Entradas: {hardwareSummary.audioInputs}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void refreshLocalDevices()}
                    className={btnSecondary}
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
                    <span>Atualizar dispositivos</span>
                  </button>
                </div>

                {/* MASTER DO PROGRAMA */}
                <div className="space-y-2.5 pt-2 border-t border-neutral-800/70">
                  <h4 className="text-xs font-semibold text-slate-200">Master do Programa</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr_44px] items-center gap-2.5">
                    <label className="text-xs text-slate-300">Volume do Programa</label>
                    <RangeSlider
                      min={0}
                      max={100}
                      step={1}
                      value={
                        masterChannel
                          ? Math.round(masterChannel.volume * 100)
                          : draft.audio.programVolume ?? 100
                      }
                      accent="sky"
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        onUpdateMasterVolume?.(v / 100);
                        commitSettings((p) => ({
                          ...p,
                          audio: { ...p.audio, programVolume: v },
                        }));
                      }}
                      onReset={() => {
                        onUpdateMasterVolume?.(1);
                        commitSettings((p) => ({
                          ...p,
                          audio: { ...p.audio, programVolume: 100 },
                        }));
                      }}
                    />
                    <span className="text-xs font-mono tabular-nums text-slate-400 text-right">
                      {masterChannel
                        ? Math.round(masterChannel.volume * 100)
                        : draft.audio.programVolume ?? 100}
                      %
                    </span>
                  </div>

                  <div className="sm:pl-[160px]">
                    <StudioCheck
                      checked={masterChannel ? masterChannel.muted : Boolean(draft.audio.programMuted)}
                      onChange={(checked) => {
                        if (masterChannel && onToggleMasterMute && masterChannel.muted !== checked) {
                          onToggleMasterMute();
                        }
                        commitSettings((p) => ({
                          ...p,
                          audio: { ...p.audio, programMuted: checked },
                        }));
                      }}
                      label="Silenciar o Programa (M)"
                    />
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Este nível atua no mix M após os efeitos, antes de gravação, transmissão e saídas. Os mixes A–E permanecem independentes.
                  </p>
                </div>

                {/* SAÍDAS FÍSICAS DOS MIXES */}
                <div className="space-y-3 pt-2 border-t border-neutral-800/70">
                  <div>
                    <h4 className="text-xs font-semibold text-slate-200">Saídas físicas dos mixes</h4>
                    <p className="text-[11px] text-slate-400">
                      Escolha um dispositivo para cada mix. Os botões M e A–E de cada input definem quais sons entram nesses mixes.
                    </p>
                  </div>

                  {(
                    [
                      { key: 'master', label: 'Master' },
                      { key: 'busA', label: 'Bus A' },
                      { key: 'busB', label: 'Bus B' },
                      { key: 'busC', label: 'Bus C' },
                      { key: 'busD', label: 'Bus D' },
                      { key: 'busE', label: 'Bus E' },
                    ] as const
                  ).map((bus) => {
                    const entry = draft.audio.busOutputs?.[bus.key] ?? {
                      device: 'Nenhuma saída física',
                      volume: 100,
                    };
                    return (
                      <div key={bus.key} className="space-y-1.5">
                        <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-2">
                          <span className="text-xs text-slate-200 font-medium">{bus.label}</span>
                          <select
                            value={entry.device}
                            onChange={(e) =>
                              commitSettings((p) => ({
                                ...p,
                                audio: {
                                  ...p.audio,
                                  busOutputs: {
                                    ...p.audio.busOutputs!,
                                    [bus.key]: { ...entry, device: e.target.value },
                                  },
                                },
                              }))
                            }
                            className={selectClass}
                          >
                            {audioOutputDevices.map((dev) => (
                              <option key={dev} value={dev}>
                                {dev}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr_44px] items-center gap-2">
                          <span className="text-[11px] text-slate-400 truncate">
                            {entry.device}
                          </span>
                          <RangeSlider
                            min={0}
                            max={100}
                            step={1}
                            value={entry.volume}
                            accent="sky"
                            onChange={(e) => {
                              const vol = Number(e.target.value);
                              commitSettings((p) => ({
                                ...p,
                                audio: {
                                  ...p.audio,
                                  busOutputs: {
                                    ...p.audio.busOutputs!,
                                    [bus.key]: { ...entry, volume: vol },
                                  },
                                },
                              }));
                            }}
                            onReset={() =>
                              commitSettings((p) => ({
                                ...p,
                                audio: {
                                  ...p.audio,
                                  busOutputs: {
                                    ...p.audio.busOutputs!,
                                    [bus.key]: { ...entry, volume: 100 },
                                  },
                                },
                              }))
                            }
                          />
                          <span className="text-[11px] font-mono tabular-nums text-slate-400 text-right">
                            {entry.volume}%
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* LATÊNCIA DO ÁUDIO */}
                <div className="space-y-2 pt-2 border-t border-neutral-800/70">
                  <div className={sectionHeaderClass}>
                    <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                    <span>Latência do áudio</span>
                  </div>
                  <select
                    value={draft.audio.audioLatencyMode ?? 'low'}
                    onChange={(e) =>
                      commitSettings((p) => ({
                        ...p,
                        audio: {
                          ...p.audio,
                          audioLatencyMode: e.target.value as StudioSettings['audio']['audioLatencyMode'],
                        },
                      }))
                    }
                    className={`${selectClass} max-w-lg`}
                  >
                    <option value="minimum">Mínima (até 21 ms)</option>
                    <option value="low">Baixa: só o que as fontes pedem, até 107 ms (recomendada)</option>
                    <option value="safe">Segura (buffer estendido, sem cortes)</option>
                  </select>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Em uso agora:{' '}
                    {draft.audio.audioLatencyMode === 'minimum'
                      ? 'Mínima'
                      : draft.audio.audioLatencyMode === 'safe'
                      ? 'Segura'
                      : 'Baixa'}.
                  </p>
                </div>

                {/* BUSES EM USO */}
                <div className="space-y-2 pt-2 border-t border-neutral-800/70">
                  <div className={sectionHeaderClass}>
                    <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                    <span>Buses em uso</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    M, A e B estão sempre ligados. C, D e E podem ser ligados ou desligados conforme a produção.
                  </p>
                  <div className="flex flex-wrap items-center gap-4">
                    {(
                      [
                        { key: 'busC', label: 'Ligar o Bus C' },
                        { key: 'busD', label: 'Ligar o Bus D' },
                        { key: 'busE', label: 'Ligar o Bus E' },
                      ] as const
                    ).map((b) => (
                      <StudioCheck
                        key={b.key}
                        checked={draft.audio.busesEnabled?.[b.key] ?? true}
                        onChange={(checked) =>
                          commitSettings((p) => ({
                            ...p,
                            audio: {
                              ...p.audio,
                              busesEnabled: {
                                ...p.audio.busesEnabled!,
                                [b.key]: checked,
                              },
                            },
                          }))
                        }
                        label={b.label}
                      />
                    ))}
                  </div>
                </div>

                {/* PARA ONDE VÃO OS BUSES (MATRIZ DE ROTEAMENTO) */}
                <div className="space-y-2.5 pt-2 border-t border-neutral-800/70">
                  <div className={sectionHeaderClass}>
                    <Network className="w-3.5 h-3.5 text-slate-400" />
                    <span>Para onde vão os buses</span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full max-w-md text-xs border-collapse">
                      <thead>
                        <tr className="text-slate-300">
                          <th className="text-left font-medium py-1.5 pr-4">Bus → vai para</th>
                          <th className="text-center font-medium px-2 py-1.5">Master</th>
                          <th className="text-center font-medium px-2 py-1.5">A</th>
                          <th className="text-center font-medium px-2 py-1.5">B</th>
                          <th className="text-center font-medium px-2 py-1.5">C</th>
                          <th className="text-center font-medium px-2 py-1.5">D</th>
                          <th className="text-center font-medium px-2 py-1.5">E</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-800/40">
                        {(
                          [
                            { key: 'busA', label: 'Bus A', self: 'a' },
                            { key: 'busB', label: 'Bus B', self: 'b' },
                            { key: 'busC', label: 'Bus C', self: 'c' },
                            { key: 'busD', label: 'Bus D', self: 'd' },
                            { key: 'busE', label: 'Bus E', self: 'e' },
                          ] as const
                        ).map((row) => {
                          const route = draft.audio.busMatrix?.[row.key] ?? {
                            master: false,
                            a: false,
                            b: false,
                            c: false,
                            d: false,
                            e: false,
                          };
                          return (
                            <tr key={row.key}>
                              <td className="py-1.5 pr-4 text-slate-200">{row.label}</td>
                              {(['master', 'a', 'b', 'c', 'd', 'e'] as const).map((col) => (
                                <td key={col} className="text-center py-1.5 px-2">
                                  {row.self === col ? (
                                    <span className="text-slate-700">—</span>
                                  ) : (
                                    <StudioCheck
                                      checked={route[col]}
                                      ariaLabel={`${row.label} para ${col.toUpperCase()}`}
                                      onChange={(checked) =>
                                        commitSettings((p) => ({
                                          ...p,
                                          audio: {
                                            ...p.audio,
                                            busMatrix: {
                                              ...p.audio.busMatrix!,
                                              [row.key]: { ...route, [col]: checked },
                                            },
                                          },
                                        }))
                                      }
                                    />
                                  )}
                                </td>
                              ))}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* CABOS VIRTUAIS */}
                <div className="space-y-2 pt-2 border-t border-neutral-800/70 pb-2">
                  <div className={sectionHeaderClass}>
                    <Plug className="w-3.5 h-3.5 text-slate-400" />
                    <span>Cabos virtuais</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void refreshLocalDevices()}
                      className={btnSecondary}
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
                      <span>Detectar cabos virtuais...</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowVirtualCableGuide((v) => !v)}
                      className="text-xs text-sky-400 hover:underline"
                    >
                      Como instalar um cabo virtual
                    </button>
                  </div>
                  {showVirtualCableGuide && (
                    <div className="p-3 rounded-lg bg-[#080a0f] border border-neutral-800/80 text-[11px] text-slate-300 space-y-1">
                      <p>1. Instale VB-Audio Virtual Cable (Windows) ou BlackHole 2ch (macOS).</p>
                      <p>2. Clique em Atualizar dispositivos acima para listar o cabo na matriz de buses.</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ==================== TAB 3: GRAVAÇÃO ==================== */}
            {activeTab === 'gravacao' && (
              <div className="space-y-4 max-w-3xl">
                <p className="text-[11px] text-slate-400">
                  Tudo da gravação fica aqui, separado da transmissão. O menu ao lado do botão Record abre esta configuração.
                </p>

                {/* Header Gravação + Status Badge */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        isAnyRecording ? 'bg-rose-500 animate-pulse' : 'bg-rose-500'
                      }`}
                    />
                    <h3 className="text-base font-semibold text-slate-100">Gravação</h3>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-medium ${
                      isAnyRecording
                        ? 'bg-rose-950/70 border-rose-500/60 text-rose-300'
                        : 'bg-[#080a0f] border-neutral-800 text-slate-300'
                    }`}
                  >
                    {isAnyRecording ? 'Gravando agora' : 'Pronta para gravar'}
                  </span>
                </div>

                {/* 1 · ONDE SALVAR */}
                <div className="rounded-xl bg-[#080a0f] border border-neutral-800/80 p-3.5 space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    1 · Onde salvar
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={draft.output.recordingFolder ?? 'Downloads do Navegador'}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          output: { ...p.output, recordingFolder: e.target.value },
                        }))
                      }
                      className={`${inputClass} font-mono`}
                    />
                    <button
                      type="button"
                      onClick={() => void handlePickFolder('recording')}
                      className={btnSecondary}
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-slate-300" />
                      <span>Procurar...</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Padrão de arquivo: <span className="font-mono text-slate-300">{draft.output.recordingFilenamePattern}.{draft.output.recordingFormat}</span>
                  </p>
                </div>

                {/* 2 · FORMATO */}
                <div className="rounded-xl bg-[#080a0f] border border-neutral-800/80 p-3.5 space-y-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    2 · Formato
                  </span>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      {(['mp4', 'mov', 'mkv', 'webm'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              output: { ...p.output, recordingFormat: fmt },
                            }))
                          }
                          className={`px-3 py-1.5 rounded-lg border text-xs font-semibold uppercase transition-colors ${
                            draft.output.recordingFormat === fmt
                              ? 'bg-sky-500/15 border-sky-500 text-sky-300'
                              : 'bg-[#0e1219] border-neutral-800 text-slate-300 hover:border-neutral-700'
                          }`}
                        >
                          {fmt}
                        </button>
                      ))}
                    </div>

                    <StudioCheck
                      checked={draft.output.powerLossSafe ?? true}
                      onChange={(checked) =>
                        setDraft((p) => ({
                          ...p,
                          output: { ...p.output, powerLossSafe: checked },
                        }))
                      }
                      label="À prova de queda de energia"
                    />
                  </div>
                </div>

                {/* 3 · QUALIDADE */}
                <div className="rounded-xl bg-[#080a0f] border border-neutral-800/80 p-3.5 space-y-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    3 · Qualidade
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(
                      [
                        {
                          id: 'high',
                          title: 'Alta',
                          desc: 'Recomendada. Imagem limpa, arquivo grande.',
                          size: 'cerca de 17 GB por hora',
                          quality: 'high_quality' as const,
                        },
                        {
                          id: 'smaller',
                          title: 'Arquivo menor',
                          desc: 'Boa imagem, ocupa menos disco.',
                          size: 'cerca de 6.4 GB por hora',
                          quality: 'indistinguishable' as const,
                        },
                        {
                          id: 'same_as_stream',
                          title: 'Igual à transmissão',
                          desc: 'Usa o codificador da live: poupa a placa de vídeo.',
                          size: 'aprox. igual ao bitrate da live',
                          quality: 'same_as_stream' as const,
                        },
                        {
                          id: 'lossless',
                          title: 'Sem perdas',
                          desc: 'Para editar depois. Arquivo muito grande.',
                          size: 'cerca de 168 GB por hora',
                          quality: 'lossless' as const,
                        },
                        {
                          id: 'custom',
                          title: 'Personalizado',
                          desc: 'Você escolhe a taxa de bits do vídeo e do áudio.',
                          size: `${draft.output.videoBitrateKbps} kbps vídeo · ${draft.output.audioBitrateKbps} kbps áudio`,
                          quality: 'high_quality' as const,
                        },
                      ] as const
                    ).map((card) => {
                      const active = recordingQualityTier === card.id;
                      return (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              output: {
                                ...p.output,
                                recordingQualityTier: card.id,
                                recordingQuality: card.quality,
                              },
                            }))
                          }
                          className={`text-left p-3 rounded-lg border transition-colors ${
                            active
                              ? 'bg-sky-500/10 border-sky-500 text-slate-100'
                              : 'bg-[#0e1219] border-neutral-800/80 hover:border-neutral-700 text-slate-300'
                          }`}
                        >
                          <div className="text-xs font-semibold">{card.title}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{card.desc}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                            {card.size}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {recordingQualityTier === 'custom' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="space-y-1">
                        <label className="text-[11px] text-slate-400">Bitrate de Vídeo (kbps)</label>
                        <NumberUnitStepper
                          value={draft.output.videoBitrateKbps}
                          min={1000}
                          max={50000}
                          step={500}
                          suffix=" kbps"
                          onChange={(v) =>
                            setDraft((p) => ({
                              ...p,
                              output: { ...p.output, videoBitrateKbps: v },
                            }))
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] text-slate-400">Bitrate de Áudio (kbps)</label>
                        <select
                          value={draft.output.audioBitrateKbps}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              output: { ...p.output, audioBitrateKbps: Number(e.target.value) },
                            }))
                          }
                          className={selectClass}
                        >
                          <option value={128}>128 kbps</option>
                          <option value={160}>160 kbps</option>
                          <option value={192}>192 kbps</option>
                          <option value={256}>256 kbps</option>
                          <option value={320}>320 kbps</option>
                        </select>
                      </div>
                    </div>
                  )}

                  <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                    Vídeo {recordingBitrateDisplay.video} kbps + áudio {recordingBitrateDisplay.audio} kbps · cerca de {recordingBitrateDisplay.gbPerHour} por hora.
                  </p>
                </div>

                {/* 4 · ÁUDIO */}
                <div className="rounded-xl bg-[#080a0f] border border-neutral-800/80 p-3.5 space-y-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    4 · Áudio
                  </span>
                  <div className="flex flex-wrap items-center gap-4">
                    {(
                      [
                        { key: 'm', label: 'M' },
                        { key: 'a', label: 'A' },
                        { key: 'b', label: 'B' },
                        { key: 'c', label: 'C' },
                        { key: 'd', label: 'D' },
                        { key: 'e', label: 'E' },
                      ] as const
                    ).map((track) => {
                      const tracks = draft.output.recordingAudioTracks ?? {
                        m: true,
                        a: false,
                        b: false,
                        c: false,
                        d: false,
                        e: false,
                      };
                      return (
                        <StudioCheck
                          key={track.key}
                          checked={tracks[track.key]}
                          onChange={(checked) =>
                            setDraft((p) => ({
                              ...p,
                              output: {
                                ...p.output,
                                recordingAudioTracks: { ...tracks, [track.key]: checked },
                              },
                            }))
                          }
                          label={track.label}
                        />
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Faixas selecionadas são gravadas em canais ISO separados quando o container MP4/MOV/MKV suporta multifaixa.
                  </p>
                </div>

                {/* Status bar + Salvar gravação */}
                <div className="rounded-lg border border-sky-500/40 bg-[#080a0f] px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                  <span className={isRecordingDirty ? 'text-sky-300' : 'text-slate-400'}>
                    {recordingSavedNotice
                      ? 'Configurações de gravação salvas.'
                      : isRecordingDirty
                      ? 'Alterações pendentes na gravação.'
                      : 'Nenhuma mudança para salvar.'}
                  </span>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={handleSaveRecording}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-[#070a0f] text-xs font-bold transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Salvar gravação</span>
                  </button>
                </div>

                {/* ACIMA DE TRANSIÇÃO, AUTO E CUT & AVISOS */}
                <div className="space-y-3 pt-2 border-t border-neutral-800/70 pb-2">
                  <div className={sectionHeaderClass}>
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Acima de transição, AUTO e CUT</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-[100px_1fr] items-center gap-2">
                    <label className="text-xs text-slate-300">Mostrar</label>
                    <select
                      value={draft.output.transitionBarClockMode ?? 'clock_and_counter'}
                      onChange={(e) =>
                        commitSettings((p) => ({
                          ...p,
                          output: {
                            ...p.output,
                            transitionBarClockMode: e.target.value as StudioSettings['output']['transitionBarClockMode'],
                          },
                        }))
                      }
                      className={selectClass}
                    >
                      <option value="clock_and_counter">Relógio e contador da gravação (quando couber)</option>
                      <option value="counter_only">Somente contador da gravação</option>
                      <option value="hidden">Ocultar contador</option>
                    </select>
                  </div>

                  <div className="space-y-2 pt-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                      Avisos da gravação
                    </span>
                    <div className="flex flex-col gap-2">
                      <StudioCheck
                        checked={draft.output.warnOnRecordingFailure ?? true}
                        onChange={(checked) =>
                          commitSettings((p) => ({
                            ...p,
                            output: { ...p.output, warnOnRecordingFailure: checked },
                          }))
                        }
                        label="Avisar sobre falhas da gravação"
                      />
                      <StudioCheck
                        checked={draft.output.warnOnLowAudio ?? true}
                        onChange={(checked) =>
                          commitSettings((p) => ({
                            ...p,
                            output: { ...p.output, warnOnLowAudio: checked },
                          }))
                        }
                        label="Avisar se o som gravado ficar baixo ou em silêncio"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== TAB 4: EQUIPAMENTOS E REDE ==================== */}
            {activeTab === 'equipamentos_rede' && (
              <div className="space-y-4 max-w-3xl">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-slate-100">Equipamentos e rede</h3>
                  <button
                    type="button"
                    onClick={() => void refreshLocalDevices()}
                    className={btnSecondary}
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
                    <span>Escanear hardware</span>
                  </button>
                </div>

                <div className="rounded-xl bg-[#080a0f] border border-neutral-800/80 p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-[170px_1fr] items-center gap-2.5">
                    <label className="text-xs text-slate-300">Pipeline gráfico (GPU)</label>
                    <select
                      value={draft.advanced.renderer}
                      onChange={(e) =>
                        commitSettings((p) => ({
                          ...p,
                          advanced: {
                            ...p.advanced,
                            renderer: e.target.value as 'webgl2' | 'canvas2d',
                          },
                        }))
                      }
                      className={selectClass}
                    >
                      <option value="webgl2">WebGL2 / Aceleração por Placa de Vídeo</option>
                      <option value="canvas2d">Canvas 2D Compatível</option>
                    </select>
                  </div>

                  <div className="space-y-2 sm:pl-[180px]">
                    <StudioCheck
                      checked={draft.advanced.dynamicBitrate}
                      onChange={(checked) =>
                        commitSettings((p) => ({
                          ...p,
                          advanced: { ...p.advanced, dynamicBitrate: checked },
                        }))
                      }
                      label="Ajuste dinâmico de bitrate quando a internet oscilar"
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-[#080a0f] border border-neutral-800/80 p-4 text-xs font-mono text-slate-300 space-y-1.5">
                  <div className="text-slate-400 uppercase text-[10px]">Hardware detectado</div>
                  <div>GPU: {hardwareSummary.gpu}</div>
                  <div>
                    Núcleos CPU: {hardwareSummary.cores} · Câmeras: {hardwareSummary.videoInputs} · Entradas Áudio: {hardwareSummary.audioInputs} · Saídas Áudio: {hardwareSummary.audioOutputs}
                  </div>
                </div>
              </div>
            )}

            {/* ==================== TAB 9: MÍDIAS ==================== */}
            {activeTab === 'midias' && (
              <div className="space-y-4 max-w-3xl">
                <h3 className="text-base font-semibold text-slate-100">Mídias</h3>
                <div className="space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                    Pasta das mídias do estúdio
                  </span>
                  <p className="text-xs text-slate-300">
                    Aqui ficam as imagens, animações renderizadas, vinhetas e cortes exportados pelo estúdio.
                  </p>
                  <input
                    type="text"
                    value={draft.media?.mediaFolder ?? 'Biblioteca Local (Navegador)'}
                    onChange={(e) =>
                      commitSettings((p) => ({
                        ...p,
                        media: { mediaFolder: e.target.value },
                      }))
                    }
                    className={`${inputClass} font-mono`}
                  />
                  <p className="text-[11px] text-slate-400">
                    Subpastas organizadas: Vinhetas, Cortes, Slides e Lower Thirds.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handlePickFolder('media')}
                      className={btnSecondary}
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-sky-400" />
                      <span>Mudar pasta...</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== TAB 10: DESEMPENHO ==================== */}
            {activeTab === 'desempenho' && (
              <div className="space-y-5 max-w-3xl">
                <h3 className="text-base font-semibold text-slate-100">Desempenho</h3>

                {/* OTIMIZAR ESTE PC */}
                <div className="space-y-2">
                  <div className={sectionHeaderClass}>
                    <Monitor className="w-3.5 h-3.5 text-slate-400" />
                    <span>Otimizar este PC</span>
                  </div>
                  <p className="text-xs text-slate-300">
                    Avalia o processador, placa de vídeo e rede para ajustar automaticamente o codificador e evitar quadros perdidos.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onOptimizeEncoder?.();
                      setStatusFeedback('Codificador e perfil de rede otimizados');
                      window.setTimeout(() => setStatusFeedback(null), 2000);
                    }}
                    className={btnSecondary}
                  >
                    <Cpu className="w-3.5 h-3.5 text-sky-400" />
                    <span>Otimizar este PC...</span>
                  </button>
                </div>

                {/* IMAGEM DOS CARTÕES DOS INPUTS */}
                <div className="space-y-2">
                  <div className={sectionHeaderClass}>
                    <LayoutGrid className="w-3.5 h-3.5 text-slate-400" />
                    <span>Imagem dos cartões dos inputs</span>
                  </div>
                  <select
                    value={draft.performance?.inputThumbnailRate ?? '10fps'}
                    onChange={(e) =>
                      commitSettings((p) => ({
                        ...p,
                        performance: {
                          ...p.performance!,
                          inputThumbnailRate: e.target.value as NonNullable<
                            StudioSettings['performance']
                          >['inputThumbnailRate'],
                        },
                      }))
                    }
                    className={`${selectClass} max-w-xs`}
                  >
                    <option value="15fps">15 por segundo (suave)</option>
                    <option value="10fps">10 por segundo (padrão)</option>
                    <option value="5fps">5 por segundo (economia de CPU)</option>
                    <option value="paused">Pausado (somente ao passar o mouse)</option>
                  </select>
                  <p className="text-[11px] text-slate-400">
                    Os cartões só desenham enquanto visíveis. O Preview e o Programa sempre exibem todos os quadros na taxa configurada.
                  </p>
                </div>

                {/* ECONOMIA DE RECURSOS */}
                <div className="space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                    Economia de recursos
                  </span>
                  <div className="flex flex-col gap-2">
                    <StudioCheck
                      checked={draft.performance?.thumbnailsOnlyPvwPgm ?? false}
                      onChange={(checked) =>
                        commitSettings((p) => ({
                          ...p,
                          performance: { ...p.performance!, thumbnailsOnlyPvwPgm: checked },
                        }))
                      }
                      label="Miniaturas só das fontes no Preview e no Programa"
                    />
                    <StudioCheck
                      checked={draft.performance?.pauseNetworkThumbnails ?? false}
                      onChange={(checked) =>
                        commitSettings((p) => ({
                          ...p,
                          performance: { ...p.performance!, pauseNetworkThumbnails: checked },
                        }))
                      }
                      label="Pausar miniaturas de fontes de rede e stream"
                    />
                    <StudioCheck
                      checked={draft.performance?.pauseCaptureThumbnails ?? false}
                      onChange={(checked) =>
                        commitSettings((p) => ({
                          ...p,
                          performance: { ...p.performance!, pauseCaptureThumbnails: checked },
                        }))
                      }
                      label="Pausar miniaturas de capturas (tela, janela, jogo)"
                    />
                  </div>
                </div>

                {/* MODO ECONOMIA */}
                <div className="space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                    Modo economia
                  </span>
                  <StudioCheck
                    checked={draft.performance?.pauseUnusedInputs ?? false}
                    onChange={(checked) =>
                      commitSettings((p) => ({
                        ...p,
                        performance: { ...p.performance!, pauseUnusedInputs: checked },
                      }))
                    }
                    label="Pausar os inputs que não aparecem em lugar nenhum"
                  />
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Após 5 segundos fora do Programa e do Preview, o cartão entra em espera e os vídeos em loop pausam para poupar GPU.
                  </p>
                </div>

                {/* PROCESSAMENTO DE IA */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                    Processamento de hardware &amp; efeitos
                  </span>
                  <select
                    value={draft.performance?.aiProcessingMode ?? 'auto'}
                    onChange={(e) =>
                      commitSettings((p) => ({
                        ...p,
                        performance: {
                          ...p.performance!,
                          aiProcessingMode: e.target.value as 'auto' | 'gpu' | 'cpu',
                        },
                      }))
                    }
                    className={`${selectClass} max-w-md`}
                  >
                    <option value="auto">Automático (recomendado para este computador)</option>
                    <option value="gpu">Placa de vídeo (GPU WebGL2)</option>
                    <option value="cpu">Processador (CPU)</option>
                  </select>
                </div>

                {/* AGORA */}
                <div className="space-y-1 pt-2 border-t border-neutral-800/70 pb-2">
                  <div className={sectionHeaderClass}>
                    <Monitor className="w-3.5 h-3.5 text-slate-400" />
                    <span>Agora</span>
                  </div>
                  <p className="text-xs font-mono tabular-nums text-slate-300">
                    Agora: {metrics ? `${metrics.fps} fps` : '30 fps'} · CPU {metrics ? `${metrics.cpuUsagePct.toFixed(1)}%` : '—'} · GPU {metrics ? `${metrics.gpuUsagePct.toFixed(1)}%` : '—'} · Memória {metrics ? `${Math.round(metrics.memoryUsageMb)} MB` : '—'}
                  </p>
                </div>
              </div>
            )}

            {/* ==================== TAB 11: GUIAS ==================== */}
            {activeTab === 'guias' && (
              <div className="space-y-5 max-w-3xl">
                <h3 className="text-base font-semibold text-slate-100">Guias</h3>
                <p className="text-xs text-slate-400">
                  Linhas para guiar o enquadramento, desenhadas só nos monitores desta tela. Nunca entram no Programa, na gravação, na live nem nas saídas.
                </p>

                {/* GUIAS EM CADA MONITOR MATRIX */}
                <div className="space-y-3">
                  <div className={sectionHeaderClass}>
                    <LayoutGrid className="w-3.5 h-3.5 text-slate-400" />
                    <span>Guias em cada monitor</span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full max-w-xl text-xs border-collapse">
                      <thead>
                        <tr className="text-slate-300 border-b border-neutral-800/70">
                          <th className="text-left font-medium py-2 pr-4" />
                          <th className="text-center font-semibold px-4 py-2">Programa</th>
                          <th className="text-center font-semibold px-4 py-2">Preview</th>
                          <th className="text-center font-semibold px-4 py-2">Vertical</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-800/40">
                        {GUIDE_ROWS.map((row) => (
                          <tr key={row.key}>
                            <td className="py-1.5 pr-4 text-slate-200">
                              {row.key === 'customMargin'
                                ? `Margem personalizada (${draft.guides?.customMarginPercent ?? 80}%)`
                                : row.label}
                            </td>
                            {(['program', 'preview', 'vertical'] as const).map((mon) => {
                              const supported =
                                mon === 'vertical' ? row.supportsVertical : row.supportsHorizontal;
                              const flags = draft.guides!.monitors[mon];
                              return (
                                <td key={mon} className="text-center py-1.5 px-4">
                                  {supported ? (
                                    <StudioCheck
                                      checked={flags[row.key]}
                                      ariaLabel={`${row.label} em ${mon}`}
                                      onChange={(checked) =>
                                        commitSettings((p) => ({
                                          ...p,
                                          guides: {
                                            ...p.guides!,
                                            monitors: {
                                              ...p.guides!.monitors,
                                              [mon]: {
                                                ...p.guides!.monitors[mon],
                                                [row.key]: checked,
                                              },
                                            },
                                          },
                                        }))
                                      }
                                    />
                                  ) : (
                                    <span className="text-slate-700">—</span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-[210px_220px] items-center gap-2 pt-1">
                    <label className="text-xs text-slate-300">Áreas que o app cobre no Vertical</label>
                    <select
                      value={draft.guides?.verticalAppOverlay ?? 'reels_ig'}
                      onChange={(e) =>
                        commitSettings((p) => ({
                          ...p,
                          guides: {
                            ...p.guides!,
                            verticalAppOverlay: e.target.value as NonNullable<
                              StudioSettings['guides']
                            >['verticalAppOverlay'],
                          },
                        }))
                      }
                      className={selectClass}
                    >
                      <option value="reels_ig">Reels (Instagram)</option>
                      <option value="tiktok">TikTok</option>
                      <option value="youtube_shorts">YouTube Shorts</option>
                      <option value="none">Nenhuma</option>
                    </select>
                  </div>
                </div>

                {/* APARÊNCIA */}
                <div className="space-y-3 pt-2 border-t border-neutral-800/70 pb-2">
                  <div className={sectionHeaderClass}>
                    <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                    <span>Aparência</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-[150px_220px] items-center gap-2.5">
                    <label className="text-xs text-slate-300">Cor das linhas</label>
                    <select
                      value={draft.guides?.lineColor ?? 'white'}
                      onChange={(e) =>
                        commitSettings((p) => ({
                          ...p,
                          guides: {
                            ...p.guides!,
                            lineColor: e.target.value as NonNullable<
                              StudioSettings['guides']
                            >['lineColor'],
                          },
                        }))
                      }
                      className={selectClass}
                    >
                      <option value="white">Branco</option>
                      <option value="sky">Azul Céu</option>
                      <option value="emerald">Verde</option>
                      <option value="amber">Âmbar</option>
                      <option value="rose">Vermelho</option>
                    </select>

                    <label className="text-xs text-slate-300">Opacidade</label>
                    <div className="flex items-center gap-2.5">
                      <RangeSlider
                        min={10}
                        max={100}
                        step={5}
                        value={draft.guides?.opacity ?? 60}
                        accent="sky"
                        className="flex-1"
                        onChange={(e) =>
                          commitSettings((p) => ({
                            ...p,
                            guides: { ...p.guides!, opacity: Number(e.target.value) },
                          }))
                        }
                        onReset={() =>
                          commitSettings((p) => ({
                            ...p,
                            guides: { ...p.guides!, opacity: 60 },
                          }))
                        }
                      />
                      <span className="text-xs font-mono tabular-nums text-slate-300 w-9 text-right">
                        {draft.guides?.opacity ?? 60}%
                      </span>
                    </div>

                    <label className="text-xs text-slate-300">Espessura</label>
                    <select
                      value={draft.guides?.thickness ?? 1}
                      onChange={(e) =>
                        commitSettings((p) => ({
                          ...p,
                          guides: {
                            ...p.guides!,
                            thickness: Number(e.target.value) as 1 | 2 | 3,
                          },
                        }))
                      }
                      className={selectClass}
                    >
                      <option value={1}>Fina (1 pixel)</option>
                      <option value={2}>Média (2 pixels)</option>
                      <option value={3}>Espessa (3 pixels)</option>
                    </select>

                    <label className="text-xs text-slate-300">Margem personalizada</label>
                    <NumberUnitStepper
                      value={draft.guides?.customMarginPercent ?? 80}
                      min={50}
                      max={98}
                      step={1}
                      suffix="%"
                      onChange={(val) =>
                        commitSettings((p) => ({
                          ...p,
                          guides: { ...p.guides!, customMarginPercent: val },
                        }))
                      }
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ==================== TAB 12: INTEGRAÇÕES ==================== */}
            {activeTab === 'integracoes' && (
              <div className="space-y-4 max-w-3xl">
                <h3 className="text-base font-semibold text-slate-100">Integrações &amp; Transmissão</h3>

                <div className="rounded-xl bg-[#080a0f] border border-neutral-800/80 p-4 space-y-3">
                  <div className="text-xs font-semibold text-slate-200 flex items-center gap-2">
                    <Radio className="w-3.5 h-3.5 text-sky-400" />
                    <span>Sincronização Multistream &amp; Reconexão</span>
                  </div>

                  <StudioCheck
                    checked={draft.streamService.multistreamSync}
                    onChange={(checked) =>
                      commitSettings((p) => ({
                        ...p,
                        streamService: { ...p.streamService, multistreamSync: checked },
                      }))
                    }
                    label="Sincronizar bitrate e FPS automaticamente com todos os destinos ativos"
                  />

                  <StudioCheck
                    checked={draft.advanced.autoReconnectEnabled}
                    onChange={(checked) =>
                      commitSettings((p) => ({
                        ...p,
                        advanced: { ...p.advanced, autoReconnectEnabled: checked },
                      }))
                    }
                    label="Reconectar automaticamente em caso de queda do stream WHIP"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] items-center gap-2.5 pt-1">
                    <label className="text-xs text-slate-300">Intervalo de reconexão</label>
                    <NumberUnitStepper
                      value={draft.advanced.reconnectDelaySec}
                      min={1}
                      max={60}
                      step={1}
                      suffix="s"
                      onChange={(v) =>
                        commitSettings((p) => ({
                          ...p,
                          advanced: { ...p.advanced, reconnectDelaySec: v },
                        }))
                      }
                    />

                    <label className="text-xs text-slate-300">Atraso de segurança (Delay)</label>
                    <div className="flex items-center gap-3">
                      <StudioCheck
                        checked={draft.advanced.streamDelayEnabled}
                        onChange={(checked) =>
                          commitSettings((p) => ({
                            ...p,
                            advanced: { ...p.advanced, streamDelayEnabled: checked },
                          }))
                        }
                        label="Ativar"
                      />
                      <div className="flex-1">
                        <NumberUnitStepper
                          value={draft.advanced.streamDelaySec}
                          min={0}
                          max={300}
                          step={5}
                          suffix="s"
                          onChange={(v) =>
                            commitSettings((p) => ({
                              ...p,
                              advanced: { ...p.advanced, streamDelaySec: v },
                            }))
                          }
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== TAB 13: ATALHOS ==================== */}
            {activeTab === 'atalhos' && (
              <div className="space-y-4 max-w-3xl">
                <h3 className="text-base font-semibold text-slate-100">Atalhos</h3>

                <div className="rounded-xl bg-[#080a0f] border border-neutral-800/80 p-3.5 space-y-2.5">
                  <StudioCheck
                    checked={draft.hotkeys.enableGlobalHotkeys}
                    onChange={(checked) =>
                      commitSettings((p) => ({
                        ...p,
                        hotkeys: { ...p.hotkeys, enableGlobalHotkeys: checked },
                      }))
                    }
                    label="Ativar atalhos de teclado globais no switcher"
                  />
                  <StudioCheck
                    checked={draft.hotkeys.disableWhileTyping}
                    onChange={(checked) =>
                      commitSettings((p) => ({
                        ...p,
                        hotkeys: { ...p.hotkeys, disableWhileTyping: checked },
                      }))
                    }
                    label="Desativar atalhos enquanto digita em campos de texto"
                  />
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={hotkeyFilter}
                    onChange={(e) => setHotkeyFilter(e.target.value)}
                    placeholder="Filtrar comandos de atalho..."
                    className={`${inputClass} pl-9`}
                  />
                </div>

                <div className="space-y-1.5">
                  {filteredHotkeys.map((hk) => {
                    const isListening = recordingHotkeyKey === hk.key;
                    const currentCombo = draft.hotkeys.bindings[hk.key] || '—';
                    return (
                      <div
                        key={hk.key}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#080a0f] border border-neutral-800/80"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-100">{hk.label}</div>
                          <div className="text-[11px] text-slate-400 truncate">{hk.desc}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setRecordingHotkeyKey(isListening ? null : hk.key)}
                          className={`px-3 py-1.5 rounded-md border text-xs font-mono font-semibold shrink-0 transition-colors ${
                            isListening
                              ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                              : 'bg-[#121722] border-neutral-700 text-sky-300 hover:border-sky-500/60'
                          }`}
                        >
                          {isListening ? 'Pressione a tecla...' : currentCombo}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ==================== TAB 14: AVANÇADO ==================== */}
            {activeTab === 'avancado' && (
              <div className="space-y-5 max-w-3xl">
                <h3 className="text-base font-semibold text-slate-100">Avançado</h3>

                <div className="space-y-2 pt-2">
                  <StudioCheck
                    checked={draft.advanced.preventSleepWhileStreaming}
                    onChange={(checked) =>
                      commitSettings((p) => ({
                        ...p,
                        advanced: { ...p.advanced, preventSleepWhileStreaming: checked },
                      }))
                    }
                    label="Impedir suspensão do sistema durante live ou gravação"
                  />
                  <StudioCheck
                    checked={draft.advanced.overwriteExistingRecording}
                    onChange={(checked) =>
                      commitSettings((p) => ({
                        ...p,
                        advanced: { ...p.advanced, overwriteExistingRecording: checked },
                      }))
                    }
                    label="Sobrescrever arquivo de gravação com mesmo nome"
                  />
                </div>

                <div className="pt-4 border-t border-neutral-800/70 space-y-2.5">
                  <div className="text-[11px] font-mono text-slate-400 space-y-0.5">
                    <div>Kontrast Live Studio · Build 2.4.0</div>
                    <div>Pipeline: WebGL2 Dual-Canvas (16:9 + 9:16) · {draft.output.videoEncoder.toUpperCase()}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyDiagnostics()}
                      className={btnSecondary}
                    >
                      <Copy className="w-3.5 h-3.5 text-sky-400" />
                      <span>
                        {copiedDiagnostics ? 'Diagnóstico copiado!' : 'Copiar diagnóstico da versão'}
                      </span>
                    </button>

                    {onResetFactory && (
                      !confirmReset ? (
                        <button
                          type="button"
                          onClick={() => setConfirmReset(true)}
                          className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#151b26] hover:bg-rose-950/50 border border-neutral-700/80 hover:border-rose-500/50 text-xs font-medium text-rose-300 transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restaurar padrão de fábrica</span>
                        </button>
                      ) : (
                        <div className="ml-auto flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onResetFactory();
                              setConfirmReset(false);
                              onClose();
                            }}
                            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                          >
                            Confirmar reset
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmReset(false)}
                            className={btnSecondary}
                          >
                            Cancelar
                          </button>
                        </div>
                      )
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Action Footer matching reference layout */}
        <div className="px-4 py-2.5 bg-[#080a0f] border-t border-neutral-800/80 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 rounded-lg bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-xs font-semibold text-slate-100 transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
