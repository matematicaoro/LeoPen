# Leo Pen — Lavagna PDF personale

La versione corrente è in `package.json` e compare nella schermata iniziale. Per rilasciare: aggiornare `version` in `package.json` e aggiungere una nota in `NOTE_1.2.md`.

Progetto React/Vite per il solo docente. Non esiste un server di lezione, una stanza condivisa o un ruolo studente. Nessuna chiave Gemini richiesta.

## Avvio su Windows
Installare Node.js compatibile con Vite (preferibilmente una versione LTS recente, almeno 22.12). Estrarre lo ZIP, aprire PowerShell nella cartella e lanciare:

```powershell
npm install
npm run lint
npm run build
npm run preview
```
Aprire l'indirizzo localhost indicato da Vite in Edge. Per sviluppo: `npm run dev`. Per pubblicazione: usare il contenuto di `dist/` su hosting statico HTTPS alla radice del sito. La PWA richiede una prima apertura online e il completamento della cache. Non occorre un backend. Non aprire index.html direttamente con doppio clic.

## Dati e limiti
Le chiavi IndexedDB e l'identificatore PWA storici sono conservati per compatibilità sullo stesso origin. Cambiare dominio, porta o profilo browser crea un archivio separato. Esportare i PDF importanti prima di cambiare installazione. Il manuale PDF originale è conservato come riferimento storico e contiene il vecchio nome. Icona originale conservata. I font esterni sono stati rimossi: si usano font di sistema come fallback.

La migrazione Blob, il salvataggio incrementale e il formato di progetto portabile non sono inclusi in questa revisione. Il PDF esportato non equivale a un progetto modificabile. Gli errori di scrittura dell'archivio vengono segnalati; la richiesta di persistenza non garantisce che il browser la conceda.

## Verifiche
Parsing TypeScript/TSX senza errori sintattici. Ricerca statica dei riferimenti a WebSocket, stanze e ruoli studente: nessun riferimento operativo residuo. Installazione dipendenze, controllo tipi completo, build e test in browser non eseguiti: il registro npm non è raggiungibile nell'ambiente di preparazione. Collaudare prima di una lezione reale.

## Leo Pen 1.1 — aggiornamento affidabilità (sorgenti)
- Nuovi PDF come Blob; archivio attivo IndexedDB v2 con PDF separato e annotazioni aggiornate per pagina in transazione. Gli archivi storici mantengono il formato precedente; i PDF legacy restano leggibili.
- Ripresa ultimo documento dalla home, avviso persistente di errore, import/export binario .leopen dal pannello laterale (import anche dalla home). Il file conserva PDF originale e annotazioni modificabili. Import crea un nuovo documento.
- Eventi penna coalescenti quando disponibili; contatti aggiuntivi non annullano il tratto attivo. Rimossa la ricarica automatica al cambio del service worker.
- Limiti: archivio storico ancora a snapshot, nessuna garanzia di recupero del tratto in corso. Non implementati strumenti geometrici aggiuntivi, grafici, tendina, undo a patch o test di durata. Validazione import di base, non completa. Evitare più schede contemporanee. Esportare regolarmente .leopen su disco.
- Verifica: transpilation sintattica TypeScript; build e test browser non eseguiti (registro npm non raggiungibile, EAI_AGAIN). Prima dell'uso in aula verificare apertura PDF, annotazioni, riavvio, import/export, gomma e proiezione per 120 minuti sul dispositivo reale.


## Struttura del codice
- `src/App.tsx`: compone l'interfaccia e chiama `useAppController`.
- `src/hooks/useAppController.ts`: compone gli hook per argomento in `src/hooks/app/` (stato, salvataggio, modifica annotazioni, documenti, inserimento, esportazione, navigazione, ricerca). L'ordine delle chiamate è importante per React: non cambiarlo.
- `src/components/app/`: parti dell'interfaccia (`AppHeader`, `WorkspaceToolbar` con `toolbar/`, `BottomDock`, `MainStage`, ...) e relative sottocartelle. Leggono dal controller solo ciò che usano.
- `src/utils/`: logica senza interfaccia (geometria, archivio locale, immagini, validazione, esportazione, backup).
- `tests/`: test unitari (Vitest); `tests/e2e/`: test nel browser (Playwright, `npm run test:e2e`).
