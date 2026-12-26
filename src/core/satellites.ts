// Satelliti artificiali noti attorno alla Terra.
// TLE reali (CelesTrak, snapshot 2026-12-18) propagati con SGP4 (satellite.js)
// entro ±30 giorni dall'epoca; oltre si usa un fallback kepleriano O(1) dagli
// elementi medi del TLE, perché il loop di risonanza deep-space di SGP4 cresce
// linearmente con l'epoca (fino a decine di ms per chiamata).
// La posizione TEME viene ruotata in equatoriali J2000 (EQJ) con astronomy-engine.
// Senza rete l'app usa lo snapshot incluso; fuori epoca il TLE e' meno preciso.

import * as Astronomy from 'astronomy-engine';
import * as satellite from 'satellite.js';
import { AU_KM, type Vec3 } from './scale';

export interface SatDef {
  id: string;
  name: string;
  noradId: number;
  line1: string;
  line2: string;
  description: string;
  color: string;
  approximate?: boolean;
}

export const SATELLITES: SatDef[] = [
  {
    id: 'sat-iss',
    name: 'ISS (Zarya)',
    noradId: 25544,
    line1: '1 25544U 98067A   26352.54580675  .00003744  00000+0  73773-4 0  9996',
    line2: '2 25544  51.6317 107.6396 0006943 142.0852 218.0627 15.49916203600339',
    color: '#d6e7ff',
    description:
      'Stazione Spaziale Internazionale: laboratorio orbitale abitato a ~400 km di quota, periodo ~93 min. Posizione SGP4 dal TLE.',
    approximate: true,
  },
  {
    id: 'sat-css',
    name: 'Tiangong (Tianhe)',
    noradId: 48274,
    line1: '1 48274U 21035A   26352.68537405  .00010230  00000+0  13015-3 0  9990',
    line2: '2 48274  41.4698 280.7352 0005385  69.0458 291.0956 15.59319499321989',
    color: '#ffe0b0',
    description:
      'Stazione spaziale cinese Tiangong (modulo centrale Tianhe), in orbita bassa a ~380 km.',
    approximate: true,
  },
  {
    id: 'sat-hst',
    name: 'Hubble (HST)',
    noradId: 20580,
    line1: '1 20580U 90037B   26352.07767543  .00003295  00000+0  94288-4 0  9994',
    line2: '2 20580  28.4728 261.9586 0002257  34.1169 325.9572 15.32651951816797',
    color: '#bfe8ff',
    description:
      'Telescopio spaziale Hubble: orbita bassa a ~540 km, inclinazione 28° sull’equatore.',
    approximate: true,
  },
  {
    id: 'sat-noaa20',
    name: 'NOAA 20 (JPSS-1)',
    noradId: 43013,
    line1: '1 43013U 17073A   26352.74390926  .00000030  00000+0  35214-4 0  9998',
    line2: '2 43013  98.7394 290.5449 0001909  89.9594 270.1800 14.19555451470659',
    color: '#a8ffcf',
    description:
      'Satellite meteorologico polare NOAA-20 (JPSS-1), orbita eliosincrona a ~830 km.',
    approximate: true,
  },
  {
    id: 'sat-goes16',
    name: 'GOES 16',
    noradId: 41866,
    line1: '1 41866U 16071A   26352.70217837 -.00000064  00000+0  00000+0 0  9992',
    line2: '2 41866   0.7867  83.4652 0003021 190.0689 321.9113  1.00273858 36959',
    color: '#ffd27a',
    description:
      'Satellite meteorologico geostazionario GOES-16, a ~35 786 km sopra l’equatore.',
    approximate: true,
  },
  {
    id: 'sat-terra',
    name: 'Terra',
    noradId: 25994,
    line1: '1 25994U 99068A   26352.76484002  .00000168  00000+0  41670-4 0  9996',
    line2: '2 25994  97.9218  34.7826 0005185 154.0814 278.1576 14.62733820436565',
    color: '#9be7ff',
    description:
      'Osservatorio NASA Terra: clima e superficie terrestre, orbita eliosincrona a ~700 km.',
    approximate: true,
  },
  {
    id: 'sat-landsat9',
    name: 'Landsat 9',
    noradId: 49260,
    line1: '1 49260U 21088A   26352.64347022  .00000139  00000+0  40823-4 0  9999',
    line2: '2 49260  98.2090  60.3800 0001162 102.4877 257.6452 14.57113311277865',
    color: '#b7ffb7',
    description:
      'Landsat 9: osservazione della Terra in orbita eliosincrona a ~705 km.',
    approximate: true,
  },
  {
    id: 'sat-aqua',
    name: 'Aqua',
    noradId: 27424,
    line1: '1 27424U 02022A   26352.75814992  .00000356  00000+0  80569-4 0  9993',
    line2: '2 27424  98.4530 325.9909 0001378  94.6067  28.0542 14.62233351310249',
    color: '#9fd8ff',
    description:
      'Satellite NASA Aqua: ciclo dell’acqua e atmosfera, orbita eliosincrona a ~705 km.',
    approximate: true,
  },
  {
    id: 'sat-gps43',
    name: 'NAVSTAR 43 (GPS)',
    noradId: 24876,
    line1: '1 24876U 97035A   26352.67589501 -.00000005  00000+0  00000+0 0  9994',
    line2: '2 24876  56.1060  91.3640 0106952  59.4719 301.5806  2.00564963215655',
    color: '#c7c0ff',
    description:
      'Satellite GPS (NAVSTAR 43) in orbita media a ~20 200 km, periodo ~12 ore.',
    approximate: true,
  },
  {
    id: 'sat-envisat',
    name: 'Envisat',
    noradId: 27386,
    line1: '1 27386U 02009A   26352.77076292  .00000032  00000+0  24192-4 0  9991',
    line2: '2 27386  98.4096 300.1941 0001066  85.5864 293.1640 14.39101846300039',
    color: '#d2d8ff',
    description:
      'Envisat (ESA): osservazione terrestre, in orbita eliosincrona a ~770 km (missione conclusa).',
    approximate: true,
  },
];

