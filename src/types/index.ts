/**
 * Kontrast Live Studio - Core Type Definitions
 * Professional Broadcasting & Multistream Architecture
 */

export type AspectRatioFormat = 'horizontal' | 'vertical'; // 16:9 (1920x1080) | 9:16 (1080x1920)

export type SourceType =
  | 'camera'
  | 'screen'
  | 'window'
  | 'ndi'
  | 'powerpoint'
  | 'media_video'
  | 'video_playlist'
  | 'media_audio'
  | 'audio_input'
  | 'image'
  | 'photos'
  | 'image_sequence'
  | 'stream_srt'
  | 'video_call'
  | 'meeting_app'
  | 'rtmp_feed'
  | 'text'
  | 'browser'
  | 'color_bars'
  | 'virtual_set'
  | 'telestrator'
  | 'mix'
  | 'instant_replay'
  | 'video_delay'
  | 'aux_output'
  | 'timer'
  | 'lower_third';

export type TransformAlignment =
  | 'top_left'
  | 'top_center'
  | 'top_right'
  | 'center_left'
  | 'center'
  | 'center_right'
  | 'bottom_left'
  | 'bottom_center'
  | 'bottom_right';

export type BoundingBoxType =
  | 'none'
  | 'stretch'
  | 'scale_inner'
  | 'scale_outer'
  | 'scale_width'
  | 'scale_height'
  | 'max_size';

export interface SourceTransform {
  x: number; // pixels
  y: number;
  width: number;
  height: number;
  rotation: number; // degrees
  scaleX: number;
  scaleY: number;
  cropTop: number;
  cropBottom: number;
  cropLeft: number;
  cropRight: number;
  opacity: number; // 0 to 1
  zIndex: number;
  locked: boolean;
  visible: boolean;
  alignment?: TransformAlignment;
  boundsType?: BoundingBoxType;
  boundsAlignment?: TransformAlignment;
  boundsWidth?: number;
  boundsHeight?: number;
  cropToBounds?: boolean;
}

export interface ColorWheelVal {
  r: number; // -1 to 1 offset
  g: number;
  b: number;
  luma: number; // -1 to 1 luminance offset
}

export interface ColorGradingSettings {
  enabled: boolean;
  // Basic
  exposure: number; // -2.0 to 2.0
  contrast: number; // -50 to 50
  saturation: number; // -100 to 100
  brightness: number; // -50 to 50
  temperature: number; // -100 (cool/blue) to 100 (warm/amber)
  tint: number; // -100 (green) to 100 (magenta)
  highlights: number; // -100 to 100
  shadows: number; // -100 to 100
  hue: number; // 0 to 360

  // 3-Way Color Wheels
  lift: ColorWheelVal; // Shadows
  gamma: ColorWheelVal; // Midtones
  gain: ColorWheelVal; // Highlights

  // 3D LUT
  lutEnabled: boolean;
  lutId: string;
  lutName: string;
  lutIntensity: number; // 0 to 1
}

export interface VisualFiltersSettings {
  // Chroma Key
  chromaKeyEnabled: boolean;
  chromaKeyColor: string; // '#00FF00' or '#0000FF'
  chromaSimilarity: number; // 0 to 100
  chromaSmoothness: number; // 0 to 100
  chromaSpillReduction: number; // 0 to 100

  // Blur
  blurEnabled: boolean;
  blurRadius: number; // 0 to 20

  // Sharpen
  sharpenEnabled: boolean;
  sharpenAmount: number; // 0 to 100

  // Corner Mask
  cornerRadius: number; // 0 to 100px
}

export interface PowerPointSlide {
  id: string;
  index: number;
  title: string;
  bullets: string[];
  notes?: string;
  imageUrls?: string[];
  bgColor?: string;
  accentColor?: string;
  fullSlideImageUrl?: string;
}

export interface PowerPointDeckConfig {
  fileName: string;
  slides: PowerPointSlide[];
  currentSlideIndex: number;
  autoAdvanceSec: number; // 0 = manual
  isAutoPlaying: boolean;
  aspectFit: 'contain' | 'fill';
}

export interface MediaSourceConfig {
  fileName: string;
  mimeType: string;
  aspectFit: 'contain' | 'fill';
  loop: boolean;
  isPlaying: boolean;
  durationSec?: number;
  inPointSec?: number;
  outPointSec?: number;
}

export interface StudioSource {
  id: string;
  name: string;
  type: SourceType;
  inputTypeId?: string;
  // Independent transforms for horizontal (16:9) and vertical (9:16)
  horizontalTransform: SourceTransform;
  verticalTransform: SourceTransform;
  
  // Color & Filters per source
  colorGrading: ColorGradingSettings;
  filters: VisualFiltersSettings;

