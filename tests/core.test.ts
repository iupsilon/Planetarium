import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BODIES, getBody } from '../src/core/bodies';
import { SimClock } from '../src/core/clock';
import {
  COMET_BY_ID,
  cometHelioEqjAU,
  cometPeriodDays,
  cometState,
  jdToDate,
  sampleCometOrbitEqjAU,
} from '../src/core/comets';
import { nextLunarEclipse, nextSolarEclipse } from '../src/core/eclipses';
import { ASTEROID_BELT, KUIPER_BELT, beltPositionEqjAU } from '../src/core/asteroids';
import { timelineEventsInRange } from '../src/core/events';
import { buildEphemerisFrame } from '../src/core/frame';
import {
  SAT_BY_ID,
  makeSatelliteFrame,
  sampleSatelliteOrbit,
  satellitePositionEqjAU,
  satelliteStateEqj,
} from '../src/core/satellites';
import {
  bodyHelioEqj,
  earthIlluminationFromMoon,
  eclipticToEqj,
  ephemerisSnapshot,
  gmstRadians,
  len3,
  moonIllumination,
  moonOffsetEqj,
  orbitalPeriodDays,
  sampleOrbitEqj,
  solveKepler,
  sub3,
  vec3,
} from '../src/core/ephemeris';
import {
  AU_KM,
  displayHelio,
  displayMoonOffset,
  displayOrbitRadius,
  displayRadius,
  eqjToScene,
  formatRate,
} from '../src/core/scale';
import { rateToSlider, sliderToRate } from '../src/ui/ui';
import {
  angularDiameterDeg,
  bodyOrbitalSpeedKmS,
  illuminationFraction,
  lightTimeFromSunSec,
  orbitalSpeedKmS,
} from '../src/core/astroMetrics';

const D = (iso: string) => new Date(iso);

describe('catalogo corpi e texture', () => {
  it('ha 35 corpi con id unici e genitori validi', () => {
    expect(BODIES.length).toBe(35);
    const ids = new Set(BODIES.map((b) => b.id));
    expect(ids.size).toBe(35);
    for (const b of BODIES) {
      if (b.kind === 'moon') {
        expect(b.parent).toBeTruthy();
        expect(ids.has(b.parent!)).toBe(true);
      }
    }
    expect(getBody('moon').parent).toBe('earth');
    expect(getBody('titan').parent).toBe('saturn');
  });

  it('tutte le texture richieste esistono in public/textures', () => {
    const root = fileURLToPath(new URL('../public/textures/', import.meta.url));
    const needed = new Set<string>([
      '2k_earth_nightmap.jpg',
      '2k_earth_clouds.jpg',
      '2k_earth_specular_map.jpg',
      '2k_saturn_ring_alpha.png',
    ]);
    for (const b of BODIES) if (b.texture) needed.add(b.texture);
    for (const f of needed) expect(existsSync(root + f), `manca ${f}`).toBe(true);
  });
});

