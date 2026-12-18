// Comete note: elementi orbitali eliocentrici JPL SBDB (epoca indicata).
// Propagazione kepleriana a due corpi (ellittica e iperbolica) in AU,
// convertita da eclittica J2000 a equatoriali J2000 (EQJ).
// Approssimazione: niente perturbazioni planetarie ne' forze non gravitazionali.

import { AU_KM, type Vec3 } from './scale';
import { K_GAUSS, eclipticToEqj, julianDay, solveKepler } from './ephemeris';

export interface CometDef {
  id: string;
  name: string;
  description: string;
  color: string;
  /** eccentricita' */
  e: number;
  /** distanza al perielio in AU */
  q: number;
  /** inclinazione, nodo ascendente, argomento del perielio in gradi */
  iDeg: number;
  nodeDeg: number;
  omegaDeg: number;
  /** passaggio al perielio in giorni giuliani */
  tpJd: number;
  approximate?: boolean;
}

export interface CometState {
  helioEqjAU: Vec3;
  rAU: number;
}

const DEG = Math.PI / 180;

export const COMETS: CometDef[] = [
  {
    id: 'comet-1p',
    name: '1P/Halley',
    description:
      'Cometa di Halley: periodo ~76 anni, ultimo perielio 1986, ritorno atteso nel 2061. Orbita retrograda.',
    color: '#b9f2ff',
    e: 0.9679359956953211,
    q: 0.5748638313743413,
    iDeg: 162.1905300439129,
    nodeDeg: 59.09894720612437,
    omegaDeg: 112.2414314637764,
    tpJd: 2446469.973616146677,
    approximate: true,
  },
  {
    id: 'comet-2p',
    name: '2P/Encke',
    description:
      'Cometa di Encke: periodo ~3,3 anni, uno dei periodi piu\u0300 brevi tra le comete note.',
    color: '#c8f5ff',
    e: 0.8470814157065698,
    q: 0.3392063981316097,
    iDeg: 11.34277951366412,
    nodeDeg: 334.0135149026974,
    omegaDeg: 187.2805815127051,
    tpJd: 2460240.064597062839,
    approximate: true,
  },
  {
    id: 'comet-12p',
    name: '12P/Pons-Brooks',
    description:
      'Cometa periodica di tipo Halley, periodo ~71 anni; passata al perielio nel 2024.',
    color: '#b8ecff',
    e: 0.954561244241766,
    q: 0.7808611337784586,
    iDeg: 74.19091025149504,
    nodeDeg: 255.8553515784109,
    omegaDeg: 198.9879991135792,
    tpJd: 2460421.631157980603,
    approximate: true,
  },
  {
    id: 'comet-13p',
    name: '13P/Olbers',
    description:
      'Cometa periodica di Olbers, periodo ~69 anni; ritorno al perielio nel 2024.',
    color: '#c5f0ff',
    e: 0.9297090702356482,
    q: 1.173075437179022,
    iDeg: 44.62417342983712,
    nodeDeg: 85.87217988943439,
    omegaDeg: 64.5112708202311,
    tpJd: 2460492.225358046467,
    approximate: true,
  },
  {
    id: 'comet-67p',
    name: '67P/Churyumov-Gerasimenko',
    description:
      'Cometa di Rosetta: periodo ~6,4 anni, orbita eccentrica tra Giove e Marte.',
    color: '#bdf4e6',
    e: 0.6409081308996354,
    q: 1.243265640702404,
    iDeg: 7.040294937543767,
    nodeDeg: 50.13557377155012,
    omegaDeg: 12.79824970228189,
    tpJd: 2457247.588657812098,
    approximate: true,
  },
  {
    id: 'comet-c2023a3',
    name: 'C/2023 A3 (Tsuchinshan-ATLAS)',
    description:
      'Grande cometa del 2024: orbita quasi parabolica iperbolica leggera, vista a occhio nudo in autunno 2024.',
    color: '#d4f7ff',
    e: 1.000095368540586,
    q: 0.3914300748355564,
    iDeg: 139.112109080566,
    nodeDeg: 21.55947897244586,
    omegaDeg: 308.4917649633916,
    tpJd: 2460581.240845175775,
    approximate: true,
  },
  {
    id: 'comet-c2024g3',
    name: 'C/2024 G3 (ATLAS)',
    description:
      'Cometa radente al Sole scoperta nel 2024, passata vicino al perielio a gennaio 2025.',
    color: '#ffe3b0',
    e: 1.000012291218472,
    q: 0.09349257647677604,
    iDeg: 116.8510954925091,
    nodeDeg: 220.3320911080488,
    omegaDeg: 108.1253732077035,
    tpJd: 2460688.924324027551,
    approximate: true,
  },
  {
    id: 'comet-c2025a6',
    name: 'C/2025 A6 (Lemmon)',
    description:
      'Cometa di Lemmon: orbita ellittica a lungo periodo (~1293 anni), luminosa attorno al 2025-2026.',
    color: '#d8ffd0',
    e: 0.9955362293967411,
    q: 0.5299041302912412,
    iDeg: 143.663707214442,
    nodeDeg: 108.0979873301086,
    omegaDeg: 132.9688404751593,
    tpJd: 2460988.039387102394,
    approximate: true,
  },
];

export const COMET_BY_ID: ReadonlyMap<string, CometDef> = new Map(COMETS.map((c) => [c.id, c]));

/** Semiasse maggiore: positivo per ellisse, negativo per iperbole. */
export function cometSemimajorAU(def: CometDef): number {
  return def.q / (1 - def.e);
}