  // Media data
  mediaUrl?: string;
  mediaElement?: HTMLVideoElement | HTMLImageElement | null;
  mediaStream?: MediaStream | null;
  mediaConfig?: MediaSourceConfig;
  textContent?: string;
  textStyle?: {
    fontSize: number;
    color: string;
    bgColor: string;
    fontFamily: string;
    bold: boolean;
    align: 'left' | 'center' | 'right';
    opacity?: number;
    bgOpacity?: number;
    verticalAlign?: 'top' | 'middle' | 'bottom';
    antiAliasing?: boolean;
    transformCase?: 'none' | 'uppercase' | 'lowercase' | 'capitalize';
    verticalText?: boolean;
    gradient?: boolean;
    outline?: boolean;
    chatMode?: boolean;
    customDimensions?: boolean;
  };
  browserUrl?: string;
  browserConfig?: {
    isLocalFile: boolean;
    width: number;
    height: number;
    controlAudio: boolean;
    customFpsEnabled: boolean;
    customFps: number;
    customCss: string;
    disableWhenInvisible: boolean;
    refreshOnActive: boolean;
    pagePermissions: string;
  };
  colorPattern?: 'smpte' | 'ebu' | 'gradient' | 'solid';
  solidColor?: string;
  playlistItems?: { id: string; name: string; url: string; durationSec?: number }[];
  streamConfig?: {
    protocol: 'SRT' | 'RTSP' | 'HLS' | 'RTMP';
    url: string;
    latencyMs?: number;
    streamKey?: string;
  };
  callConfig?: {
    platform: 'WebRTC' | 'Zoom' | 'Microsoft Teams' | 'Google Meet' | 'SMIX Call' | 'Outro SMIX' | 'Chamada no Navegador';
    roomName: string;
    guestName?: string;
    inviteUrl?: string;
    invitePin?: string;
    quality?: string;
    sendFeed?: string;
    audioFeed?: string;
    tallyNotify?: boolean;
    guestVideoMode?: string;
  };
  youtubeConfig?: {
    url: string;
    loop: boolean;
    speed: string;
    subtitles: boolean;
    subtitleLang: string;
    isPlaylist?: boolean;
  };
  scoreboardConfig?: {
    layout: 'compact_bar' | 'large_scoreboard' | 'clock_only';
  };
  droneConfig?: {
    equipment: string;
  };
  reporterConfig?: {
    link: string;
    pin: string;
    remoteAccessEnabled: boolean;
  };
  animatedTitleConfig?: {
    template: string;
    theme: string;
  };
  liveCaptionConfig?: {
    language: string;
    style: string;
    position: string;
  };
  telestratorBackground?: 'program' | 'preview' | 'none';
  mediaExtraConfig?: {
    isLocalFile?: boolean;
    restartOnActive?: boolean;
    hwDecode?: boolean;
    hideOnEnd?: boolean;
    closeWhenInactive?: boolean;
    speedPct?: number;
    yuvRange?: string;
    linearAlpha?: boolean;
    ffmpegOptions?: string;
    fadeInMs?: number;
    fadeOutMs?: number;
    crossfadeMs?: number;
    shuffle?: boolean;
    repeatCurrent?: boolean;
    transition?: string;
    slideDurationMs?: number;
    transitionSpeedMs?: number;
    visibilityBehavior?: string;
    presentationMode?: string;
    playbackMode?: string;
    hideAtEnd?: boolean;
    aspectSize?: string;
  };
  audioCaptureConfig?: {
    mode: 'mic' | 'asio' | 'aes67' | 'desktop' | 'app' | 'virtual_cable';
    deviceId?: string;
    deviceLabel?: string;
    useDeviceTimestamp?: boolean;
    networkAdapter?: string;
    aes67Sdp?: string;
    aes67BufferMs?: number;
    appScope?: 'single_app' | 'all_except_smix';
    targetApp?: string;
  };
  captureConfig?: {
    method?: string;
    displayLabel?: string;
    matchPriority?: string;
    captureCursor?: boolean;
    captureAudioBeta?: boolean;
    multiAdapterCompat?: boolean;
    ignoreBorders?: boolean;
    forceSdr?: boolean;
    deviceId?: string;
    deviceLabel?: string;
    resolutionMode?: string;
    resolution?: string;
    fps?: string;
    videoFormat?: string;
    colorSpace?: string;
    colorRange?: string;
    buffering?: string;
    flipVertical?: boolean;
    applyRotation?: boolean;
    hwDecode?: boolean;
    audioOutputMode?: string;
    useCustomAudioDevice?: boolean;
    customAudioDevice?: string;
  };
  delayMs?: number;
  auxTarget?: string;

  // PowerPoint Presentation Deck configuration
  powerpointConfig?: PowerPointDeckConfig;

  // NDI (Network Device Interface) configuration
  ndiConfig?: {
    sourceName: string;
    ipAddress?: string;
    bandwidth: 'highest' | 'lowest' | 'audio_only';
    colorSpace: 'UYVY' | 'RGBA' | 'P216';
    latencyMs: number;
    frameRate: number;
    tallyProgram: boolean;
    tallyPreview: boolean;
  };

