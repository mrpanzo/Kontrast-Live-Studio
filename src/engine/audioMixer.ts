/**
 * Professional Broadcast Audio Mixer Engine
 * Web Audio API based multi-channel mixer with dBFS VU metering
 */

import { AudioChannel, AudioDspFilters } from '../types';

export interface AudioBusSnapshot {
  masterVolume: number;
  masterVolumeDb: number;
  masterMuted: boolean;
  masterPeakL: number;
  masterPeakR: number;
  masterLufs: number;
  phoneVolume: number;
  phoneVolumeDb: number;
  phoneMuted: boolean;
  phonePeakL: number;
  phonePeakR: number;
}

export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private channels: Map<
    string,
    {
      channelData: AudioChannel;
      gainNode: GainNode;
      gateGainNode: GainNode;
      pgmGateGainNode: GainNode;
      pannerNode: StereoPannerNode;
      analyserNode: AnalyserNode;
      preGateAnalyserNode: AnalyserNode;
      eqLowNode: BiquadFilterNode;
      eqMidNode: BiquadFilterNode;
      eqHighNode: BiquadFilterNode;
      highPassNode: BiquadFilterNode;
      deEsserNode: BiquadFilterNode;
      compressorNode: DynamicsCompressorNode;
      limiterNode: DynamicsCompressorNode;
      gateCurrentGain: number;
      sourceNode?: MediaStreamAudioSourceNode | MediaElementAudioSourceNode | AudioBufferSourceNode | OscillatorNode;
    }
  > = new Map();
  private mediaElementSources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
  private pendingMediaElements = new Map<string, HTMLMediaElement>();
  private programChannelIds = new Set<string>();
  private isMutedMaster = false;
  private masterVolume = 1.0;
  private phoneVolume = 1.0;
  private isPhoneMuted = false;
  private masterPan = 0;
  private masterDspFilters: AudioDspFilters | null = null;
  private masterGateCurrentGain = 1.0;
  private masterGateOpen = true;
  private masterBusGain: GainNode | null = null;
  private masterPostGain: GainNode | null = null;
  private masterKeepAliveGain: GainNode | null = null;
  private masterMonitorPreGain: GainNode | null = null;
  private masterMonitorTapGain: GainNode | null = null;
  private phoneBusGain: GainNode | null = null;
  // Broadcast Master DSP chain nodes
  private masterPanner: StereoPannerNode | null = null;
  private masterHighPass: BiquadFilterNode | null = null;
  private masterEqLow: BiquadFilterNode | null = null;
  private masterEqMid: BiquadFilterNode | null = null;
  private masterEqHigh: BiquadFilterNode | null = null;
  private masterDeEsser: BiquadFilterNode | null = null;
  private masterCompressor: DynamicsCompressorNode | null = null;
  private masterGateGain: GainNode | null = null;
  private masterPreGateAnalyser: AnalyserNode | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  // Monitor Tap Master DSP chain nodes (only for monitor_and_output channels)
  private monMasterPanner: StereoPannerNode | null = null;
  private monMasterHighPass: BiquadFilterNode | null = null;
  private monMasterEqLow: BiquadFilterNode | null = null;
  private monMasterEqMid: BiquadFilterNode | null = null;
  private monMasterEqHigh: BiquadFilterNode | null = null;
  private monMasterDeEsser: BiquadFilterNode | null = null;
  private monMasterCompressor: DynamicsCompressorNode | null = null;
  private monMasterGateGain: GainNode | null = null;
  private monMasterLimiter: DynamicsCompressorNode | null = null;
  private masterSplitter: ChannelSplitterNode | null = null;
  private masterAnalyserL: AnalyserNode | null = null;
  private masterAnalyserR: AnalyserNode | null = null;
  private phoneSplitter: ChannelSplitterNode | null = null;
  private phoneAnalyserL: AnalyserNode | null = null;
  private phoneAnalyserR: AnalyserNode | null = null;
  private lufsPowerAvg = 0;
  private lastBusSnapshot: AudioBusSnapshot = {
    masterVolume: 1.0,
    masterVolumeDb: 0.0,
    masterMuted: false,
    masterPeakL: 0,
    masterPeakR: 0,
    masterLufs: -60,
    phoneVolume: 1.0,
    phoneVolumeDb: 0.0,
    phoneMuted: false,
    phonePeakL: 0,
    phonePeakR: 0,
  };
  private animationFrameId: number | null = null;
  private onMeterUpdate?: (channels: AudioChannel[]) => void;
  private toneOscillator: OscillatorNode | null = null;
  private masterStreamDest: MediaStreamAudioDestinationNode | null = null;

  constructor() {
    // AudioContext is initialized on first user interaction or start
  }

  public initAudioContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    if (!this.masterStreamDest && this.ctx.createMediaStreamDestination) {
      try {
        this.masterStreamDest = this.ctx.createMediaStreamDestination();
      } catch {
        this.masterStreamDest = null;
      }
    }
    if (!this.masterBusGain) {
      const ctx = this.ctx;
      this.masterBusGain = ctx.createGain();
      this.masterPostGain = ctx.createGain();
      this.masterMonitorPreGain = ctx.createGain();
      this.masterMonitorTapGain = ctx.createGain();
      this.phoneBusGain = ctx.createGain();

      // Pre-fader summing nodes stay at unity so DSP dynamics process full mix
      this.masterBusGain.gain.value = 1.0;
      this.masterMonitorPreGain.gain.value = 1.0;
      this.masterPostGain.gain.value = this.isMutedMaster ? 0 : this.masterVolume;
      this.masterMonitorTapGain.gain.value = this.isMutedMaster ? 0 : this.masterVolume;
      this.phoneBusGain.gain.value = this.isPhoneMuted ? 0 : this.phoneVolume;

      const createMasterChain = () => {
        const panner = ctx.createStereoPanner();
        const highPass = ctx.createBiquadFilter();
        highPass.type = 'highpass';
        highPass.frequency.value = 20;
        highPass.Q.value = 0.707;

        const eqLow = ctx.createBiquadFilter();
        eqLow.type = 'lowshelf';
        eqLow.frequency.value = 100;
        eqLow.gain.value = 0;

        const eqMid = ctx.createBiquadFilter();
        eqMid.type = 'peaking';
        eqMid.frequency.value = 1000;
        eqMid.Q.value = 1.0;
        eqMid.gain.value = 0;

        const eqHigh = ctx.createBiquadFilter();
        eqHigh.type = 'highshelf';
        eqHigh.frequency.value = 8000;
        eqHigh.gain.value = 0;

        const deEsser = ctx.createBiquadFilter();
        deEsser.type = 'peaking';
        deEsser.frequency.value = 6500;
        deEsser.Q.value = 3.2;
        deEsser.gain.value = 0;

        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = 0;
        compressor.ratio.value = 1;
        compressor.knee.value = 12;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.25;

        const gateGain = ctx.createGain();
        gateGain.gain.value = 1.0;

        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = 0;
        limiter.ratio.value = 1;
        limiter.knee.value = 0;
        limiter.attack.value = 0.001;
        limiter.release.value = 0.08;

        panner.connect(highPass);
        highPass.connect(eqLow);
        eqLow.connect(eqMid);
        eqMid.connect(eqHigh);
        eqHigh.connect(deEsser);
        deEsser.connect(compressor);
        compressor.connect(gateGain);
        gateGain.connect(limiter);

        return {
          panner,
          highPass,
          eqLow,
          eqMid,
          eqHigh,
          deEsser,
          compressor,
          gateGain,
          limiter,
        };
      };

      const bChain = createMasterChain();
      this.masterPanner = bChain.panner;
      this.masterHighPass = bChain.highPass;
      this.masterEqLow = bChain.eqLow;
      this.masterEqMid = bChain.eqMid;
      this.masterEqHigh = bChain.eqHigh;
      this.masterDeEsser = bChain.deEsser;
      this.masterCompressor = bChain.compressor;
      this.masterGateGain = bChain.gateGain;
      this.masterLimiter = bChain.limiter;

      this.masterPreGateAnalyser = ctx.createAnalyser();
      this.masterPreGateAnalyser.fftSize = 256;
      this.masterPreGateAnalyser.smoothingTimeConstant = 0.4;
      this.masterCompressor.connect(this.masterPreGateAnalyser);

      this.masterBusGain.connect(this.masterPanner);
      this.masterLimiter.connect(this.masterPostGain);

      if (this.masterStreamDest) {
        this.masterPostGain.connect(this.masterStreamDest);
      }

      this.masterSplitter = ctx.createChannelSplitter(2);
      this.masterAnalyserL = ctx.createAnalyser();
      this.masterAnalyserR = ctx.createAnalyser();
      this.masterAnalyserL.fftSize = 256;
      this.masterAnalyserR.fftSize = 256;
      this.masterAnalyserL.smoothingTimeConstant = 0.7;
      this.masterAnalyserR.smoothingTimeConstant = 0.7;
      this.masterPostGain.connect(this.masterSplitter);
      this.masterSplitter.connect(this.masterAnalyserL, 0);
      this.masterSplitter.connect(this.masterAnalyserR, 1);

      // Zero-gain keepalive sink ensures browsers continuously pull masterPostGain -> masterAnalyserL/R & masterStreamDest
      // even when all active PGM inputs have monitorMode === 'off'
      this.masterKeepAliveGain = ctx.createGain();
      this.masterKeepAliveGain.gain.value = 0;
      this.masterPostGain.connect(this.masterKeepAliveGain);
      this.masterKeepAliveGain.connect(ctx.destination);

      const mChain = createMasterChain();
      this.monMasterPanner = mChain.panner;
      this.monMasterHighPass = mChain.highPass;
      this.monMasterEqLow = mChain.eqLow;
      this.monMasterEqMid = mChain.eqMid;
      this.monMasterEqHigh = mChain.eqHigh;
      this.monMasterDeEsser = mChain.deEsser;
      this.monMasterCompressor = mChain.compressor;
      this.monMasterGateGain = mChain.gateGain;
      this.monMasterLimiter = mChain.limiter;

      this.masterMonitorPreGain.connect(this.monMasterPanner);
      this.monMasterLimiter.connect(this.masterMonitorTapGain);
      this.masterMonitorTapGain.connect(this.phoneBusGain);
      this.phoneBusGain.connect(ctx.destination);

      this.phoneSplitter = ctx.createChannelSplitter(2);
      this.phoneAnalyserL = ctx.createAnalyser();
      this.phoneAnalyserR = ctx.createAnalyser();
      this.phoneAnalyserL.fftSize = 256;
      this.phoneAnalyserR.fftSize = 256;
      this.phoneAnalyserL.smoothingTimeConstant = 0.7;
      this.phoneAnalyserR.smoothingTimeConstant = 0.7;
      this.phoneBusGain.connect(this.phoneSplitter);
      this.phoneSplitter.connect(this.phoneAnalyserL, 0);
      this.phoneSplitter.connect(this.phoneAnalyserR, 1);

      this.applyMasterPan(this.masterPan);
      if (this.masterDspFilters) {
        this.applyMasterDspFilters(this.masterDspFilters);
      }
    }
    return this.ctx;
  }

  public getAudioContext(): AudioContext | null {
    return this.ctx;
  }

  public resumeAudioContext(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.flushPendingMediaElements();
  }

  public syncProgramChannels(channelIds: Iterable<string>): void {
    this.programChannelIds = new Set(channelIds);
    const now = this.ctx?.currentTime ?? 0;
    this.channels.forEach((entry, id) => {
      if (id.startsWith('master')) return;
      const isOnProgram = this.programChannelIds.has(id);
      entry.channelData.isProgramActive = isOnProgram;
      if (this.ctx) {
        entry.pgmGateGainNode.gain.setValueAtTime(isOnProgram ? 1.0 : 0.0, now);
      } else {
        entry.pgmGateGainNode.gain.value = isOnProgram ? 1.0 : 0.0;
      }
    });
    if (this.programChannelIds.size === 0) {
      this.lufsPowerAvg = 0;
      this.lastBusSnapshot.masterLufs = -60;
    }
  }

  private flushPendingMediaElements(): void {
    if (!this.ctx || this.pendingMediaElements.size === 0) return;
    Array.from(this.pendingMediaElements.entries()).forEach(([sourceId, el]) => {
      if (this.attachMediaElementForSource(sourceId, el)) {
        this.pendingMediaElements.delete(sourceId);
      }
    });
  }

  public attachMediaElementForSource(sourceId: string, mediaEl: HTMLMediaElement): boolean {
    const channelId = `ch_${sourceId}`;
    const entry = this.channels.get(channelId);
    if (!entry || !this.ctx) {
      this.pendingMediaElements.set(sourceId, mediaEl);
      return false;
    }
    try {
      let elSource = this.mediaElementSources.get(mediaEl);
      if (!elSource) {
        elSource = this.ctx.createMediaElementSource(mediaEl);
        this.mediaElementSources.set(mediaEl, elSource);
      } else {
        elSource.disconnect();
      }
      elSource.connect(entry.pannerNode);
      entry.sourceNode = elSource;
      // Now that Web Audio owns the element stream, unmute the raw element so
      // pgmGateGainNode exclusively controls Master/Monitor routing.
      mediaEl.muted = false;
      this.pendingMediaElements.delete(sourceId);
      return true;
    } catch {
      return false;
    }
  }

  public getSampleRate(): number {
    return this.ctx?.sampleRate || 48000;
  }

  public registerChannel(
    channel: AudioChannel,
    stream?: MediaStream,
    mediaEl?: HTMLMediaElement
  ): void {
    const ctx = this.initAudioContext();
    if (this.channels.has(channel.id)) {
      this.unregisterChannel(channel.id);
    }
    const gainNode = ctx.createGain();
    const gateGainNode = ctx.createGain();
    const pgmGateGainNode = ctx.createGain();
    const pannerNode = ctx.createStereoPanner();
    const analyserNode = ctx.createAnalyser();
    const preGateAnalyserNode = ctx.createAnalyser();

    // High-Pass Subsonic Rumble Filter
    const highPassNode = ctx.createBiquadFilter();
    highPassNode.type = 'highpass';
    highPassNode.frequency.value = channel.dspFilters?.highPassEnabled
      ? (channel.dspFilters.highPassFreq ?? 80)
      : 20;
    highPassNode.Q.value = 0.707;

    // 3-Band Parametric Equalizer (Low Shelf, Peaking Mid, High Shelf)
    const pBands = channel.dspFilters?.parametricBands;
    const eqLowNode = ctx.createBiquadFilter();
    eqLowNode.type = 'lowshelf';
    eqLowNode.frequency.value = pBands?.lowFreq ?? 100;
    eqLowNode.gain.value = channel.dspFilters?.eqEnabled ? (pBands?.lowGain ?? channel.dspFilters.eqLow ?? 0) : 0;

    const eqMidNode = ctx.createBiquadFilter();
    eqMidNode.type = 'peaking';
    eqMidNode.frequency.value = pBands?.midFreq ?? 1000;
    eqMidNode.Q.value = pBands?.midQ ?? 1.0;
    eqMidNode.gain.value = channel.dspFilters?.eqEnabled ? (pBands?.midGain ?? channel.dspFilters.eqMid ?? 0) : 0;

    const eqHighNode = ctx.createBiquadFilter();
    eqHighNode.type = 'highshelf';
    eqHighNode.frequency.value = pBands?.highFreq ?? 8000;
    eqHighNode.gain.value = channel.dspFilters?.eqEnabled ? (pBands?.highGain ?? channel.dspFilters.eqHigh ?? 0) : 0;

    // Sibilance De-Esser (Targeted high-Q peaking attenuation)
    const deEsserNode = ctx.createBiquadFilter();
    deEsserNode.type = 'peaking';
    deEsserNode.frequency.value = channel.dspFilters?.deEsserFrequency ?? 6500;
    deEsserNode.Q.value = 3.2;
    deEsserNode.gain.value = channel.dspFilters?.deEsserEnabled
      ? -Math.max(0, Math.min(12, channel.dspFilters.deEsserReduction ?? 6))
      : 0;

    // Dynamics Compressor / Voice Leveler
    const compressorNode = ctx.createDynamicsCompressor();
    if (channel.dspFilters?.compressorEnabled) {
      compressorNode.threshold.value = Math.max(-100, Math.min(0, channel.dspFilters.compressorThreshold ?? -18));
      compressorNode.ratio.value = Math.max(1, Math.min(20, channel.dspFilters.compressorRatio ?? 4));
      compressorNode.knee.value = 12;
      compressorNode.attack.value = 0.003;
      compressorNode.release.value = 0.25;
    } else {
      compressorNode.threshold.value = 0;
      compressorNode.ratio.value = 1;
    }

    // Output Brickwall Limiter
    const limiterNode = ctx.createDynamicsCompressor();
    limiterNode.knee.value = 0;
    limiterNode.attack.value = 0.001;
    limiterNode.release.value = 0.08;
    if (channel.dspFilters?.limiterEnabled) {
      limiterNode.threshold.value = Math.max(-12, Math.min(0, channel.dspFilters.limiterCeiling ?? -1.0));
      limiterNode.ratio.value = 20;
    } else {
      limiterNode.threshold.value = 0;
      limiterNode.ratio.value = 1;
    }

    analyserNode.fftSize = 256;
    analyserNode.smoothingTimeConstant = 0.8;
    preGateAnalyserNode.fftSize = 256;
    preGateAnalyserNode.smoothingTimeConstant = 0.4;

    pannerNode.pan.value = channel.pan;
    gateGainNode.gain.value = 1.0;
    gainNode.gain.value = channel.muted ? 0 : channel.volume;

    // DSP Audio Graph Chain with Sidechain Noise Gate Detector:
    // Source -> Panner -> HighPass -> EQ Low -> EQ Mid -> EQ High -> DeEsser -> Compressor -> GateGain -> Limiter -> Gain -> Analyser -> Output
    //                                                                                     \-> preGateAnalyser (sidechain detector)
    pannerNode.connect(highPassNode);
    highPassNode.connect(eqLowNode);
    eqLowNode.connect(eqMidNode);
    eqMidNode.connect(eqHighNode);
    eqHighNode.connect(deEsserNode);
    deEsserNode.connect(compressorNode);
    compressorNode.connect(preGateAnalyserNode);
    compressorNode.connect(gateGainNode);
    gateGainNode.connect(limiterNode);
    limiterNode.connect(gainNode);
    gainNode.connect(analyserNode);

    const isMaster = channel.id.startsWith('master');
    const isOnProgram = !isMaster && this.programChannelIds.has(channel.id);
    pgmGateGainNode.gain.value = isOnProgram ? 1.0 : 0.0;
    analyserNode.connect(pgmGateGainNode);

    // Route strictly via pgmGateGainNode to Master Broadcast Bus & Master Monitor Tap:
    // Off-air / PVW channels NEVER feed Master unless cut to PGM!
    if (!isMaster) {
      if (this.masterBusGain && channel.monitorMode !== 'monitor_only') {
        pgmGateGainNode.connect(this.masterBusGain);
      }
      if (channel.monitorMode === 'monitor_and_output' && this.masterMonitorPreGain) {
        pgmGateGainNode.connect(this.masterMonitorPreGain);
      } else if (channel.monitorMode === 'monitor_only' && this.phoneBusGain) {
        // PFL headphone cue only — bypasses Master completely
        analyserNode.connect(this.phoneBusGain);
      }
    } else if (channel.id === 'master_h') {
      this.masterVolume = channel.volume;
      this.isMutedMaster = channel.muted;
      this.masterPan = channel.pan ?? 0;
      if (this.masterPostGain) {
        this.masterPostGain.gain.value = this.isMutedMaster ? 0 : this.masterVolume;
      }
      if (this.masterMonitorTapGain) {
        this.masterMonitorTapGain.gain.value = this.isMutedMaster ? 0 : this.masterVolume;
      }
      this.applyMasterPan(this.masterPan);
      if (channel.dspFilters) {
        this.applyMasterDspFilters(channel.dspFilters);
      }
    }

    const effectiveMediaEl =
      mediaEl ??
      (channel.id.startsWith('ch_')
        ? this.pendingMediaElements.get(channel.id.slice(3))
        : undefined);

    let sourceNode: MediaStreamAudioSourceNode | MediaElementAudioSourceNode | undefined;
    if (stream && stream.getAudioTracks().length > 0) {
      try {
        sourceNode = ctx.createMediaStreamSource(stream);
        sourceNode.connect(pannerNode);
      } catch (err) {
        console.warn('Failed to bind media stream to audio node', err);
      }
    } else if (effectiveMediaEl) {
      try {
        let elSource = this.mediaElementSources.get(effectiveMediaEl);
        if (!elSource) {
          elSource = ctx.createMediaElementSource(effectiveMediaEl);
          this.mediaElementSources.set(effectiveMediaEl, elSource);
        } else {
          elSource.disconnect();
        }
        elSource.connect(pannerNode);
        effectiveMediaEl.muted = false;
        sourceNode = elSource;
        if (channel.id.startsWith('ch_')) {
          this.pendingMediaElements.delete(channel.id.slice(3));
        }
      } catch (err) {
        console.warn('Failed to bind media element to audio node', err);
      }
    }

    this.channels.set(channel.id, {
      channelData: { ...channel, noiseGateOpen: true, isProgramActive: isOnProgram },
      gainNode,
      gateGainNode,
      pgmGateGainNode,
      pannerNode,
      analyserNode,
      preGateAnalyserNode,
      eqLowNode,
      eqMidNode,
      eqHighNode,
      highPassNode,
      deEsserNode,
      compressorNode,
      limiterNode,
      gateCurrentGain: 1.0,
      sourceNode,
    });
  }

  public unregisterChannel(channelId: string): void {
    const entry = this.channels.get(channelId);
    if (!entry) return;
    try {
      entry.gainNode.gain.value = 0;
      entry.gateGainNode.gain.value = 0;
      entry.pgmGateGainNode.gain.value = 0;
      entry.sourceNode?.disconnect();
      entry.pannerNode.disconnect();
      entry.highPassNode.disconnect();
      entry.eqLowNode.disconnect();
      entry.eqMidNode.disconnect();
      entry.eqHighNode.disconnect();
      entry.deEsserNode.disconnect();
      entry.compressorNode.disconnect();
      entry.gateGainNode.disconnect();
      entry.limiterNode.disconnect();
      entry.preGateAnalyserNode.disconnect();
      entry.analyserNode.disconnect();
      entry.pgmGateGainNode.disconnect();
      entry.gainNode.disconnect();
    } catch {
      // Ignore disconnect errors on cleanup
    }
    this.channels.delete(channelId);
  }

  public unregisterAllNonMasterChannels(): void {
    Array.from(this.channels.keys()).forEach((id) => {
      if (!id.startsWith('master')) {
        this.unregisterChannel(id);
      }
    });
  }

  public updateVolume(channelId: string, volume: number): void {
    const entry = this.channels.get(channelId);
    if (channelId.startsWith('master')) {
      this.setMasterVolume(volume);
      return;
    }
    if (!entry) return;
    entry.channelData.volume = volume;
    // Calculate dB from volume (0.0 to 1.0)
    // 1.0 = 0 dB, 0.5 = -6 dB, 0.0 = -Infinity dB
    const db = volume > 0.001 ? 20 * Math.log10(volume) : -60;
    entry.channelData.volumeDb = Math.round(db * 10) / 10;
    if (!entry.channelData.muted) {
      entry.gainNode.gain.value = volume;
    }
  }

  public toggleMute(channelId: string): boolean {
    if (channelId.startsWith('master')) {
      const next = !this.isMutedMaster;
      this.setMasterMuted(next);
      return next;
    }
    const entry = this.channels.get(channelId);
    if (!entry) return false;
    entry.channelData.muted = !entry.channelData.muted;
    entry.gainNode.gain.value = entry.channelData.muted ? 0 : entry.channelData.volume;
    return entry.channelData.muted;
  }

  public setChannelMuted(channelId: string, muted: boolean): boolean {
    if (channelId.startsWith('master')) {
      this.setMasterMuted(muted);
      return muted;
    }
    const entry = this.channels.get(channelId);
    if (!entry) return false;
    entry.channelData.muted = muted;
    entry.gainNode.gain.value = muted ? 0 : entry.channelData.volume;
    return muted;
  }

  public setMasterVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(2, volume));
    this.masterVolume = clamped;
    const db = clamped > 0.001 ? Math.round(20 * Math.log10(clamped) * 10) / 10 : -60;
    this.channels.forEach((item, id) => {
      if (id.startsWith('master')) {
        item.channelData.volume = clamped;
        item.channelData.volumeDb = db;
        if (!item.channelData.muted) {
          item.gainNode.gain.value = clamped;
        }
      }
    });
    const effective = this.isMutedMaster ? 0 : clamped;
    if (this.masterPostGain) {
      this.masterPostGain.gain.value = effective;
    }
    if (this.masterMonitorTapGain) {
      this.masterMonitorTapGain.gain.value = effective;
    }
  }

  public setMasterMuted(muted: boolean): void {
    this.isMutedMaster = muted;
    this.channels.forEach((item, id) => {
      if (id.startsWith('master')) {
        item.channelData.muted = muted;
        item.gainNode.gain.value = muted ? 0 : item.channelData.volume;
      }
    });
    const effective = muted ? 0 : this.masterVolume;
    if (this.masterPostGain) {
      this.masterPostGain.gain.value = effective;
    }
    if (this.masterMonitorTapGain) {
      this.masterMonitorTapGain.gain.value = effective;
    }
  }

  public setPhoneVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(2, volume));
    this.phoneVolume = clamped;
    if (this.phoneBusGain) {
      this.phoneBusGain.gain.value = this.isPhoneMuted ? 0 : clamped;
    }
  }

  public togglePhoneMute(): boolean {
    this.isPhoneMuted = !this.isPhoneMuted;
    if (this.phoneBusGain) {
      this.phoneBusGain.gain.value = this.isPhoneMuted ? 0 : this.phoneVolume;
    }
    return this.isPhoneMuted;
  }

  public setPhoneMuted(muted: boolean): void {
    this.isPhoneMuted = muted;
    if (this.phoneBusGain) {
      this.phoneBusGain.gain.value = muted ? 0 : this.phoneVolume;
    }
  }

  public resetLufs(): void {
    this.lufsPowerAvg = 0;
    this.lastBusSnapshot.masterLufs = -60;
  }

  public getBusSnapshot(): AudioBusSnapshot {
    return { ...this.lastBusSnapshot };
  }

  public toggleSolo(channelId: string): boolean {
    const entry = this.channels.get(channelId);
    if (!entry) return false;
    const newSolo = !entry.channelData.solo;
    entry.channelData.solo = newSolo;

    // Solo logic: if any channel is soloed, unmute soloed channels and mute non-soloed channels
    const anySolo = Array.from(this.channels.values()).some((c) => c.channelData.solo);
    this.channels.forEach((item) => {
      if (item.channelData.id.startsWith('master')) return;
      if (anySolo) {
        item.gainNode.gain.value = item.channelData.solo ? item.channelData.volume : 0;
      } else {
        item.gainNode.gain.value = item.channelData.muted ? 0 : item.channelData.volume;
      }
    });

    return newSolo;
  }

  private applyMasterPan(pan: number): void {
    const clamped = Math.max(-1, Math.min(1, pan));
    this.masterPan = clamped;
    if (this.masterPanner) {
      this.masterPanner.pan.value = clamped;
    }
    if (this.monMasterPanner) {
      this.monMasterPanner.pan.value = clamped;
    }
  }

  private applyDspToNodeSet(
    nodes: {
      highPassNode: BiquadFilterNode;
      eqLowNode: BiquadFilterNode;
      eqMidNode: BiquadFilterNode;
      eqHighNode: BiquadFilterNode;
      deEsserNode: BiquadFilterNode;
      compressorNode: DynamicsCompressorNode;
      limiterNode: DynamicsCompressorNode;
      gateGainNode?: GainNode;
    },
    filters: AudioDspFilters,
    t: number
  ): void {
    const hpFreq = filters.highPassEnabled ? Math.max(20, Math.min(300, filters.highPassFreq ?? 80)) : 20;
    nodes.highPassNode.frequency.setValueAtTime(hpFreq, t);

    const pBands = filters.parametricBands;
    nodes.eqLowNode.frequency.setValueAtTime(pBands?.lowFreq ?? 100, t);
    nodes.eqMidNode.frequency.setValueAtTime(pBands?.midFreq ?? 1000, t);
    nodes.eqMidNode.Q.setValueAtTime(pBands?.midQ ?? 1.0, t);
    nodes.eqHighNode.frequency.setValueAtTime(pBands?.highFreq ?? 8000, t);

    if (filters.eqEnabled) {
      nodes.eqLowNode.gain.setValueAtTime(pBands?.lowGain ?? filters.eqLow, t);
      nodes.eqMidNode.gain.setValueAtTime(pBands?.midGain ?? filters.eqMid, t);
      nodes.eqHighNode.gain.setValueAtTime(pBands?.highGain ?? filters.eqHigh, t);
    } else {
      nodes.eqLowNode.gain.setValueAtTime(0, t);
      nodes.eqMidNode.gain.setValueAtTime(0, t);
      nodes.eqHighNode.gain.setValueAtTime(0, t);
    }

    nodes.deEsserNode.frequency.setValueAtTime(
      Math.max(3000, Math.min(12000, filters.deEsserFrequency ?? 6500)),
      t
    );
    if (filters.deEsserEnabled) {
      const reduction = Math.max(0, Math.min(12, filters.deEsserReduction ?? 6));
      nodes.deEsserNode.gain.setValueAtTime(-reduction, t);
    } else {
      nodes.deEsserNode.gain.setValueAtTime(0, t);
    }

    if (filters.compressorEnabled) {
      const thr = Math.max(-100, Math.min(0, filters.compressorThreshold));
      const rat = Math.max(1, Math.min(20, filters.compressorRatio));
      nodes.compressorNode.threshold.setValueAtTime(thr, t);
      nodes.compressorNode.ratio.setValueAtTime(rat, t);
    } else {
      nodes.compressorNode.threshold.setValueAtTime(0, t);
      nodes.compressorNode.ratio.setValueAtTime(1, t);
    }

    if (filters.limiterEnabled) {
      const ceiling = Math.max(-12, Math.min(0, filters.limiterCeiling ?? -1.0));
      nodes.limiterNode.threshold.setValueAtTime(ceiling, t);
      nodes.limiterNode.ratio.setValueAtTime(20, t);
    } else {
      nodes.limiterNode.threshold.setValueAtTime(0, t);
      nodes.limiterNode.ratio.setValueAtTime(1, t);
    }

    if (!filters.noiseGateEnabled && nodes.gateGainNode) {
      nodes.gateGainNode.gain.setTargetAtTime(1.0, t, 0.01);
    }
  }

  public applyMasterDspFilters(filters: AudioDspFilters): void {
    this.masterDspFilters = { ...filters };
    if (!this.ctx) return;
    const t = this.ctx.currentTime;

    if (
      this.masterHighPass &&
      this.masterEqLow &&
      this.masterEqMid &&
      this.masterEqHigh &&
      this.masterDeEsser &&
      this.masterCompressor &&
      this.masterLimiter &&
      this.masterGateGain
    ) {
      this.applyDspToNodeSet(
        {
          highPassNode: this.masterHighPass,
          eqLowNode: this.masterEqLow,
          eqMidNode: this.masterEqMid,
          eqHighNode: this.masterEqHigh,
          deEsserNode: this.masterDeEsser,
          compressorNode: this.masterCompressor,
          limiterNode: this.masterLimiter,
          gateGainNode: this.masterGateGain,
        },
        filters,
        t
      );
    }

    if (
      this.monMasterHighPass &&
      this.monMasterEqLow &&
      this.monMasterEqMid &&
      this.monMasterEqHigh &&
      this.monMasterDeEsser &&
      this.monMasterCompressor &&
      this.monMasterLimiter &&
      this.monMasterGateGain
    ) {
      this.applyDspToNodeSet(
        {
          highPassNode: this.monMasterHighPass,
          eqLowNode: this.monMasterEqLow,
          eqMidNode: this.monMasterEqMid,
          eqHighNode: this.monMasterEqHigh,
          deEsserNode: this.monMasterDeEsser,
          compressorNode: this.monMasterCompressor,
          limiterNode: this.monMasterLimiter,
          gateGainNode: this.monMasterGateGain,
        },
        filters,
        t
      );
    }

    if (!filters.noiseGateEnabled) {
      this.masterGateCurrentGain = 1.0;
      this.masterGateOpen = true;
    }
  }

  public setPan(channelId: string, pan: number): void {
    const clamped = Math.max(-1, Math.min(1, pan));
    if (channelId.startsWith('master')) {
      this.channels.forEach((item, id) => {
        if (id.startsWith('master')) {
          item.channelData.pan = clamped;
          item.pannerNode.pan.value = clamped;
        }
      });
      this.applyMasterPan(clamped);
      return;
    }
    const entry = this.channels.get(channelId);
    if (!entry) return;
    entry.channelData.pan = clamped;
    entry.pannerNode.pan.value = clamped;
  }

  public setMonitorMode(channelId: string, mode: AudioChannel['monitorMode']): void {
    const entry = this.channels.get(channelId);
    if (!entry || !this.ctx) return;
    entry.channelData.monitorMode = mode;
    if (channelId.startsWith('master')) return;
    try {
      entry.analyserNode.disconnect();
      entry.pgmGateGainNode.disconnect();
      entry.analyserNode.connect(entry.pgmGateGainNode);
      const isOnProgram = this.programChannelIds.has(channelId);
      entry.pgmGateGainNode.gain.setValueAtTime(isOnProgram ? 1.0 : 0.0, this.ctx.currentTime);
      if (this.masterBusGain && mode !== 'monitor_only') {
        entry.pgmGateGainNode.connect(this.masterBusGain);
      }
      if (mode === 'monitor_and_output' && this.masterMonitorPreGain) {
        entry.pgmGateGainNode.connect(this.masterMonitorPreGain);
      } else if (mode === 'monitor_only' && this.phoneBusGain) {
        entry.analyserNode.connect(this.phoneBusGain);
      }
    } catch {
      // Disconnect might throw if already disconnected
    }
  }

  public updateDspFilters(channelId: string, filters: AudioDspFilters): void {
    const entry = this.channels.get(channelId);
    if (channelId.startsWith('master')) {
      this.channels.forEach((item, id) => {
        if (id.startsWith('master')) {
          item.channelData.dspFilters = { ...filters };
          if (!filters.noiseGateEnabled) {
            item.channelData.noiseGateOpen = true;
          }
        }
      });
      this.applyMasterDspFilters(filters);
      return;
    }
    if (!entry || !this.ctx) return;
    entry.channelData.dspFilters = { ...filters };

    const t = this.ctx.currentTime;
    this.applyDspToNodeSet(entry, filters, t);

    // Reset gate gain immediately to 1.0 when bypassed
    if (!filters.noiseGateEnabled) {
      entry.gateCurrentGain = 1.0;
      entry.channelData.noiseGateOpen = true;
    }
  }

  public toggleAutoNormalize(channelId: string): boolean {
    const entry = this.channels.get(channelId);
    if (!entry) return false;
    entry.channelData.autoNormalize = !entry.channelData.autoNormalize;
    return Boolean(entry.channelData.autoNormalize);
  }

  public connectNodeToMaster(node: AudioNode): void {
    const ctx = this.initAudioContext();
    if (this.masterBusGain && this.masterMonitorPreGain) {
      node.connect(this.masterBusGain);
      node.connect(this.masterMonitorPreGain);
    } else {
      node.connect(ctx.destination);
      if (this.masterStreamDest) {
        node.connect(this.masterStreamDest);
      }
    }
  }

  public playTestTone(frequency = 1000, durationMs = 2000): void {
    const ctx = this.initAudioContext();
    if (this.toneOscillator) {
      try {
        this.toneOscillator.stop();
        this.toneOscillator.disconnect();
      } catch {}
      this.toneOscillator = null;
    }

    const osc = ctx.createOscillator();
    const toneGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, ctx.currentTime);
    // Standard broadcast calibration tone at -20 dBFS (~0.18 peak on scope)
    toneGain.gain.setValueAtTime(0.14, ctx.currentTime);

    osc.connect(toneGain);
    this.connectNodeToMaster(toneGain);
    osc.start();
    this.toneOscillator = osc;

    setTimeout(() => {
      try {
        osc.stop();
        osc.disconnect();
        toneGain.disconnect();
      } catch {}
    }, durationMs);
  }

  public startMeterLoop(onUpdate: (channels: AudioChannel[]) => void): void {
    this.onMeterUpdate = onUpdate;
    const buffer = new Float32Array(128);
    const preBuffer = new Float32Array(128);
    const busBufferL = new Float32Array(128);
    const busBufferR = new Float32Array(128);
    const freqBuffer = new Uint8Array(128);
    const WAVE_POINTS = 32;
    const FFT_BANDS = 24;
    const TARGET_NORMALIZE_PEAK = Math.pow(10, -3 / 20); // -3.0 dBFS (~0.7079)
    let lastTimestamp = performance.now();

    const measureAnalyser = (analyser: AnalyserNode | null, outBuf: Float32Array<ArrayBuffer>) => {
      if (!analyser) return { peak: 0, rms: 0 };
      analyser.getFloatTimeDomainData(outBuf);
      let sumSq = 0;
      let pk = 0;
      for (let i = 0; i < outBuf.length; i++) {
        const abs = Math.abs(outBuf[i]);
        if (abs > pk) pk = abs;
        sumSq += abs * abs;
      }
      return { peak: pk, rms: Math.sqrt(sumSq / outBuf.length) };
    };

    // Log-spaced center frequencies from ~63 Hz to ~15 kHz for 24-band FFT display
    const bandCenterFreqs = Array.from({ length: FFT_BANDS }, (_, idx) => {
      const ratio = idx / (FFT_BANDS - 1);
      return 63 * Math.pow(15000 / 63, ratio);
    });

      const update = () => {
      const updatedChannels: AudioChannel[] = [];
      const perfNow = performance.now();
      const dtSec = Math.max(0.004, Math.min(0.1, (perfNow - lastTimestamp) / 1000));
      lastTimestamp = perfNow;

      const sampleRate = this.ctx?.sampleRate || 48000;
      const nyquist = sampleRate / 2;

      const anySolo = Array.from(this.channels.values()).some(
        (c) => !c.channelData.id.startsWith('master') && c.channelData.solo
      );

      this.channels.forEach((entry, channelId) => {
        const { channelData, analyserNode, preGateAnalyserNode, gateGainNode, gainNode } = entry;
        const isMasterChannel = channelId.startsWith('master');
        const isOnProgram = !isMasterChannel && this.programChannelIds.has(channelId);
        channelData.isProgramActive = isMasterChannel ? true : isOnProgram;
        const isSoloDimmed = !isMasterChannel && anySolo && !channelData.solo;

        if (channelData.muted || isSoloDimmed || channelData.volume <= 0.001) {
          channelData.peakLevel = 0;
          channelData.rmsLevel = 0;
          channelData.isClipping = false;
          channelData.compressorReductionDb = 0;
          channelData.noiseGateOpen = false;
          channelData.waveformSamples = new Array(WAVE_POINTS).fill(0);
          channelData.spectrumBands = new Array(FFT_BANDS).fill(0);
        } else {
          analyserNode.getFloatTimeDomainData(buffer);
          preGateAnalyserNode.getFloatTimeDomainData(preBuffer);

          let sumSquares = 0;
          let peak = 0;
          for (let i = 0; i < buffer.length; i++) {
            const abs = Math.abs(buffer[i]);
            if (abs > peak) peak = abs;
            sumSquares += abs * abs;
          }
          const rms = Math.sqrt(sumSquares / buffer.length);

          let prePeak = 0;
          for (let i = 0; i < preBuffer.length; i++) {
            const abs = Math.abs(preBuffer[i]);
            if (abs > prePeak) prePeak = abs;
          }

          const samples = new Array<number>(WAVE_POINTS);
          const spectrum = new Array<number>(FFT_BANDS);
          const dsp = channelData.dspFilters;
          const rawInputDb = 20 * Math.log10(Math.max(0.0001, prePeak));

          // --- 1. Noise Gate Processing (Threshold + Attack/Release) ---
          if (dsp?.noiseGateEnabled) {
            const gateThr = dsp.noiseGateThreshold ?? -42;
            const attackSec = Math.max(0.001, (dsp.noiseGateAttackMs ?? 8) / 1000);
            const releaseSec = Math.max(0.02, (dsp.noiseGateReleaseMs ?? 180) / 1000);

            const gateShouldOpen = rawInputDb >= gateThr;
            channelData.noiseGateOpen = gateShouldOpen;

            const targetGate = gateShouldOpen ? 1.0 : 0.0;
            const timeConst = gateShouldOpen ? attackSec : releaseSec;
            const coeff = 1 - Math.exp(-dtSec / timeConst);
            entry.gateCurrentGain += (targetGate - entry.gateCurrentGain) * coeff;
            if (entry.gateCurrentGain < 0.002) entry.gateCurrentGain = 0;

            if (this.ctx) {
              gateGainNode.gain.setTargetAtTime(targetGate, this.ctx.currentTime, timeConst);
            }
          } else {
            entry.gateCurrentGain = 1.0;
            channelData.noiseGateOpen = true;
            if (this.ctx) {
              gateGainNode.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.01);
            }
          }

          // --- 2. Real Web Audio Metering, Waveform Samples & FFT Spectrum ---
          channelData.peakLevel = Math.min(1, peak * channelData.volume);
          channelData.rmsLevel = Math.min(1, rms * channelData.volume);
          channelData.compressorReductionDb = dsp?.compressorEnabled
            ? Math.round((entry.compressorNode.reduction || 0) * 10) / 10
            : 0;

          const step = Math.floor(buffer.length / WAVE_POINTS);
          for (let i = 0; i < WAVE_POINTS; i++) {
            const raw = buffer[i * step] || 0;
            samples[i] = Math.max(-1, Math.min(1, raw * 2.4 * channelData.volume));
          }

          analyserNode.getByteFrequencyData(freqBuffer);
          const binCount = analyserNode.frequencyBinCount;
          for (let i = 0; i < FFT_BANDS; i++) {
            const fLow = i === 0 ? 45 : (bandCenterFreqs[i - 1] + bandCenterFreqs[i]) * 0.5;
            const fHigh =
              i === FFT_BANDS - 1 ? 18000 : (bandCenterFreqs[i] + bandCenterFreqs[i + 1]) * 0.5;
            const bStart = Math.max(0, Math.min(binCount - 1, Math.floor((fLow / nyquist) * binCount)));
            const bEnd = Math.max(bStart, Math.min(binCount - 1, Math.ceil((fHigh / nyquist) * binCount)));

            let maxVal = 0;
            for (let b = bStart; b <= bEnd; b++) {
              if (freqBuffer[b] > maxVal) maxVal = freqBuffer[b];
            }
            spectrum[i] = Math.max(0, Math.min(1, (maxVal / 255) * Math.min(1.5, channelData.volume)));
          }

          // --- 3. Auto-Normalize Gain Riding (-3.0 dBFS Peak Target) ---
          if (
            channelData.autoNormalize &&
            (!dsp?.noiseGateEnabled || channelData.noiseGateOpen) &&
            channelData.peakLevel > 0.008
          ) {
            const desiredGain = Math.max(
              0.05,
              Math.min(2.0, channelData.volume * (TARGET_NORMALIZE_PEAK / channelData.peakLevel))
            );
            const normAlpha = channelData.peakLevel > TARGET_NORMALIZE_PEAK ? 0.22 : 0.045;
            const nextVol = channelData.volume + (desiredGain - channelData.volume) * normAlpha;
            channelData.volume = Math.round(nextVol * 1000) / 1000;
            const nextDb = channelData.volume > 0.001 ? 20 * Math.log10(channelData.volume) : -60;
            channelData.volumeDb = Math.round(nextDb * 10) / 10;
            if (this.ctx) {
              gainNode.gain.setTargetAtTime(channelData.volume, this.ctx.currentTime, 0.03);
            }
          }

          channelData.waveformSamples = samples;
          channelData.spectrumBands = spectrum;
          channelData.isClipping = channelData.peakLevel >= 0.98;
        }

        updatedChannels.push({ ...channelData });
      });

      // Process Master Bus Noise Gate strictly from real Master pre-gate analyser
      const masterDsp = this.masterDspFilters;
      const realMasterPre = measureAnalyser(this.masterPreGateAnalyser, preBuffer);
      const masterSidechainPeak = realMasterPre.peak;
      if (masterDsp?.noiseGateEnabled && !this.isMutedMaster) {
        const gateThr = masterDsp.noiseGateThreshold ?? -42;
        const attackSec = Math.max(0.001, (masterDsp.noiseGateAttackMs ?? 8) / 1000);
        const releaseSec = Math.max(0.02, (masterDsp.noiseGateReleaseMs ?? 180) / 1000);
        const masterPreDb = 20 * Math.log10(Math.max(0.0001, masterSidechainPeak));
        const shouldOpen = masterPreDb >= gateThr;
        this.masterGateOpen = shouldOpen;
        const target = shouldOpen ? 1.0 : 0.0;
        const tc = shouldOpen ? attackSec : releaseSec;
        const coeff = 1 - Math.exp(-dtSec / tc);
        this.masterGateCurrentGain += (target - this.masterGateCurrentGain) * coeff;
        if (this.masterGateCurrentGain < 0.002) this.masterGateCurrentGain = 0;
        if (this.ctx) {
          this.masterGateGain?.gain.setTargetAtTime(target, this.ctx.currentTime, tc);
          this.monMasterGateGain?.gain.setTargetAtTime(target, this.ctx.currentTime, tc);
        }
      } else {
        this.masterGateCurrentGain = 1.0;
        this.masterGateOpen = true;
        if (this.ctx) {
          this.masterGateGain?.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.01);
          this.monMasterGateGain?.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.01);
        }
      }

      // Measure real stereo Master & Phone (FONE) buses directly (zero phantom simulation)
      const realMasterL = measureAnalyser(this.masterAnalyserL, busBufferL);
      const realMasterR = measureAnalyser(this.masterAnalyserR, busBufferR);
      const realPhoneL = measureAnalyser(this.phoneAnalyserL, busBufferL);
      const realPhoneR = measureAnalyser(this.phoneAnalyserR, busBufferR);

      let masterPeakL = this.isMutedMaster ? 0 : Math.min(1.05, realMasterL.peak);
      let masterPeakR = this.isMutedMaster ? 0 : Math.min(1.05, realMasterR.peak);

      if (masterDsp?.limiterEnabled) {
        const ceilingLinear = Math.pow(10, Math.max(-12, Math.min(0, masterDsp.limiterCeiling ?? -1.0)) / 20);
        masterPeakL = Math.min(masterPeakL, ceilingLinear);
        masterPeakR = Math.min(masterPeakR, ceilingLinear);
      }

      const phonePeakL = this.isPhoneMuted ? 0 : Math.min(1.05, realPhoneL.peak);
      const phonePeakR = this.isPhoneMuted ? 0 : Math.min(1.05, realPhoneR.peak);

      const masterCompReductionDb =
        masterDsp?.compressorEnabled && !this.isMutedMaster
          ? Math.round((this.masterCompressor?.reduction || 0) * 10) / 10
          : 0;

      updatedChannels.forEach((ch) => {
        if (ch.id.startsWith('master')) {
          ch.peakLevel = Math.max(masterPeakL, masterPeakR);
          ch.rmsLevel = this.isMutedMaster ? 0 : Math.max(realMasterL.rms, realMasterR.rms);
          ch.isClipping = ch.peakLevel >= 0.98;
          ch.compressorReductionDb = masterCompReductionDb;
          ch.noiseGateOpen = this.masterGateOpen;
        }
      });

      // Rolling ITU-R BS.1770 / EBU R128 loudness (-60..0 LUFS) from real Master output
      const effRmsL = this.isMutedMaster ? 0 : realMasterL.rms;
      const effRmsR = this.isMutedMaster ? 0 : realMasterR.rms;
      const instPower = effRmsL * effRmsL + effRmsR * effRmsR;
      const alpha = instPower > this.lufsPowerAvg ? 0.16 : instPower < 1e-8 ? 0.22 : 0.045;
      this.lufsPowerAvg = this.lufsPowerAvg + (instPower - this.lufsPowerAvg) * alpha;
      if (this.lufsPowerAvg < 1e-7 && instPower < 1e-7) {
        this.lufsPowerAvg = 0;
      }
      const rawLufs =
        this.lufsPowerAvg > 1e-7
          ? Math.max(-60, Math.min(0, Math.round(-0.691 + 10 * Math.log10(this.lufsPowerAvg))))
          : -60;

      const masterVolumeDb =
        this.masterVolume > 0.001
          ? Math.round(20 * Math.log10(this.masterVolume) * 10) / 10
          : -60;
      const phoneVolumeDb =
        this.phoneVolume > 0.001
          ? Math.round(20 * Math.log10(this.phoneVolume) * 10) / 10
          : -60;

      this.lastBusSnapshot = {
        masterVolume: this.masterVolume,
        masterVolumeDb,
        masterMuted: this.isMutedMaster,
        masterPeakL,
        masterPeakR,
        masterLufs: rawLufs,
        phoneVolume: this.phoneVolume,
        phoneVolumeDb,
        phoneMuted: this.isPhoneMuted,
        phonePeakL,
        phonePeakR,
      };

      if (this.onMeterUpdate) {
        this.onMeterUpdate(updatedChannels);
      }

      this.animationFrameId = requestAnimationFrame(update);
    };

    update();
  }

  public stopMeterLoop(): void {
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  public getChannel(id: string): AudioChannel | undefined {
    return this.channels.get(id)?.channelData;
  }

  public getMixedAudioStream(): MediaStream | null {
    this.initAudioContext();
    return this.masterStreamDest ? this.masterStreamDest.stream : null;
  }

  public getMasterDestinationNode(): MediaStreamAudioDestinationNode | null {
    this.initAudioContext();
    return this.masterStreamDest;
  }
}

// Global audio singleton
export const audioMixer = new StudioAudioEngine();
