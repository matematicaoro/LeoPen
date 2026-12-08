# Lavori rimandati

Quando si riprende un punto: aggiornare `version` in `package.json` e aggiungere una nota in `NOTE_1.2.md`.

## Da fare
- **Manuale PDF:** si rigenera con `node scripts/genera-manuale.mjs` (testo nello script); aggiornarlo quando cambiano le funzioni.
- **`PdfPageCanvas.tsx` (circa 1150 righe):** resta la gestione dei puntatori (`handlePointerDown/Move`, `finishInteraction`), che usa molti riferimenti condivisi; dividerla solo con test mirati sulla penna.
- **File `.leopen`:** le immagini sono ancora incorporate come testo base64; si potrebbero scrivere come dati binari (file più piccoli).

## Limiti noti
- Spostando una forma riconosciuta, «Mantieni tratto libero» riporta il tratto originale nella vecchia posizione (`translateAnnotation` non sposta `originalPoints`). Le forme incollate invece hanno `originalPoints` già spostati.
- L'archivio tiene un solo PDF per documento: se in futuro un documento potesse cambiare PDF, gli snapshot più vecchi userebbero quello nuovo.
- Alla chiusura improvvisa il salvataggio dell'archivio può non fare in tempo a completarsi; la sessione attiva è comunque salvata a ogni modifica.
