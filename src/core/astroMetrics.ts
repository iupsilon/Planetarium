// Metriche astronomiche derivate per il pannello dati: fase, diametro
// apparente, velocità orbitale e gravità superficiale.

import { bodyHelioEqj, dot3, len3, norm3, sub3, type Vec3 } from './ephemeris';
import { AU_KM } from './scale';

const LIGHT_SECONDS_PER_AU = 499.004783836;
const SPEED_DT_MS = 60_000;

/** Frazione del disco illuminata vista dalla Terra, dato il vettore eliocentrico. */
export function illuminationFraction(helio: Vec3, earthHelio: Vec3): number | null {
  const toSunRaw = { x: -helio.x, y: -helio.y, z: -helio.z };
  const toObserverRaw = sub3(earthHelio, helio);
  if (len3(toSunRaw) < 1e-12 || len3(toObserverRaw) < 1e-12) return null;
  const cosPhase = dot3(norm3(toSunRaw), norm3(toObserverRaw));
  return Math.max(0, Math.min(1, (1 + cosPhase) / 2));
}

/** Diametro angolare apparente in gradi. */
export function angularDiameterDeg(radiusKm: number, distanceAU: number): number | null {
  if (!(radiusKm > 0) || !(distanceAU > 0)) return null;
  const km = distanceAU * AU_KM;
  return (2 * Math.atan(radiusKm / km) * 180) / Math.PI;
}

/** Tempo luce dal Sole in secondi. */
export function lightTimeFromSunSec(distanceAU: number): number {
  return distanceAU * LIGHT_SECONDS_PER_AU;
}

/** Velocità media da differenza centrale di una posizione (AU) nel tempo. */
export function orbitalSpeedKmS(
  sample: (date: Date) => Vec3,
  date: Date,
  dtMs = SPEED_DT_MS,
): number | null {
  try {
    const t = date.getTime();
    const before = sample(new Date(t - dtMs));
    const after = sample(new Date(t + dtMs));
    const delta = sub3(after, before);
    return (len3(delta) / (2 * (dtMs / 1000))) * AU_KM;
  } catch {
    return null;
  }
}

/** Scorciatoia per corpi naturali (eliocentrici). */
export function bodyOrbitalSpeedKmS(id: string, date: Date): number | null {
  return orbitalSpeedKmS((d) => bodyHelioEqj(id, d), date);
}

/** Gravità superficiale nota (m/s²); assente per corpi senza dato affidabile. */
export const SURFACE_GRAVITY: Record<string, number> = {
  sun: 274.0,
  mercury: 3.7,
  venus: 8.87,
  earth: 9.81,
  moon: 1.62,
  mars: 3.71,
  phobos: 0.0057,
  deimos: 0.003,
  jupiter: 24.79,
  io: 1.796,
  europa: 1.315,
  ganymede: 1.428,
  callisto: 1.235,
  saturn: 10.44,
  titan: 1.352,
  enceladus: 0.113,
  uranus: 8.87,
  neptune: 11.15,
  triton: 0.779,
  pluto: 0.62,
  charon: 0.288,
  ceres: 0.27,
  vesta: 0.22,
  eris: 0.82,
  makemake: 0.5,
  haumea: 0.44,
};