export const SAT_BY_ID: ReadonlyMap<string, SatDef> = new Map(SATELLITES.map((s) => [s.id, s]));

/** Oltre questa distanza dall'epoca il TLE non è più affidabile: si usa un fallback kepleriano. */
export const TLE_VALID_DAYS = 30;
const MU_EARTH_KM3_S2 = 398600.8; // WGS-72, come satellite.js
const MIN_MS_PER_DAY = 86400000;
const MIN_MS_PER_MIN = 60000;

export type SatellitePropagation = 'sgp4' | 'kepler';

export interface SatellitePosition {
  offsetEqjAU: Vec3;
  mode: SatellitePropagation;
}

export interface SatelliteState extends SatellitePosition {
  altitudeKm: number;
  speedKmS: number;
  periodMin: number;
  epoch: Date;
  tleAgeDays: number;
}

/** Contesto condiviso per un istante: una sola rotazione EQD→EQJ per frame. */
export interface SatelliteFrame {
  dateMs: number;
  rot: Astronomy.RotationMatrix;
  gmst: number;
}

export function makeSatelliteFrame(date: Date): SatelliteFrame {
  const dateMs = date.getTime();
  const time = Astronomy.MakeTime(date);
  return {
    dateMs,
    rot: Astronomy.Rotation_EQD_EQJ(time),
    gmst: satellite.gstime(date),
  };
}

interface SatCache {
  rec: satellite.SatRec;
  epochMs: number;
  epoch: Date;
  periodMin: number;
  /** Elementi TLE medi per il fallback a due corpi. */
  aKm: number;
  e: number;
  iRad: number;
  nodeRad: number;
  argpRad: number;
  m0Rad: number;
  nRadMin: number;
}

const satCache = new Map<string, SatCache>();

