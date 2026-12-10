/**
 * Global Undo/Redo History Manager - Kontrast Live Studio
 * Maintains a bounded immutable state history stack for scene and source
 * property mutations with smart drag-gesture coalescing.
 */

import { useCallback, useRef, useState } from 'react';
import { StudioScene } from '../types';

export interface SceneHistorySnapshot {
  scenes: StudioScene[];
  activeSceneId: string;
  selectedSourceId: string | null;
}

export interface HistoryEntry {
  snapshot: SceneHistorySnapshot;
  label: string;
  timestamp: number;
  coalesceKey?: string;
}

export interface SceneHistoryState {
  past: HistoryEntry[];
  present: HistoryEntry;
  future: HistoryEntry[];
}

export interface CommitHistoryOptions {
  label: string;
  coalesceKey?: string;
  coalesceWindowMs?: number;
}

export function cloneSceneSnapshot(snapshot: SceneHistorySnapshot): SceneHistorySnapshot {
  const liveRefs = new Map<
    string,
    { mediaStream: MediaStream | null; mediaElement?: HTMLVideoElement | HTMLImageElement | null }
  >();

  const cleanSnapshot: SceneHistorySnapshot = {
    ...snapshot,
    scenes: snapshot.scenes.map((sc, sIdx) => ({
      ...sc,
      sources: sc.sources.map((src, srcIdx) => {
        const key = `${sIdx}:${srcIdx}:${src.id}`;
        const stream =
          typeof MediaStream !== 'undefined' && src.mediaStream instanceof MediaStream
            ? src.mediaStream
            : null;
        if (stream || src.mediaElement) {
          liveRefs.set(key, {
            mediaStream: stream,
            mediaElement: src.mediaElement,
          });
        }
        return {
          ...src,
          mediaStream: null,
          mediaElement: undefined,
        };
      }),
    })),
  };

  let cloned: SceneHistorySnapshot;
  try {
    cloned = structuredClone(cleanSnapshot);
  } catch {
    cloned = JSON.parse(JSON.stringify(cleanSnapshot));
  }

  cloned.scenes.forEach((sc, sIdx) => {
    sc.sources.forEach((src, srcIdx) => {
      const key = `${sIdx}:${srcIdx}:${src.id}`;
      const live = liveRefs.get(key);
      if (live) {
        src.mediaStream = live.mediaStream;
        src.mediaElement = live.mediaElement;
      } else {
        src.mediaStream = null;
        src.mediaElement = undefined;
      }
    });
  });

  return cloned;
}

function areSnapshotsEqual(a: SceneHistorySnapshot, b: SceneHistorySnapshot): boolean {
  if (a === b) return true;
  if (a.activeSceneId !== b.activeSceneId || a.selectedSourceId !== b.selectedSourceId) {
    return false;
  }
  try {
    const replacer = (key: string, val: unknown) => {
      if (key === 'mediaElement') return undefined;
      if (key === 'mediaStream') {
        return typeof MediaStream !== 'undefined' && val instanceof MediaStream ? val.id : null;
      }
      return val;
    };
    return JSON.stringify(a.scenes, replacer) === JSON.stringify(b.scenes, replacer);
  } catch {
    return false;
  }
}

