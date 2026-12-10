/**
 * Kontrast Live Studio - Broadcast Compositor Engine
 * Dual-pipeline simultaneous rendering for Horizontal (16:9) & Vertical (9:16)
 * Real-time color grading, filters, lower thirds, telestrator, and recording
 */

import {
  AspectRatioFormat,
  StudioScene,
  StudioSource,
  LowerThirdItem,
  TelestratorDrawing,
  ChatComment,
  RecordingDestination,
  TransitionEffectConfig,
  TransitionType,
  WipeDirection,
  SlideDirection,
  SportsScoreboard,
  NewsTickerConfig,
  ReplayState,
  SourceTransform,
  TransformAlignment,
} from '../types';
import { BUILT_IN_LUTS } from './lutPresets';
import { audioMixer } from './audioMixer';
import { gpuColorGrader, hasActiveColorGrading } from './gpuColorGrader';

export interface NdiSourceListenerStats {
  sourceId: string;
  sourceName: string;
  ipAddress: string;
  bandwidth: 'highest' | 'lowest' | 'audio_only';
  colorSpace: 'UYVY' | 'RGBA' | 'P216';
  receivedFps: number;
  bufferLatencyMs: number;
  packetsReceived: number;
  droppedPackets: number;
  bitrateMbps: number;
  isConnected: boolean;
  tallyProgram: boolean;
  tallyPreview: boolean;
  timecode: string;
}

export class BroadcastCompositor {
  private horizontalCanvas: HTMLCanvasElement | null = null;
  private verticalCanvas: HTMLCanvasElement | null = null;
  private previewCanvas: HTMLCanvasElement | null = null;
  private verticalPreviewCanvas: HTMLCanvasElement | null = null;
  private hCtx: CanvasRenderingContext2D | null = null;
  private vCtx: CanvasRenderingContext2D | null = null;
  private pCtx: CanvasRenderingContext2D | null = null;
  private vpCtx: CanvasRenderingContext2D | null = null;

  private animationFrameId: number | null = null;
  private lastFrameTimestamp = 0;
  private prevRafTimestamp = 0;
  private frameCount = 0;
  private currentFps = 60;
  private droppedFrames = 0;
  private totalFramesRendered = 0;
  private avgRenderTimeMs = 1.8;

  // Stream & Recording
  private hRecorder: MediaRecorder | null = null;
  private vRecorder: MediaRecorder | null = null;
  private hRecordedChunks: Blob[] = [];
  private vRecordedChunks: Blob[] = [];
  private hRecordingStartTime = 0;
  private vRecordingStartTime = 0;

  // Real capture streams, local media files & image assets cache
  private activeStreams: Map<string, MediaStream> = new Map();
  private videoElements: Map<string, HTMLVideoElement> = new Map();
  private mediaVideoElements: Map<string, HTMLVideoElement> = new Map();
  private mediaAudioElements: Map<string, HTMLAudioElement> = new Map();
  private mediaBounds: Map<
    string,
    { inPointSec?: number; outPointSec?: number; loop: boolean }
  > = new Map();
  private imageCache: Map<string, HTMLImageElement> = new Map();
  private suppressMediaAutoRegister = false;

  // NDI Source Listeners
  private ndiListeners: Map<
    string,
    {
      config: NonNullable<StudioSource['ndiConfig']>;
      stats: NdiSourceListenerStats;
      intervalId?: any;
    }
  > = new Map();

  // Internal test pattern generator time
  private testPatternPhase = 0;

  // Broadcast Overlays State
  private scoreboard: SportsScoreboard | null = null;
  private newsTicker: NewsTickerConfig | null = null;
  private tickerScrollOffset = 0;
  private replayState: ReplayState | null = null;

  public setScoreboard(sb: SportsScoreboard | null): void {
    this.scoreboard = sb;
  }

  public getScoreboard(): SportsScoreboard | null {
    return this.scoreboard;
  }

  public setNewsTicker(nt: NewsTickerConfig | null): void {
    this.newsTicker = nt;
  }

  public getNewsTicker(): NewsTickerConfig | null {
    return this.newsTicker;
  }

  public setReplayState(rs: ReplayState | null): void {
    this.replayState = rs;
  }

  public getReplayState(): ReplayState | null {
    return this.replayState;
  }

  // Fade To Black (FTB) State for PGM Outputs
  private isFadeToBlack = false;
  private fadeToBlackAlpha = 0;

  public setFadeToBlack(enabled: boolean): void {
    this.isFadeToBlack = enabled;
  }

  public getFadeToBlack(): boolean {
    return this.isFadeToBlack;
  }

  // Offscreen Transition Buffers (Scene A & Scene B)
  private hBufferA: HTMLCanvasElement | null = null;
  private hBufferB: HTMLCanvasElement | null = null;
  private hCtxA: CanvasRenderingContext2D | null = null;
  private hCtxB: CanvasRenderingContext2D | null = null;

  private vBufferA: HTMLCanvasElement | null = null;
  private vBufferB: HTMLCanvasElement | null = null;
  private vCtxA: CanvasRenderingContext2D | null = null;
  private vCtxB: CanvasRenderingContext2D | null = null;

  // Offscreen Presentation Back-Buffers (Double-Buffering for atomic swap)
  private hBackBuffer: HTMLCanvasElement | null = null;
  private hBackCtx: CanvasRenderingContext2D | null = null;
  private vBackBuffer: HTMLCanvasElement | null = null;
  private vBackCtx: CanvasRenderingContext2D | null = null;
  private pBackBuffer: HTMLCanvasElement | null = null;
  private pBackCtx: CanvasRenderingContext2D | null = null;
  private vpBackBuffer: HTMLCanvasElement | null = null;
  private vpBackCtx: CanvasRenderingContext2D | null = null;
  private sceneThumbCanvas: HTMLCanvasElement | null = null;
  private sceneThumbCtx: CanvasRenderingContext2D | null = null;

  // Active Scene Transition State
  private activeTransition: {
    fromScene: StudioScene;
    toScene: StudioScene;
    config: TransitionEffectConfig;
    startTime: number;
    durationMs: number;
    progress: number;
    isManualTBar: boolean;
    hasStartedInterpolation: boolean;
    onComplete?: () => void;
  } | null = null;

  // Holds the destination scene across the async React state flush at transition end
  private pendingSwitchedScene: {
    scene: StudioScene;
    fromSceneRef?: StudioScene | null;
    expiresAt: number;
  } | null = null;

  // Custom Webcam Stinger Asset Player
  private stingerVideoEl: HTMLVideoElement | null = null;
  private stingerVideoUrl: string | null = null;