function getSatCache(def: SatDef): SatCache {
  let cache = satCache.get(def.id);
  if (!cache) {
    const rec = satellite.twoline2satrec(def.line1, def.line2);
    const epochMs = (rec.jdsatepoch - 2440587.5) * MIN_MS_PER_DAY;
    const periodMin = rec.no > 0 ? (2 * Math.PI) / rec.no : 0;
    const nRadSec = rec.no / 60;
    const aKm = nRadSec > 0 ? Math.cbrt(MU_EARTH_KM3_S2 / (nRadSec * nRadSec)) : 0;
    cache = {
      rec,
      epochMs,
      epoch: new Date(epochMs),
      periodMin,
      aKm,
      e: rec.ecco,
      iRad: rec.inclo,
      nodeRad: rec.nodeo,
      argpRad: rec.argpo,
      m0Rad: rec.mo,
      nRadMin: rec.no,
    };
    satCache.set(def.id, cache);
  }
  return cache;
}

function solveKepler(M: number, e: number): number {
  const twoPi = Math.PI * 2;
  let m = M % twoPi;
  if (m > Math.PI) m -= twoPi;
  else if (m < -Math.PI) m += twoPi;
  let E = m + e * Math.sin(m);
  for (let i = 0; i < 12; i++) {
    const d = (E - e * Math.sin(E) - m) / (1 - e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-12) break;
  }
  return E;
}

interface TemeState {
  x: number;
  y: number;
  z: number;
  speedKmS: number;
  mode: SatellitePropagation;
}

/**
 * Propaga in TEME (km). Dentro ±TLE_VALID_DAYS usa SGP4; fuori usa Keplero
 * a due corpi dagli elementi medi del TLE (O(1), evita il loop di risonanza
 * deep-space di SGP4 che cresce linearmente con l'epoca).
 */
function propagateTeme(cache: SatCache, dateMs: number): TemeState | null {
  const ageDays = (dateMs - cache.epochMs) / MIN_MS_PER_DAY;
  if (Math.abs(ageDays) <= TLE_VALID_DAYS) {
    const pv = satellite.sgp4(cache.rec, ageDays * 1440);
    const p = pv.position;
    if (p && typeof p !== 'boolean') {
      const v = pv.velocity && typeof pv.velocity !== 'boolean' ? pv.velocity : null;
      return {
        x: p.x,
        y: p.y,
        z: p.z,
        speedKmS: v ? Math.hypot(v.x, v.y, v.z) : 0,
        mode: 'sgp4',
      };
    }
  }

  const { aKm, e } = cache;
  if (!(aKm > 0) || !(e >= 0 && e < 1)) return null;
  const tsinceMin = (dateMs - cache.epochMs) / MIN_MS_PER_MIN;
  const E = solveKepler(cache.m0Rad + cache.nRadMin * tsinceMin, e);
  const cE = Math.cos(E);
  const sE = Math.sin(E);
  const xp = aKm * (cE - e);
  const yp = aKm * Math.sqrt(1 - e * e) * sE;
  const cw = Math.cos(cache.argpRad);
  const sw = Math.sin(cache.argpRad);
  const cO = Math.cos(cache.nodeRad);
  const sO = Math.sin(cache.nodeRad);
  const ci = Math.cos(cache.iRad);
  const si = Math.sin(cache.iRad);
  const x1 = xp * cw - yp * sw;
  const y1 = xp * sw + yp * cw;
  const y2 = y1 * ci;
  const z2 = y1 * si;
  const x = x1 * cO - y2 * sO;
  const y = x1 * sO + y2 * cO;
  const z = z2;
  const r = Math.hypot(x, y, z);
  const v2 = MU_EARTH_KM3_S2 * (2 / r - 1 / aKm);
  return { x, y, z, speedKmS: v2 > 0 ? Math.sqrt(v2) : 0, mode: 'kepler' };
}

