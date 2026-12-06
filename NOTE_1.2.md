# Leo Pen 1.2.0 — consolidamento iniziale
Base: Leo_Pen_1.1(1).zip. Conservati rendering HD, geometria, formato LEOPEN01 e schema IndexedDB.
- Stato salvataggio sessione, orario, retry e avviso uscita durante scrittura pendente.
- Accorpamento delle richieste pendenti della sessione attiva; serializzazione delle scritture e cancellazioni archivio nella stessa scheda.
- Archivio automatico dopo 5 secondi di inattività anziché 1,2; salvataggio alla chiusura del documento.
- Aggiornamento PWA su conferma (la transizione dal vecchio service worker può richiedere riapertura).
- Test sintattico automatico prima della build GitHub.
Limiti: archivio ancora a record completi, undo/redo e immagini invariati, backup esterno manuale, rendering HD invariato. Nessuna garanzia multi-scheda: usare una sola istanza per modificare. Test sintattico eseguito con TypeScript locale; dipendenze npm non presenti in cache, build e test browser non eseguiti. Verificare su repository di prova prima della pubblicazione: import PDF, scrittura, salvataggio, chiusura/riapertura, recupero, export/import leopen, aggiornamento PWA, sessione 120 minuti.

# Leo Pen 1.2.5 — build riproducibile e rete di sicurezza
- Corretto l'errore di tipi in `projectFile.ts` (`npm run lint` ora passa); `buildProjectBlob` separata da `exportProject` per poterla testare; il file `.leopen` include `formatVersion`.
- Aggiunto `package-lock.json`; il workflow usa `npm ci` ed esegue `lint` prima di test e build. Strumenti di build spostati in `devDependencies`; rimossa la dipendenza inutilizzata `motion`.
- `ErrorBoundary` con ricarica e copia di emergenza `.leopen` dell'ultimo stato salvato; log degli errori globali.
- Salvataggio immediato della sessione e dell'archivio su `visibilitychange` (nascosta) e `pagehide`.
- Test Vitest (14): round-trip e validazione `.leopen`, archivio IndexedDB (salvataggio incrementale, accorpamento, snapshot, limite 15), riconoscimento forme.
- Verificati in ambiente di prova: lint, test, build. Non verificati: browser, penna, PDF reali, offline, sessione di 120 minuti.
- Non ancora fatto: validazione del documento di recupero al caricamento, backup automatico su file, avviso quota, blocco multi-scheda, immagini come Blob, E2E Playwright, divisione di `App.tsx`.
