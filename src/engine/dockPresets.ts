/**
 * Kontrast Live Studio - Modular Dock Presets & State Manager
 * Provides OBS Studio / Premiere style 100% modular dockable layout configurations
 */

import {
  DockConfig,
  DockId,
  WorkspacePreset,
  ZoneDirections,
  ZoneSizes,
} from '../types';

export const DEFAULT_ZONE_SIZES: ZoneSizes = {
  leftWidth: 280,
  rightWidth: 340,
  bottomHeight: 280,
};

export const DEFAULT_ZONE_DIRECTIONS: ZoneDirections = {
  left: 'vertical',
  center: 'horizontal',
  bottom: 'horizontal',
  right: 'vertical',
};

export const DEFAULT_DOCKS: Record<DockId, DockConfig> = {
  pvw_monitor: {
    id: 'pvw_monitor',
    title: 'Preview (PVW 16:9)',
    isOpen: true,
    isCollapsed: false,
    isFloating: false,
    zone: 'center',
    order: 0,
    flexWeight: 1.15,
    floatingPos: { x: 80, y: 80, w: 540, h: 360 },
    zIndex: 10,
  },
  switcher: {
    id: 'switcher',
    title: 'Mesa de Corte & Transições',
    isOpen: true,
    isCollapsed: false,
    isFloating: false,
    zone: 'center',
    order: 1,
    flexWeight: 0.54,
    floatingPos: { x: 520, y: 90, w: 260, h: 460 },
    zIndex: 11,
  },
  pgm_monitor: {
    id: 'pgm_monitor',
    title: 'Program (PGM 16:9)',
    isOpen: true,
    isCollapsed: false,
    isFloating: false,
    zone: 'center',
    order: 2,
    flexWeight: 1.15,
    floatingPos: { x: 640, y: 80, w: 540, h: 360 },
    zIndex: 10,
  },
  vertical_monitor: {
    id: 'vertical_monitor',
    title: 'Vertical (9:16)',
    isOpen: true,
    isCollapsed: false,
    isFloating: false,
    zone: 'center',
    order: 3,
    flexWeight: 0.46,
    floatingPos: { x: 960, y: 80, w: 260, h: 460 },
    zIndex: 10,
  },
  scenes: {
    id: 'scenes',
    title: 'Cenas',
    isOpen: true,
    isCollapsed: false,
    isFloating: false,
    zone: 'left',
    order: 0,
    flexWeight: 0.9,
    floatingPos: { x: 60, y: 120, w: 320, h: 360 },
    zIndex: 10,
  },
  sources: {
    id: 'sources',
    title: 'Fontes / Camadas',
    isOpen: true,
    isCollapsed: false,
    isFloating: false,
    zone: 'left',
    order: 1,
    flexWeight: 1.1,
    floatingPos: { x: 60, y: 440, w: 340, h: 420 },
    zIndex: 10,
  },
  inputs: {
    id: 'inputs',
    title: 'Live Inputs (Multiview)',
    isOpen: false,
    isCollapsed: false,
    isFloating: false,
    zone: 'bottom',
    order: 0,
    flexWeight: 1,
    floatingPos: { x: 160, y: 120, w: 860, h: 460 },
    zIndex: 12,
  },
  mixer: {
    id: 'mixer',
    title: 'Audio Mixer (Web Audio)',
    isOpen: true,
    isCollapsed: false,
    isFloating: false,
    zone: 'bottom',
    order: 1,
    flexWeight: 1,
    floatingPos: { x: 200, y: 350, w: 840, h: 340 },
    zIndex: 10,
  },
  master_meter: {
    id: 'master_meter',
    title: 'MIXER DE ÁUDIO',
    isOpen: true,
    isCollapsed: false,
    isFloating: false,
    zone: 'right',
    order: 10,
    flexWeight: 0.75,
    floatingPos: { x: 1060, y: 240, w: 248, h: 480 },
    zIndex: 12,
  },
  color: {
    id: 'color',
    title: 'Transform, Color Wheels & 3D LUTs',
    isOpen: false,
    isCollapsed: false,
    isFloating: false,
    zone: 'right',
    order: 0,
    flexWeight: 1,
    floatingPos: { x: 300, y: 100, w: 720, h: 560 },
    zIndex: 15,
  },
  tools: {
    id: 'tools',
    title: 'Production Tools & Lower Thirds',
    isOpen: false,
    isCollapsed: false,
    isFloating: false,
    zone: 'right',
    order: 1,
    flexWeight: 1,
    floatingPos: { x: 320, y: 120, w: 720, h: 540 },
    zIndex: 15,
  },
  multistream: {
    id: 'multistream',
    title: 'Multistream & Encoders',
    isOpen: false,
    isCollapsed: false,
    isFloating: false,
    zone: 'right',
    order: 2,
    flexWeight: 1,
    floatingPos: { x: 180, y: 70, w: 920, h: 640 },
    zIndex: 15,
  },
};

