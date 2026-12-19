// Istantanea completa di un frame: corpi naturali, comete e satelliti.
// Condivisa tra main thread (fallback sincrono) e Web Worker.

import { COMETS, cometHelioEqjAU } from './comets';
import { ephemerisSnapshot, type Vec3 } from './ephemeris';
import {
  SATELLITES,
  makeSatelliteFrame,
  satelliteStateEqj,
  type SatellitePropagation,
} from './satellites';

export interface FrameSatellite {
  offsetEqjAU: Vec3;
  mode: SatellitePropagation;
  altitudeKm: number;
  speedKmS: number;
  periodMin: number;
  epochMs: number;
  tleAgeDays: number;
}

export interface EphemerisFrame {
  timeMs: number;
  helio: Map<string, Vec3>;
  moonOffsets: Map<string, Vec3>;
  comets: Map<string, Vec3>;
  satellites: Map<string, FrameSatellite>;
}

export function buildEphemerisFrame(date: Date): EphemerisFrame {
  const snap = ephemerisSnapshot(date);
  const comets = new Map<string, Vec3>();
  for (const c of COMETS) comets.set(c.id, cometHelioEqjAU(c, date));

  const satellites = new Map<string, FrameSatellite>();
  const frame = makeSatelliteFrame(date);
  for (const sat of SATELLITES) {
    const st = satelliteStateEqj(sat, date, frame);
    if (!st) continue;
    satellites.set(sat.id, {
      offsetEqjAU: st.offsetEqjAU,
      mode: st.mode,
      altitudeKm: st.altitudeKm,
      speedKmS: st.speedKmS,
      periodMin: st.periodMin,
      epochMs: st.epoch.getTime(),
      tleAgeDays: st.tleAgeDays,
    });
  }

  return {
    timeMs: date.getTime(),
    helio: snap.helio,
    moonOffsets: snap.moonOffsets,
    comets,
    satellites,
  };
}
