// Effemeridi: posizioni reali dei corpi celesti in coordinate equatoriali J2000 (EQJ), AU.
//  - Sole, pianeti, Plutone: astronomy-engine (VSOP87/ELP2000)
//  - Luna terrestre: Astronomy.GeoMoon (ELP2000)
//  - Lune di Giove: Astronomy.JupiterMoons
//  - Pianeti nani e lune minori: elementi kepleriani approssimati (J2000)

import * as Astronomy from 'astronomy-engine';
import { BODIES, getBody, type BodyDef, type KeplerElements } from './bodies';
import { AU_KM } from './scale';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const vec3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
export const add3 = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub3 = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const scale3 = (a: Vec3, k: number): Vec3 => ({ x: a.x * k, y: a.y * k, z: a.z * k });
export const dot3 = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const len3 = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);
export function norm3(a: Vec3): Vec3 {
  const d = len3(a);
  return d > 0 ? scale3(a, 1 / d) : vec3();
}
export const cross3 = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});

const DEG = Math.PI / 180;
const JD_J2000 = 2451545.0;
export const K_GAUSS = 0.01720209895; // rad/giorno (sqrt GM_sun in AU^1.5/giorno)
const OBLIQUITY = 23.4392911 * DEG;
export const OBLIQUITY_COS = Math.cos(OBLIQUITY);
export const OBLIQUITY_SIN = Math.sin(OBLIQUITY);

export function julianDay(date: Date): number {
  return date.getTime() / 86400000 + 2440587.5;
}

/** Risolve l'equazione di Keplero M = E - e sin E. */
export function solveKepler(meanAnomaly: number, e: number): number {
  let E = meanAnomaly + e * Math.sin(meanAnomaly);
  for (let i = 0; i < 16; i++) {
    const f = E - e * Math.sin(E) - meanAnomaly;
    const fp = 1 - e * Math.cos(E);
    const d = f / fp;
    E -= d;
    if (Math.abs(d) < 1e-13) break;
  }
  return E;
}

/** Da coordinate eclittiche J2000 a equatoriali J2000. */
export function eclipticToEqj(v: Vec3): Vec3 {
  return {
    x: v.x,
    y: v.y * OBLIQUITY_COS - v.z * OBLIQUITY_SIN,
    z: v.y * OBLIQUITY_SIN + v.z * OBLIQUITY_COS,
  };
}

/** Posizione kepleriana nel piano perifocale, ruotata in eclittica J2000. */
export function keplerPlaneToEqj(el: KeplerElements, mu: number, aUnit: number, periodDays: number, date: Date): Vec3 {
  // mu: 1 = Sole (per elementa eliocentrici); usato solo se periodDays e' 0
  const jd = julianDay(date);
  let n: number;
  if (periodDays !== 0) {
    n = (2 * Math.PI) / periodDays;
  } else {
    n = (K_GAUSS * mu) / Math.pow(el.a, 1.5);
  }
  const M = el.m0Deg * DEG + n * (jd - JD_J2000);
  const E = solveKepler(M, el.e);
  const xp = el.a * (Math.cos(E) - el.e);
  const yp = el.a * Math.sqrt(1 - el.e * el.e) * Math.sin(E);
  const w = el.omegaDeg * DEG;
  const i = el.iDeg * DEG;
  const Om = el.nodeDeg * DEG;
  const cw = Math.cos(w), sw = Math.sin(w);
  const x1 = xp * cw - yp * sw;
  const y1 = xp * sw + yp * cw;
  const y2 = y1 * Math.cos(i);
  const z2 = y1 * Math.sin(i);
  const cO = Math.cos(Om), sO = Math.sin(Om);
  const xe = x1 * cO - y2 * sO;
  const ye = x1 * sO + y2 * cO;
  const ze = z2;
  const v = eclipticToEqj({ x: xe / aUnit, y: ye / aUnit, z: ze / aUnit });
  return v;
}

/** Pianeta nano (elementi in AU, frame eclittico J2000) -> EQJ AU eliocentriche. */
export function keplerDwarfEqj(def: BodyDef, date: Date): Vec3 {
  if (!def.elements) throw new Error(`Elementi mancanti per ${def.id}`);
  const el = def.elements;
  // mu = 1 per il Sole, a in AU, periodo da terza legge di Keplero
  const periodDays = 2 * Math.PI / (K_GAUSS / Math.pow(el.a, 1.5));
  return keplerPlaneToEqj(el, 1, 1, periodDays, date);
}

