// Catalogo dei corpi celesti.
// Pianeti, Sole e Plutone: effemeridi astronomy-engine (VSOP87/ELP2000).
// Luna terrestre: GeoMoon (ELP2000). Lune di Giove: JupiterMoons.
// Pianeti nani e lune minori: elementi kepleriani J2000 approssimati (dichiarato in UI).

import { MINOR_BODIES } from './minorBodies';

export type BodyKind =
  | 'star'
  | 'planet'
  | 'dwarf'
  | 'moon'
  | 'satellite'
  | 'comet'
  | 'asteroid'
  | 'kuiper';
export type EphemerisModel =
  | 'astronomy'
  | 'geo-moon'
  | 'jupiter-moons'
  | 'kepler'
  | 'tle'
  | 'comet-kepler';

export interface KeplerElements {
  /** semiasse maggiore: AU per pianeti nani, km per lune */
  a: number;
  e: number;
  /** inclinazione in gradi */
  iDeg: number;
  /** argomento del pericentro in gradi (per i nani: rispetto al nodo) */
  omegaDeg: number;
  /** longitudine del nodo ascendente in gradi */
  nodeDeg: number;
  /** anomalia media a J2000 (JD 2451545.0) in gradi */
  m0Deg: number;
}

export interface BodyDef {
  id: string;
  name: string;
  kind: BodyKind;
  parent?: string;
  radiusKm: number;
  /** file in public/textures/ */
  texture?: string;
  /** tinta applicata alla texture */
  tint?: string;
  model: EphemerisModel;
  /** rotazione siderale in ore (negativa = retrograda) */
  rotationHours?: number;
  obliquityDeg?: number;
  /** polo nord IAU in coordinate equatoriali J2000 (per piani orbitali delle lune) */
  poleRaDeg?: number;
  poleDecDeg?: number;
  /** periodo orbitale in giorni (lune kepleriane; negativo = retrogrado) */
  periodDays?: number;
  elements?: KeplerElements;
  ring?: { texture: string; innerScale: number; outerScale: number };
  approximate?: boolean;
}

