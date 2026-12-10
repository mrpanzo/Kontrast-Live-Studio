/**
 * DualMonitorView Component - Kontrast Live Studio
 * Simultaneous Preview (PVW), Program Horizontal (16:9), and Vertical (9:16) monitors
 * With Safe Margins grid, interactive PVW source framing/transform/edit, and T-Bar transition fader
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Radio,
  Disc,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Presentation,
  Camera,
  Scissors,
  Move,
  Maximize2,
  AlignCenter,
  RotateCcw,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Sliders,
  ArrowUp,
  ArrowDown,
  Type,
  Check,
  X,
  Settings2,
  PanelTop,
  PanelBottom,
  ArrowUpDown,
  LayoutGrid,
  GripHorizontal,
  Plus,
} from 'lucide-react';
import {
  AspectRatioFormat,
  AudioChannel,
  MediaSourceConfig,
  MonitorViewMode,
  OverlayBindingTarget,
  OverlaySlotState,
  PowerPointDeckConfig,
  SourceTransform,
  StudioScene,
  StudioSettings,
  StudioSource,
  TransformAlignment,
  TransitionEffectConfig,
} from '../../types';
import { TransitionGallery } from '../transitions/TransitionGallery';
import { StingerSetupModal } from '../transitions/StingerSetupModal';
import { RangeSlider } from '../common/RangeSlider';
import { TakeSwitcherColumn, OverlayOptionItem } from './TakeSwitcherColumn';
import { MediaTimelineBar } from './MediaTimelineBar';
import { broadcastCompositor } from '../../engine/compositor';

interface DualMonitorViewProps {
  horizontalCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  verticalCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  previewCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  activeScene: StudioScene | null;
  previewScene?: StudioScene | null;
  scenes?: StudioScene[];
  audioChannels?: AudioChannel[];
  hasStagedPreview?: boolean;
  selectedSourceId: string | null;
  onSelectSource: (id: string | null) => void;
  onSelectPreviewSource?: (id: string | null) => void;
  isStreamingHorizontal: boolean;
  isStreamingVertical: boolean;
  isRecordingHorizontal: boolean;
  isRecordingVertical: boolean;
  onToggleStream: (format: AspectRatioFormat) => void;
  onToggleRecord: (format: AspectRatioFormat) => void;
  onTransitionCut: () => void;
  onTransitionAuto: () => void;
  transitionConfig: TransitionEffectConfig;
  onUpdateTransitionConfig: (config: TransitionEffectConfig) => void;
  onTBarChange?: (progress: number) => void;
  isFadeToBlack?: boolean;
  onToggleFadeToBlack?: () => void;
  overlaySlots?: OverlaySlotState[];
  overlayOptions?: OverlayOptionItem[];
  onToggleOverlaySlot?: (slot: 1 | 2 | 3 | 4) => void;
  onAssignOverlaySlot?: (slot: 1 | 2 | 3 | 4, target: OverlayBindingTarget | null) => void;
  autoCutEnabled?: boolean;
  onToggleAutoCut?: () => void;
  autoCutThresholdDb?: number;
  onChangeAutoCutThresholdDb?: (db: number) => void;
  autoCutCooldownMs?: number;
  onChangeAutoCutCooldownMs?: (ms: number) => void;
  autoCutMapping?: Record<string, string>;
  onChangeAutoCutMapping?: (channelId: string, sceneId: string) => void;
  isGalleryOpen?: boolean;
  onToggleGallery?: (open: boolean) => void;
  isVirtualCamActive?: boolean;
  onUpdateSourceTransform?: (
    sourceId: string,
    format: AspectRatioFormat,
    updates: Partial<StudioSource['horizontalTransform']>
  ) => void;
  onUpdatePreviewSourceTransform?: (
    sourceId: string,
    updates: Partial<StudioSource['horizontalTransform']>
  ) => void;
  onUpdateBusSourceTransform?: (
    sourceId: string,
    bus: 'pvw' | 'pgm',
    format: AspectRatioFormat,
    updates: Partial<StudioSource['horizontalTransform']>
  ) => void;
  onBatchUpdateBusTransforms?: (
    bus: 'pvw' | 'pgm',
    format: AspectRatioFormat,
    patches: { sourceId: string; updates: Partial<StudioSource['horizontalTransform']> }[],
    label?: string
  ) => void;
  onToggleBusFormatVisibility?: (
    sourceId: string,
    bus: 'pvw' | 'pgm',
    format: AspectRatioFormat
  ) => void;
  onToggleBusFormatLock?: (
    sourceId: string,
    bus: 'pvw' | 'pgm',
    format: AspectRatioFormat
  ) => void;
  onMoveBusFormatSource?: (
    sourceId: string,
    bus: 'pvw' | 'pgm',
    format: AspectRatioFormat,
    direction: 'up' | 'down'
  ) => void;
  onOpenAddSourceForVerticalSlot?: (
    bus: 'pvw' | 'pgm',
    verticalTransform: Partial<SourceTransform>,
    slotLabel?: string,
    initialPreset?: 'full' | 'top_half' | 'bottom_half' | 'custom'
  ) => void;
  onCloneSourceToVerticalSlot?: (
    sourceId: string,
    fromSceneId: string,
    bus: 'pvw' | 'pgm',
    verticalPatch: Partial<SourceTransform>
  ) => void;
  onOpenTransform?: (sourceId: string, format: AspectRatioFormat, bus?: 'pvw' | 'pgm') => void;
  onOpenColorGrading?: (sourceId: string) => void;
  onEditSourceOptions?: (sourceId: string) => void;
  onTogglePreviewVisibility?: (sourceId: string) => void;
  onTogglePreviewLock?: (sourceId: string) => void;
  onMovePreviewSource?: (sourceId: string, direction: 'up' | 'down') => void;
  onUpdatePreviewSourceText?: (sourceId: string, textContent: string) => void;
  onUpdatePreviewMediaPlaying?: (sourceId: string, isPlaying: boolean) => void;
  onUpdateBusMediaConfig?: (
    sourceId: string,
    bus: 'pvw' | 'pgm',
    updates: Partial<MediaSourceConfig>
  ) => void;
  onUpdatePowerPointConfig?: (sourceId: string, updates: Partial<PowerPointDeckConfig>) => void;
  viewMode?: MonitorViewMode;
  showSafeAreas?: boolean;
  guidesConfig?: StudioSettings['guides'];
  pane?: 'all' | 'pvw' | 'pgm' | 'vertical' | 'switcher';
  controlledTBarValue?: number;
  onTBarProgressChange?: (val: number) => void;
}

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface DragSession {
  canvasTarget: 'pvw' | 'vertical';
  bus: 'pvw' | 'pgm';
  canvasWidth: number;
  canvasHeight: number;
  mode: 'move' | 'resize' | 'rotate';
  handle?: ResizeHandle;
  sourceId: string;
  startCanvasX: number;
  startCanvasY: number;
  startTransform: SourceTransform;
  startResolved: {
    drawX: number;
    drawY: number;
    drawW: number;
    drawH: number;
    rotCenterX: number;
    rotCenterY: number;
  };
}

interface SnapGuides {
  x?: number;
  y?: number;
}

function getAlignmentAnchorOffsets(
  alignment: TransformAlignment,
  boxW: number,
  boxH: number
): { dx: number; dy: number } {
  let dx = 0;
  let dy = 0;
  if (alignment === 'top_center' || alignment === 'center' || alignment === 'bottom_center') {
    dx = -boxW / 2;
  } else if (
    alignment === 'top_right' ||
    alignment === 'center_right' ||
    alignment === 'bottom_right'
  ) {
    dx = -boxW;
  }
  if (alignment === 'center_left' || alignment === 'center' || alignment === 'center_right') {
    dy = -boxH / 2;
  } else if (
    alignment === 'bottom_left' ||
    alignment === 'bottom_center' ||
    alignment === 'bottom_right'
  ) {
    dy = -boxH;
  }
  return { dx, dy };
}

function getHandleWorldPoint(
  resolved: {
    drawX: number;
    drawY: number;
    drawW: number;
    drawH: number;
    rotCenterX: number;
    rotCenterY: number;
  },
  rotationDeg: number,
  u: number,
  v: number
): { x: number; y: number } {
  const lx = resolved.drawX + resolved.drawW * u - resolved.rotCenterX;
  const ly = resolved.drawY + resolved.drawH * v - resolved.rotCenterY;
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: resolved.rotCenterX + lx * cos - ly * sin,
    y: resolved.rotCenterY + lx * sin + ly * cos,
  };
}

const HANDLE_OPPOSITE_UV: Record<ResizeHandle, { u: number; v: number }> = {
  nw: { u: 1, v: 1 },
  n: { u: 0.5, v: 1 },
  ne: { u: 0, v: 1 },
  e: { u: 0, v: 0.5 },
  se: { u: 0, v: 0 },
  s: { u: 0.5, v: 0 },
  sw: { u: 1, v: 0 },
  w: { u: 1, v: 0.5 },
};

const HANDLE_CURSOR: Record<ResizeHandle, string> = {
  nw: 'nwse-resize',
  se: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
};

export const DualMonitorView: React.FC<DualMonitorViewProps> = ({
  horizontalCanvasRef,
  verticalCanvasRef,
  previewCanvasRef,
  activeScene,
  previewScene = null,
  scenes = [],
  audioChannels = [],
  hasStagedPreview = false,
  selectedSourceId,
  onSelectSource,
  onSelectPreviewSource,
  isStreamingHorizontal,
  isStreamingVertical,
  isRecordingHorizontal,
  isRecordingVertical,
  onToggleStream,
  onToggleRecord,
  onTransitionCut,
  onTransitionAuto,
  transitionConfig,
  onUpdateTransitionConfig,
  onTBarChange,
  isFadeToBlack = false,
  onToggleFadeToBlack,
  overlaySlots = [
    { slot: 1, target: null },
    { slot: 2, target: null },
    { slot: 3, target: null },
    { slot: 4, target: null },
  ],
  overlayOptions = [],
  onToggleOverlaySlot,
  onAssignOverlaySlot,
  autoCutEnabled = false,
  onToggleAutoCut,
  autoCutThresholdDb = -26,
  onChangeAutoCutThresholdDb,
  autoCutCooldownMs = 2500,
  onChangeAutoCutCooldownMs,
  autoCutMapping = {},
  onChangeAutoCutMapping,
  isGalleryOpen: controlledGalleryOpen,
  onToggleGallery,
  isVirtualCamActive = false,
  onUpdateSourceTransform,
  onUpdatePreviewSourceTransform,
  onUpdateBusSourceTransform,
  onBatchUpdateBusTransforms,
  onToggleBusFormatVisibility,
  onToggleBusFormatLock,
  onMoveBusFormatSource,
  onOpenAddSourceForVerticalSlot,
  onCloneSourceToVerticalSlot,
  onOpenTransform,
  onOpenColorGrading,
  onEditSourceOptions,
  onTogglePreviewVisibility,
  onTogglePreviewLock,
  onMovePreviewSource,
  onUpdatePreviewSourceText,
  onUpdatePreviewMediaPlaying,
  onUpdateBusMediaConfig,
  onUpdatePowerPointConfig,
  viewMode = 'studio_all',
  showSafeAreas = true,
  guidesConfig,
  pane = 'all',
  controlledTBarValue,
  onTBarProgressChange,
}) => {
  const renderMonitorGuides = (mon: 'preview' | 'program' | 'vertical') => {
    const monFlags = guidesConfig?.monitors?.[mon];
    const shouldRender = monFlags ? monFlags.show : showSafeAreas;
    if (!shouldRender) return null;

    const strokeMap: Record<string, string> = {
      white: '#ffffff',
      sky: '#38bdf8',
      emerald: '#10b981',
      amber: '#f59e0b',
      rose: '#f43f5e',
    };
    const stroke = strokeMap[guidesConfig?.lineColor || 'white'] || '#ffffff';
    const opacity = ((guidesConfig?.opacity ?? 60) / 100) * 0.75;
    const strokeWidth = guidesConfig?.thickness ?? 1;
    const customMarginPct = guidesConfig?.customMarginPercent ?? 80;
    const customInset = (100 - customMarginPct) / 2;

    if (!monFlags) {
      if (mon === 'vertical') {
        return (
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute top-0 left-0 right-0 h-[12%] border-b border-dashed border-white/15" />
            <div className="absolute top-[35%] right-0 bottom-[20%] w-[18%] border-l border-dashed border-white/15" />
            <div className="absolute bottom-0 left-0 right-0 h-[18%] border-t border-dashed border-white/15" />
          </div>
        );
      }
      return (
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute inset-[5%] border border-dashed border-white/15" />
          <div className="absolute inset-[10%] border border-dashed border-white/20" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5">
            <div className="absolute top-1/2 left-0 right-0 h-px bg-white/20" />
            <div className="absolute top-0 bottom-0 left-1/2 w-px bg-white/20" />
          </div>
        </div>
      );
    }

    return (
      <div className="absolute inset-0 pointer-events-none">
        {mon === 'vertical' && guidesConfig?.verticalAppOverlay !== 'none' && (
          <>
            <div className="absolute top-0 left-0 right-0 h-[11%] bg-black/35 border-b border-dashed border-white/15" />
            <div className="absolute top-[42%] right-0 bottom-[20%] w-[16%] bg-black/35 border-l border-dashed border-white/15" />
            <div className="absolute bottom-0 left-0 right-0 h-[19%] bg-black/35 border-t border-dashed border-white/15" />
          </>
        )}
        <svg
          className="w-full h-full"
          viewBox={mon === 'vertical' ? '0 0 90 160' : '0 0 160 90'}
          preserveAspectRatio="none"
          style={{ opacity }}
        >
          {mon !== 'vertical' && monFlags.actionSafe93 && (
            <rect
              x={160 * 0.035}
              y={90 * 0.035}
              width={160 * 0.93}
              height={90 * 0.93}
              fill="none"
              stroke={stroke}
              strokeWidth={strokeWidth * 0.25}
              strokeDasharray="2 1.5"
            />
          )}
          {mon !== 'vertical' && monFlags.titleSafe90 && (
            <rect
              x={160 * 0.05}
              y={90 * 0.05}
              width={160 * 0.9}
              height={90 * 0.9}
              fill="none"
              stroke={stroke}
              strokeWidth={strokeWidth * 0.25}
              strokeDasharray="2 1.5"
            />
          )}
          {mon !== 'vertical' && monFlags.centerCut43 && (
            <rect
              x={20}
              y={0}
              width={120}
              height={90}
              fill="none"
              stroke={stroke}
              strokeWidth={strokeWidth * 0.25}
              strokeDasharray="1.5 1.5"
            />
          )}
          {monFlags.customMargin && (
            <rect
              x={(mon === 'vertical' ? 90 : 160) * (customInset / 100)}
              y={(mon === 'vertical' ? 160 : 90) * (customInset / 100)}
              width={(mon === 'vertical' ? 90 : 160) * (customMarginPct / 100)}
              height={(mon === 'vertical' ? 160 : 90) * (customMarginPct / 100)}
              fill="none"
              stroke={stroke}
              strokeWidth={strokeWidth * 0.25}
            />
          )}
          {monFlags.ruleOfThirds && (
            <>
              <line
                x1={(mon === 'vertical' ? 90 : 160) / 3}
                y1={0}
                x2={(mon === 'vertical' ? 90 : 160) / 3}
                y2={mon === 'vertical' ? 160 : 90}
                stroke={stroke}
                strokeWidth={strokeWidth * 0.2}
              />
              <line
                x1={((mon === 'vertical' ? 90 : 160) * 2) / 3}
                y1={0}
                x2={((mon === 'vertical' ? 90 : 160) * 2) / 3}
                y2={mon === 'vertical' ? 160 : 90}
                stroke={stroke}
                strokeWidth={strokeWidth * 0.2}
              />
              <line
                x1={0}
                y1={(mon === 'vertical' ? 160 : 90) / 3}
                x2={mon === 'vertical' ? 90 : 160}
                y2={(mon === 'vertical' ? 160 : 90) / 3}
                stroke={stroke}
                strokeWidth={strokeWidth * 0.2}
              />
              <line
                x1={0}
                y1={((mon === 'vertical' ? 160 : 90) * 2) / 3}
                x2={mon === 'vertical' ? 90 : 160}
                y2={((mon === 'vertical' ? 160 : 90) * 2) / 3}
                stroke={stroke}
                strokeWidth={strokeWidth * 0.2}
              />
            </>
          )}
          {monFlags.centerCross && (
            <>
              <line
                x1={(mon === 'vertical' ? 45 : 80) - 4}
                y1={mon === 'vertical' ? 80 : 45}
                x2={(mon === 'vertical' ? 45 : 80) + 4}
                y2={mon === 'vertical' ? 80 : 45}
                stroke={stroke}
                strokeWidth={strokeWidth * 0.3}
              />
              <line
                x1={mon === 'vertical' ? 45 : 80}
                y1={(mon === 'vertical' ? 80 : 45) - 4}
                x2={mon === 'vertical' ? 45 : 80}
                y2={(mon === 'vertical' ? 80 : 45) + 4}
                stroke={stroke}
                strokeWidth={strokeWidth * 0.3}
              />
            </>
          )}
          {mon !== 'vertical' && monFlags.crop916 && (
            <rect
              x={80 - 25.3125}
              y={0}
              width={50.625}
              height={90}
              fill="none"
              stroke={stroke}
              strokeWidth={strokeWidth * 0.25}
              strokeDasharray="2 1"
            />
          )}
          {monFlags.crop11 && (
            <rect
              x={mon === 'vertical' ? 0 : 35}
              y={mon === 'vertical' ? 35 : 0}
              width={90}
              height={90}
              fill="none"
              stroke={stroke}
              strokeWidth={strokeWidth * 0.25}
              strokeDasharray="2 1"
            />
          )}
          {monFlags.crop45 && (
            <rect
              x={mon === 'vertical' ? 0 : 44}
              y={mon === 'vertical' ? 23.75 : 0}
              width={mon === 'vertical' ? 90 : 72}
              height={mon === 'vertical' ? 112.5 : 90}
              fill="none"
              stroke={stroke}
              strokeWidth={strokeWidth * 0.25}
              strokeDasharray="1.5 1.5"
            />
          )}
        </svg>
      </div>
    );
  };
  const [isPvwEditEnabled, setIsPvwEditEnabled] = useState<boolean>(true);
  const [isVerticalEditEnabled, setIsVerticalEditEnabled] = useState<boolean>(true);
  const verticalBus = 'pgm' as 'pvw' | 'pgm';
  const [isVerticalLayoutModalOpen, setIsVerticalLayoutModalOpen] = useState<boolean>(false);
  const [verticalLayoutMode, setVerticalLayoutMode] = useState<
    'full' | 'split_2' | 'split_3' | 'pip'
  >('split_2');
  const [verticalSplitRatio, setVerticalSplitRatio] = useState<number>(50);
  const [verticalGapPx, setVerticalGapPx] = useState<number>(0);
  const [verticalPaddingPx, setVerticalPaddingPx] = useState<number>(0);
  const [verticalSlotOverrides, setVerticalSlotOverrides] = useState<
    Record<string, Record<number, string>>
  >({});
  const [verticalLayoutPos, setVerticalLayoutPos] = useState<{ x: number; y: number } | null>(
    null
  );
  const verticalModalDragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const [internalTBarValue, setInternalTBarValue] = useState<number>(0);
  const tBarValue = controlledTBarValue !== undefined ? controlledTBarValue : internalTBarValue;
  const setTBarValue = (val: number) => {
    setInternalTBarValue(val);
    onTBarProgressChange?.(val);
  };
  const [internalGalleryOpen, setInternalGalleryOpen] = useState<boolean>(false);
  const [isStingerSetupOpen, setIsStingerSetupOpen] = useState<boolean>(false);

  const pvwOverlayRef = useRef<HTMLDivElement | null>(null);
  const verticalOverlayRef = useRef<HTMLDivElement | null>(null);
  const dragSessionRef = useRef<DragSession | null>(null);
  const [isDraggingPvw, setIsDraggingPvw] = useState<boolean>(false);
  const [dragHudLabel, setDragHudLabel] = useState<string | null>(null);
  const [snapGuides, setSnapGuides] = useState<SnapGuides>({});
  const [hoveredSourceId, setHoveredSourceId] = useState<string | null>(null);
  const [pvwContextMenu, setPvwContextMenu] = useState<{
    sourceId: string;
    x: number;
    y: number;
  } | null>(null);
  const [isDraggingVertical, setIsDraggingVertical] = useState<boolean>(false);
  const [verticalDragHudLabel, setVerticalDragHudLabel] = useState<string | null>(null);
  const [verticalSnapGuides, setVerticalSnapGuides] = useState<SnapGuides>({});
  const [hoveredVerticalSourceId, setHoveredVerticalSourceId] = useState<string | null>(null);
  const [verticalContextMenu, setVerticalContextMenu] = useState<{
    sourceId: string;
    x: number;
    y: number;
  } | null>(null);
  const [inlineTextEditor, setInlineTextEditor] = useState<{
    sourceId: string;
    value: string;
  } | null>(null);

  const [monitorSplits, setMonitorSplits] = useState<{
    pvwWeight: number;
    pgmWeight: number;
    verticalWidthPx: number;
  }>(() => {
    try {
      const saved = localStorage.getItem('kontrast_monitor_splits_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          pvwWeight: Math.max(0.35, Math.min(2.8, Number(parsed.pvwWeight) || 1)),
          pgmWeight: Math.max(0.35, Math.min(2.8, Number(parsed.pgmWeight) || 1)),
          verticalWidthPx: Math.max(140, Math.min(480, Number(parsed.verticalWidthPx) || 210)),
        };
      }
    } catch {}
    return { pvwWeight: 1, pgmWeight: 1, verticalWidthPx: 210 };
  });
  const [resizingMonitorSplit, setResizingMonitorSplit] = useState<'pvw_pgm' | 'vertical' | null>(null);
  const monitorRowRef = useRef<HTMLDivElement | null>(null);
  const monitorResizeRef = useRef<{
    startX: number;
    pvwW: number;
    pgmW: number;
    totalWeight: number;
    verticalW: number;
  }>({ startX: 0, pvwW: 320, pgmW: 320, totalWeight: 2, verticalW: 210 });

  useEffect(() => {
    try {
      localStorage.setItem('kontrast_monitor_splits_v1', JSON.stringify(monitorSplits));
    } catch {}
  }, [monitorSplits]);

  useEffect(() => {
    if (!resizingMonitorSplit) return;
    const handleMouseMove = (e: MouseEvent) => {
      const { startX, pvwW, pgmW, totalWeight, verticalW } = monitorResizeRef.current;
      const dx = e.clientX - startX;
      if (resizingMonitorSplit === 'pvw_pgm') {
        const totalPx = Math.max(240, pvwW + pgmW);
        const minPx = Math.min(140, totalPx * 0.22);
        const nextPvw = Math.max(minPx, Math.min(totalPx - minPx, pvwW + dx));
        const nextPgm = totalPx - nextPvw;
        setMonitorSplits((prev) => ({
          ...prev,
          pvwWeight: (nextPvw / totalPx) * totalWeight,
          pgmWeight: (nextPgm / totalPx) * totalWeight,
        }));
      } else if (resizingMonitorSplit === 'vertical') {
        const nextVert = Math.round(Math.max(140, Math.min(480, verticalW - dx)));
        setMonitorSplits((prev) => ({
          ...prev,
          verticalWidthPx: nextVert,
        }));
      }
    };
    const handleMouseUp = () => setResizingMonitorSplit(null);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [resizingMonitorSplit]);

  const handleStartMonitorResize = (mode: 'pvw_pgm' | 'vertical', e: React.MouseEvent) => {
    e.preventDefault();
    const row = monitorRowRef.current;
    const pvwEl = row?.querySelector('[data-monitor-pane="pvw"]') as HTMLElement | null;
    const pgmEl = row?.querySelector('[data-monitor-pane="pgm"]') as HTMLElement | null;
    const vertEl = row?.querySelector('[data-monitor-pane="vertical"]') as HTMLElement | null;
    monitorResizeRef.current = {
      startX: e.clientX,
      pvwW: pvwEl?.getBoundingClientRect().width ?? 320,
      pgmW: pgmEl?.getBoundingClientRect().width ?? 320,
      totalWeight: monitorSplits.pvwWeight + monitorSplits.pgmWeight,
      verticalW: vertEl?.getBoundingClientRect().width ?? monitorSplits.verticalWidthPx,
    };
    setResizingMonitorSplit(mode);
  };

  const ownPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ownHorizontalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ownVerticalCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const bindPreviewCanvas = useCallback(
    (el: HTMLCanvasElement | null) => {
      if (el) {
        ownPreviewCanvasRef.current = el;
        (previewCanvasRef as React.MutableRefObject<HTMLCanvasElement | null>).current = el;
        broadcastCompositor.initPreviewCanvas(el);
      } else {
        if (
          ownPreviewCanvasRef.current &&
          previewCanvasRef.current === ownPreviewCanvasRef.current
        ) {
          (previewCanvasRef as React.MutableRefObject<HTMLCanvasElement | null>).current = null;
        }
        ownPreviewCanvasRef.current = null;
      }
    },
    [previewCanvasRef]
  );

  const bindHorizontalCanvas = useCallback(
    (el: HTMLCanvasElement | null) => {
      if (el) {
        ownHorizontalCanvasRef.current = el;
        (horizontalCanvasRef as React.MutableRefObject<HTMLCanvasElement | null>).current = el;
        broadcastCompositor.initHorizontalCanvas(el);
      } else {
        if (
          ownHorizontalCanvasRef.current &&
          horizontalCanvasRef.current === ownHorizontalCanvasRef.current
        ) {
          (horizontalCanvasRef as React.MutableRefObject<HTMLCanvasElement | null>).current = null;
        }
        ownHorizontalCanvasRef.current = null;
      }
    },
    [horizontalCanvasRef]
  );

  const bindVerticalCanvas = useCallback(
    (el: HTMLCanvasElement | null) => {
      if (el) {
        ownVerticalCanvasRef.current = el;
        (verticalCanvasRef as React.MutableRefObject<HTMLCanvasElement | null>).current = el;
        broadcastCompositor.initVerticalCanvas(el);
      } else {
        if (
          ownVerticalCanvasRef.current &&
          verticalCanvasRef.current === ownVerticalCanvasRef.current
        ) {
          (verticalCanvasRef as React.MutableRefObject<HTMLCanvasElement | null>).current = null;
        }
        ownVerticalCanvasRef.current = null;
      }
    },
    [verticalCanvasRef]
  );

  useEffect(() => {
    setTBarValue(0);
  }, [activeScene?.id]);

  // Close context menus when clicking outside or changing scene
  useEffect(() => {
    setPvwContextMenu(null);
    setVerticalContextMenu(null);
    setInlineTextEditor(null);
  }, [previewScene?.id, activeScene?.id]);

  useEffect(() => {
    if (!pvwContextMenu && !verticalContextMenu) return;
    const close = () => {
      setPvwContextMenu(null);
      setVerticalContextMenu(null);
    };
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [pvwContextMenu, verticalContextMenu]);

  const isGalleryOpen =
    controlledGalleryOpen !== undefined ? controlledGalleryOpen : internalGalleryOpen;
  const setGalleryOpen = (open: boolean) => {
    if (onToggleGallery) onToggleGallery(open);
    else setInternalGalleryOpen(open);
  };

  const applyPvwTransform = (
    sourceId: string,
    updates: Partial<StudioSource['horizontalTransform']>
  ) => {
    if (onUpdatePreviewSourceTransform) {
      onUpdatePreviewSourceTransform(sourceId, updates);
    } else if (onUpdateSourceTransform) {
      onUpdateSourceTransform(sourceId, 'horizontal', updates);
    }
  };
  const applyPvwTransformRef = useRef(applyPvwTransform);
  applyPvwTransformRef.current = applyPvwTransform;

  const applyVerticalTransform = (
    sourceId: string,
    updates: Partial<StudioSource['verticalTransform']>,
    bus: 'pvw' | 'pgm' = verticalBus
  ) => {
    if (onUpdateBusSourceTransform) {
      onUpdateBusSourceTransform(sourceId, bus, 'vertical', updates);
    } else if (onUpdateSourceTransform) {
      onUpdateSourceTransform(sourceId, 'vertical', updates);
    }
  };
  const applyVerticalTransformRef = useRef(applyVerticalTransform);
  applyVerticalTransformRef.current = applyVerticalTransform;

  const selectPvwSource = (sourceId: string | null) => {
    if (onSelectPreviewSource) {
      onSelectPreviewSource(sourceId);
    } else {
      onSelectSource(sourceId);
    }
  };

  const selectedSource =
    previewScene?.sources.find((s) => s.id === selectedSourceId) ||
    activeScene?.sources.find((s) => s.id === selectedSourceId);

  const selectedPreviewSource = useMemo(
    () => previewScene?.sources.find((s) => s.id === selectedSourceId) || null,
    [previewScene, selectedSourceId]
  );

  // Top-to-bottom ordered sources in Preview (highest zIndex first for accurate hit-testing)
  const orderedPreviewSources = useMemo(() => {
    if (!previewScene) return [];
    const indexMap = new Map(previewScene.sources.map((s, idx) => [s.id, idx]));
    return [...previewScene.sources].sort((a, b) => {
      const zDiff = (b.horizontalTransform.zIndex ?? 0) - (a.horizontalTransform.zIndex ?? 0);
      if (zDiff !== 0) return zDiff;
      return (indexMap.get(a.id) ?? 0) - (indexMap.get(b.id) ?? 0);
    });
  }, [previewScene]);

  const selectedResolvedRect = useMemo(() => {
    if (!selectedPreviewSource || !selectedPreviewSource.horizontalTransform.visible) return null;
    const t = selectedPreviewSource.horizontalTransform;
    const resolved = broadcastCompositor.resolveTransformRect(t, 1920, 1080);
    return { source: selectedPreviewSource, transform: t, resolved };
  }, [selectedPreviewSource]);

  const hoveredResolvedRect = useMemo(() => {
    if (
      !hoveredSourceId ||
      hoveredSourceId === selectedSourceId ||
      isDraggingPvw ||
      !previewScene
    ) {
      return null;
    }
    const src = previewScene.sources.find((s) => s.id === hoveredSourceId);
    if (!src || !src.horizontalTransform.visible) return null;
    const resolved = broadcastCompositor.resolveTransformRect(src.horizontalTransform, 1920, 1080);
    return { source: src, transform: src.horizontalTransform, resolved };
  }, [hoveredSourceId, selectedSourceId, isDraggingPvw, previewScene]);

  const selectVerticalSource = (sourceId: string | null) => {
    if (verticalBus === 'pvw' && onSelectPreviewSource) {
      onSelectPreviewSource(sourceId);
    } else {
      onSelectSource(sourceId);
    }
  };

  const verticalTargetScene =
    verticalBus === 'pvw' ? previewScene || activeScene : activeScene;

  const selectedVerticalSource = useMemo(
    () =>
      verticalTargetScene?.sources.find((s) => s.id === selectedSourceId) ||
      null,
    [verticalTargetScene, selectedSourceId]
  );

  const orderedVerticalSources = useMemo(() => {
    if (!verticalTargetScene) return [];
    const indexMap = new Map(verticalTargetScene.sources.map((s, idx) => [s.id, idx]));
    return [...verticalTargetScene.sources].sort((a, b) => {
      const zDiff = (b.verticalTransform.zIndex ?? 0) - (a.verticalTransform.zIndex ?? 0);
      if (zDiff !== 0) return zDiff;
      return (indexMap.get(a.id) ?? 0) - (indexMap.get(b.id) ?? 0);
    });
  }, [verticalTargetScene]);

  const selectedVerticalResolvedRect = useMemo(() => {
    if (!selectedVerticalSource || !selectedVerticalSource.verticalTransform.visible) return null;
    const t = selectedVerticalSource.verticalTransform;
    const resolved = broadcastCompositor.resolveTransformRect(t, 1080, 1920);
    return { source: selectedVerticalSource, transform: t, resolved };
  }, [selectedVerticalSource]);

  const hoveredVerticalResolvedRect = useMemo(() => {
    if (
      !hoveredVerticalSourceId ||
      hoveredVerticalSourceId === selectedSourceId ||
      isDraggingVertical ||
      !verticalTargetScene
    ) {
      return null;
    }
    const src = verticalTargetScene.sources.find((s) => s.id === hoveredVerticalSourceId);
    if (!src || !src.verticalTransform.visible) return null;
    const resolved = broadcastCompositor.resolveTransformRect(src.verticalTransform, 1080, 1920);
    return { source: src, transform: src.verticalTransform, resolved };
  }, [hoveredVerticalSourceId, selectedSourceId, isDraggingVertical, verticalTargetScene]);

  const clientToCanvasCoords = (clientX: number, clientY: number): { x: number; y: number } => {
    const el = pvwOverlayRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * 1920,
      y: ((clientY - rect.top) / rect.height) * 1080,
    };
  };

  const clientToVerticalCanvasCoords = (
    clientX: number,
    clientY: number
  ): { x: number; y: number } => {
    const el = verticalOverlayRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * 1080,
      y: ((clientY - rect.top) / rect.height) * 1920,
    };
  };

  const hitTestSourceList = (
    orderedList: StudioSource[],
    format: AspectRatioFormat,
    canvasX: number,
    canvasY: number,
    canvasW: number,
    canvasH: number
  ): StudioSource | null => {
    for (const src of orderedList) {
      const t = format === 'horizontal' ? src.horizontalTransform : src.verticalTransform;
      if (!t.visible) continue;
      const r = broadcastCompositor.resolveTransformRect(t, canvasW, canvasH);

      const rad = (-t.rotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const dx = canvasX - r.rotCenterX;
      const dy = canvasY - r.rotCenterY;
      const localX = r.rotCenterX + dx * cos - dy * sin;
      const localY = r.rotCenterY + dx * sin + dy * cos;

      const minX = r.drawX + Math.max(0, t.cropLeft);
      const maxX = r.drawX + r.drawW - Math.max(0, t.cropRight);
      const minY = r.drawY + Math.max(0, t.cropTop);
      const maxY = r.drawY + r.drawH - Math.max(0, t.cropBottom);

      const effMinX = maxX > minX ? minX : r.drawX;
      const effMaxX = maxX > minX ? maxX : r.drawX + r.drawW;
      const effMinY = maxY > minY ? minY : r.drawY;
      const effMaxY = maxY > minY ? maxY : r.drawY + r.drawH;

      if (
        localX >= effMinX &&
        localX <= effMaxX &&
        localY >= effMinY &&
        localY <= effMaxY
      ) {
        return src;
      }
    }
    return null;
  };

  const hitTestPreviewSource = (canvasX: number, canvasY: number): StudioSource | null =>
    hitTestSourceList(orderedPreviewSources, 'horizontal', canvasX, canvasY, 1920, 1080);

  const hitTestVerticalSource = (canvasX: number, canvasY: number): StudioSource | null =>
    hitTestSourceList(orderedVerticalSources, 'vertical', canvasX, canvasY, 1080, 1920);

  // Global mousemove / mouseup listeners for smooth PVW & Vertical transform dragging
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session) return;

      const isVertical = session.canvasTarget === 'vertical';
      const canvasW = session.canvasWidth;
      const canvasH = session.canvasHeight;
      const { x: cx, y: cy } = isVertical
        ? clientToVerticalCanvasCoords(e.clientX, e.clientY)
        : clientToCanvasCoords(e.clientX, e.clientY);
      const { startTransform: st, startResolved: sr } = session;

      const commitPatch = (patch: Partial<SourceTransform>) => {
        if (isVertical) {
          applyVerticalTransformRef.current(session.sourceId, patch, session.bus);
        } else {
          applyPvwTransformRef.current(session.sourceId, patch);
        }
      };

      const setHud = (label: string | null) => {
        if (isVertical) setVerticalDragHudLabel(label);
        else setDragHudLabel(label);
      };

      const setGuides = (guides: SnapGuides) => {
        if (isVertical) setVerticalSnapGuides(guides);
        else setSnapGuides(guides);
      };

      if (session.mode === 'move') {
        let dx = cx - session.startCanvasX;
        let dy = cy - session.startCanvasY;

        if (e.shiftKey) {
          if (Math.abs(dx) >= Math.abs(dy)) dy = 0;
          else dx = 0;
        }

        const guides: SnapGuides = {};
        if (!e.altKey) {
          const threshold = isVertical ? 22 : 16;
          const curDrawX = sr.drawX + dx;
          const curDrawY = sr.drawY + dy;

          const xTargets = [0, canvasW / 2, canvasW];
          const xEdges = [curDrawX, curDrawX + sr.drawW / 2, curDrawX + sr.drawW];
          let bestXDiff = threshold + 1;
          let snapDx = 0;
          for (const target of xTargets) {
            for (const edgeVal of xEdges) {
              const diff = target - edgeVal;
              if (Math.abs(diff) < Math.abs(bestXDiff)) {
                bestXDiff = diff;
                snapDx = diff;
                guides.x = target;
              }
            }
          }
          if (Math.abs(bestXDiff) <= threshold) {
            dx += snapDx;
          } else {
            delete guides.x;
          }

          const yTargets = isVertical
            ? [0, 480, 960, 1440, 1920]
            : [0, 540, 1080];
          const yEdges = [curDrawY, curDrawY + sr.drawH / 2, curDrawY + sr.drawH];
          let bestYDiff = threshold + 1;
          let snapDy = 0;
          for (const target of yTargets) {
            for (const edgeVal of yEdges) {
              const diff = target - edgeVal;
              if (Math.abs(diff) < Math.abs(bestYDiff)) {
                bestYDiff = diff;
                snapDy = diff;
                guides.y = target;
              }
            }
          }
          if (Math.abs(bestYDiff) <= threshold) {
            dy += snapDy;
          } else {
            delete guides.y;
          }
        }

        setGuides(guides);
        const nextX = Math.round(st.x + dx);
        const nextY = Math.round(st.y + dy);
        setHud(`X: ${nextX}  Y: ${nextY}`);
        commitPatch({ x: nextX, y: nextY });
        return;
      }

      if (session.mode === 'rotate') {
        const angleRad = Math.atan2(cy - sr.rotCenterY, cx - sr.rotCenterX);
        let deg = (angleRad * 180) / Math.PI + 90;
        while (deg > 180) deg -= 360;
        while (deg <= -180) deg += 360;

        if (e.shiftKey) {
          deg = Math.round(deg / 15) * 15;
        } else if (!e.altKey) {
          const snapAngles = [0, 45, 90, 135, 180, -45, -90, -135, -180];
          for (const target of snapAngles) {
            if (Math.abs(deg - target) <= 3.5) {
              deg = target;
              break;
            }
          }
        }
        const finalDeg = Math.round(deg * 10) / 10;
        setHud(`Rotação: ${finalDeg}°`);
        commitPatch({ rotation: finalDeg });
        return;
      }

      if (session.mode === 'resize' && session.handle) {
        const h = session.handle;
        const rad = (-st.rotation * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const rawDx = cx - session.startCanvasX;
        const rawDy = cy - session.startCanvasY;
        const localDx = rawDx * cos - rawDy * sin;
        const localDy = rawDx * sin + rawDy * cos;

        // Alt + Handle drag => Interactive Crop Mode
        if (e.altKey) {
          const patch: Partial<SourceTransform> = {};
          const minRemaining = 24;
          if (h.includes('w')) {
            patch.cropLeft = Math.round(
              Math.max(0, Math.min(sr.drawW - st.cropRight - minRemaining, st.cropLeft + localDx))
            );
          }
          if (h.includes('e')) {
            patch.cropRight = Math.round(
              Math.max(0, Math.min(sr.drawW - st.cropLeft - minRemaining, st.cropRight - localDx))
            );
          }
          if (h.includes('n')) {
            patch.cropTop = Math.round(
              Math.max(0, Math.min(sr.drawH - st.cropBottom - minRemaining, st.cropTop + localDy))
            );
          }
          if (h.includes('s')) {
            patch.cropBottom = Math.round(
              Math.max(0, Math.min(sr.drawH - st.cropTop - minRemaining, st.cropBottom - localDy))
            );
          }
          setHud(
            `Crop L:${patch.cropLeft ?? st.cropLeft} R:${patch.cropRight ?? st.cropRight} T:${
              patch.cropTop ?? st.cropTop
            } B:${patch.cropBottom ?? st.cropBottom}`
          );
          commitPatch(patch);
          return;
        }

        const isCorner = h === 'nw' || h === 'ne' || h === 'se' || h === 'sw';
        let newW = sr.drawW;
        let newH = sr.drawH;

        if (h.includes('e')) newW = sr.drawW + localDx;
        if (h.includes('w')) newW = sr.drawW - localDx;
        if (h.includes('s')) newH = sr.drawH + localDy;
        if (h.includes('n')) newH = sr.drawH - localDy;

        newW = Math.max(24, newW);
        newH = Math.max(24, newH);

        // Preserve aspect ratio on corner drag unless Shift is held
        if (isCorner && !e.shiftKey) {
          const ratioW = newW / Math.max(1, sr.drawW);
          const ratioH = newH / Math.max(1, sr.drawH);
          const uniformRatio =
            Math.abs(ratioW - 1) >= Math.abs(ratioH - 1) ? ratioW : ratioH;
          newW = Math.max(24, sr.drawW * uniformRatio);
          newH = Math.max(24, sr.drawH * uniformRatio);
        }

        const opposite = HANDLE_OPPOSITE_UV[h];
        const anchorWorldBefore = getHandleWorldPoint(sr, st.rotation, opposite.u, opposite.v);

        if ((st.boundsType ?? 'none') !== 'none') {
          const nextBoundsW = Math.max(24, Math.round(newW));
          const nextBoundsH = Math.max(24, Math.round(newH));
          const candidateTransform: SourceTransform = {
            ...st,
            boundsWidth: nextBoundsW,
            boundsHeight: nextBoundsH,
          };
          const afterResolved = broadcastCompositor.resolveTransformRect(
            candidateTransform,
            canvasW,
            canvasH
          );
          const anchorWorldAfter = getHandleWorldPoint(
            afterResolved,
            st.rotation,
            opposite.u,
            opposite.v
          );
          const nextX = Math.round(st.x + (anchorWorldBefore.x - anchorWorldAfter.x));
          const nextY = Math.round(st.y + (anchorWorldBefore.y - anchorWorldAfter.y));
          setHud(`${nextBoundsW} × ${nextBoundsH} px`);
          commitPatch({
            boundsWidth: nextBoundsW,
            boundsHeight: nextBoundsH,
            x: nextX,
            y: nextY,
          });
        } else {
          const nextScaleX = Math.max(
            0.05,
            Math.min(5, Math.round((newW / Math.max(1, st.width)) * 1000) / 1000)
          );
          const nextScaleY = Math.max(
            0.05,
            Math.min(5, Math.round((newH / Math.max(1, st.height)) * 1000) / 1000)
          );
          const candidateTransform: SourceTransform = {
            ...st,
            scaleX: nextScaleX,
            scaleY: nextScaleY,
          };
          const afterResolved = broadcastCompositor.resolveTransformRect(
            candidateTransform,
            canvasW,
            canvasH
          );
          const anchorWorldAfter = getHandleWorldPoint(
            afterResolved,
            st.rotation,
            opposite.u,
            opposite.v
          );
          const nextX = Math.round(st.x + (anchorWorldBefore.x - anchorWorldAfter.x));
          const nextY = Math.round(st.y + (anchorWorldBefore.y - anchorWorldAfter.y));

          void getAlignmentAnchorOffsets;
          setHud(
            `${Math.round(nextScaleX * 100)}% × ${Math.round(nextScaleY * 100)}%`
          );
          commitPatch({
            scaleX: nextScaleX,
            scaleY: nextScaleY,
            x: nextX,
            y: nextY,
          });
        }
      }
    };

    const handlePointerUp = () => {
      if (!dragSessionRef.current) return;
      dragSessionRef.current = null;
      setIsDraggingPvw(false);
      setDragHudLabel(null);
      setSnapGuides({});
      setIsDraggingVertical(false);
      setVerticalDragHudLabel(null);
      setVerticalSnapGuides({});
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  const handlePvwCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPvwEditEnabled || e.button !== 0) return;
    pvwOverlayRef.current?.focus();
    setPvwContextMenu(null);

    const { x: cx, y: cy } = clientToCanvasCoords(e.clientX, e.clientY);
    const hit = hitTestPreviewSource(cx, cy);

    if (!hit) {
      selectPvwSource(null);
      return;
    }

    selectPvwSource(hit.id);

    const t = hit.horizontalTransform;
    if (t.locked) {
      setDragHudLabel('Camada bloqueada');
      setTimeout(() => setDragHudLabel(null), 900);
      return;
    }

    const resolved = broadcastCompositor.resolveTransformRect(t, 1920, 1080);
    dragSessionRef.current = {
      canvasTarget: 'pvw',
      bus: 'pvw',
      canvasWidth: 1920,
      canvasHeight: 1080,
      mode: 'move',
      sourceId: hit.id,
      startCanvasX: cx,
      startCanvasY: cy,
      startTransform: { ...t },
      startResolved: resolved,
    };
    setIsDraggingPvw(true);
    setDragHudLabel(`X: ${Math.round(t.x)}  Y: ${Math.round(t.y)}`);
  };

  const handlePvwCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPvwEditEnabled || dragSessionRef.current) return;
    const { x: cx, y: cy } = clientToCanvasCoords(e.clientX, e.clientY);
    const hit = hitTestPreviewSource(cx, cy);
    setHoveredSourceId(hit ? hit.id : null);
  };

  const handlePvwHandlePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    mode: 'resize' | 'rotate',
    handle?: ResizeHandle
  ) => {
    e.stopPropagation();
    e.preventDefault();
    if (!selectedPreviewSource) return;
    const t = selectedPreviewSource.horizontalTransform;
    if (t.locked) return;

    const { x: cx, y: cy } = clientToCanvasCoords(e.clientX, e.clientY);
    const resolved = broadcastCompositor.resolveTransformRect(t, 1920, 1080);
    dragSessionRef.current = {
      canvasTarget: 'pvw',
      bus: 'pvw',
      canvasWidth: 1920,
      canvasHeight: 1080,
      mode,
      handle,
      sourceId: selectedPreviewSource.id,
      startCanvasX: cx,
      startCanvasY: cy,
      startTransform: { ...t },
      startResolved: resolved,
    };
    setIsDraggingPvw(true);
    setDragHudLabel(
      mode === 'rotate'
        ? `Rotação: ${t.rotation}°`
        : `${Math.round(t.scaleX * 100)}% × ${Math.round(t.scaleY * 100)}%`
    );
  };

  const handleVerticalCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isVerticalEditEnabled || e.button !== 0) return;
    verticalOverlayRef.current?.focus();
    setVerticalContextMenu(null);

    const { x: cx, y: cy } = clientToVerticalCanvasCoords(e.clientX, e.clientY);
    const hit = hitTestVerticalSource(cx, cy);

    if (!hit) {
      selectVerticalSource(null);
      return;
    }

    selectVerticalSource(hit.id);

    const t = hit.verticalTransform;
    if (t.locked) {
      setVerticalDragHudLabel('Camada bloqueada');
      setTimeout(() => setVerticalDragHudLabel(null), 900);
      return;
    }

    const resolved = broadcastCompositor.resolveTransformRect(t, 1080, 1920);
    dragSessionRef.current = {
      canvasTarget: 'vertical',
      bus: verticalBus,
      canvasWidth: 1080,
      canvasHeight: 1920,
      mode: 'move',
      sourceId: hit.id,
      startCanvasX: cx,
      startCanvasY: cy,
      startTransform: { ...t },
      startResolved: resolved,
    };
    setIsDraggingVertical(true);
    setVerticalDragHudLabel(`X: ${Math.round(t.x)}  Y: ${Math.round(t.y)}`);
  };

  const handleVerticalCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isVerticalEditEnabled || dragSessionRef.current) return;
    const { x: cx, y: cy } = clientToVerticalCanvasCoords(e.clientX, e.clientY);
    const hit = hitTestVerticalSource(cx, cy);
    setHoveredVerticalSourceId(hit ? hit.id : null);
  };

  const handleVerticalHandlePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    mode: 'resize' | 'rotate',
    handle?: ResizeHandle
  ) => {
    e.stopPropagation();
    e.preventDefault();
    if (!selectedVerticalSource) return;
    const t = selectedVerticalSource.verticalTransform;
    if (t.locked) return;

    const { x: cx, y: cy } = clientToVerticalCanvasCoords(e.clientX, e.clientY);
    const resolved = broadcastCompositor.resolveTransformRect(t, 1080, 1920);
    dragSessionRef.current = {
      canvasTarget: 'vertical',
      bus: verticalBus,
      canvasWidth: 1080,
      canvasHeight: 1920,
      mode,
      handle,
      sourceId: selectedVerticalSource.id,
      startCanvasX: cx,
      startCanvasY: cy,
      startTransform: { ...t },
      startResolved: resolved,
    };
    setIsDraggingVertical(true);
    setVerticalDragHudLabel(
      mode === 'rotate'
        ? `Rotação: ${t.rotation}°`
        : `${Math.round(t.scaleX * 100)}% × ${Math.round(t.scaleY * 100)}%`
    );
  };

  const handleVerticalDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isVerticalEditEnabled) return;
    const { x: cx, y: cy } = clientToVerticalCanvasCoords(e.clientX, e.clientY);
    const hit = hitTestVerticalSource(cx, cy);
    if (!hit) return;

    selectVerticalSource(hit.id);
    onOpenTransform?.(hit.id, 'vertical', verticalBus);
  };

  const handleVerticalContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isVerticalEditEnabled) return;
    e.preventDefault();
    const { x: cx, y: cy } = clientToVerticalCanvasCoords(e.clientX, e.clientY);
    const hit = hitTestVerticalSource(cx, cy) || selectedVerticalSource;
    if (!hit) return;
    selectVerticalSource(hit.id);
    setVerticalContextMenu({
      sourceId: hit.id,
      x: e.clientX,
      y: e.clientY,
    });
  };

  const handleVerticalKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isVerticalEditEnabled || !selectedVerticalSource) return;
    const t = selectedVerticalSource.verticalTransform;
    if (t.locked) return;
    const step = e.shiftKey ? 10 : 1;

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      e.stopPropagation();
      applyVerticalTransform(selectedVerticalSource.id, { x: Math.round(t.x - step) });
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopPropagation();
      applyVerticalTransform(selectedVerticalSource.id, { x: Math.round(t.x + step) });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      applyVerticalTransform(selectedVerticalSource.id, { y: Math.round(t.y - step) });
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      applyVerticalTransform(selectedVerticalSource.id, { y: Math.round(t.y + step) });
    }
  };

  const buildVerticalRegionPatch = (
    region: 'top_half' | 'bottom_half' | 'full'
  ): Partial<SourceTransform> => ({
    x: 0,
    y: region === 'bottom_half' ? 960 : 0,
    width: 1080,
    height: region === 'full' ? 1920 : 960,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    alignment: 'top_left',
    boundsType: 'none',
    cropLeft: 0,
    cropRight: 0,
    cropTop: 0,
    cropBottom: 0,
    visible: true,
  });

  const handleApplyVerticalRegion = (
    src: StudioSource,
    region: 'top_half' | 'bottom_half' | 'full' | 'center'
  ) => {
    if (region === 'center') {
      const t = src.verticalTransform;
      const resolved = broadcastCompositor.resolveTransformRect(t, 1080, 1920);
      const targetDrawX = (1080 - resolved.drawW) / 2;
      const targetDrawY = (1920 - resolved.drawH) / 2;
      applyVerticalTransform(src.id, {
        x: Math.round(t.x + (targetDrawX - resolved.drawX)),
        y: Math.round(t.y + (targetDrawY - resolved.drawY)),
      });
      return;
    }
    applyVerticalTransform(src.id, buildVerticalRegionPatch(region));
  };

  const handleSplitTopBottomVertical = () => {
    if (!verticalTargetScene) return;
    const isVisual = (s: StudioSource) =>
      s.type !== 'media_audio' && s.type !== 'audio_input';
    const visibleUnlocked = orderedVerticalSources.filter(
      (s) => isVisual(s) && s.verticalTransform.visible && !s.verticalTransform.locked
    );
    const pool =
      visibleUnlocked.length >= 2
        ? visibleUnlocked
        : orderedVerticalSources.filter((s) => isVisual(s) && !s.verticalTransform.locked);
    if (pool.length === 0) return;

    if (pool.length === 1) {
      applyVerticalTransform(pool[0].id, buildVerticalRegionPatch('top_half'));
      selectVerticalSource(pool[0].id);
      return;
    }

    const first = pool[0];
    const second = pool[1];
    const rFirst = broadcastCompositor.resolveTransformRect(first.verticalTransform, 1080, 1920);
    const rSecond = broadcastCompositor.resolveTransformRect(second.verticalTransform, 1080, 1920);
    const firstIsTop =
      Math.abs(rFirst.drawY) < 40 && Math.abs(rFirst.drawH - 960) < 60;
    const secondIsBottom =
      Math.abs(rSecond.drawY - 960) < 40 && Math.abs(rSecond.drawH - 960) < 60;

    const topSrc = firstIsTop && secondIsBottom ? second : first;
    const bottomSrc = firstIsTop && secondIsBottom ? first : second;

    const patches = [
      { sourceId: topSrc.id, updates: buildVerticalRegionPatch('top_half') },
      { sourceId: bottomSrc.id, updates: buildVerticalRegionPatch('bottom_half') },
    ];
    if (onBatchUpdateBusTransforms) {
      onBatchUpdateBusTransforms(
        verticalBus,
        'vertical',
        patches,
        'Dividir 9:16 (Cima + Baixo)'
      );
    } else {
      patches.forEach((p) => applyVerticalTransform(p.sourceId, p.updates));
    }
  };

  useEffect(() => {
    if (!isVerticalLayoutModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsVerticalLayoutModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isVerticalLayoutModalOpen]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = verticalModalDragRef.current;
      if (!drag) return;
      const nextX = Math.max(
        12,
        Math.min(window.innerWidth - 432, drag.originX + (e.clientX - drag.startX))
      );
      const nextY = Math.max(
        12,
        Math.min(window.innerHeight - 120, drag.originY + (e.clientY - drag.startY))
      );
      setVerticalLayoutPos({ x: nextX, y: nextY });
    };
    const onUp = () => {
      verticalModalDragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  const computeVerticalLayoutSlots = (
    mode: 'full' | 'split_2' | 'split_3' | 'pip',
    ratioPct: number,
    gapPx: number,
    padPx: number
  ): {
    index: number;
    label: string;
    preset: 'full' | 'top_half' | 'bottom_half' | 'custom';
    rect: Partial<SourceTransform>;
    cx: number;
    cy: number;
    w: number;
    h: number;
  }[] => {
    const cleanRect = (
      x: number,
      y: number,
      width: number,
      height: number,
      extra?: Partial<SourceTransform>
    ): Partial<SourceTransform> => ({
      x: Math.round(x),
      y: Math.round(y),
      width: Math.max(48, Math.round(width)),
      height: Math.max(48, Math.round(height)),
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      alignment: 'top_left',
      boundsType: 'none',
      cropLeft: 0,
      cropRight: 0,
      cropTop: 0,
      cropBottom: 0,
      visible: true,
      ...extra,
    });

    const innerW = Math.max(200, 1080 - padPx * 2);
    const innerH = Math.max(320, 1920 - padPx * 2);

    if (mode === 'full') {
      return [
        {
          index: 0,
          label: 'Tela Cheia 9:16',
          preset: 'full',
          rect: cleanRect(padPx, padPx, innerW, innerH),
          cx: padPx + innerW / 2,
          cy: padPx + innerH / 2,
          w: innerW,
          h: innerH,
        },
      ];
    }

    if (mode === 'split_2') {
      const availH = Math.max(200, innerH - gapPx);
      const topH = Math.round((availH * ratioPct) / 100);
      const bottomH = availH - topH;
      const isStdHalf = ratioPct === 50 && gapPx === 0 && padPx === 0;
      return [
        {
          index: 0,
          label: 'Quadro 1 · Cima',
          preset: isStdHalf ? 'top_half' : 'custom',
          rect: cleanRect(padPx, padPx, innerW, topH),
          cx: padPx + innerW / 2,
          cy: padPx + topH / 2,
          w: innerW,
          h: topH,
        },
        {
          index: 1,
          label: 'Quadro 2 · Baixo',
          preset: isStdHalf ? 'bottom_half' : 'custom',
          rect: cleanRect(padPx, padPx + topH + gapPx, innerW, bottomH),
          cx: padPx + innerW / 2,
          cy: padPx + topH + gapPx + bottomH / 2,
          w: innerW,
          h: bottomH,
        },
      ];
    }

    if (mode === 'split_3') {
      const availH = Math.max(240, innerH - gapPx * 2);
      const h1 = Math.round(availH / 3);
      const h2 = Math.round(availH / 3);
      const h3 = availH - h1 - h2;
      const heights = [h1, h2, h3];
      const yOffsets = [padPx, padPx + h1 + gapPx, padPx + h1 + h2 + gapPx * 2];
      const names = ['Faixa 1 · Topo', 'Faixa 2 · Meio', 'Faixa 3 · Base'];
      return heights.map((h, i) => ({
        index: i,
        label: names[i],
        preset: 'custom',
        rect: cleanRect(padPx, yOffsets[i], innerW, h),
        cx: padPx + innerW / 2,
        cy: yOffsets[i] + h / 2,
        w: innerW,
        h,
      }));
    }

    // pip
    const pipW = Math.max(240, Math.min(640, Math.round(380 * (ratioPct / 50))));
    const pipH = Math.max(300, Math.min(860, Math.round(pipW * 1.35)));
    const margin = Math.max(24, padPx || 36);
    const pipX = 1080 - margin - pipW;
    const pipY = 1920 - margin - pipH;
    return [
      {
        index: 0,
        label: 'Fundo Principal',
        preset: 'custom',
        rect: cleanRect(padPx, padPx, innerW, innerH, { zIndex: 1 }),
        cx: padPx + innerW / 2,
        cy: padPx + innerH / 2,
        w: innerW,
        h: innerH,
      },
      {
        index: 1,
        label: 'Janela PiP',
        preset: 'custom',
        rect: cleanRect(pipX, pipY, pipW, pipH, { zIndex: 10 }),
        cx: pipX + pipW / 2,
        cy: pipY + pipH / 2,
        w: pipW,
        h: pipH,
      },
    ];
  };

  const resolveVerticalSlotOccupants = (
    slots: ReturnType<typeof computeVerticalLayoutSlots>,
    visuals: StudioSource[]
  ): (StudioSource | null)[] => {
    const unlocked = visuals.filter((s) => !s.verticalTransform.locked);
    const usedIds = new Set<string>();
    const result: (StudioSource | null)[] = slots.map(() => null);

    // 1) Explicit slot overrides first (scoped per scene)
    const sceneOverrides =
      (verticalTargetScene?.id && verticalSlotOverrides[verticalTargetScene.id]) || {};
    slots.forEach((slot, i) => {
      const overrideId = sceneOverrides[slot.index];
      if (!overrideId) return;
      const found = unlocked.find((s) => s.id === overrideId);
      if (found && !usedIds.has(found.id)) {
        result[i] = found;
        usedIds.add(found.id);
      }
    });

    // 2) Geometry / remaining pool fallback
    slots.forEach((slot, i) => {
      if (result[i]) return;
      const remaining = unlocked.filter((s) => !usedIds.has(s.id));
      if (remaining.length === 0) return;

      if (slots.length === 1) {
        const picked =
          (selectedVerticalSource && remaining.find((s) => s.id === selectedVerticalSource.id)) ||
          remaining[0];
        result[i] = picked;
        usedIds.add(picked.id);
        return;
      }

      // Closest visual center among sources already placed in a sub-region, otherwise first unused
      let best: StudioSource | null = null;
      let bestDist = Infinity;
      remaining.forEach((s) => {
        const r = broadcastCompositor.resolveTransformRect(s.verticalTransform, 1080, 1920);
        const scx = r.drawX + r.drawW / 2;
        const scy = r.drawY + r.drawH / 2;
        const dist = Math.hypot(scx - slot.cx, scy - slot.cy);
        if (dist < bestDist) {
          bestDist = dist;
          best = s;
        }
      });
      const picked = best || remaining[0];
      result[i] = picked;
      usedIds.add(picked.id);
    });

    return result;
  };

  const applyCustomVerticalLayout = (
    mode: 'full' | 'split_2' | 'split_3' | 'pip',
    ratioPct: number,
    gapPx: number,
    padPx: number,
    explicitPool?: (StudioSource | null)[]
  ) => {
    const slots = computeVerticalLayoutSlots(mode, ratioPct, gapPx, padPx);
    const visuals = orderedVerticalSources.filter(
      (s) => s.type !== 'media_audio' && s.type !== 'audio_input'
    );
    const occupants = explicitPool ?? resolveVerticalSlotOccupants(slots, visuals);

    const patches: { sourceId: string; updates: Partial<SourceTransform> }[] = [];
    slots.forEach((slot, i) => {
      const occ = occupants[i];
      if (!occ || occ.verticalTransform.locked) return;
      patches.push({
        sourceId: occ.id,
        updates: slot.rect,
      });
    });

    if (patches.length === 0) return;
    if (onBatchUpdateBusTransforms) {
      onBatchUpdateBusTransforms(
        verticalBus,
        'vertical',
        patches,
        'Personalizar Layout 9:16'
      );
    } else {
      patches.forEach((p) => applyVerticalTransform(p.sourceId, p.updates));
    }
  };

  const handlePvwDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isPvwEditEnabled) return;
    const { x: cx, y: cy } = clientToCanvasCoords(e.clientX, e.clientY);
    const hit = hitTestPreviewSource(cx, cy);
    if (!hit) return;

    selectPvwSource(hit.id);
    if (hit.type === 'text' || hit.type === 'lower_third') {
      setInlineTextEditor({
        sourceId: hit.id,
        value: hit.textContent || hit.name,
      });
    } else {
      onOpenTransform?.(hit.id, 'horizontal', 'pvw');
    }
  };

  const handlePvwContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isPvwEditEnabled) return;
    e.preventDefault();
    const { x: cx, y: cy } = clientToCanvasCoords(e.clientX, e.clientY);
    const hit = hitTestPreviewSource(cx, cy) || selectedPreviewSource;
    if (!hit) return;
    selectPvwSource(hit.id);
    setPvwContextMenu({
      sourceId: hit.id,
      x: e.clientX,
      y: e.clientY,
    });
  };

  const handlePvwKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isPvwEditEnabled || !selectedPreviewSource || inlineTextEditor) return;
    const t = selectedPreviewSource.horizontalTransform;
    if (t.locked) return;
    const step = e.shiftKey ? 10 : 1;

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      e.stopPropagation();
      applyPvwTransform(selectedPreviewSource.id, { x: Math.round(t.x - step) });
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopPropagation();
      applyPvwTransform(selectedPreviewSource.id, { x: Math.round(t.x + step) });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      applyPvwTransform(selectedPreviewSource.id, { y: Math.round(t.y - step) });
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      applyPvwTransform(selectedPreviewSource.id, { y: Math.round(t.y + step) });
    }
  };

  const handleFitPreviewSourceToScreen = (src: StudioSource) => {
    const t = src.horizontalTransform;
    const baseW = Math.max(1, t.width);
    const baseH = Math.max(1, t.height);
    const scale = Math.min(1920 / baseW, 1080 / baseH);
    const targetW = baseW * scale;
    const targetH = baseH * scale;
    const centerX = (1920 - targetW) / 2;
    const centerY = (1080 - targetH) / 2;
    const { dx, dy } = getAlignmentAnchorOffsets(t.alignment ?? 'top_left', targetW, targetH);
    applyPvwTransform(src.id, {
      x: Math.round(centerX - dx),
      y: Math.round(centerY - dy),
      scaleX: Math.round(scale * 1000) / 1000,
      scaleY: Math.round(scale * 1000) / 1000,
      rotation: 0,
      boundsType: 'none',
      cropLeft: 0,
      cropRight: 0,
      cropTop: 0,
      cropBottom: 0,
    });
  };

  const handleCenterPreviewSource = (src: StudioSource) => {
    const t = src.horizontalTransform;
    const resolved = broadcastCompositor.resolveTransformRect(t, 1920, 1080);
    const targetDrawX = (1920 - resolved.drawW) / 2;
    const targetDrawY = (1080 - resolved.drawH) / 2;
    applyPvwTransform(src.id, {
      x: Math.round(t.x + (targetDrawX - resolved.drawX)),
      y: Math.round(t.y + (targetDrawY - resolved.drawY)),
    });
  };

  const handleResetPreviewSourceTransform = (src: StudioSource) => {
    applyPvwTransform(src.id, {
      x: 0,
      y: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      alignment: 'top_left',
      boundsType: 'none',
      cropLeft: 0,
      cropRight: 0,
      cropTop: 0,
      cropBottom: 0,
    });
  };

  const showPreview =
    pane === 'pvw' ? true : pane === 'all' ? viewMode === 'studio_all' || viewMode === 'pvw_pgm' : false;
  const showHorizontalProgram =
    pane === 'pgm'
      ? true
      : pane === 'all'
      ? viewMode === 'studio_all' ||
        viewMode === 'pvw_pgm' ||
        viewMode === 'both' ||
        viewMode === 'horizontal_only'
      : false;
  const showVerticalProgram =
    pane === 'vertical'
      ? true
      : pane === 'all'
      ? viewMode === 'studio_all' || viewMode === 'both' || viewMode === 'vertical_only'
      : false;

  useEffect(() => {
    if (showHorizontalProgram && ownHorizontalCanvasRef.current) {
      broadcastCompositor.initHorizontalCanvas(ownHorizontalCanvasRef.current);
    }
    if (showVerticalProgram && ownVerticalCanvasRef.current) {
      broadcastCompositor.initVerticalCanvas(ownVerticalCanvasRef.current);
    }
    if (showPreview && ownPreviewCanvasRef.current) {
      broadcastCompositor.initPreviewCanvas(ownPreviewCanvasRef.current);
    }
  }, [showPreview, showHorizontalProgram, showVerticalProgram]);

  const contextMenuSource = pvwContextMenu
    ? previewScene?.sources.find((s) => s.id === pvwContextMenu.sourceId) || null
    : null;
  const verticalContextMenuSource = verticalContextMenu
    ? verticalTargetScene?.sources.find((s) => s.id === verticalContextMenu.sourceId) || null
    : null;

  if (pane === 'switcher') {
    return (
      <div className="flex-1 flex flex-col bg-[#080a0f] min-h-0 min-w-0 overflow-hidden @container">
        <TakeSwitcherColumn
          previewScene={previewScene}
          activeScene={activeScene}
          scenes={scenes}
          audioChannels={audioChannels}
          transitionConfig={transitionConfig}
          onUpdateTransitionConfig={onUpdateTransitionConfig}
          onTransitionCut={onTransitionCut}
          onTransitionAuto={onTransitionAuto}
          tBarValue={tBarValue}
          onTBarProgressChange={(val) => {
            setTBarValue(val >= 1 ? 0 : val);
            onTBarChange?.(val);
          }}
          isFadeToBlack={isFadeToBlack}
          onToggleFadeToBlack={() => onToggleFadeToBlack?.()}
          overlaySlots={overlaySlots}
          overlayOptions={overlayOptions}
          onToggleOverlaySlot={(slot) => onToggleOverlaySlot?.(slot)}
          onAssignOverlaySlot={(slot, target) => onAssignOverlaySlot?.(slot, target)}
          autoCutEnabled={autoCutEnabled}
          onToggleAutoCut={() => onToggleAutoCut?.()}
          autoCutThresholdDb={autoCutThresholdDb}
          onChangeAutoCutThresholdDb={(db) => onChangeAutoCutThresholdDb?.(db)}
          autoCutCooldownMs={autoCutCooldownMs}
          onChangeAutoCutCooldownMs={(ms) => onChangeAutoCutCooldownMs?.(ms)}
          autoCutMapping={autoCutMapping}
          onChangeAutoCutMapping={(chId, scId) => onChangeAutoCutMapping?.(chId, scId)}
          onOpenGallery={() => setGalleryOpen(true)}
          onOpenStingerSetup={() => setIsStingerSetupOpen(true)}
        />

        {isGalleryOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <div className="w-full max-w-5xl h-[85vh] max-h-[850px] shadow-2xl flex flex-col">
              <TransitionGallery
                currentConfig={transitionConfig}
                onUpdateConfig={(newCfg) => onUpdateTransitionConfig(newCfg)}
                onTriggerTransition={() => onTransitionAuto()}
                onOpenStingerCustomizer={() => {
                  setGalleryOpen(false);
                  setIsStingerSetupOpen(true);
                }}
                onClose={() => setGalleryOpen(false)}
              />
            </div>
          </div>
        )}

        {isStingerSetupOpen && (
          <StingerSetupModal
            currentConfig={transitionConfig}
            onUpdateConfig={(newCfg) => onUpdateTransitionConfig(newCfg)}
            onTriggerTransition={() => onTransitionAuto()}
            onClose={() => setIsStingerSetupOpen(false)}
          />
        )}
      </div>
    );
  }

  return (
    <div
      className={`flex-1 flex flex-col bg-[#080a0f] min-h-0 min-w-0 overflow-hidden @container ${
        pane === 'all' ? 'p-2.5' : 'p-1.5'
      }`}
    >
      {/* Slim Contextual Status Strip (shown only in full view or PVW pane when VCAM is active or a source is selected) */}
      {(pane === 'all' || pane === 'pvw') && (isVirtualCamActive || selectedSource) && (
        <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-neutral-800/80 text-xs gap-2 flex-wrap shrink-0">
          <div className="flex items-center gap-2">
            {isVirtualCamActive && (
              <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                <span>PiP ON</span>
              </div>
            )}
          </div>

          {/* Selected source quick info */}
          {selectedSource && (
            <div className="flex items-center gap-2 text-slate-400 font-mono text-[11px] flex-wrap">
              <span className="text-slate-500">Selected:</span>
              <span className="text-sky-300 font-semibold truncate max-w-[140px]">
                {selectedSource.name}
              </span>

              {(selectedSource.type === 'powerpoint' ||
                selectedSource.type === 'photos' ||
                selectedSource.type === 'image_sequence') &&
                selectedSource.powerpointConfig &&
                onUpdatePowerPointConfig && (
                  <div className="flex items-center gap-1 bg-[#0b0e14] border border-amber-500/30 rounded px-1.5 py-0.5">
                    <Presentation className="w-3 h-3 text-amber-400" />
                    <button
                      onClick={() => {
                        const deck = selectedSource.powerpointConfig!;
                        const total = deck.slides.length;
                        if (total > 0) {
                          onUpdatePowerPointConfig(selectedSource.id, {
                            currentSlideIndex: (deck.currentSlideIndex - 1 + total) % total,
                          });
                        }
                      }}
                      className="p-0.5 rounded hover:bg-slate-800 text-slate-300"
                      title="Previous Slide"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[10px] tabular-nums text-amber-300 px-1">
                      {selectedSource.powerpointConfig.currentSlideIndex + 1}/
                      {selectedSource.powerpointConfig.slides.length}
                    </span>
                    <button
                      onClick={() => {
                        const deck = selectedSource.powerpointConfig!;
                        const total = deck.slides.length;
                        if (total > 0) {
                          onUpdatePowerPointConfig(selectedSource.id, {
                            currentSlideIndex: (deck.currentSlideIndex + 1) % total,
                          });
                        }
                      }}
                      className="p-0.5 rounded hover:bg-slate-800 text-slate-300"
                      title="Next Slide"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

              <button
                onClick={() => onSelectSource(null)}
                className="hover:text-slate-200 underline text-[10px]"
              >
                Clear
              </button>
            </div>
          )}
        </div>
      )}

      {/* Monitors Row */}
      <div
        ref={monitorRowRef}
        style={
          {
            '--pvw-flex': monitorSplits.pvwWeight,
            '--pgm-flex': monitorSplits.pgmWeight,
            '--vert-w': `${monitorSplits.verticalWidthPx}px`,
          } as React.CSSProperties
        }
        className="flex-1 flex flex-col @[720px]:flex-row gap-1.5 items-stretch min-h-0 overflow-y-auto @[720px]:overflow-hidden relative"
      >
        {/* Monitor 1: PREVIEW (PVW) 16:9 */}
        {showPreview && (
        <div
          data-monitor-pane="pvw"
          className={`flex-1 min-w-0 flex flex-col bg-[#0e1219] rounded-lg border border-emerald-500/40 overflow-hidden relative ${
            pane === 'all' ? '@[720px]:[flex-grow:var(--pvw-flex)] @[720px]:[flex-basis:0px]' : ''
          }`}
        >
          <div className="h-8 bg-[#0b0e14] px-2.5 flex items-center justify-between border-b border-emerald-500/20 shrink-0 text-xs gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              <span className="font-semibold text-[11px] tracking-wide text-emerald-400 uppercase whitespace-nowrap">
                PREVIEW (PVW)
              </span>
              {previewScene && (
                <span className="text-slate-400 text-[11px] font-mono truncate">
                  · {previewScene.name}
                </span>
              )}
              {hasStagedPreview && (
                <span
                  className="px-1.5 py-0.5 rounded bg-amber-950/70 border border-amber-500/40 text-amber-300 font-mono text-[9px] font-semibold shrink-0 whitespace-nowrap"
                  title="Alterações feitas no Preview serão aplicadas ao Program no próximo Cut ou Auto"
                >
                  STAGED
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsPvwEditEnabled((v) => !v)}
                className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium border transition-colors whitespace-nowrap ${
                  isPvwEditEnabled
                    ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300'
                    : 'bg-[#151b26] border-neutral-700/80 text-slate-400 hover:text-slate-200'
                }`}
                title="Ativar/desativar edição direta de fontes no Preview (PVW)"
              >
                <Move className="w-3 h-3" />
                <span>Editar PVW</span>
              </button>
              <span className="px-1.5 py-0.5 rounded bg-emerald-950/50 border border-emerald-500/30 text-[10px] font-mono text-emerald-300">
                16:9
              </span>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center p-2 min-h-0 relative bg-[#07090e]">
            <div
              ref={pvwOverlayRef}
              tabIndex={0}
              onPointerDown={handlePvwCanvasPointerDown}
              onPointerMove={handlePvwCanvasPointerMove}
              onPointerLeave={() => setHoveredSourceId(null)}
              onDoubleClick={handlePvwDoubleClick}
              onContextMenu={handlePvwContextMenu}
              onKeyDown={handlePvwKeyDown}
              className={`relative aspect-video max-h-full max-w-full flex items-center justify-center rounded overflow-hidden border border-emerald-500/20 outline-none select-none ${
                isPvwEditEnabled ? 'cursor-default' : ''
              }`}
            >
              <canvas
                ref={bindPreviewCanvas}
                width={1920}
                height={1080}
                className="w-full h-full object-contain block bg-black"
              />

              {renderMonitorGuides('preview')}

              {/* Snap Guides during PVW drag */}
              {isPvwEditEnabled && snapGuides.x !== undefined && (
                <div
                  className="absolute top-0 bottom-0 w-px bg-sky-400/90 pointer-events-none"
                  style={{ left: `${(snapGuides.x / 1920) * 100}%` }}
                />
              )}
              {isPvwEditEnabled && snapGuides.y !== undefined && (
                <div
                  className="absolute left-0 right-0 h-px bg-sky-400/90 pointer-events-none"
                  style={{ top: `${(snapGuides.y / 1080) * 100}%` }}
                />
              )}

              {/* Hover outline on unselected PVW source */}
              {isPvwEditEnabled && hoveredResolvedRect && (
                <div
                  className="absolute pointer-events-none border border-dashed border-emerald-400/60"
                  style={{
                    left: `${(hoveredResolvedRect.resolved.drawX / 1920) * 100}%`,
                    top: `${(hoveredResolvedRect.resolved.drawY / 1080) * 100}%`,
                    width: `${(hoveredResolvedRect.resolved.drawW / 1920) * 100}%`,
                    height: `${(hoveredResolvedRect.resolved.drawH / 1080) * 100}%`,
                    transform: `rotate(${hoveredResolvedRect.transform.rotation}deg)`,
                    transformOrigin: `${
                      ((hoveredResolvedRect.resolved.rotCenterX -
                        hoveredResolvedRect.resolved.drawX) /
                        Math.max(1, hoveredResolvedRect.resolved.drawW)) *
                      100
                    }% ${
                      ((hoveredResolvedRect.resolved.rotCenterY -
                        hoveredResolvedRect.resolved.drawY) /
                        Math.max(1, hoveredResolvedRect.resolved.drawH)) *
                      100
                    }%`,
                  }}
                >
                  <span className="absolute -top-4 left-0 px-1 py-px bg-[#080a0f]/90 border border-emerald-500/40 text-emerald-300 font-mono text-[9px] whitespace-nowrap rounded-sm">
                    {hoveredResolvedRect.source.name}
                  </span>
                </div>
              )}

              {/* Interactive Transform Bounding Box + 8 Resize/Crop Handles + Rotation Handle */}
              {isPvwEditEnabled && selectedResolvedRect && (
                <div
                  className={`absolute ${
                    selectedResolvedRect.transform.locked
                      ? 'border-2 border-amber-400/80'
                      : 'border-2 border-emerald-400 shadow-[0_0_0_1px_rgba(0,0,0,0.6)] cursor-move'
                  }`}
                  style={{
                    left: `${(selectedResolvedRect.resolved.drawX / 1920) * 100}%`,
                    top: `${(selectedResolvedRect.resolved.drawY / 1080) * 100}%`,
                    width: `${(selectedResolvedRect.resolved.drawW / 1920) * 100}%`,
                    height: `${(selectedResolvedRect.resolved.drawH / 1080) * 100}%`,
                    transform: `rotate(${selectedResolvedRect.transform.rotation}deg)`,
                    transformOrigin: `${
                      ((selectedResolvedRect.resolved.rotCenterX -
                        selectedResolvedRect.resolved.drawX) /
                        Math.max(1, selectedResolvedRect.resolved.drawW)) *
                      100
                    }% ${
                      ((selectedResolvedRect.resolved.rotCenterY -
                        selectedResolvedRect.resolved.drawY) /
                        Math.max(1, selectedResolvedRect.resolved.drawH)) *
                      100
                    }%`,
                  }}
                >
                  {/* Inner crop indicator when cropped */}
                  {(selectedResolvedRect.transform.cropLeft > 0 ||
                    selectedResolvedRect.transform.cropRight > 0 ||
                    selectedResolvedRect.transform.cropTop > 0 ||
                    selectedResolvedRect.transform.cropBottom > 0) && (
                    <div
                      className="absolute pointer-events-none border border-dashed border-sky-400/80"
                      style={{
                        left: `${
                          (selectedResolvedRect.transform.cropLeft /
                            Math.max(1, selectedResolvedRect.resolved.drawW)) *
                          100
                        }%`,
                        right: `${
                          (selectedResolvedRect.transform.cropRight /
                            Math.max(1, selectedResolvedRect.resolved.drawW)) *
                          100
                        }%`,
                        top: `${
                          (selectedResolvedRect.transform.cropTop /
                            Math.max(1, selectedResolvedRect.resolved.drawH)) *
                          100
                        }%`,
                        bottom: `${
                          (selectedResolvedRect.transform.cropBottom /
                            Math.max(1, selectedResolvedRect.resolved.drawH)) *
                          100
                        }%`,
                      }}
                    />
                  )}

                  {/* Source name tag */}
                  <div className="absolute -top-5 left-0 flex items-center gap-1 px-1.5 py-px rounded bg-[#080a0f]/95 border border-emerald-500/60 text-[9px] font-mono text-emerald-300 pointer-events-none whitespace-nowrap">
                    {selectedResolvedRect.transform.locked && (
                      <Lock className="w-2.5 h-2.5 text-amber-400" />
                    )}
                    <span>{selectedResolvedRect.source.name}</span>
                  </div>

                  {/* Interactive Handles (only when unlocked) */}
                  {!selectedResolvedRect.transform.locked && (
                    <>
                      {/* Top Rotation Handle */}
                      <div
                        onPointerDown={(e) => handlePvwHandlePointerDown(e, 'rotate')}
                        className="absolute -top-6 left-1/2 -translate-x-1/2 flex flex-col items-center cursor-grab active:cursor-grabbing"
                        title="Arraste para rotacionar (Shift = 15°)"
                      >
                        <div className="w-2.5 h-2.5 rounded-full bg-sky-400 border border-[#080a0f] shadow" />
                        <div className="w-px h-3.5 bg-emerald-400/90" />
                      </div>

                      {/* 8 Resize / Crop Handles */}
                      {(
                        [
                          { id: 'nw', cls: '-top-1.5 -left-1.5' },
                          { id: 'n', cls: '-top-1.5 left-1/2 -translate-x-1/2' },
                          { id: 'ne', cls: '-top-1.5 -right-1.5' },
                          { id: 'e', cls: 'top-1/2 -translate-y-1/2 -right-1.5' },
                          { id: 'se', cls: '-bottom-1.5 -right-1.5' },
                          { id: 's', cls: '-bottom-1.5 left-1/2 -translate-x-1/2' },
                          { id: 'sw', cls: '-bottom-1.5 -left-1.5' },
                          { id: 'w', cls: 'top-1/2 -translate-y-1/2 -left-1.5' },
                        ] as { id: ResizeHandle; cls: string }[]
                      ).map((handle) => (
                        <div
                          key={handle.id}
                          onPointerDown={(e) =>
                            handlePvwHandlePointerDown(e, 'resize', handle.id)
                          }
                          style={{ cursor: HANDLE_CURSOR[handle.id] }}
                          className={`absolute w-2.5 h-2.5 bg-emerald-400 hover:bg-sky-300 border border-[#080a0f] rounded-[2px] shadow transition-colors ${handle.cls}`}
                          title="Arraste para redimensionar (Shift = livre, Alt = cortar/crop)"
                        />
                      ))}
                    </>
                  )}
                </div>
              )}

              {/* Live Transform HUD Badge while dragging */}
              {dragHudLabel && (
                <div className="absolute top-2 left-2 pointer-events-none px-2 py-0.5 rounded bg-[#080a0f]/90 border border-emerald-500/50 text-emerald-300 font-mono text-[10px] font-semibold tabular-nums">
                  {dragHudLabel}
                </div>
              )}

              {/* Inline Text Editor Popover on PVW Double-Click */}
              {inlineTextEditor && (
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-2 left-2 right-2 bg-[#0b1210]/95 border border-emerald-500/60 rounded-lg p-2 flex items-center gap-2 shadow-xl z-20"
                >
                  <Type className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <input
                    type="text"
                    autoFocus
                    value={inlineTextEditor.value}
                    onChange={(e) =>
                      setInlineTextEditor({ ...inlineTextEditor, value: e.target.value })
                    }
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter') {
                        onUpdatePreviewSourceText?.(
                          inlineTextEditor.sourceId,
                          inlineTextEditor.value
                        );
                        setInlineTextEditor(null);
                      } else if (e.key === 'Escape') {
                        setInlineTextEditor(null);
                      }
                    }}
                    className="flex-1 bg-[#080a0f] border border-neutral-700 rounded px-2 py-1 text-xs text-slate-100 focus:outline-none focus:border-emerald-400"
                    placeholder="Editar texto da fonte..."
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onUpdatePreviewSourceText?.(
                        inlineTextEditor.sourceId,
                        inlineTextEditor.value
                      );
                      setInlineTextEditor(null);
                    }}
                    className="p-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white"
                    title="Aplicar texto"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setInlineTextEditor(null)}
                    className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                    title="Cancelar"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <MediaTimelineBar
            scene={previewScene}
            selectedSourceId={selectedSourceId}
            bus="pvw"
            onUpdateMediaConfig={onUpdateBusMediaConfig}
          />
        </div>
        )}

        {/* PVW ↔ PGM Proportion Resizer Handle */}
        {showPreview && showHorizontalProgram && (
          <div
            onMouseDown={(e) => handleStartMonitorResize('pvw_pgm', e)}
            onDoubleClick={() =>
              setMonitorSplits((prev) => ({ ...prev, pvwWeight: 1, pgmWeight: 1 }))
            }
            className={`hidden @[720px]:flex w-1.5 shrink-0 cursor-col-resize group items-center justify-center rounded transition-colors select-none ${
              resizingMonitorSplit === 'pvw_pgm' ? 'bg-white/15' : 'hover:bg-white/10'
            }`}
            title="Arraste para ampliar PVW ou PGM (duplo clique para igualar)"
          >
            <span
              className={`w-0.5 rounded-full transition-all ${
                resizingMonitorSplit === 'pvw_pgm'
                  ? 'h-12 bg-neutral-400'
                  : 'h-8 bg-neutral-700/80 group-hover:h-12 group-hover:bg-neutral-400'
              }`}
            />
          </div>
        )}

        {/* Center Broadcast Switcher Column between PVW and PGM */}
        {showPreview && showHorizontalProgram && (
          <TakeSwitcherColumn
            previewScene={previewScene}
            activeScene={activeScene}
            scenes={scenes}
            audioChannels={audioChannels}
            transitionConfig={transitionConfig}
            onUpdateTransitionConfig={onUpdateTransitionConfig}
            onTransitionCut={onTransitionCut}
            onTransitionAuto={onTransitionAuto}
            tBarValue={tBarValue}
            onTBarProgressChange={(val) => {
              setTBarValue(val >= 1 ? 0 : val);
              onTBarChange?.(val);
            }}
            isFadeToBlack={isFadeToBlack}
            onToggleFadeToBlack={() => onToggleFadeToBlack?.()}
            overlaySlots={overlaySlots}
            overlayOptions={overlayOptions}
            onToggleOverlaySlot={(slot) => onToggleOverlaySlot?.(slot)}
            onAssignOverlaySlot={(slot, target) => onAssignOverlaySlot?.(slot, target)}
            autoCutEnabled={autoCutEnabled}
            onToggleAutoCut={() => onToggleAutoCut?.()}
            autoCutThresholdDb={autoCutThresholdDb}
            onChangeAutoCutThresholdDb={(db) => onChangeAutoCutThresholdDb?.(db)}
            autoCutCooldownMs={autoCutCooldownMs}
            onChangeAutoCutCooldownMs={(ms) => onChangeAutoCutCooldownMs?.(ms)}
            autoCutMapping={autoCutMapping}
            onChangeAutoCutMapping={(chId, scId) => onChangeAutoCutMapping?.(chId, scId)}
            onOpenGallery={() => setGalleryOpen(true)}
            onOpenStingerSetup={() => setIsStingerSetupOpen(true)}
          />
        )}

        {/* Monitor 2: PROGRAM (PGM) Horizontal 16:9 */}
        {showHorizontalProgram && (
        <div
          data-monitor-pane="pgm"
          className={`flex-1 min-w-0 flex flex-col bg-[#0e1219] rounded-lg border overflow-hidden relative ${
            pane === 'all' ? '@[720px]:[flex-grow:var(--pgm-flex)] @[720px]:[flex-basis:0px]' : ''
          } ${
            isStreamingHorizontal ? 'border-rose-500/60' : 'border-neutral-800/90'
          }`}
        >
          <div className="h-8 bg-[#0b0e14] px-2.5 flex items-center justify-between border-b border-neutral-800/80 shrink-0 text-xs gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isStreamingHorizontal ? 'bg-rose-500' : 'bg-rose-500/70'
                }`}
              />
              <span className="font-semibold text-[11px] tracking-wide text-slate-200 uppercase whitespace-nowrap">
                PROGRAM (PGM)
              </span>
              {activeScene && (
                <span className="text-slate-400 text-[11px] font-mono truncate">
                  · {activeScene.name}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => onToggleRecord('horizontal')}
                className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors border whitespace-nowrap ${
                  isRecordingHorizontal
                    ? 'bg-rose-950/80 border-rose-500/70 text-rose-200'
                    : 'bg-[#151b26] border-neutral-700/80 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Disc className="w-3 h-3 text-rose-400" />
                <span>{isRecordingHorizontal ? 'Stop Rec' : 'Rec 16:9'}</span>
              </button>

              <button
                onClick={() => onToggleStream('horizontal')}
                className={`flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-semibold transition-colors border whitespace-nowrap ${
                  isStreamingHorizontal
                    ? 'bg-rose-600 hover:bg-rose-500 border-rose-500 text-white'
                    : 'bg-[#151b26] border-neutral-700/80 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <Radio className="w-3 h-3" />
                <span>{isStreamingHorizontal ? 'Live' : 'Stream'}</span>
              </button>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center p-2 min-h-0 relative bg-[#07090e]">
            <div className="relative aspect-video max-h-full max-w-full flex items-center justify-center rounded overflow-hidden border border-neutral-800/80">
              <canvas
                ref={bindHorizontalCanvas}
                width={1920}
                height={1080}
                className="w-full h-full object-contain block bg-black"
              />

              {renderMonitorGuides('program')}

              {tBarValue > 0 && tBarValue < 1 && (
                <div className="absolute top-2 right-2 pointer-events-none px-2 py-0.5 rounded bg-slate-950/85 border border-sky-500/50 text-sky-300 font-mono text-[10px] font-semibold tabular-nums">
                  MIX {Math.round(tBarValue * 100)}%
                </div>
              )}

              {isFadeToBlack && (
                <div className="absolute top-2 left-2 pointer-events-none px-2 py-0.5 rounded bg-rose-950/90 border border-rose-500/70 text-rose-200 font-mono text-[10px] font-bold">
                  FTB ATIVO
                </div>
              )}
            </div>
          </div>

          <MediaTimelineBar
            scene={activeScene}
            selectedSourceId={selectedSourceId}
            bus="pgm"
            onUpdateMediaConfig={onUpdateBusMediaConfig}
          />
        </div>
        )}

        {/* Vertical 9:16 Width Resizer Handle */}
        {pane === 'all' && showVerticalProgram && viewMode !== 'vertical_only' && (
          <div
            onMouseDown={(e) => handleStartMonitorResize('vertical', e)}
            onDoubleClick={() =>
              setMonitorSplits((prev) => ({ ...prev, verticalWidthPx: 210 }))
            }
              className={`hidden @[720px]:flex w-1.5 shrink-0 cursor-col-resize group items-center justify-center rounded transition-colors select-none ${
              resizingMonitorSplit === 'vertical' ? 'bg-white/15' : 'hover:bg-white/10'
            }`}
            title="Arraste para ampliar ou diminuir o monitor 9:16 Vertical (duplo clique para restaurar)"
          >
            <span
              className={`w-0.5 rounded-full transition-all ${
                resizingMonitorSplit === 'vertical'
                  ? 'h-12 bg-neutral-400'
                  : 'h-8 bg-neutral-700/80 group-hover:h-12 group-hover:bg-neutral-400'
              }`}
            />
          </div>
        )}

        {resizingMonitorSplit && (
          <div className="fixed inset-0 z-50 cursor-col-resize select-none" />
        )}

        {/* Monitor 3: VERTICAL (9:16) */}
        {showVerticalProgram && (
        <div
          data-monitor-pane="vertical"
          className={`flex flex-col bg-[#0e1219] rounded-lg border overflow-hidden relative ${
            pane === 'vertical' || viewMode === 'vertical_only'
              ? 'flex-1 min-w-0 min-h-0'
              : 'shrink-0 w-full @[720px]:[width:var(--vert-w)]'
          } ${
            isStreamingVertical ? 'border-rose-500/60' : 'border-neutral-800/90'
          }`}
        >
          <div className="h-8 bg-[#0b0e14] px-2 flex items-center justify-between border-b border-neutral-800/80 shrink-0 text-xs gap-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-semibold text-[10px] tracking-wide text-slate-200 uppercase whitespace-nowrap">
                9:16
              </span>
              {verticalTargetScene?.name && (
                <span className="text-[10px] text-slate-400 truncate">
                  · {verticalTargetScene.name}
                </span>
              )}
              <span className="px-1.5 py-px rounded bg-rose-950/80 border border-rose-500/40 text-rose-300 font-mono text-[9px] font-semibold shrink-0">
                PGM
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsVerticalEditEnabled((v) => !v)}
                className={`p-1 rounded border transition-colors ${
                  isVerticalEditEnabled
                    ? verticalBus === 'pvw'
                      ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300'
                      : 'bg-rose-950/70 border-rose-500/50 text-rose-300'
                    : 'bg-[#151b26] border-neutral-700/80 text-slate-400 hover:text-slate-200'
                }`}
                title="Ativar/desativar edição direta do layout 9:16 Vertical"
              >
                <Move className="w-3 h-3" />
              </button>
              <button
                onClick={() => onToggleRecord('vertical')}
                className={`p-1 rounded border transition-colors ${
                  isRecordingVertical
                    ? 'bg-rose-950/80 border-rose-500/70 text-rose-300'
                    : 'bg-[#151b26] border-neutral-700/80 text-slate-400 hover:text-slate-200'
                }`}
                title="Record Vertical 9:16"
              >
                <Disc className="w-3 h-3" />
              </button>
              <button
                onClick={() => onToggleStream('vertical')}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors whitespace-nowrap ${
                  isStreamingVertical
                    ? 'bg-rose-600 border-rose-500 text-white'
                    : 'bg-[#151b26] border-neutral-700/80 text-slate-200 hover:bg-slate-800'
                }`}
              >
                {isStreamingVertical ? 'Live' : 'Go'}
              </button>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center p-2 min-h-0 relative bg-[#07090e]">
            <div
              ref={verticalOverlayRef}
              tabIndex={0}
              onPointerDown={handleVerticalCanvasPointerDown}
              onPointerMove={handleVerticalCanvasPointerMove}
              onPointerLeave={() => setHoveredVerticalSourceId(null)}
              onDoubleClick={handleVerticalDoubleClick}
              onContextMenu={handleVerticalContextMenu}
              onKeyDown={handleVerticalKeyDown}
              className={`relative aspect-[9/16] max-h-full max-w-full flex items-center justify-center rounded overflow-hidden border outline-none select-none border-neutral-800/80 ${
                isVerticalEditEnabled ? 'cursor-default' : ''
              }`}
            >
              <canvas
                key="vertical-pgm"
                ref={bindVerticalCanvas}
                width={1080}
                height={1920}
                className="w-full h-full object-contain block bg-black"
              />

              {renderMonitorGuides('vertical')}

              {/* Center 50% horizontal split guide while editing/dragging */}
              {isVerticalEditEnabled && isDraggingVertical && (
                <div
                  className="absolute left-0 right-0 h-px border-t border-dashed border-white/40 pointer-events-none"
                  style={{ top: '50%' }}
                />
              )}

              {/* Snap Guides during Vertical 9:16 drag */}
              {isVerticalEditEnabled && verticalSnapGuides.x !== undefined && (
                <div
                  className="absolute top-0 bottom-0 w-px bg-white/85 pointer-events-none"
                  style={{ left: `${(verticalSnapGuides.x / 1080) * 100}%` }}
                />
              )}
              {isVerticalEditEnabled && verticalSnapGuides.y !== undefined && (
                <div
                  className="absolute left-0 right-0 h-px bg-white/85 pointer-events-none"
                  style={{ top: `${(verticalSnapGuides.y / 1920) * 100}%` }}
                />
              )}

              {/* Hover outline on unselected Vertical source */}
              {isVerticalEditEnabled && hoveredVerticalResolvedRect && (
                <div
                  className="absolute pointer-events-none border border-dashed border-emerald-400/60"
                  style={{
                    left: `${(hoveredVerticalResolvedRect.resolved.drawX / 1080) * 100}%`,
                    top: `${(hoveredVerticalResolvedRect.resolved.drawY / 1920) * 100}%`,
                    width: `${(hoveredVerticalResolvedRect.resolved.drawW / 1080) * 100}%`,
                    height: `${(hoveredVerticalResolvedRect.resolved.drawH / 1920) * 100}%`,
                    transform: `rotate(${hoveredVerticalResolvedRect.transform.rotation}deg)`,
                    transformOrigin: `${
                      ((hoveredVerticalResolvedRect.resolved.rotCenterX -
                        hoveredVerticalResolvedRect.resolved.drawX) /
                        Math.max(1, hoveredVerticalResolvedRect.resolved.drawW)) *
                      100
                    }% ${
                      ((hoveredVerticalResolvedRect.resolved.rotCenterY -
                        hoveredVerticalResolvedRect.resolved.drawY) /
                        Math.max(1, hoveredVerticalResolvedRect.resolved.drawH)) *
                      100
                    }%`,
                  }}
                >
                  <span className="absolute -top-4 left-0 px-1 py-px bg-[#080a0f]/90 border border-neutral-700 text-slate-200 font-mono text-[9px] whitespace-nowrap rounded-sm">
                    {hoveredVerticalResolvedRect.source.name}
                  </span>
                </div>
              )}

              {/* Interactive Transform Bounding Box + 8 Handles + Rotation Handle in 9:16 */}
              {isVerticalEditEnabled && selectedVerticalResolvedRect && (
                <div
                  className={`absolute ${
                    selectedVerticalResolvedRect.transform.locked
                      ? 'border-2 border-amber-400/80'
                      : verticalBus === 'pvw'
                      ? 'border-2 border-emerald-400 shadow-[0_0_0_1px_rgba(0,0,0,0.6)] cursor-move'
                      : 'border-2 border-rose-400 shadow-[0_0_0_1px_rgba(0,0,0,0.6)] cursor-move'
                  }`}
                  style={{
                    left: `${(selectedVerticalResolvedRect.resolved.drawX / 1080) * 100}%`,
                    top: `${(selectedVerticalResolvedRect.resolved.drawY / 1920) * 100}%`,
                    width: `${(selectedVerticalResolvedRect.resolved.drawW / 1080) * 100}%`,
                    height: `${(selectedVerticalResolvedRect.resolved.drawH / 1920) * 100}%`,
                    transform: `rotate(${selectedVerticalResolvedRect.transform.rotation}deg)`,
                    transformOrigin: `${
                      ((selectedVerticalResolvedRect.resolved.rotCenterX -
                        selectedVerticalResolvedRect.resolved.drawX) /
                        Math.max(1, selectedVerticalResolvedRect.resolved.drawW)) *
                      100
                    }% ${
                      ((selectedVerticalResolvedRect.resolved.rotCenterY -
                        selectedVerticalResolvedRect.resolved.drawY) /
                        Math.max(1, selectedVerticalResolvedRect.resolved.drawH)) *
                      100
                    }%`,
                  }}
                >
                  {/* Source name tag */}
                  <div className="absolute -top-5 left-0 flex items-center gap-1 px-1.5 py-px rounded bg-[#080a0f]/95 border border-neutral-700 text-[9px] font-mono text-slate-200 pointer-events-none whitespace-nowrap max-w-[140px] truncate">
                    {selectedVerticalResolvedRect.transform.locked && (
                      <Lock className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                    )}
                    <span className="truncate">{selectedVerticalResolvedRect.source.name}</span>
                  </div>

                  {/* Interactive Handles (only when unlocked) */}
                  {!selectedVerticalResolvedRect.transform.locked && (
                    <>
                      <div
                        onPointerDown={(e) => handleVerticalHandlePointerDown(e, 'rotate')}
                        className="absolute -top-6 left-1/2 -translate-x-1/2 flex flex-col items-center cursor-grab active:cursor-grabbing"
                        title="Arraste para rotacionar (Shift = 15°)"
                      >
                        <div className="w-2.5 h-2.5 rounded-full bg-white border border-[#080a0f] shadow" />
                        <div className="w-px h-3.5 bg-white/80" />
                      </div>

                      {(
                        [
                          { id: 'nw', cls: '-top-1.5 -left-1.5' },
                          { id: 'n', cls: '-top-1.5 left-1/2 -translate-x-1/2' },
                          { id: 'ne', cls: '-top-1.5 -right-1.5' },
                          { id: 'e', cls: 'top-1/2 -translate-y-1/2 -right-1.5' },
                          { id: 'se', cls: '-bottom-1.5 -right-1.5' },
                          { id: 's', cls: '-bottom-1.5 left-1/2 -translate-x-1/2' },
                          { id: 'sw', cls: '-bottom-1.5 -left-1.5' },
                          { id: 'w', cls: 'top-1/2 -translate-y-1/2 -left-1.5' },
                        ] as { id: ResizeHandle; cls: string }[]
                      ).map((handle) => (
                        <div
                          key={handle.id}
                          onPointerDown={(e) =>
                            handleVerticalHandlePointerDown(e, 'resize', handle.id)
                          }
                          style={{ cursor: HANDLE_CURSOR[handle.id] }}
                          className={`absolute w-2.5 h-2.5 ${
                            verticalBus === 'pvw' ? 'bg-emerald-400' : 'bg-rose-400'
                          } hover:bg-white border border-[#080a0f] rounded-[2px] shadow transition-colors ${handle.cls}`}
                          title="Arraste para redimensionar (Shift = livre, Alt = cortar/crop)"
                        />
                      ))}
                    </>
                  )}
                </div>
              )}

              {/* Live Transform HUD Badge while dragging on Vertical */}
              {verticalDragHudLabel && (
                <div className="absolute top-2 left-2 pointer-events-none px-2 py-0.5 rounded bg-[#080a0f]/90 border border-neutral-700 text-slate-100 font-mono text-[10px] font-semibold tabular-nums">
                  {verticalDragHudLabel}
                </div>
              )}
            </div>
          </div>

          {/* Single Layout Customizer Button below Vertical Monitor */}
          <div className="px-2 py-1.5 bg-[#0b0e14] border-t border-neutral-800/80 flex items-center justify-center shrink-0">
            <button
              type="button"
              onClick={() => setIsVerticalLayoutModalOpen((prev) => !prev)}
              className={`w-full flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap ${
                isVerticalLayoutModalOpen
                  ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300'
                  : 'bg-[#151b26] hover:bg-neutral-800 border-neutral-700/80 text-slate-200'
              }`}
              title="Abrir opções de layout e personalização da tela vertical 9:16"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Layout 9:16</span>
            </button>
          </div>
        </div>
        )}
      </div>

      {/* Fallback Bottom Transition Bar when PVW and PGM are not side-by-side */}
      {pane === 'all' && !(showPreview && showHorizontalProgram) && (
        <div className="h-11 bg-[#0b0e14] border border-neutral-800/80 rounded-lg px-3 mt-2 flex items-center justify-between shrink-0 text-xs gap-3 overflow-x-auto">
          {/* Left: CUT & AUTO */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onTransitionCut}
              className="px-3.5 py-1.5 rounded bg-[#151b26] hover:bg-rose-600 border border-neutral-700/80 hover:border-rose-500 text-slate-100 font-bold text-xs tracking-wide transition-colors"
              title="Corte seco imediato do Preview para o Program (Espaço)"
            >
              CUT
            </button>
            <button
              type="button"
              onClick={onTransitionAuto}
              className="px-3.5 py-1.5 rounded bg-sky-600 hover:bg-sky-500 border border-transparent text-white font-bold text-xs tracking-wide transition-colors"
              title={`Transição automática (${transitionConfig.type.toUpperCase()} ${transitionConfig.durationMs}ms)`}
            >
              AUTO
            </button>
          </div>

          {/* Center: Transition Presets, Duration & Gallery */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex items-center bg-[#080a0f] border border-neutral-800/80 rounded-md p-0.5">
              {(['fade', 'wipe', 'slide', 'stinger', 'zoom'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => onUpdateTransitionConfig({ ...transitionConfig, type })}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium capitalize transition-colors ${
                    transitionConfig.type === type
                      ? 'bg-[#151b26] text-sky-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>

            <div className="flex items-center bg-[#080a0f] border border-neutral-800/80 rounded px-2 py-1 text-[11px] font-mono text-slate-300">
              <input
                type="number"
                min={50}
                max={5000}
                step={50}
                value={transitionConfig.durationMs}
                onChange={(e) =>
                  onUpdateTransitionConfig({
                    ...transitionConfig,
                    durationMs: Math.max(50, Math.min(5000, Number(e.target.value) || 300)),
                  })
                }
                className="w-11 bg-transparent text-center text-slate-200 tabular-nums focus:outline-none"
              />
              <span className="text-slate-500 text-[10px]">ms</span>
            </div>

            <button
              type="button"
              onClick={() => setGalleryOpen(true)}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#151b26] hover:bg-neutral-800 border border-neutral-700/80 text-slate-300 hover:text-sky-300 text-[11px] font-medium transition-colors"
              title="Abrir Galeria de Transições"
            >
              <Sparkles className="w-3 h-3 text-sky-400" />
              <span>Galeria</span>
            </button>

            {transitionConfig.type === 'stinger' && (
              <button
                type="button"
                onClick={() => setIsStingerSetupOpen(true)}
                className="flex items-center gap-1 px-2 py-1 rounded bg-[#151b26] hover:bg-neutral-800 border border-neutral-700/80 text-sky-300 text-[11px] font-medium transition-colors"
                title="Configurar Stinger"
              >
                <Scissors className="w-3 h-3" />
                <span>Stinger</span>
              </button>
            )}
          </div>

          {/* Right: Manual T-Bar Fader */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[10px] font-mono text-slate-500 uppercase">T-Bar</span>
            <RangeSlider
              min={0}
              max={1}
              step={0.01}
              value={tBarValue}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                setTBarValue(val >= 1 ? 0 : val);
                onTBarChange?.(val);
              }}
              onReset={() => {
                setTBarValue(0);
                onTBarChange?.(0);
              }}
              className="w-28 cursor-pointer"
              title="Controle manual de transição T-Bar (clique duplo para zerar)"
            />
            <button
              type="button"
              onClick={() => {
                const newVal = tBarValue >= 0.5 ? 0 : 1;
                setTBarValue(newVal >= 1 ? 0 : newVal);
                onTBarChange?.(newVal);
              }}
              className="px-1.5 py-0.5 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-[10px] font-mono text-slate-300"
              title="Inverter T-Bar"
            >
              FLIP
            </button>
          </div>
        </div>
      )}

      {/* PVW Source Context Menu */}
      {pvwContextMenu && contextMenuSource && (
        <div
          style={{ left: pvwContextMenu.x, top: pvwContextMenu.y }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-56 bg-[#0e1219] border border-neutral-700 rounded-lg shadow-2xl py-1 text-xs text-slate-200"
        >
          <div className="px-3 py-1.5 border-b border-neutral-800 text-[10px] font-mono text-emerald-400 truncate">
            PVW · {contextMenuSource.name}
          </div>

          <button
            type="button"
            disabled={contextMenuSource.horizontalTransform.locked}
            onClick={() => {
              handleFitPreviewSourceToScreen(contextMenuSource);
              setPvwContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-slate-800 disabled:opacity-40 flex items-center gap-2"
          >
            <Maximize2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>Ajustar à Tela (16:9)</span>
          </button>

          <button
            type="button"
            disabled={contextMenuSource.horizontalTransform.locked}
            onClick={() => {
              handleCenterPreviewSource(contextMenuSource);
              setPvwContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-slate-800 disabled:opacity-40 flex items-center gap-2"
          >
            <AlignCenter className="w-3.5 h-3.5 text-sky-400" />
            <span>Centralizar no Quadro</span>
          </button>

          <button
            type="button"
            disabled={contextMenuSource.horizontalTransform.locked}
            onClick={() => {
              handleResetPreviewSourceTransform(contextMenuSource);
              setPvwContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-slate-800 disabled:opacity-40 flex items-center gap-2"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
            <span>Resetar Transformação</span>
          </button>

          {(contextMenuSource.type === 'text' || contextMenuSource.type === 'lower_third') &&
            onUpdatePreviewSourceText && (
              <button
                type="button"
                onClick={() => {
                  setInlineTextEditor({
                    sourceId: contextMenuSource.id,
                    value: contextMenuSource.textContent || contextMenuSource.name,
                  });
                  setPvwContextMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-800 flex items-center gap-2"
              >
                <Type className="w-3.5 h-3.5 text-emerald-400" />
                <span>Editar Texto</span>
              </button>
            )}

          {onMovePreviewSource && (
            <>
              <div className="my-1 border-t border-neutral-800" />
              <button
                type="button"
                onClick={() => {
                  onMovePreviewSource(contextMenuSource.id, 'up');
                  setPvwContextMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-800 flex items-center gap-2"
              >
                <ArrowUp className="w-3.5 h-3.5 text-slate-300" />
                <span>Subir Camada</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onMovePreviewSource(contextMenuSource.id, 'down');
                  setPvwContextMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-800 flex items-center gap-2"
              >
                <ArrowDown className="w-3.5 h-3.5 text-slate-300" />
                <span>Descer Camada</span>
              </button>
            </>
          )}

          <div className="my-1 border-t border-neutral-800" />

          {onTogglePreviewLock && (
            <button
              type="button"
              onClick={() => {
                onTogglePreviewLock(contextMenuSource.id);
                setPvwContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-slate-800 flex items-center gap-2"
            >
              {contextMenuSource.horizontalTransform.locked ? (
                <Unlock className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>
                {contextMenuSource.horizontalTransform.locked
                  ? 'Desbloquear Camada'
                  : 'Bloquear Camada'}
              </span>
            </button>
          )}

          {onTogglePreviewVisibility && (
            <button
              type="button"
              onClick={() => {
                onTogglePreviewVisibility(contextMenuSource.id);
                setPvwContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-slate-800 flex items-center gap-2"
            >
              {contextMenuSource.horizontalTransform.visible ? (
                <EyeOff className="w-3.5 h-3.5 text-slate-400" />
              ) : (
                <Eye className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span>
                {contextMenuSource.horizontalTransform.visible ? 'Ocultar Fonte' : 'Mostrar Fonte'}
              </span>
            </button>
          )}

          {onOpenTransform && (
            <button
              type="button"
              onClick={() => {
                onOpenTransform(contextMenuSource.id, 'horizontal');
                setPvwContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-slate-800 flex items-center gap-2"
            >
              <Maximize2 className="w-3.5 h-3.5 text-sky-400" />
              <span>Abrir Inspetor Transformar</span>
            </button>
          )}

          {onOpenColorGrading && (
            <button
              type="button"
              onClick={() => {
                onOpenColorGrading(contextMenuSource.id);
                setPvwContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-slate-800 flex items-center gap-2"
            >
              <Sliders className="w-3.5 h-3.5 text-sky-400" />
              <span>Correção de Cor / LUT</span>
            </button>
          )}

          {onEditSourceOptions && (
            <button
              type="button"
              onClick={() => {
                onEditSourceOptions(contextMenuSource.id);
                setPvwContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-slate-800 flex items-center gap-2"
            >
              <Settings2 className="w-3.5 h-3.5 text-sky-400" />
              <span>Opções do Input...</span>
            </button>
          )}
        </div>
      )}

      {/* Vertical 9:16 Source Context Menu */}
      {verticalContextMenu && verticalContextMenuSource && (
        <div
          style={{
            left: Math.min(verticalContextMenu.x, window.innerWidth - 245),
            top: Math.min(verticalContextMenu.y, window.innerHeight - 380),
          }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-60 bg-[#0e1219] border border-neutral-700 rounded-lg shadow-2xl py-1 text-xs text-slate-200"
        >
          <div className="px-3 py-1.5 border-b border-neutral-800 text-[10px] font-mono text-emerald-400 truncate">
            9:16 ({verticalBus.toUpperCase()}) · {verticalContextMenuSource.name}
          </div>

          <button
            type="button"
            disabled={verticalContextMenuSource.verticalTransform.locked}
            onClick={() => {
              handleApplyVerticalRegion(verticalContextMenuSource, 'top_half');
              setVerticalContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-neutral-800 disabled:opacity-40 flex items-center gap-2"
          >
            <PanelTop className="w-3.5 h-3.5 text-emerald-400" />
            <span>Metade Superior (Cima 1080×960)</span>
          </button>

          <button
            type="button"
            disabled={verticalContextMenuSource.verticalTransform.locked}
            onClick={() => {
              handleApplyVerticalRegion(verticalContextMenuSource, 'bottom_half');
              setVerticalContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-neutral-800 disabled:opacity-40 flex items-center gap-2"
          >
            <PanelBottom className="w-3.5 h-3.5 text-emerald-400" />
            <span>Metade Inferior (Base 1080×960)</span>
          </button>

          <button
            type="button"
            disabled={verticalContextMenuSource.verticalTransform.locked}
            onClick={() => {
              handleApplyVerticalRegion(verticalContextMenuSource, 'full');
              setVerticalContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-neutral-800 disabled:opacity-40 flex items-center gap-2"
          >
            <Maximize2 className="w-3.5 h-3.5 text-slate-300" />
            <span>Tela Cheia 9:16 (1080×1920)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              handleSplitTopBottomVertical();
              setVerticalContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-neutral-800 flex items-center gap-2"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-300" />
            <span>Dividir / Inverter 2 Fontes</span>
          </button>

          {(verticalContextMenuSource.type === 'image' ||
            verticalContextMenuSource.type === 'media_video' ||
            verticalContextMenuSource.type === 'video_playlist') &&
            onUpdateBusMediaConfig && (
              <>
                <div className="my-1 border-t border-neutral-800" />
                <button
                  type="button"
                  onClick={() => {
                    const nextFit =
                      (verticalContextMenuSource.mediaConfig?.aspectFit ?? 'contain') === 'fill'
                        ? 'contain'
                        : 'fill';
                    onUpdateBusMediaConfig(verticalContextMenuSource.id, verticalBus, {
                      aspectFit: nextFit,
                    });
                    setVerticalContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-neutral-800 flex items-center gap-2"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>
                    {(verticalContextMenuSource.mediaConfig?.aspectFit ?? 'contain') === 'fill'
                      ? 'Enquadrar Imagem Inteira (Contain)'
                      : 'Preencher Quadro sem Bordas (Cover)'}
                  </span>
                </button>
              </>
            )}

          <button
            type="button"
            disabled={verticalContextMenuSource.verticalTransform.locked}
            onClick={() => {
              handleApplyVerticalRegion(verticalContextMenuSource, 'center');
              setVerticalContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-neutral-800 disabled:opacity-40 flex items-center gap-2"
          >
            <AlignCenter className="w-3.5 h-3.5 text-slate-300" />
            <span>Centralizar no 9:16</span>
          </button>

          {onMoveBusFormatSource && (
            <>
              <div className="my-1 border-t border-neutral-800" />
              <button
                type="button"
                onClick={() => {
                  onMoveBusFormatSource(
                    verticalContextMenuSource.id,
                    verticalBus,
                    'vertical',
                    'up'
                  );
                  setVerticalContextMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-neutral-800 flex items-center gap-2"
              >
                <ArrowUp className="w-3.5 h-3.5 text-slate-300" />
                <span>Subir Camada (9:16)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onMoveBusFormatSource(
                    verticalContextMenuSource.id,
                    verticalBus,
                    'vertical',
                    'down'
                  );
                  setVerticalContextMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-neutral-800 flex items-center gap-2"
              >
                <ArrowDown className="w-3.5 h-3.5 text-slate-300" />
                <span>Descer Camada (9:16)</span>
              </button>
            </>
          )}

          <div className="my-1 border-t border-neutral-800" />

          {onToggleBusFormatLock && (
            <button
              type="button"
              onClick={() => {
                onToggleBusFormatLock(verticalContextMenuSource.id, verticalBus, 'vertical');
                setVerticalContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-neutral-800 flex items-center gap-2"
            >
              {verticalContextMenuSource.verticalTransform.locked ? (
                <Unlock className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>
                {verticalContextMenuSource.verticalTransform.locked
                  ? 'Desbloquear no 9:16'
                  : 'Bloquear no 9:16'}
              </span>
            </button>
          )}

          {onToggleBusFormatVisibility && (
            <button
              type="button"
              onClick={() => {
                onToggleBusFormatVisibility(
                  verticalContextMenuSource.id,
                  verticalBus,
                  'vertical'
                );
                setVerticalContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-neutral-800 flex items-center gap-2"
            >
              {verticalContextMenuSource.verticalTransform.visible ? (
                <EyeOff className="w-3.5 h-3.5 text-slate-400" />
              ) : (
                <Eye className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span>
                {verticalContextMenuSource.verticalTransform.visible
                  ? 'Ocultar no 9:16'
                  : 'Mostrar no 9:16'}
              </span>
            </button>
          )}

          {onOpenTransform && (
            <button
              type="button"
              onClick={() => {
                onOpenTransform(verticalContextMenuSource.id, 'vertical', verticalBus);
                setVerticalContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-neutral-800 flex items-center gap-2"
            >
              <Maximize2 className="w-3.5 h-3.5 text-slate-300" />
              <span>Editar Transformação 9:16...</span>
            </button>
          )}

          {onEditSourceOptions && (
            <button
              type="button"
              onClick={() => {
                onEditSourceOptions(verticalContextMenuSource.id);
                setVerticalContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-neutral-800 flex items-center gap-2"
            >
              <Settings2 className="w-3.5 h-3.5 text-slate-300" />
              <span>Opções do Input...</span>
            </button>
          )}
        </div>
      )}

      {/* Floating Customizable 9:16 Vertical Layout Window */}
      {isVerticalLayoutModalOpen && (() => {
        const visualSources = orderedVerticalSources.filter(
          (s) => s.type !== 'media_audio' && s.type !== 'audio_input'
        );
        const unlockedVisuals = visualSources.filter((s) => !s.verticalTransform.locked);
        const activeLayer =
          selectedVerticalSource &&
          selectedVerticalSource.type !== 'media_audio' &&
          selectedVerticalSource.type !== 'audio_input'
            ? selectedVerticalSource
            : visualSources[0] || null;
        const layoutSlots = computeVerticalLayoutSlots(
          verticalLayoutMode,
          verticalSplitRatio,
          verticalGapPx,
          verticalPaddingPx
        );
        const slotOccupants = resolveVerticalSlotOccupants(layoutSlots, visualSources);
        const otherSceneSources = scenes
          .filter((sc) => sc.id !== verticalTargetScene?.id)
          .flatMap((sc) =>
            sc.sources
              .filter((s) => s.type !== 'media_audio' && s.type !== 'audio_input')
              .map((s) => ({ sceneId: sc.id, sceneName: sc.name, source: s }))
          );
        const firstEmptySlotIdx = slotOccupants.findIndex((occ) => occ === null);
        const posX =
          verticalLayoutPos?.x ??
          Math.max(16, Math.round((window.innerWidth - 440) / 2));
        const posY = verticalLayoutPos?.y ?? 64;

        return (
          <div
            style={{ left: posX, top: posY }}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-50 w-[440px] max-w-[calc(100vw-24px)] max-h-[84vh] flex flex-col bg-[#0e1219]/98 border border-neutral-700/90 rounded-xl shadow-2xl overflow-hidden text-xs text-slate-200"
          >
            {/* Draggable Header */}
            <div
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest('button')) return;
                verticalModalDragRef.current = {
                  startX: e.clientX,
                  startY: e.clientY,
                  originX: posX,
                  originY: posY,
                };
              }}
              className="px-3.5 py-2.5 bg-[#0b0e14] border-b border-neutral-800 flex items-center justify-between gap-2 cursor-move select-none shrink-0"
            >
              <div className="flex items-center gap-2 min-w-0">
                <GripHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <LayoutGrid className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="font-semibold text-slate-100 truncate">
                  Layout da Tela Vertical (9:16)
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="px-1.5 py-0.5 rounded bg-rose-950/80 border border-rose-500/40 text-rose-300 font-mono text-[10px] font-semibold">
                  PGM
                </span>

                <button
                  type="button"
                  onClick={() => setIsVerticalLayoutModalOpen(false)}
                  className="p-1 rounded hover:bg-neutral-800 text-slate-400 hover:text-white transition-colors"
                  title="Fechar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="p-3.5 space-y-3.5 overflow-y-auto">
              {/* 1. Layout Templates (Always Enabled) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    1. Escolha o Modelo de Divisão
                  </span>
                  <button
                    type="button"
                    disabled={unlockedVisuals.length < 2}
                    onClick={() => {
                      const occ0 = slotOccupants[0];
                      const occ1 = slotOccupants[1];
                      if (occ0 && occ1) {
                        const scKey = verticalTargetScene?.id || 'default';
                        setVerticalSlotOverrides((prev) => ({
                          ...prev,
                          [scKey]: {
                            ...(prev[scKey] || {}),
                            0: occ1.id,
                            1: occ0.id,
                          },
                        }));
                        const swapped = [...slotOccupants];
                        swapped[0] = occ1;
                        swapped[1] = occ0;
                        applyCustomVerticalLayout(
                          verticalLayoutMode,
                          verticalSplitRatio,
                          verticalGapPx,
                          verticalPaddingPx,
                          swapped
                        );
                      } else {
                        handleSplitTopBottomVertical();
                      }
                    }}
                    className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#151b26] hover:bg-neutral-800 border border-neutral-700/80 text-[11px] text-slate-200 disabled:opacity-35 transition-colors"
                    title="Trocar fonte do Quadro 1 com o Quadro 2"
                  >
                    <ArrowUpDown className="w-3 h-3 text-emerald-400" />
                    <span>Inverter 1 ↔ 2</span>
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {/* Full Screen */}
                  <button
                    type="button"
                    onClick={() => {
                      setVerticalLayoutMode('full');
                      applyCustomVerticalLayout('full', verticalSplitRatio, verticalGapPx, verticalPaddingPx);
                    }}
                    className={`flex flex-col items-center gap-1.5 p-2 rounded-lg border transition-colors ${
                      verticalLayoutMode === 'full'
                        ? 'bg-emerald-950/40 border-emerald-500/60 text-emerald-200'
                        : 'bg-[#080a0f] border-neutral-800 hover:border-neutral-700 text-slate-300'
                    }`}
                  >
                    <div className="w-7 h-11 rounded border border-current/50 bg-current/15" />
                    <span className="text-[10px] font-medium whitespace-nowrap">Tela Cheia</span>
                  </button>

                  {/* Top + Bottom 50/50 */}
                  <button
                    type="button"
                    onClick={() => {
                      setVerticalLayoutMode('split_2');
                      setVerticalSplitRatio(50);
                      applyCustomVerticalLayout('split_2', 50, verticalGapPx, verticalPaddingPx);
                    }}
                    className={`flex flex-col items-center gap-1.5 p-2 rounded-lg border transition-colors ${
                      verticalLayoutMode === 'split_2'
                        ? 'bg-emerald-950/40 border-emerald-500/60 text-emerald-200'
                        : 'bg-[#080a0f] border-neutral-800 hover:border-neutral-700 text-slate-300'
                    }`}
                  >
                    <div className="w-7 h-11 rounded border border-current/50 flex flex-col gap-0.5 p-0.5">
                      <div className="flex-1 rounded-[1px] bg-current/25" />
                      <div className="flex-1 rounded-[1px] bg-current/25" />
                    </div>
                    <span className="text-[10px] font-medium whitespace-nowrap">Cima + Baixo</span>
                  </button>

                  {/* 3 Stacked Bands */}
                  <button
                    type="button"
                    onClick={() => {
                      setVerticalLayoutMode('split_3');
                      applyCustomVerticalLayout('split_3', verticalSplitRatio, verticalGapPx, verticalPaddingPx);
                    }}
                    className={`flex flex-col items-center gap-1.5 p-2 rounded-lg border transition-colors ${
                      verticalLayoutMode === 'split_3'
                        ? 'bg-emerald-950/40 border-emerald-500/60 text-emerald-200'
                        : 'bg-[#080a0f] border-neutral-800 hover:border-neutral-700 text-slate-300'
                    }`}
                  >
                    <div className="w-7 h-11 rounded border border-current/50 flex flex-col gap-0.5 p-0.5">
                      <div className="flex-1 rounded-[1px] bg-current/25" />
                      <div className="flex-1 rounded-[1px] bg-current/25" />
                      <div className="flex-1 rounded-[1px] bg-current/25" />
                    </div>
                    <span className="text-[10px] font-medium whitespace-nowrap">3 Faixas</span>
                  </button>

                  {/* PiP */}
                  <button
                    type="button"
                    onClick={() => {
                      setVerticalLayoutMode('pip');
                      applyCustomVerticalLayout('pip', verticalSplitRatio, verticalGapPx, verticalPaddingPx);
                    }}
                    className={`flex flex-col items-center gap-1.5 p-2 rounded-lg border transition-colors ${
                      verticalLayoutMode === 'pip'
                        ? 'bg-emerald-950/40 border-emerald-500/60 text-emerald-200'
                        : 'bg-[#080a0f] border-neutral-800 hover:border-neutral-700 text-slate-300'
                    }`}
                  >
                    <div className="w-7 h-11 rounded border border-current/50 bg-current/10 relative">
                      <div className="w-3 h-4 rounded-[1px] bg-current/55 absolute right-0.5 bottom-0.5 border border-[#080a0f]" />
                    </div>
                    <span className="text-[10px] font-medium whitespace-nowrap">Fundo + PiP</span>
                  </button>
                </div>
              </div>

              {/* 2. Interactive Slots for the Chosen Layout (Add/Assign directly to each quad) */}
              <div className="bg-[#080a0f] border border-neutral-800/90 rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    2. Fontes por Quadro do Layout ({layoutSlots.length})
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {verticalBus.toUpperCase()} · {verticalTargetScene?.name || 'Cena'}
                  </span>
                </div>

                <div className="space-y-2">
                  {layoutSlots.map((slot, slotIdx) => {
                    const occupant = slotOccupants[slotIdx];
                    const isMedia =
                      occupant &&
                      (occupant.type === 'image' ||
                        occupant.type === 'media_video' ||
                        occupant.type === 'video_playlist' ||
                        occupant.type === 'camera' ||
                        occupant.type === 'screen' ||
                        occupant.type === 'window');

                    return (
                      <div
                        key={slot.index}
                        className={`rounded-lg border px-2.5 py-2 space-y-1.5 ${
                          occupant
                            ? 'bg-[#0e131d] border-neutral-800'
                            : 'bg-[#0b0e14] border-dashed border-neutral-700/80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                occupant ? 'bg-emerald-400' : 'bg-slate-600'
                              }`}
                            />
                            <span className="font-semibold text-slate-200 truncate">
                              {slot.label}
                            </span>
                            <span className="font-mono text-[10px] text-slate-500 shrink-0">
                              {slot.w}×{slot.h}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {isMedia && occupant && onUpdateBusMediaConfig && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextFit =
                                    (occupant.mediaConfig?.aspectFit ?? 'contain') === 'fill'
                                      ? 'contain'
                                      : 'fill';
                                  onUpdateBusMediaConfig(occupant.id, verticalBus, {
                                    aspectFit: nextFit,
                                  });
                                }}
                                className={`px-1.5 py-0.5 rounded border text-[10px] font-medium transition-colors ${
                                  (occupant.mediaConfig?.aspectFit ?? 'contain') === 'fill'
                                    ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300'
                                    : 'bg-[#151b26] border-neutral-700/80 text-slate-300 hover:bg-neutral-800'
                                }`}
                                title="Alternar entre Inteira (Contain) ou Cobrir (Cover)"
                              >
                                {(occupant.mediaConfig?.aspectFit ?? 'contain') === 'fill'
                                  ? 'Cobrir'
                                  : 'Inteira'}
                              </button>
                            )}
                            {onOpenAddSourceForVerticalSlot && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenAddSourceForVerticalSlot(
                                    verticalBus,
                                    slot.rect,
                                    slot.label,
                                    slot.preset
                                  )
                                }
                                className="flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-950/70 hover:bg-emerald-900/80 border border-emerald-500/40 text-emerald-200 text-[10px] font-semibold transition-colors whitespace-nowrap"
                                title={`Adicionar nova imagem, câmera ou vídeo direto para ${slot.label}`}
                              >
                                <Plus className="w-3 h-3" />
                                <span>Nova Fonte</span>
                              </button>
                            )}
                          </div>
                        </div>

                        <select
                          value={occupant?.id || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (!val) return;
                            if (val.startsWith('clone:')) {
                              const [, fromSceneId, srcId] = val.split('::');
                              if (fromSceneId && srcId && onCloneSourceToVerticalSlot) {
                                onCloneSourceToVerticalSlot(
                                  srcId,
                                  fromSceneId,
                                  verticalBus,
                                  slot.rect
                                );
                              }
                              return;
                            }
                            const chosen = unlockedVisuals.find((s) => s.id === val);
                            if (!chosen) return;
                            const scKey = verticalTargetScene?.id || 'default';
                            setVerticalSlotOverrides((prev) => ({
                              ...prev,
                              [scKey]: {
                                ...(prev[scKey] || {}),
                                [slot.index]: chosen.id,
                              },
                            }));
                            applyVerticalTransform(chosen.id, slot.rect);
                            selectVerticalSource(chosen.id);
                          }}
                          className="w-full h-7 px-2 rounded bg-[#080a0f] border border-neutral-800 text-[11px] text-slate-200 focus:outline-none focus:border-neutral-600"
                        >
                          <option value="">
                            {occupant
                              ? occupant.name
                              : '— Selecione uma fonte ou clique em + Nova Fonte —'}
                          </option>
                          {unlockedVisuals.length > 0 && (
                            <optgroup label={`Fontes em ${verticalTargetScene?.name || 'Cena Atual'}`}>
                              {unlockedVisuals.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {otherSceneSources.length > 0 && onCloneSourceToVerticalSlot && (
                            <optgroup label="Importar de outras cenas">
                              {otherSceneSources.map((item) => (
                                <option
                                  key={`${item.sceneId}-${item.source.id}`}
                                  value={`clone::${item.sceneId}::${item.source.id}`}
                                >
                                  {item.source.name} ({item.sceneName})
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 3. Customization Sliders (Ratio, Gap, Padding) */}
              <div className="bg-[#080a0f] border border-neutral-800/90 rounded-lg p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Personalização da Grade
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setVerticalSplitRatio(50);
                      setVerticalGapPx(0);
                      setVerticalPaddingPx(0);
                      applyCustomVerticalLayout(verticalLayoutMode, 50, 0, 0);
                    }}
                    className="text-[10px] text-slate-400 hover:text-slate-200 flex items-center gap-1"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    <span>Zerar grade</span>
                  </button>
                </div>

                {/* Split Ratio Slider */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300">
                      {verticalLayoutMode === 'pip'
                        ? 'Tamanho da janela PiP'
                        : 'Proporção Cima / Baixo'}
                    </span>
                    <span className="font-mono text-emerald-300 tabular-nums">
                      {verticalLayoutMode === 'pip'
                        ? `${Math.round((verticalSplitRatio / 50) * 100)}%`
                        : `${verticalSplitRatio}% / ${100 - verticalSplitRatio}%`}
                    </span>
                  </div>
                  <RangeSlider
                    min={20}
                    max={80}
                    step={1}
                    value={verticalSplitRatio}
                    onChange={(e) => {
                      const next = parseInt(e.target.value, 10);
                      setVerticalSplitRatio(next);
                      const modeToUse =
                        verticalLayoutMode === 'full' ? 'split_2' : verticalLayoutMode;
                      if (verticalLayoutMode === 'full') setVerticalLayoutMode('split_2');
                      applyCustomVerticalLayout(modeToUse, next, verticalGapPx, verticalPaddingPx);
                    }}
                    onReset={() => {
                      setVerticalSplitRatio(50);
                      applyCustomVerticalLayout(
                        verticalLayoutMode === 'full' ? 'split_2' : verticalLayoutMode,
                        50,
                        verticalGapPx,
                        verticalPaddingPx
                      );
                    }}
                    className="w-full cursor-pointer"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 pt-0.5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300">Espaçamento</span>
                      <span className="font-mono text-slate-300 tabular-nums">
                        {verticalGapPx} px
                      </span>
                    </div>
                    <RangeSlider
                      min={0}
                      max={64}
                      step={2}
                      value={verticalGapPx}
                      onChange={(e) => {
                        const next = parseInt(e.target.value, 10);
                        setVerticalGapPx(next);
                        applyCustomVerticalLayout(
                          verticalLayoutMode,
                          verticalSplitRatio,
                          next,
                          verticalPaddingPx
                        );
                      }}
                      onReset={() => {
                        setVerticalGapPx(0);
                        applyCustomVerticalLayout(
                          verticalLayoutMode,
                          verticalSplitRatio,
                          0,
                          verticalPaddingPx
                        );
                      }}
                      className="w-full cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300">Margem Externa</span>
                      <span className="font-mono text-slate-300 tabular-nums">
                        {verticalPaddingPx} px
                      </span>
                    </div>
                    <RangeSlider
                      min={0}
                      max={64}
                      step={2}
                      value={verticalPaddingPx}
                      onChange={(e) => {
                        const next = parseInt(e.target.value, 10);
                        setVerticalPaddingPx(next);
                        applyCustomVerticalLayout(
                          verticalLayoutMode,
                          verticalSplitRatio,
                          verticalGapPx,
                          next
                        );
                      }}
                      onReset={() => {
                        setVerticalPaddingPx(0);
                        applyCustomVerticalLayout(
                          verticalLayoutMode,
                          verticalSplitRatio,
                          verticalGapPx,
                          0
                        );
                      }}
                      className="w-full cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              {/* 4. All Vertical Scene Layers + Free Extra Layer Button */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Camadas na Tela Vertical ({visualSources.length})
                  </span>
                  {onOpenAddSourceForVerticalSlot && (
                    <button
                      type="button"
                      onClick={() => {
                        if (firstEmptySlotIdx >= 0) {
                          const targetSlot = layoutSlots[firstEmptySlotIdx];
                          onOpenAddSourceForVerticalSlot(
                            verticalBus,
                            targetSlot.rect,
                            targetSlot.label,
                            targetSlot.preset
                          );
                        } else {
                          onOpenAddSourceForVerticalSlot(
                            verticalBus,
                            {
                              x: 90,
                              y: 480,
                              width: 900,
                              height: 960,
                              scaleX: 1,
                              scaleY: 1,
                              rotation: 0,
                              alignment: 'top_left',
                              boundsType: 'none',
                              visible: true,
                            },
                            'Nova Camada Livre (9:16)',
                            'custom'
                          );
                        }
                      }}
                      className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#151b26] hover:bg-neutral-800 border border-neutral-700/80 text-[11px] text-emerald-300 font-medium transition-colors"
                      title="Adicionar nova fonte ou camada extra na tela vertical 9:16"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Adicionar Fonte</span>
                    </button>
                  )}
                </div>

                {visualSources.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-neutral-800 bg-[#080a0f] px-3 py-4 text-center text-slate-500">
                    Nenhuma fonte visual nesta cena ({verticalBus.toUpperCase()}). Use "+ Nova Fonte" acima para adicionar.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-[160px] overflow-y-auto pr-0.5">
                    {visualSources.map((src) => {
                      const vt = src.verticalTransform;
                      const isSel = activeLayer?.id === src.id;
                      const isMedia =
                        src.type === 'image' ||
                        src.type === 'media_video' ||
                        src.type === 'video_playlist';

                      return (
                        <div
                          key={src.id}
                          onClick={() => selectVerticalSource(src.id)}
                          className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            isSel
                              ? 'bg-[#131924] border-emerald-500/50'
                              : 'bg-[#080a0f] border-neutral-800/90 hover:border-neutral-700'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            {onToggleBusFormatVisibility && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleBusFormatVisibility(src.id, verticalBus, 'vertical');
                                }}
                                className="p-1 rounded hover:bg-neutral-800 text-slate-400 hover:text-slate-200 shrink-0"
                                title={vt.visible ? 'Ocultar no 9:16' : 'Mostrar no 9:16'}
                              >
                                {vt.visible ? (
                                  <Eye className="w-3.5 h-3.5 text-emerald-400" />
                                ) : (
                                  <EyeOff className="w-3.5 h-3.5 text-slate-600" />
                                )}
                              </button>
                            )}
                            {onToggleBusFormatLock && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleBusFormatLock(src.id, verticalBus, 'vertical');
                                }}
                                className="p-1 rounded hover:bg-neutral-800 text-slate-400 hover:text-slate-200 shrink-0"
                                title={vt.locked ? 'Desbloquear no 9:16' : 'Bloquear no 9:16'}
                              >
                                {vt.locked ? (
                                  <Lock className="w-3 h-3 text-amber-400" />
                                ) : (
                                  <Unlock className="w-3 h-3 text-slate-500" />
                                )}
                              </button>
                            )}
                            <span className="truncate font-medium text-slate-200">
                              {src.name}
                            </span>
                          </div>

                          <div
                            className="flex items-center gap-1 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              disabled={vt.locked}
                              onClick={() => handleApplyVerticalRegion(src, 'top_half')}
                              className="p-1 rounded bg-[#151b26] hover:bg-neutral-800 border border-neutral-700/80 text-slate-200 disabled:opacity-35"
                              title="Colocar Por Cima (Metade Superior)"
                            >
                              <PanelTop className="w-3.5 h-3.5 text-emerald-400" />
                            </button>
                            <button
                              type="button"
                              disabled={vt.locked}
                              onClick={() => handleApplyVerticalRegion(src, 'bottom_half')}
                              className="p-1 rounded bg-[#151b26] hover:bg-neutral-800 border border-neutral-700/80 text-slate-200 disabled:opacity-35"
                              title="Colocar Por Baixo (Metade Inferior)"
                            >
                              <PanelBottom className="w-3.5 h-3.5 text-emerald-400" />
                            </button>
                            <button
                              type="button"
                              disabled={vt.locked}
                              onClick={() => handleApplyVerticalRegion(src, 'full')}
                              className="p-1 rounded bg-[#151b26] hover:bg-neutral-800 border border-neutral-700/80 text-slate-300 hover:text-white disabled:opacity-35"
                              title="Tela Cheia 9:16"
                            >
                              <Maximize2 className="w-3 h-3" />
                            </button>
                            {isMedia && onUpdateBusMediaConfig && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextFit =
                                    (src.mediaConfig?.aspectFit ?? 'contain') === 'fill'
                                      ? 'contain'
                                      : 'fill';
                                  onUpdateBusMediaConfig(src.id, verticalBus, {
                                    aspectFit: nextFit,
                                  });
                                }}
                                className={`px-1.5 py-0.5 rounded border text-[10px] font-medium transition-colors ${
                                  (src.mediaConfig?.aspectFit ?? 'contain') === 'fill'
                                    ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300'
                                    : 'bg-[#151b26] border-neutral-700/80 text-slate-300 hover:bg-neutral-800'
                                }`}
                                title="Alternar enquadramento: Inteira (Contain) vs Cobrir (Cover)"
                              >
                                {(src.mediaConfig?.aspectFit ?? 'contain') === 'fill'
                                  ? 'Cobrir'
                                  : 'Inteira'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 4. Fine Custom Position / Size of Selected Layer */}
              {activeLayer && (
                <div className="bg-[#080a0f] border border-neutral-800/90 rounded-lg p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-300 truncate">
                      Ajuste Personalizado · {activeLayer.name}
                    </span>
                    {onOpenTransform && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenTransform(activeLayer.id, 'vertical', verticalBus);
                          setIsVerticalLayoutModalOpen(false);
                        }}
                        className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#151b26] hover:bg-neutral-800 border border-neutral-700/80 text-[10px] text-slate-200 shrink-0"
                      >
                        <Sliders className="w-3 h-3 text-emerald-400" />
                        <span>Transformação Completa...</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 text-[11px]">
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-slate-500 font-mono">X (px)</span>
                      <input
                        type="number"
                        disabled={activeLayer.verticalTransform.locked}
                        value={Math.round(activeLayer.verticalTransform.x)}
                        onChange={(e) =>
                          applyVerticalTransform(activeLayer.id, {
                            x: Number(e.target.value) || 0,
                          })
                        }
                        className="w-full h-7 px-2 rounded bg-[#0e1219] border border-neutral-800 text-slate-100 font-mono tabular-nums focus:outline-none focus:border-neutral-600 disabled:opacity-40"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-slate-500 font-mono">Y (px)</span>
                      <input
                        type="number"
                        disabled={activeLayer.verticalTransform.locked}
                        value={Math.round(activeLayer.verticalTransform.y)}
                        onChange={(e) =>
                          applyVerticalTransform(activeLayer.id, {
                            y: Number(e.target.value) || 0,
                          })
                        }
                        className="w-full h-7 px-2 rounded bg-[#0e1219] border border-neutral-800 text-slate-100 font-mono tabular-nums focus:outline-none focus:border-neutral-600 disabled:opacity-40"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-slate-500 font-mono">Larg (px)</span>
                      <input
                        type="number"
                        min={24}
                        disabled={activeLayer.verticalTransform.locked}
                        value={Math.round(
                          activeLayer.verticalTransform.width *
                            activeLayer.verticalTransform.scaleX
                        )}
                        onChange={(e) => {
                          const targetW = Math.max(24, Number(e.target.value) || 24);
                          applyVerticalTransform(activeLayer.id, {
                            width: targetW,
                            scaleX: 1,
                          });
                        }}
                        className="w-full h-7 px-2 rounded bg-[#0e1219] border border-neutral-800 text-slate-100 font-mono tabular-nums focus:outline-none focus:border-neutral-600 disabled:opacity-40"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-slate-500 font-mono">Alt (px)</span>
                      <input
                        type="number"
                        min={24}
                        disabled={activeLayer.verticalTransform.locked}
                        value={Math.round(
                          activeLayer.verticalTransform.height *
                            activeLayer.verticalTransform.scaleY
                        )}
                        onChange={(e) => {
                          const targetH = Math.max(24, Number(e.target.value) || 24);
                          applyVerticalTransform(activeLayer.id, {
                            height: targetH,
                            scaleY: 1,
                          });
                        }}
                        className="w-full h-7 px-2 rounded bg-[#0e1219] border border-neutral-800 text-slate-100 font-mono tabular-nums focus:outline-none focus:border-neutral-600 disabled:opacity-40"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Visual Transitions Gallery Modal */}
      {isGalleryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-5xl h-[85vh] max-h-[850px] shadow-2xl flex flex-col">
            <TransitionGallery
              currentConfig={transitionConfig}
              onUpdateConfig={(newCfg) => {
                onUpdateTransitionConfig(newCfg);
              }}
              onTriggerTransition={() => {
                onTransitionAuto();
              }}
              onOpenStingerCustomizer={() => {
                setGalleryOpen(false);
                setIsStingerSetupOpen(true);
              }}
              onClose={() => setGalleryOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Dedicated Stinger Transition Customizer Modal */}
      {isStingerSetupOpen && (
        <StingerSetupModal
          currentConfig={transitionConfig}
          onUpdateConfig={(newCfg) => {
            onUpdateTransitionConfig(newCfg);
          }}
          onTriggerTransition={() => {
            onTransitionAuto();
          }}
          onClose={() => setIsStingerSetupOpen(false)}
        />
      )}
    </div>
  );
};