  // Audio link
  audioChannelId?: string;
}

export interface StudioScene {
  id: string;
  name: string;
  sources: StudioSource[];
  thumbnailUrl?: string;
}

export type AudioEffectType =
  | 'high_pass'
  | 'parametric_eq'
  | 'de_esser'
  | 'compressor'
  | 'noise_gate'
  | 'limiter';

export interface AudioEffectSlot {
  id: string;
  type: AudioEffectType;
  name: string;
  enabled: boolean;
  params: Record<string, number>;
}

export interface ParametricEqBands {
  lowFreq: number; // 40 to 300 Hz
  lowGain: number; // -12 to +12 dB
  midFreq: number; // 300 to 4000 Hz
  midGain: number; // -12 to +12 dB
  midQ: number; // 0.3 to 6.0
  highFreq: number; // 3000 to 16000 Hz
  highGain: number; // -12 to +12 dB
}

export interface AudioDspFilters {
  eqEnabled: boolean;
  eqLow: number; // -12dB to +12dB (100Hz Lowshelf)
  eqMid: number; // -12dB to +12dB (1kHz Peaking)
  eqHigh: number; // -12dB to +12dB (8kHz Highshelf)
  parametricBands?: ParametricEqBands;
  compressorEnabled: boolean;
  compressorThreshold: number; // -60dB to 0dB
  compressorRatio: number; // 1 to 20
  noiseGateEnabled: boolean;
  noiseGateThreshold: number; // -70dB to -10dB
  noiseGateAttackMs?: number; // 1 to 100 ms
  noiseGateReleaseMs?: number; // 20 to 1000 ms
  deEsserEnabled?: boolean;
  deEsserFrequency?: number; // 4000 to 10000 Hz
  deEsserThreshold?: number; // -48 to 0 dBFS
  deEsserReduction?: number; // 0 to 12 dB
  highPassEnabled?: boolean;
  highPassFreq?: number; // 40 to 250 Hz
  limiterEnabled?: boolean;
  limiterCeiling?: number; // -6 to 0 dBFS
  effectsChain?: AudioEffectSlot[];
  activeChainPreset?: string;
}

export interface AudioChannel {
  id: string;
  name: string;
  type: 'mic' | 'desktop' | 'app' | 'media' | 'ndi' | 'master_h' | 'master_v';
  volume: number; // 0.0 to 2.0 (+6dB gain)
  volumeDb: number; // -60 to +6 dB
  muted: boolean;
  solo: boolean;
  pan: number; // -1 (left) to 1 (right)
  monitorMode: 'off' | 'monitor_only' | 'monitor_and_output';
  peakLevel: number; // 0 to 1
  rmsLevel: number; // 0 to 1
  isClipping: boolean;
  waveformSamples?: number[]; // Normalized -1..1 samples from audioMixer meter loop
  spectrumBands?: number[]; // Normalized 0..1 FFT frequency spectrum bands (log-spaced)
  compressorReductionDb?: number; // Live gain reduction in dB (<= 0)
  noiseGateOpen?: boolean; // Live gate open/closed state
  autoNormalize?: boolean; // Auto-adjust gain to target -3dB peak level
  isProgramActive?: boolean; // True only when a source using this channel is live on PGM
  dspFilters?: AudioDspFilters;
}

export interface LowerThirdItem {
  id: string;
  name: string;
  title: string;
  subtitle: string;
  role: string;
  company: string;
  logoUrl?: string;
  template: 'broadcast_news' | 'clean_minimal' | 'tech_keynote' | 'corporate' | 'esports';
  primaryColor: string;
  secondaryColor: string;
  textColor: string;
  isActive: boolean; // On-Air
  autoHideSeconds: number; // 0 = manual
  activeTimeRemaining?: number;
}

export interface StudioTimerConfig {
  type: 'clock' | 'stopwatch' | 'countdown';
  format: '12h' | '24h' | 'mmss' | 'hhmmss';
  title: string;
  countdownMinutes: number;
  countdownSeconds: number;
  currentValueSeconds: number;
  isRunning: boolean;
  showMilliseconds: boolean;
  textColor: string;
  bgColor: string;
}

export interface TelestratorTool {
  type: 'pen' | 'highlighter' | 'arrow' | 'line' | 'rect' | 'circle' | 'eraser';
  color: string;
  strokeWidth: number;
  opacity: number;
}

export interface TelestratorDrawing {
  id: string;
  tool: TelestratorTool['type'];
  points: { x: number; y: number }[];
  color: string;
  strokeWidth: number;
  opacity: number;
}

export interface ChatComment {
  id: string;
  platform: 'youtube' | 'facebook' | 'twitch' | 'tiktok';
  user: string;
  avatar: string;
  message: string;
  timestamp: string;
  isSuperChat?: boolean;
  superChatAmount?: string;
  isHighlighted: boolean; // Rendered on stream
}