  private createInitializedOffscreenCanvas(
    width: number,
    height: number
  ): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D | null } {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (ctx) {
      ctx.fillStyle = '#07090e';
      ctx.fillRect(0, 0, width, height);
    }
    return { canvas, ctx };
  }

  private ensureBuffers(): void {
    if (!this.hBufferA && typeof document !== 'undefined') {
      const hA = this.createInitializedOffscreenCanvas(1920, 1080);
      this.hBufferA = hA.canvas;
      this.hCtxA = hA.ctx;

      const hB = this.createInitializedOffscreenCanvas(1920, 1080);
      this.hBufferB = hB.canvas;
      this.hCtxB = hB.ctx;

      const vA = this.createInitializedOffscreenCanvas(1080, 1920);
      this.vBufferA = vA.canvas;
      this.vCtxA = vA.ctx;

      const vB = this.createInitializedOffscreenCanvas(1080, 1920);
      this.vBufferB = vB.canvas;
      this.vCtxB = vB.ctx;

      const hBack = this.createInitializedOffscreenCanvas(1920, 1080);
      this.hBackBuffer = hBack.canvas;
      this.hBackCtx = hBack.ctx;

      const vBack = this.createInitializedOffscreenCanvas(1080, 1920);
      this.vBackBuffer = vBack.canvas;
      this.vBackCtx = vBack.ctx;

      const pBack = this.createInitializedOffscreenCanvas(1920, 1080);
      this.pBackBuffer = pBack.canvas;
      this.pBackCtx = pBack.ctx;

      const vpBack = this.createInitializedOffscreenCanvas(1080, 1920);
      this.vpBackBuffer = vpBack.canvas;
      this.vpBackCtx = vpBack.ctx;
    }
  }

  private presentBuffer(
    backBuffer: HTMLCanvasElement,
    targetCtx: CanvasRenderingContext2D
  ): void {
    targetCtx.save();
    targetCtx.setTransform(1, 0, 0, 1, 0, 0);
    targetCtx.globalAlpha = 1;
    targetCtx.filter = 'none';
    targetCtx.globalCompositeOperation = 'copy';
    targetCtx.drawImage(backBuffer, 0, 0);
    targetCtx.restore();
  }

  public preloadStingerAsset(url?: string | null): HTMLVideoElement | null {
    if (typeof document === 'undefined') return null;
    if (!url) {
      if (this.stingerVideoEl) {
        this.stingerVideoEl.pause();
        this.stingerVideoEl.removeAttribute('src');
        this.stingerVideoEl.load();
      }
      this.stingerVideoUrl = null;
      return null;
    }

    if (!this.stingerVideoEl) {
      const videoEl = document.createElement('video');
      videoEl.muted = true;
      videoEl.playsInline = true;
      videoEl.preload = 'auto';
      videoEl.loop = false;
      this.stingerVideoEl = videoEl;
    }

    if (this.stingerVideoUrl !== url) {
      this.stingerVideoUrl = url;
      this.stingerVideoEl.src = url;
      this.stingerVideoEl.load();
    }

    return this.stingerVideoEl;
  }

  private isCustomVideoStinger(config?: Partial<TransitionEffectConfig>): boolean {
    return (
      (config?.stingerSourceMode === 'webcam_clip' || config?.stingerSourceMode === 'video_file') &&
      Boolean(config?.stingerCustomClip?.dataUrl)
    );
  }

  private resolveStingerCutPoint(config?: Partial<TransitionEffectConfig>): number {
    const durationMs = config?.durationMs && config.durationMs > 0 ? config.durationMs : 500;
    if (
      typeof config?.stingerCutPointMs === 'number' &&
      Number.isFinite(config.stingerCutPointMs) &&
      config.stingerCutPointMs >= 0
    ) {
      const refDurationMs =
        config.stingerCustomClip?.durationMs && config.stingerCustomClip.durationMs > 0
          ? config.stingerCustomClip.durationMs
          : durationMs;
      return Math.max(0, Math.min(1, config.stingerCutPointMs / refDurationMs));
    }
    return Math.max(0, Math.min(1, (config?.stingerCutPointPct ?? 50) / 100));
  }

  public setPendingSwitchedScene(
    scene: StudioScene | null,
    fromSceneRef?: StudioScene | null
  ): void {
    this.pendingSwitchedScene = scene
      ? { scene, fromSceneRef: fromSceneRef ?? null, expiresAt: performance.now() + 400 }
      : null;
  }

  private prewarmTransitionBuffers(fromScene: StudioScene, toScene: StudioScene): void {
    this.ensureBuffers();
    if (this.hBufferA && this.hCtxA) {
      this.renderComposition(this.hBufferA, this.hCtxA, 'horizontal', fromScene, null, [], null);
    }
    if (this.hBufferB && this.hCtxB) {
      this.renderComposition(this.hBufferB, this.hCtxB, 'horizontal', toScene, null, [], null);
    }
    if (this.vBufferA && this.vCtxA) {
      this.renderComposition(this.vBufferA, this.vCtxA, 'vertical', fromScene, null, [], null);
    }
    if (this.vBufferB && this.vCtxB) {
      this.renderComposition(this.vBufferB, this.vCtxB, 'vertical', toScene, null, [], null);
    }
  }

  public startTransition(
    fromScene: StudioScene,
    toScene: StudioScene,
    config: TransitionEffectConfig,
    onComplete?: () => void
  ): void {
    if (config.type === 'cut' || config.durationMs <= 0) {
      this.pendingSwitchedScene = {
        scene: toScene,
        fromSceneRef: fromScene,
        expiresAt: performance.now() + 400,
      };
      this.activeTransition = null;
      if (onComplete) onComplete();
      return;
    }

    this.pendingSwitchedScene = null;
    this.prewarmTransitionBuffers(fromScene, toScene);
    const durationMs = Math.max(50, config.durationMs);

    if (
      config.type === 'stinger' &&
      this.isCustomVideoStinger(config) &&
      config.stingerCustomClip?.dataUrl
    ) {
      const stingerVideo = this.preloadStingerAsset(config.stingerCustomClip.dataUrl);
      if (stingerVideo) {
        const clipSec = Math.max(
          0.2,
          (config.stingerCustomClip.durationMs || durationMs) / 1000
        );
        const targetSec = Math.max(0.05, durationMs / 1000);
        stingerVideo.playbackRate = Math.max(0.25, Math.min(4, clipSec / targetSec));
        try {
          stingerVideo.currentTime = 0;
        } catch {}
        stingerVideo.play().catch(() => {});
      }
    }

    this.activeTransition = {
      fromScene,
      toScene,
      config,
      startTime: performance.now(),
      durationMs,
      progress: 0,
      isManualTBar: false,
      hasStartedInterpolation: false,
      onComplete,
    };
  }

  public setManualTBar(
    fromScene: StudioScene,
    toScene: StudioScene,
    config: TransitionEffectConfig,
    progress: number,
    onComplete?: () => void
  ): void {
    const needsPrewarm =
      !this.activeTransition ||
      this.activeTransition.fromScene.id !== fromScene.id ||
      this.activeTransition.toScene.id !== toScene.id;
    if (needsPrewarm) {
      this.prewarmTransitionBuffers(fromScene, toScene);
    } else {
      this.ensureBuffers();
    }
    const clampedProgress = Math.max(0, Math.min(1, progress));

    if (
      config.type === 'stinger' &&
      this.isCustomVideoStinger(config) &&
      config.stingerCustomClip?.dataUrl
    ) {
      const stingerVideo = this.preloadStingerAsset(config.stingerCustomClip.dataUrl);
      if (stingerVideo) {
        if (!stingerVideo.paused) stingerVideo.pause();
        const clipSec =
          Number.isFinite(stingerVideo.duration) && stingerVideo.duration > 0
            ? stingerVideo.duration
            : Math.max(0.2, (config.stingerCustomClip.durationMs || config.durationMs) / 1000);
        try {
          stingerVideo.currentTime = Math.max(0, Math.min(clipSec, clampedProgress * clipSec));
        } catch {}
      }
    }

    this.activeTransition = {
      fromScene,
      toScene,
      config,
      startTime: performance.now(),
      durationMs: config.durationMs,
      progress: clampedProgress,
      isManualTBar: true,
      hasStartedInterpolation: true,
      onComplete,
    };
  }

  public clearTransition(): void {
    this.activeTransition = null;
    if (this.stingerVideoEl) {
      this.stingerVideoEl.pause();
      if (this.stingerVideoEl.readyState >= 1) {
        try {
          this.stingerVideoEl.currentTime = 0;
        } catch {}
      }
    }
  }

  public isTransitioning(): boolean {
    return this.activeTransition !== null;
  }

  public getTransitionProgress(): number {
    return this.activeTransition?.progress ?? 0;
  }

  public initHorizontalCanvas(hCanvas: HTMLCanvasElement | null): void {
    if (this.horizontalCanvas === hCanvas && (hCanvas === null || this.hCtx)) {
      this.ensureBuffers();
      return;
    }
    this.horizontalCanvas = hCanvas;
    this.hCtx = hCanvas ? hCanvas.getContext('2d', { alpha: false }) : null;
    this.ensureBuffers();
  }

  public initVerticalCanvas(vCanvas: HTMLCanvasElement | null): void {
    if (this.verticalCanvas === vCanvas && (vCanvas === null || this.vCtx)) {
      this.ensureBuffers();
      return;
    }
    this.verticalCanvas = vCanvas;
    this.vCtx = vCanvas ? vCanvas.getContext('2d', { alpha: false }) : null;
    this.ensureBuffers();
  }

  public initCanvases(
    hCanvas: HTMLCanvasElement | null,
    vCanvas: HTMLCanvasElement | null
  ): void {
    this.initHorizontalCanvas(hCanvas);
    this.initVerticalCanvas(vCanvas);
  }

  public initPreviewCanvas(pCanvas: HTMLCanvasElement | null): void {
    if (this.previewCanvas === pCanvas && (pCanvas === null || this.pCtx)) {
      this.ensureBuffers();
      return;
    }
    this.previewCanvas = pCanvas;
    this.pCtx = pCanvas ? pCanvas.getContext('2d', { alpha: false }) : null;
    this.ensureBuffers();
  }

  public initVerticalPreviewCanvas(vpCanvas: HTMLCanvasElement | null): void {
    if (this.verticalPreviewCanvas === vpCanvas && (vpCanvas === null || this.vpCtx)) {
      this.ensureBuffers();
      return;
    }
    this.verticalPreviewCanvas = vpCanvas;
    this.vpCtx = vpCanvas ? vpCanvas.getContext('2d', { alpha: false }) : null;
    this.ensureBuffers();
  }

  public getCanvas(format: AspectRatioFormat = 'horizontal'): HTMLCanvasElement | null {
    return format === 'horizontal' ? this.horizontalCanvas : this.verticalCanvas;
  }

  private scopeSampleCanvas: HTMLCanvasElement | null = null;
  private scopeSampleCtx: CanvasRenderingContext2D | null = null;
  private sourceGradeCanvas: HTMLCanvasElement | null = null;
  private sourceGradeCtx: CanvasRenderingContext2D | null = null;

  /**
   * Fast downscaled pixel sampler for real-time video scopes (Waveform, RGB Parade, Vectorscope, Histogram).
   * Reads from internal rendered back-buffers first (always live even when monitors dock is hidden/floating)
   * and supports sampling either Program (PGM) or Preview (PVW) outputs.
   */
  public sampleFramePixels(
    format: AspectRatioFormat = 'horizontal',
    targetWidth = 160,
    targetHeight = 90,
    targetBus: 'program' | 'preview' = 'program'
  ): Uint8ClampedArray | null {
    const srcCanvas =
      targetBus === 'preview'
        ? format === 'vertical'
          ? this.vpBackBuffer || this.verticalPreviewCanvas || this.vBackBuffer || this.verticalCanvas
          : this.pBackBuffer || this.previewCanvas || this.hBackBuffer || this.horizontalCanvas
        : format === 'horizontal'
        ? this.hBackBuffer || this.horizontalCanvas
        : this.vBackBuffer || this.verticalCanvas;

    if (!srcCanvas || srcCanvas.width <= 0 || srcCanvas.height <= 0) return null;

    if (typeof document === 'undefined') return null;

    if (!this.scopeSampleCanvas) {
      this.scopeSampleCanvas = document.createElement('canvas');
      this.scopeSampleCanvas.width = targetWidth;
      this.scopeSampleCanvas.height = targetHeight;
      this.scopeSampleCtx = this.scopeSampleCanvas.getContext('2d', { willReadFrequently: true });
    } else if (
      this.scopeSampleCanvas.width !== targetWidth ||
      this.scopeSampleCanvas.height !== targetHeight
    ) {
      this.scopeSampleCanvas.width = targetWidth;
      this.scopeSampleCanvas.height = targetHeight;
    }

    if (!this.scopeSampleCtx) return null;

    try {
      this.scopeSampleCtx.clearRect(0, 0, targetWidth, targetHeight);
      this.scopeSampleCtx.drawImage(srcCanvas, 0, 0, targetWidth, targetHeight);
      const imgData = this.scopeSampleCtx.getImageData(0, 0, targetWidth, targetHeight);
      return imgData.data;
    } catch {
      // Reset offscreen sampler canvas if a cross-origin tainted image polluted it
      this.scopeSampleCanvas = null;
      this.scopeSampleCtx = null;
      return null;
    }
  }

  public registerMediaStream(sourceId: string, stream: MediaStream): void {
    this.activeStreams.set(sourceId, stream);
    let videoEl = this.videoElements.get(sourceId);
    if (!videoEl) {
      videoEl = document.createElement('video');
      videoEl.autoplay = true;
      videoEl.muted = true;
      videoEl.playsInline = true;
      videoEl.setAttribute('playsinline', '');
      videoEl.setAttribute('autoplay', '');
      this.videoElements.set(sourceId, videoEl);
    }
    videoEl.srcObject = stream;
    const ensurePlay = () => {
      videoEl?.play().catch((err) => console.warn('Video element play interrupted', err));
    };
    videoEl.onloadedmetadata = ensurePlay;
    ensurePlay();
  }

  public getMediaStream(sourceId: string): MediaStream | null {
    return this.activeStreams.get(sourceId) || null;
  }

  public stopMediaStream(sourceId: string): void {
    const stream = this.activeStreams.get(sourceId);
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      this.activeStreams.delete(sourceId);
    }
    const videoEl = this.videoElements.get(sourceId);
    if (videoEl) {
      videoEl.srcObject = null;
      this.videoElements.delete(sourceId);
    }
    this.stopMediaFile(sourceId);
  }

  public registerVideoFile(
    sourceId: string,
    url: string,
    loop = true,
    autoPlay = true,
    mutedVisualOnly = false
  ): HTMLVideoElement {
    const existing = this.mediaVideoElements.get(sourceId);
    if (existing) {
      if (existing.src !== url) {
        existing.src = url;
      }
      existing.loop = loop;
      if (mutedVisualOnly) {
        existing.muted = true;
      } else {
        audioMixer.attachMediaElementForSource(sourceId, existing);
      }
      if (autoPlay) {
        existing.play().catch(() => {});
      }
      return existing;
    }

    const videoEl = document.createElement('video');
    videoEl.src = url;
    videoEl.loop = loop;
    videoEl.playsInline = true;
    videoEl.preload = 'auto';
    videoEl.crossOrigin = 'anonymous';
    // Keep muted until audioMixer explicitly captures the element (or forever if visual-only)
    videoEl.muted = true;
    videoEl.addEventListener('timeupdate', () => this.enforceMediaBounds(sourceId, videoEl));
    this.mediaVideoElements.set(sourceId, videoEl);
    this.mediaBounds.set(sourceId, {
      ...this.mediaBounds.get(sourceId),
      loop,
    });
    if (!mutedVisualOnly) {
      audioMixer.attachMediaElementForSource(sourceId, videoEl);
    }
    if (autoPlay) {
      videoEl.play().catch(() => {});
    }
    return videoEl;
  }

  public registerAudioFile(
    sourceId: string,
    url: string,
    loop = false,
    autoPlay = true
  ): HTMLAudioElement {
    const existing = this.mediaAudioElements.get(sourceId);
    if (existing) {
      if (existing.src !== url) {
        existing.src = url;
      }
      existing.loop = loop;
      audioMixer.attachMediaElementForSource(sourceId, existing);
      if (autoPlay) {
        existing.play().catch(() => {});
      }
      return existing;
    }

    const audioEl = new Audio(url);
    audioEl.loop = loop;
    audioEl.preload = 'auto';
    audioEl.crossOrigin = 'anonymous';
    // Keep muted until audioMixer captures the element into the PGM-gated Web Audio graph
    audioEl.muted = true;
    audioEl.addEventListener('timeupdate', () => this.enforceMediaBounds(sourceId, audioEl));
    this.mediaAudioElements.set(sourceId, audioEl);
    this.mediaBounds.set(sourceId, {
      ...this.mediaBounds.get(sourceId),
      loop,
    });
    audioMixer.attachMediaElementForSource(sourceId, audioEl);
    if (autoPlay) {
      audioEl.play().catch(() => {});
    }
    return audioEl;
  }

  private enforceMediaBounds(sourceId: string, el: HTMLMediaElement): void {
    const bounds = this.mediaBounds.get(sourceId);
    if (!bounds) return;
    const inPt =
      typeof bounds.inPointSec === 'number' && Number.isFinite(bounds.inPointSec)
        ? Math.max(0, bounds.inPointSec)
        : undefined;
    const outPt =
      typeof bounds.outPointSec === 'number' && Number.isFinite(bounds.outPointSec)
        ? Math.max(0, bounds.outPointSec)
        : undefined;

    if (outPt !== undefined && el.currentTime >= outPt && !el.paused) {
      if (bounds.loop || el.loop) {
        el.currentTime = inPt ?? 0;
        el.play().catch(() => {});
      } else {
        el.pause();
        el.currentTime = outPt;
      }
    } else if (inPt !== undefined && el.currentTime < inPt - 0.15 && !el.paused) {
      el.currentTime = inPt;
    }
  }

  public ensureMediaRegistered(source: StudioSource): void {
    if (!source.mediaUrl) return;
    if (source.type === 'media_video' || source.type === 'video_playlist') {
      if (!this.mediaVideoElements.has(source.id)) {
        this.registerVideoFile(
          source.id,
          source.mediaUrl,
          source.mediaConfig?.loop ?? true,
          source.mediaConfig?.isPlaying ?? true
        );
      }
    } else if (source.type === 'media_audio') {
      if (!this.mediaAudioElements.has(source.id)) {
        this.registerAudioFile(
          source.id,
          source.mediaUrl,
          source.mediaConfig?.loop ?? false,
          source.mediaConfig?.isPlaying ?? true
        );
      }
    }
    if (source.mediaConfig) {
      this.setMediaBounds(source.id, {
        inPointSec: source.mediaConfig.inPointSec,
        outPointSec: source.mediaConfig.outPointSec,
        loop: source.mediaConfig.loop,
      });
    }
  }

  public getMediaElement(sourceId: string): HTMLMediaElement | null {
    return this.mediaVideoElements.get(sourceId) ?? this.mediaAudioElements.get(sourceId) ?? null;
  }

  public getMediaPlaybackState(sourceId: string): {
    currentTime: number;
    duration: number;
    paused: boolean;
    loop: boolean;
    ready: boolean;
    kind: 'video' | 'audio';
  } | null {
    const v = this.mediaVideoElements.get(sourceId);
    if (v) {
      const duration = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
      return {
        currentTime: Number.isFinite(v.currentTime) ? v.currentTime : 0,
        duration,
        paused: v.paused,
        loop: v.loop,
        ready: v.readyState >= 1,
        kind: 'video',
      };
    }
    const a = this.mediaAudioElements.get(sourceId);
    if (a) {
      const duration = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : 0;
      return {
        currentTime: Number.isFinite(a.currentTime) ? a.currentTime : 0,
        duration,
        paused: a.paused,
        loop: a.loop,
        ready: a.readyState >= 1,
        kind: 'audio',
      };
    }
    return null;
  }

  public seekMedia(sourceId: string, timeSec: number): void {
    const el = this.getMediaElement(sourceId);
    if (!el) return;
    const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : Infinity;
    const target = Math.max(0, Math.min(dur, timeSec));
    try {
      el.currentTime = target;
    } catch {}
  }

  public stepMedia(
    sourceId: string,
    deltaSec: number,
    minSec = 0,
    maxSec?: number
  ): number | null {
    const el = this.getMediaElement(sourceId);
    if (!el) return null;
    const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : Infinity;
    const upper = maxSec !== undefined ? Math.min(dur, maxSec) : dur;
    const target = Math.max(Math.max(0, minSec), Math.min(upper, (el.currentTime || 0) + deltaSec));
    try {
      el.currentTime = target;
    } catch {}
    return target;
  }

  public cueMedia(sourceId: string, cueTimeSec = 0): void {
    const el = this.getMediaElement(sourceId);
    if (!el) return;
    el.pause();
    const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : Infinity;
    const target = Math.max(0, Math.min(dur, cueTimeSec));
    try {
      el.currentTime = target;
    } catch {}
  }

  public setMediaBounds(
    sourceId: string,
    bounds: { inPointSec?: number; outPointSec?: number; loop: boolean }
  ): void {
    this.mediaBounds.set(sourceId, bounds);
    this.setMediaLoop(sourceId, bounds.loop);
  }

  public setMediaPlayback(sourceId: string, isPlaying: boolean): void {
    const v = this.mediaVideoElements.get(sourceId);
    if (v) {
      if (isPlaying) {
        const bounds = this.mediaBounds.get(sourceId);
        if (
          bounds?.outPointSec !== undefined &&
          v.currentTime >= bounds.outPointSec - 0.05
        ) {
          v.currentTime = bounds.inPointSec ?? 0;
        }
        v.play().catch(() => {});
      } else {
        v.pause();
      }
    }
    const a = this.mediaAudioElements.get(sourceId);
    if (a) {
      if (isPlaying) {
        const bounds = this.mediaBounds.get(sourceId);
        if (
          bounds?.outPointSec !== undefined &&
          a.currentTime >= bounds.outPointSec - 0.05
        ) {
          a.currentTime = bounds.inPointSec ?? 0;
        }
        a.play().catch(() => {});
      } else {
        a.pause();
      }
    }
  }

  public restartMediaPlayback(sourceId: string, startSec = 0): void {
    const v = this.mediaVideoElements.get(sourceId);
    if (v) {
      v.currentTime = Math.max(0, startSec);
      v.play().catch(() => {});
    }
    const a = this.mediaAudioElements.get(sourceId);
    if (a) {
      a.currentTime = Math.max(0, startSec);
      a.play().catch(() => {});
    }
  }

  public setMediaLoop(sourceId: string, loop: boolean): void {
    const prev = this.mediaBounds.get(sourceId);
    this.mediaBounds.set(sourceId, { ...prev, loop });
    const v = this.mediaVideoElements.get(sourceId);
    if (v) v.loop = loop;
    const a = this.mediaAudioElements.get(sourceId);
    if (a) a.loop = loop;
  }

  private purgeSourceFromTransitions(sourceId: string): void {
    if (this.pendingSwitchedScene) {
      this.pendingSwitchedScene = {
        ...this.pendingSwitchedScene,
        scene: {
          ...this.pendingSwitchedScene.scene,
          sources: this.pendingSwitchedScene.scene.sources.filter((s) => s.id !== sourceId),
        },
      };
    }
    if (this.activeTransition) {
      this.activeTransition = {
        ...this.activeTransition,
        fromScene: {
          ...this.activeTransition.fromScene,
          sources: this.activeTransition.fromScene.sources.filter((s) => s.id !== sourceId),
        },
        toScene: {
          ...this.activeTransition.toScene,
          sources: this.activeTransition.toScene.sources.filter((s) => s.id !== sourceId),
        },
      };
    }
  }

  public stopMediaFile(sourceId: string): void {
    const v = this.mediaVideoElements.get(sourceId);
    if (v) {
      v.muted = true;
      v.volume = 0;
      v.autoplay = false;
      v.loop = false;
      v.pause();
      v.src = '';
      v.removeAttribute('src');
      v.load();
      this.mediaVideoElements.delete(sourceId);
    }
    const a = this.mediaAudioElements.get(sourceId);
    if (a) {
      a.muted = true;
      a.volume = 0;
      a.autoplay = false;
      a.loop = false;
      a.pause();
      a.src = '';
      a.removeAttribute('src');
      a.load();
      this.mediaAudioElements.delete(sourceId);
    }
    this.mediaBounds.delete(sourceId);
    this.purgeSourceFromTransitions(sourceId);
  }

  public syncActiveSourceIds(validSourceIds: Set<string>): void {
    for (const sourceId of Array.from(this.mediaVideoElements.keys())) {
      if (!validSourceIds.has(sourceId)) {
        this.stopMediaFile(sourceId);
      }
    }
    for (const sourceId of Array.from(this.mediaAudioElements.keys())) {
      if (!validSourceIds.has(sourceId)) {
        this.stopMediaFile(sourceId);
      }
    }
    for (const sourceId of Array.from(this.activeStreams.keys())) {
      if (!validSourceIds.has(sourceId)) {
        this.stopMediaStream(sourceId);
      }
    }
    for (const sourceId of Array.from(this.videoElements.keys())) {
      if (!validSourceIds.has(sourceId)) {
        this.stopMediaStream(sourceId);
      }
    }
    for (const sourceId of Array.from(this.ndiListeners.keys())) {
      if (!validSourceIds.has(sourceId)) {
        this.stopNdiSourceListener(sourceId);
      }
    }
    for (const sourceId of Array.from(this.mediaBounds.keys())) {
      if (!validSourceIds.has(sourceId)) {
        this.mediaBounds.delete(sourceId);
      }
    }
    if (this.pendingSwitchedScene) {
      this.pendingSwitchedScene = {
        ...this.pendingSwitchedScene,
        scene: {
          ...this.pendingSwitchedScene.scene,
          sources: this.pendingSwitchedScene.scene.sources.filter((s) =>
            validSourceIds.has(s.id)
          ),
        },
      };
    }
    if (this.activeTransition) {
      this.activeTransition = {
        ...this.activeTransition,
        fromScene: {
          ...this.activeTransition.fromScene,
          sources: this.activeTransition.fromScene.sources.filter((s) =>
            validSourceIds.has(s.id)
          ),
        },
        toScene: {
          ...this.activeTransition.toScene,
          sources: this.activeTransition.toScene.sources.filter((s) =>
            validSourceIds.has(s.id)
          ),
        },
      };
    }
  }

  /**
   * Initializes an active NDI network source listener that captures and monitors
   * incoming network-based video and audio feeds.
   */
  public initNdiSourceListener(
    sourceId: string,
    ndiConfig: NonNullable<StudioSource['ndiConfig']>
  ): NdiSourceListenerStats {
    this.stopNdiSourceListener(sourceId);

    const initialStats: NdiSourceListenerStats = {
      sourceId,
      sourceName: ndiConfig.sourceName,
      ipAddress: ndiConfig.ipAddress || '',
      bandwidth: ndiConfig.bandwidth,
      colorSpace: ndiConfig.colorSpace,
      receivedFps: 0,
      bufferLatencyMs: 0,
      packetsReceived: 0,
      droppedPackets: 0,
      bitrateMbps: 0,
      isConnected: false,
      tallyProgram: ndiConfig.tallyProgram,
      tallyPreview: ndiConfig.tallyPreview,
      timecode: '--:--:--:--',
    };

    this.ndiListeners.set(sourceId, {
      config: { ...ndiConfig },
      stats: initialStats,
    });

    return initialStats;
  }

  public stopNdiSourceListener(sourceId: string): void {
    const entry = this.ndiListeners.get(sourceId);
    if (entry) {
      if (entry.intervalId) clearInterval(entry.intervalId);
      this.ndiListeners.delete(sourceId);
      console.info(`[NDI Engine] Closed network receiver listener for source: ${sourceId}`);
    }
  }

  public getNdiSourceStats(sourceId: string): NdiSourceListenerStats | undefined {
    return this.ndiListeners.get(sourceId)?.stats;
  }

  public setNdiTally(sourceId: string, program: boolean, preview: boolean): void {
    const entry = this.ndiListeners.get(sourceId);
    if (entry) {
      entry.stats.tallyProgram = program;
      entry.stats.tallyPreview = preview;
      entry.config.tallyProgram = program;
      entry.config.tallyPreview = preview;
    }
  }

  public resetMetrics(): void {
    this.droppedFrames = 0;
    this.totalFramesRendered = 0;
  }

  public getActiveNdiStatsList(): NdiSourceListenerStats[] {
    return Array.from(this.ndiListeners.values()).map((entry) => ({ ...entry.stats }));
  }

  public startRenderLoop(
    getCurrentScene: () => StudioScene | null,
    getActiveLowerThird: () => LowerThirdItem | null,
    getTelestratorDrawings: () => TelestratorDrawing[],
    getHighlightedComment: () => ChatComment | null,
    onMetricsUpdate?: (stats: {
      fps: number;
      droppedFrames: number;
      totalFrames: number;
      renderLatencyMs: number;
    }) => void,
    getPreviewScene?: () => StudioScene | null
  ): void {
    this.stopRenderLoop();
    this.ensureBuffers();
    const render = (timestamp: number) => {
      const renderStart = performance.now();
      this.ensureBuffers();

      // Detect dropped frames relative to 60Hz budget when tab is visible
      if (this.prevRafTimestamp > 0) {
        const frameGapMs = timestamp - this.prevRafTimestamp;
        const isPageVisible = typeof document === 'undefined' || !document.hidden;
        if (isPageVisible && frameGapMs > 30 && frameGapMs < 2000) {
          this.droppedFrames += Math.min(8, Math.floor(frameGapMs / 16.667) - 1);
        }
      }
      this.prevRafTimestamp = timestamp;
      this.totalFramesRendered++;

      // FPS measurement
      if (this.lastFrameTimestamp) {
        const delta = timestamp - this.lastFrameTimestamp;
        this.frameCount++;
        if (delta >= 1000) {
          this.currentFps = Math.round((this.frameCount * 1000) / delta);
          this.frameCount = 0;
          this.lastFrameTimestamp = timestamp;
          if (onMetricsUpdate) {
            onMetricsUpdate({
              fps: this.currentFps,
              droppedFrames: this.droppedFrames,
              totalFrames: this.totalFramesRendered,
              renderLatencyMs: Math.round(this.avgRenderTimeMs * 10) / 10,
            });
          }
        }
      } else {
        this.lastFrameTimestamp = timestamp;
      }

      this.testPatternPhase = timestamp * 0.001;

      // Advance transition animation if running automatically
      if (this.activeTransition) {
        if (!this.activeTransition.isManualTBar) {
          const isCustomStinger =
            this.activeTransition.config.type === 'stinger' &&
            this.isCustomVideoStinger(this.activeTransition.config);
          const customStingerWarming =
            isCustomStinger &&
            (!this.stingerVideoEl || this.stingerVideoEl.readyState < 2) &&
            performance.now() - this.activeTransition.startTime < 150;

          if (!this.activeTransition.hasStartedInterpolation) {
            // Hold previous scene cleanly at progress=0 until buffers/stinger are ready and rAF aligns
            this.activeTransition.progress = 0;
            if (!customStingerWarming) {
              this.activeTransition.hasStartedInterpolation = true;
              this.activeTransition.startTime = performance.now();
            }
          } else {
            const elapsed = performance.now() - this.activeTransition.startTime;
            let p = Math.min(1, elapsed / this.activeTransition.durationMs);

            // Easing
            if (this.activeTransition.config.easing === 'easeInOut') {
              p = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
            } else if (this.activeTransition.config.easing === 'easeOut') {
              p = 1 - Math.pow(1 - p, 2);
            }

            this.activeTransition.progress = p;

            if (p >= 1) {
              const finishedToScene = this.activeTransition.toScene;
              const finishedFromScene = this.activeTransition.fromScene;
              const onDone = this.activeTransition.onComplete;
              this.pendingSwitchedScene = {
                scene: finishedToScene,
                fromSceneRef: finishedFromScene,
                expiresAt: performance.now() + 400,
              };
              this.activeTransition = null;
              if (this.stingerVideoEl && !this.stingerVideoEl.paused) {
                this.stingerVideoEl.pause();
              }
              if (onDone) onDone();
            }
          }
        }
      }

      const getterScene = getCurrentScene();
      let currentScene = getterScene;
      if (this.pendingSwitchedScene) {
        const pending = this.pendingSwitchedScene;
        const stateFlushed =
          Boolean(getterScene) &&
          getterScene!.id === pending.scene.id &&
          getterScene !== pending.fromSceneRef;
        if (stateFlushed || performance.now() > pending.expiresAt) {
          this.pendingSwitchedScene = null;
        } else {
          currentScene = pending.scene;
        }
      }
      const activeLowerThird = getActiveLowerThird();
      const telestratorDrawings = getTelestratorDrawings();
      const highlightedComment = getHighlightedComment();

      // Smoothly ramp Fade To Black (FTB) alpha on Program outputs
      const ftbTarget = this.isFadeToBlack ? 1 : 0;
      if (Math.abs(this.fadeToBlackAlpha - ftbTarget) > 0.005) {
        this.fadeToBlackAlpha += (ftbTarget - this.fadeToBlackAlpha) * 0.14;
      } else {
        this.fadeToBlackAlpha = ftbTarget;
      }

      // Double-buffered Program Horizontal (16:9) & Vertical (9:16) rendering
      // Always render to internal back-buffers so Scopes & virtual outputs stay live even when Monitors dock is closed/floating
      try {
        if (this.activeTransition) {
          if (!this.activeTransition.hasStartedInterpolation && !this.activeTransition.isManualTBar) {
            if (this.hBackBuffer && this.hBackCtx) {
              this.renderComposition(
                this.hBackBuffer,
                this.hBackCtx,
                'horizontal',
                this.activeTransition.fromScene,
                activeLowerThird,
                telestratorDrawings,
                highlightedComment
              );
            }

            if (this.vBackBuffer && this.vBackCtx) {
              this.renderComposition(
                this.vBackBuffer,
                this.vBackCtx,
                'vertical',
                this.activeTransition.fromScene,
                activeLowerThird,
                telestratorDrawings,
                highlightedComment
              );
            }
          } else {
            if (this.hBackBuffer && this.hBackCtx) {
              this.renderTransitionComposition(
                this.hBackBuffer,
                this.hBackCtx,
                'horizontal',
                this.activeTransition,
                activeLowerThird,
                telestratorDrawings,
                highlightedComment
              );
            }

            if (this.vBackBuffer && this.vBackCtx) {
              this.renderTransitionComposition(
                this.vBackBuffer,
                this.vBackCtx,
                'vertical',
                this.activeTransition,
                activeLowerThird,
                telestratorDrawings,
                highlightedComment
              );
            }
          }
        } else if (currentScene) {
          if (this.hBackBuffer && this.hBackCtx) {
            this.renderComposition(
              this.hBackBuffer,
              this.hBackCtx,
              'horizontal',
              currentScene,
              activeLowerThird,
              telestratorDrawings,
              highlightedComment
            );
          }

          if (this.vBackBuffer && this.vBackCtx) {
            this.renderComposition(
              this.vBackBuffer,
              this.vBackCtx,
              'vertical',
              currentScene,
              activeLowerThird,
              telestratorDrawings,
              highlightedComment
            );
          }
        }

        // Apply FTB veil to PGM back-buffers & present to PGM canvases
        if (this.hBackBuffer && this.hBackCtx) {
          if (this.fadeToBlackAlpha > 0.002) {
            this.hBackCtx.save();
            this.hBackCtx.fillStyle = `rgba(0, 0, 0, ${Math.min(1, this.fadeToBlackAlpha)})`;
            this.hBackCtx.fillRect(0, 0, 1920, 1080);
            this.hBackCtx.restore();
          }
          if (this.horizontalCanvas && this.hCtx) {
            this.presentBuffer(this.hBackBuffer, this.hCtx);
          }
        }

        if (this.vBackBuffer && this.vBackCtx) {
          if (this.fadeToBlackAlpha > 0.002) {
            this.vBackCtx.save();
            this.vBackCtx.fillStyle = `rgba(0, 0, 0, ${Math.min(1, this.fadeToBlackAlpha)})`;
            this.vBackCtx.fillRect(0, 0, 1080, 1920);
            this.vBackCtx.restore();
          }
          if (this.verticalCanvas && this.vCtx) {
            this.presentBuffer(this.vBackBuffer, this.vCtx);
          }
        }

        // Double-buffered Preview (PVW) 16:9 & 9:16 monitors
        const previewScene = getPreviewScene ? getPreviewScene() : currentScene;
        if (previewScene && this.pBackBuffer && this.pBackCtx) {
          this.renderComposition(
            this.pBackBuffer,
            this.pBackCtx,
            'horizontal',
            previewScene,
            null,
            [],
            null
          );
          if (this.previewCanvas && this.pCtx) {
            this.presentBuffer(this.pBackBuffer, this.pCtx);
          }
        }
        if (
          previewScene &&
          this.verticalPreviewCanvas &&
          this.vpCtx &&
          this.vpBackBuffer &&
          this.vpBackCtx
        ) {
          this.renderComposition(
            this.vpBackBuffer,
            this.vpBackCtx,
            'vertical',
            previewScene,
            null,
            [],
            null
          );
          this.presentBuffer(this.vpBackBuffer, this.vpCtx);
        }
      } catch (err) {
        console.warn('[BroadcastCompositor] Frame render warning:', err);
      }

      const renderDurationMs = Math.max(0.2, performance.now() - renderStart);
      this.avgRenderTimeMs = this.avgRenderTimeMs * 0.85 + renderDurationMs * 0.15;

      this.animationFrameId = requestAnimationFrame(render);
    };

    this.animationFrameId = requestAnimationFrame(render);
  }

  public stopRenderLoop(): void {
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  private getAlignmentOffset(
    alignment: TransformAlignment,
    boxW: number,
    boxH: number
  ): { dx: number; dy: number } {
    let dx = 0;
    let dy = 0;

    if (alignment === 'top_center' || alignment === 'center' || alignment === 'bottom_center') {
      dx = -boxW / 2;
    } else if (alignment === 'top_right' || alignment === 'center_right' || alignment === 'bottom_right') {
      dx = -boxW;
    }

    if (alignment === 'center_left' || alignment === 'center' || alignment === 'center_right') {
      dy = -boxH / 2;
    } else if (alignment === 'bottom_left' || alignment === 'bottom_center' || alignment === 'bottom_right') {
      dy = -boxH;
    }

    return { dx, dy };
  }

  public resolveTransformRect(
    transform: SourceTransform,
    canvasWidth: number,
    canvasHeight: number
  ): {
    drawX: number;
    drawY: number;
    drawW: number;
    drawH: number;
    rotCenterX: number;
    rotCenterY: number;
    boundsClip: { x: number; y: number; w: number; h: number } | null;
  } {
    const rawW = Math.max(1, transform.width * transform.scaleX);
    const rawH = Math.max(1, transform.height * transform.scaleY);
    const alignment: TransformAlignment = transform.alignment ?? 'top_left';
    const boundsType = transform.boundsType ?? 'none';

    if (boundsType === 'none') {
      const { dx, dy } = this.getAlignmentOffset(alignment, rawW, rawH);
      const drawX = transform.x + dx;
      const drawY = transform.y + dy;
      return {
        drawX,
        drawY,
        drawW: rawW,
        drawH: rawH,
        rotCenterX: drawX + rawW / 2,
        rotCenterY: drawY + rawH / 2,
        boundsClip: null,
      };
    }

    const bW = Math.max(1, transform.boundsWidth ?? canvasWidth);
    const bH = Math.max(1, transform.boundsHeight ?? canvasHeight);
    const { dx: boxDx, dy: boxDy } = this.getAlignmentOffset(alignment, bW, bH);
    const boxX = transform.x + boxDx;
    const boxY = transform.y + boxDy;

    const srcAspect = rawW / Math.max(1, rawH);
    const boxAspect = bW / Math.max(1, bH);

    let drawW = rawW;
    let drawH = rawH;

    switch (boundsType) {
      case 'stretch':
        drawW = bW;
        drawH = bH;
        break;
      case 'scale_inner':
        if (boxAspect > srcAspect) {
          drawH = bH;
          drawW = bH * srcAspect;
        } else {
          drawW = bW;
          drawH = bW / srcAspect;
        }
        break;
      case 'scale_outer':
        if (boxAspect > srcAspect) {
          drawW = bW;
          drawH = bW / srcAspect;
        } else {
          drawH = bH;
          drawW = bH * srcAspect;
        }
        break;
      case 'scale_width':
        drawW = bW;
        drawH = bW / srcAspect;
        break;
      case 'scale_height':
        drawH = bH;
        drawW = bH * srcAspect;
        break;
      case 'max_size':
        if (rawW > bW || rawH > bH) {
          if (boxAspect > srcAspect) {
            drawH = bH;
            drawW = bH * srcAspect;
          } else {
            drawW = bW;
            drawH = bW / srcAspect;
          }
        }
        break;
      default:
        break;
    }

    const boundsAlign: TransformAlignment = transform.boundsAlignment ?? 'center';
    let drawX = boxX;
    let drawY = boxY;

    if (
      boundsAlign === 'top_center' ||
      boundsAlign === 'center' ||
      boundsAlign === 'bottom_center'
    ) {
      drawX = boxX + (bW - drawW) / 2;
    } else if (
      boundsAlign === 'top_right' ||
      boundsAlign === 'center_right' ||
      boundsAlign === 'bottom_right'
    ) {
      drawX = boxX + bW - drawW;
    }

    if (
      boundsAlign === 'center_left' ||
      boundsAlign === 'center' ||
      boundsAlign === 'center_right'
    ) {
      drawY = boxY + (bH - drawH) / 2;
    } else if (
      boundsAlign === 'bottom_left' ||
      boundsAlign === 'bottom_center' ||
      boundsAlign === 'bottom_right'
    ) {
      drawY = boxY + bH - drawH;
    }

    return {
      drawX,
      drawY,
      drawW,
      drawH,
      rotCenterX: boxX + bW / 2,
      rotCenterY: boxY + bH / 2,
      boundsClip: transform.cropToBounds ? { x: boxX, y: boxY, w: bW, h: bH } : null,
    };
  }

  private renderComposition(
    canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D,
    format: AspectRatioFormat,
    scene: StudioScene,
    lowerThird: LowerThirdItem | null,
    drawings: TelestratorDrawing[],
    comment: ChatComment | null
  ): void {
    const isHorizontal = format === 'horizontal';
    const canvasWidth = isHorizontal ? 1920 : 1080;
    const canvasHeight = isHorizontal ? 1080 : 1920;

    // Background Studio Neutral
    ctx.fillStyle = '#07090e';
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);

    // Sort sources by Z-Index ascending (lowest drawn first; top-of-list highest zIndex drawn last on top)
    const indexMap = new Map(scene.sources.map((s, idx) => [s.id, idx]));
    const sortedSources = [...scene.sources].sort((a, b) => {
      const zA = isHorizontal ? a.horizontalTransform.zIndex : a.verticalTransform.zIndex;
      const zB = isHorizontal ? b.horizontalTransform.zIndex : b.verticalTransform.zIndex;
      if (zA !== zB) return zA - zB;
      return (indexMap.get(b.id) ?? 0) - (indexMap.get(a.id) ?? 0);
    });

    for (const source of sortedSources) {
      const transform = isHorizontal ? source.horizontalTransform : source.verticalTransform;
      if (!transform.visible) continue;

      ctx.save();

      // Opacity
      ctx.globalAlpha = Math.max(0, Math.min(1, transform.opacity));

      const resolved = this.resolveTransformRect(transform, canvasWidth, canvasHeight);
      const { drawX, drawY, drawW, drawH, rotCenterX, rotCenterY, boundsClip } = resolved;

      ctx.translate(rotCenterX, rotCenterY);
      if (transform.rotation !== 0) {
        ctx.rotate((transform.rotation * Math.PI) / 180);
      }
      ctx.translate(-rotCenterX, -rotCenterY);

      // Clip to bounding box if enabled
      if (boundsClip) {
        ctx.beginPath();
        ctx.rect(boundsClip.x, boundsClip.y, boundsClip.w, boundsClip.h);
        ctx.clip();
      }

      // Crop clipping mask if enabled
      if (
        transform.cropTop > 0 ||
        transform.cropBottom > 0 ||
        transform.cropLeft > 0 ||
        transform.cropRight > 0 ||
        source.filters.cornerRadius > 0
      ) {
        ctx.beginPath();
        const cropX = drawX + Math.max(0, transform.cropLeft);
        const cropY = drawY + Math.max(0, transform.cropTop);
        const cropW = Math.max(
          0,
          drawW - Math.max(0, transform.cropLeft) - Math.max(0, transform.cropRight)
        );
        const cropH = Math.max(
          0,
          drawH - Math.max(0, transform.cropTop) - Math.max(0, transform.cropBottom)
        );
        const r = source.filters.cornerRadius;

        if (r > 0 && ctx.roundRect) {
          ctx.roundRect(cropX, cropY, cropW, cropH, r);
        } else {
          ctx.rect(cropX, cropY, cropW, cropH);
        }
        ctx.clip();
      }

      const cg = source.colorGrading;
      const hasBlur = Boolean(source.filters.blurEnabled && source.filters.blurRadius > 0);
      const useGpuGrade =
        drawW > 0 && drawH > 0 && hasActiveColorGrading(cg, source.filters);

      let drewWithGpu = false;
      if (useGpuGrade && typeof document !== 'undefined') {
        const gw = Math.max(1, Math.min(1920, Math.round(drawW)));
        const gh = Math.max(1, Math.min(1920, Math.round(drawH)));
        if (!this.sourceGradeCanvas) {
          this.sourceGradeCanvas = document.createElement('canvas');
          this.sourceGradeCanvas.width = gw;
          this.sourceGradeCanvas.height = gh;
          this.sourceGradeCtx = this.sourceGradeCanvas.getContext('2d');
        } else if (
          this.sourceGradeCanvas.width !== gw ||
          this.sourceGradeCanvas.height !== gh
        ) {
          this.sourceGradeCanvas.width = gw;
          this.sourceGradeCanvas.height = gh;
        }

        if (this.sourceGradeCtx && this.sourceGradeCanvas) {
          this.sourceGradeCtx.clearRect(0, 0, gw, gh);
          this.sourceGradeCtx.save();
          this.sourceGradeCtx.scale(gw / drawW, gh / drawH);
          this.sourceGradeCtx.translate(-drawX, -drawY);
          this.drawSourceContent(
            this.sourceGradeCtx,
            source,
            drawX,
            drawY,
            drawW,
            drawH,
            isHorizontal
          );
          this.sourceGradeCtx.restore();

          try {
            const graded = gpuColorGrader.gradeCanvas(
              this.sourceGradeCanvas,
              cg,
              source.filters
            );
            if (graded) {
              ctx.filter = hasBlur ? `blur(${source.filters.blurRadius}px)` : 'none';
              ctx.drawImage(
                graded.canvas,
                graded.sx,
                graded.sy,
                graded.sw,
                graded.sh,
                drawX,
                drawY,
                drawW,
                drawH
              );
              drewWithGpu = true;
            }
          } catch {
            // Fallback to 2D filter path if WebGL texture upload hits cross-origin restriction
            this.sourceGradeCanvas = null;
            this.sourceGradeCtx = null;
          }
        }
      }

      if (!drewWithGpu) {
        // Fallback CSS-based filters (Contrast, Brightness, Saturation, Blur, Hue)
        let filterString = '';
        if (cg && cg.enabled) {
          const avgLumaShift = (cg.lift.luma * 15 + cg.gamma.luma * 25 + cg.gain.luma * 25);
          const contrastVal = Math.max(0, 100 + cg.contrast);
          const brightnessVal = Math.max(
            0,
            100 + cg.brightness + cg.exposure * 25 + avgLumaShift
          );
          const saturationVal = Math.max(0, 100 + cg.saturation);
          const hueVal = cg.hue;
          filterString += `contrast(${contrastVal}%) brightness(${brightnessVal}%) saturate(${saturationVal}%) hue-rotate(${hueVal}deg) `;
        }
        if (hasBlur) {
          filterString += `blur(${source.filters.blurRadius}px) `;
        }

        ctx.filter = filterString ? filterString.trim() : 'none';

        this.drawSourceContent(ctx, source, drawX, drawY, drawW, drawH, isHorizontal);

        // Fallback subtle color wheel tint when WebGL isn't available
        if (cg && cg.enabled) {
          const avgR = cg.lift.r * 0.4 + cg.gamma.r * 0.6 + cg.gain.r * 0.5;
          const avgG = cg.lift.g * 0.4 + cg.gamma.g * 0.6 + cg.gain.g * 0.5;
          const avgB = cg.lift.b * 0.4 + cg.gamma.b * 0.6 + cg.gain.b * 0.5;
          const mag = Math.max(Math.abs(avgR), Math.abs(avgG), Math.abs(avgB));
          if (mag > 0.01) {
            ctx.save();
            ctx.filter = 'none';
            ctx.globalCompositeOperation = 'color';
            ctx.globalAlpha = Math.min(0.6, mag * 0.85);
            const rByte = Math.round(Math.min(255, Math.max(0, 128 + avgR * 255)));
            const gByte = Math.round(Math.min(255, Math.max(0, 128 + avgG * 255)));
            const bByte = Math.round(Math.min(255, Math.max(0, 128 + avgB * 255)));
            ctx.fillStyle = `rgb(${rByte}, ${gByte}, ${bByte})`;
            ctx.fillRect(drawX, drawY, drawW, drawH);
            ctx.restore();
          }
        }
      }

      ctx.restore();
    }

    // Reset filter
    ctx.filter = 'none';
    ctx.globalAlpha = 1.0;

    // Overlay 1: Telestrator Drawings
    if (drawings.length > 0) {
      this.drawTelestratorLayer(ctx, drawings, canvasWidth, canvasHeight);
    }

    // Overlay 2: Lower Third Graphic
    if (lowerThird && lowerThird.isActive) {
      this.drawLowerThirdLayer(ctx, lowerThird, canvasWidth, canvasHeight, isHorizontal);
    }

    // Overlay 3: Highlighted Chat Comment
    if (comment && comment.isHighlighted) {
      this.drawChatCommentLayer(ctx, comment, canvasWidth, canvasHeight, isHorizontal);
    }

    // Overlay 4: Broadcast Sports Scoreboard
    if (this.scoreboard && this.scoreboard.enabled) {
      this.drawScoreboardLayer(ctx, this.scoreboard, canvasWidth, canvasHeight, isHorizontal);
    }

    // Overlay 5: Live Breaking News Ticker / Rolling Crawler
    if (this.newsTicker && this.newsTicker.enabled) {
      this.drawNewsTickerLayer(ctx, this.newsTicker, canvasWidth, canvasHeight, isHorizontal);
    }

    // Overlay 6: Instant Replay Slow-Mo Indicator
    if (this.replayState && this.replayState.isActive) {
      this.drawReplayIndicatorLayer(ctx, this.replayState, canvasWidth, canvasHeight, isHorizontal);
    }
  }

  private renderTransitionComposition(
    canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D,
    format: AspectRatioFormat,
    transition: NonNullable<BroadcastCompositor['activeTransition']>,
    lowerThird: LowerThirdItem | null,
    drawings: TelestratorDrawing[],
    comment: ChatComment | null
  ): void {
    const isHorizontal = format === 'horizontal';
    const width = isHorizontal ? 1920 : 1080;
    const height = isHorizontal ? 1080 : 1920;

    const bufA = isHorizontal ? this.hBufferA : this.vBufferA;
    const bufB = isHorizontal ? this.hBufferB : this.vBufferB;
    const ctxA = isHorizontal ? this.hCtxA : this.vCtxA;
    const ctxB = isHorizontal ? this.hCtxB : this.vCtxB;

    if (!bufA || !bufB || !ctxA || !ctxB) return;

    // Render Scene A & Scene B into buffers
    this.renderComposition(bufA, ctxA, format, transition.fromScene, null, [], null);
    this.renderComposition(bufB, ctxB, format, transition.toScene, null, [], null);

    const p = Math.max(0, Math.min(1, transition.progress));
    const cfg = transition.config;

    switch (cfg.type) {
      case 'fade': {
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.drawImage(bufA, 0, 0);
        ctx.globalAlpha = p;
        ctx.drawImage(bufB, 0, 0);
        ctx.restore();
        break;
      }

      case 'slide': {
        ctx.save();
        ctx.fillStyle = '#07090e';
        ctx.fillRect(0, 0, width, height);
        const dir = cfg.slideDirection || 'left';
        let xA = 0, yA = 0, xB = 0, yB = 0;
        let lineX1 = 0, lineY1 = 0, lineX2 = 0, lineY2 = 0;

        if (dir === 'left') {
          xA = Math.round(-p * width);
          xB = xA + width;
          lineX1 = xB; lineY1 = 0; lineX2 = xB; lineY2 = height;
        } else if (dir === 'right') {
          xA = Math.round(p * width);
          xB = xA - width;
          lineX1 = xB + width; lineY1 = 0; lineX2 = xB + width; lineY2 = height;
        } else if (dir === 'up') {
          yA = Math.round(-p * height);
          yB = yA + height;
          lineX1 = 0; lineY1 = yB; lineX2 = width; lineY2 = yB;
        } else {
          yA = Math.round(p * height);
          yB = yA - height;
          lineX1 = 0; lineY1 = yB + height; lineX2 = width; lineY2 = yB + height;
        }

        ctx.drawImage(bufA, xA, yA);
        ctx.drawImage(bufB, xB, yB);

        // 2px Kontrast Blue divider line with soft shadow
        ctx.shadowColor = 'rgba(2, 132, 199, 0.6)';
        ctx.shadowBlur = 8;
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(lineX1, lineY1);
        ctx.lineTo(lineX2, lineY2);
        ctx.stroke();
        ctx.restore();
        break;
      }

      case 'wipe': {
        ctx.save();
        ctx.drawImage(bufA, 0, 0);
        ctx.beginPath();
        const dir = cfg.wipeDirection || 'horizontal';

        if (dir === 'horizontal') {
          const splitX = Math.round(p * width);
          ctx.rect(0, 0, splitX, height);
          ctx.clip();
          ctx.drawImage(bufB, 0, 0);

          ctx.restore();
          ctx.save();
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(splitX, 0);
          ctx.lineTo(splitX, height);
          ctx.stroke();
        } else if (dir === 'vertical') {
          const splitY = Math.round(p * height);
          ctx.rect(0, 0, width, splitY);
          ctx.clip();
          ctx.drawImage(bufB, 0, 0);

          ctx.restore();
          ctx.save();
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, splitY);
          ctx.lineTo(width, splitY);
          ctx.stroke();
        } else if (dir === 'iris') {
          const cx = width / 2;
          const cy = height / 2;
          const maxR = Math.hypot(width, height) / 2;
          const radius = p * maxR;

          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(bufB, 0, 0);

          ctx.restore();
          ctx.save();
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.stroke();
        } else if (dir === 'barn_door') {
          const halfWidth = width / 2;
          const splitW = Math.round(p * halfWidth);
          ctx.rect(halfWidth - splitW, 0, splitW * 2, height);
          ctx.clip();
          ctx.drawImage(bufB, 0, 0);

          ctx.restore();
          ctx.save();
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(halfWidth - splitW, 0);
          ctx.lineTo(halfWidth - splitW, height);
          ctx.moveTo(halfWidth + splitW, 0);
          ctx.lineTo(halfWidth + splitW, height);
          ctx.stroke();
        }
        ctx.restore();
        break;
      }

      case 'stinger': {
        ctx.save();
        const cutPoint = this.resolveStingerCutPoint(cfg);
        if (p < cutPoint) {
          ctx.drawImage(bufA, 0, 0);
        } else {
          ctx.drawImage(bufB, 0, 0);
        }

        const useCustomClip = this.isCustomVideoStinger(cfg);
        const stingerVideo = useCustomClip
          ? this.preloadStingerAsset(cfg.stingerCustomClip!.dataUrl)
          : null;

        if (useCustomClip) {
          if (stingerVideo && stingerVideo.readyState >= 2 && stingerVideo.videoWidth > 0) {
          const alphaIn = Math.min(1, p / 0.14);
          const alphaOut = Math.min(1, (1 - p) / 0.14);
          const envelopeAlpha = Math.max(0, Math.min(1, Math.min(alphaIn, alphaOut)));

          ctx.save();
          ctx.globalAlpha = envelopeAlpha;
          this.drawMediaAspectFitted(
            ctx,
            stingerVideo,
            stingerVideo.videoWidth,
            stingerVideo.videoHeight,
            0,
            0,
            width,
            height,
            'fill'
          );
          ctx.fillStyle = '#0ea5e9';
          ctx.fillRect(0, height - 4, width * p, 4);
          ctx.restore();
          }
        } else {
          // Stinger Motion Graphic Overlay
          const travel = p * (width + 900) - 450;
          const ribbonWidth = width * 0.45;
          const slant = 140;

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(travel - slant, 0);
          ctx.lineTo(travel + ribbonWidth - slant, 0);
          ctx.lineTo(travel + ribbonWidth + slant, height);
          ctx.lineTo(travel + slant, height);
          ctx.closePath();

          const accentHex = cfg.stingerColor || '#0ea5e9';
          const grad = ctx.createLinearGradient(travel, 0, travel + ribbonWidth, height);
          grad.addColorStop(0, '#090d16');
          grad.addColorStop(0.5, accentHex);
          grad.addColorStop(1, '#38bdf8');
          ctx.fillStyle = grad;
          ctx.shadowColor = accentHex;
          ctx.shadowBlur = 30;
          ctx.fill();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3;
          ctx.stroke();

          const badgeX = travel + ribbonWidth / 2;
          const badgeY = height / 2;
          if (badgeX > 0 && badgeX < width) {
            ctx.fillStyle = '#090b0e';
            ctx.beginPath();
            ctx.arc(badgeX, badgeY, 44, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2;
            ctx.stroke();

            ctx.fillStyle = '#f8fafc';
            ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('KONTRAST', badgeX, badgeY - 6);
            ctx.font = 'bold 10px "JetBrains Mono", monospace';
            ctx.fillStyle = '#38bdf8';
            ctx.fillText('LIVE STINGER', badgeX, badgeY + 12);
          }

          ctx.restore();
        }
        ctx.restore();
        break;
      }

      case 'zoom': {
        ctx.save();
        ctx.fillStyle = '#07090e';
        ctx.fillRect(0, 0, width, height);

        // Outgoing scene zooms slightly forward while fading out
        const scaleA = 1 + p * 0.16;
        ctx.save();
        ctx.globalAlpha = 1 - p;
        ctx.translate(width / 2, height / 2);
        ctx.scale(scaleA, scaleA);
        ctx.drawImage(bufA, -width / 2, -height / 2);
        ctx.restore();

        // Incoming scene zooms cleanly into place while fading in
        const scaleB = 0.86 + p * 0.14;
        ctx.save();
        ctx.globalAlpha = p;
        ctx.translate(width / 2, height / 2);
        ctx.scale(scaleB, scaleB);
        ctx.drawImage(bufB, -width / 2, -height / 2);
        ctx.restore();

        ctx.restore();
        break;
      }

      default:
        // Cut
        ctx.drawImage(p >= 0.5 ? bufB : bufA, 0, 0);
        break;
    }

    // Render Lower thirds & Telestrator on top of Program output
    if (lowerThird && lowerThird.isActive) {
      this.drawLowerThirdLayer(ctx, lowerThird, width, height, isHorizontal);
    }
    if (drawings.length > 0) {
      this.drawTelestratorLayer(ctx, drawings, width, height);
    }
    if (comment && comment.isHighlighted) {
      this.drawChatCommentLayer(ctx, comment, width, height, isHorizontal);
    }
    if (this.scoreboard && this.scoreboard.enabled) {
      this.drawScoreboardLayer(ctx, this.scoreboard, width, height, isHorizontal);
    }
    if (this.newsTicker && this.newsTicker.enabled) {
      this.drawNewsTickerLayer(ctx, this.newsTicker, width, height, isHorizontal);
    }
    if (this.replayState && this.replayState.isActive) {
      this.drawReplayIndicatorLayer(ctx, this.replayState, width, height, isHorizontal);
    }
  }

  /**
   * Renders a preview simulation of any transition effect onto a thumbnail preview canvas
   */
  public renderTransitionPreview(
    targetCanvas: HTMLCanvasElement,
    type: TransitionType,
    progress: number,
    format: 'horizontal' | 'vertical' = 'horizontal',
    customConfig?: Partial<TransitionEffectConfig>
  ): void {
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;
    const w = targetCanvas.width;
    const h = targetCanvas.height;

    const p = Math.max(0, Math.min(1, progress));

    // Clear
    ctx.clearRect(0, 0, w, h);

    // Cena A (PGM atual)
    const drawSceneA = () => {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      for (let x = 20; x < w; x += 30) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ORIGEM (PGM)', w / 2, h / 2);
    };

    // Cena B (PVW entrada)
    const drawSceneB = () => {
      ctx.fillStyle = '#0c4a6e';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
      ctx.lineWidth = 2;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DESTINO (PVW)', w / 2, h / 2);
    };

    switch (type) {
      case 'fade': {
        ctx.save();
        ctx.globalAlpha = 1 - p;
        drawSceneA();
        ctx.globalAlpha = p;
        drawSceneB();
        ctx.restore();
        break;
      }
      case 'slide': {
        const dir = customConfig?.slideDirection || 'left';
        ctx.save();
        let xA = 0, xB = 0;
        if (dir === 'left') {
          xA = -p * w;
          xB = (1 - p) * w;
        } else {
          xA = p * w;
          xB = -(1 - p) * w;
        }
        ctx.save();
        ctx.translate(xA, 0);
        drawSceneA();
        ctx.restore();

        ctx.save();
        ctx.translate(xB, 0);
        drawSceneB();
        ctx.restore();

        // Divider
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        const lineX = dir === 'left' ? xB : xB + w;
        ctx.moveTo(lineX, 0);
        ctx.lineTo(lineX, h);
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'wipe': {
        const dir = customConfig?.wipeDirection || 'horizontal';
        ctx.save();
        drawSceneA();

        ctx.beginPath();
        if (dir === 'horizontal') {
          const split = p * w;
          ctx.rect(0, 0, split, h);
          ctx.clip();
          drawSceneB();
          ctx.restore();
          ctx.save();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(split, 0);
          ctx.lineTo(split, h);
          ctx.stroke();
        } else if (dir === 'iris') {
          const maxR = Math.hypot(w, h) / 2;
          const r = p * maxR;
          ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
          ctx.clip();
          drawSceneB();
          ctx.restore();
          ctx.save();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          const split = p * h;
          ctx.rect(0, 0, w, split);
          ctx.clip();
          drawSceneB();
          ctx.restore();
          ctx.save();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, split);
          ctx.lineTo(w, split);
          ctx.stroke();
        }
        ctx.restore();
        break;
      }
      case 'stinger': {
        ctx.save();
        const cutPoint = this.resolveStingerCutPoint(customConfig);
        if (p < cutPoint) {
          drawSceneA();
        } else {
          drawSceneB();
        }

        const useCustomClip = this.isCustomVideoStinger(customConfig);
        const stingerVideo = useCustomClip
          ? this.preloadStingerAsset(customConfig!.stingerCustomClip!.dataUrl)
          : null;

        if (stingerVideo && stingerVideo.readyState >= 2 && stingerVideo.videoWidth > 0) {
          if (!this.activeTransition && stingerVideo.paused) {
            const dur =
              Number.isFinite(stingerVideo.duration) && stingerVideo.duration > 0
                ? stingerVideo.duration
                : 1;
            const targetTime = Math.max(0, Math.min(dur - 0.02, p * dur));
            if (Math.abs(stingerVideo.currentTime - targetTime) > 0.08 && !stingerVideo.seeking) {
              try {
                stingerVideo.currentTime = targetTime;
              } catch {}
            }
          }
          const alphaIn = Math.min(1, p / 0.14);
          const alphaOut = Math.min(1, (1 - p) / 0.14);
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, Math.min(alphaIn, alphaOut)));
          this.drawMediaAspectFitted(
            ctx,
            stingerVideo,
            stingerVideo.videoWidth,
            stingerVideo.videoHeight,
            0,
            0,
            w,
            h,
            'fill'
          );
          ctx.restore();
        } else {
          // Stinger Ribbon
          const travel = p * (w + 120) - 60;
          const ribbonW = w * 0.4;
          ctx.beginPath();
          ctx.moveTo(travel - 20, 0);
          ctx.lineTo(travel + ribbonW - 20, 0);
          ctx.lineTo(travel + ribbonW + 20, h);
          ctx.lineTo(travel + 20, h);
          ctx.closePath();
          ctx.fillStyle = '#0284c7';
          ctx.fill();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        ctx.restore();
        break;
      }
      case 'zoom': {
        ctx.save();
        const scaleA = 1 + p * 0.18;
        ctx.save();
        ctx.globalAlpha = 1 - p;
        ctx.translate(w / 2, h / 2);
        ctx.scale(scaleA, scaleA);
        ctx.translate(-w / 2, -h / 2);
        drawSceneA();
        ctx.restore();

        const scaleB = 0.85 + p * 0.15;
        ctx.save();
        ctx.globalAlpha = p;
        ctx.translate(w / 2, h / 2);
        ctx.scale(scaleB, scaleB);
        ctx.translate(-w / 2, -h / 2);
        drawSceneB();
        ctx.restore();
        ctx.restore();
        break;
      }
      default: {
        // Cut
        if (p < 0.5) drawSceneA();
        else drawSceneB();
        break;
      }
    }
  }

  /**
   * Renders a live scaled 16:9 thumbnail preview of an entire StudioScene composition
   * (including layer hierarchy, transforms, visibility, crops, LUTs & color grading).
   */
  public renderSceneThumbnail(
    targetCanvas: HTMLCanvasElement,
    scene: StudioScene
  ): void {
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;
    const w = targetCanvas.width;
    const h = targetCanvas.height;
    if (w <= 0 || h <= 0 || typeof document === 'undefined') return;

    if (!this.sceneThumbCanvas) {
      this.sceneThumbCanvas = document.createElement('canvas');
      this.sceneThumbCanvas.width = 1920;
      this.sceneThumbCanvas.height = 1080;
      this.sceneThumbCtx = this.sceneThumbCanvas.getContext('2d');
    }

    if (!this.sceneThumbCanvas || !this.sceneThumbCtx) return;

    this.suppressMediaAutoRegister = true;
    try {
      this.renderComposition(
        this.sceneThumbCanvas,
        this.sceneThumbCtx,
        'horizontal',
        scene,
        null,
        [],
        null
      );
    } finally {
      this.suppressMediaAutoRegister = false;
    }

    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(this.sceneThumbCanvas, 0, 0, w, h);
    ctx.restore();
  }

  /**
   * Renders a live scaled 16:9 thumbnail preview of any individual studio input/source
   * for the vMix-style Live Inputs multiview grid.
   */
  public renderSourceThumbnail(
    targetCanvas: HTMLCanvasElement,
    source: StudioSource
  ): void {
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;
    const w = targetCanvas.width;
    const h = targetCanvas.height;
    if (w <= 0 || h <= 0) return;

    ctx.fillStyle = '#07090e';
    ctx.fillRect(0, 0, w, h);

    if (source.type === 'media_audio' || source.type === 'audio_input') {
      const ch = source.audioChannelId ? audioMixer.getChannel(source.audioChannelId) : undefined;
      const samples = ch?.waveformSamples;
      const peak = ch?.peakLevel ?? 0;
      const isMuted = ch?.muted ?? false;
      const isAudioLive = Boolean(ch && !isMuted && peak > 0.008);

      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, source.type === 'audio_input' ? '#0c1f1c' : '#0f172a');
      grad.addColorStop(1, '#07090e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      const bars = 24;
      const barW = (w - 40) / bars;
      for (let i = 0; i < bars; i++) {
        let mag = 0.06;
        if (!isMuted && samples && samples.length > 0) {
          const sampleIdx = Math.min(samples.length - 1, Math.floor((i / bars) * samples.length));
          mag = Math.max(0.06, Math.min(1, Math.abs(samples[sampleIdx])));
        } else if (!isMuted && peak > 0.005) {
          mag = Math.max(0.06, Math.min(1, peak));
        }
        const barH = Math.max(3, mag * (h * 0.44));
        const bx = 20 + i * barW;
        const by = h * 0.55 - barH / 2;
        ctx.fillStyle = isMuted
          ? '#64748b'
          : isAudioLive
          ? source.type === 'audio_input'
            ? '#10b981'
            : '#38bdf8'
          : '#334155';
        ctx.fillRect(bx + 1, by, Math.max(2, barW - 3), barH);
      }

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(source.name || 'Entrada de Áudio', w / 2, h * 0.22);
      ctx.fillStyle = isMuted ? '#f87171' : isAudioLive ? '#34d399' : '#94a3b8';
      ctx.font = 'bold 10px "JetBrains Mono", monospace';
      ctx.fillText(
        isMuted ? 'MUDO' : isAudioLive ? 'ÁUDIO ATIVO' : 'SEM SINAL',
        w / 2,
        h * 0.84
      );
      return;
    }

    const cg = source.colorGrading;
    const hasChroma = Boolean(source.filters?.chromaKeyEnabled);

    if (hasChroma) {
      // Subtle dark checkerboard behind keyed thumbnails so green-screen transparency is visible
      const sq = 12;
      for (let cy = 0; cy < h; cy += sq) {
        for (let cx = 0; cx < w; cx += sq) {
          const isEven = ((cx / sq) + (cy / sq)) % 2 === 0;
          ctx.fillStyle = isEven ? '#0f172a' : '#1e293b';
          ctx.fillRect(cx, cy, sq, sq);
        }
      }
    }

    const useGpuThumb =
      typeof document !== 'undefined' && hasActiveColorGrading(cg, source.filters);
    let drewThumbWithGpu = false;
    if (useGpuThumb) {
      const gw = Math.max(1, Math.min(640, Math.round(w)));
      const gh = Math.max(1, Math.min(360, Math.round(h)));
      if (!this.sourceGradeCanvas) {
        this.sourceGradeCanvas = document.createElement('canvas');
        this.sourceGradeCanvas.width = gw;
        this.sourceGradeCanvas.height = gh;
        this.sourceGradeCtx = this.sourceGradeCanvas.getContext('2d');
      } else if (
        this.sourceGradeCanvas.width !== gw ||
        this.sourceGradeCanvas.height !== gh
      ) {
        this.sourceGradeCanvas.width = gw;
        this.sourceGradeCanvas.height = gh;
      }

      if (this.sourceGradeCtx && this.sourceGradeCanvas) {
        this.sourceGradeCtx.clearRect(0, 0, gw, gh);
        this.sourceGradeCtx.save();
        this.sourceGradeCtx.scale(gw / 1920, gh / 1080);
        this.drawSourceContent(this.sourceGradeCtx, source, 0, 0, 1920, 1080, true);
        this.sourceGradeCtx.restore();

        try {
          const graded = gpuColorGrader.gradeCanvas(
            this.sourceGradeCanvas,
            cg,
            source.filters
          );
          if (graded) {
            ctx.save();
            ctx.filter =
              source.filters?.blurEnabled && source.filters.blurRadius > 0
                ? `blur(${Math.min(6, source.filters.blurRadius * 0.25)}px)`
                : 'none';
            ctx.drawImage(
              graded.canvas,
              graded.sx,
              graded.sy,
              graded.sw,
              graded.sh,
              0,
              0,
              w,
              h
            );
            ctx.restore();
            drewThumbWithGpu = true;
          }
        } catch {
          this.sourceGradeCanvas = null;
          this.sourceGradeCtx = null;
        }
      }
    }

    if (!drewThumbWithGpu) {
      ctx.save();

      const filters: string[] = [];
      if (cg && cg.enabled) {
        const avgLumaShift = cg.lift.luma * 15 + cg.gamma.luma * 25 + cg.gain.luma * 25;
        const contrastVal = Math.max(0, 100 + cg.contrast);
        const brightnessVal = Math.max(
          0,
          100 + cg.brightness + cg.exposure * 25 + avgLumaShift
        );
        const saturationVal = Math.max(0, 100 + cg.saturation);
        filters.push(
          `contrast(${contrastVal}%) brightness(${brightnessVal}%) saturate(${saturationVal}%) hue-rotate(${cg.hue}deg)`
        );
      }
      if (source.filters?.blurEnabled && source.filters.blurRadius > 0) {
        filters.push(`blur(${Math.min(6, source.filters.blurRadius * 0.25)}px)`);
      }
      ctx.filter = filters.length > 0 ? filters.join(' ') : 'none';

      ctx.scale(w / 1920, h / 1080);
      this.drawSourceContent(ctx, source, 0, 0, 1920, 1080, true);
      ctx.restore();

      if (cg && cg.enabled) {
        const avgR = cg.lift.r * 0.4 + cg.gamma.r * 0.6 + cg.gain.r * 0.5;
        const avgG = cg.lift.g * 0.4 + cg.gamma.g * 0.6 + cg.gain.g * 0.5;
        const avgB = cg.lift.b * 0.4 + cg.gamma.b * 0.6 + cg.gain.b * 0.5;
        const mag = Math.max(Math.abs(avgR), Math.abs(avgG), Math.abs(avgB));
        if (mag > 0.01) {
          ctx.save();
          ctx.globalCompositeOperation = 'color';
          ctx.globalAlpha = Math.min(0.55, mag * 0.85);
          const rByte = Math.round(Math.min(255, Math.max(0, 128 + avgR * 255)));
          const gByte = Math.round(Math.min(255, Math.max(0, 128 + avgG * 255)));
          const bByte = Math.round(Math.min(255, Math.max(0, 128 + avgB * 255)));
          ctx.fillStyle = `rgb(${rByte}, ${gByte}, ${bByte})`;
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        }
      }
    }
  }

  private drawSourceContent(
    ctx: CanvasRenderingContext2D,
    source: StudioSource,
    x: number,
    y: number,
    w: number,
    h: number,
    isHorizontal: boolean
  ): void {
    const videoEl = this.videoElements.get(source.id);

    if (videoEl && videoEl.readyState >= 2) {
      // Draw live video frame from webcam / screen capture
      try {
        const flipV = Boolean(source.captureConfig?.flipVertical);
        ctx.save();
        if (flipV) {
          ctx.translate(0, y * 2 + h);
          ctx.scale(1, -1);
        }
        if (videoEl.videoWidth > 0 && videoEl.videoHeight > 0 && (!isHorizontal || source.mediaConfig?.aspectFit)) {
          ctx.beginPath();
          ctx.rect(x, y, w, h);
          ctx.clip();
          this.drawMediaAspectFitted(
            ctx,
            videoEl,
            videoEl.videoWidth,
            videoEl.videoHeight,
            x,
            y,
            w,
            h,
            source.mediaConfig?.aspectFit ?? 'fill'
          );
        } else {
          ctx.drawImage(videoEl, x, y, w, h);
        }
        ctx.restore();
        return;
      } catch {
        // Fallback to graphic
      }
    }

    // If source type is camera, screen, NDI, or color_bars without live device:
    switch (source.type) {
      case 'camera':
        this.renderCameraStudioBackdrop(ctx, source, x, y, w, h, isHorizontal);
        break;

      case 'ndi':
        this.renderNdiNetworkBackdrop(ctx, source, x, y, w, h, isHorizontal);
        break;

      case 'screen':
      case 'window':
        this.renderScreenCaptureBackdrop(ctx, source, x, y, w, h);
        break;

      case 'color_bars':
        this.renderColorOrBarsPattern(ctx, source, x, y, w, h);
        break;

      case 'text':
      case 'lower_third':
        this.renderTextLayer(ctx, source, x, y, w, h);
        break;

      case 'powerpoint':
      case 'photos':
      case 'image_sequence':
        this.renderPowerPointSlide(ctx, source, x, y, w, h, isHorizontal);
        break;

      case 'image':
        this.renderImageLayer(ctx, source, x, y, w, h);
        break;

      case 'media_video':
      case 'video_playlist':
        this.renderVideoFileLayer(ctx, source, x, y, w, h);
        break;

      case 'media_audio':
      case 'audio_input':
        // Audio-only sources do not occlude underlying video layers on the program canvas
        break;

      case 'stream_srt':
      case 'rtmp_feed':
        this.renderStreamFeedBackdrop(ctx, source, x, y, w, h);
        break;

      case 'video_call':
      case 'meeting_app':
        this.renderCallBackdrop(ctx, source, x, y, w, h);
        break;

      case 'browser':
        this.renderBrowserBackdrop(ctx, source, x, y, w, h);
        break;

      case 'virtual_set':
        this.renderVirtualSetBackdrop(ctx, source, x, y, w, h);
        break;

      case 'telestrator':
        this.renderTelestratorOverlay(ctx, source, x, y, w, h);
        break;

      case 'mix':
      case 'instant_replay':
      case 'video_delay':
      case 'aux_output':
        this.renderUtilityRoutingBackdrop(ctx, source, x, y, w, h);
        break;

      default:
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '24px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(source.name, x + 20, y + 40);
        break;
    }
  }

  private drawMediaAspectFitted(
    ctx: CanvasRenderingContext2D,
    media: HTMLImageElement | HTMLVideoElement,
    mediaW: number,
    mediaH: number,
    x: number,
    y: number,
    w: number,
    h: number,
    aspectFit: 'contain' | 'fill'
  ): void {
    const safeMW = Math.max(1, mediaW);
    const safeMH = Math.max(1, mediaH);
    const mediaRatio = safeMW / safeMH;
    const boxRatio = w / Math.max(1, h);

    let dw = w;
    let dh = h;
    let dx = x;
    let dy = y;

    if (aspectFit === 'fill') {
      if (mediaRatio > boxRatio) {
        dh = h;
        dw = h * mediaRatio;
        dx = x + (w - dw) / 2;
      } else {
        dw = w;
        dh = w / mediaRatio;
        dy = y + (h - dh) / 2;
      }
    } else {
      if (mediaRatio > boxRatio) {
        dw = w;
        dh = w / mediaRatio;
        dy = y + (h - dh) / 2;
      } else {
        dh = h;
        dw = h * mediaRatio;
        dx = x + (w - dw) / 2;
      }
    }

    ctx.drawImage(media, dx, dy, dw, dh);
  }

  private renderImageLayer(
    ctx: CanvasRenderingContext2D,
    source: StudioSource,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    const fit = source.mediaConfig?.aspectFit ?? 'contain';
    const img = source.mediaUrl ? this.getOrLoadImage(source.mediaUrl) : null;

    if (img) {
      this.drawMediaAspectFitted(ctx, img, img.naturalWidth, img.naturalHeight, x, y, w, h, fit);
    } else {
      ctx.fillStyle = '#0b0e14';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(source.name || 'Imagem', x + w / 2, y + h / 2);
    }

    ctx.restore();
  }

  private renderVideoFileLayer(
    ctx: CanvasRenderingContext2D,
    source: StudioSource,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    let videoEl = this.mediaVideoElements.get(source.id);
    if (!videoEl && source.mediaUrl && !this.suppressMediaAutoRegister) {
      videoEl = this.registerVideoFile(
        source.id,
        source.mediaUrl,
        source.mediaConfig?.loop ?? true,
        source.mediaConfig?.isPlaying ?? true
      );
    }

    const fit = source.mediaConfig?.aspectFit ?? 'contain';
    if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
      this.drawMediaAspectFitted(
        ctx,
        videoEl,
        videoEl.videoWidth,
        videoEl.videoHeight,
        x,
        y,
        w,
        h,
        fit
      );
    } else {
      ctx.fillStyle = '#080a0f';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 20px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        source.mediaUrl ? `Carregando vídeo: ${source.name}` : `Vídeo: ${source.name}`,
        x + w / 2,
        y + h / 2
      );
    }

    ctx.restore();
  }

  private renderNdiNetworkBackdrop(
    ctx: CanvasRenderingContext2D,
    source: StudioSource,
    x: number,
    y: number,
    w: number,
    h: number,
    _isHorizontal: boolean
  ): void {
    ctx.fillStyle = '#090d14';
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 24, y + 24, w - 48, h - 48);

    const ndi = source.ndiConfig;
    const feedName = ndi?.sourceName || source.name;
    const ipAddr = ndi?.ipAddress || 'Endereço não informado';

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NDI® · SEM SINAL DE REDE', x + w / 2, y + h * 0.42);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(feedName, x + w / 2, y + h * 0.52);

    ctx.fillStyle = '#64748b';
    ctx.font = '15px "JetBrains Mono", monospace';
    ctx.fillText(
      `${ipAddr} · Sem fluxo de vídeo recebido neste navegador`,
      x + w / 2,
      y + h * 0.62
    );
  }

  private renderCameraStudioBackdrop(
    ctx: CanvasRenderingContext2D,
    source: StudioSource,
    x: number,
    y: number,
    w: number,
    h: number,
    _isHorizontal: boolean
  ): void {
    ctx.fillStyle = '#090d14';
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 24, y + 24, w - 48, h - 48);

    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CÂMERA · SEM SINAL DE VÍDEO', x + w / 2, y + h * 0.43);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(source.name || 'Câmera', x + w / 2, y + h * 0.53);

    ctx.fillStyle = '#64748b';
    ctx.font = '15px "JetBrains Mono", monospace';
    ctx.fillText(
      'Reconecte a câmera USB ou autorize o dispositivo nas opções da fonte',
      x + w / 2,
      y + h * 0.62
    );
  }

  private renderScreenCaptureBackdrop(
    ctx: CanvasRenderingContext2D,
    source: StudioSource,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    ctx.fillStyle = '#090d14';
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 24, y + 24, w - 48, h - 48);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CAPTURA DE TELA · SEM FLUXO ATIVO', x + w / 2, y + h * 0.43);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(source.name || 'Captura', x + w / 2, y + h * 0.53);

    ctx.fillStyle = '#64748b';
    ctx.font = '15px "JetBrains Mono", monospace';
    ctx.fillText(
      'Inicie ou recarregue o compartilhamento de tela/janela nas opções',
      x + w / 2,
      y + h * 0.62
    );
  }

  private renderColorOrBarsPattern(
    ctx: CanvasRenderingContext2D,
    source: StudioSource,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    const pattern = source.colorPattern ?? 'smpte';
    if (pattern === 'solid') {
      ctx.fillStyle = source.solidColor || '#0f172a';
      ctx.fillRect(x, y, w, h);
      return;
    }
    if (pattern === 'gradient') {
      const grad = ctx.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, source.solidColor || '#312e81');
      grad.addColorStop(0.5, '#0f172a');
      grad.addColorStop(1, '#0284c7');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);
      return;
    }
    if (pattern === 'ebu') {
      const ebuCols = ['#ffffff', '#ffff00', '#00ffff', '#00ff00', '#ff00ff', '#ff0000', '#0000ff', '#000000'];
      const bw = w / ebuCols.length;
      for (let i = 0; i < ebuCols.length; i++) {
        ctx.fillStyle = ebuCols[i];
        ctx.fillRect(x + i * bw, y, bw + 1, h);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(x + 24, y + h - 54, 340, 32);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px "JetBrains Mono", monospace';
      ctx.fillText('EBU 100% FULL-FIELD BARS', x + 36, y + h - 32);
      return;
    }
    this.renderSmpteColorBars(ctx, x, y, w, h);
  }

  private renderStreamFeedBackdrop(
    ctx: CanvasRenderingContext2D,
    source: StudioSource,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    const streamUrl = source.streamConfig?.url || source.youtubeConfig?.url || '';
    if (
      streamUrl &&
      /^https?:\/\/.+\.(mp4|webm|ogg|m3u8)(\?.*)?$/i.test(streamUrl) &&
      !this.suppressMediaAutoRegister
    ) {
      let mediaEl = this.mediaVideoElements.get(source.id);
      if (!mediaEl) {
        mediaEl = this.registerVideoFile(source.id, streamUrl, true, true);
      }
      if (mediaEl && mediaEl.readyState >= 2 && mediaEl.videoWidth > 0) {
        this.drawMediaAspectFitted(
          ctx,
          mediaEl,
          mediaEl.videoWidth,
          mediaEl.videoHeight,
          x,
          y,
          w,
          h,
          'contain'
        );
        return;
      }
    }

    ctx.fillStyle = '#090d14';
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 24, y + 24, w - 48, h - 48);

    const isYoutube = Boolean(source.youtubeConfig);
    const proto = isYoutube
      ? 'YOUTUBE'
      : source.streamConfig?.protocol || (source.type === 'rtmp_feed' ? 'RTMP' : 'SRT');

    ctx.fillStyle = isYoutube ? '#f87171' : '#94a3b8';
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      isYoutube ? 'YOUTUBE · EMBED EXTERNO' : `${proto} · AGUARDANDO FLUXO DE VÍDEO`,
      x + w / 2,
      y + h * 0.42
    );

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(source.name || 'Stream', x + w / 2, y + h * 0.52);

    ctx.fillStyle = '#64748b';
    ctx.font = '14px "JetBrains Mono", monospace';
    ctx.fillText(
      streamUrl || 'URL de stream não informada',
      x + w / 2,
      y + h * 0.62
    );
  }

  private renderCallBackdrop(
    ctx: CanvasRenderingContext2D,
    source: StudioSource,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    const guest = source.callConfig?.guestName || source.name;

    ctx.fillStyle = '#090d14';
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 24, y + 24, w - 48, h - 48);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CHAMADA DE VÍDEO · SEM FLUXO ATIVO', x + w / 2, y + h * 0.42);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(guest, x + w / 2, y + h * 0.53);

    ctx.fillStyle = '#64748b';
    ctx.font = '14px "JetBrains Mono", monospace';
    ctx.fillText(
      'Capture a aba ou janela da chamada nas opções desta fonte',
      x + w / 2,
      y + h * 0.62
    );
  }

  private renderBrowserBackdrop(
    ctx: CanvasRenderingContext2D,
    source: StudioSource,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    ctx.fillStyle = '#090d14';
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 24, y + 24, w - 48, h - 48);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 18px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NAVEGADOR WEB · EMBED NÃO CAPTURADO NO CANVAS', x + w / 2, y + h * 0.42);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(source.name || 'Navegador Web', x + w / 2, y + h * 0.52);

    ctx.fillStyle = '#64748b';
    ctx.font = '14px "JetBrains Mono", monospace';
    ctx.fillText(source.browserUrl || 'Sem URL configurada', x + w / 2, y + h * 0.61);
  }

  private renderVirtualSetBackdrop(
    ctx: CanvasRenderingContext2D,
    source: StudioSource,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, '#1e1b4b');
    grad.addColorStop(0.58, '#0f172a');
    grad.addColorStop(1, '#020617');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    // Perspective floor grid for 3D virtual stage look
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
    ctx.lineWidth = 1.5;
    const horizonY = y + h * 0.58;
    ctx.beginPath();
    ctx.moveTo(x, horizonY);
    ctx.lineTo(x + w, horizonY);
    for (let i = -6; i <= 6; i++) {
      ctx.moveTo(x + w / 2 + i * 40, horizonY);
      ctx.lineTo(x + w / 2 + i * 240, y + h);
    }
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 24px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`CENÁRIO VIRTUAL 3D · ${source.name.toUpperCase()}`, x + w / 2, y + h * 0.42);
  }

  private renderTelestratorOverlay(
    _ctx: CanvasRenderingContext2D,
    _source: StudioSource,
    _x: number,
    _y: number,
    _w: number,
    _h: number
  ): void {
    // Transparent Telestrator layer: live user drawings render via renderTelestrator()
  }

  private renderUtilityRoutingBackdrop(
    ctx: CanvasRenderingContext2D,
    source: StudioSource,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    const labelMap: Record<string, { badge: string; accent: string; sub: string }> = {
      mix: { badge: 'SUB-MIXER / M/E', accent: '#f59e0b', sub: 'SWITCHER AUXILIAR INTERNO' },
      instant_replay: { badge: 'REPLAY INSTANTÂNEO', accent: '#06b6d4', sub: 'BUFFER SLOW-MOTION 50% / 100%' },
      video_delay: {
        badge: 'ATRASO DE VÍDEO',
        accent: '#06b6d4',
        sub: `BUFFER DELAY: ${source.delayMs ?? 3000} ms`,
      },
      aux_output: {
        badge: 'ROTEAMENTO AUX',
        accent: '#06b6d4',
        sub: `DESTINO: ${source.auxTarget || 'SAÍDA PROGRAM / NDI'}`,
      },
    };
    const meta = labelMap[source.type] || {
      badge: source.type.toUpperCase(),
      accent: '#38bdf8',
      sub: 'FONTE DE ROTEAMENTO',
    };

    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, '#08141e');
    grad.addColorStop(1, '#090b10');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = meta.accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 28, y + 28, w - 56, h - 56);

    ctx.fillStyle = meta.accent;
    ctx.font = 'bold 26px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.badge, x + w / 2, y + h * 0.42);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(source.name, x + w / 2, y + h * 0.53);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '16px "JetBrains Mono", monospace';
    ctx.fillText(meta.sub, x + w / 2, y + h * 0.63);
  }

  private renderSmpteColorBars(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
    // Standard 75% SMPTE color bars
    const colors75 = [
      '#bfbfbf', // 75% Gray
      '#bfbf00', // Yellow
      '#00bfbf', // Cyan
      '#00bf00', // Green
      '#bf00bf', // Magenta
      '#bf0000', // Red
      '#0000bf', // Blue
    ];

    const barWidth = w / colors75.length;
    const topHeight = h * 0.67;
    const middleHeight = h * 0.08;
    const bottomHeight = h * 0.25;

    // Top 67%: 7 Bars
    for (let i = 0; i < colors75.length; i++) {
      ctx.fillStyle = colors75[i];
      ctx.fillRect(x + i * barWidth, y, barWidth + 1, topHeight);
    }

    // Middle 8%: Cast Bars
    const castColors = ['#0000bf', '#131313', '#bf00bf', '#131313', '#00bfbf', '#131313', '#bfbfbf'];
    for (let i = 0; i < castColors.length; i++) {
      ctx.fillStyle = castColors[i];
      ctx.fillRect(x + i * barWidth, y + topHeight, barWidth + 1, middleHeight);
    }

    // Bottom 25%: I/Q, 100% White, -Black Pluge, +Black Pluge
    ctx.fillStyle = '#08213b'; // -I
    ctx.fillRect(x, y + topHeight + middleHeight, barWidth * 1.25, bottomHeight);

    ctx.fillStyle = '#ffffff'; // 100% White
    ctx.fillRect(x + barWidth * 1.25, y + topHeight + middleHeight, barWidth * 1.25, bottomHeight);

    ctx.fillStyle = '#32005a'; // +Q
    ctx.fillRect(x + barWidth * 2.5, y + topHeight + middleHeight, barWidth * 1.25, bottomHeight);

    ctx.fillStyle = '#131313'; // 7.5 IRE Black
    ctx.fillRect(x + barWidth * 3.75, y + topHeight + middleHeight, w - barWidth * 3.75, bottomHeight);

    // Pluge pulses
    ctx.fillStyle = '#000000'; // Superblack 0 IRE
    ctx.fillRect(x + barWidth * 4.75, y + topHeight + middleHeight, barWidth * 0.5, bottomHeight);

    ctx.fillStyle = '#262626'; // 11.5 IRE
    ctx.fillRect(x + barWidth * 5.5, y + topHeight + middleHeight, barWidth * 0.5, bottomHeight);

    // Calibration text
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.fillText('SMPTE COLOR BARS — 1000Hz TONE REF: -20 dBFS', x + 24, y + topHeight + middleHeight + bottomHeight - 20);
  }

  private renderTextLayer(
    ctx: CanvasRenderingContext2D,
    source: StudioSource,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    if (source.scoreboardConfig) {
      const layout = source.scoreboardConfig.layout;
      const sb = this.scoreboard;
      const teamAShort = sb?.teamA.shortName || 'CAS';
      const teamBShort = sb?.teamB.shortName || 'VIS';
      const scoreA = sb?.teamA.score ?? 0;
      const scoreB = sb?.teamB.score ?? 0;
      const periodShort = sb?.period || '1T';
      const clockText = sb
        ? `${String(sb.matchMinutes).padStart(2, '0')}:${String(sb.matchSeconds).padStart(2, '0')}`
        : '00:00';

      ctx.save();
      if (layout === 'clock_only') {
        const bw = 240;
        const bh = 62;
        const bx = x + 48;
        const by = y + 40;
        ctx.fillStyle = 'rgba(11, 14, 20, 0.9)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, bw, bh);
        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 16px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(periodShort.slice(0, 6), bx + 16, by + bh / 2);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 28px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillText(clockText, bx + bw - 16, by + bh / 2);
      } else if (layout === 'large_scoreboard') {
        const bw = Math.min(w - 80, 960);
        const bh = 160;
        const bx = x + (w - bw) / 2;
        const by = y + 80;
        ctx.fillStyle = 'rgba(11, 14, 20, 0.94)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.6)';
        ctx.lineWidth = 3;
        ctx.strokeRect(bx, by, bw, bh);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sb?.teamA.name || 'CASA', bx + bw * 0.22, by + bh * 0.45);
        ctx.fillText(sb?.teamB.name || 'VISITANTE', bx + bw * 0.78, by + bh * 0.45);
        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 54px "JetBrains Mono", monospace';
        ctx.fillText(`${scoreA}  -  ${scoreB}`, bx + bw * 0.5, by + bh * 0.44);
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 20px "JetBrains Mono", monospace';
        ctx.fillText(`${periodShort} · ${clockText}`, bx + bw * 0.5, by + bh * 0.8);
      } else {
        const bw = 560;
        const bh = 64;
        const bx = x + 48;
        const by = y + 40;
        ctx.fillStyle = 'rgba(11, 14, 20, 0.92)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(bx, by, 8, bh);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 22px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${teamAShort}  ${scoreA}   ×   ${scoreB}  ${teamBShort}`, bx + 26, by + bh / 2);
        ctx.fillStyle = '#38bdf8';
        ctx.textAlign = 'right';
        ctx.fillText(`${periodShort.slice(0, 4)}  ${clockText}`, bx + bw - 22, by + bh / 2);
      }
      ctx.restore();
      return;
    }

    let text = source.textContent || (source.type === 'lower_third' ? source.name : 'KONTRAST LIVE STUDIO');
    const style = source.textStyle || {
      fontSize: 22,
      color: '#ffffff',
      bgColor: 'rgba(15, 23, 42, 0.8)',
      fontFamily: 'Plus Jakarta Sans',
      bold: true,
      align: 'left' as const,
    };

    if (style.transformCase === 'uppercase') text = text.toUpperCase();
    else if (style.transformCase === 'lowercase') text = text.toLowerCase();
    else if (style.transformCase === 'capitalize') {
      text = text.replace(/\b\w/g, (c) => c.toUpperCase());
    }

    ctx.save();
    const bgAlpha = style.bgOpacity !== undefined ? Math.max(0, Math.min(1, style.bgOpacity / 100)) : 1;
    if (style.bgColor && bgAlpha > 0) {
      ctx.globalAlpha = bgAlpha;
      ctx.fillStyle = style.bgColor;
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(x, y, w, h, 6);
      } else {
        ctx.rect(x, y, w, h);
      }
      ctx.fill();
    }

    const fgAlpha = style.opacity !== undefined ? Math.max(0, Math.min(1, style.opacity / 100)) : 1;
    ctx.globalAlpha = fgAlpha;
    ctx.fillStyle = style.color;
    ctx.font = `${style.bold ? 'bold ' : ''}${Math.min(style.fontSize, 240)}px "${style.fontFamily}", sans-serif`;

    const vAlign = style.verticalAlign ?? 'middle';
    ctx.textBaseline = vAlign === 'top' ? 'top' : vAlign === 'bottom' ? 'bottom' : 'middle';

    let tx = x + 16;
    if (style.align === 'center') tx = x + w / 2;
    if (style.align === 'right') tx = x + w - 16;

    let ty = y + h / 2;
    if (vAlign === 'top') ty = y + 16;
    if (vAlign === 'bottom') ty = y + h - 16;

    ctx.textAlign = style.align;
    if (style.outline) {
      ctx.lineWidth = Math.max(2, Math.round(Math.min(style.fontSize, 240) * 0.06));
      ctx.strokeStyle = '#000000';
      ctx.strokeText(text, tx, ty);
    }
    ctx.fillText(text, tx, ty);
    ctx.restore();
  }

  private getOrLoadImage(url: string): HTMLImageElement | null {
    if (!url) return null;
    const existing = this.imageCache.get(url);
    if (existing) {
      return existing.complete && existing.naturalWidth > 0 ? existing : null;
    }
    const img = new Image();
    const isLocalUrl = url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('/');
    if (!isLocalUrl) {
      img.crossOrigin = 'anonymous';
      img.onerror = () => {
        // Retry without CORS if remote server omits Access-Control-Allow-Origin
        if (img.crossOrigin) {
          const fallbackImg = new Image();
          fallbackImg.src = url;
          this.imageCache.set(url, fallbackImg);
        }
      };
    }
    img.src = url;
    this.imageCache.set(url, img);
    return img.complete && img.naturalWidth > 0 ? img : null;
  }

  private wrapSlideText(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number
  ): string[] {
    if (!text) return [];
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  private renderPowerPointSlide(
    ctx: CanvasRenderingContext2D,
    source: StudioSource,
    x: number,
    y: number,
    w: number,
    h: number,
    isHorizontal: boolean
  ): void {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    const deck = source.powerpointConfig;
    if (!deck || !deck.slides || deck.slides.length === 0) {
      ctx.fillStyle = '#080a0f';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('PowerPoint Deck — Nenhum slide carregado', x + w / 2, y + h / 2);
      ctx.restore();
      return;
    }

    const safeIdx = Math.min(Math.max(0, deck.currentSlideIndex), deck.slides.length - 1);
    const slide = deck.slides[safeIdx];

    // Compute 16:9 slide surface inside bounds when aspectFit === 'contain'
    let sx = x;
    let sy = y;
    let sw = w;
    let sh = h;

    if (deck.aspectFit === 'contain') {
      ctx.fillStyle = '#05070b';
      ctx.fillRect(x, y, w, h);

      const targetRatio = 16 / 9;
      const boxRatio = w / Math.max(1, h);
      if (boxRatio > targetRatio) {
        sh = h;
        sw = h * targetRatio;
        sx = x + (w - sw) / 2;
      } else {
        sw = w;
        sh = w / targetRatio;
        sy = y + (h - sh) / 2;
      }
    }

    // Full-slide image mode (exported PNG/JPG deck)
    if (slide.fullSlideImageUrl) {
      const img = this.getOrLoadImage(slide.fullSlideImageUrl);
      if (img) {
        if (deck.aspectFit === 'fill') {
          const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
          const boxRatio = sw / Math.max(1, sh);
          let dw = sw;
          let dh = sh;
          let dx = sx;
          let dy = sy;
          if (imgRatio > boxRatio) {
            dh = sh;
            dw = sh * imgRatio;
            dx = sx + (sw - dw) / 2;
          } else {
            dw = sw;
            dh = sw / imgRatio;
            dy = sy + (sh - dh) / 2;
          }
          ctx.drawImage(img, dx, dy, dw, dh);
        } else {
          ctx.drawImage(img, sx, sy, sw, sh);
        }
      } else {
        ctx.fillStyle = '#0b1220';
        ctx.fillRect(sx, sy, sw, sh);
        ctx.fillStyle = '#64748b';
        ctx.font = '20px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`Carregando Slide ${safeIdx + 1}...`, sx + sw / 2, sy + sh / 2);
      }

      // Subtle slide counter in corner
      ctx.fillStyle = 'rgba(8, 10, 15, 0.72)';
      ctx.fillRect(sx + sw - 120, sy + sh - 38, 104, 24);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${safeIdx + 1} / ${deck.slides.length}`, sx + sw - 68, sy + sh - 26);

      ctx.restore();
      return;
    }

    // Structured XML slide surface rendering
    const baseBg = slide.bgColor || '#0b1220';
    const accent = slide.accentColor || '#0ea5e9';
    const grad = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh);
    grad.addColorStop(0, baseBg);
    grad.addColorStop(1, '#060911');
    ctx.fillStyle = grad;
    ctx.fillRect(sx, sy, sw, sh);

    // Subtle radial spotlight
    const glow = ctx.createRadialGradient(
      sx + sw * 0.85,
      sy + sh * 0.15,
      20,
      sx + sw * 0.85,
      sy + sh * 0.15,
      sw * 0.65
    );
    glow.addColorStop(0, 'rgba(14, 165, 233, 0.16)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx, sy, sw, sh);

    // Top accent bar
    ctx.fillStyle = accent;
    ctx.fillRect(sx, sy, sw, Math.max(4, sh * 0.008));

    const padX = sw * 0.065;
    const padY = sh * 0.09;
    const hasEmbeddedImage = Boolean(slide.imageUrls && slide.imageUrls.length > 0);
    const hasText = Boolean(slide.title) || slide.bullets.length > 0;

    // Image-only PPTX slide
    if (hasEmbeddedImage && !hasText) {
      const img = this.getOrLoadImage(slide.imageUrls![0]);
      if (img) {
        const availW = sw - padX * 2;
        const availH = sh - padY * 2;
        const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
        let dw = availW;
        let dh = dw / imgRatio;
        if (dh > availH) {
          dh = availH;
          dw = dh * imgRatio;
        }
        ctx.drawImage(img, sx + (sw - dw) / 2, sy + (sh - dh) / 2, dw, dh);
      }
      ctx.restore();
      return;
    }

    // Text zone width (narrower if embedded image is displayed on the right)
    const textZoneW = hasEmbeddedImage ? sw * 0.52 : sw - padX * 2;
    let cursorY = sy + padY;

    // Header badge + Slide number
    ctx.fillStyle = 'rgba(14, 165, 233, 0.18)';
    const badgeH = Math.max(22, sh * 0.038);
    ctx.fillRect(sx + padX, cursorY, Math.min(240, sw * 0.24), badgeH);
    ctx.fillStyle = '#38bdf8';
    ctx.font = `bold ${Math.round(sh * 0.019)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      `SLIDE ${safeIdx + 1} / ${deck.slides.length}`,
      sx + padX + 12,
      cursorY + badgeH / 2
    );

    cursorY += badgeH + sh * 0.045;

    // Title
    if (slide.title) {
      const titleFontPx = Math.max(22, Math.round(sw * (isHorizontal ? 0.036 : 0.042)));
      ctx.fillStyle = '#f8fafc';
      ctx.font = `bold ${titleFontPx}px "Plus Jakarta Sans", sans-serif`;
      ctx.textBaseline = 'top';
      const titleLines = this.wrapSlideText(ctx, slide.title, textZoneW);
      const titleLineHeight = titleFontPx * 1.22;

      for (const line of titleLines.slice(0, 3)) {
        ctx.fillText(line, sx + padX, cursorY);
        cursorY += titleLineHeight;
      }

      // Accent rule under title
      cursorY += sh * 0.015;
      ctx.fillStyle = accent;
      ctx.fillRect(sx + padX, cursorY, Math.min(120, textZoneW * 0.28), 3);
      cursorY += sh * 0.05;
    }

    // Bullets
    if (slide.bullets.length > 0) {
      const bulletFontPx = Math.max(14, Math.round(sw * (isHorizontal ? 0.021 : 0.024)));
      const bulletLineHeight = bulletFontPx * 1.38;
      ctx.font = `500 ${bulletFontPx}px "Plus Jakarta Sans", sans-serif`;
      ctx.textBaseline = 'top';

      const maxY = sy + sh - padY * 0.9;
      for (const bullet of slide.bullets) {
        if (cursorY + bulletLineHeight > maxY) break;

        // Square accent bullet marker
        ctx.fillStyle = accent;
        const markerSize = Math.max(6, Math.round(bulletFontPx * 0.34));
        ctx.fillRect(
          sx + padX,
          cursorY + Math.round(bulletFontPx * 0.38),
          markerSize,
          markerSize
        );

        ctx.fillStyle = '#cbd5e1';
        const wrapped = this.wrapSlideText(ctx, bullet, textZoneW - markerSize - 18);
        for (const wLine of wrapped) {
          if (cursorY + bulletLineHeight > maxY) break;
          ctx.fillText(wLine, sx + padX + markerSize + 16, cursorY);
          cursorY += bulletLineHeight;
        }
        cursorY += sh * 0.018;
      }
    }

    // Embedded image panel on right side
    if (hasEmbeddedImage) {
      const img = this.getOrLoadImage(slide.imageUrls![0]);
      const imgZoneX = sx + padX + textZoneW + sw * 0.04;
      const imgZoneY = sy + padY + sh * 0.06;
      const imgZoneW = sx + sw - padX - imgZoneX;
      const imgZoneH = sh - padY * 2 - sh * 0.06;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(imgZoneX, imgZoneY, imgZoneW, imgZoneH);
      ctx.strokeRect(imgZoneX, imgZoneY, imgZoneW, imgZoneH);

      if (img) {
        const padImg = 12;
        const maxIW = imgZoneW - padImg * 2;
        const maxIH = imgZoneH - padImg * 2;
        const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
        let dw = maxIW;
        let dh = dw / imgRatio;
        if (dh > maxIH) {
          dh = maxIH;
          dw = dh * imgRatio;
        }
        ctx.drawImage(
          img,
          imgZoneX + (imgZoneW - dw) / 2,
          imgZoneY + (imgZoneH - dh) / 2,
          dw,
          dh
        );
      }
    }

    // Subtle footer deck name
    ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
    ctx.font = `500 ${Math.max(11, Math.round(sh * 0.016))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(deck.fileName, sx + sw - padX, sy + sh - sh * 0.032);

    ctx.restore();
  }

  private drawTelestratorLayer(
    ctx: CanvasRenderingContext2D,
    drawings: TelestratorDrawing[],
    w: number,
    h: number
  ): void {
    ctx.save();
    for (const d of drawings) {
      if (d.points.length < 2) continue;

      ctx.strokeStyle = d.color;
      ctx.lineWidth = d.strokeWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = d.opacity;

      if (d.tool === 'highlighter') {
        ctx.globalCompositeOperation = 'lighter';
      } else {
        ctx.globalCompositeOperation = 'source-over';
      }

      if (d.tool === 'arrow') {
        const p1 = d.points[0];
        const p2 = d.points[d.points.length - 1];
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        // Draw arrowhead
        const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        const headLen = d.strokeWidth * 3.5;
        ctx.beginPath();
        ctx.moveTo(p2.x, p2.y);
        ctx.lineTo(p2.x - headLen * Math.cos(angle - Math.PI / 6), p2.y - headLen * Math.sin(angle - Math.PI / 6));
        ctx.moveTo(p2.x, p2.y);
        ctx.lineTo(p2.x - headLen * Math.cos(angle + Math.PI / 6), p2.y - headLen * Math.sin(angle + Math.PI / 6));
        ctx.stroke();
      } else if (d.tool === 'rect') {
        const p1 = d.points[0];
        const p2 = d.points[d.points.length - 1];
        ctx.beginPath();
        ctx.strokeRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
      } else if (d.tool === 'circle') {
        const p1 = d.points[0];
        const p2 = d.points[d.points.length - 1];
        const rx = Math.abs(p2.x - p1.x) / 2;
        const ry = Math.abs(p2.y - p1.y) / 2;
        const cx = (p1.x + p2.x) / 2;
        const cy = (p1.y + p2.y) / 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // Freehand line or highlighter
        ctx.beginPath();
        ctx.moveTo(d.points[0].x, d.points[0].y);
        for (let i = 1; i < d.points.length; i++) {
          ctx.lineTo(d.points[i].x, d.points[i].y);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawLowerThirdLayer(
    ctx: CanvasRenderingContext2D,
    lt: LowerThirdItem,
    canvasW: number,
    canvasH: number,
    isHorizontal: boolean
  ): void {
    ctx.save();

    // Coordinates: lower third area
    const boxW = isHorizontal ? 760 : canvasW - 80;
    const boxH = 110;
    const boxX = isHorizontal ? 80 : 40;
    const boxY = canvasH - boxH - (isHorizontal ? 90 : 160);

    // Subtle drop shadow
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;

    // Background Container
    ctx.fillStyle = '#0b0f19';
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(boxX, boxY, boxW, boxH, 8);
    } else {
      ctx.rect(boxX, boxY, boxW, boxH);
    }
    ctx.fill();

    // Turn off shadow for text and accents
    ctx.shadowColor = 'transparent';

    // Primary Color Accent Bar
    ctx.fillStyle = lt.primaryColor;
    ctx.fillRect(boxX, boxY, 8, boxH);

    // Template specific flourishes
    if (lt.template === 'broadcast_news') {
      // News live banner header
      ctx.fillStyle = lt.primaryColor;
      ctx.fillRect(boxX + 16, boxY + 12, 90, 20);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px "JetBrains Mono", monospace';
      ctx.fillText('LIVE NEWS', boxX + 24, boxY + 26);
    }

    // Name / Title
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(lt.title, boxX + 24, boxY + 52);

    // Role & Company
    ctx.fillStyle = '#94a3b8';
    ctx.font = '15px "Plus Jakarta Sans", sans-serif';
    const subText = lt.role + (lt.company ? `  ·  ${lt.company}` : '');
    ctx.fillText(subText, boxX + 24, boxY + 80);

    // Secondary sub-topic banner below
    if (lt.subtitle) {
      ctx.fillStyle = lt.secondaryColor;
      ctx.font = '500 13px "JetBrains Mono", monospace';
      ctx.fillText(`TOPIC: ${lt.subtitle.toUpperCase()}`, boxX + 24, boxY + 100);
    }

    ctx.restore();
  }

  private drawChatCommentLayer(
    ctx: CanvasRenderingContext2D,
    comment: ChatComment,
    canvasW: number,
    canvasH: number,
    isHorizontal: boolean
  ): void {
    ctx.save();

    const cardW = isHorizontal ? 680 : canvasW - 80;
    const cardH = 92;
    const cardX = isHorizontal ? 80 : 40;
    const cardY = canvasH - cardH - (isHorizontal ? 220 : 300);

    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 6;

    // Background pill
    ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(cardX, cardY, cardW, cardH, 12);
    } else {
      ctx.rect(cardX, cardY, cardW, cardH);
    }
    ctx.fill();

    ctx.shadowColor = 'transparent';

    // Platform indicator accent
    const platformColors: Record<string, string> = {
      youtube: '#ff0000',
      twitch: '#9146ff',
      facebook: '#1877f2',
      tiktok: '#ff0050',
    };
    ctx.fillStyle = platformColors[comment.platform] || '#38bdf8';
    ctx.fillRect(cardX, cardY, 6, cardH);

    // Avatar Circle
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(cardX + 40, cardY + 46, 22, 0, Math.PI * 2);
    ctx.fill();

    // User initial
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(comment.user.charAt(0).toUpperCase(), cardX + 40, cardY + 46);

    // User name & Platform badge
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(comment.user, cardX + 76, cardY + 36);

    ctx.fillStyle = platformColors[comment.platform] || '#38bdf8';
    ctx.font = '11px "JetBrains Mono", monospace';
    ctx.fillText(`[${comment.platform.toUpperCase()}]`, cardX + 76 + ctx.measureText(comment.user).width + 12, cardY + 36);

    if (comment.isSuperChat) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillText(`SUPERCHAT ${comment.superChatAmount}`, cardX + cardW - 140, cardY + 36);
    }

    // Message Text
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '15px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(comment.message, cardX + 76, cardY + 68);

    ctx.restore();
  }

  // --- Broadcast Graphics Overlays: Scoreboard, News Ticker, Replay ---
  private drawScoreboardLayer(
    ctx: CanvasRenderingContext2D,
    sb: SportsScoreboard,
    canvasW: number,
    canvasH: number,
    isHorizontal: boolean
  ): void {
    ctx.save();
    const scale = isHorizontal ? 1.0 : 0.85;
    const boxW = 520 * scale;
    const boxH = 58 * scale;
    const x = isHorizontal ? 70 : (canvasW - boxW) / 2;
    const y = isHorizontal ? 55 : 220;

    // Drop shadow
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 4;

    // Background pill
    ctx.fillStyle = 'rgba(10, 14, 23, 0.92)';
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(x, y, boxW, boxH, 8 * scale);
    } else {
      ctx.rect(x, y, boxW, boxH);
    }
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
    ctx.stroke();

    // Clock & Period Block (Left)
    const clockW = 140 * scale;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(x, y, clockW, boxH, [8 * scale, 0, 0, 8 * scale]);
    } else {
      ctx.rect(x, y, clockW, boxH);
    }
    ctx.fill();

    // Period text
    ctx.fillStyle = '#94a3b8';
    ctx.font = `bold ${Math.round(10 * scale)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(sb.period, x + clockW / 2, y + 20 * scale);

    // Match Time mm:ss
    const mm = String(sb.matchMinutes).padStart(2, '0');
    const ss = String(sb.matchSeconds).padStart(2, '0');
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(18 * scale)}px "JetBrains Mono", monospace`;
    ctx.fillText(`${mm}:${ss}`, x + clockW / 2, y + 42 * scale);

    // Blinking clock dot if running
    if (sb.isClockRunning && Math.floor(Date.now() / 500) % 2 === 0) {
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(x + clockW - 14 * scale, y + 18 * scale, 3 * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    // Team A
    const teamAW = 175 * scale;
    const teamAX = x + clockW;

    // Team A Color Tag
    ctx.fillStyle = sb.teamA.color || '#ef4444';
    ctx.fillRect(teamAX, y, 6 * scale, boxH);

    // Team A Short Name
    ctx.fillStyle = '#f8fafc';
    ctx.font = `bold ${Math.round(16 * scale)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(sb.teamA.shortName.toUpperCase(), teamAX + 16 * scale, y + 36 * scale);

    // Team A Score
    ctx.fillStyle = '#38bdf8';
    ctx.font = `bold ${Math.round(22 * scale)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'right';
    ctx.fillText(String(sb.teamA.score), teamAX + teamAW - 16 * scale, y + 38 * scale);

    // Separator "-"
    ctx.fillStyle = '#475569';
    ctx.font = `bold ${Math.round(16 * scale)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('-', teamAX + teamAW, y + 36 * scale);

    // Team B
    const teamBX = teamAX + teamAW;
    const teamBW = 175 * scale;

    // Team B Score
    ctx.fillStyle = '#38bdf8';
    ctx.font = `bold ${Math.round(22 * scale)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'left';
    ctx.fillText(String(sb.teamB.score), teamBX + 16 * scale, y + 38 * scale);

    // Team B Short Name
    ctx.fillStyle = '#f8fafc';
    ctx.font = `bold ${Math.round(16 * scale)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillText(sb.teamB.shortName.toUpperCase(), teamBX + teamBW - 22 * scale, y + 36 * scale);

    // Team B Color Tag
    ctx.fillStyle = sb.teamB.color || '#3b82f6';
    ctx.fillRect(teamBX + teamBW - 6 * scale, y, 6 * scale, boxH);

    ctx.restore();
  }

  private drawNewsTickerLayer(
    ctx: CanvasRenderingContext2D,
    nt: NewsTickerConfig,
    canvasW: number,
    canvasH: number,
    isHorizontal: boolean
  ): void {
    ctx.save();
    const barH = isHorizontal ? 46 : 52;
    const y = isHorizontal ? canvasH - barH : canvasH - 310; // above mobile safe zone

    // Background bar
    ctx.fillStyle = nt.bgColor || 'rgba(9, 13, 22, 0.95)';
    ctx.fillRect(0, y, canvasW, barH);

    // Top hairline accent
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, y, canvasW, 2);

    // Left Alert Badge
    const badgeW = isHorizontal ? 180 : 160;
    ctx.fillStyle = nt.badgeColor || '#dc2626';
    ctx.fillRect(0, y, badgeW, barH);

    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${isHorizontal ? 13 : 12}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(nt.badgeText.toUpperCase(), badgeW / 2, y + barH / 2 + 5);

    // Pulsing live dot
    if (Math.floor(Date.now() / 400) % 2 === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(badgeW - 14, y + barH / 2, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Scroll Text
    const textZoneW = canvasW - badgeW;
    const scrollText = (nt.items.length > 0 ? nt.items : ['KONTRAST LIVE STUDIO — BROADCAST ENGINE ACTIVE']).join('     ◆     ');

    ctx.save();
    ctx.beginPath();
    ctx.rect(badgeW, y, textZoneW, barH);
    ctx.clip();

    ctx.font = `500 ${isHorizontal ? 16 : 14}px "Plus Jakarta Sans", sans-serif`;
    const textMetrics = ctx.measureText(scrollText);
    const textWidth = textMetrics.width;

    // Advance scroll
    this.tickerScrollOffset += (nt.speed || 80) * (1 / 60);
    if (this.tickerScrollOffset > textWidth + 100) {
      this.tickerScrollOffset = 0;
    }

    const textX = canvasW - this.tickerScrollOffset;
    ctx.fillStyle = nt.textColor || '#f8fafc';
    ctx.textAlign = 'left';
    ctx.fillText(scrollText, textX, y + barH / 2 + 5);

    // Second repeated string to create seamless loop
    if (textX + textWidth < canvasW + 200) {
      ctx.fillText(scrollText, textX + textWidth + 150, y + barH / 2 + 5);
    }

    ctx.restore();
    ctx.restore();
  }

  private drawReplayIndicatorLayer(
    ctx: CanvasRenderingContext2D,
    rs: ReplayState,
    canvasW: number,
    canvasH: number,
    isHorizontal: boolean
  ): void {
    ctx.save();
    const badgeW = 200;
    const badgeH = 40;
    const x = canvasW - badgeW - (isHorizontal ? 60 : 30);
    const y = isHorizontal ? 55 : 220;

    // Glowing red capsule
    ctx.fillStyle = 'rgba(190, 18, 60, 0.9)';
    ctx.shadowColor = 'rgba(244, 63, 94, 0.8)';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(x, y, badgeW, badgeH, 6);
    } else {
      ctx.rect(x, y, badgeW, badgeH);
    }
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#f43f5e';
    ctx.stroke();

    // Blinking white circle
    if (Math.floor(Date.now() / 350) % 2 === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x + 22, y + badgeH / 2, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${rs.label || 'REPLAY'}`, x + 38, y + badgeH / 2 + 5);

    ctx.restore();
  }

  // --- Real Recording Engine (Video + Master Audio Bus) ---
  public startRecording(
    format: AspectRatioFormat,
    onDone?: (blob: Blob, format: AspectRatioFormat) => void,
    onBytesProgress?: (totalBytes: number) => void
  ): boolean {
    const canvas =
      format === 'horizontal'
        ? this.horizontalCanvas || this.hBackBuffer
        : this.verticalCanvas || this.vBackBuffer;
    if (!canvas) return false;

    try {
      const videoStream = canvas.captureStream(30);
      const audioStream = audioMixer.getMixedAudioStream();
      const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
      if (audioStream && audioStream.getAudioTracks().length > 0) {
        tracks.push(...audioStream.getAudioTracks());
      }
      const combinedStream = new MediaStream(tracks);

      const mimeTypes =
        tracks.length > 1
          ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9', 'video/webm']
          : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
      const supportedMime = mimeTypes.find((type) => MediaRecorder.isTypeSupported(type)) || 'video/webm';

      const recorder = new MediaRecorder(combinedStream, {
        mimeType: supportedMime,
        videoBitsPerSecond: format === 'horizontal' ? 6000000 : 4500000,
      });

      const chunks: Blob[] = [];
      let totalBytes = 0;
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunks.push(e.data);
          totalBytes += e.data.size;
          if (onBytesProgress) {
            onBytesProgress(totalBytes);
          }
        }
      };

      recorder.onstop = () => {
        const completeBlob = new Blob(chunks, { type: supportedMime });
        if (onDone) {
          onDone(completeBlob, format);
        }
      };

      recorder.start(1000); // 1-second chunks

      if (format === 'horizontal') {
        this.hRecorder = recorder;
        this.hRecordedChunks = chunks;
        this.hRecordingStartTime = Date.now();
      } else {
        this.vRecorder = recorder;
        this.vRecordedChunks = chunks;
        this.vRecordingStartTime = Date.now();
      }

      return true;
    } catch (err) {
      console.error('Failed to start canvas stream recording', err);
      return false;
    }
  }

  public stopRecording(format: AspectRatioFormat): void {
    if (format === 'horizontal' && this.hRecorder && this.hRecorder.state !== 'inactive') {
      this.hRecorder.stop();
      this.hRecorder = null;
    } else if (format === 'vertical' && this.vRecorder && this.vRecorder.state !== 'inactive') {
      this.vRecorder.stop();
      this.vRecorder = null;
    }
  }

  public getVirtualCameraStream(format: AspectRatioFormat): MediaStream | null {
    const canvas =
      format === 'horizontal'
        ? this.horizontalCanvas || this.hBackBuffer
        : this.verticalCanvas || this.vBackBuffer;
    if (!canvas) return null;
    return canvas.captureStream(30);
  }
}

// Global Compositor Singleton
export const broadcastCompositor = new BroadcastCompositor();
