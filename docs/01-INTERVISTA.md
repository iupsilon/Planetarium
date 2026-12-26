# Intervista — domande e default proposti

Rispondi con numeri (es. `1a 2b 3b 4a 5b 6b 7a 8a 9a 10b 11a 12a`) oppure
"tutti i default" per partire subito. Ogni risposta cambia il piano in `00-PIANO.md`.

## 1. Piattaforma
- a) Web nel browser (consigliato): zero installazione, si apre da URL, iGPU basta
- b) App desktop nativa (Tauri/Electron sopra la stessa UI)
- c) App desktop nativa in Rust (Bevy) — più veloce, sviluppo più lungo

Default: **1a**, con possibilità di incapsulare in Tauri dopo.

## 2. Realismo vs spettacolo
- a) Posizioni e fasi reali, dimensioni e distanze compresse per leggibilità (consigliato)
- b) Tutto in scala reale, toggle per comprimere
- c) Tutto in scala reale, nessuna compressione (pianeti quasi invisibili)

Default: **2a** con toggle "scala reale".

## 3. Accuratezza effemeridi
- a) Alta (astronomy-engine, pianeti + lune principali, errore < 1 arcmin) — consigliato
- b) Altissima (JPL DE440 via WASM, include tutte le lune, file ~100 MB)
- c) Didattica (orbite circolari semplificate, nessuna pretesa di accuratezza)

Default: **3a**.

## 4. Quali corpi
- a) Sole, 8 pianeti, Luna, + lune principali (Io, Europa, Ganimede, Callisto, Titano, Tritone, Phobos, Deimos) — consigliato
- b) Come 4a + pianeti nani (Plutone, Cerere, Eris, Makemake, Haumea)
- c) Come 4b + asteroidi/comete selezionati (Vesta, Pallas, Halley, 67P)
- d) Tutti i corpi con orbita nota (migliaia, serve catalogo esterno)

Default: **4b**.

## 5. Stile grafico
- a) Fotorealistico NASA (texture reali, shader fisici) — consigliato
- b) Stile illustrato/scientifico (colori piatti, etichette, didascalie)
- c) Stile cinematografico (bloom forte, lens flare, profondità di campo)

Default: **5a** con bloom leggero.

## 6. Controlli camera
- a) Orbita attorno al corpo selezionato + zoom + click-to-focus (consigliato)
- b) 6a + free-fly WASD (modalità "astronave")
- c) Solo free-fly

Default: **6b**.

## 7. Interfaccia
- a) Pannello laterale + HUD minimale (consigliato)
- b) Solo HUD, scorciatoie da tastiera
- c) UI ricca con timeline grafica sempre visibile, lista corpi, schede informative

Default: **7c** semplificato: timeline in basso, pannello a sinistra, HUD in alto.

## 8. Lingua UI
- a) Italiano
- b) Italiano + inglese (i18n da subito)
- c) Solo inglese

Default: **8b** (testi in italiano ora, struttura i18n pronta).

## 9. Texture e peso download
- a) 2k default, 8k opzionale scaricato on-demand (consigliato per iGPU)
- b) 8k incluso nel pacchetto (centinaia di MB)
- c) Solo 1k, leggero (< 30 MB)

Default: **9a**.

## 10. Eclissi e ombre
- a) Sì: ombra Luna sulla Terra, ombra Terra sulla Luna, ombre anelli su Saturno — consigliato
- b) Solo ombre base (nessuna proiezione conica)
- c) No, fuori scope

Default: **10a**.

## 11. Audio / extra
- a) Nessun audio
- b) Musica ambient opzionale
- c) Effetti sonori su selezione

Default: **11a**.

## 12. Distribuzione
- a) Repo locale, `npm run dev` (consigliato per iniziare)
- b) Build statica pubblicabile (GitHub Pages / Netlify)
- c) Installer desktop (AppImage/deb)

Default: **12a**, con build statica pronta.

---

## Domande tecniche che cambiano l'implementazione

13. "Riflesso della luna": intendi (a) luce lunare che illumina la Terra di notte,
    (b) earthshine sul lato buio della Luna, (c) riflesso su superficie d'acqua/oceano,
    (d) tutti e tre? Default: **(d)**.

14. Il time-lapse deve poter arrivare a milioni di anni (scala geologica) o fermarsi
    a qualche secolo? Default: **qualche secolo**, oltre le effemeridi perdono senso.

15. Serve salvare/caricare scene (data + camera + corpi visibili) come file o link
    condivisibile? Default: **link condivisibile con parametri in URL**.
