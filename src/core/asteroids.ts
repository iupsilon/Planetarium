// Fasce procedurali deterministiche: molti oggetti non selezionabili per dare
// densità visiva alla fascia principale (2,1–3,3 UA) e alla fascia di Kuiper
// (30–50 UA). Le posizioni usano elementi kepleriani sintetici e due passi di
// Newton (sufficienti per punti decorativi).

import { eclipticToEqj, julianDay, K_GAUSS, type Vec3 } from './ephemeris';

export interface BeltParticle {
  aAU: number;
  e: number;
  iRad: number;
  nodeRad: number;
  omegaRad: number;
  m0Rad: number;
  nRadDay: number;
  /** trigonometria degli angoli orbitali, precalcolata una sola volta */
  cw: number;
  sw: number;
  ci: number;
  si: number;
  cO: number;
  sO: number;
  color: [number, number, number];
}

const DEG = Math.PI / 180;
const JD_J2000 = 2451545.0;

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeParticle(
  aAU: number,
  e: number,
  iDeg: number,
  nodeDeg: number,
  omegaDeg: number,
  m0Deg: number,
): BeltParticle {
  const iRad = iDeg * DEG;
  const nodeRad = nodeDeg * DEG;
  const omegaRad = omegaDeg * DEG;
  return {
    aAU,
    e,
    iRad,
    nodeRad,
    omegaRad,
    m0Rad: m0Deg * DEG,
    nRadDay: K_GAUSS / Math.pow(aAU, 1.5),
    cw: Math.cos(omegaRad),
    sw: Math.sin(omegaRad),
    ci: Math.cos(iRad),
    si: Math.sin(iRad),
    cO: Math.cos(nodeRad),
    sO: Math.sin(nodeRad),
    color: [0.7, 0.7, 0.7],
  };
}

function makeAsteroidBelt(count: number): BeltParticle[] {
  const rnd = makeRng(0xa57e201d);
  const out: BeltParticle[] = [];
  for (let k = 0; k < count; k++) {
    // Distribuzione leggermente addensata tra 2,4 e 3,0 UA.
    const u = rnd();
    const a = 2.1 + (u < 0.72 ? Math.pow(rnd(), 0.85) * 0.9 : 0.9 + rnd() * 0.3);
    const e = Math.pow(rnd(), 1.7) * 0.2;
    const i = Math.pow(rnd(), 2.1) * 22;
    const p = makeParticle(
      a,
      e,
      i,
      rnd() * 360,
      rnd() * 360,
      rnd() * 360,
    );
    const warm = rnd();
    const lum = 0.55 + rnd() * 0.35;
    p.color = [
      lum * (0.86 + warm * 0.1),
      lum * (0.78 + warm * 0.12),
      lum * (0.64 + (1 - warm) * 0.18),
    ];
    out.push(p);
  }
  return out;
}

function makeKuiperBelt(count: number): BeltParticle[] {
  const rnd = makeRng(0x4b554950);
  const out: BeltParticle[] = [];
  for (let k = 0; k < count; k++) {
    // Componente fredda (bassa inclinazione) + componente eccitata.
    const hot = rnd() < 0.35;
    const a = 30 + rnd() * 20;
    const e = hot ? Math.pow(rnd(), 1.4) * 0.28 : Math.pow(rnd(), 2) * 0.08;
    const i = hot ? 8 + Math.pow(rnd(), 1.6) * 24 : Math.pow(rnd(), 1.8) * 8;
    const p = makeParticle(
      a,
      e,
      i,
      rnd() * 360,
      rnd() * 360,
      rnd() * 360,
    );
    const blue = rnd();
    const lum = 0.42 + rnd() * 0.3;
    p.color = [
      lum * (0.64 + blue * 0.12),
      lum * (0.76 + blue * 0.1),
      lum * (0.86 + blue * 0.12),
    ];
    out.push(p);
  }
  return out;
}

export const ASTEROID_BELT: BeltParticle[] = makeAsteroidBelt(1500);
export const KUIPER_BELT: BeltParticle[] = makeKuiperBelt(1000);

/** Posizione eliocentrica EQJ (AU) di una particella della fascia. */
export function beltPositionEqjAU(p: BeltParticle, date: Date, out?: Vec3): Vec3 {
  return beltPositionEqjAtJdAU(p, julianDay(date), out);
}

/** Variante con giorno giuliano già calcolato (loop sulle fasce). */
export function beltPositionEqjAtJdAU(p: BeltParticle, jd: number, out?: Vec3): Vec3 {
  const M = p.m0Rad + p.nRadDay * (jd - JD_J2000);
  // Stima iniziale + due passi di Newton: errore << 1e-6 rad per e <= 0.28.
  let E = M + p.e * Math.sin(M) + 0.5 * p.e * p.e * Math.sin(2 * M);
  for (let k = 0; k < 2; k++) {
    const d = (E - p.e * Math.sin(E) - M) / (1 - p.e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-9) break;
  }
  const xp = p.aAU * (Math.cos(E) - p.e);
  const yp = p.aAU * Math.sqrt(1 - p.e * p.e) * Math.sin(E);
  const x1 = xp * p.cw - yp * p.sw;
  const y1 = xp * p.sw + yp * p.cw;
  const y2 = y1 * p.ci;
  const z2 = y1 * p.si;
  const eqj = eclipticToEqj({ x: x1 * p.cO - y2 * p.sO, y: x1 * p.sO + y2 * p.cO, z: z2 });
  if (out) {
    out.x = eqj.x;
    out.y = eqj.y;
    out.z = eqj.z;
    return out;
  }
  return eqj;
}
