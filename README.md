# noodiapp

Nootide loomine helifaili põhjal. Kõik töötab kasutaja telefonis brauseris, serverit ega püsikulu pole (0 €).

## Seis (prototüüp)
- **Basic Pitch** (Spotify, Apache-2.0): helifail → MIDI + piano roll. Testitud Node'is sünteetilise arpeggioga (C4 E4 G4 C5 tuvastati õigesti), MIDI-fail valideeritud. **Telefonis veel testimata.**
- **Demucs kiirustest** (demucs-web, MIT; HTDemucs mudel Hugging Face'ist): pillide eraldamine WebGPU-ga, mõõdab aega ja mälu. **Täiesti testimata.**

## Ehitus
`npm install && npx vite build` → väljund `docs/` (GitHub Pages: Settings → Pages → main /docs).
Pärast ehitust kustuta `docs/assets/ort-wasm-simd-threaded.asyncify-*.wasm` (28 MB, jookseb CDN-ist).

## Teadaolev
- GitHub Pages ei luba SharedArrayBuffer'it, seega ORT töötab ühe lõimega; kiirus tuleb WebGPU-st.
- Basic Pitch nõuab 22 050 Hz monoheli (README väidab teisiti, kood viskab vea).
- ORT WASM-failid laetakse jsDelivrist.
