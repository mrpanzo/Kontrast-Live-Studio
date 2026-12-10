/**
 * Initial Studio Scenes, Sample Sources, and Channel Presets
 */

import { StudioScene, StudioSource, AudioChannel, LowerThirdItem, ChatComment } from '../types';

export const DEFAULT_COLOR_GRADING = {
  enabled: true,
  exposure: 0,
  contrast: 6,
  saturation: 10,
  brightness: 0,
  temperature: 4, // subtle warmth
  tint: 0,
  highlights: -5,
  shadows: 8,
  hue: 0,
  lift: { r: 0.0, g: -0.02, b: 0.03, luma: 0.0 }, // subtle cinema shadow
  gamma: { r: 0.0, g: 0.0, b: 0.0, luma: 0.0 },
  gain: { r: 0.04, g: 0.02, b: -0.02, luma: 0.0 }, // golden highlights
  lutEnabled: false,
  lutId: 'broadcast_rec709',
  lutName: 'Broadcast Limpo Rec.709',
  lutIntensity: 0.85,
};

export const DEFAULT_FILTERS = {
  chromaKeyEnabled: false,
  chromaKeyColor: '#00FF00',
  chromaSimilarity: 40,
  chromaSmoothness: 10,
  chromaSpillReduction: 30,
  blurEnabled: false,
  blurRadius: 0,
  sharpenEnabled: false,
  sharpenAmount: 20,
  cornerRadius: 0,
};

export const INITIAL_AUDIO_CHANNELS: AudioChannel[] = [
  {
    id: 'master_h',
    name: 'Master 16:9',
    type: 'master_h',
    volume: 1.0,
    volumeDb: 0.0,
    muted: false,
    solo: false,
    pan: 0,
    monitorMode: 'monitor_and_output',
    peakLevel: 0,
    rmsLevel: 0,
    isClipping: false,
  },
  {
    id: 'master_v',
    name: 'Master 9:16',
    type: 'master_v',
    volume: 1.0,
    volumeDb: 0.0,
    muted: false,
    solo: false,
    pan: 0,
    monitorMode: 'off',
    peakLevel: 0,
    rmsLevel: 0,
    isClipping: false,
  },
];

export interface DiscoveredNdiDevice {
  name: string;
  ipAddress: string;
  resolution: string;
  frameRate: number;
  colorSpace: 'UYVY' | 'RGBA' | 'P216';
  bandwidth: 'highest' | 'lowest';
  channels: number;
  deviceModel: string;
}

export const INITIAL_LOWER_THIRDS: LowerThirdItem[] = [];

export const INITIAL_CHAT_COMMENTS: ChatComment[] = [];

export const INITIAL_SCENES: StudioScene[] = [
  {
    id: 'scene_main',
    name: 'Cena 1',
    thumbnailUrl: '',
    sources: [],
  },
];