/** Ruota un vettore EQD in EQJ (stessa convenzione di Astronomy.RotateVector) e lo converte in AU. */
function rotateEqjAU(rot: Astronomy.RotationMatrix, x: number, y: number, z: number): Vec3 {
  const r = rot.rot;
  return {
    x: (r[0][0] * x + r[1][0] * y + r[2][0] * z) / AU_KM,
    y: (r[0][1] * x + r[1][1] * y + r[2][1] * z) / AU_KM,
    z: (r[0][2] * x + r[1][2] * y + r[2][2] * z) / AU_KM,
  };
}

/** Periodo orbitale in minuti ricavato dal moto medio TLE. */
export function satellitePeriodMin(def: SatDef): number {
  return getSatCache(def).periodMin;
}

/** Posizione geocentrica EQJ in AU + modello usato, con frame condiviso opzionale. */
export function satellitePositionEqjAU(
  def: SatDef,
  date: Date,
  frame?: SatelliteFrame,
): SatellitePosition | null {
  const f = frame ?? makeSatelliteFrame(date);
  const tm = propagateTeme(getSatCache(def), f.dateMs);
  if (!tm) return null;
  return { offsetEqjAU: rotateEqjAU(f.rot, tm.x, tm.y, tm.z), mode: tm.mode };
}

/** Stato completo (posizione, quota, velocità) alla data indicata. */
export function satelliteStateEqj(
  def: SatDef,
  date: Date,
  frame?: SatelliteFrame,
): SatelliteState | null {
  const f = frame ?? makeSatelliteFrame(date);
  const cache = getSatCache(def);
  const tm = propagateTeme(cache, f.dateMs);
  if (!tm) return null;
  const geo = satellite.eciToGeodetic({ x: tm.x, y: tm.y, z: tm.z }, f.gmst);
  return {
    offsetEqjAU: rotateEqjAU(f.rot, tm.x, tm.y, tm.z),
    mode: tm.mode,
    altitudeKm: geo.height,
    speedKmS: tm.speedKmS,
    periodMin: cache.periodMin,
    epoch: cache.epoch,
    tleAgeDays: (f.dateMs - cache.epochMs) / MIN_MS_PER_DAY,
  };
}

/** Elementi orbitali medi ricavati dal TLE (frame TEME, epoca TLE). */
export interface SatelliteElements {
  semiMajorAxisKm: number;
  eccentricity: number;
  inclinationDeg: number;
  raanDeg: number;
  argPerigeeDeg: number;
  meanAnomalyDeg: number;
  periodMin: number;
}

export function satelliteElements(def: SatDef): SatelliteElements {
  const cache = getSatCache(def);
  const deg = 180 / Math.PI;
  return {
    semiMajorAxisKm: cache.aKm,
    eccentricity: cache.e,
    inclinationDeg: cache.iRad * deg,
    raanDeg: cache.nodeRad * deg,
    argPerigeeDeg: cache.argpRad * deg,
    meanAnomalyDeg: cache.m0Rad * deg,
    periodMin: cache.periodMin,
  };
}

/** Posizione geocentrica EQJ in AU (utile ai test e alla UI). */
export function satelliteOffsetEqjAU(def: SatDef, date: Date): Vec3 | null {
  return satellitePositionEqjAU(def, date)?.offsetEqjAU ?? null;
}

/** Campiona un'orbita completa (72 punti) con una sola rotazione condivisa. */
export function sampleSatelliteOrbit(def: SatDef, date: Date, samples = 72): Vec3[] {
  const cache = getSatCache(def);
  if (!(cache.periodMin > 0)) return [];
  const frame = makeSatelliteFrame(date);
  const periodMs = cache.periodMin * MIN_MS_PER_MIN;
  const baseMs = date.getTime();
  const out: Vec3[] = [];
  for (let k = 0; k < samples; k++) {
    const tm = propagateTeme(cache, baseMs + (periodMs * k) / samples);
    if (tm) out.push(rotateEqjAU(frame.rot, tm.x, tm.y, tm.z));
  }
  return out;
}
