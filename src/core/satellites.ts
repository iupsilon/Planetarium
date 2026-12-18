// Satelliti artificiali noti attorno alla Terra.
// TLE reali (CelesTrak, snapshot 2026-12-18) propagati con SGP4 (satellite.js).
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

export interface SatelliteState {
  /** offset geocentrico EQJ in AU */
  offsetEqjAU: Vec3;
  altitudeKm: number;
  speedKmS: number;
  periodMin: number;
  epoch: Date;
  tleAgeDays: number;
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

const satRecs = new Map<string, satellite.SatRec>();

function getSatRec(def: SatDef): satellite.SatRec {
  let rec = satRecs.get(def.id);
  if (!rec) {
    rec = satellite.twoline2satrec(def.line1, def.line2);
    satRecs.set(def.id, rec);
  }
  return rec;
}

function jdToDate(jd: number): Date {
  return new Date((jd - 2440587.5) * 86400000);
}

/** Periodo orbitale in minuti ricavato dal moto medio TLE. */
export function satellitePeriodMin(def: SatDef): number {
  const rec = getSatRec(def);
  if (!(rec.no > 0)) return 0;
  return (2 * Math.PI) / rec.no;
}

/** Stato del satellite alla data indicata (offset EQJ relativo alla Terra). */
export function satelliteStateEqj(def: SatDef, date: Date): SatelliteState | null {
  const rec = getSatRec(def);
  const pv = satellite.propagate(rec, date);
  if (!pv.position || typeof pv.position === 'boolean') return null;
  const p = pv.position;
  const v = pv.velocity && typeof pv.velocity !== 'boolean' ? pv.velocity : null;

  // TEME (ECI) -> equatoriali di data -> equatoriali J2000 (EQJ)
  const time = Astronomy.MakeTime(date);
  const rot = Astronomy.Rotation_EQD_EQJ(time);
  const eqj = Astronomy.RotateVector(rot, new Astronomy.Vector(p.x, p.y, p.z, time));

  const gmst = satellite.gstime(date);
  const geo = satellite.eciToGeodetic(p, gmst);
  const epoch = jdToDate(rec.jdsatepoch);

  return {
    offsetEqjAU: {
      x: eqj.x / AU_KM,
      y: eqj.y / AU_KM,
      z: eqj.z / AU_KM,
    },
    altitudeKm: geo.height,
    speedKmS: v ? Math.hypot(v.x, v.y, v.z) : 0,
    periodMin: rec.no > 0 ? (2 * Math.PI) / rec.no : 0,
    epoch,
    tleAgeDays: (date.getTime() - epoch.getTime()) / 86400000,
  };
}

/** Posizione geocentrica EQJ in AU (utile ai test e alla UI). */
export function satelliteOffsetEqjAU(def: SatDef, date: Date): Vec3 | null {
  return satelliteStateEqj(def, date)?.offsetEqjAU ?? null;
}

/** Campiona un'orbita completa a partire da `date` (offset EQJ geocentrici). */
export function sampleSatelliteOrbit(def: SatDef, date: Date, samples = 72): Vec3[] {
  const rec = getSatRec(def);
  if (!(rec.no > 0)) return [];
  const periodMs = ((2 * Math.PI) / rec.no) * 60000;
  const out: Vec3[] = [];
  for (let k = 0; k < samples; k++) {
    const t = new Date(date.getTime() + (periodMs * k) / samples);
    const s = satelliteStateEqj(def, t);
    if (s) out.push(s.offsetEqjAU);
  }
  return out;
}
