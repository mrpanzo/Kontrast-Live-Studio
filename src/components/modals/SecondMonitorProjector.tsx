/**
 * SecondMonitorProjector Component - Kontrast Live Studio
 * Projects Multiview, PGM, PVW, Vertical 9:16, or any individual Scene
 * into a movable external OS window (draggable across multiple monitors)
 * with full-screen support for every option and an in-app draggable fallback.
 */

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ExternalLink,
  Grid,
  GripHorizontal,
  Maximize2,
  Minimize2,
  Monitor,
  MonitorPlay,
  MoveRight,
  Radio,
  Smartphone,
  Tv,
  X,
} from 'lucide-react';
import { StudioScene } from '../../types';
import { broadcastCompositor } from '../../engine/compositor';

export type ProjectionTarget =
  | { kind: 'multiview' }
  | { kind: 'pgm' }
  | { kind: 'pvw' }
  | { kind: 'vertical' }
  | { kind: 'scene'; sceneId: string };

export interface ProjectionOpenOptions {
  fullscreen?: boolean;
  screenId?: string;
}

export interface SecondMonitorProjectorHandle {
  openWindowSync: (opts?: ProjectionOpenOptions) => void;
  toggleFullscreenSync: (screenId?: string) => void;
  focusWindowSync: () => void;
  closeWindowSync: () => void;
}

interface ExternalScreenInfo {
  id: string;
  label: string;
  isPrimary: boolean;
  left: number;
  top: number;
  width: number;
  height: number;
  rawScreen: unknown;
}

interface SecondMonitorProjectorProps {
  target: ProjectionTarget | null;
  onChangeTarget: (next: ProjectionTarget) => void;
  onClose: () => void;
  scenes: StudioScene[];
  activeSceneId: string;
  previewSceneId: string;
  horizontalCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  previewCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  verticalCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  fps?: number;
}

const POPUP_WINDOW_NAME = 'smix_projector_window';

function cloneStylesToPopup(srcDoc: Document, dstDoc: Document) {
  dstDoc.head.innerHTML = '';

  const baseEl = dstDoc.createElement('base');
  baseEl.href = window.location.href;
  dstDoc.head.appendChild(baseEl);

  const fallbackStyle = dstDoc.createElement('style');
  fallbackStyle.setAttribute('data-smix-projector-base', 'true');
  fallbackStyle.textContent = `
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: #05070b;
      color: #e2e8f0;
      overflow: hidden;
      font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    #smix-projector-portal {
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      background: #05070b;
    }
  `;
  dstDoc.head.appendChild(fallbackStyle);

  const nodes = srcDoc.querySelectorAll('style, link[rel="stylesheet"]');
  nodes.forEach((node) => {
    try {
      if (node.tagName === 'STYLE') {
        const clone = dstDoc.createElement('style');
        clone.textContent = node.textContent;
        dstDoc.head.appendChild(clone);
      } else if (node.tagName === 'LINK') {
        const rawHref = (node as HTMLLinkElement).getAttribute('href');
        if (!rawHref) return;
        const absHref = new URL(rawHref, window.location.href).href;
        const clone = dstDoc.createElement('link');
        clone.rel = 'stylesheet';
        clone.href = absHref;
        dstDoc.head.appendChild(clone);
      }
    } catch {
      // Ignore cross-origin or malformed style nodes
    }
  });
}

export const SecondMonitorProjector = forwardRef<
  SecondMonitorProjectorHandle,
  SecondMonitorProjectorProps