export const BODIES: BodyDef[] = [
  {
    id: 'sun',
    name: 'Sole',
    kind: 'star',
    radiusKm: 696340,
    texture: '2k_sun.jpg',
    model: 'astronomy',
    rotationHours: 609.12,
    obliquityDeg: 7.25,
    poleRaDeg: 286.13,
    poleDecDeg: 63.87,
  },
  {
    id: 'mercury',
    name: 'Mercurio',
    kind: 'planet',
    radiusKm: 2439.7,
    texture: '2k_mercury.jpg',
    model: 'astronomy',
    rotationHours: 1407.6,
    obliquityDeg: 0.034,
    poleRaDeg: 281.01,
    poleDecDeg: 61.42,
  },
  {
    id: 'venus',
    name: 'Venere',
    kind: 'planet',
    radiusKm: 6051.8,
    texture: '2k_venus_atmosphere.jpg',
    model: 'astronomy',
    rotationHours: -5832.5,
    obliquityDeg: 177.36,
    poleRaDeg: 272.76,
    poleDecDeg: 67.16,
  },
  {
    id: 'earth',
    name: 'Terra',
    kind: 'planet',
    radiusKm: 6371.0,
    texture: '2k_earth_daymap.jpg',
    model: 'astronomy',
    rotationHours: 23.9345,
    obliquityDeg: 23.4393,
    poleRaDeg: 0,
    poleDecDeg: 90,
  },
  {
    id: 'moon',
    name: 'Luna',
    kind: 'moon',
    parent: 'earth',
    radiusKm: 1737.4,
    texture: '2k_moon.jpg',
    model: 'geo-moon',
    periodDays: 27.321661,
    rotationHours: 655.72,
    obliquityDeg: 6.68,
    poleRaDeg: 269.9949,
    poleDecDeg: 66.5392,
  },
  {
    id: 'mars',
    name: 'Marte',
    kind: 'planet',
    radiusKm: 3389.5,
    texture: '2k_mars.jpg',
    model: 'astronomy',
    rotationHours: 24.6229,
    obliquityDeg: 25.19,
    poleRaDeg: 317.681,
    poleDecDeg: 52.887,
  },
  {
    id: 'phobos',
    name: 'Fobos',
    kind: 'moon',
    parent: 'mars',
    radiusKm: 11.267,
    texture: '2k_moon.jpg',
    tint: '#8a7f74',
    model: 'kepler',
    periodDays: 0.31891023,
    obliquityDeg: 0,
    poleRaDeg: 317.681,
    poleDecDeg: 52.887,
    elements: { a: 9376, e: 0.0151, iDeg: 1.08, omegaDeg: 0, nodeDeg: 0, m0Deg: 35 },
    approximate: true,
  },
  {
    id: 'deimos',
    name: 'Deimos',
    kind: 'moon',
    parent: 'mars',
    radiusKm: 6.2,
    texture: '2k_moon.jpg',
    tint: '#9a8f82',
    model: 'kepler',
    periodDays: 1.26244,
    obliquityDeg: 0,
    poleRaDeg: 317.681,
    poleDecDeg: 52.887,
    elements: { a: 23463, e: 0.00033, iDeg: 1.79, omegaDeg: 0, nodeDeg: 0, m0Deg: 190 },
    approximate: true,
  },
  {
    id: 'jupiter',
    name: 'Giove',
    kind: 'planet',
    radiusKm: 69911,
    texture: '2k_jupiter.jpg',
    model: 'astronomy',
    rotationHours: 9.925,
    obliquityDeg: 3.13,
    poleRaDeg: 268.057,
    poleDecDeg: 64.495,
  },
  {
    id: 'io',
    name: 'Io',
    kind: 'moon',
    parent: 'jupiter',
    radiusKm: 1821.6,
    texture: '2k_moon.jpg',
    tint: '#e8d27a',
    model: 'jupiter-moons',
    periodDays: 1.769137786,
    rotationHours: 42.459,
    obliquityDeg: 0,
  },
  {
    id: 'europa',
    name: 'Europa',
    kind: 'moon',
    parent: 'jupiter',
    radiusKm: 1560.8,
    texture: '2k_moon.jpg',
    tint: '#d8d2c4',
    model: 'jupiter-moons',
    periodDays: 3.551181,
    rotationHours: 85.228,
    obliquityDeg: 0,
  },
  {
    id: 'ganymede',
    name: 'Ganimede',
    kind: 'moon',
    parent: 'jupiter',
    radiusKm: 2634.1,
    texture: '2k_moon.jpg',
    tint: '#b7a99a',
    model: 'jupiter-moons',
    periodDays: 7.154553,
    rotationHours: 171.709,
    obliquityDeg: 0,
  },
  {
    id: 'callisto',
    name: 'Callisto',
    kind: 'moon',
    parent: 'jupiter',
    radiusKm: 2410.3,
    texture: '2k_moon.jpg',
    tint: '#8c8175',
    model: 'jupiter-moons',
    periodDays: 16.689018,
    rotationHours: 400.536,
    obliquityDeg: 0,
  },
  {
    id: 'saturn',
    name: 'Saturno',
    kind: 'planet',
    radiusKm: 58232,
    texture: '2k_saturn.jpg',
    model: 'astronomy',
    rotationHours: 10.656,
    obliquityDeg: 26.73,
    poleRaDeg: 40.589,
    poleDecDeg: 83.537,
    ring: { texture: '2k_saturn_ring_alpha.png', innerScale: 1.24, outerScale: 2.27 },
  },
  {
    id: 'titan',
    name: 'Titano',
    kind: 'moon',
    parent: 'saturn',
    radiusKm: 2574.7,
    texture: '2k_moon.jpg',
    tint: '#d9a659',
    model: 'kepler',
    periodDays: 15.945,
    obliquityDeg: 0.3,
    poleRaDeg: 40.589,
    poleDecDeg: 83.537,
    elements: { a: 1221870, e: 0.0288, iDeg: 0.35, omegaDeg: 0, nodeDeg: 0, m0Deg: 120 },
    approximate: true,
  },
  {
    id: 'uranus',
    name: 'Urano',
    kind: 'planet',
    radiusKm: 25362,
    texture: '2k_uranus.jpg',
    model: 'astronomy',
    rotationHours: -17.24,
    obliquityDeg: 97.77,
    poleRaDeg: 257.311,
    poleDecDeg: -15.175,
  },
  {
    id: 'neptune',
    name: 'Nettuno',
    kind: 'planet',
    radiusKm: 24622,
    texture: '2k_neptune.jpg',
    model: 'astronomy',
    rotationHours: 16.11,
    obliquityDeg: 28.32,
    poleRaDeg: 299.36,
    poleDecDeg: 43.46,
  },
  {
    id: 'triton',
    name: 'Tritone',
    kind: 'moon',
    parent: 'neptune',
    radiusKm: 1353.4,
    texture: '2k_moon.jpg',
    tint: '#c9b9c4',
    model: 'kepler',
    periodDays: -5.876854,
    poleRaDeg: 299.36,
    poleDecDeg: 43.46,
    elements: { a: 354759, e: 0.000016, iDeg: 0.2, omegaDeg: 0, nodeDeg: 0, m0Deg: 200 },
    approximate: true,
  },
  {
    id: 'pluto',
    name: 'Plutone',
    kind: 'dwarf',
    radiusKm: 1188.3,
    texture: '2k_moon.jpg',
    tint: '#c8a98b',
    model: 'astronomy',
    rotationHours: -153.29,
    obliquityDeg: 122.53,
    poleRaDeg: 132.993,
    poleDecDeg: -6.163,
  },
  {
    id: 'ceres',
    name: 'Cerere',
    kind: 'dwarf',
    radiusKm: 473,
    texture: '2k_ceres_fictional.jpg',
    model: 'kepler',
    rotationHours: 9.074,
    poleRaDeg: 291.418,
    poleDecDeg: 66.764,
    elements: {
      a: 2.766496024300083,
      e: 0.0783756699849459,
      iDeg: 10.58335815719593,
      omegaDeg: 73.92283991168259,
      nodeDeg: 80.49435873476236,
      m0Deg: 6.176672597391518,
    },
    approximate: true,
  },
  {
    id: 'eris',
    name: 'Eris',
    kind: 'dwarf',
    radiusKm: 1163,
    texture: '2k_eris_fictional.jpg',
    model: 'kepler',
    rotationHours: 378,
    elements: {
      a: 68.13986865232953,
      e: 0.4325050983099005,
      iDeg: 43.74050564207167,
      omegaDeg: 150.8448096449849,
      nodeDeg: 36.12852074096748,
      m0Deg: 194.2903409988061,
    },
    approximate: true,
  },
  {
    id: 'makemake',
    name: 'Makemake',
    kind: 'dwarf',
    radiusKm: 715,
    texture: '2k_makemake_fictional.jpg',
    model: 'kepler',
    rotationHours: 22.83,
    elements: {
      a: 45.37205778306652,
      e: 0.1645232903298804,
      iDeg: 29.00018553920375,
      omegaDeg: 296.280999193531,
      nodeDeg: 79.27490607393277,
      m0Deg: 139.7201624508065,
    },
    approximate: true,
  },
  {
    id: 'haumea',
    name: 'Haumea',
    kind: 'dwarf',
    radiusKm: 816,
    texture: '2k_haumea_fictional.jpg',
    model: 'kepler',
    rotationHours: 3.915,
    elements: {
      a: 42.9092576608669,
      e: 0.1999209495775122,
      iDeg: 28.20614176692052,
      omegaDeg: 240.5907776701739,
      nodeDeg: 121.9332385932479,
      m0Deg: 189.595269921221,
    },
    approximate: true,
  },
  ...MINOR_BODIES,
];

export const BODY_BY_ID: ReadonlyMap<string, BodyDef> = new Map(BODIES.map((b) => [b.id, b]));

export function getBody(id: string): BodyDef {
  const def = BODY_BY_ID.get(id);
  if (!def) throw new Error(`Corpo sconosciuto: ${id}`);
  return def;
}

export function moonsOf(parent: string): BodyDef[] {
  return BODIES.filter((b) => b.parent === parent);
}