/** Base ortonormale attorno al polo polare del pianeta (RA/Dec J2000). */
function poleBasis(raDeg: number, decDeg: number): { u: Vec3; v: Vec3; w: Vec3 } {
  const ra = raDeg * DEG, dec = decDeg * DEG;
  const w = { x: Math.cos(dec) * Math.cos(ra), y: Math.cos(dec) * Math.sin(ra), z: Math.sin(dec) };
  const ref = Math.abs(w.x) < 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
  const u = norm3(cross3(ref, w));
  const v = cross3(w, u);
  return { u, v, w };
}

/** Luna kepleriana approssimata (elementi in km relativi al genitore) -> offset EQJ AU. */
export function keplerMoonEqj(def: BodyDef, date: Date): Vec3 {
  const el = def.elements;
  const period = def.periodDays;
  if (!el || period === undefined) throw new Error(`Elementi lunari mancanti per ${def.id}`);
  const parent = getBody(def.parent ?? '');
  const ra = def.poleRaDeg ?? parent.poleRaDeg ?? 0;
  const dec = def.poleDecDeg ?? parent.poleDecDeg ?? 90;
  const { u, v, w } = poleBasis(ra, dec);
  const jd = julianDay(date);
  const M = el.m0Deg * DEG + ((2 * Math.PI) / period) * (jd - JD_J2000);
  const E = solveKepler(M, el.e);
  const xp = el.a * (Math.cos(E) - el.e);
  const yp = el.a * Math.sqrt(1 - el.e * el.e) * Math.sin(E);
  const wi = el.iDeg * DEG;
  const cw = Math.cos(el.omegaDeg * DEG), sw = Math.sin(el.omegaDeg * DEG);
  const x1 = xp * cw - yp * sw;
  const y1 = (xp * sw + yp * cw) * Math.cos(wi);
  const z1 = (xp * sw + yp * cw) * Math.sin(wi);
  const p = {
    x: u.x * x1 + v.x * y1 + w.x * z1,
    y: u.y * x1 + v.y * y1 + w.y * z1,
    z: u.z * x1 + v.z * y1 + w.z * z1,
  };
  return scale3(p, 1 / AU_KM);
}

const ASTRO_BODY: Record<string, Astronomy.Body> = {
  sun: Astronomy.Body.Sun,
  mercury: Astronomy.Body.Mercury,
  venus: Astronomy.Body.Venus,
  earth: Astronomy.Body.Earth,
  mars: Astronomy.Body.Mars,
  jupiter: Astronomy.Body.Jupiter,
  saturn: Astronomy.Body.Saturn,
  uranus: Astronomy.Body.Uranus,
  neptune: Astronomy.Body.Neptune,
  pluto: Astronomy.Body.Pluto,
};

/** Offset di una luna rispetto al genitore, EQJ AU. */
export function moonOffsetEqj(def: BodyDef, date: Date): Vec3 {
  switch (def.model) {
    case 'geo-moon': {
      const v = Astronomy.GeoMoon(date);
      return { x: v.x, y: v.y, z: v.z };
    }
    case 'jupiter-moons': {
      const jm = Astronomy.JupiterMoons(date) as unknown as Record<string, { x: number; y: number; z: number }>;
      const st = jm[def.id];
      if (!st) throw new Error(`Luna di Giove non supportata: ${def.id}`);
      return { x: st.x, y: st.y, z: st.z };
    }
    case 'kepler':
      return keplerMoonEqj(def, date);
    default:
      throw new Error(`Modello non lunare per ${def.id}`);
  }
}

/** Istantanea condivisa di tutti i corpi: una sola chiamata a GeoMoon/JupiterMoons. */
export interface EphemerisSnapshot {
  helio: Map<string, Vec3>;
  moonOffsets: Map<string, Vec3>;
}

export function ephemerisSnapshot(date: Date): EphemerisSnapshot {
  const helio = new Map<string, Vec3>();
  const moonOffsets = new Map<string, Vec3>();
  let jupiterMoons: unknown = null;

  for (const def of BODIES) {
    if (def.kind === 'moon') continue;
    if (def.kind === 'star') {
      helio.set(def.id, vec3());
      continue;
    }
    if (def.model === 'kepler') {
      helio.set(def.id, keplerDwarfEqj(def, date));
      continue;
    }
    const ab = ASTRO_BODY[def.id];
    if (!ab) throw new Error(`Corpo senza effemeridi: ${def.id}`);
    const v = Astronomy.HelioVector(ab, date);
    helio.set(def.id, { x: v.x, y: v.y, z: v.z });
  }

  for (const def of BODIES) {
    if (def.kind !== 'moon') continue;
    let off: Vec3;
    switch (def.model) {
      case 'geo-moon': {
        const v = Astronomy.GeoMoon(date);
        off = { x: v.x, y: v.y, z: v.z };
        break;
      }
      case 'jupiter-moons': {
        if (!jupiterMoons) jupiterMoons = Astronomy.JupiterMoons(date);
        const jm = jupiterMoons as unknown as Record<string, { x: number; y: number; z: number }>;
        const st = jm[def.id];
        if (!st) throw new Error(`Luna di Giove non supportata: ${def.id}`);
        off = { x: st.x, y: st.y, z: st.z };
        break;
      }
      case 'kepler':
        off = keplerMoonEqj(def, date);
        break;
      default:
        throw new Error(`Modello non lunare per ${def.id}`);
    }
    moonOffsets.set(def.id, off);
    const parent = getBody(def.parent ?? '');
    const parentHelio = helio.get(parent.id);
    if (!parentHelio) throw new Error(`Genitore non calcolato: ${parent.id}`);
    helio.set(def.id, add3(parentHelio, off));
  }

  return { helio, moonOffsets };
}

