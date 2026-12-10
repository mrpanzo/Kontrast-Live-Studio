/**
 * Kontrast Live Studio - Broadcast Soundboard & Audio FX Engine
 * Web Audio API real-time synthesis of broadcast sound effects, stingers, and stingers
 * Zero external asset dependencies - 100% reliable offline/online operation
 */

import { audioMixer } from './audioMixer';

export type SoundEffectId =
  | 'applause'
  | 'rimshot'
  | 'airhorn'
  | 'censor_bleep'
  | 'sub_drop'
  | 'victory'
  | 'fail'
  | 'news_stinger';

export interface SoundEffectMeta {
  id: SoundEffectId;
  name: string;
  category: 'Plateia e Ambiente' | 'Comédia e Memes' | 'Dramáticos e Acentos' | 'Vinhetas de Broadcast';
  durationDesc: string;
  hotkey: string;
  description: string;
  accentColor: string;
}

export const SOUND_EFFECTS: SoundEffectMeta[] = [
  {
    id: 'applause',
    name: 'Aplausos da Plateia',
    category: 'Plateia e Ambiente',
    durationDesc: '2.5s',
    hotkey: 'Alt+1',
    description: 'Palmas entusiásticas e vibração de plateia para boas-vindas e conquistas',
    accentColor: '#38bdf8',
  },
  {
    id: 'rimshot',
    name: 'Ba-Dum Tss! (Piada)',
    category: 'Comédia e Memes',
    durationDesc: '1.2s',
    hotkey: 'Alt+2',
    description: 'Clássica virada de bateria com caixa e prato para piadas e tiradas',
    accentColor: '#22c55e',
  },
  {
    id: 'airhorn',
    name: 'Buzina de DJ (Airhorn)',
    category: 'Comédia e Memes',
    durationDesc: '1.4s',
    hotkey: 'Alt+3',
    description: 'Buzina tri-tom marcante para momentos de hype, entradas e raids',
    accentColor: '#f59e0b',
  },
  {
    id: 'censor_bleep',
    name: 'Bip de Censura (1kHz)',
    category: 'Vinhetas de Broadcast',
    durationDesc: '0.6s',
    hotkey: 'Alt+4',
    description: 'Tom padrão de 1000 Hz para censura em transmissões ao vivo',
    accentColor: '#f43f5e',
  },
  {
    id: 'sub_drop',
    name: 'Sub-Drop Cinematográfico',
    category: 'Dramáticos e Acentos',
    durationDesc: '2.0s',
    hotkey: 'Alt+5',
    description: 'Queda profunda de graves (80Hz–25Hz) para suspense e grandes revelações',
    accentColor: '#a855f7',
  },
  {
    id: 'victory',
    name: 'Fanfarra de Vitória',
    category: 'Dramáticos e Acentos',
    durationDesc: '1.2s',
    hotkey: 'Alt+6',
    description: 'Arpejo ascendente brilhante (Dó-Mi-Sol-Dó) para vitórias e acertos',
    accentColor: '#06b6d4',
  },
  {
    id: 'fail',
    name: 'Trombone Triste (Uá-Uá)',
    category: 'Comédia e Memes',
    durationDesc: '1.8s',
    hotkey: 'Alt+7',
    description: 'Glissando descendente de metais para erros, derrotas e momentos cômicos',
    accentColor: '#eab308',
  },
  {
    id: 'news_stinger',
    name: 'Vinheta Plantão Urgente',
    category: 'Vinhetas de Broadcast',
    durationDesc: '2.2s',
    hotkey: 'Alt+8',
    description: 'Pulso rítmico urgente de jornalismo para anúncios de última hora',
    accentColor: '#ef4444',
  },
];

export class SoundboardEngine {
  private masterVolume = 0.8;

