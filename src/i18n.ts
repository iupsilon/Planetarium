// Testi UI in italiano, pronti per essere tradotti (chiave -> stringa).
export const it = {
  appTitle: 'Planetarium',
  appSubtitle: 'Sistema Solare in tempo reale',

  hudDistance: 'Distanza camera',
  hudSunDistance: 'Distanza dal Sole',
  hudPaused: 'In pausa',

  panelBodies: 'Corpi celesti',
  panelOptions: 'Opzioni',
  searchBodies: 'Cerca corpo…',
  groupPlanets: 'Pianeti',
  groupDwarfs: 'Pianeti nani',
  groupMoonsPrefix: 'Satelliti di',
  groupSatellites: 'Satelliti artificiali',
  groupComets: 'Comete',

  infoEarthDistance: 'Distanza dalla Terra',
  infoRadius: 'Raggio',
  infoPeriod: 'Periodo orbitale',
  infoRotation: 'Rotazione',
  infoAltitude: 'Quota',
  infoSpeed: 'Velocità',
  infoEpoch: 'Epoca TLE',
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

  backToSystem: 'Vista sistema',
  approxOrbit: 'Orbita approssimata',
  freeFlyHelp: 'WASD: muoviti · Q/E: su/giu · Shift: veloce · Esc: esci',
  credits:
    'Texture: Solar System Scope (CC BY 4.0) · Effemeridi: astronomy-engine (MIT) · Dati: NASA/JPL',
  scaleCompressed: 'Scala compressa per leggibilità',
  scaleReal: 'Scala reale 1:1',
} as const;

export type StringKey = keyof typeof it;
export const t = (k: StringKey): string => it[k];
