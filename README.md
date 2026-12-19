# Planetarium — Sistema Solare 3D

Navigatore 3D del sistema solare nel browser: posizioni e fasi reali,
orbite, satelliti, pianeti nani, 12 oggetti minori selezionabili, fasce
procedurali di asteroidi e Kuiper, code delle comete, texture NASA/Solar
System Scope, luci notturne della Terra, luce lunare, eclissi, anelli di
Saturno, time-lapse, timeline scrubbabile con marcatori di evento ed
effemeridi ed eventi calcolati in Web Worker.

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
  12 oggetti minori tra asteroidi e fascia di Kuiper, satelliti artificiali,
  comete). Le categorie della lista sono comprimibili con conteggio (pianeti
  aperti all'avvio); il gruppo del corpo focalizzato si apre e scorre in vista
  automaticamente. Le orbite degli oggetti minori compaiono solo quando sono
  focalizzati.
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
- **Timeline**: trascina la barra per spostarti nel tempo (mette in pausa);
  trascinando oltre il bordo la finestra scorre con la data. I marcatori
  indicano eclissi solari (cerchio), eclissi lunari (quadrato) e periheli delle
  comete (rombo), con aggancio automatico vicino ai marcatori; clic su un
  marcatore per saltare all'evento con focus sul corpo (riattiva `Comete` se
  necessario); `⏮`/`⏭` vanno all'evento precedente o successivo; il selettore
  `Finestra` sceglie l'intervallo visibile (±30 giorni, ±6 mesi, ±1 anno,
  ±5 anni, ±20 anni).
- **Orbite**: `O`; **etichette**: `L`; **fasce minori**: toggle `Fasce minori`
  (fascia principale e fascia di Kuiper procedurali).
- **Code delle comete**: coda ionica blu e coda di polveri calda orientate
  lontano dal Sole; l'attività si attenua tra 3 e 6 UA e scompare oltre.
- **Vista sistema**: pulsante `Vista sistema` nel pannello.
- **Prossima eclissi**: pulsanti `☀ Prossima eclissi solare` e
  `🌙 Prossima eclissi lunare` nella timeline; saltano al picco, mettono in pausa
  e focalizzano Terra o Luna.

## Stato condiviso via URL

Parametri supportati: `t` (ISO UTC), `focus` (id corpo, satellite o cometa),
`mode=real`, `rate`, `paused=1`, `orbits=0`, `labels=0`, `clouds=0`, `night=0`,
`moon=0`, `sats=0`, `comets=0`, `belts=0`, `fly=1`.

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
- Oggetti minori selezionabili (Vesta, Pallas, Hygiea, Juno, Eros, Psyche, Ida,
  Bennu, Arrokoth, Quaoar, Orcus, Varuna): elementi kepleriani approssimati
  J2000, segnati `≈`.
- Fasce procedurali: 1500 particelle per la fascia principale (2,1–3,3 UA) e
  1000 per la fascia di Kuiper (30–50 UA), orbite kepleriane a due corpi
  deterministiche.
- Effemeridi e SGP4 girano in un Web Worker; se il worker non è disponibile,
  il client usa un fallback sincrono con cache per data.
- Scala compressa per leggibilità con toggle `Scala reale` (100 u/AU).
- Data/ora limitata agli anni 0001–4000 UTC.

## Documentazione

- `docs/00-PIANO.md` — stack, architettura, scelte tecniche.
- `docs/01-INTERVISTA.md` — domande e default di progetto.
- `public/textures/` — texture 2k (Solar System Scope, CC BY 4.0) con
  fallback procedurale offline.