export interface SportsScoreboard {
  enabled: boolean;
  sport: 'soccer' | 'basketball' | 'esports' | 'generic';
  teamA: {
    name: string;
    shortName: string;
    score: number;
    color: string;
    fouls?: number;
  };
  teamB: {
    name: string;
    shortName: string;
    score: number;
    color: string;
    fouls?: number;
  };
  period: string; // '1ST HALF', '2ND HALF', 'Q1', 'Q2', 'MAP 1', etc.
  matchMinutes: number;
  matchSeconds: number;
  isClockRunning: boolean;
  style: 'champions_broadcast' | 'clean_bar' | 'esports_hud';
}

export interface NewsTickerConfig {
  enabled: boolean;
  badgeText: string; // 'ÚLTIMA HORA' / 'BREAKING NEWS' / 'AO VIVO'
  badgeColor: string;
  items: string[];
  speed: number;
  textColor: string;
  bgColor: string;
}

export interface ReplayState {
  isActive: boolean;
  speed: 0.5 | 0.75 | 1.0;
  label: string; // 'REPLAY' | 'CÂMARA LENTA'
}

export const MAX_SIMULTANEOUS_MULTISTREAM = 3;

export interface StreamDestination {
  id: string;
  name: string;
  platform: 'custom_whip' | 'youtube' | 'facebook' | 'twitch' | 'tiktok' | 'instagram' | 'custom_rtmp' | 'custom_srt';
  targetFormat: 'horizontal' | 'vertical';
  serverUrl: string;
  backupServerUrl?: string;
  streamKey: string;
  bitrateKbps: number; // e.g. 6000 kbps for 1080p, 4500 for vertical
  audioBitrateKbps?: number; // e.g. 160 kbps
  audioMixBus?: 'master' | 'bus_a' | 'bus_b';
  fps: number; // 30 or 60
  encoder: 'vp9_webrtc' | 'h264_webrtc' | 'vp8_webrtc' | 'av1_webrtc' | 'nvenc_h264' | 'qsv_h264' | 'amf_h264' | 'x264_software';
  includeInGlobalStream?: boolean;
  isConfigured?: boolean;
  isStreaming: boolean;
  streamDurationSeconds: number;
  bytesSent: number;
  failoverEnabled?: boolean;
  connectionState?: 'standby' | 'connected' | 'dropped' | 'reconnecting' | 'backup_active';
  activeServerRole?: 'primary' | 'backup';
  reconnectAttempts?: number;
  lastFailoverAt?: number | null;
}

export interface FailoverConfig {
  enabled: boolean;
  maxReconnectAttempts: number;
  reconnectIntervalSec: number;
  autoSwitchToBackup: boolean;
}

export interface FailoverEvent {
  id: string;
  destinationId: string;
  destinationName: string;
  type:
    | 'drop_detected'
    | 'reconnecting'
    | 'reconnected_primary'
    | 'switched_backup'
    | 'manual_restore';
  message: string;
  timestamp: string;
}

export interface RecordingDestination {
  format: AspectRatioFormat;
  isRecording: boolean;
  durationSeconds: number;
  fileSizeBytes: number;
  resolution: string;
  container: 'mp4' | 'mkv' | 'webm';
}

export interface PerformanceMetrics {
  fps: number;
  targetFps: number;
  cpuUsagePct: number;
  gpuUsagePct: number;
  memoryUsageMb: number;
  droppedFrames: number;
  totalFrames: number;
  renderLatencyMs: number;
  audioLatencyMs: number;
  currentBitrateKbps: number;
  targetBitrateKbps: number;
  networkLatencyMs: number;
  baselineNetworkLatencyMs: number;
}

export interface TelemetrySample {
  timestamp: number;
  fps: number;
  cpuUsagePct: number;
  gpuUsagePct: number;
  renderLatencyMs: number;
  bitrateKbps: number;
}

// Modular Dock System Types
export type DockId =
  | 'pvw_monitor'
  | 'switcher'
  | 'pgm_monitor'
  | 'vertical_monitor'
  | 'scenes'
  | 'sources'
  | 'inputs'
  | 'mixer'
  | 'master_meter'
  | 'color'
  | 'tools'
  | 'multistream';

export type DockZone = 'left' | 'center' | 'bottom' | 'right' | 'floating';
export type ZoneDirection = 'vertical' | 'horizontal';
export type ZoneDirections = Record<'left' | 'center' | 'bottom' | 'right', ZoneDirection>;

export interface DockConfig {
  id: DockId;
  title: string;
  iconName?: string;
  isOpen: boolean;
  isCollapsed: boolean;
  isFloating: boolean;
  zone: DockZone;
  order?: number;
  flexWeight?: number;
  tabGroup?: string;
  floatingPos: { x: number; y: number; w: number; h: number };
  zIndex: number;
}

