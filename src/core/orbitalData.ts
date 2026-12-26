// Elementi orbitali medi (J2000) per il pannello dati e la scheda corpo.
// Per i pianeti: valori medi approssimati da JPL/NASA; per lune senza elementi
// kepleriani: semiasse in km relativo al genitore.

import { AU_KM } from './scale';
import type { BodyDef } from './bodies';

export interface OrbitalElementsInfo {
  /** semiasse maggiore in AU (corpi eliocentrici) oppure in km (lune) */
  a: number;
  unit: 'AU' | 'km';
  e: number;
  iDeg: number;
  nodeDeg?: number;
  argPeriDeg?: number;
  m0Deg?: number;
}

interface MeanElements {
  aAU: number;
  e: number;
  iDeg: number;
  nodeDeg?: number;
  argPeriDeg?: number;
  m0Deg?: number;
}

/** Elementi medi dei pianeti e di Plutone (J2000, approssimazione didattica). */
export const PLANET_MEAN_ELEMENTS: Record<string, MeanElements> = {
  mercury: {
    aAU: 0.387098, e: 0.20563, iDeg: 7.005, nodeDeg: 48.331, argPeriDeg: 29.124, m0Deg: 174.795,
  },
  venus: {
    aAU: 0.723332, e: 0.006772, iDeg: 3.39458, nodeDeg: 76.68, argPeriDeg: 54.884, m0Deg: 50.415,
  },
  earth: {
    aAU: 1.0, e: 0.016708, iDeg: 0.00005, nodeDeg: 348.739, argPeriDeg: 114.208, m0Deg: 357.517,
  },
  mars: {
    aAU: 1.523679, e: 0.0934, iDeg: 1.85, nodeDeg: 49.558, argPeriDeg: 286.502, m0Deg: 19.387,
  },
  jupiter: {
    aAU: 5.2044, e: 0.0489, iDeg: 1.303, nodeDeg: 100.464, argPeriDeg: 273.867, m0Deg: 20.065,
  },
  saturn: {
    aAU: 9.5826, e: 0.0565, iDeg: 2.485, nodeDeg: 113.665, argPeriDeg: 339.392, m0Deg: 316.897,
  },
  uranus: {
    aAU: 19.19126, e: 0.04717, iDeg: 0.773, nodeDeg: 74.006, argPeriDeg: 96.998, m0Deg: 142.234,
  },
  neptune: {
    aAU: 30.07, e: 0.008678, iDeg: 1.77, nodeDeg: 131.784, argPeriDeg: 273.187, m0Deg: 259.909,
  },
  pluto: {
    aAU: 39.482, e: 0.2488, iDeg: 17.16, nodeDeg: 110.299, argPeriDeg: 113.834, m0Deg: 14.796,
  },
};

/** Elementi medi delle lune principali (semiasse in km). */
export const MOON_MEAN_ELEMENTS: Record<string, OrbitalElementsInfo> = {
  moon: {
    a: 384400,
    unit: 'km',
    e: 0.0549,
    iDeg: 5.145,
    nodeDeg: 125.04452,
    argPeriDeg: 318.0634,
    m0Deg: 115.3654,
  },
  io: { a: 421700, unit: 'km', e: 0.0041, iDeg: 0.036 },
  europa: { a: 671034, unit: 'km', e: 0.009, iDeg: 0.466 },
  ganymede: { a: 1070412, unit: 'km', e: 0.0013, iDeg: 0.177 },
  callisto: { a: 1882709, unit: 'km', e: 0.0074, iDeg: 0.192 },
};

/** Elementi orbitali per un corpo naturale; null per Sole e satelliti artificiali. */
export function orbitalElementsFor(def: BodyDef): OrbitalElementsInfo | null {
  if (def.kind === 'star' || def.kind === 'satellite' || def.id.startsWith('comet-')) return null;
  if (def.elements) {
    const el = def.elements;
    if (def.kind === 'moon') {
      return {
        a: el.a,
        unit: 'km',
        e: el.e,
        iDeg: el.iDeg,
        nodeDeg: el.nodeDeg,
        argPeriDeg: el.omegaDeg,
        m0Deg: el.m0Deg,
      };
    }
    return {
      a: el.a,
      unit: 'AU',
      e: el.e,
      iDeg: el.iDeg,
      nodeDeg: el.nodeDeg,
      argPeriDeg: el.omegaDeg,
      m0Deg: el.m0Deg,
    };
  }
  const planet = PLANET_MEAN_ELEMENTS[def.id];
  if (planet) {
    return {
      a: planet.aAU,
      unit: 'AU',
      e: planet.e,
      iDeg: planet.iDeg,
      nodeDeg: planet.nodeDeg,
      argPeriDeg: planet.argPeriDeg,
      m0Deg: planet.m0Deg,
    };
  }
  return MOON_MEAN_ELEMENTS[def.id] ?? null;
}

/** AU -> km per visualizzazione del semiasse. */
export function semiMajorAxisKm(info: OrbitalElementsInfo): number {
  return info.unit === 'AU' ? info.a * AU_KM : info.a;
}
