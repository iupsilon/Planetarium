# Planetarium — Sistema Solare 3D

Navigatore 3D del sistema solare nel browser: posizioni e fasi reali,
orbite, satelliti, pianeti nani, texture NASA/Solar System Scope, luci
notturne della Terra, luce lunare, eclissi, anelli di Saturno e time-lapse.

## Avvio

```sh
npm install
npm run dev
```

Apri `http://127.0.0.1:5173/`.

Altri comandi:

```sh
npm test       # test unitari (Vitest)
npm run build  # type-check + build statica in dist/
npm run preview
```

## Controlli

- **Orbita**: trascina con il tasto sinistro.
- **Zoom**: rotella del mouse.
- **Focus**: clic su un corpo celeste o voce nella lista a sinistra (pianeti, lune,
  satelliti artificiali, comete). Le categorie della lista sono comprimibili con
  conteggio (pianeti aperti all'avvio); il gruppo del corpo focalizzato si apre e
  scorre in vista automaticamente.
- **Ricerca corpi**: ` / ` porta il cursore nel campo di ricerca; filtra per nome,
  id, categoria e gruppo (es. `lune giove`, `satelliti`), apre i gruppi con risultati
  e indica il conteggio; `Invio` o `↓` entra nel primo risultato, `Esc` pulisce.
  Nella lista `↑`/`↓`/`Home`/`End` spostano il focus tra le voci visibili.
- **Pannello**: lista e schede scorrono; opzioni, reset `Vista sistema`, piè di
  pagina e timeline restano sempre visibili anche senza fullscreen.
- **Pan libero**: tasto destro trascinato, oppure `Ctrl`/`Shift` + tasto sinistro.
- **Volo libero**: `F` per attivare/disattivare; `WASD`/frecce per muoversi,
  `Q`/`E` per scendere/salire, `Shift` per accelerare, trascina per guardare,
  rotella per avanzare/indietreggiare, `Esc` per uscire.
- **Tempo**: `Spazio` pausa/riprendi.
- **Orbite**: `O`; **etichette**: `L`.
- **Vista sistema**: pulsante `Vista sistema` nel pannello.
- **Prossima eclissi**: pulsanti `☀ Prossima eclissi solare` e
  `🌙 Prossima eclissi lunare` nella timeline; saltano al picco, mettono in pausa
  e focalizzano Terra o Luna.

## Stato condiviso via URL

Parametri supportati: `t` (ISO UTC), `focus` (id corpo, satellite o cometa),
`mode=real`, `rate`, `paused=1`, `orbits=0`, `labels=0`, `clouds=0`, `night=0`,
`moon=0`, `sats=0`, `comets=0`, `fly=1`.

Esempio:

```text
http://127.0.0.1:5173/?focus=saturn&t=2024-06-21T12:00:00Z&rate=86400
```

## Accuratezza

- Sole, pianeti, Luna, Plutone, lune gioviane e satelliti principali:
  `astronomy-engine` (VSOP87/ELP2000).
- Pianeti nani e lune minori: elementi kepleriani approssimati, segnati `≈`.
- Satelliti artificiali: TLE reali (snapshot CelesTrak 2026-12-18) con SGP4
  entro ±30 giorni dall'epoca; oltre, fallback kepleriano a due corpi dagli
  elementi medi TLE (marcato nella scheda come `Kepler (TLE oltre 30 g)`).
- Comete: elementi orbitali JPL SBDB propagati a due corpi; niente perturbazioni
  planetarie, segnate `≈`.
- Scala compressa per leggibilità con toggle `Scala reale` (100 u/AU).
- Data/ora limitata agli anni 0001–4000 UTC.

## Documentazione

- `docs/00-PIANO.md` — stack, architettura, scelte tecniche.
- `docs/01-INTERVISTA.md` — domande e default di progetto.
- `public/textures/` — texture 2k (Solar System Scope, CC BY 4.0) con
  fallback procedurale offline.