export function migrateDockLayout(raw: unknown): Record<DockId, DockConfig> {
  const sanitized: Record<DockId, DockConfig> = JSON.parse(JSON.stringify(DEFAULT_DOCKS));
  if (!raw || typeof raw !== 'object') return sanitized;
  const parsed = raw as Record<string, Partial<DockConfig>>;

  // Migrate legacy monolithic 'monitors' dock if present and new monitor docks aren't saved yet
  const legacyMonitors = parsed['monitors'];
  if (legacyMonitors && !parsed['pvw_monitor'] && !parsed['pgm_monitor']) {
    const baseZone = legacyMonitors.zone || 'center';
    const isOpen = legacyMonitors.isOpen ?? true;
    const isCollapsed = legacyMonitors.isCollapsed ?? false;
    sanitized.pvw_monitor = { ...sanitized.pvw_monitor, zone: baseZone, isOpen, isCollapsed };
    sanitized.switcher = { ...sanitized.switcher, zone: baseZone, isOpen, isCollapsed };
    sanitized.pgm_monitor = { ...sanitized.pgm_monitor, zone: baseZone, isOpen, isCollapsed };
    sanitized.vertical_monitor = { ...sanitized.vertical_monitor, zone: baseZone, isOpen, isCollapsed };
  }

  (Object.keys(DEFAULT_DOCKS) as DockId[]).forEach((k) => {
    if (parsed[k]) {
      sanitized[k] = {
        ...DEFAULT_DOCKS[k],
        ...parsed[k],
        id: k,
        title: DEFAULT_DOCKS[k].title,
        floatingPos: {
          ...DEFAULT_DOCKS[k].floatingPos,
          ...(parsed[k]?.floatingPos || {}),
        },
      };
    }
  });

  // One-time migration: place MIXER DE ÁUDIO (master_meter) in the right corner dock
  try {
    const MIGRATION_KEY = 'kontrast_master_meter_right_v1';
    if (!localStorage.getItem(MIGRATION_KEY)) {
      sanitized.master_meter = {
        ...sanitized.master_meter,
        isOpen: true,
        isCollapsed: false,
        isFloating: false,
        zone: 'right',
        order: 10,
        flexWeight: 0.75,
      };
      delete sanitized.master_meter.tabGroup;
      localStorage.setItem(MIGRATION_KEY, '1');
    }
  } catch {}

  return sanitized;
}

const clearTabGroup = (d: DockConfig): DockConfig => {
  const copy = { ...d };
  delete copy.tabGroup;
  return copy;
};

export const WORKSPACE_PRESETS: Record<
  WorkspacePreset,
  { label: string; desc: string; apply: (current: Record<DockId, DockConfig>) => Record<DockId, DockConfig> }
