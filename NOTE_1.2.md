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

# Leo Pen 1.3.0 — protezione dei dati
- **Recupero validato:** il documento di sessione letto da IndexedDB viene controllato (`docValidation.ts`); le annotazioni danneggiate sono scartate e segnalate, il resto si recupera. L'import `.leopen` usa lo stesso controllo, più severo (rifiuta il file).
- **Backup su cartella:** dal pulsante «Backup su file» si sceglie una cartella; ogni 5 minuti (e quando la scheda va in background) viene scritto un `.leopen` con due copie a rotazione e verifica della dimensione. Solo Edge/Chrome (File System Access API); dopo un riavvio il browser può chiedere di riconfermare il permesso. Promemoria dopo 30 minuti senza copie esterne.
- **Spazio e persistenza:** avviso oltre l'80% della quota, messaggio specifico se il salvataggio fallisce per spazio esaurito, stato della persistenza nella finestra di backup.
- **Una sola scheda:** `EditorLockGate` usa le Web Locks; una seconda scheda non parte e propone «Riprova» o «Usa questa scheda» (l'altra viene bloccata).
- Test: 40 (validazione, backup con cartella simulata, spazio, blocco, recupero). Provato anche in Chromium reale: due schede, caricamento PDF, salvataggio, finestra backup, recupero dopo ricarica.
- Non verificato: scrittura reale in una cartella (richiede il selettore di sistema), Edge su tablet, sessioni lunghe.

# Leo Pen 1.3.1 — pulizia e test end-to-end
- **Cache offline:** da 104 file / 12,9 MB a 73 file / 5,0 MB. Rimossi i set di icone non usati (`icon2-*`, `leo122-*`, `leo125-*`, `leo126-*`), `public/assets/aistudio/`, `src/assets/leo-pen-brand.png` e il plugin che copiava `src/assets` in `dist/` (nessun riferimento nel codice). I due loghi in `src/assets` sono ridotti a 256 px (venivano mostrati a 28–56 px; pesavano 600–700 KB ciascuno).
- **Manifest:** la copia `manifest.webmanifest` (URL storico delle installazioni esistenti) ora è creata da `vite.config.ts`, non più da un passaggio a parte del workflow; build locale e pubblicata coincidono.
- **Test end-to-end** (`tests/e2e`, Playwright + Chromium): blocco schede, recupero dopo la ricarica, export/import `.leopen`, finestra backup. `npm run test:e2e` in locale; nel workflow girano prima della pubblicazione e, se falliscono, il deploy si ferma e il report viene salvato come artefatto.

# Leo Pen 1.4.0 — archivio più leggero, nuove funzioni, codice diviso
- **Immagini come Blob:** nell'archivio locale ogni immagine è salvata una sola volta (indice: hash del contenuto) e condivisa da sessione, archivio e snapshot. In memoria le annotazioni non cambiano. I Blob non più usati vengono eliminati in automatico (`collectUnusedImagesLocal`).
- **Archivio incrementale:** a ogni salvataggio si riscrivono solo le pagine cambiate; il PDF è scritto una volta; gli snapshot (max 15) contengono solo le annotazioni, non più una copia del documento e del PDF. Tutte le scritture passano da un'unica coda. I vecchi archivi restano leggibili e vengono convertiti al primo salvataggio (provato anche nel browser, passando dallo schema precedente).
- **Copia e incolla con il lazo:** Ctrl+C / Ctrl+X / Ctrl+V e pulsanti Copia, Taglia, Incolla; si incolla sulla pagina attiva (anche diversa), l'incolla è un solo passo di annullamento, gli incolli ripetuti si spostano in diagonale, tutto resta dentro la pagina. L'incolla di immagini dagli appunti di sistema continua a funzionare; un testo copiato altrove non incolla elementi.
- **Forme con l'evidenziatore:** rette, cerchi, ellissi e rettangoli riconosciuti anche con l'evidenziatore (solo contorno, semitrasparenti); il riempimento avanti e indietro resta un tratto libero. Valgono anche nelle miniature, nell'esportazione PDF, con la gomma e con «Mantieni tratto libero».
- **`App.tsx` diviso (da 3093 a 23 righe):** la logica è in `hooks/useAppController.ts`, che compone dieci hook per argomento (`hooks/app/*`, stesso ordine di chiamata di prima); l'interfaccia è in `components/app/*`, con sottocartelle `header/`, `stage/`, `toolbar/`. Il codice è stato spostato senza riscriverlo; i test sono passati identici prima e dopo.
- Test: 81 unitari e 20 nel browser (Playwright). Provato anche l'esportazione PDF dal browser.
- Non verificato: penna e tablet reali, sessioni lunghe, scrittura reale nella cartella di backup.

# Leo Pen 1.4.1 — avvio più leggero, manuale aggiornato, codice più piccolo
- **Avvio più veloce:** il file JavaScript principale passa da 1,65 MB a 450 KB. PDF.js, pdf-lib (esportazione) e KaTeX si caricano solo quando servono (`pdfjsLoader.ts`, `katexLoader.ts`, import dinamici). Le parti caricate più tardi sono comunque nella cache offline. Le costanti e le conversioni leggere sono in `utils/pageBasics.ts`.
- **`PdfPageCanvas.tsx`** da 1947 a circa 1150 righe: il fondo della pagina è in `PageTemplateBackground.tsx`, le maniglie e il contorno della selezione in `SelectionHandlesLayer.tsx`, i tipi di trascinamento in `canvasTypes.ts`. Comportamento invariato.
- **Manuale PDF** rigenerato con `node scripts/genera-manuale.mjs`: nome Leo Pen, copia e incolla con il lazo, forme con l'evidenziatore, backup su file, una sola scheda, `.leopen`.
- Tolto da `vite.config.ts` il blocco `server` rimasto da AI Studio.
- Workflow aggiornato a versioni delle action su Node 24.
- Test: 81 unitari e 22 end-to-end (nuovi: formula LaTeX inserita ed esportata, spostamento di una retta con le maniglie).
- Non fatto: immagini binarie nei file `.leopen` (fatto poi in 1.5.0); prova su tablet e penna reali.

# Leo Pen 1.5.0 — formato .leopen binario, forme più coerenti, gestione di penna e tocco separata
- **File `.leopen` versione 2 (`LEOPEN02`):** le immagini sono scritte come dati binari dopo il PDF, non più come testo base64 dentro il JSON (circa un quarto in meno per ogni immagine); la stessa immagine usata più volte è scritta una volta sola. I file `LEOPEN01` della versione precedente si aprono ancora. All'apertura si controlla che le lunghezze coincidano esattamente (file troncato o con dati in più viene rifiutato), che la tabella delle immagini sia valida e che ogni rimando esista. Vale anche per il backup su cartella e per la copia di emergenza.
- **Forme riconosciute:** spostando o ridimensionando una forma si sposta anche il tratto libero originale; «Mantieni tratto libero» ora rimette il tratto dove si trova la forma, non nel punto di partenza. Le forme incollate non vengono più spostate due volte.
- **Annulla dopo lo spostamento:** verificato con test (riporta la forma dov'era; Ripristina la rimette dov'è stata spostata). Dopo Annulla la selezione viene tolta, come prima.
- **`PdfPageCanvas.tsx`** da circa 1150 a circa 530 righe: il canvas dal vivo (anteprima del tratto e laser) è in `hooks/page/useLiveCanvas.ts`, la gestione di penna, dito, gomma, laser, lazo e maniglie in `hooks/page/usePageInteraction.ts`. Il codice è stato spostato senza riscriverlo.
- Test: 91 unitari e 29 end-to-end. Nuovi: andata e ritorno del formato con immagini, file vecchi, file danneggiati; gomma parziale, laser, tocco largo contro penna, spostamento col lazo e un solo passo di annullamento; annulla/ripristina dopo lo spostamento; progetto con immagine salvato e riaperto. Controllati anche rompendo di proposito il codice (palmo, gomma, spostamento, deduplicazione, controllo delle lunghezze): ogni volta un test fallisce.
- Non verificato: prova su tablet e penna reali, sessioni lunghe, PDF molto grandi.

# Leo Pen 1.5.1 — niente menu del tasto destro con il polso appoggiato
- **Problema segnalato su un PC Lenovo touch:** appoggiando il polso per scrivere si apriva di continuo una finestra, come con il tasto destro. Windows scambia il contatto fermo per una pressione prolungata e genera l'evento «menu contestuale». L'app non lo bloccava (EditorPDF sì).
- **Correzione:** il menu del tasto destro è bloccato in tutta l'app (`utils/blockContextMenu.ts`, installato in `main.tsx`), tranne nei campi di testo, dove restano copia e incolla.
- **Penna vicina:** `utils/penProximity.ts` segue la penna sull'intera finestra, anche in hover. Finché è giù, o è stata vista da meno di 0,7 secondi, i tocchi con le dita sono ignorati: serve quando il polso arriva prima del primo contatto della penna e il digitizer dichiara un contatto piccolo, che la sola misura (22 px) non riconosce. Dopo il primo contatto della penna l'app passa comunque a «Solo stilo».
- Test: 96 unitari e 32 end-to-end (nuovi: menu bloccato sulla lavagna e sulla barra ma non nei campi di testo; tocco piccolo dopo la penna ignorato e poi di nuovo valido). Provati rompendo di proposito le due correzioni: ogni volta un test fallisce.
- Non verificato: il comportamento reale del digitizer Lenovo (dimensione dei contatti dichiarata, comparsa di altri menu di Windows).

# Leo Pen 1.6.0 — interfaccia più semplice, sul modello di EditorPDF
- **Una sola barra strumenti** (`WorkspaceToolbar`, con `toolbar/ToolbarTools.tsx` e `toolbar/ToolbarMenus.tsx`): Penna, Evidenziatore, Laser, Gomma, Lazo; colori e spessori sempre a vista accanto agli strumenti (prima stavano in una seconda barra che cambiava a ogni strumento); Formula, Immagine, Annulla, Ripristina; poi i menu **Pagine**, **Opzioni**, **File** e il pulsante **Esporta PDF**. Pulsanti più grandi (40 px) per il tocco; i pallini dello spessore sono grandi quanto lo spessore. Su schermi stretti la riga scorre di lato.
- **Barra in basso** (`BottomDock`): Scrivi, Scorri e Miniature, a portata di mano.
- **Intestazione ridotta** con un documento aperto: solo logo e stato del salvataggio («Sessione salvata · ora»). La riga con «Apri progetto .leopen» / «Salva progetto .leopen» / «Backup su file» compare solo nella schermata iniziale; con un documento aperto quelle voci sono nel menu File, insieme a Carica PDF, Nuovo foglio, Archivio locale, Proiezione, Home, Installa Offline, Manuale e Privacy. Il menu Pagine raccoglie miniature, pannello documento, Inserisci pagina, Cerca, zoom, Adatta larghezza e Pagina intera.
- **Scorciatoie da tastiera** (`utils/toolShortcuts.ts`, `hooks/app/useToolShortcuts.ts`): P penna, H evidenziatore, E gomma, L lazo, R laser, [ e ] spessore. Non agiscono con Ctrl/Cmd/Alt, dentro un campo di testo o in una finestra. Esc chiude i menu.
- **Il motore non è stato toccato:** disegno, selezione, salvataggio, `.leopen`, backup e palmo sono quelli di 1.5.1. Tolti `ToolbarLeftGroup`, `ToolbarRightGroup`, `ToolbarSubBar`.
- Manuale PDF rigenerato con le nuove posizioni dei comandi e le scorciatoie.
- Test: 104 unitari e 35 end-to-end (nuovi: scorciatoie e passo di spessore; colori e spessori nella barra; Scrivi/Scorri in basso e voci dei menu; tasto P in un campo di testo). Il controllo sulle scorciatoie è stato provato togliendo di proposito la protezione dei campi di testo: un test fallisce.
- `npm audit` sulle dipendenze di produzione: 0 problemi. Segnala invece avvisi nuovi di livello moderato su strumenti di sviluppo (vitest, vite-plugin-pwa/workbox-build): non finiscono nell'app; la correzione richiede aggiornamenti di versione maggiore, rimandati.
- Non verificato: l'effetto sulla mano con penna e tocco reali sul Lenovo; la lettura su telefono (la riga scorre di lato, quindi Pagine, File ed Esporta PDF stanno a destra).

# Leo Pen 1.6.1 — nuovo logo
- Tutti i loghi sono sostituiti con la nuova immagine «LeoPen - Editor PDF»: icone dell'app installata (48-512 px e maschera adattiva per Android), icona per iPhone/iPad, favicon e `.ico` (16-256 px), logo nell'intestazione, nella schermata iniziale e nella guida di installazione, immagine di anteprima per la condivisione.
- Fuori dal riquadro arrotondato lo sfondo è trasparente (prima era bianco). Nelle icone fino a 128 px la scritta «LeoPen - Editor PDF» è tolta perché non sarebbe leggibile; da 192 px in su c'è. Per Android e iPhone la scritta resta e il disegno è nella zona sicura della maschera.
- Le icone di un'app già installata sul dispositivo possono restare quelle vecchie finché non si reinstalla l'app (dipende dal sistema); nel browser e nella barra del PC cambiano all'aggiornamento.

# Leo Pen 1.6.2 — deselezionare una forma riconosciuta
- **Problema:** dopo il riconoscimento di una forma questa restava selezionata con le maniglie, e per toglierla non c'era un modo pulito: un tocco a vuoto con la penna la deselezionava ma lasciava anche un punto sulla pagina.
- **Ora:** il pulsante **Fatto** nell'avviso «Forma: …»; il tasto **Esc**; il pulsante **Deseleziona** nella barra quando c'è una selezione (anche col lazo); un **tocco a vuoto** (penna, evidenziatore o gomma) che arriva con qualcosa di selezionato serve solo a deselezionare e, se non si muove, non lascia un punto. Se si muove, disegna come sempre. Senza selezione, un tocco lascia il suo punto come prima.
- Test: 104 unitari e 38 end-to-end (nuovi: Fatto e Esc; tocco a vuoto senza punto e punto normale senza selezione; Deseleziona dopo il lazo). Provati togliendo di proposito il controllo del tocco e il tasto Esc: ogni volta un test fallisce.

# Leo Pen 1.7.0 — scrittura a mano libera più fedele
- **Forme riconosciute con più cautela** (`utils/geometry.ts`). Prima una T, un integrale o una O potevano diventare «Retta» o «Cerchio». Ora: una retta deve essere lunga almeno 60 unità di pagina e davvero dritta (scostamento massimo 4,5% della lunghezza, prima 5,5%); un cerchio, un'ellisse o un rettangolo devono avere diagonale almeno 58 e lato minore almeno 24 (prima 26 di diagonale). Provati con tratti simulati: barre di T e =, integrale alto 45 e 70, 0 e O, → e ⇒ senza staccare la penna, triangolino, corsivo e file di archi restano tratti; rette (anche un po' curve), cerchi, ellissi, rettangoli e quadrati normali si riconoscono ancora.
- **Nuova opzione «Forme solo dopo una pausa»** (in Opzioni, spenta di partenza): la forma viene riconosciuta solo se il pennino resta fermo almeno 450 ms prima di staccarsi. Per chi ha ancora lettere grandi trasformate (una T alta più di 60).
- **Scarabocchio che cancella meno a caso** (`detectScribbleGesture`): prima bastavano quattro inversioni di direzione, e il corsivo veloce le fa. Ora servono almeno cinque passate, ognuna lunga almeno metà dello scarabocchio, che avanzano pochissimo (al massimo il 12% della lunghezza della passata), provate su otto direzioni. Le oscillazioni piccole delle lettere non contano. Non scatta più su parole in corsivo, file di anelli o di archi; scatta ancora su scarabocchi orizzontali, verticali stretti, inclinati, densi e con passate che si accorciano. Uno scarabocchio verticale molto «largo» (poche passate che avanzano molto) non è più riconosciuto: per cancellare c'è la Gomma.
- **Punta della penna:** sulla pagina il cursore è un puntino del colore della penna (non più una crocetta); per l'evidenziatore ha il colore dell'evidenziatore, per il laser è rosso, per la gomma grigio; con il lazo resta la freccia.
- **Penna più sottile:** spessori 0,8 · 1,2 · 1,8 · 2,5 · 4 (prima 1,5 · 2,5 · 4 · 6); di partenza 1,2 (prima 2,5). I tratti già scritti non cambiano.
- Test: 116 unitari e 44 end-to-end (nuovi: forme vere e false con tratti simulati, scarabocchio vero e corsivo, T scritta a mano, pausa, cursore a puntino, corsivo sopra un tratto, scarabocchio che cancella). Ogni soglia è stata provata rompendola di proposito: ogni volta un test fallisce.
- Non verificato: la scrittura reale con la penna sul Lenovo, che può avere un ritmo e una pressione diversi dai tratti simulati. Se qualche lettera viene ancora trasformata, o un vero scarabocchio non cancella, servono due righe su cosa si è scritto.