>(
  (
    {
      target,
      onChangeTarget,
      onClose,
      scenes,
      activeSceneId,
      previewSceneId,
      horizontalCanvasRef,
      previewCanvasRef,
      verticalCanvasRef,
      fps = 60,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const outputCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const scratchCanvasRef = useRef<HTMLCanvasElement | null>(null);

    const externalWinRef = useRef<Window | null>(null);
    const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);
    const [windowMode, setWindowMode] = useState<'external' | 'in-app'>('in-app');

    const [isFullscreen, setIsFullscreen] = useState(false);
    const [pendingFullscreenHint, setPendingFullscreenHint] = useState(false);
    const [hudVisibleInFs, setHudVisibleInFs] = useState(true);
    const [screens, setScreens] = useState<ExternalScreenInfo[]>([]);
    const [selectedScreenId, setSelectedScreenId] = useState<string>('');
    const [screenNotice, setScreenNotice] = useState<string | null>(null);

    // Draggable / Resizable state for in-app fallback window
    const [inAppRect, setInAppRect] = useState<{
      x: number;
      y: number;
      w: number;
      h: number;
    }>(() => ({
      x: 48,
      y: 44,
      w: typeof window !== 'undefined' ? Math.max(640, Math.round(window.innerWidth * 0.82)) : 960,
      h: typeof window !== 'undefined' ? Math.max(400, Math.round(window.innerHeight * 0.78)) : 560,
    }));

    const fsAutoHideTimerRef = useRef<number | null>(null);

    const getTargetWindow = useCallback((): Window => {
      if (externalWinRef.current && !externalWinRef.current.closed) {
        return externalWinRef.current;
      }
      return window;
    }, []);

    const getTargetDocument = useCallback((): Document => {
      return getTargetWindow().document;
    }, [getTargetWindow]);

    // Detect connected monitors via Window Management API
    const refreshScreens = useCallback(
      async (winOverride?: Window): Promise<ExternalScreenInfo[]> => {
        const hostWin = (winOverride || getTargetWindow()) as unknown as {
          getScreenDetails?: () => Promise<{
            screens: Array<{
              label?: string;
              isPrimary?: boolean;
              availLeft?: number;
              availTop?: number;
              left?: number;
              top?: number;
              availWidth?: number;
              availHeight?: number;
              width: number;
              height: number;
            }>;
          }>;
        };
        const fallbackWin = window as unknown as typeof hostWin;
        const getter = hostWin.getScreenDetails || fallbackWin.getScreenDetails;
        if (!getter) return [];

        try {
          const details = await getter.call(hostWin.getScreenDetails ? hostWin : fallbackWin);
          const mapped: ExternalScreenInfo[] = details.screens.map((s, idx) => ({
            id: `scr_${idx}`,
            label:
              s.label ||
              (s.isPrimary ? `Monitor ${idx + 1} (Principal)` : `Monitor ${idx + 1} (Externo)`),
            isPrimary: Boolean(s.isPrimary),
            left: s.availLeft ?? s.left ?? 0,
            top: s.availTop ?? s.top ?? 0,
            width: s.availWidth ?? s.width,
            height: s.availHeight ?? s.height,
            rawScreen: s,
          }));
          setScreens(mapped);
          const secondary = mapped.find((s) => !s.isPrimary) || mapped[0];
          if (secondary) {
            setSelectedScreenId((prev) => prev || secondary.id);
          }
          return mapped;
        } catch {
          return [];
        }
      },
      [getTargetWindow]
    );

    const requestFullscreenOnElement = useCallback(
      async (
        el: HTMLElement | null,
        targetWin: Window,
        explicitScreenId?: string
      ): Promise<boolean> => {
        if (!el) return false;
        const doc = targetWin.document;

        if (doc.fullscreenElement) {
          try {
            await doc.exitFullscreen();
          } catch {
            // Ignore
          }
          return true;
        }

        const scrId = explicitScreenId || selectedScreenId;
        let chosenScreen = screens.find((s) => s.id === scrId) || null;
        if (!chosenScreen && (targetWin as unknown as { getScreenDetails?: unknown }).getScreenDetails) {
          const detected = await refreshScreens(targetWin);
          chosenScreen =
            detected.find((s) => s.id === scrId) ||
            detected.find((s) => !s.isPrimary) ||
            detected[0] ||
            null;
        }

        try {
          const reqFs = el.requestFullscreen as (opts?: { screen?: unknown }) => Promise<void>;
          if (chosenScreen?.rawScreen && targetWin === window) {
            await reqFs.call(el, { screen: chosenScreen.rawScreen });
          } else if (chosenScreen?.rawScreen && explicitScreenId) {
            await reqFs.call(el, { screen: chosenScreen.rawScreen });
          } else {
            await reqFs.call(el);
          }
          setPendingFullscreenHint(false);
          return true;
        } catch {
          try {
            await el.requestFullscreen();
            setPendingFullscreenHint(false);
            return true;
          } catch {
            return false;
          }
        }
      },
      [refreshScreens, screens, selectedScreenId]
    );

    const moveExternalWindowToScreen = useCallback(
      async (screenId?: string) => {
        const ext = externalWinRef.current;
        if (!ext || ext.closed) return;
        let list = screens;
        if (list.length === 0) {
          list = await refreshScreens(ext);
        }
        const scr =
          list.find((s) => s.id === (screenId || selectedScreenId)) ||
          list.find((s) => !s.isPrimary) ||
          list[0];
        if (!scr) {
          setScreenNotice(
            'Arraste esta janela pela barra superior do sistema até o 2º monitor.'
          );
          return;
        }

        try {
          if (ext.document.fullscreenElement) {
            await ext.document.exitFullscreen();
          }
          const w = Math.min(1280, Math.max(760, Math.round(scr.width * 0.8)));
          const h = Math.min(760, Math.max(460, Math.round(scr.height * 0.8)));
          const left = Math.round(scr.left + (scr.width - w) / 2);
          const top = Math.round(scr.top + (scr.height - h) / 2);
          ext.moveTo(left, top);
          ext.resizeTo(w, h);
          ext.focus();
          setScreenNotice(`Janela movida para ${scr.label}.`);
        } catch {
          setScreenNotice(
            'Arraste esta janela pela barra superior do sistema para o monitor desejado.'
          );
        }
      },
      [refreshScreens, screens, selectedScreenId]
    );

    const cleanupExternalWindow = useCallback((closePopup: boolean) => {
      const ext = externalWinRef.current;
      if (closePopup && ext && !ext.closed) {
        try {
          ext.close();
        } catch {
          // Ignore
        }
      }
      externalWinRef.current = null;
      setPortalHost(null);
      setWindowMode('in-app');
      setPendingFullscreenHint(false);
    }, []);

    // Open or focus movable OS popup window synchronously inside click gesture
    const openWindowSync = useCallback(
      (opts?: ProjectionOpenOptions) => {
        setPendingFullscreenHint(false);
        const existing = externalWinRef.current;
        if (existing && !existing.closed) {
          try {
            existing.focus();
          } catch {
            // Ignore
          }
          const existingPortal = existing.document.getElementById('smix-projector-portal');
          if (existingPortal) {
            setPortalHost(existingPortal);
            setWindowMode('external');
          }
          if (opts?.fullscreen) {
            const targetEl = existingPortal || existing.document.documentElement;
            void requestFullscreenOnElement(targetEl, existing, opts.screenId).then((ok) => {
              if (!ok) setPendingFullscreenHint(true);
            });
          }
          return;
        }

        // Compute initial placement (prefer secondary monitor if already known)
        const targetScreen =
          screens.find((s) => s.id === opts?.screenId) ||
          screens.find((s) => !s.isPrimary) ||
          screens[0] ||
          null;

        const w = 1040;
        const h = 620;
        const left = targetScreen
          ? Math.round(targetScreen.left + Math.max(20, (targetScreen.width - w) / 2))
          : Math.max(40, Math.round((window.screen.availWidth - w) / 2 + (window.screenX || 0)));
        const top = targetScreen
          ? Math.round(targetScreen.top + Math.max(20, (targetScreen.height - h) / 2))
          : Math.max(40, Math.round((window.screen.availHeight - h) / 2 + (window.screenY || 0)));

        const features = [
          'popup=yes',
          `width=${w}`,
          `height=${h}`,
          `left=${left}`,
          `top=${top}`,
          'menubar=no',
          'toolbar=no',
          'location=no',
          'status=no',
          'resizable=yes',
          'scrollbars=no',
        ].join(',');

        let popup: Window | null = null;
        try {
          popup = window.open('', POPUP_WINDOW_NAME, features);
        } catch {
          popup = null;
        }

        if (!popup || popup.closed) {
          // Popup blocked (e.g., strict sandboxed iframe or browser blocker): use draggable in-app window
          externalWinRef.current = null;
          setPortalHost(null);
          setWindowMode('in-app');
          setScreenNotice(
            'Janela destacada bloqueada pelo navegador/iframe — use esta janela móvel ou "Tela Cheia".'
          );
          if (opts?.fullscreen) {
            window.requestAnimationFrame(() => {
              void requestFullscreenOnElement(containerRef.current, window, opts.screenId).then(
                (ok) => {
                  if (!ok) setPendingFullscreenHint(true);
                }
              );
            });
          }
          return;
        }

        externalWinRef.current = popup;
        try {
          popup.document.title = 'Kontrast Live Studio — Projetor (Arrastável / 2º Monitor)';
          cloneStylesToPopup(document, popup.document);

          popup.document.body.innerHTML = '';
          const mount = popup.document.createElement('div');
          mount.id = 'smix-projector-portal';
          popup.document.body.appendChild(mount);

          setPortalHost(mount);
          setWindowMode('external');

          popup.focus();

          if (opts?.fullscreen) {
            void requestFullscreenOnElement(mount, popup, opts.screenId).then((ok) => {
              if (!ok) setPendingFullscreenHint(true);
            });
          }
        } catch {
          cleanupExternalWindow(true);
          setScreenNotice('Falha ao inicializar janela externa — usando janela móvel interna.');
        }
      },
      [cleanupExternalWindow, requestFullscreenOnElement, screens]
    );

    const handleToggleFullscreen = useCallback(
      async (explicitScreenId?: string) => {
        if (windowMode === 'external' && externalWinRef.current && !externalWinRef.current.closed) {
          const ext = externalWinRef.current;
          const el = portalHost || ext.document.documentElement;
          const ok = await requestFullscreenOnElement(el, ext, explicitScreenId);
          if (!ok) {
            setScreenNotice(
              'Clique na janela do projetor ou pressione [F] para ativar Tela Cheia.'
            );
            setPendingFullscreenHint(true);
          }
          return;
        }

        const ok = await requestFullscreenOnElement(containerRef.current, window, explicitScreenId);
        if (!ok) {
          setScreenNotice('Permita tela cheia no navegador ou tente abrir em nova aba.');
        }
      },
      [portalHost, requestFullscreenOnElement, windowMode]
    );

    useImperativeHandle(
      ref,
      () => ({
        openWindowSync,
        toggleFullscreenSync: (screenId?: string) => {
          void handleToggleFullscreen(screenId);
        },
        focusWindowSync: () => {
          if (externalWinRef.current && !externalWinRef.current.closed) {
            externalWinRef.current.focus();
          }
        },
        closeWindowSync: () => {
          cleanupExternalWindow(true);
        },
      }),
      [cleanupExternalWindow, handleToggleFullscreen, openWindowSync]
    );

    // Close external popup cleanly when target becomes null
    useEffect(() => {
      if (!target) {
        cleanupExternalWindow(true);
        setIsFullscreen(false);
      }
    }, [target, cleanupExternalWindow]);

    // Clean up popup on page unload or component unmount
    useEffect(() => {
      const handleParentUnload = () => {
        if (externalWinRef.current && !externalWinRef.current.closed) {
          try {
            externalWinRef.current.close();
          } catch {
            // Ignore
          }
        }
      };
      window.addEventListener('beforeunload', handleParentUnload);
      return () => {
        window.removeEventListener('beforeunload', handleParentUnload);
        handleParentUnload();
      };
    }, []);

    // Detect if user closed external popup via OS [X] button
    useEffect(() => {
      if (!target || windowMode !== 'external') return;
      const ext = externalWinRef.current;
      if (!ext) return;

      const onPopupUnload = () => {
        cleanupExternalWindow(false);
        onClose();
      };
      ext.addEventListener('beforeunload', onPopupUnload);

      const poll = window.setInterval(() => {
        if (!externalWinRef.current || externalWinRef.current.closed) {
          window.clearInterval(poll);
          cleanupExternalWindow(false);
          onClose();
        }
      }, 350);

      return () => {
        ext.removeEventListener('beforeunload', onPopupUnload);
        window.clearInterval(poll);
      };
    }, [target, windowMode, cleanupExternalWindow, onClose]);

    // Keep popup title synced with current target
    useEffect(() => {
      if (!target || windowMode !== 'external') return;
      const ext = externalWinRef.current;
      if (!ext || ext.closed) return;
      const label =
        target.kind === 'multiview'
          ? 'Multiview'
          : target.kind === 'pgm'
          ? 'PGM 16:9'
          : target.kind === 'pvw'
          ? 'PVW 16:9'
          : target.kind === 'vertical'
          ? 'Vertical 9:16'
          : scenes.find((s) => s.id === target.sceneId)?.name || 'Cena';
      ext.document.title = `${label} — Kontrast Projetor`;
    }, [target, windowMode, scenes]);

    // Sync fullscreen state & keyboard shortcuts on active document/window
    useEffect(() => {
      if (!target) return;
      const activeWin = getTargetWindow();
      const activeDoc = getTargetDocument();

      setIsFullscreen(Boolean(activeDoc.fullscreenElement));

      const onFsChange = () => {
        const active = Boolean(activeDoc.fullscreenElement);
        setIsFullscreen(active);
        if (active) {
          setPendingFullscreenHint(false);
          setHudVisibleInFs(true);
          if (fsAutoHideTimerRef.current) window.clearTimeout(fsAutoHideTimerRef.current);
          fsAutoHideTimerRef.current = window.setTimeout(() => setHudVisibleInFs(false), 2400);
        } else {
          setHudVisibleInFs(true);
        }
      };

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'f' || e.key === 'F' || e.key === 'F11') {
          e.preventDefault();
          void handleToggleFullscreen();
        } else if (e.key === 'Escape' && !activeDoc.fullscreenElement) {
          if (windowMode === 'external') cleanupExternalWindow(true);
          onClose();
        } else if (e.key === '1') {
          onChangeTarget({ kind: 'multiview' });
        } else if (e.key === '2') {
          onChangeTarget({ kind: 'pgm' });
        } else if (e.key === '3') {
          onChangeTarget({ kind: 'pvw' });
        } else if (e.key === '4') {
          onChangeTarget({ kind: 'vertical' });
        }
      };

      activeDoc.addEventListener('fullscreenchange', onFsChange);
      activeWin.addEventListener('keydown', onKeyDown);

      return () => {
        activeDoc.removeEventListener('fullscreenchange', onFsChange);
        activeWin.removeEventListener('keydown', onKeyDown);
        if (fsAutoHideTimerRef.current) {
          window.clearTimeout(fsAutoHideTimerRef.current);
          fsAutoHideTimerRef.current = null;
        }
      };
    }, [
      target,
      windowMode,
      getTargetWindow,
      getTargetDocument,
      handleToggleFullscreen,
      cleanupExternalWindow,
      onClose,
      onChangeTarget,
    ]);

    useEffect(() => {
      if (!screenNotice) return;
      const t = window.setTimeout(() => setScreenNotice(null), 4000);
      return () => window.clearTimeout(t);
    }, [screenNotice]);

    // Try silent screen enumeration if permission already granted
    useEffect(() => {
      if (!target) return;
      void refreshScreens();
    }, [target, refreshScreens]);

    const revealHudInFullscreen = useCallback(() => {
      if (!isFullscreen) return;
      setHudVisibleInFs(true);
      if (fsAutoHideTimerRef.current) window.clearTimeout(fsAutoHideTimerRef.current);
      fsAutoHideTimerRef.current = window.setTimeout(() => {
        setHudVisibleInFs(false);
      }, 2400);
    }, [isFullscreen]);

    // Real-time projection render loop (uses target window's RAF so 2nd monitor stays at full FPS)
    useEffect(() => {
      if (!target) return;
      const rafWin = getTargetWindow();
      let rafId = 0;
      let lastDraw = 0;
      const minInterval = target.kind === 'multiview' ? 1000 / 24 : 1000 / Math.max(30, fps);

      const ensureScratch = () => {
        if (!scratchCanvasRef.current) {
          scratchCanvasRef.current = document.createElement('canvas');
          scratchCanvasRef.current.width = 640;
          scratchCanvasRef.current.height = 360;
        }
        return scratchCanvasRef.current;
      };

      const drawFrame = (now: number) => {
        rafId = rafWin.requestAnimationFrame(drawFrame);
        if (now - lastDraw < minInterval) return;
        lastDraw = now;

        const out = outputCanvasRef.current;
        if (!out) return;
        const ctx = out.getContext('2d');
        if (!ctx) return;

        const targetW = target.kind === 'vertical' ? 1080 : 1920;
        const targetH = target.kind === 'vertical' ? 1920 : 1080;
        if (out.width !== targetW || out.height !== targetH) {
          out.width = targetW;
          out.height = targetH;
        }

        ctx.fillStyle = '#05070b';
        ctx.fillRect(0, 0, targetW, targetH);

        if (target.kind === 'pgm') {
          const src = horizontalCanvasRef.current;
          if (src && src.width > 0) ctx.drawImage(src, 0, 0, targetW, targetH);
          return;
        }

        if (target.kind === 'pvw') {
          const src = previewCanvasRef.current;
          if (src && src.width > 0) ctx.drawImage(src, 0, 0, targetW, targetH);
          return;
        }

        if (target.kind === 'vertical') {
          const src = verticalCanvasRef.current;
          if (src && src.width > 0) ctx.drawImage(src, 0, 0, targetW, targetH);
          return;
        }

        if (target.kind === 'scene') {
          const sc = scenes.find((s) => s.id === target.sceneId) || scenes[0];
          if (sc) {
            broadcastCompositor.renderSceneThumbnail(out, sc);
          }
          return;
        }

        // Multiview layout (1920x1080)
        const pad = 20;
        const topH = 540;
        const topTileW = Math.floor((targetW - pad * 3) / 2);
        const topTileH = topH - pad * 2;

        const drawMonitorCard = (
          x: number,
          y: number,
          w: number,
          h: number,
          label: string,
          borderColor: string,
          badgeBg: string,
          sourceCanvas: HTMLCanvasElement | null
        ) => {
          ctx.fillStyle = '#0b0e14';
          ctx.fillRect(x, y, w, h);

          if (sourceCanvas && sourceCanvas.width > 0) {
            const aspect = 16 / 9;
            let dw = w - 6;
            let dh = dw / aspect;
            if (dh > h - 6) {
              dh = h - 6;
              dw = dh * aspect;
            }
            const dx = x + (w - dw) / 2;
            const dy = y + (h - dh) / 2;
            ctx.drawImage(sourceCanvas, dx, dy, dw, dh);
          }

          ctx.strokeStyle = borderColor;
          ctx.lineWidth = 4;
          ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);

          ctx.fillStyle = 'rgba(8, 10, 15, 0.85)';
          ctx.fillRect(x + 6, y + h - 38, Math.min(w - 12, 340), 30);
          ctx.fillStyle = badgeBg;
          ctx.fillRect(x + 6, y + h - 38, 6, 30);
          ctx.fillStyle = '#f1f5f9';
          ctx.font = 'bold 16px "JetBrains Mono", monospace';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, x + 20, y + h - 23);
        };

        drawMonitorCard(
          pad,
          pad,
          topTileW,
          topTileH,
          'PREVIEW (PVW)',
          '#10b981',
          '#10b981',
          previewCanvasRef.current
        );

        drawMonitorCard(
          pad * 2 + topTileW,
          pad,
          topTileW,
          topTileH,
          'PROGRAMA (PGM · AO VIVO)',
          '#f43f5e',
          '#f43f5e',
          horizontalCanvasRef.current
        );

        const visibleScenes = scenes.slice(0, 8);
        const cols = Math.max(4, Math.min(4, visibleScenes.length));
        const rows = visibleScenes.length > 4 ? 2 : 1;
        const areaTop = topH;
        const areaH = targetH - areaTop - pad;
        const gap = 14;
        const tileW = Math.floor((targetW - pad * 2 - gap * (cols - 1)) / cols);
        const tileH = Math.floor((areaH - gap * (rows - 1)) / rows);
        const scratch = ensureScratch();

        visibleScenes.forEach((sc, idx) => {
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          const tx = pad + col * (tileW + gap);
          const ty = areaTop + row * (tileH + gap);

          const isPgm = sc.id === activeSceneId;
          const isPvw = sc.id === previewSceneId;
          const border = isPgm ? '#f43f5e' : isPvw ? '#10b981' : '#334155';
          const tag = isPgm ? 'PGM' : isPvw ? 'PVW' : `CENA ${idx + 1}`;

          broadcastCompositor.renderSceneThumbnail(scratch, sc);
          drawMonitorCard(
            tx,
            ty,
            tileW,
            tileH,
            `${tag} · ${sc.name}`,
            border,
            isPgm ? '#f43f5e' : isPvw ? '#10b981' : '#38bdf8',
            scratch
          );
        });
      };

      rafId = rafWin.requestAnimationFrame(drawFrame);
      return () => {
        try {
          rafWin.cancelAnimationFrame(rafId);
        } catch {
          // Ignore if popup already closed
        }
      };
    }, [
      target,
      windowMode,
      portalHost,
      scenes,
      activeSceneId,
      previewSceneId,
      horizontalCanvasRef,
      previewCanvasRef,
      verticalCanvasRef,
      fps,
      getTargetWindow,
    ]);

    // Pointer-drag & corner-resize handlers for in-app fallback window
    const startDragInApp = (e: React.PointerEvent<HTMLDivElement>) => {
      if (windowMode === 'external' || isFullscreen) return;
      if ((e.target as HTMLElement).closest('button, select, input')) return;
      e.preventDefault();
      const startX = e.clientX;
      const startY = e.clientY;
      const origX = inAppRect.x;
      const origY = inAppRect.y;

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        const maxX = Math.max(0, window.innerWidth - 240);
        const maxY = Math.max(0, window.innerHeight - 120);
        setInAppRect((prev) => ({
          ...prev,
          x: Math.max(-prev.w + 180, Math.min(maxX, origX + dx)),
          y: Math.max(0, Math.min(maxY, origY + dy)),
        }));
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    };

    const startResizeInApp = (e: React.PointerEvent<HTMLDivElement>) => {
      if (windowMode === 'external' || isFullscreen) return;
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const origW = inAppRect.w;
      const origH = inAppRect.h;

      const onMove = (ev: PointerEvent) => {
        setInAppRect((prev) => ({
          ...prev,
          w: Math.max(480, Math.min(window.innerWidth - 16, origW + (ev.clientX - startX))),
          h: Math.max(320, Math.min(window.innerHeight - 16, origH + (ev.clientY - startY))),
        }));
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    };

    if (!target) return null;

    const targetTitle =
      target.kind === 'multiview'
        ? 'Multiview (PVW + PGM + Cenas)'
        : target.kind === 'pgm'
        ? 'PGM (Programa 16:9)'
        : target.kind === 'pvw'
        ? 'PVW (Preview 16:9)'
        : target.kind === 'vertical'
        ? 'Vertical 9:16 (PGM)'
        : `Cena: ${scenes.find((s) => s.id === target.sceneId)?.name || 'Cena'}`;

    const showHud = !isFullscreen || hudVisibleInFs;

    const projectorBody = (
      <div
        ref={windowMode === 'external' ? undefined : containerRef}
        onMouseMove={revealHudInFullscreen}
        style={
          windowMode === 'external'
            ? undefined
            : isFullscreen
            ? { inset: 0 }
            : {
                left: `${inAppRect.x}px`,
                top: `${inAppRect.y}px`,
                width: `${inAppRect.w}px`,
                height: `${inAppRect.h}px`,
              }
        }
        className={
          windowMode === 'external'
            ? 'w-full h-full bg-[#05070b] flex flex-col overflow-hidden relative select-none'
            : `fixed z-50 bg-[#05070b] flex flex-col overflow-hidden border border-neutral-700/85 shadow-2xl select-none ${
                isFullscreen ? 'rounded-none border-0' : 'rounded-xl'
              }`
        }
      >
        {/* Top Control HUD (auto-hides in Fullscreen until pointer moves) */}
        <div
          onPointerDown={startDragInApp}
          className={`${
            isFullscreen
              ? `absolute top-0 left-0 right-0 z-20 transition-opacity duration-200 ${
                  showHud ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
                }`
              : 'shrink-0'
          } h-11 bg-[#0b0e14]/95 border-b border-neutral-800/90 px-3 flex items-center justify-between gap-2 ${
            windowMode === 'in-app' && !isFullscreen ? 'cursor-move' : ''
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {windowMode === 'in-app' && !isFullscreen && (
              <GripHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            )}
            <MonitorPlay className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="text-xs font-bold text-slate-100 truncate">
              {windowMode === 'external' ? 'Janela de Projeção:' : 'Projeção:'}
            </span>
            <span className="text-xs font-mono text-sky-300 truncate">{targetTitle}</span>
            {screenNotice && (
              <span className="hidden lg:inline text-[11px] text-amber-300 font-mono ml-2 truncate">
                {screenNotice}
              </span>
            )}
          </div>

          {/* Target Switcher + Multi-Monitor + Fullscreen Controls */}
          <div className="flex items-center gap-1.5 overflow-x-auto shrink-0">
            <button
              type="button"
              onClick={() => onChangeTarget({ kind: 'multiview' })}
              className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 border transition-colors ${
                target.kind === 'multiview'
                  ? 'bg-sky-500/20 border-sky-500 text-sky-300'
                  : 'bg-[#151b26] border-neutral-800 text-slate-300 hover:border-neutral-700'
              }`}
              title="Projetar Multiview (Tecla 1)"
            >
              <Grid className="w-3 h-3" />
              <span>Multiview</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeTarget({ kind: 'pgm' })}
              className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 border transition-colors ${
                target.kind === 'pgm'
                  ? 'bg-rose-950/70 border-rose-500 text-rose-200'
                  : 'bg-[#151b26] border-neutral-800 text-slate-300 hover:border-neutral-700'
              }`}
              title="Projetar PGM 16:9 (Tecla 2)"
            >
              <Radio className="w-3 h-3" />
              <span>PGM</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeTarget({ kind: 'pvw' })}
              className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 border transition-colors ${
                target.kind === 'pvw'
                  ? 'bg-emerald-950/70 border-emerald-500 text-emerald-200'
                  : 'bg-[#151b26] border-neutral-800 text-slate-300 hover:border-neutral-700'
              }`}
              title="Projetar PVW 16:9 (Tecla 3)"
            >
              <Tv className="w-3 h-3" />
              <span>PVW</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeTarget({ kind: 'vertical' })}
              className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 border transition-colors ${
                target.kind === 'vertical'
                  ? 'bg-sky-500/20 border-sky-500 text-sky-300'
                  : 'bg-[#151b26] border-neutral-800 text-slate-300 hover:border-neutral-700'
              }`}
              title="Projetar Vertical 9:16 (Tecla 4)"
            >
              <Smartphone className="w-3 h-3" />
              <span>9:16</span>
            </button>

            <select
              value={target.kind === 'scene' ? target.sceneId : ''}
              onChange={(e) => {
                if (e.target.value) {
                  onChangeTarget({ kind: 'scene', sceneId: e.target.value });
                }
              }}
              aria-label="Selecionar cena para projetar"
              className="bg-[#080a0f] border border-neutral-800 rounded px-2 py-1 text-[11px] text-slate-200 outline-none focus:border-sky-500"
            >
              <option value="" disabled>
                Projetar Cena...
              </option>
              {scenes.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  Cena: {sc.name}
                </option>
              ))}
            </select>

            {/* Monitor Picker / Detectar Monitores */}
            {screens.length > 1 ? (
              <div className="flex items-center gap-1">
                <select
                  value={selectedScreenId}
                  onChange={(e) => setSelectedScreenId(e.target.value)}
                  aria-label="Selecionar monitor de destino"
                  className="bg-[#080a0f] border border-neutral-800 rounded px-2 py-1 text-[11px] text-sky-300 font-mono outline-none focus:border-sky-500"
                >
                  {screens.map((scr) => (
                    <option key={scr.id} value={scr.id}>
                      {scr.label} ({scr.width}×{scr.height})
                    </option>
                  ))}
                </select>
                {windowMode === 'external' && !isFullscreen && (
                  <button
                    type="button"
                    onClick={() => void moveExternalWindowToScreen(selectedScreenId)}
                    className="px-2 py-1 rounded bg-[#151b26] hover:bg-neutral-800 border border-neutral-700 text-slate-200 text-[11px] font-medium flex items-center gap-1 transition-colors"
                    title="Mover esta janela para o monitor selecionado"
                  >
                    <MoveRight className="w-3 h-3 text-sky-400" />
                    <span>Mover</span>
                  </button>
                )}
              </div>
            ) : (
              typeof (window as unknown as { getScreenDetails?: unknown }).getScreenDetails ===
                'function' && (
                <button
                  type="button"
                  onClick={() => void refreshScreens()}
                  className="px-2 py-1 rounded bg-[#151b26] hover:bg-neutral-800 border border-neutral-800 text-slate-300 text-[11px] font-medium flex items-center gap-1 transition-colors"
                  title="Detectar monitores conectados ao PC"
                >
                  <Monitor className="w-3 h-3 text-sky-400" />
                  <span className="hidden xl:inline">Detectar Monitores</span>
                </button>
              )
            )}

            {/* Pop out to OS window if currently in-app */}
            {windowMode === 'in-app' && !isFullscreen && (
              <button
                type="button"
                onClick={() => openWindowSync()}
                className="px-2.5 py-1 rounded bg-[#151b26] hover:bg-neutral-800 border border-neutral-700 text-sky-300 text-[11px] font-semibold flex items-center gap-1 transition-colors"
                title="Abrir em janela separada para arrastar para outro monitor"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Janela Externa</span>
              </button>
            )}

            {/* Fullscreen Button (always available for ALL options) */}
            <button
              type="button"
              onClick={() => void handleToggleFullscreen()}
              className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 border border-sky-500 text-white text-[11px] font-semibold flex items-center gap-1 transition-colors"
              title="Alternar Tela Cheia (Tecla F ou duplo clique no vídeo)"
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-3 h-3" />
                  <span>Sair Tela Cheia</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3 h-3" />
                  <span>Tela Cheia</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                cleanupExternalWindow(true);
                onClose();
              }}
              className="p-1.5 rounded bg-[#151b26] hover:bg-rose-600 border border-neutral-700 hover:border-rose-500 text-slate-300 hover:text-white transition-colors"
              title="Fechar projeção (ESC)"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Live Output Surface */}
        <div
          onDoubleClick={() => void handleToggleFullscreen()}
          className="flex-1 min-h-0 bg-black flex items-center justify-center p-0 relative"
          title="Duplo clique ou tecla F para Tela Cheia"
        >
          <canvas
            ref={outputCanvasRef}
            width={1920}
            height={1080}
            className="max-w-full max-h-full w-auto h-auto object-contain"
          />

          {/* Center click-to-fullscreen banner if browser blocked auto-fullscreen across windows */}
          {pendingFullscreenHint && !isFullscreen && (
            <button
              type="button"
              onClick={() => void handleToggleFullscreen()}
              className="absolute inset-0 m-auto w-fit h-fit px-5 py-3 rounded-xl bg-sky-600/95 hover:bg-sky-500 text-white text-sm font-semibold shadow-2xl border border-sky-400 flex items-center gap-2 transition-colors"
            >
              <Maximize2 className="w-4 h-4" />
              <span>Clique aqui ou pressione [F] para ativar Tela Cheia</span>
            </button>
          )}

          {/* Subtle bottom info bar (hidden when fullscreen HUD hides) */}
          {showHud && (
            <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 px-2.5 py-1 rounded-md bg-black/75 border border-neutral-800/80 text-[10px] font-mono text-slate-300">
              <Monitor className="w-3 h-3 text-sky-400" />
              <span>{targetTitle}</span>
              {!isFullscreen && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-400">
                    {windowMode === 'external'
                      ? 'Arraste a janela pela barra do sistema para outro monitor · Duplo clique ou [F] = Tela Cheia'
                      : 'Arraste pelo topo · Duplo clique ou [F] = Tela Cheia'}
                  </span>
                </>
              )}
            </div>
          )}

          {/* Corner resize grip for in-app fallback window */}
          {windowMode === 'in-app' && !isFullscreen && (
            <div
              onPointerDown={startResizeInApp}
              className="absolute right-0 bottom-0 w-4 h-4 cursor-nwse-resize flex items-end justify-end p-0.5 text-slate-500 hover:text-sky-400"
              title="Redimensionar janela"
            >
              <svg viewBox="0 0 12 12" className="w-3 h-3" fill="currentColor">
                <path d="M11 3v8H3v-1.5h6.5V3H11zm-4 4v4H3V9.5h2.5V7H7z" />
              </svg>
            </div>
          )}
        </div>
      </div>
    );

    if (windowMode === 'external' && portalHost) {
      return createPortal(projectorBody, portalHost);
    }

    return projectorBody;
  }
);

SecondMonitorProjector.displayName = 'SecondMonitorProjector';