  public setVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol));
  }

  public getVolume(): number {
    return this.masterVolume;
  }

  public play(id: SoundEffectId): void {
    const ctx = audioMixer.initAudioContext();
    const now = ctx.currentTime;
    const vol = this.masterVolume;

    const outGain = ctx.createGain();
    outGain.gain.setValueAtTime(vol, now);
    audioMixer.connectNodeToMaster(outGain);

    switch (id) {
      case 'applause':
        this.playApplause(ctx, outGain, now);
        break;
      case 'rimshot':
        this.playRimshot(ctx, outGain, now);
        break;
      case 'airhorn':
        this.playAirhorn(ctx, outGain, now);
        break;
      case 'censor_bleep':
        this.playCensorBleep(ctx, outGain, now);
        break;
      case 'sub_drop':
        this.playSubDrop(ctx, outGain, now);
        break;
      case 'victory':
        this.playVictory(ctx, outGain, now);
        break;
      case 'fail':
        this.playSadTrombone(ctx, outGain, now);
        break;
      case 'news_stinger':
        this.playNewsStinger(ctx, outGain, now);
        break;
    }
  }

  /**
   * 1. Audience Applause - synthesized dual-band noise bursts
   */
  private playApplause(ctx: AudioContext, destination: GainNode, now: number): void {
    const bufferSize = ctx.sampleRate * 2.5;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
      // Pink-ish noise + random applause claps
      const white = Math.random() * 2 - 1;
      const isClap = Math.random() < 0.006 ? (Math.random() * 2 - 1) * 3 : 0;
      data[i] = (white * 0.4 + isClap) * 0.5;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.Q.setValueAtTime(1.5, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.01, now);
    env.gain.linearRampToValueAtTime(0.6, now + 0.3);
    env.gain.exponentialRampToValueAtTime(0.001, now + 2.5);

    noise.connect(filter);
    filter.connect(env);
    env.connect(destination);

    noise.start(now);
    noise.stop(now + 2.5);
  }

  /**
   * 2. Rimshot - Snare & Cymbal Ba-dum Tss
   */
  private playRimshot(ctx: AudioContext, destination: GainNode, now: number): void {
    // 1st hit: "Ba" (tom) at now
    this.triggerDrumHit(ctx, destination, now, 180, 0.12, 0.4);
    // 2nd hit: "Dum" at now + 0.18
    this.triggerDrumHit(ctx, destination, now + 0.18, 140, 0.14, 0.5);
    // 3rd hit: "Tss" (cymbal crash) at now + 0.36
    this.triggerCymbalSplash(ctx, destination, now + 0.36, 0.8);
  }

  private triggerDrumHit(ctx: AudioContext, dest: GainNode, time: number, freq: number, dur: number, gainVal: number): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(30, time + dur);
    g.gain.setValueAtTime(gainVal, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(time);
    osc.stop(time + dur);
  }

  private triggerCymbalSplash(ctx: AudioContext, dest: GainNode, time: number, dur: number): void {
    const bufferSize = ctx.sampleRate * dur;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6000, time);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.7, time);
    env.gain.exponentialRampToValueAtTime(0.001, time + dur);
    noise.connect(filter);
    filter.connect(env);
    env.connect(dest);
    noise.start(time);
    noise.stop(time + dur);
  }

  /**
   * 3. DJ Airhorn - Tri-tone saw brass blast
   */
  private playAirhorn(ctx: AudioContext, destination: GainNode, now: number): void {
    const blasts = [0, 0.22, 0.45];
    const freqs = [370, 466, 554]; // F#4, A#4, C#5 power chord

    blasts.forEach((offset) => {
      const t = now + offset;
      const blastDur = 0.16;

      freqs.forEach((f) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f * 0.98, t);
        osc.frequency.linearRampToValueAtTime(f * 1.02, t + blastDur);

        g.gain.setValueAtTime(0.18, t);
        g.gain.linearRampToValueAtTime(0.001, t + blastDur);

        osc.connect(g);
        g.connect(destination);
        osc.start(t);
        osc.stop(t + blastDur);
      });
    });
  }

  /**
   * 4. 1kHz Censor Bleep
   */
  private playCensorBleep(ctx: AudioContext, destination: GainNode, now: number): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1000, now);
    g.gain.setValueAtTime(0.4, now);
    g.gain.setValueAtTime(0.4, now + 0.55);
    g.gain.linearRampToValueAtTime(0.001, now + 0.6);

    osc.connect(g);
    g.connect(destination);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  /**
   * 5. Cinematic Sub-Bass Drop
   */
  private playSubDrop(ctx: AudioContext, destination: GainNode, now: number): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(90, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 2.0);

    g.gain.setValueAtTime(0.8, now);
    g.gain.linearRampToValueAtTime(0.6, now + 0.4);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.0);

    osc.connect(g);
    g.connect(destination);
    osc.start(now);
    osc.stop(now + 2.0);
  }

  /**
   * 6. Victory Chime (C-E-G-C Arpeggio)
   */
  private playVictory(ctx: AudioContext, destination: GainNode, now: number): void {
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.12;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.35, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);

      osc.connect(g);
      g.connect(destination);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }

  /**
   * 7. Sad Trombone (Wah-Wah-Wah-Wahhh)
   */
  private playSadTrombone(ctx: AudioContext, destination: GainNode, now: number): void {
    const notes = [
      { f: 293.66, t: 0, d: 0.35 },    // D4
      { f: 277.18, t: 0.38, d: 0.35 }, // C#4
      { f: 261.63, t: 0.76, d: 0.35 }, // C4
      { f: 246.94, t: 1.15, d: 0.7 },  // B3 with slide
    ];

    notes.forEach((n) => {
      const t = now + n.t;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(n.f, t);
      if (n.d > 0.4) {
        osc.frequency.linearRampToValueAtTime(n.f * 0.92, t + n.d);
      }

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(600, t);
      filter.frequency.linearRampToValueAtTime(1400, t + n.d * 0.5);
      filter.frequency.linearRampToValueAtTime(400, t + n.d);

      g.gain.setValueAtTime(0.3, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + n.d);

      osc.connect(filter);
      filter.connect(g);
      g.connect(destination);
      osc.start(t);
      osc.stop(t + n.d);
    });
  }

  /**
   * 8. Breaking News Stinger
   */
  private playNewsStinger(ctx: AudioContext, destination: GainNode, now: number): void {
    const hits = [0, 0.15, 0.3, 0.45, 0.6, 0.9];
    hits.forEach((offset, idx) => {
      const t = now + offset;
      const isFinal = idx === hits.length - 1;
      const freq = isFinal ? 440 : 330;

      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);

      const dur = isFinal ? 1.0 : 0.12;
      g.gain.setValueAtTime(isFinal ? 0.4 : 0.25, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(g);
      g.connect(destination);
      osc.start(t);
      osc.stop(t + dur);
    });
  }
}

export const broadcastSoundboard = new SoundboardEngine();