# Leo Pen 1.7.1 — spostamenti dentro la pagina e incolla migliorato
- **Problema:** trascinando una selezione da una pagina all'altra funzionava solo verso il basso; verso l'alto l'elemento spariva sotto la pagina (restava assegnato alla pagina di partenza e veniva coperto dalla successiva).
- **Ora** (`clampDragDelta` in `utils/geometry.ts`, `usePageInteraction.ts`): una selezione trascinata si ferma sul bordo della sua pagina, ai quattro lati; anche le maniglie di ridimensionamento e rotazione non escono dalla pagina. Per portare qualcosa su un'altra pagina: **Taglia**, vai alla pagina, **Incolla**.
- **Incolla migliorato** (`utils/pasteView.ts`): la destinazione è la pagina di cui si vede di più (non più quella al 30% dell'altezza); gli elementi compaiono nella parte visibile di quella pagina, nella stessa posizione dell'originale se si vede, altrimenti spostati il minimo necessario (centrati se la zona è più piccola); sulla pagina di origine restano in diagonale; l'incolla passa in modo Scrivi e lascia la copia selezionata.
- Test: 130 unitari (nuovi: posizionamento nella zona visibile, pagina più visibile, limite dello spostamento) ed e2e nuovi: trascinamento oltre il bordo e incolla su altra pagina. Entrambi provati togliendo di proposito la correzione: falliscono.
- Gli e2e usano la versione compilata: dopo ogni modifica si lancia prima `npm run build`.

# Leo Pen 1.7.2 — polso, scarabocchio e gomma fine
- **Polso** (`usePageInteraction.ts`, `utils/penProximity.ts`, `utils/stylusPreference.ts`). Prima, se il polso toccava prima della penna, iniziava lui il tratto e la penna veniva ignorata; e un tocco annullato dal sistema (perché riconosciuto come palmo) veniva salvato lo stesso. Ora: appena si vede la penna, anche in hover e anche su un'altra pagina, il tocco in corso si annulla; un tocco annullato dal sistema o che si allarga oltre 22 px non lascia segni; «Solo Stilo» resta memorizzato sul dispositivo e vale già all'apertura; al primo uso della penna si tolgono i segni lasciati dai tocchi nell'ultimo secondo e mezzo; un tocco escluso non muove più le maniglie né il cerchietto della gomma.
- **Scarabocchio** (`detectScribbleOverInk`): oltre alla regola di prima, bastano quattro passate raccolte sopra un tratto, oppure uno zig-zag che avanza e ricopre gran parte di ciò che è scritto; le passate possono essere irregolari. Vale solo se sotto c'è un tratto o una forma (l'evidenziatore non conta). La larghezza cancellata segue la grandezza dello scarabocchio (raggio da 5 a 14, prima sempre 14) e i pezzetti residui sotto 8 unità spariscono.
- **Gomma:** raggi 2 · 4 · 8 · 14 · 24 (prima 8 · 14 · 24), di partenza 4 (prima 14). In modalità Scarabocchio il raggio è 9 come il cerchietto mostrato (prima cancellava 14).
- Test: 139 unitari e 52 end-to-end. I sei end-to-end nuovi falliscono sulla 1.7.1.
- Non verificato: penna e polso veri sul Lenovo.

