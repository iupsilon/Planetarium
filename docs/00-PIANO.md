# Planetarium — piano tecnico (v1, implementato)

Obiettivo: navigatore 3D del sistema solare in tempo reale, con effemeridi accurate,
orbite visibili, controllo data/ora, time-lapse, camera libera e focus sui corpi,
texture realistiche, luci notturne della Terra, luce lunare.

Stato repo: app implementata in `src/`, test in `tests/`, build Vite in `dist/`.
Macchina: Linux x86_64, 8 core, 31 GB RAM, GPU Intel Iris Xe (Mesa 26.3,
OpenGL 4.6, Vulkan disponibile), nessuna GPU dedicata.

## 1. Stack consigliato

| Livello | Scelta | Perché |
|---|---|---|
| Runtime | Browser (WebGL2 via Three.js) | iterazione shader immediata, gira su questa iGPU, distribuzione banale (URL o Tauri dopo) |
| Linguaggio | TypeScript + Vite 8 | tipi sulle effemeridi, HMR, build statica |
| Render | Three.js 0.187 | materiali, shader GLSL, texture, post-processing già pronti |
| Effemeridi | `astronomy-engine` 2.1.19 (MIT) | posizioni Sole/Luna/pianeti + lune principali, VSOP87/ELP2000, vettori equatoriali/eclittici; nessun server |
| Satelliti artificiali | `satellite.js` 5.x (MIT) | propagazione SGP4 da TLE reali inclusi come snapshot |
| Stato UI | segnali semplici (o `svelte` opzionale) | pannelli data/ora, time-lapse, focus |
| Test | Vitest | confronto posizioni contro effemeridi JPL di riferimento |

Alternative scartate:
- **Rust + Bevy/wgpu**: più performance e precisione f64, ma shader + UI + asset pipeline costano 3–5× il tempo per lo stesso risultato visivo. Migrazione successiva possibile (la matematica resta).
- **C++/OpenGL raw**: nessun vantaggio qui, solo lavoro.
- **Unity/Godot**: ottimi, ma texture/shader custom e licenze asset più scomode; Godot 4 resta valida se serve desktop nativo.

## 2. Problema centrale: scala

Distanze 1e8–1e9 km contro raggi 1e3–7e4 km. Rapporto ~1e5.
Soluzioni da adottare insieme:

1. **Floating origin**: la camera è sempre a (0,0,0); i corpi si posizionano in coordinate
   relative alla camera (o al corpo focalizzato) in f64 lato CPU, poi cast a f32 per la GPU.
2. **Logarithmic depth buffer** (`logarithmicDepthBuffer: true`) per lo z-buffer su 12 ordini di grandezza.
3. **Scala visiva configurabile**: raggio pianeti × `kRadius` (default ~10–50), distanze × `kDist`
   con opzione di compressione logaritmica o "vera scala" per didattica.
4. **LOD**: sfera base 64×64 segmenti vicino, 16×16 lontano; transizione per distanza.
5. **Billboard di sicurezza**: oltre una soglia, marker + etichetta al posto della sfera (evita puntini invisibili).

## 3. Effemeridi e orbite

- `astronomy-engine` dà vettori equatoriali (J2000) per Sole, Luna, Mercurio…Nettuno, Plutone
  e lune (Io, Europa, Ganimede, Callisto, Titano, Tritone, ecc. — verificare copertura per lune minori).
- Pipeline per frame: `simTime` (Date) → vettore per corpo → matrice locale.
- **Orbita disegnata**: due modalità
  - *analitica*: elementi kepleriani (a, e, i, Ω, ω, M) → ellisse campionata 256 punti, aggiornata su cambio epoca;
  - *empirica*: campionamento delle posizioni reali su ±1 periodo (gestisce perturbazioni e lune).
  Default: empirica per le lune, analitica per i pianeti.
- Verifica accuratezza: test contro tabelle JPL Horizons (errore atteso < 1 arcmin per i pianeti).

## 4. Tempo

`SimClock { epochUtc, rateSecondsPerSecond, paused }`.
- `rate` a preset: 1× (reale), 60×, 3600× (1 h/s), 86400× (1 d/s), 2.6e6× (1 mese/s), 3.15e7× (1 anno/s) + slider.
- Input data/ora: `<input type="datetime-local">` + pulsante "adesso" + preset (equinozio, eclissi note).
- Il time-lapse non deve far esplodere l'integrazione: posizioni calcolate per istante assoluto, non integrate → nessun drift.
- Scrub temporale: trascinamento su timeline = salto assoluto.

## 5. Rendering realistico

