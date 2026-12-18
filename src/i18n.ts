// Testi UI in italiano, pronti per essere tradotti (chiave -> stringa).
export const it = {
  appTitle: 'Planetarium',
  appSubtitle: 'Sistema Solare in tempo reale',

  hudDate: 'Data e ora (UTC)',
  hudSpeed: 'Velocità',
  hudFocus: 'Corpo selezionato',
  hudDistance: 'Distanza camera',
  hudSunDistance: 'Distanza dal Sole',
  hudPaused: 'In pausa',

  panelBodies: 'Corpi celesti',
  panelOptions: 'Opzioni',
  groupStar: 'Stella',
  groupPlanets: 'Pianeti',
  groupDwarfs: 'Pianeti nani',
  groupMoons: 'Satelliti',
  groupEarthMoons: 'Satellite della Terra',
  groupMarsMoons: 'Satelliti di Marte',
  groupJupiterMoons: 'Satelliti di Giove',
  groupSaturnMoons: 'Satelliti di Saturno',
  groupNeptuneMoons: 'Satelliti di Nettuno',

  optOrbits: 'Orbite',
  optLabels: 'Etichette',
  optRealScale: 'Scala reale',
  optFreeFly: 'Volo libero (WASD)',
  optClouds: 'Nuvole terrestri',
  optNightLights: 'Luci notturne',
  optMoonLight: 'Luce lunare',

  tlPlay: 'Play',
  tlPause: 'Pausa',
  tlNow: 'Adesso',
  tlDateLabel: 'Vai a data/ora (UTC)',
  tlRateLabel: 'Time-lapse',
  tlRate1: '1×',
  tlRate60: '1 min/s',
  tlRate3600: '1 h/s',
  tlRate86400: '1 g/s',
  tlRateMonth: '1 mese/s',
  tlRateYear: '1 anno/s',
  tlRateCentury: '1 secolo/s',

  focusHint: 'Clicca un corpo nella scena o nella lista per avvicinarti.',
  backToSystem: 'Vista sistema',
  loading: 'Caricamento…',
  approxOrbit: 'Orbita approssimata',
  realEphemeris: 'Effemeridi astronomiche (astronomy-engine)',
  freeFlyHelp: 'WASD: muoviti · Q/E: su/giu · Shift: veloce · Esc: esci',
  credits:
    'Texture: Solar System Scope (CC BY 4.0) · Effemeridi: astronomy-engine (MIT) · Dati: NASA/JPL',
  scaleCompressed: 'Scala compressa per leggibilità',
  scaleReal: 'Scala reale 1:1',
} as const;

export type StringKey = keyof typeof it;
export const t = (k: StringKey): string => it[k];
