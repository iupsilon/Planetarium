// Qualità adattiva: pixel ratio, LOD e istruzione automatica basata su FPS.

export type QualityLevel = 'high' | 'medium' | 'low';
export type QualityMode = 'auto' | QualityLevel;

export interface QualityCaps {
  pixelRatio: number;
  lodScale: number;
}

export const QUALITY_PRESETS: Record<QualityLevel, QualityCaps> = {
  high: { pixelRatio: 1.5, lodScale: 1 },
  medium: { pixelRatio: 1.15, lodScale: 1.45 },
  low: { pixelRatio: 0.85, lodScale: 2.2 },
};

export const QUALITY_LEVELS: QualityLevel[] = ['high', 'medium', 'low'];

export const QUALITY_WINDOW_MS = 900;
export const QUALITY_MIN_FRAMES = 12;
export const QUALITY_IDLE_GAP_MS = 1500;
export const QUALITY_LOW_WINDOWS = 2;

/** Livello iniziale prudente: medium su schermi piccoli/touch, high altrove. */
export function initialQualityLevel(coarsePointer: boolean, viewportWidth: number): QualityLevel {
  return coarsePointer || viewportWidth < 760 ? 'medium' : 'high';
}

export function parseQualityMode(raw: string | null | undefined): QualityMode {
  if (raw === 'high' || raw === 'medium' || raw === 'low' || raw === 'auto') return raw;
  return 'auto';
}

/**
 * Prossimo livello dopo una finestra di misura; null se resta invariato.
 * Il ribasso richiede due finestre basse consecutive per evitare oscillazioni.
 */
export function nextQualityLevel(
  current: QualityLevel,
  fps: number,
  stableHighWindows = 0,
  coarsePointer = false,
  lowWindows = QUALITY_LOW_WINDOWS,
): QualityLevel | null {
  const idx = QUALITY_LEVELS.indexOf(current);
  if (fps < 30 && lowWindows >= QUALITY_LOW_WINDOWS && idx < QUALITY_LEVELS.length - 1) {
    return QUALITY_LEVELS[idx + 1];
  }
  if (fps > 55 && stableHighWindows >= 3 && idx > 0) {
    const up = QUALITY_LEVELS[idx - 1];
    if (coarsePointer && up === 'high') return null;
    return up;
  }
  return null;
}

export interface AutoQualityState {
  windowStart: number | null;
  frames: number;
  stableHighWindows: number;
  lowWindows: number;
  lastFrame: number;
}

export function createAutoQualityState(now = 0): AutoQualityState {
  return {
    windowStart: null,
    frames: 0,
    stableHighWindows: 0,
    lowWindows: 0,
    lastFrame: now,
  };
}

export function resetAutoQualityWindow(state: AutoQualityState, now = 0): void {
  state.windowStart = null;
  state.frames = 0;
  state.stableHighWindows = 0;
  state.lowWindows = 0;
  state.lastFrame = now;
}

/**
 * Campiona un frame del loop auto. Restituisce il nuovo livello solo quando
 * la finestra è completa; gap lunghi (scheda nascosta o loop in pausa) azzerano
 * la misura. I frame lenti (<1 s) restano validi, così i dispositivi lenti
 * possono comunque essere declassati.
 */
export function observeAutoQualityFrame(
  state: AutoQualityState,
  current: QualityLevel,
  now: number,
  hidden: boolean,
  coarsePointer: boolean,
): QualityLevel | null {
  if (hidden) {
    resetAutoQualityWindow(state, now);
    return null;
  }
  const gap = now - state.lastFrame;
  state.lastFrame = now;
  if (state.windowStart === null || gap > QUALITY_IDLE_GAP_MS) {
    state.windowStart = now;
    state.frames = 0;
    state.stableHighWindows = 0;
    state.lowWindows = 0;
    return null;
  }
  state.frames++;
  const elapsed = now - state.windowStart;
  if (elapsed < QUALITY_WINDOW_MS || state.frames < QUALITY_MIN_FRAMES) return null;

  const fps = (state.frames * 1000) / elapsed;
  if (fps > 55) {
    state.stableHighWindows++;
    state.lowWindows = 0;
  } else if (fps < 30) {
    state.lowWindows++;
    state.stableHighWindows = 0;
  } else {
    state.stableHighWindows = 0;
    state.lowWindows = 0;
  }
  state.windowStart = now;
  state.frames = 0;
  const next = nextQualityLevel(
    current,
    fps,
    state.stableHighWindows,
    coarsePointer,
    state.lowWindows,
  );
  if (next) {
    state.stableHighWindows = 0;
    state.lowWindows = 0;
  }
  return next;
}

/** Risoluzione effettiva del canvas in base al devicePixelRatio e al livello. */
export function effectivePixelRatio(devicePixelRatio: number, level: QualityLevel): number {
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.max(0.75, Math.min(dpr, QUALITY_PRESETS[level].pixelRatio));
}