/** Posizione eliocentrica EQJ in AU (per una luna: genitore + offset reale). */
export function bodyHelioEqj(id: string, date: Date): Vec3 {
  const def = getBody(id);
  if (def.kind === 'moon') {
    const parent = getBody(def.parent ?? '');
    return add3(bodyHelioEqj(parent.id, date), moonOffsetEqj(def, date));
  }
  if (def.model === 'kepler') {
    return keplerDwarfEqj(def, date);
  }
  if (def.id === 'sun') return vec3(0, 0, 0);
  const ab = ASTRO_BODY[def.id];
  if (!ab) throw new Error(`Corpo senza effemeridi: ${def.id}`);
  const v = Astronomy.HelioVector(ab, date);
  return { x: v.x, y: v.y, z: v.z };
}

/** Periodo orbitale in giorni. */
export function orbitalPeriodDays(def: BodyDef): number {
  if (def.kind === 'star') return 0;
  if (def.kind === 'moon') {
    if (def.periodDays !== undefined) return Math.abs(def.periodDays);
    if (def.model === 'geo-moon') return 27.321661;
    return 0;
  }
  if (def.model === 'kepler' && def.elements) {
    return (2 * Math.PI) / (K_GAUSS / Math.pow(def.elements.a, 1.5));
  }
  const ab = ASTRO_BODY[def.id];
  if (!ab) return 0;
  return Astronomy.PlanetOrbitalPeriod(ab);
}

/**
 * Campiona l'orbita attorno all'istante dato.
 * Per pianeti/nani: posizioni eliocentriche EQJ AU.
 * Per lune: offset EQJ AU relativi al genitore.
 */
export function sampleOrbitEqj(def: BodyDef, date: Date, samples = 256): Vec3[] {
  if (def.kind === 'star') return [];
  const periodDays = orbitalPeriodDays(def);
  if (!(periodDays > 0)) return [];
  const pts: Vec3[] = [];
  const centerMs = date.getTime();
  let failures = 0;
  for (let k = 0; k < samples; k++) {
    const frac = k / samples - 0.5;
    const t = new Date(centerMs + frac * periodDays * 86400000);
    try {
      pts.push(def.kind === 'moon' ? moonOffsetEqj(def, t) : bodyHelioEqj(def.id, t));
    } catch {
      failures++;
    }
  }
  if (failures > 0) {
    console.warn(`Orbita ${def.id}: ${failures}/${samples} campioni non calcolati`);
  }
  return pts;
}

/** Rotazione terrestre (GMST) in radianti. */
export function gmstRadians(date: Date): number {
  return Astronomy.SiderealTime(date) * 15 * DEG;
}

/** Fase lunare: frazione di disco illuminata vista dalla Terra. */
export function moonIllumination(earthHelio: Vec3, moonOffset: Vec3): number {
  const toSun = norm3({ x: -earthHelio.x, y: -earthHelio.y, z: -earthHelio.z });
  return (1 - dot3(toSun, norm3(moonOffset))) / 2;
}

/** Frazione di Terra illuminata vista dalla Luna (earthshine). */
export function earthIlluminationFromMoon(earthHelio: Vec3, moonOffset: Vec3): number {
  const toSun = norm3({ x: -earthHelio.x, y: -earthHelio.y, z: -earthHelio.z });
  // Al novilunio la Luna e' tra Sole e Terra e vede la Terra piena.
  return (1 + dot3(toSun, norm3(moonOffset))) / 2;
}

/** Tutti i corpi: posizioni eliocentriche (AU, EQJ). */
export function allHelioEqj(date: Date): Map<string, Vec3> {
  return ephemerisSnapshot(date).helio;
}
