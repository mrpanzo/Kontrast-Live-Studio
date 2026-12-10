/**
 * MultistreamPanel Component - Kontrast Live Studio
 * Identical unified panel for both the Multistream & Encoders dock module and floating window:
 * - Motor Multistream & Encoders header (global hardware encoder, simultaneous capacity, start/stop all)
 * - 2-column Destinos da live master-detail configurator
 * - Encoders, Telemetry, Failover & Backup RTMP, and ISO Recording workspace
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ClipboardPaste,
  Disc,
  Eye,
  EyeOff,
  Gauge,
  Globe,
  Layers,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Server,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  FailoverConfig,
  FailoverEvent,
  MAX_SIMULTANEOUS_MULTISTREAM,
  PerformanceMetrics,
  RecordingDestination,
  StreamDestination,
} from '../../types';

interface QualityPresetOption {
  id: 'leve' | 'padrao' | 'alta' | 'maxima';
  label: string;
  bitrateKbps: number;
  fps: number;
  subtitle: string;
}

const QUALITY_PRESETS: QualityPresetOption[] = [
  {
    id: 'leve',
    label: 'Leve',
    bitrateKbps: 3000,
    fps: 30,
    subtitle: '3000 kbps · 720p, internet fraca',
  },
  {
    id: 'padrao',
    label: 'Padrão',
    bitrateKbps: 4500,
    fps: 30,
    subtitle: '4500 kbps · 1080p',
  },
  {
    id: 'alta',
    label: 'Alta',
    bitrateKbps: 6000,
    fps: 60,
    subtitle: '6000 kbps · 1080p, recomendada',
  },
  {
    id: 'maxima',
    label: 'Máxima',
    bitrateKbps: 9000,
    fps: 60,
    subtitle: '9000 kbps · 1080p 60 quadros',
  },
];

interface PlatformMeta {
  id: 'whip' | 'youtube' | 'facebook' | 'twitch' | 'instagram' | 'tiktok' | 'custom';
  label: string;
  platformValue: StreamDestination['platform'];
  defaultUrl: string;
  defaultBackupUrl: string;
  defaultFormat: 'horizontal' | 'vertical';
}

const PLATFORMS: PlatformMeta[] = [
  {
    id: 'whip',
    label: 'WebRTC WHIP',
    platformValue: 'custom_whip',
    defaultUrl: 'https://seu-servidor-whip.com/whip',
    defaultBackupUrl: '',
    defaultFormat: 'horizontal',
  },
  {
    id: 'youtube',
    label: 'YouTube (Gateway)',
    platformValue: 'youtube',
    defaultUrl: 'rtmp://a.rtmp.youtube.com/live2',
    defaultBackupUrl: '',
    defaultFormat: 'horizontal',
  },
  {
    id: 'facebook',
    label: 'Facebook (Gateway)',
    platformValue: 'facebook',
    defaultUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/',
    defaultBackupUrl: '',
    defaultFormat: 'horizontal',
  },
  {
    id: 'twitch',
    label: 'Twitch (Gateway)',
    platformValue: 'twitch',
    defaultUrl: 'rtmp://live.twitch.tv/app',
    defaultBackupUrl: '',
    defaultFormat: 'horizontal',
  },
  {
    id: 'instagram',
    label: 'Instagram (Gateway)',
    platformValue: 'instagram',
    defaultUrl: 'rtmps://live-upload.instagram.com:443/rtmp/',
    defaultBackupUrl: '',
    defaultFormat: 'vertical',
  },
  {
    id: 'tiktok',
    label: 'TikTok (Gateway)',
    platformValue: 'tiktok',
    defaultUrl: 'rtmp://live-push.tiktok.com/live',
    defaultBackupUrl: '',
    defaultFormat: 'vertical',
  },
];

const PLATFORM_LABELS: Record<StreamDestination['platform'], string> = {
  custom_whip: 'WebRTC WHIP (Navegador)',
  youtube: 'YouTube',
  facebook: 'Facebook',
  twitch: 'Twitch',
  tiktok: 'TikTok',
  instagram: 'Instagram',
  custom_rtmp: 'RTMP (via Gateway)',
  custom_srt: 'SRT (via Gateway)',
};

const AUDIO_BITRATE_OPTIONS = [96, 128, 160, 192, 256, 320];

const KNOWN_DEFAULT_URLS = new Set([
  'https://seu-servidor-whip.com/whip',
  'rtmp://a.rtmp.youtube.com/live2',
  'rtmps://live-api-s.facebook.com:443/rtmp/',
  'rtmp://live.twitch.tv/app',
  'rtmps://live-upload.instagram.com:443/rtmp/',
  'rtmp://live-push.tiktok.com/live',
  'rtmp://live.custom.com/app',
  'srt://ingest.custom.com:9000?mode=caller',
]);

interface MultistreamPanelProps {
  destinations: StreamDestination[];
  recordingH: RecordingDestination;
  recordingV: RecordingDestination;
  metrics: PerformanceMetrics;
  maxSimultaneousStreams?: number;
  limitAlert?: string | null;
  onClearLimitAlert?: () => void;
  onToggleDestinationStream: (id: string) => void;
  onStartAllSimultaneous: () => void;
  onStopAllStreams: () => void;
  onUpdateDestination: (dest: StreamDestination) => void;
  onApplyBitratePreset: (bitrateKbps: number) => void;
  onAddDestination: (platform?: StreamDestination['platform']) => void;
  onDeleteDestination: (id: string) => void;
  onToggleRecordH: () => void;
  onToggleRecordV: () => void;
  failoverConfig: FailoverConfig;
  onUpdateFailoverConfig: (config: FailoverConfig) => void;
  failoverEvents: FailoverEvent[];
  onClearFailoverEvents: () => void;
  onRestorePrimaryServer: (destinationId: string) => void;
  onClose?: () => void;
}

export const MultistreamPanel: React.FC<MultistreamPanelProps> = ({
  destinations,
  recordingH,
  recordingV,
  metrics,
  maxSimultaneousStreams = MAX_SIMULTANEOUS_MULTISTREAM,
  limitAlert = null,
  onClearLimitAlert,
  onToggleDestinationStream,
  onStartAllSimultaneous,
  onStopAllStreams,
  onUpdateDestination,
  onApplyBitratePreset,
  onAddDestination,
  onDeleteDestination,
  onToggleRecordH,
  onToggleRecordV,
  failoverConfig,
  onUpdateFailoverConfig,
  failoverEvents,
  onClearFailoverEvents,
  onRestorePrimaryServer,
  onClose,
}) => {
  const [selectedDestId, setSelectedDestId] = useState<string>(
    () => destinations[0]?.id || ''
  );
  const [activeSection, setActiveSection] = useState<'destinations' | 'encoders_failover'>(
    'destinations'
  );
  const [showStreamKey, setShowStreamKey] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState(false);
  const [pasteFeedback, setPasteFeedback] = useState<string | null>(null);
  const [appliedPresetNotice, setAppliedPresetNotice] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const prevCountRef = useRef(destinations.length);

  useEffect(() => {
    if (destinations.length > prevCountRef.current) {
      const newest = destinations[destinations.length - 1];
      if (newest) {
        setSelectedDestId(newest.id);
        setActiveSection('destinations');
      }
    } else if (!destinations.some((d) => d.id === selectedDestId)) {
      setSelectedDestId(destinations[0]?.id || '');
    }
    prevCountRef.current = destinations.length;
  }, [destinations, selectedDestId]);

  useEffect(() => {
    setTestResult(null);
    setSaveFeedback(false);
    setShowStreamKey(false);
  }, [selectedDestId]);

  useEffect(() => {
    if (!saveFeedback) return;
    const t = setTimeout(() => setSaveFeedback(false), 2200);
    return () => clearTimeout(t);
  }, [saveFeedback]);

  useEffect(() => {
    if (!pasteFeedback) return;
    const t = setTimeout(() => setPasteFeedback(null), 2200);
    return () => clearTimeout(t);
  }, [pasteFeedback]);

  useEffect(() => {
    if (!appliedPresetNotice) return;
    const t = setTimeout(() => setAppliedPresetNotice(null), 2600);
    return () => clearTimeout(t);
  }, [appliedPresetNotice]);

  const activeDest = useMemo(
    () => destinations.find((d) => d.id === selectedDestId) || destinations[0] || null,
    [destinations, selectedDestId]
  );

  const streamingDestinations = destinations.filter((d) => d.isStreaming);
  const activeCount = streamingDestinations.length;
  const isAtCapacity = activeCount >= maxSimultaneousStreams;
  const totalActiveTargetBitrate = streamingDestinations.reduce(
    (sum, d) => sum + d.bitrateKbps,
    0
  );
  const globalEncoder = activeDest?.encoder || destinations[0]?.encoder || 'vp9_webrtc';

  const isDestConfigured = (dest: StreamDestination) =>
    dest.isConfigured ??
    Boolean(
      dest.serverUrl.trim() &&
        (dest.serverUrl.trim().toLowerCase().startsWith('http') || dest.streamKey.trim())
    );

  const getProtocolTag = (dest: StreamDestination): 'WHIP' | 'RTMP' | 'RTMPS' | 'SRT' => {
    const url = dest.serverUrl.trim().toLowerCase();
    if (url.startsWith('http://') || url.startsWith('https://') || dest.platform === 'custom_whip') {
      return 'WHIP';
    }
    if (url.startsWith('srt://') || dest.platform === 'custom_srt') return 'SRT';
    if (url.startsWith('rtmps://')) return 'RTMPS';
    return 'RTMP';
  };

  const formatDuration = (totalSec: number) => {
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s
      .toString()
      .padStart(2, '0')}`;
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  };

  const handleFieldUpdate = (patch: Partial<StreamDestination>) => {
    if (!activeDest) return;
    const updated: StreamDestination = {
      ...activeDest,
      ...patch,
    };
    if (
      patch.streamKey !== undefined ||
      patch.serverUrl !== undefined ||
      patch.platform !== undefined
    ) {
      const trimmedUrl = updated.serverUrl.trim().toLowerCase();
      updated.isConfigured = Boolean(
        updated.serverUrl.trim() &&
          (trimmedUrl.startsWith('http://') ||
            trimmedUrl.startsWith('https://') ||
            updated.streamKey.trim())
      );
    }
    onUpdateDestination(updated);
    setTestResult(null);
  };

  const handleGlobalEncoderChange = (encoder: StreamDestination['encoder']) => {
    destinations.forEach((d) => {
      if (d.encoder !== encoder) {
        onUpdateDestination({ ...d, encoder });
      }
    });
  };

  const handleSelectPlatform = (meta: PlatformMeta) => {
    if (!activeDest) return;
    const shouldReplaceUrl =
      !activeDest.serverUrl.trim() || KNOWN_DEFAULT_URLS.has(activeDest.serverUrl.trim());
    handleFieldUpdate({
      platform: meta.platformValue,
      serverUrl: shouldReplaceUrl ? meta.defaultUrl : activeDest.serverUrl,
      backupServerUrl: meta.defaultBackupUrl,
      targetFormat: meta.defaultFormat,
    });
  };

  const handleToggleProtocol = () => {
    if (!activeDest) return;
    const current = getProtocolTag(activeDest);
    if (current !== 'WHIP') {
      handleFieldUpdate({
        platform: 'custom_whip',
        serverUrl: 'https://seu-servidor-whip.com/whip',
      });
    } else {
      handleFieldUpdate({
        platform: 'custom_rtmp',
        serverUrl: 'rtmp://live.custom.com/app',
      });
    }
  };

  const handlePasteStreamKey = async () => {
    if (!activeDest) return;
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const text = await navigator.clipboard.readText();
        if (text && text.trim()) {
          handleFieldUpdate({ streamKey: text.trim(), isConfigured: true });
          setPasteFeedback('Chave colada');
          return;
        }
      }
      setPasteFeedback('Área de transferência vazia');
    } catch {
      setPasteFeedback('Cole com Ctrl+V no campo');
    }
  };

  const handleTestDestination = async () => {
    if (!activeDest) return;
    const url = activeDest.serverUrl.trim();
    if (!url || !/^(https?|rtmp|rtmps|srt):\/\/.+/i.test(url)) {
      setTestResult({
        ok: false,
        message: 'URL inválida: informe um endpoint WebRTC WHIP (https://...) válido.',
      });
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setTestResult({
        ok: false,
        message: 'Sem conexão com a internet detectada pelo navegador.',
      });
      return;
    }

    const proto = getProtocolTag(activeDest);
    if (/^https?:\/\//i.test(url)) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const t0 = performance.now();
      try {
        await fetch(url, { method: 'OPTIONS', mode: 'no-cors', signal: controller.signal });
        const rtt = Math.max(1, Math.round(performance.now() - t0));
        setTestResult({
          ok: true,
          message: `Endpoint WebRTC WHIP acessível (${rtt} ms de resposta de rede).`,
        });
      } catch {
        setTestResult({
          ok: false,
          message: 'Falha ao alcançar o endpoint WebRTC WHIP informado.',
        });
      } finally {
        clearTimeout(timer);
      }
      return;
    }

    setTestResult({
      ok: false,
      message: `Navegadores não conectam diretamente em ${proto} puro. Informe a URL WHIP (https://...) de um gateway como MediaMTX ou Cloudflare Stream.`,
    });
  };

  const handleSaveDestination = () => {
    if (!activeDest) return;
    const trimmedUrl = activeDest.serverUrl.trim().toLowerCase();
    const hasRequirements = Boolean(
      activeDest.serverUrl.trim() &&
        (trimmedUrl.startsWith('http://') ||
          trimmedUrl.startsWith('https://') ||
          activeDest.streamKey.trim())
    );
    onUpdateDestination({
      ...activeDest,
      isConfigured: hasRequirements,
    });
    setSaveFeedback(true);
  };

  const renderPlatformBadge = (id: PlatformMeta['id']) => {
    switch (id) {
      case 'youtube':
        return (
          <span className="w-4 h-3 rounded-sm bg-rose-500 flex items-center justify-center shrink-0">
            <Play className="w-2 h-2 text-white fill-white" />
          </span>
        );
      case 'facebook':
        return (
          <span className="w-3.5 h-3.5 rounded-full bg-blue-500 text-white text-[9px] font-black flex items-center justify-center shrink-0">
            f
          </span>
        );
      case 'twitch':
        return (
          <span className="w-3.5 h-3.5 rounded-sm bg-purple-500 text-white text-[9px] font-black flex items-center justify-center shrink-0">
            T
          </span>
        );
      case 'instagram':
        return (
          <span className="w-3.5 h-3.5 rounded bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-500 flex items-center justify-center shrink-0">
            <span className="w-1.5 h-1.5 rounded-full border border-white" />
          </span>
        );
      case 'tiktok':
        return (
          <span className="w-3.5 h-3.5 rounded-sm bg-cyan-400 text-slate-950 text-[9px] font-black flex items-center justify-center shrink-0">
            ♪
          </span>
        );
      default:
        return <Globe className="w-3.5 h-3.5 text-slate-300 shrink-0" />;
    }
  };

  const targetPresetList =
    streamingDestinations.length > 0 ? streamingDestinations : destinations;
  const activeGlobalPresetId =
    QUALITY_PRESETS.find(
      (p) =>
        targetPresetList.length > 0 &&
        targetPresetList.every((d) => d.bitrateKbps === p.bitrateKbps)
    )?.id ?? null;

  return (
    <div className="@container flex-1 flex flex-col bg-[#0b0e14] min-h-0 select-none overflow-hidden">
      {/* Unified Multistream & Encoders Control Header */}
      <div className="shrink-0 bg-[#0e1219] border-b border-neutral-800/80 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Share2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-100 truncate">
            Motor Multistream &amp; Encoders
          </span>
          <span
            className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded border tabular-nums shrink-0 ${
              isAtCapacity
                ? 'bg-amber-950/70 border-amber-500/50 text-amber-300'
                : activeCount > 0
                ? 'bg-rose-950/70 border-rose-500/50 text-rose-300'
                : 'bg-[#151b26] border-neutral-700/80 text-slate-300'
            }`}
          >
            {activeCount}/{maxSimultaneousStreams} ao vivo
            {activeCount > 0 ? ` · ${totalActiveTargetBitrate} kbps` : ''}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Global Encoder Selector */}
          <div className="flex items-center gap-1.5 bg-[#080a0f] px-2 py-1 rounded-lg border border-neutral-800 text-[11px]">
            <Zap className="w-3 h-3 text-sky-400 shrink-0" />
            <span className="text-slate-400 hidden @[560px]:inline">Codificador</span>
            <select
              value={globalEncoder}
              onChange={(e) =>
                handleGlobalEncoderChange(e.target.value as StreamDestination['encoder'])
              }
              aria-label="Codec WebRTC Global"
              className="bg-transparent text-slate-200 font-mono text-[11px] outline-none cursor-pointer"
            >
              <option value="vp9_webrtc" className="bg-[#0e1219]">
                WebRTC VP9 (Navegador)
              </option>
              <option value="h264_webrtc" className="bg-[#0e1219]">
                WebRTC H.264 (Navegador)
              </option>
              <option value="vp8_webrtc" className="bg-[#0e1219]">
                WebRTC VP8 (Compatível)
              </option>
              <option value="av1_webrtc" className="bg-[#0e1219]">
                WebRTC AV1 (Alta Eficiência)
              </option>
            </select>
          </div>

          {/* Simultaneous Start / Stop All */}
          {activeCount > 0 ? (
            <button
              type="button"
              onClick={onStopAllStreams}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 border border-rose-500 text-white text-[11px] font-semibold transition-colors whitespace-nowrap"
            >
              <Radio className="w-3 h-3" />
              <span>Parar Todas ({activeCount})</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={destinations.length === 0}
              onClick={onStartAllSimultaneous}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 border border-sky-500 text-white text-[11px] font-semibold transition-colors whitespace-nowrap"
              title={`Iniciar até ${maxSimultaneousStreams} plataformas simultaneamente`}
            >
              <Radio className="w-3 h-3" />
              <span>
                Iniciar até {Math.min(maxSimultaneousStreams, destinations.length)} Simultâneas
              </span>
            </button>
          )}

          {/* Mode Tabs */}
          <div className="flex items-center bg-[#080a0f] p-0.5 rounded-lg border border-neutral-800 text-[11px]">
            <button
              type="button"
              onClick={() => setActiveSection('destinations')}
              className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                activeSection === 'destinations'
                  ? 'bg-[#151b26] text-sky-300 border border-sky-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              Destinos da live
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('encoders_failover')}
              className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                activeSection === 'encoders_failover'
                  ? 'bg-[#151b26] text-sky-300 border border-sky-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              Encoders, Failover &amp; ISO
            </button>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Fechar janela Multistream & Encoders"
              aria-label="Fechar janela"
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#080a0f] hover:bg-rose-600/80 border border-neutral-800 hover:border-rose-500 text-slate-300 hover:text-white text-[11px] font-medium transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              <span>Fechar</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      {activeSection === 'destinations' ? (
        <div className="flex-1 flex flex-col @[640px]:flex-row min-h-0 overflow-hidden">
          {/* Left Column: Destinos da live */}
          <aside className="w-full @[640px]:w-[270px] @[860px]:w-[295px] shrink-0 bg-[#0e1219] border-b @[640px]:border-b-0 @[640px]:border-r border-neutral-800/80 flex flex-col min-h-0 max-h-[42%] @[640px]:max-h-none">
            <div className="p-4 pb-3 shrink-0">
              <h3 className="text-sm font-bold text-slate-100 tracking-tight">
                Destinos da live
              </h3>
              <p className="text-[11px] leading-relaxed text-slate-400 mt-1">
                Marque os destinos que entram no ar com o botão Transmitir. Cada um também liga e para sozinho, sem afetar os outros.
              </p>
            </div>

            {limitAlert && (
              <div className="mx-3 mb-2 flex items-start justify-between gap-2 px-2.5 py-2 rounded-md bg-amber-950/70 border border-amber-500/50 text-amber-200 text-[11px]">
                <div className="flex items-start gap-1.5 min-w-0">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <span className="leading-snug">{limitAlert}</span>
                </div>
                {onClearLimitAlert && (
                  <button
                    type="button"
                    onClick={onClearLimitAlert}
                    className="text-amber-300 hover:text-amber-100 shrink-0"
                    aria-label="Fechar aviso"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-2 min-h-0">
              {destinations.map((dest) => {
                const isSelected = dest.id === activeDest?.id;
                const isIncluded = dest.includeInGlobalStream ?? true;
                const configured = isDestConfigured(dest);
                const blockedByCap = !dest.isStreaming && isAtCapacity;
                const subtitle = configured
                  ? `${PLATFORM_LABELS[dest.platform]
                      .replace(' (RTMP)', '')
                      .replace(' (SRT)', '')} · ${
                      dest.targetFormat === 'horizontal' ? '16:9' : '9:16'
                    }`
                  : 'Não configurado';

                return (
                  <div
                    key={dest.id}
                    onClick={() => setSelectedDestId(dest.id)}
                    className={`group rounded-lg border px-2.5 py-2 cursor-pointer transition-colors flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'bg-[#131a26] border-sky-500/80 shadow-[0_0_0_1px_rgba(56,189,248,0.18)]'
                        : dest.isStreaming
                        ? 'bg-[#12141c] border-rose-500/50 hover:border-rose-400/70'
                        : 'bg-[#0b0e14] border-neutral-800/90 hover:border-neutral-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isIncluded}
                        aria-label={`Incluir ${dest.name} no botão Transmitir`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateDestination({
                            ...dest,
                            includeInGlobalStream: !isIncluded,
                          });
                        }}
                        className={`w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors ${
                          isIncluded
                            ? 'bg-sky-500 border-sky-400 text-slate-950'
                            : 'bg-[#080a0f] border-neutral-600 hover:border-neutral-400 text-transparent'
                        }`}
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </button>

                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-100 truncate">
                          {dest.name}
                        </div>
                        <div
                          className={`text-[11px] truncate mt-0.5 ${
                            configured ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {subtitle}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className={`text-[10px] font-medium px-2 py-0.5 rounded-full border leading-tight ${
                          dest.isStreaming
                            ? 'bg-rose-950/80 border-rose-500/50 text-rose-300'
                            : 'bg-[#080a0f] border-neutral-700/80 text-slate-400'
                        }`}
                      >
                        {dest.isStreaming ? 'AO VIVO' : 'Fora do ar'}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleDestinationStream(dest.id);
                        }}
                        title={
                          blockedByCap
                            ? `Limite máximo de ${maxSimultaneousStreams} transmissões simultâneas atingido`
                            : undefined
                        }
                        className={`px-2.5 py-0.5 rounded text-[11px] font-semibold border transition-colors ${
                          dest.isStreaming
                            ? 'bg-rose-600 hover:bg-rose-500 border-rose-500 text-white'
                            : blockedByCap
                            ? 'bg-[#080a0f] border-amber-500/40 text-amber-300/80 hover:border-amber-500/70'
                            : 'bg-[#151b26] hover:bg-slate-800 border-neutral-700/80 text-slate-200 hover:text-white'
                        }`}
                      >
                        {dest.isStreaming ? 'Parar' : 'Iniciar'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-3 border-t border-neutral-800/80 space-y-2 shrink-0 bg-[#0c1017]">
              <button
                type="button"
                onClick={() => onAddDestination('custom_whip')}
                className="w-full py-2 px-3 rounded-lg bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-sky-400" />
                <span>Adicionar destino</span>
              </button>

              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-1.5 px-3 rounded-lg bg-[#080a0f] hover:bg-[#151b26] border border-neutral-800 text-slate-300 hover:text-white text-xs font-medium transition-colors"
                >
                  Fechar
                </button>
              )}
            </div>
          </aside>

          {/* Right Column: 4-Step Destination Configurator */}
          <main className="flex-1 min-w-0 overflow-y-auto p-4 space-y-3.5 bg-[#0b0e14]">
            {activeDest ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={activeDest.name}
                    onChange={(e) => handleFieldUpdate({ name: e.target.value })}
                    aria-label="Nome do destino"
                    className="flex-1 min-w-[160px] bg-[#080a0f] border border-neutral-800 focus:border-sky-500 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-100 outline-none transition-colors"
                  />

                  <span
                    className={`text-[11px] font-medium px-2.5 py-1 rounded-lg border shrink-0 ${
                      activeDest.isStreaming
                        ? 'bg-rose-950/80 border-rose-500/50 text-rose-300'
                        : 'bg-[#080a0f] border-neutral-800 text-slate-400'
                    }`}
                  >
                    {activeDest.isStreaming ? 'AO VIVO' : 'Fora do ar'}
                  </span>

                  {destinations.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteDestination(activeDest.id)}
                      title="Remover este destino"
                      className="p-1.5 rounded-lg bg-[#080a0f] hover:bg-rose-950/60 border border-neutral-800 hover:border-rose-500/50 text-slate-400 hover:text-rose-300 transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Step 1: Plataforma */}
                <section className="bg-[#0e1219] border border-neutral-800/80 rounded-xl p-3.5 space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-sky-500/15 border border-sky-500/50 text-sky-300 text-[11px] font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <h4 className="text-xs font-bold text-slate-100">Plataforma</h4>
                  </div>

                  <div className="grid grid-cols-2 @[500px]:grid-cols-3 gap-2">
                    {PLATFORMS.map((plat) => {
                      const isSelectedPlat =
                        plat.id === 'custom'
                          ? activeDest.platform === 'custom_rtmp' ||
                            activeDest.platform === 'custom_srt'
                          : activeDest.platform === plat.platformValue;

                      return (
                        <button
                          key={plat.id}
                          type="button"
                          onClick={() => handleSelectPlatform(plat)}
                          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                            isSelectedPlat
                              ? 'bg-sky-500/10 border-sky-500 text-slate-100 shadow-[0_0_0_1px_rgba(56,189,248,0.2)]'
                              : 'bg-[#080a0f] border-neutral-800 text-slate-300 hover:border-neutral-700 hover:text-white'
                          }`}
                        >
                          {renderPlatformBadge(plat.id)}
                          <span>{plat.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <p className="text-[11px] text-slate-400">
                    {getProtocolTag(activeDest) === 'WHIP'
                      ? 'Transmissão ao vivo real via WebRTC WHIP direto do navegador. Informe a URL https:// e, se necessário, o token Bearer.'
                      : `Navegadores transmitem ao vivo via WebRTC WHIP (https://). Para ${PLATFORM_LABELS[activeDest.platform]}, informe a URL WHIP de um gateway (ex.: MediaMTX).`}
                  </p>

                  <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                    <span className="text-[11px] text-slate-400 w-14 shrink-0">
                      Imagem
                    </span>
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleFieldUpdate({ targetFormat: 'horizontal' })}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                          activeDest.targetFormat === 'horizontal'
                            ? 'bg-sky-500/15 border-sky-500 text-sky-300'
                            : 'bg-[#080a0f] border-neutral-800 text-slate-300 hover:border-neutral-700'
                        }`}
                      >
                        Programa 16:9
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFieldUpdate({ targetFormat: 'vertical' })}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                          activeDest.targetFormat === 'vertical'
                            ? 'bg-sky-500/15 border-sky-500 text-sky-300'
                            : 'bg-[#080a0f] border-neutral-800 text-slate-300 hover:border-neutral-700'
                        }`}
                      >
                        Vertical 9:16
                      </button>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500">
                    {activeDest.targetFormat === 'horizontal'
                      ? `O ${activeDest.name} transmite sempre o Programa 16:9 (o bloco principal do mixer).`
                      : `O ${activeDest.name} transmite sempre o Canvas Vertical 9:16 dedicado.`}
                  </p>
                </section>

                {/* Step 2: Servidor e chave */}
                <section className="bg-[#0e1219] border border-neutral-800/80 rounded-xl p-3.5 space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-sky-500/15 border border-sky-500/50 text-sky-300 text-[11px] font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <h4 className="text-xs font-bold text-slate-100">
                      Servidor e chave
                    </h4>
                  </div>

                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 @[480px]:grid-cols-[140px_1fr] items-center gap-2">
                      <label className="text-[11px] text-slate-400">
                        Endpoint WHIP (URL)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={activeDest.serverUrl}
                          onChange={(e) =>
                            handleFieldUpdate({ serverUrl: e.target.value })
                          }
                          placeholder="https://seu-servidor-whip.com/whip"
                          className="flex-1 min-w-0 bg-[#080a0f] border border-neutral-800 focus:border-sky-500 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-200 outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleToggleProtocol}
                          title="Alternar entre WebRTC WHIP (https://) e RTMP Gateway"
                          className="px-2.5 py-1.5 rounded-lg bg-sky-950/60 hover:bg-sky-900/60 border border-sky-500/40 text-sky-300 text-[11px] font-mono font-semibold shrink-0 transition-colors"
                        >
                          {getProtocolTag(activeDest)}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 @[480px]:grid-cols-[140px_1fr] items-center gap-2">
                      <label className="text-[11px] text-slate-400">
                        Token Bearer / Chave
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type={showStreamKey ? 'text' : 'password'}
                          value={activeDest.streamKey}
                          onChange={(e) =>
                            handleFieldUpdate({ streamKey: e.target.value })
                          }
                          placeholder="Token Bearer (opcional no WHIP) ou stream key"
                          className="flex-1 min-w-0 bg-[#080a0f] border border-neutral-800 focus:border-sky-500 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-200 outline-none"
                        />
                        <button
                          type="button"
                          onClick={handlePasteStreamKey}
                          className="px-2.5 py-1.5 rounded-lg bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-slate-200 text-[11px] font-medium flex items-center gap-1 shrink-0 transition-colors"
                        >
                          <ClipboardPaste className="w-3 h-3 text-sky-400" />
                          <span>Colar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowStreamKey((v) => !v)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-slate-200 text-[11px] font-medium flex items-center gap-1 shrink-0 transition-colors"
                        >
                          {showStreamKey ? (
                            <EyeOff className="w-3 h-3 text-slate-400" />
                          ) : (
                            <Eye className="w-3 h-3 text-slate-400" />
                          )}
                          <span>{showStreamKey ? 'Ocultar' : 'Mostrar'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 @[480px]:grid-cols-[140px_1fr] items-center gap-2">
                      <label className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Server className="w-3 h-3 text-sky-400 shrink-0" />
                        <span>Backup WHIP</span>
                      </label>
                      <input
                        type="text"
                        value={activeDest.backupServerUrl || ''}
                        onChange={(e) =>
                          handleFieldUpdate({ backupServerUrl: e.target.value })
                        }
                        placeholder="https://backup-whip.com/whip (standby opcional)"
                        className="w-full bg-[#080a0f] border border-neutral-800 focus:border-sky-500 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-300 outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-slate-500">
                      A chave fica guardada só neste computador e nunca aparece no log.
                    </p>
                    {pasteFeedback && (
                      <span className="text-[11px] font-mono text-sky-300">
                        {pasteFeedback}
                      </span>
                    )}
                  </div>
                </section>

                {/* Step 3: Qualidade */}
                <section className="bg-[#0e1219] border border-neutral-800/80 rounded-xl p-3.5 space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-sky-500/15 border border-sky-500/50 text-sky-300 text-[11px] font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <h4 className="text-xs font-bold text-slate-100">Qualidade</h4>
                  </div>

                  <div className="grid grid-cols-1 @[460px]:grid-cols-2 gap-2">
                    {QUALITY_PRESETS.map((preset) => {
                      const isPresetActive = activeDest.bitrateKbps === preset.bitrateKbps;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            handleFieldUpdate({
                              bitrateKbps: preset.bitrateKbps,
                              fps: preset.fps,
                            })
                          }
                          className={`text-left px-3 py-2.5 rounded-lg border transition-colors ${
                            isPresetActive
                              ? 'bg-sky-500/12 border-sky-500 shadow-[0_0_0_1px_rgba(56,189,248,0.18)]'
                              : 'bg-[#080a0f] border-neutral-800 hover:border-neutral-700'
                          }`}
                        >
                          <div className="text-xs font-bold text-slate-100">
                            {preset.label}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                            {preset.subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-2 pt-0.5">
                    <div className="grid grid-cols-1 @[480px]:grid-cols-[140px_1fr] items-center gap-2">
                      <label className="text-[11px] text-slate-400">
                        Taxa de bits do vídeo
                      </label>
                      <div className="flex items-center bg-[#080a0f] border border-neutral-800 focus-within:border-sky-500 rounded-lg px-3 py-1.5">
                        <input
                          type="number"
                          min={500}
                          max={25000}
                          step={500}
                          value={activeDest.bitrateKbps}
                          onChange={(e) =>
                            handleFieldUpdate({
                              bitrateKbps: Math.max(500, Number(e.target.value) || 500),
                            })
                          }
                          className="w-full bg-transparent text-xs font-mono text-slate-100 outline-none tabular-nums"
                        />
                        <span className="text-[11px] font-mono text-slate-400 ml-2 shrink-0">
                          kbps
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 @[480px]:grid-cols-[140px_1fr] items-center gap-2">
                      <label className="text-[11px] text-slate-400">
                        Taxa de bits do áudio
                      </label>
                      <select
                        value={activeDest.audioBitrateKbps ?? 160}
                        onChange={(e) =>
                          handleFieldUpdate({ audioBitrateKbps: Number(e.target.value) })
                        }
                        className="w-full bg-[#080a0f] border border-neutral-800 focus:border-sky-500 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-200 outline-none"
                      >
                        {AUDIO_BITRATE_OPTIONS.map((kbps) => (
                          <option key={kbps} value={kbps}>
                            {kbps} kbps
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 @[480px]:grid-cols-[140px_1fr] items-center gap-2">
                      <label className="text-[11px] text-slate-400">Mix de áudio</label>
                      <select
                        value={activeDest.audioMixBus ?? 'master'}
                        onChange={(e) =>
                          handleFieldUpdate({
                            audioMixBus: e.target.value as StreamDestination['audioMixBus'],
                          })
                        }
                        className="w-full bg-[#080a0f] border border-neutral-800 focus:border-sky-500 rounded-lg px-3 py-1.5 text-xs text-slate-200 outline-none"
                      >
                        <option value="master">Master (M)</option>
                        <option value="bus_a">Bus A</option>
                        <option value="bus_b">Bus B</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-1 @[480px]:grid-cols-[140px_1fr] items-center gap-2">
                      <label className="text-[11px] text-slate-400">Codec WebRTC</label>
                      <select
                        value={activeDest.encoder}
                        onChange={(e) =>
                          handleFieldUpdate({
                            encoder: e.target.value as StreamDestination['encoder'],
                          })
                        }
                        className="w-full bg-[#080a0f] border border-neutral-800 focus:border-sky-500 rounded-lg px-3 py-1.5 text-xs text-slate-200 outline-none"
                      >
                        <option value="vp9_webrtc">WebRTC VP9 (Navegador)</option>
                        <option value="h264_webrtc">WebRTC H.264 (Navegador)</option>
                        <option value="vp8_webrtc">WebRTC VP8 (Compatível)</option>
                        <option value="av1_webrtc">WebRTC AV1 (Alta Eficiência)</option>
                      </select>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    A codificação WebRTC roda diretamente no navegador via RTCPeerConnection para o endpoint WHIP configurado.
                  </p>
                </section>

                {/* Step 4: Pronto */}
                <section className="bg-[#0e1219] border border-neutral-800/80 rounded-xl p-3.5 space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-sky-500/15 border border-sky-500/50 text-sky-300 text-[11px] font-bold flex items-center justify-center shrink-0">
                      4
                    </span>
                    <h4 className="text-xs font-bold text-slate-100">Pronto</h4>
                  </div>

                  {isDestConfigured(activeDest) ? (
                    <div className="rounded-lg bg-sky-950/35 border border-sky-500/45 px-3 py-2.5 text-xs text-sky-200 font-medium">
                      Pronto para a live: {activeDest.name} ·{' '}
                      {PLATFORM_LABELS[activeDest.platform]} ·{' '}
                      {activeDest.targetFormat === 'horizontal'
                        ? 'horizontal 16:9'
                        : 'vertical 9:16'}{' '}
                      · {activeDest.bitrateKbps} kbps.
                    </div>
                  ) : (
                    <div className="rounded-lg bg-amber-950/30 border border-amber-500/40 px-3 py-2.5 text-xs text-amber-200">
                      Falta configurar: informe a URL WebRTC WHIP (https://...) para liberar {activeDest.name}.
                    </div>
                  )}

                  {testResult && (
                    <div
                      className={`rounded-lg px-3 py-2 text-[11px] font-mono border ${
                        testResult.ok
                          ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                          : 'bg-rose-950/40 border-rose-500/40 text-rose-300'
                      }`}
                    >
                      {testResult.message}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={handleTestDestination}
                      className="px-3.5 py-2 rounded-lg bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                    >
                      <Check className="w-3.5 h-3.5 text-sky-400" />
                      <span>Testar destino</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSaveDestination}
                      className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
                    >
                      {saveFeedback && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                      <span>{saveFeedback ? 'Salvo' : 'Salvar'}</span>
                    </button>
                  </div>
                </section>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-12 space-y-3">
                <p className="text-xs text-slate-400">
                  Nenhum destino cadastrado ainda.
                </p>
                <button
                  type="button"
                  onClick={() => onAddDestination('custom_whip')}
                  className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar destino</span>
                </button>
              </div>
            )}
          </main>
        </div>
      ) : (
        /* Full Encoders, Telemetry, Bitrate Presets, Failover & ISO Workspace */
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 bg-[#0b0e14]">
          {/* Telemetry Cards Grid */}
          <div className="grid grid-cols-2 @[520px]:grid-cols-4 gap-3">
            <div className="bg-[#0e1219] p-3 rounded-xl border border-neutral-800/80 font-mono">
              <span className="text-[10px] text-slate-500 uppercase block">
                Taxa Medida (WebRTC + REC)
              </span>
              <div className="text-lg font-bold text-slate-100 mt-1 tabular-nums">
                {metrics.currentBitrateKbps}{' '}
                <span className="text-xs text-slate-500 font-normal">kbps</span>
              </div>
              <span className="text-[10px] text-emerald-400 mt-0.5 block">
                {activeCount > 0
                  ? `${activeCount} WHIP ativo(s)`
                  : recordingH.isRecording || recordingV.isRecording
                  ? 'MediaRecorder WebM ativo'
                  : 'Aguardando stream/gravação'}
              </span>
            </div>

            <div className="bg-[#0e1219] p-3 rounded-xl border border-neutral-800/80 font-mono">
              <span className="text-[10px] text-slate-500 uppercase block">
                Taxa de Quadros
              </span>
              <div className="text-lg font-bold text-sky-300 mt-1 tabular-nums">
                {metrics.fps}{' '}
                <span className="text-xs text-slate-500 font-normal">
                  / {metrics.targetFps} FPS
                </span>
              </div>
              <span className="text-[10px] text-slate-500 mt-0.5 block">
                {metrics.droppedFrames} quadros perdidos
              </span>
            </div>

            <div className="bg-[#0e1219] p-3 rounded-xl border border-neutral-800/80 font-mono">
              <span className="text-[10px] text-slate-500 uppercase block">
                Pipeline WebGL / Shader
              </span>
              <div className="text-lg font-bold text-slate-100 mt-1 tabular-nums">
                {metrics.gpuUsagePct}%{' '}
                <span className="text-xs text-slate-500 font-normal">carga</span>
              </div>
              <span className="text-[10px] text-sky-400 mt-0.5 block">
                Correção de cor em tempo real
              </span>
            </div>

            <div className="bg-[#0e1219] p-3 rounded-xl border border-neutral-800/80 font-mono">
              <span className="text-[10px] text-slate-500 uppercase block">
                JS Heap / Frame
              </span>
              <div className="text-lg font-bold text-slate-100 mt-1 tabular-nums">
                {metrics.memoryUsageMb > 0 ? (
                  <>
                    {metrics.memoryUsageMb}{' '}
                    <span className="text-xs text-slate-500 font-normal">MB</span>
                  </>
                ) : (
                  <span className="text-sm text-slate-400">N/D</span>
                )}
              </div>
              <span className="text-[10px] text-slate-500 mt-0.5 block">
                Frame {metrics.cpuUsagePct}% · {metrics.renderLatencyMs} ms/frame
              </span>
            </div>
          </div>

          {/* Global Bitrate Preset Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0e1219] px-3.5 py-2.5 rounded-xl border border-neutral-800/80">
            <div className="flex items-center gap-2 min-w-0">
              <Gauge className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="text-xs font-semibold text-slate-200 uppercase tracking-wider whitespace-nowrap">
                Predefinição Global de Bitrate
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#151b26] border border-neutral-800 text-slate-400 whitespace-nowrap">
                {streamingDestinations.length > 0
                  ? `${streamingDestinations.length} ao vivo`
                  : `Todos (${destinations.length})`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {appliedPresetNotice && (
                <span className="flex items-center gap-1 text-[11px] font-mono text-emerald-400 mr-1">
                  <Check className="w-3 h-3 shrink-0" />
                  <span>{appliedPresetNotice}</span>
                </span>
              )}

              <div className="flex items-center gap-1 bg-[#080a0f] p-1 rounded-lg border border-neutral-800">
                {QUALITY_PRESETS.map((preset) => {
                  const isActive = activeGlobalPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={destinations.length === 0}
                      onClick={() => {
                        onApplyBitratePreset(preset.bitrateKbps);
                        setAppliedPresetNotice(
                          `${preset.label} (${preset.bitrateKbps} kbps) aplicado`
                        );
                      }}
                      title={preset.subtitle}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-40 ${
                        isActive
                          ? 'bg-sky-600/25 border border-sky-500/60 text-sky-300'
                          : 'border border-transparent text-slate-300 hover:text-white hover:bg-[#151b26]'
                      }`}
                    >
                      <span>{preset.label}</span>
                      <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                        {preset.bitrateKbps}k
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Simultaneous Platform Slots */}
          <section className="bg-[#0e1219] p-3.5 rounded-xl border border-neutral-800/80 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-3.5 h-3.5 text-sky-400" />
                <span className="text-xs font-bold text-slate-100 uppercase tracking-wider">
                  Capacidade Multistream Simultânea ({activeCount} / {maxSimultaneousStreams})
                </span>
              </div>
              {activeCount > 0 && (
                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                  Saída combinada:{' '}
                  <strong className="text-sky-300">{totalActiveTargetBitrate} kbps</strong>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 @[460px]:grid-cols-3 gap-2">
              {Array.from({ length: maxSimultaneousStreams }).map((_, slotIdx) => {
                const slotDest = streamingDestinations[slotIdx] || null;
                return (
                  <div
                    key={slotIdx}
                    className={`px-2.5 py-2 rounded-lg border text-[11px] font-mono flex items-center justify-between gap-1.5 ${
                      slotDest
                        ? 'bg-rose-950/30 border-rose-500/50 text-slate-100'
                        : 'bg-[#080a0f] border-neutral-800/80 text-slate-500'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          slotDest ? 'bg-rose-500 animate-pulse' : 'bg-slate-700'
                        }`}
                      />
                      <span className="truncate">
                        {slotDest ? slotDest.name : `Slot ${slotIdx + 1} livre`}
                      </span>
                    </div>
                    {slotDest && (
                      <span className="text-[10px] text-rose-300 tabular-nums shrink-0">
                        {slotDest.bitrateKbps}k
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Failover Automático & Backup WHIP */}
          <section className="bg-[#0e1219] p-3.5 rounded-xl border border-neutral-800/80 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {failoverConfig.enabled ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-slate-500" />
                )}
                <span className="text-xs font-bold text-slate-100 uppercase tracking-wider">
                  Failover Automático &amp; Backup WHIP
                </span>
              </div>

              <button
                type="button"
                onClick={() =>
                  onUpdateFailoverConfig({
                    ...failoverConfig,
                    enabled: !failoverConfig.enabled,
                  })
                }
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                  failoverConfig.enabled
                    ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300'
                    : 'bg-[#151b26] border-neutral-700 text-slate-400'
                }`}
              >
                {failoverConfig.enabled ? 'Failover Ligado' : 'Ativar Failover'}
              </button>
            </div>

            {activeDest && (
              <div className="grid grid-cols-1 @[480px]:grid-cols-[150px_1fr] items-center gap-2">
                <label className="text-[11px] text-slate-400 flex items-center gap-1.5">
                  <Server className="w-3 h-3 text-sky-400" />
                  <span>Backup ({activeDest.name})</span>
                </label>
                <input
                  type="text"
                  value={activeDest.backupServerUrl || ''}
                  onChange={(e) =>
                    handleFieldUpdate({ backupServerUrl: e.target.value })
                  }
                  placeholder="https://backup-whip.com/whip"
                  className="w-full bg-[#080a0f] border border-neutral-800 focus:border-sky-500 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-200 outline-none"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono bg-[#080a0f] px-3 py-2 rounded-lg border border-neutral-800/80">
              <label className="flex items-center gap-1.5 text-slate-400">
                <span>Tentativas:</span>
                <select
                  value={failoverConfig.maxReconnectAttempts}
                  onChange={(e) =>
                    onUpdateFailoverConfig({
                      ...failoverConfig,
                      maxReconnectAttempts: Number(e.target.value),
                    })
                  }
                  className="bg-[#0e1219] border border-neutral-800 rounded px-1.5 py-0.5 text-slate-200 outline-none"
                >
                  <option value={1}>1 tentativa</option>
                  <option value={2}>2 tentativas</option>
                  <option value={3}>3 tentativas</option>
                  <option value={5}>5 tentativas</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-slate-400">
                <span>Intervalo:</span>
                <select
                  value={failoverConfig.reconnectIntervalSec}
                  onChange={(e) =>
                    onUpdateFailoverConfig({
                      ...failoverConfig,
                      reconnectIntervalSec: Number(e.target.value),
                    })
                  }
                  className="bg-[#0e1219] border border-neutral-800 rounded px-1.5 py-0.5 text-slate-200 outline-none"
                >
                  <option value={2}>2s</option>
                  <option value={3}>3s</option>
                  <option value={5}>5s</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={failoverConfig.autoSwitchToBackup}
                  onChange={(e) =>
                    onUpdateFailoverConfig({
                      ...failoverConfig,
                      autoSwitchToBackup: e.target.checked,
                    })
                  }
                  className="accent-sky-500 rounded"
                />
                <span>Alternar p/ Backup WHIP automaticamente</span>
              </label>

              {activeDest?.isStreaming &&
                failoverConfig.enabled &&
                activeDest.activeServerRole === 'backup' && (
                  <div className="ml-auto flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onRestorePrimaryServer(activeDest.id)}
                      className="px-2 py-1 rounded bg-sky-950/70 border border-sky-500/50 text-sky-300 text-[11px]"
                    >
                      Voltar Primário
                    </button>
                  </div>
                )}
            </div>

            {failoverEvents.length > 0 && (
              <div className="bg-[#080a0f] border border-neutral-800/80 rounded-lg p-2 space-y-1">
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 px-1">
                  <span>REGISTRO DE FAILOVER ({failoverEvents.length})</span>
                  <button
                    type="button"
                    onClick={onClearFailoverEvents}
                    className="text-slate-400 hover:text-slate-200 underline"
                  >
                    Limpar
                  </button>
                </div>
                <div className="max-h-24 overflow-y-auto space-y-1">
                  {failoverEvents.slice(0, 5).map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-2 text-[11px] font-mono px-1.5 py-1 rounded bg-[#0e1219]/80"
                    >
                      <span className="text-slate-200 truncate">{ev.message}</span>
                      <span className="text-[10px] text-slate-500 shrink-0 tabular-nums">
                        {ev.timestamp}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Local Independent Recording (ISO) */}
          <section className="bg-[#0e1219] p-3.5 rounded-xl border border-neutral-800/80 space-y-2.5">
            <div className="flex items-center gap-2">
              <Disc className="w-3.5 h-3.5 text-rose-400" />
              <h4 className="text-xs font-bold text-slate-100 uppercase tracking-wider">
                Gravação Local Independente (ISO)
              </h4>
            </div>

            <div className="grid grid-cols-1 @[520px]:grid-cols-2 gap-3">
              <div className="bg-[#080a0f] p-3 rounded-lg border border-neutral-800 flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-100">
                      Gravação Master 16:9
                    </span>
                    {recordingH.isRecording && (
                      <span className="text-[10px] bg-rose-950 text-rose-300 border border-rose-500/40 px-1.5 py-0.5 rounded font-mono font-bold">
                        GRAV
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-mono text-slate-400 mt-1">
                    {recordingH.isRecording
                      ? `${formatDuration(recordingH.durationSeconds)} · ${formatBytes(
                          recordingH.fileSizeBytes
                        )}`
                      : '1920 × 1080 @ 60fps · 6000 kbps'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onToggleRecordH}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                    recordingH.isRecording
                      ? 'bg-rose-600 hover:bg-rose-500 text-white border-rose-500'
                      : 'bg-[#151b26] hover:bg-slate-800 text-slate-200 border-neutral-700/80'
                  }`}
                >
                  {recordingH.isRecording ? 'Parar 16:9' : 'Iniciar 16:9'}
                </button>
              </div>

              <div className="bg-[#080a0f] p-3 rounded-lg border border-neutral-800 flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-100">
                      Gravação Vertical 9:16
                    </span>
                    {recordingV.isRecording && (
                      <span className="text-[10px] bg-rose-950 text-rose-300 border border-rose-500/40 px-1.5 py-0.5 rounded font-mono font-bold">
                        GRAV
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-mono text-slate-400 mt-1">
                    {recordingV.isRecording
                      ? `${formatDuration(recordingV.durationSeconds)} · ${formatBytes(
                          recordingV.fileSizeBytes
                        )}`
                      : '1080 × 1920 @ 60fps · 4500 kbps'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onToggleRecordV}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                    recordingV.isRecording
                      ? 'bg-rose-600 hover:bg-rose-500 text-white border-rose-500'
                      : 'bg-[#151b26] hover:bg-slate-800 text-slate-200 border-neutral-700/80'
                  }`}
                >
                  {recordingV.isRecording ? 'Parar 9:16' : 'Iniciar 9:16'}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
