# Lavori rimandati

Quando si riprende un punto: aggiornare `version` in `package.json` e aggiungere una nota in `NOTE_1.2.md`.

## Da fare
- **Manuale PDF:** aggiornare il testo (contiene ancora il vecchio nome) e descrivere backup su file, copia e incolla con il lazo e forme con l'evidenziatore.
- **Bundle principale (1,6 MB):** dividerlo con import dinamici (`pdf-lib`, KaTeX, esportazione).
- **`PdfPageCanvas.tsx` (circa 1950 righe):** è ora il file più grande; candidato alla prossima divisione (gestione dei puntatori, disegno, selezione).
- **`vite.config.ts`:** il blocco `server` è rimasto da AI Studio.
- **File `.leopen`:** le immagini sono ancora incorporate come testo base64; si potrebbero scrivere come dati binari (file più piccoli).

## Limiti noti
- Spostando una forma riconosciuta, «Mantieni tratto libero» riporta il tratto originale nella vecchia posizione (`translateAnnotation` non sposta `originalPoints`). Le forme incollate invece hanno `originalPoints` già spostati.
- L'archivio tiene un solo PDF per documento: se in futuro un documento potesse cambiare PDF, gli snapshot più vecchi userebbero quello nuovo.
- Alla chiusura improvvisa il salvataggio dell'archivio può non fare in tempo a completarsi; la sessione attiva è comunque salvata a ogni modifica.
