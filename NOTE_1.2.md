# Leo Pen 1.2.0 — consolidamento iniziale
Base: Leo_Pen_1.1(1).zip. Conservati rendering HD, geometria, formato LEOPEN01 e schema IndexedDB.
- Stato salvataggio sessione, orario, retry e avviso uscita durante scrittura pendente.
- Accorpamento delle richieste pendenti della sessione attiva; serializzazione delle scritture e cancellazioni archivio nella stessa scheda.
- Archivio automatico dopo 5 secondi di inattività anziché 1,2; salvataggio alla chiusura del documento.
- Aggiornamento PWA su conferma (la transizione dal vecchio service worker può richiedere riapertura).
- Test sintattico automatico prima della build GitHub.
Limiti: archivio ancora a record completi, undo/redo e immagini invariati, backup esterno manuale, rendering HD invariato. Nessuna garanzia multi-scheda: usare una sola istanza per modificare. Test sintattico eseguito con TypeScript locale; dipendenze npm non presenti in cache, build e test browser non eseguiti. Verificare su repository di prova prima della pubblicazione: import PDF, scrittura, salvataggio, chiusura/riapertura, recupero, export/import leopen, aggiornamento PWA, sessione 120 minuti.