/** Periodo orbitale in giorni; 0 per orbite iperboliche/paraboliche. */
export function cometPeriodDays(def: CometDef): number {
  if (!(def.e < 1)) return 0;
  const a = cometSemimajorAU(def);
  return (2 * Math.PI * Math.pow(a, 1.5)) / K_GAUSS;
}

/** Risolve e*sinh(H) - H = M per H (iperbole, e > 1). */
export function solveHyperbolicKepler(M: number, e: number): number {
  if (M === 0) return 0;
  const sign = Math.sign(M);
  const target = Math.abs(M);
  // bracket: f(H) monotona crescente per e > 1
  const f = (h: number) => e * Math.sinh(h) - h - target;
  let hi = Math.max(0.5, Math.asinh(target / e));
  for (let i = 0; i < 80; i++) {
    if (f(hi) >= 0) break;
    hi *= 2;
  }
  let lo = 0;
  for (let i = 0; i < 90; i++) {
    const mid = 0.5 * (lo + hi);
    if (f(mid) < 0) lo = mid;
    else hi = mid;
  }
  return sign * 0.5 * (lo + hi);
}

/** Coordinate perifocali (x verso il perielio) -> eclittica J2000 -> EQJ. */
function perifocalToEqj(xp: number, yp: number, def: CometDef): Vec3 {
  const w = def.omegaDeg * DEG;
  const i = def.iDeg * DEG;
  const Om = def.nodeDeg * DEG;
  const cw = Math.cos(w);
  const sw = Math.sin(w);
  const x1 = xp * cw - yp * sw;
  const y1 = xp * sw + yp * cw;
  const y2 = y1 * Math.cos(i);
  const z2 = y1 * Math.sin(i);
  const cO = Math.cos(Om);
  const sO = Math.sin(Om);
  const xe = x1 * cO - y2 * sO;
  const ye = x1 * sO + y2 * cO;
  const ze = z2;
  return eclipticToEqj({ x: xe, y: ye, z: ze });
}

/** Posizione eliocentrica EQJ in AU della cometa all'istante `date`. */
export function cometHelioEqjAU(def: CometDef, date: Date): Vec3 {
  const jd = julianDay(date);
  if (def.e < 1) {
    const a = cometSemimajorAU(def);
    const n = K_GAUSS / Math.pow(a, 1.5);
    let M = (n * (jd - def.tpJd)) % (2 * Math.PI);
    if (M > Math.PI) M -= 2 * Math.PI;
    if (M < -Math.PI) M += 2 * Math.PI;
    const E = solveKepler(M, def.e);
    const xp = a * (Math.cos(E) - def.e);
    const yp = a * Math.sqrt(1 - def.e * def.e) * Math.sin(E);
    return perifocalToEqj(xp, yp, def);
  }
  const aAbs = def.q / (def.e - 1);
  const n = K_GAUSS / Math.pow(aAbs, 1.5);
  const M = n * (jd - def.tpJd);
  const H = solveHyperbolicKepler(M, def.e);
  const xp = aAbs * (def.e - Math.cosh(H));
  const yp = aAbs * Math.sqrt(def.e * def.e - 1) * Math.sinh(H);
  return perifocalToEqj(xp, yp, def);
}

export function cometState(def: CometDef, date: Date): CometState {
  const helioEqjAU = cometHelioEqjAU(def, date);
  return { helioEqjAU, rAU: Math.hypot(helioEqjAU.x, helioEqjAU.y, helioEqjAU.z) };
}

/** Distanza dalla Terra in AU. */
export function cometEarthDistanceAU(def: CometDef, date: Date, earthHelioEqjAU: Vec3): number {
  const p = cometHelioEqjAU(def, date);
  return Math.hypot(
    p.x - earthHelioEqjAU.x,
    p.y - earthHelioEqjAU.y,
    p.z - earthHelioEqjAU.z,
  );
}

/** Giorno giuliano -> Date. */
export function jdToDate(jd: number): Date {
  return new Date((jd - 2440587.5) * 86400000);
}

/** Prossimo passaggio al perielio (solo orbite ellittiche). */
export function nextPerihelionDate(def: CometDef, date: Date): Date | null {
  const period = cometPeriodDays(def);
  if (!(period > 0)) return null;
  const jd = julianDay(date);
  const k = Math.ceil((jd - def.tpJd) / period);
  return jdToDate(def.tpJd + k * period);
}

/** Campiona l'orbita completa (ellittica) o il tratto entro `maxAU` (iperbolica). */
export function sampleCometOrbitEqjAU(def: CometDef, maxAU = 60, samples = 160): Vec3[] {
  const out: Vec3[] = [];
  if (def.e < 1) {
    const a = cometSemimajorAU(def);
    if (a > maxAU) return out;
    for (let k = 0; k < samples; k++) {
      const E = (2 * Math.PI * k) / samples;
      const xp = a * (Math.cos(E) - def.e);
      const yp = a * Math.sqrt(1 - def.e * def.e) * Math.sin(E);
      out.push(perifocalToEqj(xp, yp, def));
    }
    return out;
  }
  const aAbs = def.q / (def.e - 1);
  // r = aAbs * (e cosh H - 1) <= maxAU
  const coshMax = (maxAU / aAbs + 1) / def.e;
  if (!(coshMax > 1)) return out;
  const hMax = Math.acosh(coshMax);
  for (let k = 0; k < samples; k++) {
    const H = -hMax + (2 * hMax * k) / (samples - 1);
    const xp = aAbs * (def.e - Math.cosh(H));
    const yp = aAbs * Math.sqrt(def.e * def.e - 1) * Math.sinh(H);
    out.push(perifocalToEqj(xp, yp, def));
  }
  return out;
}

/** Distanza dal perielio / quota in km (per la UI). */
export function auToKm(au: number): number {
  return au * AU_KM;
}