describe('effemeridi', () => {
  it('Terra: distanza eliocentrica nel range reale, afelio > perielio', () => {
    const jan = len3(bodyHelioEqj('earth', D('2024-01-03T00:00:00Z')));
    const jul = len3(bodyHelioEqj('earth', D('2024-07-05T00:00:00Z')));
    expect(jan).toBeGreaterThan(0.98);
    expect(jan).toBeLessThan(0.986);
    expect(jul).toBeGreaterThan(1.015);
    expect(jul).toBeLessThan(1.018);
  });

  it('Luna: distanza geocentrica tra ~356.000 e ~407.000 km', () => {
    let min = Infinity;
    let max = 0;
    for (let i = 0; i < 60; i++) {
      const d = new Date(Date.UTC(2024, 0, 1) + i * 0.5 * 86400000);
      const km = len3(moonOffsetEqj(getBody('moon'), d)) * AU_KM;
      min = Math.min(min, km);
      max = Math.max(max, km);
    }
    expect(min).toBeGreaterThan(355000);
    expect(min).toBeLessThan(365000);
    expect(max).toBeGreaterThan(402000);
    expect(max).toBeLessThan(408000);
  });

  it('Lune di Giove: distanze medie vicine ai valori reali (JupiterMoons)', () => {
    const expectedKm: Record<string, number> = {
      io: 421800,
      europa: 671100,
      ganymede: 1070400,
      callisto: 1882700,
    };
    for (const [id, mean] of Object.entries(expectedKm)) {
      let sum = 0;
      for (let i = 0; i < 24; i++) {
        const d = new Date(Date.UTC(2024, 0, 1) + i * 86400000);
        sum += len3(moonOffsetEqj(getBody(id), d)) * AU_KM;
      }
      const avg = sum / 24;
      expect(avg, id).toBeGreaterThan(mean * 0.97);
      expect(avg, id).toBeLessThan(mean * 1.03);
    }
  });

  it('fase lunare: novilunio 8 apr 2024 e plenilunio 25 mar 2024', () => {
    const newMoon = D('2024-04-08T18:21:00Z');
    const phaseNew = moonIllumination(
      bodyHelioEqj('earth', newMoon),
      moonOffsetEqj(getBody('moon'), newMoon),
    );
    expect(phaseNew).toBeLessThan(0.01);
    const fullMoon = D('2024-03-25T07:00:00Z');
    const phaseFull = moonIllumination(
      bodyHelioEqj('earth', fullMoon),
      moonOffsetEqj(getBody('moon'), fullMoon),
    );
    expect(phaseFull).toBeGreaterThan(0.99);
  });

  it('earthshine: Terra piena vista dalla Luna al novilunio', () => {
    const newMoon = D('2024-04-08T18:21:00Z');
    const v = earthIlluminationFromMoon(
      bodyHelioEqj('earth', newMoon),
      moonOffsetEqj(getBody('moon'), newMoon),
    );
    expect(v).toBeGreaterThan(0.99);
  });

  it('eclissi solare 8 apr 2024: Luna vicina alla direzione del Sole', () => {
    const d = D('2024-04-08T18:21:00Z');
    const earth = bodyHelioEqj('earth', d);
    const moon = bodyHelioEqj('moon', d);
    const toSun = { x: -earth.x, y: -earth.y, z: -earth.z };
    const toMoon = sub3(moon, earth);
    const cos =
      (toSun.x * toMoon.x + toSun.y * toMoon.y + toSun.z * toMoon.z) /
      (len3(toSun) * len3(toMoon));
    expect(cos).toBeGreaterThan(0.9999);
  });

  it('satelliti artificiali: ISS e Tiangong in orbita bassa (SGP4)', () => {
    const d = D('2026-12-18T12:00:00Z');
    const iss = SAT_BY_ID.get('sat-iss')!;
    const st = satelliteStateEqj(iss, d);
    expect(st).not.toBeNull();
    const rKm = len3(st!.offsetEqjAU) * AU_KM;
    expect(rKm).toBeGreaterThan(6700);
    expect(rKm).toBeLessThan(7000);
    expect(st!.altitudeKm).toBeGreaterThan(340);
    expect(st!.altitudeKm).toBeLessThan(480);
    expect(st!.speedKmS).toBeGreaterThan(7);
    expect(st!.speedKmS).toBeLessThan(8);
    expect(st!.periodMin).toBeGreaterThan(90);
    expect(st!.periodMin).toBeLessThan(96);

    const css = SAT_BY_ID.get('sat-css')!;
    const stCss = satelliteStateEqj(css, d);
    expect(stCss).not.toBeNull();
    expect(len3(stCss!.offsetEqjAU) * AU_KM).toBeGreaterThan(6600);

    const orbit = sampleSatelliteOrbit(iss, d, 24);
    expect(orbit.length).toBe(24);
    for (const p of orbit) expect(len3(p) * AU_KM).toBeGreaterThan(6600);

    const im = SAT_BY_ID.get('sat-iss')!;
    expect(im.line1.startsWith('1 ')).toBe(true);
  });

  it('satelliti: fallback kepleriano O(1) lontano dall\'epoca TLE', () => {
    const epoch = D('2026-12-18T12:00:00Z');
    const iss = SAT_BY_ID.get('sat-iss')!;
    const goes = SAT_BY_ID.get('sat-goes16')!;
    const near = satelliteStateEqj(iss, new Date(epoch.getTime() + 10 * 86400000));
    expect(near?.mode).toBe('sgp4');

    const farDate = D('2126-12-18T12:00:00Z');
    const goesFar = satelliteStateEqj(goes, farDate);
    expect(goesFar?.mode).toBe('kepler');
    const goesR = len3(goesFar!.offsetEqjAU) * AU_KM;
    expect(goesR).toBeGreaterThan(42000);
    expect(goesR).toBeLessThan(42300);
    expect(goesFar!.altitudeKm).toBeGreaterThan(30000);
    expect(goesFar!.speedKmS).toBeGreaterThan(2.5);
    expect(goesFar!.speedKmS).toBeLessThan(4);

    const issFar = satelliteStateEqj(iss, farDate);
    expect(issFar?.mode).toBe('kepler');
    expect(len3(issFar!.offsetEqjAU) * AU_KM).toBeGreaterThan(6600);
    expect(len3(issFar!.offsetEqjAU) * AU_KM).toBeLessThan(7100);
    expect(issFar!.speedKmS).toBeGreaterThan(6);
    expect(issFar!.speedKmS).toBeLessThan(9);

    const frame = makeSatelliteFrame(farDate);
    const pos = satellitePositionEqjAU(goes, farDate, frame)!;
    expect(pos.mode).toBe('kepler');
    expect(pos.offsetEqjAU.x).toBeCloseTo(goesFar!.offsetEqjAU.x, 12);
    expect(pos.offsetEqjAU.y).toBeCloseTo(goesFar!.offsetEqjAU.y, 12);
    expect(pos.offsetEqjAU.z).toBeCloseTo(goesFar!.offsetEqjAU.z, 12);

    const orbit = sampleSatelliteOrbit(goes, farDate, 72);
    expect(orbit.length).toBe(72);
    for (const p of orbit) {
      const r = len3(p) * AU_KM;
      expect(r).toBeGreaterThan(42000);
      expect(r).toBeLessThan(42300);
    }
  });

  it('comete: perielio, orbite ellittiche/iperboliche e sampling', () => {
    const encke = COMET_BY_ID.get('comet-2p')!;
    expect(cometPeriodDays(encke) / 365.25).toBeCloseTo(3.3, 1);
    const tp = jdToDate(encke.tpJd);
    const near = cometState(encke, new Date(tp.getTime() + 60000));
    expect(near.rAU).toBeCloseTo(encke.q, 2);
    const orbit = sampleCometOrbitEqjAU(encke, 60, 40);
    expect(orbit.length).toBe(40);
    expect(len3(orbit[0])).toBeCloseTo(encke.q, 3);

    const hyp = COMET_BY_ID.get('comet-c2023a3')!;
    expect(cometPeriodDays(hyp)).toBe(0);
    const now = cometState(hyp, D('2026-12-18T00:00:00Z'));
    expect(Number.isFinite(now.rAU)).toBe(true);
    expect(now.rAU).toBeGreaterThan(0);
    const hOrbit = sampleCometOrbitEqjAU(hyp, 60, 32);
    expect(hOrbit.length).toBe(32);
    for (const p of hOrbit) expect(len3(p)).toBeLessThanOrEqual(60.1);

    for (const c of COMET_BY_ID.values()) {
      const s = cometState(c, D('2026-12-18T00:00:00Z'));
      expect(Number.isFinite(s.rAU)).toBe(true);
      expect(s.rAU).toBeGreaterThan(0);
    }
  });

  it('trova le prossime eclissi solare e lunare dal 18 dic 2026', () => {
    const from = D('2026-12-18T00:00:00Z');
    const solar = nextSolarEclipse(from);
    expect(solar.kind).toBe('solar');
    expect(solar.type).toBe('anulare');
    expect(solar.peak.toISOString()).toBe('2027-02-06T15:59:32.957Z');
    expect(solar.obscuration).toBeGreaterThan(0.8);
    expect(solar.latitude).toBeLessThan(0);
    expect(solar.longitude).toBeLessThan(0);

    const lunar = nextLunarEclipse(from);
    expect(lunar.kind).toBe('lunar');
    expect(lunar.type).toBe('penombrale');
    expect(lunar.peak.toISOString()).toBe('2027-02-20T23:12:44.142Z');
  });

  it('timeline eventi: eclissi e periheli ordinati nell\'intervallo', () => {
    const start = D('2027-01-01T00:00:00Z');
    const end = D('2028-01-01T00:00:00Z');
    const events = timelineEventsInRange(start, end);
    expect(events.length).toBeGreaterThan(4);
    for (let i = 1; i < events.length; i++) {
      expect(events[i].timeMs).toBeGreaterThanOrEqual(events[i - 1].timeMs);
    }
    for (const e of events) {
      expect(e.timeMs).toBeGreaterThanOrEqual(start.getTime());
      expect(e.timeMs).toBeLessThanOrEqual(end.getTime());
      expect(e.label.length).toBeGreaterThan(3);
    }
    const kinds = new Set(events.map((e) => e.kind));
    expect(kinds.has('solar')).toBe(true);
    expect(kinds.has('lunar')).toBe(true);
    expect(kinds.has('perihelion')).toBe(true);
    expect(events.find((e) => e.kind === 'solar')?.focusId).toBe('earth');
    expect(events.find((e) => e.kind === 'lunar')?.focusId).toBe('moon');
    expect(events.find((e) => e.kind === 'perihelion')?.focusId).toMatch(/^comet-/);

    // Nessun evento duplicato anche su intervalli lunghi (es. many periheli).
    const longEvents = timelineEventsInRange(D('2027-01-01T00:00:00Z'), D('2047-01-01T00:00:00Z'), 1000);
    const keys = longEvents.map((e) => `${e.kind}:${e.timeMs}:${e.label}`);
    expect(new Set(keys).size, 'eventi duplicati').toBe(keys.length);
    for (let i = 1; i < longEvents.length; i++) {
      expect(longEvents[i].timeMs).toBeGreaterThan(longEvents[i - 1].timeMs);
    }
    expect(longEvents.filter((e) => e.kind === 'perihelion').length).toBeGreaterThan(4);
    expect(timelineEventsInRange(D('2027-01-02T00:00:00Z'), D('2027-01-01T00:00:00Z')).length).toBe(0);
  });

  it('corpi minori nominati: catalogo kepleriano e posizioni eliocentriche valide', () => {
    const date = D('2026-12-18T00:00:00Z');
    for (const id of ['vesta', 'pallas', 'psyche', 'bennu', 'arrokoth', 'quaoar', 'orcus', 'varuna']) {
      const def = getBody(id);
      expect(def.approximate).toBe(true);
      expect(def.model).toBe('kepler');
      const r = len3(bodyHelioEqj(id, date));
      expect(r, id).toBeGreaterThan(0.5);
      expect(r, id).toBeLessThan(60);
    }
  });

  it('frame condiviso: corpi, comete e satelliti coerenti con i moduli core', () => {
    const date = D('2026-12-18T12:00:00Z');
    const frame = buildEphemerisFrame(date);
    expect(frame.timeMs).toBe(date.getTime());
    expect(frame.helio.size).toBe(BODIES.length);
    expect(frame.moonOffsets.size).toBe(9);
    expect(frame.comets.size).toBe(COMET_BY_ID.size);
    expect(frame.satellites.size).toBe(10);
    for (const b of BODIES) expect(frame.helio.get(b.id), b.id).toBeDefined();
    const encke = COMET_BY_ID.get('comet-2p')!;
    const cf = frame.comets.get('comet-2p')!;
    const cs = cometHelioEqjAU(encke, date);
    expect(cf.x).toBeCloseTo(cs.x, 12);
    expect(cf.y).toBeCloseTo(cs.y, 12);
    expect(cf.z).toBeCloseTo(cs.z, 12);
    const iss = SAT_BY_ID.get('sat-iss')!;
    const st = satelliteStateEqj(iss, date)!;
    const sf = frame.satellites.get('sat-iss')!;
    expect(sf.mode).toBe('sgp4');
    expect(sf.offsetEqjAU.x).toBeCloseTo(st.offsetEqjAU.x, 12);
    expect(sf.altitudeKm).toBeCloseTo(st.altitudeKm, 9);
    expect(sf.speedKmS).toBeCloseTo(st.speedKmS, 9);
  });

  it('fasce procedurali: particelle deterministiche e posizioni entro le fasce', () => {
    expect(ASTEROID_BELT.length).toBeGreaterThan(1000);
    expect(KUIPER_BELT.length).toBeGreaterThan(500);
    const date = D('2026-12-18T00:00:00Z');
    for (const p of [ASTEROID_BELT[0], ASTEROID_BELT[500], ASTEROID_BELT[1499]]) {
      const pos = beltPositionEqjAU(p, date);
      const r = len3(pos);
      expect(r).toBeGreaterThan(2.1 * (1 - p.e));
      expect(r).toBeLessThan(3.3 * (1 + p.e));
    }
    for (const p of [KUIPER_BELT[0], KUIPER_BELT[500], KUIPER_BELT[999]]) {
      const pos = beltPositionEqjAU(p, date);
      const r = len3(pos);
      expect(r).toBeGreaterThan(30 * (1 - p.e));
      expect(r).toBeLessThan(50 * (1 + p.e));
    }
    const out = { x: 0, y: 0, z: 0 };
    const a = beltPositionEqjAU(ASTEROID_BELT[10], date, out);
    expect(a).toBe(out);
    expect(Number.isFinite(out.x)).toBe(true);
  });

  it('pianeti nani: posizioni vicine ai vettori JPL Horizons (2024-01-01)', () => {
    // Vettori eclittici J2000 dal servizio Horizons (SSD/JPL), riga 2460310.5 TDB.
    const horizonsEcl: Record<string, [number, number, number]> = {
      ceres: [-1.095912564240655, -2.530434208107046, 0.1218180944897234],
      eris: [85.55567818672922, 38.83038942448066, -18.18333308292705],
      makemake: [-46.09778356606478, -7.483462524227042, 24.36558590184933],
      haumea: [-38.00931246503655, -22.31456988936641, 23.63365560938058],
    };
    const date = D('2024-01-01T00:00:00Z');
    for (const [id, [x, y, z]] of Object.entries(horizonsEcl)) {
      const expected = eclipticToEqj({ x, y, z });
      const got = bodyHelioEqj(id, date);
      const err = len3(sub3(got, expected));
      expect(err, `${id}: ${err.toFixed(4)} UA`).toBeLessThan(0.15);
    }
  });

  it('GMST coerente con la rotazione terrestre e istantanea condivisa completa', () => {
    const j2000 = D('2000-01-01T12:00:00Z');
    const g0 = gmstRadians(j2000);
    expect(g0).toBeGreaterThan(4.88);
    expect(g0).toBeLessThan(4.91);
    const gAfterSiderealDay = gmstRadians(new Date(j2000.getTime() + 86164.0905 * 1000));
    const mod = Math.atan2(Math.sin(gAfterSiderealDay - g0), Math.cos(gAfterSiderealDay - g0));
    expect(Math.abs(mod)).toBeLessThan(0.001);
    const snap = ephemerisSnapshot(D('2024-06-21T12:00:00Z'));
    expect(snap.helio.size).toBe(35);
    expect(snap.moonOffsets.size).toBe(9);
    for (const b of BODIES) expect(snap.helio.get(b.id), b.id).toBeDefined();
    const jm = moonOffsetEqj(getBody('io'), D('2024-06-21T12:00:00Z'));
    const shared = snap.moonOffsets.get('io')!;
    expect(shared.x).toBeCloseTo(jm.x, 12);
    expect(shared.y).toBeCloseTo(jm.y, 12);
    expect(shared.z).toBeCloseTo(jm.z, 12);
  });

  it('solveKepler converge e orbite campionate coerenti', () => {
    const E = solveKepler(1.2, 0.3);
    expect(Math.abs(E - 0.3 * Math.sin(E) - 1.2)).toBeLessThan(1e-10);
    for (const id of ['earth', 'mars', 'ceres', 'eris', 'haumea', 'titan']) {
      const def = getBody(id);
      const pts = sampleOrbitEqj(def, D('2024-01-01T00:00:00Z'), 64);
      expect(pts.length, id).toBe(64);
      for (const p of pts) expect(Number.isFinite(len3(p)) && len3(p) > 0, id).toBe(true);
      expect(orbitalPeriodDays(def)).toBeGreaterThan(0);
    }
    expect(orbitalPeriodDays(getBody('earth'))).toBeCloseTo(365.256, 1);
    expect(orbitalPeriodDays(getBody('moon'))).toBeCloseTo(27.32, 1);
  });
});