### Terra (requisito chiave)
Shader custom su sfera:
- `dayColor = texture(dayMap, uv) * max(dot(N, L), 0)`
- `nightColor = texture(nightLights, uv) * smoothstep(0.05, -0.15, dot(N, L))` (luci solo lato notte)
- termine morbido del terminatore (penombra) per evitare taglio netto
- specular oceani da mask acqua + roughness
- nuvole: layer sfera a raggio ×1.005, alpha da texture cloud, illuminate dallo stesso L
- atmosfera: shell a raggio ×1.02, Fresnel + scattering approssimato (blu sul bordo, arancio al terminatore)
- eclissi: ombra della Luna proiettata (cono) → oscuramento locale, e viceversa ombra Terra sulla Luna

### Luna e "riflesso"
- Luna: albedo (map), normal map, no atmosfera, earthshine sul lato buio (emissive tenue modulata dalla fase terrestre)
- Luce lunare sulla Terra: fill light direzionale dal vettore Luna→Terra, colore freddo, intensità ∝ fase lunare × albedo. Serve a vedere i notturni "illuminati di luna".

### Altri corpi
- Mercurio/Marte: map + normal + bump crateri; Marte con calotte e tempeste di sabbia opzionali
- Giove/Saturno: bande da texture + turbolenza procedurale leggera; Saturno con anelli (mesh anulare, texture radiali con alpha, ombra dell'ombra del pianeta sugli anelli)
- Venere: nuvole giallastre, nessuna superficie visibile
- Urano/Nettuno: tinte uniformi + bande deboli
- Sole: emissive + bloom + corona sprite; luce principale dello scene graph
- Stelle di fondo: catalogo HYG (≈120k stelle) come punti con colore da B-V

### Asset (licenze)
- NASA Blue Marble / Black Marble (pubblico dominio)
- Solar System Scope textures (CC BY 4.0) — 2k/8k per pianeti e lune
- HYG star database (CC BY-SA 4.0)
- Preprocessing offline: conversione in `KTX2`/basis o WebP, mipmap, generazione normal map se assenti

## 6. Camera e interazione

- `OrbitControls` potenziato: orbita attorno al corpo focalizzato, non all'origine
- Doppio click / click su corpo → focus con transizione interpolata (0.8 s ease)
- Zoom: distanza minima = raggio × 1.5, massima = 50 UA; velocità zoom ∝ distanza (log)
- Free-fly opzionale (WASD) per "muovermi" come chiesto
- HUD: nome corpo, distanza dalla camera, distanza dal Sole, fase, tempo trascorso
- Mini-mappa / lista corpi laterale con ricerca

## 7. Architettura file

```
src/
  main.ts
  core/clock.ts          # SimClock, rate, seek
  core/ephemeris.ts      # wrapper astronomy-engine, cache per istante
  core/scale.ts          # conversioni AU/km → unità scena, floating origin
  scene/bodies.ts        # definizione corpi (dati statici: raggio, rotazione, texture)
  scene/sun.ts
  scene/planet.ts        # mesh + LOD
  scene/earth.ts         # shader giorno/notte/atmosfera
  scene/moon.ts
  scene/rings.ts
  scene/orbits.ts
  scene/stars.ts
  shaders/earth.vert|frag, atmosphere.frag, rings.frag
  ui/panel.ts            # data/ora, rate, focus, toggles
  ui/hud.ts
assets/textures/…
docs/
```

## 8. Milestone

| # | Contenuto | Verifica |
|---|---|---|
| M0 | Vite+TS+Three, sfera, camera, log-depth | `npm run dev` apre scena |
| M1 | Effemeridi reali pianeti + orbite + focus | test posizioni vs Horizons |
| M2 | Clock, data/ora, time-lapse, timeline | test rate e seek |
| M3 | Texture pianeti + Sole + stelle | screenshot |
| M4 | Terra giorno/notte/luci città/atmosfera | screenshot terminatore |
| M5 | Lune principali + luce lunare + earthshine | screenshot fase |
| M6 | Anelli Saturno, eclissi, LOD, polish | screenshot + perf > 45 fps |
| M7 | Packaging (build statica, opz. Tauri desktop) | artefatto |

## 9. Rischi

- Precisione `f32` a distanze enormi → mitigato da floating origin
- Lune minori non coperte da `astronomy-engine` → fallback elementi kepleriani approssimati, dichiarato in UI
- Texture 8k su iGPU (Iris Xe, memoria condivisa) → default 2k, 8k opzionale
- WebGL2 vs WebGPU: WebGPU darebbe compute shader, ma supporto ancora variabile → WebGL2 ora
- Accuratezza vs bellezza: posizioni reali, dimensioni scalate → toggle "scala reale"

## 10. Decisioni aperte (intervista)

Vedi domande in chat / `docs/01-INTERVISTA.md`.

## 11. Stato implementato (v1)

Implementato e verificato con `tsc --noEmit`, `vitest run` (26 test) e build Vite:

- **Core**: `src/core/clock.ts` (SimClock, preset 1×…1 secolo/s, pausa, seek),
  `bodies.ts` (35 corpi selezionabili: 23 naturali — Sole, 8 pianeti, Luna,
  8 lune principali, 5 nane — + 12 oggetti minori; elementi kepleriani
  approssimati marcati `≈` per lune minori, nane e oggetti minori),
  `minorBodies.ts` (Vesta, Pallas, Hygiea, Juno, Eros, Psyche, Ida, Bennu,
  Arrokoth, Quaoar, Orcus, Varuna), `asteroids.ts` (fasce procedurali),
  `satellites.ts` (10 satelliti artificiali con TLE reali e SGP4),
  `comets.ts` (8 comete con elementi JPL SBDB, orbite ellittiche/iperboliche),
  `events.ts` (eclissi solari/lunari e periheli cometari per la timeline),
  `frame.ts` + `workers/ephemeris.worker.ts` + `ephemerisClient.ts`
  (effemeridi in Web Worker, fallback sincrono con cache),
  `workers/events.worker.ts` (eventi timeline in Web Worker),
  `ephemeris.ts`
  (`astronomy-engine`: HelioVector, GeoMoon, JupiterMoons, illuminazione Luna/Terra,
  GMST, campionamento orbite), `scale.ts` (compressione `200·AU^0.55` e raggi
  `0.28·km^0.30`, offset lune, modalità reale `100 u/AU`), `descriptions.ts`.
- **Scena**: `scene/solarSystem.ts` + `shaders.ts` con WebGL2, log-depth buffer,
  shader Terra (giorno/notte, luci città, nuvole, specular oceani, luce/glint lunare,
  ombra della Luna), Luna (earthshine + ombra Terra), Sole, atmosfere, anelli Saturno
  con ombra del pianeta, ombra del genitore sulle lune, stelle procedurali.
- **Camera**: `scene/camera.ts` con OrbitControls, focus animato, click-to-focus,
  volo libero WASD+mouse+rotella, reset vista.
- **UI**: `ui/ui.ts` + `style.css` in italiano: HUD, pannello corpi con gruppi
  comprimibili e conteggio, ricerca testuale per nome/id/categoria/gruppo con
  conteggi e stato vuoto, scorciatoia `/`, navigazione `↑`/`↓`/`Home`/`End`,
  opzioni (orbite, etichette, scala reale, nuvole, luci notturne, luce lunare,
  satelliti artificiali, comete, fasce minori, volo libero), scheda corpo,
  timeline con data/ora UTC, slider velocità, preset time-lapse, timeline
  scrubbabile con marcatori di evento e pulsanti
  **Prossima eclissi solare/lunare** (salto al picco, pausa automatica, focus su
  Terra o Luna). Stato condivisibile via URL (`t`, `focus`, `mode`, `rate`,
  `paused`, `orbits`, `labels`, `clouds`, `night`, `moon`, `sats`, `comets`,
  `belts`, `fly`).
- **Lato notte terrestre**: le luci delle città vengono estratte dalla Black Marble
  con una maschera di luminanza; il fondo bluastro della texture viene rimosso,
  così la parte in ombra resta nera. Il riflesso lunare è solo speculare sugli
  oceani. L'ombra della Luna durante un'eclissi solare azzera anche nuvole,
  atmosfera e luce diffusa, restando nera.
- **Asset**: texture 2k Solar System Scope in `public/textures/` (CC BY 4.0),
  fallback procedurale offline.
- **Test**: `tests/core.test.ts` su catalogo, effemeridi (perielio/afelio, distanze
  lune, fasi, earthshine, eclissi), confronto pianeti nani con vettori JPL Horizons,
  istantanea condivisa, GMST, orbite, limiti del clock, slider velocità, scale,
  ricerca della prossima eclissi solare/lunare, satelliti artificiali (SGP4/TLE:
  ISS, Tiangong, Hubble, NOAA-20, GOES-16, Terra, Landsat 9, Aqua, GPS, Envisat)
  e comete (Kepler: Halley, Encke, Pons-Brooks, Olbers, 67P, C/2023 A3,
  C/2024 G3, C/2025 A6), con orbite, ricerca, focus e scheda dedicata.
- **Layout sempre visibile**: pannello flessibile con lista scorrevole, opzioni,
  scheda e piè di pagina/reset sempre visibili; la timeline non copre il pannello
  e si compatta sotto i 1180px. Spazio verticale ridistribuito a favore della lista
  (pannello 268px, opzioni compatte su una riga per voce, scheda limitata e
  scorrevole): a 1440×757 la lista passa da ~90px a ~247px di altezza, con i
  pianeti tutti visibili; categorie collassate di default tranne i pianeti e
  intestazioni sticky.

### Comete e satelliti artificiali

- **Satelliti artificiali**: TLE reali (snapshot CelesTrak 2026-12-18) propagati
  con SGP4 (`satellite.js`) entro ±30 giorni dall'epoca, convertiti da TEME a
  equatoriali J2000. Oltre la finestra si usa un fallback kepleriano O(1) dagli
  elementi medi TLE (orbite sempre fluide nel time-lapse). Orbite geocentriche
  locali alla Terra (visibili con Terra o satellite focalizzato). Senza rete
  l'app usa lo snapshot incluso; l'accuratezza cala lontano dall'epoca TLE.
- **Prestazioni time-lapse**: il frame effemeridi completo (posizioni di corpi,
  comete e satelliti con quota/velocità) è calcolato nel Web Worker; il fallback
  sincrono riusa il frame per la stessa data. Un solo frame di rotazione EQD→EQJ
  condiviso da tutti i satelliti; orbite satellitari ricalcolate una alla volta
  per frame (round-robin, refresh 0,5 giorni simulati) e condivise come
  campionamento SGP4/Keplero senza allocazioni di stato completo. Il fallback
  O(1) elimina il costo del loop di risonanza deep-space di SGP4 (GOES-16:
  ~32 ms/chiamata a 100 anni dall'epoca, ~73.000 iterazioni; 72 campioni = oltre
  2 s). Le orbite cometarie si ricalcolano solo se visibili e al cambio di data o
  modalità; i toggle disattivano il rendering di satelliti, comete e fasce.
- **Comete**: elementi orbitali eliocentrici JPL SBDB, propagazione kepleriana a
  due corpi (ellittica e iperbolica), orbite eliocentriche centrate sul Sole.
  Approssimazione senza perturbazioni planetarie. Voci marcate `≈`.

### Timeline scrubbabile, oggetti minori, code e Web Worker

- **Timeline scrubbabile**: riga dedicata tra la data/ora e il time-lapse con
  pulsanti `⏮`/`⏭` (evento precedente/successivo, disabilitati senza eventi in
  quella direzione), slider assoluto (1000 passi), marcatori di evento per
  eclissi solari (cerchio), eclissi lunari (quadrato) e periheli cometari
  (rombo), aggancio vicino ai marcatori e selettore `Finestra` (±30 giorni,
  ±6 mesi, ±1 anno, ±5 anni, ±20 anni, con intervallo effettivo doppio).
  Trascinando oltre il bordo la finestra scorre con la data; il trascinamento
  mette in pausa e rimanda il ricalcolo dei marcatori al rilascio; il clic su un
  marcatore salta al picco, mette in pausa, focalizza il corpo e riattiva
  `Comete` se necessario. I marcatori hanno area cliccabile 24×24 px e roving
  tabindex con frecce/Home/End; lo slider espone data corrente via
  `aria-valuetext`. `events.ts` genera eventi unici e ordinati; il calcolo per
  la finestra corrente gira in `events.worker.ts` (fuori dal main thread), con
  fallback sincrono se il worker non è disponibile, e campionamento uniforme
  se superano il tetto (400).
- **Oggetti minori e fasce**: 12 corpi selezionabili in `minorBodies.ts`
  (asteroidi principali e oggetti transnettuniani, elementi kepleriani
  approssimati) e due nuvole procedurali deterministiche in `asteroids.ts`
  (1500 particelle fascia principale 2,1–3,3 UA; 1000 particelle fascia di
  Kuiper 30–50 UA). Trigonometria orbitale precalcolata per particella e giorno
  giuliano calcolato una volta per frame (`beltPositionEqjAtJdAU`), posizione
  aggiornata in un solo loop; `MinorBelts` salta il ricalcolo se il tempo e la
  modalità non cambiano. Le orbite degli oggetti minori nominati compaiono solo
  quando focalizzati per evitare confusione con le nuvole.
- **Code delle comete**: due coni additivi (ione blu stretto e polveri calde più
  larghi) orientati dal Sole verso la cometa, con lunghezza e opacità legate
  all'attività; attenuazione morbida tra 3 e 6 UA e scomparsa sotto 0,01.
- **Effemeridi in Web Worker**: `EphemerisClient` mantiene al massimo una
  richiesta in volo, ripete l'ultima data finché il frame aggiornato non arriva e
  usa un fallback sincrono con cache per data se il worker non parte.
- **Layout responsive**: HUD con larghezza massima entro il viewport, sottotitolo
  nascosto sotto 1100px, timeline compattata sotto 900px e 800px, crediti ridotti
  e nascosti sotto 520px di altezza; nessuna sovrapposizione tra pannello,
  HUD e timeline da 720×500 a 1440×757.