> = {
  standard: {
    label: 'Estúdio Padrão',
    desc: 'Cenas & Fontes à esquerda; PVW, Corte, PGM e 9:16 ao centro; Mixer e Master embaixo.',
    apply: (curr) => ({
      ...curr,
      pvw_monitor: { ...clearTabGroup(curr.pvw_monitor), isOpen: true, isFloating: false, zone: 'center', order: 0, flexWeight: 1.15, isCollapsed: false },
      switcher: { ...clearTabGroup(curr.switcher), isOpen: true, isFloating: false, zone: 'center', order: 1, flexWeight: 0.54, isCollapsed: false },
      pgm_monitor: { ...clearTabGroup(curr.pgm_monitor), isOpen: true, isFloating: false, zone: 'center', order: 2, flexWeight: 1.15, isCollapsed: false },
      vertical_monitor: { ...clearTabGroup(curr.vertical_monitor), isOpen: true, isFloating: false, zone: 'center', order: 3, flexWeight: 0.46, isCollapsed: false },
      scenes: { ...clearTabGroup(curr.scenes), isOpen: true, isFloating: false, zone: 'left', order: 0, flexWeight: 0.9, isCollapsed: false },
      sources: { ...clearTabGroup(curr.sources), isOpen: true, isFloating: false, zone: 'left', order: 1, flexWeight: 1.1, isCollapsed: false },
      inputs: { ...curr.inputs, isOpen: false, isFloating: false },
      mixer: { ...clearTabGroup(curr.mixer), isOpen: true, isFloating: false, zone: 'bottom', order: 0, flexWeight: 1, isCollapsed: false },
      master_meter: { ...clearTabGroup(curr.master_meter), isOpen: true, isFloating: false, zone: 'right', order: 10, flexWeight: 0.75, isCollapsed: false },
      color: { ...curr.color, isOpen: false, isFloating: false },
      tools: { ...curr.tools, isOpen: false, isFloating: false },
      multistream: { ...curr.multistream, isOpen: false, isFloating: false },
    }),
  },
  live_inputs: {
    label: 'Cenas ao Vivo',
    desc: 'Grade de miniaturas em tempo real das cenas com corte instantâneo e tally PGM/PVW.',
    apply: (curr) => ({
      ...curr,
      pvw_monitor: { ...curr.pvw_monitor, isOpen: true, isFloating: false, zone: 'center', order: 0, isCollapsed: false },
      switcher: { ...curr.switcher, isOpen: true, isFloating: false, zone: 'center', order: 1, isCollapsed: false },
      pgm_monitor: { ...curr.pgm_monitor, isOpen: true, isFloating: false, zone: 'center', order: 2, isCollapsed: false },
      vertical_monitor: { ...curr.vertical_monitor, isOpen: false, isFloating: false },
      scenes: { ...curr.scenes, isOpen: true, isFloating: false, zone: 'left', order: 0, isCollapsed: false },
      sources: { ...curr.sources, isOpen: true, isFloating: false, zone: 'left', order: 1, isCollapsed: false },
      inputs: { ...curr.inputs, isOpen: true, isFloating: false, zone: 'bottom', order: 0, isCollapsed: false },
      mixer: { ...curr.mixer, isOpen: false, isFloating: false },
      master_meter: { ...clearTabGroup(curr.master_meter), isOpen: true, isFloating: false, zone: 'right', order: 10, flexWeight: 0.75, isCollapsed: false },
      color: { ...curr.color, isOpen: false, isFloating: false },
      tools: { ...curr.tools, isOpen: false, isFloating: false },
      multistream: { ...curr.multistream, isOpen: false, isFloating: false },
    }),
  },
  colorist: {
    label: 'Suíte de Colorista',
    desc: 'Color Wheels de 3 vias, Scopes e 3D LUTs lado a lado com os monitores de preview.',
    apply: (curr) => ({
      ...curr,
      pvw_monitor: { ...curr.pvw_monitor, isOpen: true, isFloating: false, zone: 'center', order: 0, isCollapsed: false },
      switcher: { ...curr.switcher, isOpen: false, isFloating: false },
      pgm_monitor: { ...curr.pgm_monitor, isOpen: true, isFloating: false, zone: 'center', order: 1, isCollapsed: false },
      vertical_monitor: { ...curr.vertical_monitor, isOpen: false, isFloating: false },
      color: { ...curr.color, isOpen: true, isFloating: false, zone: 'right', order: 0, isCollapsed: false },
      scenes: { ...curr.scenes, isOpen: true, isFloating: false, zone: 'left', order: 0, isCollapsed: false },
      sources: { ...curr.sources, isOpen: true, isFloating: false, zone: 'left', order: 1, isCollapsed: false },
      inputs: { ...curr.inputs, isOpen: false, isFloating: false },
      mixer: { ...curr.mixer, isOpen: false, isFloating: false },
      master_meter: { ...curr.master_meter, isOpen: false, isFloating: false },
      tools: { ...curr.tools, isOpen: false, isFloating: false },
      multistream: { ...curr.multistream, isOpen: false, isFloating: false },
    }),
  },
  audio_director: {
    label: 'Diretor de Áudio',
    desc: 'Console expandido do mixer Web Audio multicanal com tom de calibração e medidores master.',
    apply: (curr) => ({
      ...curr,
      pvw_monitor: { ...curr.pvw_monitor, isOpen: true, isFloating: false, zone: 'center', order: 0, isCollapsed: false },
      switcher: { ...curr.switcher, isOpen: true, isFloating: false, zone: 'center', order: 1, isCollapsed: false },
      pgm_monitor: { ...curr.pgm_monitor, isOpen: true, isFloating: false, zone: 'center', order: 2, isCollapsed: false },
      vertical_monitor: { ...curr.vertical_monitor, isOpen: false, isFloating: false },
      mixer: { ...curr.mixer, isOpen: true, isFloating: false, zone: 'bottom', order: 0, flexWeight: 1, isCollapsed: false },
      master_meter: { ...clearTabGroup(curr.master_meter), isOpen: true, isFloating: false, zone: 'right', order: 10, flexWeight: 0.75, isCollapsed: false },
      scenes: { ...curr.scenes, isOpen: true, isFloating: false, zone: 'left', order: 0, isCollapsed: false },
      sources: { ...curr.sources, isOpen: true, isFloating: false, zone: 'left', order: 1, isCollapsed: false },
      inputs: { ...curr.inputs, isOpen: false, isFloating: false },
      color: { ...curr.color, isOpen: false, isFloating: false },
      tools: { ...curr.tools, isOpen: false, isFloating: false },
      multistream: { ...curr.multistream, isOpen: false, isFloating: false },
    }),
  },
  vertical_first: {
    label: 'Foco Vertical 9:16',
    desc: 'Otimizado para lives mobile no TikTok / Reels com chat ao vivo e GCs acoplados.',
    apply: (curr) => ({
      ...curr,
      pvw_monitor: { ...curr.pvw_monitor, isOpen: false, isFloating: false },
      switcher: { ...curr.switcher, isOpen: true, isFloating: false, zone: 'center', order: 0, flexWeight: 0.55, isCollapsed: false },
      pgm_monitor: { ...curr.pgm_monitor, isOpen: true, isFloating: false, zone: 'center', order: 1, flexWeight: 1, isCollapsed: false },
      vertical_monitor: { ...curr.vertical_monitor, isOpen: true, isFloating: false, zone: 'center', order: 2, flexWeight: 0.8, isCollapsed: false },
      tools: { ...curr.tools, isOpen: true, isFloating: false, zone: 'right', order: 0, isCollapsed: false },
      scenes: { ...curr.scenes, isOpen: true, isFloating: false, zone: 'left', order: 0, isCollapsed: false },
      sources: { ...curr.sources, isOpen: true, isFloating: false, zone: 'left', order: 1, isCollapsed: false },
      inputs: { ...curr.inputs, isOpen: false, isFloating: false },
      mixer: { ...curr.mixer, isOpen: false, isFloating: false },
      master_meter: { ...curr.master_meter, isOpen: false, isFloating: false },
      color: { ...curr.color, isOpen: false, isFloating: false },
      multistream: { ...curr.multistream, isOpen: false, isFloating: false },
    }),
  },
  multistream: {
    label: 'Controle Multistream',
    desc: 'Controle simultâneo de entrega RTMP / SRT com bitrate ao vivo e status dos codificadores.',
    apply: (curr) => ({
      ...curr,
      pvw_monitor: { ...curr.pvw_monitor, isOpen: true, isFloating: false, zone: 'center', order: 0, isCollapsed: false },
      switcher: { ...curr.switcher, isOpen: true, isFloating: false, zone: 'center', order: 1, isCollapsed: false },
      pgm_monitor: { ...curr.pgm_monitor, isOpen: true, isFloating: false, zone: 'center', order: 2, isCollapsed: false },
      vertical_monitor: { ...curr.vertical_monitor, isOpen: true, isFloating: false, zone: 'center', order: 3, isCollapsed: false },
      multistream: { ...curr.multistream, isOpen: true, isFloating: false, zone: 'right', order: 0, isCollapsed: false },
      scenes: { ...curr.scenes, isOpen: true, isFloating: false, zone: 'left', order: 0, isCollapsed: false },
      sources: { ...curr.sources, isOpen: true, isFloating: false, zone: 'left', order: 1, isCollapsed: false },
      inputs: { ...curr.inputs, isOpen: false, isFloating: false },
      mixer: { ...curr.mixer, isOpen: true, isFloating: false, zone: 'bottom', order: 0, isCollapsed: false },
      master_meter: { ...clearTabGroup(curr.master_meter), isOpen: true, isFloating: false, zone: 'right', order: 10, flexWeight: 0.75, isCollapsed: false },
      color: { ...curr.color, isOpen: false, isFloating: false },
      tools: { ...curr.tools, isOpen: false, isFloating: false },
    }),
  },
  all_docks: {
    label: 'Todos os Painéis (Master)',
    desc: 'Todos os 12 módulos abertos simultaneamente nas áreas Esquerda, Centro, Inferior e Direita.',
    apply: (curr) => ({
      ...curr,
      pvw_monitor: { ...curr.pvw_monitor, isOpen: true, isFloating: false, zone: 'center', order: 0, isCollapsed: false },
      switcher: { ...curr.switcher, isOpen: true, isFloating: false, zone: 'center', order: 1, isCollapsed: false },
      pgm_monitor: { ...curr.pgm_monitor, isOpen: true, isFloating: false, zone: 'center', order: 2, isCollapsed: false },
      vertical_monitor: { ...curr.vertical_monitor, isOpen: true, isFloating: false, zone: 'center', order: 3, isCollapsed: false },
      scenes: { ...curr.scenes, isOpen: true, isFloating: false, zone: 'left', order: 0, isCollapsed: false },
      sources: { ...curr.sources, isOpen: true, isFloating: false, zone: 'left', order: 1, isCollapsed: false },
      inputs: { ...curr.inputs, isOpen: true, isFloating: false, zone: 'bottom', order: 0, isCollapsed: false },
      mixer: { ...curr.mixer, isOpen: true, isFloating: false, zone: 'bottom', order: 1, isCollapsed: false },
      master_meter: { ...clearTabGroup(curr.master_meter), isOpen: true, isFloating: false, zone: 'right', order: 10, flexWeight: 0.75, isCollapsed: false },
      color: { ...curr.color, isOpen: true, isFloating: false, zone: 'right', order: 0, isCollapsed: false },
      tools: { ...curr.tools, isOpen: true, isFloating: false, zone: 'right', order: 1, isCollapsed: false },
      multistream: { ...curr.multistream, isOpen: true, isFloating: false, zone: 'right', order: 2, isCollapsed: false },
    }),
  },
  custom: {
    label: 'Layout Personalizado',
    desc: 'Organização modular de painéis definida pelo usuário e salva localmente.',
    apply: (curr) => curr,
  },
};
