// Chiavi UI base in italiano e tipi condivisi per i locale.
export const it = {
  appTitle: 'Planetarium',
  appSubtitle: 'Sistema Solare in tempo reale',

  hudDistance: 'Distanza camera',
  hudSunDistance: 'Distanza dal Sole',
  hudPaused: 'In pausa',

  panelBodies: 'Corpi celesti',
  panelOptions: 'Opzioni',
  searchBodies: 'Cerca corpo…',
  searchClear: 'Pulisci ricerca',
  searchEmpty: 'Nessun corpo trovato',
  groupPlanets: 'Pianeti',
  groupDwarfs: 'Pianeti nani',
  groupMoonsPrefix: 'Satelliti di',
  groupSatellites: 'Satelliti artificiali',
  groupComets: 'Comete',
  groupAsteroids: 'Fascia asteroidi',
  groupKuiper: 'Fascia di Kuiper',

  infoEarthDistance: 'Distanza dalla Terra',
  infoRadius: 'Raggio',
  infoPeriod: 'Periodo orbitale',
  infoRotation: 'Rotazione',
  infoAltitude: 'Quota',
  infoSpeed: 'Velocità',
  infoEpoch: 'Epoca TLE',
  infoPropagation: 'Propagazione',
  propSgp4: 'SGP4 (TLE)',
  propKepler: 'Kepler (TLE oltre 30 g)',
  infoEccentricity: 'Eccentricità',
  infoNextPerihelion: 'Prossimo perielio',
  infoNotPeriodic: 'Non periodica',

  optOrbits: 'Orbite',
  optLabels: 'Etichette',
  optRealScale: 'Scala reale',
  optFreeFly: 'Volo libero (WASD)',
  optClouds: 'Nuvole terrestri',
  optNightLights: 'Luci notturne',
  optMoonLight: 'Luce lunare',
  optSatellites: 'Satelliti artificiali',
  optComets: 'Comete',
  optMinorBelts: 'Fasce minori',
  optLookSens: 'Sensibilità mouse',
  optZoomSens: 'Sensibilità zoom/pan',
  optQuality: 'Qualità grafica',
  qualityAuto: 'Automatica',
  qualityHigh: 'Alta',
  qualityMedium: 'Media',
  qualityLow: 'Bassa',

  tlPlay: 'Play',
  tlPause: 'Pausa',
  tlNow: 'Adesso',
  tlGo: 'Vai',
  tlDateLabel: 'Data/ora (UTC)',
  tlRateLabel: 'Time-lapse',
  tlRate1: '1×',
  tlRate60: '1 min/s',
  tlRate3600: '1 h/s',
  tlRate86400: '1 g/s',
  tlRateMonth: '1 mese/s',
  tlRateYear: '1 anno/s',
  tlRateCentury: '1 secolo/s',
  tlEvents: 'Eventi',
  tlNextSolarEclipse: '☀ Prossima eclissi solare',
  tlNextLunarEclipse: '🌙 Prossima eclissi lunare',
  tlScrubTitle: 'Trascina per spostarti nel tempo; i marcatori saltano agli eventi',
  tlPrevEvent: 'Evento precedente',
  tlNextEvent: 'Evento successivo',
  tlWindow: 'Finestra',
  tlWindow1m: '±30 g',
  tlWindow6m: '±6 mesi',
  tlWindow1y: '±1 anno',
  tlWindow5y: '±5 anni',
  tlWindow20y: '±20 anni',

  backToSystem: 'Vista sistema',
  approxOrbit: 'Orbita approssimata',
  freeFlyHelp: 'WASD: muoviti · Q/E: su/giù · Shift: veloce · Destro/Shift+drag: pan · P: pointer lock · Esc: esci',
  panelToggle: 'Corpi',
  credits:
    'Texture: Solar System Scope (CC BY 4.0) · Effemeridi: astronomy-engine (MIT) · Dati: NASA/JPL',
  dataPanelTitle: 'Dati orbitali',
  dataPanelToggle: 'Mostra o nascondi i dati orbitali',
  dpSunDistance: 'Distanza dal Sole',
  dpEarthDistance: 'Distanza dalla Terra',
  dpMoonDistance: 'Distanza dalla Luna',
  dpLightTime: 'Tempo luce dal Sole',
  dpOrbitalSpeed: 'Velocità orbitale',
  dpApparentDiameter: 'Diametro apparente',
  dpIllumination: 'Illuminazione',
  dpPeriod: 'Periodo orbitale',
  dpRotation: 'Rotazione',
  dpObliquity: 'Inclinazione assiale',
  dpGravity: 'Gravità superficiale',
  dpAltitude: 'Quota',
  dpTleAge: 'Età TLE',
  dpEpoch: 'Epoca TLE',
  dpRetrograde: 'retrograda',
  dpSemiMajorAxis: 'Semiasse maggiore',
  dpEccentricity: 'Eccentricità',
  dpInclination: 'Inclinazione orbitale',
  dpNode: 'Nodo ascendente',
  dpPerihelionArg: 'Argomento del pericentro',
  dpMeanAnomaly: 'Anomalia media',
  dpNorthPole: 'Polo nord (AR/Dec)',
  dpPerturbation: 'Perturbazione dominante',
  scaleCompressed: 'Scala compressa per leggibilità',
  scaleReal: 'Scala reale 1:1',
  pageTitle: 'Planetarium — Sistema Solare 3D',
  loadingEphemeris: 'Caricamento effemeridi e texture…',
  loadingTextures: 'Caricamento texture {done}/{total}…',
  loadingShaders: 'Compilazione shader…',
  loadError: 'Errore: {msg}',
  langLabel: 'Lingua',
  tlScrubLabel: 'Posizione nella finestra temporale',
  rateRealtime: '1× (tempo reale)',
  rateMinSec: '{v} min/s',
  rateHourSec: '{v} h/s',
  rateDaySec: '{v} g/s',
  rateMonthSec: '{v} mesi/s',
  rateYearSec: '{v} anni/s',
  rateCenturySec: '{v} secoli/s',
  fmtSeconds: '{v} s',
  fmtMinutes: '{v} min',
  fmtHours: '{v} h',
  fmtDays: '{v} g',
  fmtYearOne: '{v} anno',
  fmtYears: '{v} anni',
  fmtYearDaysOne: '{v} anno ({days} g)',
  fmtYearsDays: '{v} anni ({days} g)',
  fmtDurationHM: '{hours} h ({minutes} min)',
  fmtDistance: '{au} {unitAU} · {km} km',
  fmtDistanceAU: '{au} {unitAU}',
  fmtSceneUnits: '{v} u',
  unitAU: 'UA',
  eventEclipseSolar: 'Eclissi solare {type}',
  eventEclipseLunar: 'Eclissi lunare {type}',
  eclipseTotal: 'totale',
  eclipseAnnular: 'anulare',
  eclipsePartial: 'parziale',
  eclipsePenumbral: 'penombrale',
  eventPerihelion: '{name}: perielio',
} as const;

export type StringKey = keyof typeof it;
export type StringTable = Record<StringKey, string>;

export type LocaleCode = 'it' | 'en' | 'es' | 'fr' | 'de' | 'pt' | 'nl' | 'pl' | 'ru' | 'zh-Hans' | 'ja' | 'ko' | 'ar' | 'sv' | 'tr';

export interface LocaleData {
  strings: StringTable;
  /** Nomi localizzati dei corpi naturali (id -> nome). */
  names?: Record<string, string>;
  /** Descrizioni localizzate di corpi, satelliti e comete (id -> testo). */
  descriptions?: Record<string, string>;
}

export interface FullLocaleData extends LocaleData {
  names: Record<string, string>;
  descriptions: Record<string, string>;
}

export interface LocaleMeta {
  code: LocaleCode;
  nativeName: string;
  dir: 'ltr' | 'rtl';
}