describe('orologio di simulazione', () => {
  it('avanza con rate, rispetta pausa e seek', () => {
    const clock = new SimClock(D('2024-01-01T00:00:00Z'));
    clock.setRate(60);
    clock.tick(1000);
    expect(clock.now().toISOString()).toBe('2024-01-01T00:01:00.000Z');
    clock.pause();
    clock.tick(1000);
    expect(clock.now().toISOString()).toBe('2024-01-01T00:01:00.000Z');
    clock.play();
    clock.seek(D('2030-06-15T12:00:00Z'));
    expect(clock.now().toISOString()).toBe('2030-06-15T12:00:00.000Z');
    clock.toggle();
    expect(clock.isPaused()).toBe(true);
  });

  it('limita il rate massimo e ignora delta negativi', () => {
    const clock = new SimClock(D('2024-01-01T00:00:00Z'));
    clock.setRate(1e30);
    expect(clock.getRate()).toBe(SimClock.MAX_RATE);
    clock.setRate(1);
    clock.tick(-5000);
    expect(clock.now().toISOString()).toBe('2024-01-01T00:00:00.000Z');
  });

  it('clampa seek e tick estremi senza date non valide', () => {
    const clock = new SimClock(D('2024-01-01T00:00:00Z'));
    clock.seek(D('9999-12-31T23:59:59Z'));
    expect(clock.now().toISOString()).toBe('4000-12-31T23:59:59.999Z');
    expect(() => clock.now().toISOString()).not.toThrow();
    clock.seek(D('0000-01-01T00:00:00Z'));
    expect(clock.now().toISOString()).toBe('0001-01-01T00:00:00.000Z');
    clock.setRate(SimClock.MAX_RATE);
    clock.seek(D('3999-01-01T00:00:00Z'));
    clock.tick(1000);
    expect(clock.now().getTime()).toBe(SimClock.MAX_MS);
    clock.seek(D('2024-01-01T00:00:00Z'));
    clock.tick(1000);
    expect(clock.now().getUTCFullYear()).toBe(2124);
  });
});