export function useSceneHistory(
  initialSnapshot: SceneHistorySnapshot,
  maxHistory = 50
) {
  const initialEntry: HistoryEntry = {
    snapshot: cloneSceneSnapshot(initialSnapshot),
    label: 'Estado Inicial do Estúdio',
    timestamp: Date.now(),
  };

  const stateRef = useRef<SceneHistoryState>({
    past: [],
    present: initialEntry,
    future: [],
  });

  const [historyState, setHistoryState] = useState<SceneHistoryState>(stateRef.current);

  const commit = useCallback(
    (
      updater:
        | SceneHistorySnapshot
        | ((prev: SceneHistorySnapshot) => SceneHistorySnapshot),
      options: CommitHistoryOptions
    ) => {
      const current = stateRef.current;
      const prevSnapshot = current.present.snapshot;
      const nextRaw =
        typeof updater === 'function' ? updater(prevSnapshot) : updater;

      if (areSnapshotsEqual(prevSnapshot, nextRaw)) {
        return;
      }

      const nextSnapshot = cloneSceneSnapshot(nextRaw);
      const now = Date.now();
      const windowMs = options.coalesceWindowMs ?? 600;
      const canCoalesce =
        Boolean(options.coalesceKey) &&
        current.future.length === 0 &&
        current.present.coalesceKey === options.coalesceKey &&
        now - current.present.timestamp <= windowMs;

      let nextState: SceneHistoryState;

      if (canCoalesce) {
        nextState = {
          past: current.past,
          present: {
            snapshot: nextSnapshot,
            label: options.label,
            timestamp: now,
            coalesceKey: options.coalesceKey,
          },
          future: [],
        };
      } else {
        const nextPast = [...current.past, current.present];
        if (nextPast.length > maxHistory) {
          nextPast.shift();
        }
        nextState = {
          past: nextPast,
          present: {
            snapshot: nextSnapshot,
            label: options.label,
            timestamp: now,
            coalesceKey: options.coalesceKey,
          },
          future: [],
        };
      }

      stateRef.current = nextState;
      setHistoryState(nextState);
    },
    [maxHistory]
  );

  const replaceTransient = useCallback(
    (
      updater:
        | SceneHistorySnapshot
        | ((prev: SceneHistorySnapshot) => SceneHistorySnapshot)
    ) => {
      const current = stateRef.current;
      const nextRaw =
        typeof updater === 'function'
          ? updater(current.present.snapshot)
          : updater;

      if (areSnapshotsEqual(current.present.snapshot, nextRaw)) {
        return;
      }

      const nextState: SceneHistoryState = {
        ...current,
        present: {
          ...current.present,
          snapshot: nextRaw,
        },
      };

      stateRef.current = nextState;
      setHistoryState(nextState);
    },
    []
  );

  const undo = useCallback((): SceneHistorySnapshot | null => {
    const current = stateRef.current;
    if (current.past.length === 0) return null;

    const previous = current.past[current.past.length - 1];
    const nextPast = current.past.slice(0, -1);
    const nextFuture = [current.present, ...current.future];

    const nextState: SceneHistoryState = {
      past: nextPast,
      present: previous,
      future: nextFuture,
    };

    stateRef.current = nextState;
    setHistoryState(nextState);
    return cloneSceneSnapshot(previous.snapshot);
  }, []);

  const redo = useCallback((): SceneHistorySnapshot | null => {
    const current = stateRef.current;
    if (current.future.length === 0) return null;

    const next = current.future[0];
    const nextPast = [...current.past, current.present];
    if (nextPast.length > maxHistory) {
      nextPast.shift();
    }
    const nextFuture = current.future.slice(1);

    const nextState: SceneHistoryState = {
      past: nextPast,
      present: next,
      future: nextFuture,
    };

    stateRef.current = nextState;
    setHistoryState(nextState);
    return cloneSceneSnapshot(next.snapshot);
  }, [maxHistory]);

  const reset = useCallback(
    (snapshot: SceneHistorySnapshot, label = 'Estado Inicial do Estúdio') => {
      const nextState: SceneHistoryState = {
        past: [],
        present: {
          snapshot: cloneSceneSnapshot(snapshot),
          label,
          timestamp: Date.now(),
        },
        future: [],
      };
      stateRef.current = nextState;
      setHistoryState(nextState);
    },
    []
  );

  const canUndo = historyState.past.length > 0;
  const canRedo = historyState.future.length > 0;
  const undoLabel = canUndo ? historyState.present.label : null;
  const redoLabel = canRedo ? historyState.future[0].label : null;

  return {
    snapshot: historyState.present.snapshot,
    commit,
    replaceTransient,
    undo,
    redo,
    reset,
    canUndo,
    canRedo,
    undoLabel,
    redoLabel,
    undoCount: historyState.past.length,
    redoCount: historyState.future.length,
  };
}
