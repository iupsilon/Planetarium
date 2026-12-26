# Planetarium — 3D Solar System

## [▶ Try Planetarium live](https://iupsilon.github.io/Planetarium/)

No install needed: the app runs directly in your browser.

Browser-based 3D Solar System explorer: real positions and phases, orbits,
artificial satellites from TLE, dwarf planets, 20 selectable minor bodies,
procedural asteroid and Kuiper belts, comet tails, NASA/Solar System Scope
textures, Earth night lights, moonlight, eclipses, Saturn's rings, «Orbital
data» panel with axial tilt and perturbation estimates, adaptive quality,
time-lapse, scrubbable timeline with event markers, 15 languages and
ephemerides/events computed in Web Workers.

**Live documentation and gallery:** [iupsilon.github.io/Planetarium/docs/](https://iupsilon.github.io/Planetarium/docs/)
— also available locally at `docs/index.html` (Vite: `http://127.0.0.1:5173/docs/`).

[![Earth, Sun and planets with the Orbital data panel open](docs/screenshots/terra-sole-pianeti.jpg)](docs/index.html)

## Snapshots

All images are real captures of the running app; click to open them, or visit
the [documentation page](docs/index.html) for the full gallery.

| | |
| --- | --- |
| [![Earth day and night](docs/screenshots/terra-giorno-notte.jpg)](docs/screenshots/terra-giorno-notte.jpg) | [![Saturn and its rings](docs/screenshots/saturno-anelli.jpg)](docs/screenshots/saturno-anelli.jpg) |
| Earth, terminator and night lights | Saturn and its rings |
| [![Jupiter and the Galilean moons](docs/screenshots/giove-lune.jpg)](docs/screenshots/giove-lune.jpg) | [![Comet 2P/Encke](docs/screenshots/cometa-encke.jpg)](docs/screenshots/cometa-encke.jpg) |
| Jupiter and the Galilean moons | 2P/Encke at perihelion |
| [![Solar System overview](docs/screenshots/sistema-solare.jpg)](docs/screenshots/sistema-solare.jpg) | [![Earth, Sun and planets](docs/screenshots/terra-sole-pianeti.jpg)](docs/screenshots/terra-sole-pianeti.jpg) |
| Solar System overview | Earth, Sun and planets (2560×1080) |

## Getting started

```sh
npm install
npm run dev
```

Open `http://127.0.0.1:5173/`.

Other commands:

```sh
npm test             # unit tests (Vitest)
npm run test:e2e     # browser smoke test (headless Chromium via CDP)
npm run build        # type-check + static build into dist/
npm run preview      # preview the build at http://127.0.0.1:4173/
```

`npm run test:e2e` requires Chromium in PATH (`chromium`) or
`CHROMIUM=/path/to/chrome npm run test:e2e`.

## Controls

- **Orbit**: drag with the left mouse button.
- **Zoom**: mouse wheel.
- **Focus**: click a body or an entry in the left list (planets, moons, 20 minor
  bodies among asteroids, trans-Neptunian objects and the Kuiper belt,
  artificial satellites, comets).
  List categories are collapsible with counts (planets open at startup); the
  focused body's group opens and scrolls into view automatically. Orbits of
  minor bodies appear only when focused.
- **Body search**: ` / ` moves the cursor to the search field; filters by name,
  id, category and group (e.g. `moons jupiter`, `satellites`), opens groups with
  results and shows the count; `Enter` or `↓` enters the first result, `Esc`
  clears. In the list `↑`/`↓`/`Home`/`End` move focus among visible entries.
- **Panel**: list and cards scroll; options, quality selector, `System view`
  reset button, footer and timeline stay visible even without fullscreen. Below
  700px the panel becomes a drawer opened from «Bodies», closed by the backdrop
  or `Esc`, with larger touch targets and safe-area padding.
- **Orbital data**: card in the top-right corner, collapsed by default with two
  key values (open state persisted in `localStorage`); expanded, it shows
  distance from the Sun and Earth, light time, orbital speed, apparent diameter,
  illumination, period, rotation, axial tilt, surface gravity, mean orbital
  elements (semi-major axis, eccentricity, inclination, node, periapsis
  argument, mean anomaly), north pole and a Newtonian estimate of the dominant
  perturbation; for satellites, altitude, mean TLE elements, TLE age and epoch.
- **Quality**: `Graphics quality` selector (`Auto`, `High`, `Medium`, `Low`).
  `Auto` lowers pixel ratio and LOD detail when measured FPS drops, and raises
  them again only after stable high FPS; the choice is saved in `localStorage`.
- **Free pan**: right-button drag, or `Ctrl`/`Shift` + left button.
- **Free flight**: `F` toggles it; `WASD`/arrow keys to move, `Q`/`E` to
  descend/ascend, `Shift` to accelerate, drag to look, `P` for pointer lock,
  mouse wheel to move forward/backward, `Esc` to exit.
- **Time**: `Space` pause/resume.
- **Timeline**: drag the bar to move through time (pauses playback); dragging
  past the edge scrolls the window with the date. Markers show solar eclipses
  (circle), lunar eclipses (square) and comet perihelia (diamond), with snapping
  near markers; click a marker to jump to the event with focus on the body
  (re-enables `Comets` if needed); `⏮`/`⏭` go to the previous or next event; the
  `Window` selector chooses the visible range (±30 days, ±6 months, ±1 year,
  ±5 years, ±20 years).
- **Orbits**: `O`; **labels**: `L`; **minor belts**: `Minor belts` toggle
  (procedural main belt and Kuiper belt).
- **Comet tails**: blue ion tail and warm dust tail pointing away from the Sun;
  activity fades between 3 and 6 AU and disappears beyond that.
- **System view**: `System view` button in the panel.
- **Next eclipse**: `☀ Next solar eclipse` and `🌙 Next lunar eclipse` buttons
  in the timeline; they jump to the peak, pause and focus Earth or the Moon.

## Shared state via URL

Supported parameters: `t` (ISO UTC), `focus` (body, satellite or comet id),
`mode=real`, `rate`, `paused=1`, `orbits=0`, `labels=0`, `clouds=0`, `night=0`,
`moon=0`, `sats=0`, `comets=0`, `belts=0`, `fly=1`, `quality` (`auto`, `high`,
`medium`, `low`), `lang` (locale code, takes priority over `localStorage`).

Example:

```text
http://127.0.0.1:5173/?focus=saturn&t=2024-06-21T12:00:00Z&rate=86400
http://127.0.0.1:5173/?focus=earth&t=2027-08-02T10:06:00Z&paused=1
http://127.0.0.1:5173/?lang=ar
```

## Languages

Italian by default, then `en`, `es`, `fr`, `de`, `pt`, `nl`, `pl`, `ru`,
`zh-Hans`, `ja`, `ko`, `ar`, `sv`, `tr`. The selector is in the left panel (native
names); the choice is saved in `localStorage` (`planetarium.locale`) and
mirrored in `?lang=`, `<html lang>` and `dir` (Arabic RTL). Non-Italian locales
are dynamic chunks; common names, descriptions and formats use `Intl`, while
proper names stay unchanged.

## Accuracy

- Sun, planets, Moon, Pluto, Jovian moons and major satellites:
  `astronomy-engine` (VSOP87/ELP2000).
- Dwarf planets and minor moons: approximate Keplerian elements, marked `≈`.
- Artificial satellites: real TLEs (CelesTrak snapshot 2026-12-18) with SGP4
  within ±30 days of the epoch; beyond that, two-body Keplerian fallback from
  mean TLE elements (shown in the info card as `Kepler (TLE beyond 30 d)`).
- Comets: JPL SBDB orbital elements propagated as two-body orbits; no planetary
  perturbations, marked `≈`.
- Selectable minor bodies (Vesta, Pallas, Hygiea, Juno, Eros, Psyche, Ida,
  Bennu, Arrokoth, Quaoar, Orcus, Varuna, Apophis, Itokawa, Ryugu, Mathilde,
  Eunomia, Sedna, Gonggong, Salacia): approximate J2000 Keplerian elements,
  marked `≈`.
- Perturbation values are didactic Newtonian differential-acceleration estimates
  relative to the body's parent or the Sun. They do not modify ephemerides.
- Procedural belts: 1,500 particles for the main belt (2.1–3.3 AU) and 1,000
  for the Kuiper belt (30–50 AU), deterministic two-body Keplerian orbits.
- Ephemerides and SGP4 run in a Web Worker; if the worker is unavailable, the
  client uses a synchronous fallback with per-date caching.
- Compressed scale for readability with `Real scale` toggle (100 units/AU).
- Date/time limited to years 0001–4000 UTC.


## Documentation

- [`docs/index.html`](docs/index.html) — complete documentation, getting started,
  controls, URL state, languages, architecture, accuracy and snapshot gallery.
- `docs/00-PIANO.md` — stack, architecture, technical choices.
- `docs/01-INTERVISTA.md` — project questions and defaults.
- `public/textures/` — 2k textures (Solar System Scope, CC BY 4.0) with offline
  procedural fallback.

## License

- **Code and documentation:** GNU Affero General Public License v3.0 only
  (`AGPL-3.0-only`), see [`LICENSE`](LICENSE).
- **Textures** in `public/textures/`: Solar System Scope, CC BY 4.0.
- **Third-party dependencies:** their respective licenses (MIT for Three.js,
  astronomy-engine and satellite.js).