export interface ZoneSizes {
  leftWidth: number;
  rightWidth: number;
  bottomHeight: number;
}

export interface CustomDockPreset {
  id: string;
  name: string;
  docks: Record<DockId, DockConfig>;
  zoneSizes: ZoneSizes;
  zoneDirections?: ZoneDirections;
  createdAt: number;
}

export type WorkspacePreset =
  | 'standard'
  | 'live_inputs'
  | 'colorist'
  | 'audio_director'
  | 'vertical_first'
  | 'multistream'
  | 'all_docks'
  | 'custom';

// Transition Effects & Switcher Engine Types
export type TransitionType = 'cut' | 'fade' | 'slide' | 'wipe' | 'stinger' | 'zoom';
export type WipeDirection = 'horizontal' | 'vertical' | 'iris' | 'barn_door';
export type SlideDirection = 'left' | 'right' | 'up' | 'down';
export type StingerSourceMode = 'motion_graphic' | 'webcam_clip' | 'video_file';

export type OverlayBindingTarget =
  | { kind: 'lower_third'; id: string; label: string }
  | { kind: 'chat'; label: string }
  | { kind: 'scoreboard'; label: string }
  | { kind: 'ticker'; label: string }
  | { kind: 'replay'; label: string };

export interface OverlaySlotState {
  slot: 1 | 2 | 3 | 4;
  target: OverlayBindingTarget | null;
}

export interface CustomStingerAsset {
  id: string;
  name: string;
  dataUrl: string;
  durationMs: number;
  mimeType: string;
  createdAt: number;
  fps?: number;
  width?: number;
  height?: number;
}

export interface TransitionEffectConfig {
  type: TransitionType;
  durationMs: number;
  wipeDirection: WipeDirection;
  slideDirection: SlideDirection;
  stingerColor: string;
  stingerCutPointPct: number; // e.g. 50%
  stingerCutPointMode?: 'timecode' | 'frame' | 'percentage';
  stingerCutPointMs?: number;
  stingerCutPointFrame?: number;
  stingerFps?: number;
  stingerSourceMode?: StingerSourceMode;
  stingerCustomClip?: CustomStingerAsset | null;
  softEdge: number; // pixels, e.g. 20
  easing: 'linear' | 'easeInOut' | 'easeOut';
}

// Studio Automations (If-This-Then-That Engine)
export type AutomationTriggerType =
  | 'audio_above_threshold'
  | 'audio_below_threshold'
  | 'stream_started'
  | 'stream_stopped'
  | 'recording_started'
  | 'scene_activated';

export type AutomationActionType =
  | 'switch_scene'
  | 'toggle_audio_mute'
  | 'show_lower_third'
  | 'hide_lower_third'
  | 'start_recording'
  | 'stop_recording'
  | 'play_test_tone';

export interface StudioAutomationRule {
  id: string;
  name: string;
  enabled: boolean;
  triggerType: AutomationTriggerType;
  triggerChannelId?: string;
  triggerSceneId?: string;
  triggerThresholdDb?: number; // -60 to 0 dBFS
  cooldownMs: number;
  actionType: AutomationActionType;
  actionSceneId?: string;
  actionChannelId?: string;
  actionMuteState?: boolean;
  actionLowerThirdId?: string;
  lastTriggeredAt?: number;
  triggerCount?: number;
}

export interface AutomationExecutionLog {
  id: string;
  ruleId: string;
  ruleName: string;
  timestamp: string;
  summary: string;
}

export interface GuideMonitorFlags {
  show: boolean;
  actionSafe93: boolean;
  titleSafe90: boolean;
  centerCut43: boolean;
  customMargin: boolean;
  ruleOfThirds: boolean;
  centerCross: boolean;
  crop916: boolean;
  crop11: boolean;
  crop45: boolean;
}

export interface AudioBusRouteRow {
  master: boolean;
  a: boolean;
  b: boolean;
  c: boolean;
  d: boolean;
  e: boolean;
}

