// Ricerca delle prossime eclissi con astronomy-engine.
// Il picco è l'istante migliore per osservare l'allineamento Sole-Terra-Luna.

import * as Astronomy from 'astronomy-engine';

export type EclipseKind = 'solar' | 'lunar';

export interface EclipseInfo {
  kind: EclipseKind;
  /** tipo astronomico: totale, anulare, parziale, penombrale */
  type: string;
  peak: Date;
  obscuration: number;
  /** coordinate del centro dell'ombra sulla Terra (solo eclissi solari totali/anulari) */
  latitude?: number;
  longitude?: number;
}

function typeName(kind: Astronomy.EclipseKind): string {
  switch (kind) {
    case Astronomy.EclipseKind.Total:
      return 'totale';
    case Astronomy.EclipseKind.Annular:
      return 'anulare';
    case Astronomy.EclipseKind.Partial:
      return 'parziale';
    case Astronomy.EclipseKind.Penumbral:
      return 'penombrale';
    default:
      return kind;
  }
}

function solarInfo(info: Astronomy.GlobalSolarEclipseInfo): EclipseInfo {
  return {
    kind: 'solar',
    type: typeName(info.kind),
    peak: info.peak.date,
    obscuration: info.obscuration ?? 0,
    latitude: info.latitude,
    longitude: info.longitude,
  };
}

function lunarInfo(info: Astronomy.LunarEclipseInfo): EclipseInfo {
  return {
    kind: 'lunar',
    type: typeName(info.kind),
    peak: info.peak.date,
    obscuration: info.obscuration,
  };
}

/** Prima eclissi solare globale successiva all'istante indicato. */
export function nextSolarEclipse(after: Date): EclipseInfo {
  return solarInfo(Astronomy.SearchGlobalSolarEclipse(after));
}

/**
 * Eclissi solare globale consecutiva a quella con picco `prevPeak`.
 * Usa l'iteratore interno (più veloce di una nuova ricerca da zero).
 */
export function followingSolarEclipse(prevPeak: Date): EclipseInfo {
  return solarInfo(Astronomy.NextGlobalSolarEclipse(prevPeak));
}

/** Prima eclissi lunare successiva all'istante indicato. */
export function nextLunarEclipse(after: Date): EclipseInfo {
  return lunarInfo(Astronomy.SearchLunarEclipse(after));
}

/** Eclissi lunare consecutiva a quella con picco `prevPeak`. */
export function followingLunarEclipse(prevPeak: Date): EclipseInfo {
  return lunarInfo(Astronomy.NextLunarEclipse(prevPeak));
}