describe('scale e proiezioni', () => {
  it('raggio orbitale compresso monotono e scala reale lineare', () => {
    const radii = [0.39, 1, 5.2, 30, 100].map((au) => displayOrbitRadius(au, 'compressed'));
    for (let i = 1; i < radii.length; i++) expect(radii[i]).toBeGreaterThan(radii[i - 1]);
    expect(displayOrbitRadius(1, 'compressed')).toBeCloseTo(200, 6);
    expect(displayOrbitRadius(2, 'real')).toBeCloseTo(200, 6);
    expect(displayRadius(6371, 'compressed')).toBeGreaterThan(1);
    expect(displayRadius(6371, 'real')).toBeLessThan(0.01);
  });

  it('mantiene la direzione EQJ e converte in scena Y-up', () => {
    const p = { x: 1, y: 2, z: 3 };
    expect(eqjToScene(p)).toEqual({ x: 1, y: 3, z: -2 });
    const s = displayHelio(p, 'compressed');
    const d = displayHelio(p, 'real');
    const norm = (v: { x: number; y: number; z: number }) => {
      const l = Math.hypot(v.x, v.y, v.z);
      return { x: v.x / l, y: v.y / l, z: v.z / l };
    };
    expect(norm(s).x).toBeCloseTo(norm(d).x, 10);
    expect(norm(s).y).toBeCloseTo(norm(d).y, 10);
  });

  it('formatRate e slider velocità restano nei limiti del clock', () => {
    expect(formatRate(1)).toContain('tempo reale');
    expect(formatRate(86400)).toContain('g/s');
    expect(formatRate(86400 * 365.25 * 100)).toContain('secoli/s');
    expect(sliderToRate(1000)).toBeCloseTo(SimClock.MAX_RATE, 3);
    expect(sliderToRate(99999)).toBe(SimClock.MAX_RATE);
    expect(sliderToRate(0)).toBe(1);
    expect(rateToSlider(SimClock.MAX_RATE)).toBeCloseTo(1000, 6);
    expect(sliderToRate(rateToSlider(1000))).toBeCloseTo(1000, 6);
    expect(rateToSlider(sliderToRate(500))).toBeCloseTo(500, 6);
  });

  it('offset delle lune fuori dal disco del genitore', () => {
    const parentRadiusKm = getBody('earth').radiusKm;
    const parentDisp = displayRadius(parentRadiusKm, 'compressed');
    const rel = { x: 384400 / AU_KM, y: 0, z: 0 };
    const off = displayMoonOffset(rel, parentRadiusKm, parentDisp, 'compressed');
    expect(Math.hypot(off.x, off.y, off.z)).toBeGreaterThan(parentDisp * 1.5);
    const real = displayMoonOffset(rel, parentRadiusKm, parentDisp, 'real');
    const parentDispReal = displayRadius(parentRadiusKm, 'real');
    expect(Math.hypot(real.x, real.y, real.z)).toBeCloseTo((384400 / AU_KM) * 100, 5);
    expect(Math.hypot(real.x, real.y, real.z)).toBeGreaterThan(parentDispReal * 10);
  });
});