export interface StudioSettings {
  general: {
    language: 'pt-BR' | 'en-US' | 'es-ES';
    themeAccent: 'lime' | 'sky' | 'violet';
    confirmOnStreamStart: boolean;
    confirmOnStreamStop: boolean;
    confirmOnRecordStop: boolean;
    autoRecordOnStream: boolean;
    keepRecordingOnStreamStop: boolean;
    snappingEnabled: boolean;
    snapDistancePx: number;
    showSourceOutlines: boolean;
    autoSaveIntervalSec: number;
    alertsEnabled?: boolean;
    healthAlertNetwork?: boolean;
    healthAlertEncoder?: boolean;
    healthAlertSystem?: boolean;
    inputDoubleClickAction?: 'go_program' | 'send_preview' | 'edit_scene';
  };
  streamService: {
    platform: string;
    serverUrl: string;
    streamKey: string;
    multistreamSync: boolean;
    planTier: 'Kontrast Studio Pro' | 'Kontrast Free';
    hardwareAccelEnabled: boolean;
  };
  output: {
    mode: 'simple' | 'advanced';
    servicePreset: string;
    videoBitrateKbps: number;
    audioBitrateKbps: number;
    videoEncoder: 'vp9_webrtc' | 'h264_webrtc' | 'vp8_webrtc' | 'av1_webrtc' | 'nvenc_h264' | 'nvenc_hevc' | 'av1' | 'x264';
    encoderPreset: 'P1' | 'P3' | 'P5' | 'P6' | 'P7';
    customEncoderEnabled: boolean;
    rateControl: 'CBR' | 'VBR' | 'CQP';
    keyframeIntervalSec: number;
    encoderProfile: 'high' | 'main' | 'baseline';
    lookAhead: boolean;
    psychoVisualTuning: boolean;
    audioEncoder: 'aac' | 'opus' | 'pcm';
    recordingFormat: 'webm' | 'mp4' | 'mkv' | 'mov';
    recordingQuality: 'same_as_stream' | 'high_quality' | 'indistinguishable' | 'lossless';
    recordingFilenamePattern: string;
    replayBufferEnabled: boolean;
    replayBufferSeconds: number;
    recordingFolder?: string;
    powerLossSafe?: boolean;
    recordingQualityTier?: 'high' | 'smaller' | 'same_as_stream' | 'lossless' | 'custom';
    recordingAudioTracks?: {
      m: boolean;
      a: boolean;
      b: boolean;
      c: boolean;
      d: boolean;
      e: boolean;
    };
    transitionBarClockMode?: 'clock_and_counter' | 'counter_only' | 'hidden';
    warnOnRecordingFailure?: boolean;
    warnOnLowAudio?: boolean;
  };
  audio: {
    sampleRateHz: 44100 | 48000;
    channels: 'stereo' | 'mono' | 'surround_51';
    desktopDevice1: string;
    desktopDevice2: string;
    micDevice1: string;
    micDevice2: string;
    meterDecayRate: 'fast' | 'medium' | 'slow';
    peakMeterType: 'sample_peak' | 'true_peak';
    monitoringDevice: string;
    disableWindowsDucking: boolean;
    lowLatencyDsp: boolean;
    headphoneEnabled?: boolean;
    headphoneDevice?: string;
    headphoneVolume?: number;
    programVolume?: number;
    programMuted?: boolean;
    audioLatencyMode?: 'minimum' | 'low' | 'safe';
    busOutputs?: Record<
      'master' | 'busA' | 'busB' | 'busC' | 'busD' | 'busE',
      { device: string; volume: number }
    >;
    busesEnabled?: {
      busC: boolean;
      busD: boolean;
      busE: boolean;
    };
    busMatrix?: Record<'busA' | 'busB' | 'busC' | 'busD' | 'busE', AudioBusRouteRow>;
  };
  video: {
    baseResolutionH: '1920x1080' | '2560x1440' | '3840x2160' | '1280x720';
    outputResolutionH: '1920x1080' | '1600x900' | '1280x720' | '852x480';
    verticalResolution: '1080x1920' | '720x1280';
    downscaleFilter: 'bilinear' | 'bicubic' | 'lanczos';
    fps: 60 | 59.94 | 50 | 30 | 29.97 | 24;
    colorFormat: 'NV12' | 'I420' | 'RGBA';
    colorSpace: 'Rec.709' | 'Rec.601' | 'sRGB';
    colorRange: 'limited' | 'full';
  };
  hotkeys: {
    enableGlobalHotkeys: boolean;
    disableWhileTyping: boolean;
    bindings: Record<string, string>;
  };
  accessibility: {
    uiScale: 'compact' | 'standard' | 'comfortable';
    highContrastTally: boolean;
    reduceUiMotion: boolean;
    focusOutlines: boolean;
    tallyProgramColor: string;
    tallyPreviewColor: string;
    announceSceneChanges: boolean;
  };
  advanced: {
    processPriority: 'high' | 'above_normal' | 'normal';
    renderer: 'webgl2' | 'canvas2d';
    networkInterface: string;
    dynamicBitrate: boolean;
    lowLatencyNetworking: boolean;
    streamDelayEnabled: boolean;
    streamDelaySec: number;
    autoReconnectEnabled: boolean;
    reconnectDelaySec: number;
    maxReconnectAttempts: number;
    overwriteExistingRecording: boolean;
    preventSleepWhileStreaming: boolean;
    sendAnonymousDiagnostics?: boolean;
    browserHardwareAccel?: boolean;
  };
  remoteControl?: {
    lanControlEnabled: boolean;
    apiToken: string;
    allowedIpsNoToken: string;
  };
  remoteOperator?: {
    enabled: boolean;
    externalTunnelEnabled: boolean;
    externalTunnelUrl: string;
    accessMode: 'lan_and_tailscale' | 'lan_only' | 'https_tunnel';
    port: number;
    extraHosts: string;
    sendVideoToRemotes: boolean;
    remoteQuality: 'normal' | 'low' | 'high';
    remoteEncoder: 'auto' | 'nvenc' | 'cpu';
    usePublicStun: boolean;
    turnUrl: string;
    turnUser: string;
    turnPassword: string;
    lockRemotesViewOnly: boolean;
  };
  failover?: {
    role: 'standalone' | 'primary' | 'backup';
    peerHost: string;
    syncScenesAndTally: boolean;
  };
  ndi?: {
    receiverMode: 'native_recommended' | 'distroav_ndi6' | 'low_latency';
  };
  media?: {
    mediaFolder: string;
  };
  performance?: {
    inputThumbnailRate: '10fps' | '15fps' | '5fps' | 'paused';
    thumbnailsOnlyPvwPgm: boolean;
    pauseNetworkThumbnails: boolean;
    pauseCaptureThumbnails: boolean;
    pauseUnusedInputs: boolean;
    aiProcessingMode: 'auto' | 'gpu' | 'cpu';
  };
  guides?: {
    monitors: {
      program: GuideMonitorFlags;
      preview: GuideMonitorFlags;
      vertical: GuideMonitorFlags;
    };
    verticalAppOverlay: 'none' | 'reels_ig' | 'tiktok' | 'youtube_shorts';
    lineColor: 'white' | 'sky' | 'emerald' | 'amber' | 'rose';
    opacity: number;
    thickness: 1 | 2 | 3;
    customMarginPercent: number;
  };
}

