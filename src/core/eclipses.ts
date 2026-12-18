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

/** Prima eclissi solare globale successiva all'istante indicato. */
export function nextSolarEclipse(after: Date): EclipseInfo {
  const info = Astronomy.SearchGlobalSolarEclipse(after);
  return {
    kind: 'solar',
    type: typeName(info.kind),
    peak: info.peak.date,
    obscuration: info.obscuration ?? 0,
    latitude: info.latitude,
    longitude: info.longitude,
  };
}

/** Prima eclissi lunare successiva all'istante indicato. */
export function nextLunarEclipse(after: Date): EclipseInfo {
  const info = Astronomy.SearchLunarEclipse(after);
  return {
    kind: 'lunar',
    type: typeName(info.kind),
    peak: info.peak.date,
    obscuration: info.obscuration,
  };
}