describe('metriche astronomiche del pannello dati', () => {
  it('calcola illuminazione, diametro apparente e tempo luce', () => {
    expect(illuminationFraction(vec3(1, 0, 0), vec3(0, 0, 0))).toBeCloseTo(1, 12);
    expect(illuminationFraction(vec3(1, 0, 0), vec3(2, 0, 0))).toBeCloseTo(0, 12);
    expect(illuminationFraction(vec3(1, 0, 0), vec3(1, 1, 0))).toBeCloseTo(0.5, 12);
    expect(illuminationFraction(vec3(0, 0, 0), vec3(1, 0, 0))).toBeNull();
    expect(angularDiameterDeg(696340, 1)).toBeCloseTo(0.533, 2);
    expect(angularDiameterDeg(0, 1)).toBeNull();
    expect(lightTimeFromSunSec(1)).toBeCloseTo(499.0048, 3);
  });

  it('stima la velocità orbitale terrestre reale', () => {
    const date = D('2026-12-25T00:00:00Z');
    const speed = bodyOrbitalSpeedKmS('earth', date);
    expect(speed).not.toBeNull();
    expect(speed!).toBeGreaterThan(29.2);
    expect(speed!).toBeLessThan(30.4);
    const moon = getBody('moon');
    const moonSpeed = orbitalSpeedKmS((d) => moonOffsetEqj(moon, d), date);
    expect(moonSpeed!).toBeGreaterThan(0.9);
    expect(moonSpeed!).toBeLessThan(1.2);
  });
});