# Leo Pen 1.7.3 — forme senza interruzioni
- **Problema:** dopo una retta o un cerchio la forma restava selezionata con le maniglie e bisognava premere «Fatto» ogni volta.
- **Ora** (`useAnnotationEditing.ts`, `StageShapeToast.tsx`): la forma non viene selezionata e si continua subito a scrivere, anche con il primo tocco. L'avviso «Forma: …» sparisce da solo dopo 4 secondi o al tratto successivo; finché c'è, **Modifica** mostra le maniglie (e allora compare «Fatto») e **Mantieni tratto libero** riporta il tratto originale. Più tardi la forma si regola con il Lazo.
- Test: 139 unitari e 53 end-to-end.

# Leo Pen 1.7.4 — Scorri dopo aver toccato la barra di Windows
- **Problema:** toccando col polso la barra delle applicazioni e poi chiudendola, Scorri non si selezionava più. Riprodotto con un contatto che resta «appeso»: il browser vede ogni tocco successivo come un secondo dito e non genera il clic.
- **Ora:** i pulsanti rispondono al dito anche con un altro contatto sullo schermo (`utils/tapFallback.ts`); quando la finestra perde il fuoco e non arrivano più movimenti per 0,4 secondi il contatto in corso si chiude (la penna conserva il tratto, il dito no); se la penna sta ancora scrivendo il tratto continua; anche il trascinamento in modalità Scorri non resta più agganciato.
- Test: 139 unitari e 58 end-to-end. Non verificato sulla barra di Windows vera.
