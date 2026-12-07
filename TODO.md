# Lavori rimandati

Funzioni richieste ma non ancora implementate. Quando si riprendono, aggiornare `version` in `package.json` e aggiungere una nota in `NOTE_1.2.md`.

## 1. Copia e incolla della selezione con il lazo (Ctrl+C / Ctrl+V), anche tra pagine
Obiettivo: selezionare con il lazo uno o più elementi, copiarli con Ctrl+C e incollarli su un'altra pagina con Ctrl+V.

Note tecniche (da `App.tsx` e `PdfPageCanvas.tsx`):
- Esiste già un listener globale di `paste` in `App.tsx` che gestisce solo le immagini dagli appunti di sistema. Il nuovo incolla deve convivere: prima le immagini di sistema, altrimenti gli elementi copiati dall'app.
- Ctrl+C: copiare in memoria una copia profonda degli elementi selezionati (compresi `originalPoints` delle forme riconosciute), con posizioni relative al riquadro che li contiene (`getCombinedBounds` in `geometry.ts`).
- Ctrl+V: assegnare nuovi `id` (`uid`) e `pageIndex` della pagina attiva, posizionare gli elementi (stessa posizione o al centro dell'area visibile), selezionarli, e registrare un solo passo di annullamento.
- Ignorare le scorciatoie quando il focus è in un campo di testo, e non fare nulla se non c'è selezione.
- Le immagini incollate condividono la stessa stringa `dataUrl`: non duplica memoria, ma pesa sul salvataggio finché le immagini non diventano Blob.
- Estrarre la logica in funzioni pure (copia e incolla) in `utils/` e coprirle con test Vitest.

Da decidere: serve anche Ctrl+X (spostamento vero) oltre alla copia? Gli appunti devono valere anche tra documenti diversi?

## 2. Riconoscimento delle forme anche per l'evidenziatore
Oggi il riconoscimento è limitato alla penna (`tool === 'pen'` in `PdfPageCanvas.tsx`, circa riga 762).

Note tecniche:
- Estendere la condizione all'evidenziatore, usando colore e spessore dell'evidenziatore.
- Le forme riconosciute sono elementi di primo piano, mentre gli evidenziatori sono tratti disegnati in uno strato separato. Servirebbe un campo opzionale (es. `highlighter?: boolean`) sulle forme, in modo che i file `.leopen` e gli archivi esistenti restino validi.
- Aggiornare di conseguenza: disegno sulla pagina, esportazione PDF vettoriale (`pdfVector.ts`), miniature, gomma, selezione, scalatura e annullamento del riconoscimento (`lastRecognizedShape`).
- Verificare le soglie di `recognizeGeometricShape` con tratti larghi e disattivare il gesto di cancellazione a scarabocchio per l'evidenziatore.
- Aggiungere test in `tests/geometry.test.ts`.

Da decidere: le forme chiuse (cerchio, rettangolo) devono restare solo contorno o essere riempite? La sottolineatura con una retta è il caso d'uso principale?

## Già proposti in precedenza
Immagini salvate come Blob con archivio incrementale (oggi l'archivio automatico riscrive tutto ogni 5 secondi), test Playwright end-to-end nel repository, divisione di `App.tsx`, aggiornamento del manuale PDF, pulizia delle icone vecchie (`icon2-*`, `leo122-*`, `leo125-*`, `leo126-*`) che finiscono tutte nella cache offline, residui di AI Studio in `vite.config.ts`.

Fatti nella 1.3.0: validazione del documento di recupero, backup automatico su cartella, avviso quota e stato della persistenza, blocco delle schede multiple.
