// Conversioni tra unità astronomiche reali e unità di scena.

import { formatNumber, t, tf } from '../i18n';
// Due modalità:
//  - 'compressed' (default): direzioni e fasi reali, raggi e distanze compressi
//    per leggibilità (pianeti visibili e orbite distinguibili).
//  - 'real': proporzioni 1:1 reali (100 unità = 1 UA, raggi in proporzione reale).

export type ScaleMode = 'compressed' | 'real';

export const AU_KM = 149_597_870.7;
export const REAL_UNITS_PER_AU = 100;

const COMPRESSED_DIST_COEF = 200; // raggio orbitale Terra = 200 unità
const COMPRESSED_DIST_EXP = 0.55;
const COMPRESSED_RADIUS_COEF = 0.28;
const COMPRESSED_RADIUS_EXP = 0.3;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const len3 = (v: Vec3): number => Math.hypot(v.x, v.y, v.z);

export function scale3(v: Vec3, k: number): Vec3 {
  return { x: v.x * k, y: v.y * k, z: v.z * k };
}

/** EQJ (x verso equinozio, y equatoriale, z polo nord celeste) -> coordinate di scena (Y alto). */
export function eqjToScene(v: Vec3): Vec3 {
  return { x: v.x, y: v.z, z: -v.y };
}

/** Raggio orbitale visualizzato a partire dalla distanza reale in AU. */
export function displayOrbitRadius(au: number, mode: ScaleMode): number {
  if (au <= 0) return 0;
  if (mode === 'real') return au * REAL_UNITS_PER_AU;
  return COMPRESSED_DIST_COEF * Math.pow(au, COMPRESSED_DIST_EXP);
}

/** Posizione eliocentrica (AU EQJ) -> posizione di scena: direzione reale, raggio compresso o reale. */
export function displayHelio(posAU: Vec3, mode: ScaleMode): Vec3 {
  const d = len3(posAU);
  if (d <= 1e-12) return { x: 0, y: 0, z: 0 };
  const out = displayOrbitRadius(d, mode);
  const k = out / d;
  return eqjToScene(scale3(posAU, k));
}

/** Raggio del corpo in unità di scena. */
export function displayRadius(radiusKm: number, mode: ScaleMode): number {
  if (mode === 'real') return (radiusKm / AU_KM) * REAL_UNITS_PER_AU;
  return COMPRESSED_RADIUS_COEF * Math.pow(radiusKm, COMPRESSED_RADIUS_EXP);
}

/**
 * Fattore di compressione dell'orbita di un satellite attorno al genitore:
 * dipende solo dal rapporto distanza/raggio del genitore, così i satelliti
 * restano fuori dal disco del pianeta e distinguibili.
 */
export function moonOrbitFactor(distKm: number, parentRadiusKm: number): number {
  const ratio = Math.max(distKm / parentRadiusKm, 1);
  return 1.6 + 1.3 * Math.log10(ratio);
}

/** Offset satellite (AU EQJ relativo al genitore) -> offset in unità di scena. */
export function displayMoonOffset(
  relAU: Vec3,
  parentRadiusKm: number,
  parentDisplayRadius: number,
  mode: ScaleMode,
): Vec3 {
  const dAU = len3(relAU);
  if (dAU <= 1e-15) return { x: 0, y: 0, z: 0 };
  if (mode === 'real') {
    return eqjToScene(scale3(relAU, REAL_UNITS_PER_AU));
  }
  const dKm = dAU * AU_KM;
  const target = parentDisplayRadius * moonOrbitFactor(dKm, parentRadiusKm);
  const k = target / dAU;
  return eqjToScene(scale3(relAU, k));
}

/** Formatta una velocità in unità leggibili nel locale attivo. */
export function formatRate(rate: number): string {
  if (rate === 1) return t('rateRealtime');
  const perSec = rate;
  const fmt = (v: number) => formatNumber(Number(v.toFixed(1)));
  if (perSec < 60) return `${fmt(perSec < 10 ? perSec : Math.round(perSec))}×`;
  if (perSec < 3600) return tf('rateMinSec', { v: fmt(perSec / 60) });
  if (perSec < 86400) return tf('rateHourSec', { v: fmt(perSec / 3600) });
  if (perSec < 86400 * 30) return tf('rateDaySec', { v: fmt(perSec / 86400) });
  if (perSec < 86400 * 365) return tf('rateMonthSec', { v: fmt(perSec / (86400 * 30.4375)) });
  if (perSec < 86400 * 365.25 * 100) return tf('rateYearSec', { v: fmt(perSec / (86400 * 365.25)) });
  return tf('rateCenturySec', { v: fmt(perSec / (86400 * 365.25 * 100)) });
}