export const DEFAULT_GUIDE_FLAGS: GuideMonitorFlags = {
  show: false,
  actionSafe93: true,
  titleSafe90: true,
  centerCut43: false,
  customMargin: false,
  ruleOfThirds: false,
  centerCross: false,
  crop916: false,
  crop11: false,
  crop45: false,
};

export const DEFAULT_STUDIO_SETTINGS: StudioSettings = {
  general: {
    language: 'pt-BR',
    themeAccent: 'lime',
    confirmOnStreamStart: false,
    confirmOnStreamStop: true,
    confirmOnRecordStop: true,
    autoRecordOnStream: false,
    keepRecordingOnStreamStop: true,
    snappingEnabled: true,
    snapDistancePx: 10,
    showSourceOutlines: true,
    autoSaveIntervalSec: 15,
    alertsEnabled: false,
    healthAlertNetwork: true,
    healthAlertEncoder: true,
    healthAlertSystem: true,
    inputDoubleClickAction: 'go_program',
  },
  streamService: {
    platform: 'WebRTC WHIP (Navegador)',
    serverUrl: '',
    streamKey: '',
    multistreamSync: true,
    planTier: 'Kontrast Studio Pro',
    hardwareAccelEnabled: true,
  },
  output: {
    mode: 'simple',
    servicePreset: 'WebRTC WHIP / Gravação Local WebM',
    videoBitrateKbps: 6000,
    audioBitrateKbps: 160,
    videoEncoder: 'vp9_webrtc',
    encoderPreset: 'P5',
    customEncoderEnabled: false,
    rateControl: 'CBR',
    keyframeIntervalSec: 2,
    encoderProfile: 'high',
    lookAhead: false,
    psychoVisualTuning: true,
    audioEncoder: 'opus',
    recordingFormat: 'webm',
    recordingQuality: 'same_as_stream',
    recordingFilenamePattern: 'Kontrast_%CCYY-%MM-%DD_%hh-%mm-%ss',
    replayBufferEnabled: false,
    replayBufferSeconds: 20,
    recordingFolder: 'Downloads do Navegador',
    powerLossSafe: true,
    recordingQualityTier: 'same_as_stream',
    recordingAudioTracks: {
      m: true,
      a: false,
      b: false,
      c: false,
      d: false,
      e: false,
    },
    transitionBarClockMode: 'clock_and_counter',
    warnOnRecordingFailure: true,
    warnOnLowAudio: true,
  },
  audio: {
    sampleRateHz: 48000,
    channels: 'stereo',
    desktopDevice1: 'Captura de Aba / Sistema (Web Audio)',
    desktopDevice2: 'Desativado',
    micDevice1: 'Microfone Padrão do Sistema',
    micDevice2: 'Desativado',
    meterDecayRate: 'fast',
    peakMeterType: 'true_peak',
    monitoringDevice: 'Padrão (Saída do Sistema)',
    disableWindowsDucking: true,
    lowLatencyDsp: true,
    headphoneEnabled: false,
    headphoneDevice: 'Padrão do Sistema',
    headphoneVolume: 100,
    programVolume: 100,
    programMuted: false,
    audioLatencyMode: 'low',
    busOutputs: {
      master: { device: 'Nenhuma saída física', volume: 100 },
      busA: { device: 'Nenhuma saída física', volume: 100 },
      busB: { device: 'Nenhuma saída física', volume: 100 },
      busC: { device: 'Nenhuma saída física', volume: 100 },
      busD: { device: 'Nenhuma saída física', volume: 100 },
      busE: { device: 'Nenhuma saída física', volume: 100 },
    },
    busesEnabled: {
      busC: true,
      busD: true,
      busE: true,
    },
    busMatrix: {
      busA: { master: false, a: false, b: false, c: false, d: false, e: false },
      busB: { master: false, a: false, b: false, c: false, d: false, e: false },
      busC: { master: false, a: false, b: false, c: false, d: false, e: false },
      busD: { master: false, a: false, b: false, c: false, d: false, e: false },
      busE: { master: false, a: false, b: false, c: false, d: false, e: false },
    },
  },
  video: {
    baseResolutionH: '1920x1080',
    outputResolutionH: '1920x1080',
    verticalResolution: '1080x1920',
    downscaleFilter: 'lanczos',
    fps: 30,
    colorFormat: 'NV12',
    colorSpace: 'Rec.709',
    colorRange: 'limited',
  },
  hotkeys: {
    enableGlobalHotkeys: true,
    disableWhileTyping: true,
    bindings: {
      cut: 'Space',
      auto: 'Enter',
      transitions: 'T',
      muteMaster: 'M',
      lowerThird: 'L',
      colorGrading: 'C',
      streamToggle: 'Ctrl + S',
      recordToggle: 'Ctrl + R',
      undo: 'Ctrl + Z',
      redo: 'Ctrl + Shift + Z',
    },
  },
  accessibility: {
    uiScale: 'standard',
    highContrastTally: false,
    reduceUiMotion: false,
    focusOutlines: true,
    tallyProgramColor: '#f43f5e',
    tallyPreviewColor: '#10b981',
    announceSceneChanges: false,
  },
  advanced: {
    processPriority: 'above_normal',
    renderer: 'webgl2',
    networkInterface: 'Padrão (Automático)',
    dynamicBitrate: true,
    lowLatencyNetworking: true,
    streamDelayEnabled: false,
    streamDelaySec: 10,
    autoReconnectEnabled: true,
    reconnectDelaySec: 5,
    maxReconnectAttempts: 20,
    overwriteExistingRecording: false,
    preventSleepWhileStreaming: true,
    sendAnonymousDiagnostics: false,
    browserHardwareAccel: true,
  },
  remoteControl: {
    lanControlEnabled: false,
    apiToken: '',
    allowedIpsNoToken: '',
  },
  remoteOperator: {
    enabled: false,
    externalTunnelEnabled: false,
    externalTunnelUrl: '',
    accessMode: 'https_tunnel',
    port: 0,
    extraHosts: '',
    sendVideoToRemotes: true,
    remoteQuality: 'normal',
    remoteEncoder: 'auto',
    usePublicStun: false,
    turnUrl: '',
    turnUser: '',
    turnPassword: '',
    lockRemotesViewOnly: false,
  },
  failover: {
    role: 'standalone',
    peerHost: '',
    syncScenesAndTally: false,
  },
  ndi: {
    receiverMode: 'native_recommended',
  },
  media: {
    mediaFolder: 'Biblioteca Local (Navegador)',
  },
  performance: {
    inputThumbnailRate: '10fps',
    thumbnailsOnlyPvwPgm: false,
    pauseNetworkThumbnails: false,
    pauseCaptureThumbnails: false,
    pauseUnusedInputs: false,
    aiProcessingMode: 'auto',
  },
  guides: {
    monitors: {
      program: { ...DEFAULT_GUIDE_FLAGS },
      preview: { ...DEFAULT_GUIDE_FLAGS },
      vertical: { ...DEFAULT_GUIDE_FLAGS, actionSafe93: false, titleSafe90: false },
    },
    verticalAppOverlay: 'reels_ig',
    lineColor: 'white',
    opacity: 60,
    thickness: 1,
    customMarginPercent: 80,
  },
};

export interface StudioProfile {
  id: string;
  name: string;
  updatedAt: number;
  scenes: StudioScene[];
  activeSceneId: string;
  audioChannels: AudioChannel[];
  lowerThirds: LowerThirdItem[];
  destinations: StreamDestination[];
  transitionConfig: TransitionEffectConfig;
  studioSettings: StudioSettings;
  docks: Record<DockId, DockConfig>;
  zoneSizes: ZoneSizes;
  zoneDirections?: ZoneDirections;
}

export interface SavedSceneTemplate {
  id: string;
  name: string;
  savedAt: number;
  scene: StudioScene;
}

export type MonitorViewMode =
  | 'studio_all'
  | 'pvw_pgm'
  | 'both'
  | 'horizontal_only'
  | 'vertical_only';
