// Rigenera public/Manuale_Leo_Pen.pdf. Uso: node scripts/genera-manuale.mjs
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { readFileSync, writeFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const TITLE = 'Leo Pen - Lavagna PDF';
const SUB = 'Manuale d’Uso Completo · Guida, Privacy e Installazione Offline';

// Ogni sezione: titolo, voci [termine, descrizione] (termine vuoto = paragrafo semplice).
const sections = [
  ['1. Schermata iniziale, apertura PDF e nuovo quaderno', [
    ['Avvio pulito senza documenti aperti', 'all’apertura l’app mostra una schermata iniziale senza alcun file precaricato. Scegli se aprire un tuo PDF, creare un quaderno oppure riprendere un lavoro salvato sul dispositivo.'],
    ['Carica PDF (anche con trascinamento)', 'clicca su Carica PDF dal dispositivo oppure trascina un file PDF nella schermata iniziale. Su smartphone e tablet lo zoom viene adattato automaticamente allo schermo.'],
    ['Nuovo Foglio o Quaderno', 'crea un documento scegliendo titolo, numero di pagine e modello di sfondo: Quadretti 5 mm, Piano Cartesiano, Carta Millimetrata, Rigato con Margine oppure Foglio Bianco A4.'],
    ['Documenti recenti e ritorno alla Home', 'nella schermata iniziale compaiono i documenti recenti salvati sul tuo dispositivo (Apri per riprendere, cestino per rimuoverli). Quando un file è aperto, usa File, Chiudi e torna alla Home (oppure clicca sul logo in alto) per chiuderlo e tornare alla schermata iniziale.'],
  ]],
  ['2. Modalità Scrivi e Scorri (navigazione e zoom)', [
    ['Scrivi', 'è il grande pulsante in basso a sinistra: attiva la scrittura e il disegno sulla pagina con mouse, dito o stilo.'],
    ['Scorri', 'accanto a Scrivi, in basso: permette di scorrere le pagine e fare zoom senza lasciare segni involontari. Su PC puoi trascinare la pagina o usare Ctrl + Rotella per lo zoom; su tablet e cellulare scorri con un dito e usa il pinch-to-zoom con due dita.'],
    ['Zoom e Adatta pagina', 'apri il menu Pagine nella barra strumenti: trovi i pulsanti - e +, la percentuale (clicca per tornare al 100%), Adatta larghezza e Pagina intera.'],
  ]],
  ['3. Strumenti di scrittura e lavagna', [
    ['', 'La barra strumenti è su una sola riga: a destra degli strumenti trovi sempre i colori e gli spessori dello strumento scelto (per la gomma, Parziale e Scarabocchio). Su schermi stretti la riga scorre di lato. Nel menu File trovi apertura, salvataggio, archivio e backup; Pagine raccoglie miniature, zoom e ricerca.'],
    ['Penna', 'tratto fluido sensibile alla pressione (con stilo). Disponibile in 5 colori (Nero, Blu, Rosso, Verde, Viola) e 5 spessori, dal finissimo al marcato (0.8, 1.2, 1.8, 2.5, 4; i tasti [ e ] li cambiano). La punta della penna sulla pagina è un puntino del colore scelto.'],
    ['Evid. (Evidenziatore)', 'tratto pastello semitrasparente che resta sotto l’inchiostro e non copre il testo del PDF. Disponibile in 5 colori pastello e 3 spessori (14, 22, 32). Come la penna, riconosce le forme: una linea dritta, un cerchio, un’ellisse o un rettangolo disegnati a mano diventano una forma precisa ed evidenziata.'],
    ['Laser', 'puntatore rosso temporaneo ideale per indicare passaggi durante la spiegazione; la scia svanisce da sola dopo circa 1,8 secondi senza sporcare il documento.'],
    ['Gomma (Parziale / Scarabocchio)', 'in modalità Parziale cancella solo il punto toccato del tratto (raggio 2, 4, 8, 14 o 24: i più piccoli per accenti, indici e puntini) senza eliminare l’intera linea; in modalità Scarabocchio cancella le parti su cui fai un rapido movimento a zig-zag.'],
    ['Lazo (selezione libera)', 'disegna un contorno aperto o chiuso attorno a tratti, forme, formule o immagini per selezionarli insieme, oppure tocca un singolo elemento. Trascina la selezione per spostarla, usa le maniglie agli angoli per ridimensionarla, oppure premi Elimina (o Canc / Backspace).'],
    ['Copia, Taglia e Incolla con il Lazo', 'con una selezione attiva premi Ctrl+C (copia) o Ctrl+X (taglia), vai su un’altra pagina e premi Ctrl+V: gli elementi compaiono sulla pagina di cui vedi di più, nella parte che stai guardando, già selezionati e pronti da spostare. Per portare qualcosa su un’altra pagina usa Taglia, vai alla pagina e Incolla: trascinare una selezione fuori dalla pagina non è possibile, resta sempre dentro la sua pagina. Sono disponibili anche i pulsanti Copia e Incolla nella barra, utili su tablet senza tastiera. L’incolla è un solo passo di annullamento.'],
    ['Annulla / Ripristina', 'frecce nella barra strumenti (oppure Ctrl+Z e Ctrl+Shift+Z da tastiera).'],
  ]],
  ['4. Inserire Formule Matematiche e Immagini', [
    ['Formula (LaTeX)', 'apre l’editor LaTeX con anteprima dal vivo, scelta colore, dimensione del testo e pulsanti rapidi per integrali, sommatorie, limiti, frazioni, derivate, radici, matrici, sistemi e simboli. Per modificare una formula già inserita fai doppio clic (o doppio tocco) su di essa; puoi spostarla e ridimensionarla con il Lazo.'],
    ['Immagine', 'carica un’immagine dal dispositivo; su PC puoi anche incollare immagini o screenshot copiati negli appunti premendo Ctrl+V (o Cmd+V su Mac).'],
  ]],
  ['5. Opzioni di scrittura intelligenti (pulsante Opzioni)', [
    ['Forme Geometriche Auto', 'converte una linea dritta, un cerchio, un’ellisse o un rettangolo disegnati a mano in una forma precisa (con la penna e con l’evidenziatore). Per non trasformare lettere e simboli, la forma viene riconosciuta solo se è abbastanza grande (rette da circa 60 unità, curve chiuse da circa 40 di diametro) e ben fatta: la T, l’integrale, l’implicazione, lo 0, la O e il corsivo restano a mano libera. Dopo il riconoscimento puoi continuare subito a scrivere: l’avviso in basso sparisce da solo dopo pochi secondi. Finché è visibile, Modifica mostra le maniglie per spostare o ridimensionare la forma e Mantieni tratto libero riporta il tratto originale. Più tardi puoi regolarla toccandola con il Lazo.'],
    ['Forme solo dopo una pausa', 'visibile con Forme Geometriche Auto attivo, disattivato di partenza: la forma viene riconosciuta solo se tieni fermo il pennino circa mezzo secondo prima di sollevarlo. Utile se anche una T o un integrale grandi vengono ancora trasformati.'],
    ['Scarabocchio Cancella', 'consente di cancellare al volo facendo uno scarabocchio sopra un tratto mentre usi la penna, senza cambiare strumento. Bastano quattro o cinque passate avanti e indietro sullo stesso punto, oppure uno zig-zag che ricopre la parola: il corsivo veloce non viene scambiato per uno scarabocchio. Per cancellazioni più precise usa la Gomma.'],
    ['Rifiuto Palmo', 'ignora i tocchi accidentali della mano sullo schermo quando appoggi il palmo per scrivere con la penna digitale.'],
    ['Solo Stilo (blocca dita)', 'visibile con Rifiuto Palmo attivo: si attiva da solo al primo uso del pennino e resta memorizzato alla riapertura. In modalità Scrivi accetta solo il pennino (le dita restano attive per i pulsanti e per scorrere in modalità Scorri).'],
  ]],
  ['6. Gestire dispense lunghe: Miniature, Segnalibri, Fogli e Ricerca', [
    ['Miniature e Griglia Miniature', 'mostrano l’anteprima di tutte le pagine con gli appunti per saltare rapidamente da un punto all’altro del documento.'],
    ['Segnalibro', 'clicca su Segnalibro sopra la pagina attiva (o nelle miniature) per assegnare un titolo ai passaggi importanti (es. "Teorema di Lagrange", "Esercizio 3").'],
    ['Inserisci foglio e Aggiungi Pagina', 'usa Inserisci pagina nel menu Pagine (oppure il + nelle miniature) per inserire uno spazio di svolgimento tra due pagine del PDF. In fondo al documento, Aggiungi Pagina accoda un nuovo foglio dal modello scelto; i fogli aggiunti possono essere eliminati dalle miniature.'],
    ['Cerca (Ctrl+F)', 'dal menu Pagine o con Ctrl+F: cerca parole nel testo del PDF, nei titoli dei segnalibri e nelle formule LaTeX inserite, spostandoti tra i risultati con le frecce su/giù.'],
  ]],
  ['7. Modalità Proiezione a schermo intero', [
    ['Proiezione (Schermo Intero su cellulare)', 'nasconde intestazioni e pannelli laterali lasciando visibile solo la lavagna con una barra galleggiante essenziale (Penna, Evidenziatore, Laser, Gomma, Lazo, Annulla, inserimento foglio e cambio pagina). Premi Esci oppure il tasto Esc per tornare alla vista completa.'],
  ]],
  ['8. Salvare ed Esportare', [
    ['Esporta PDF', 'genera un file PDF vettoriale completo di pagine originali, fogli aggiunti, tratti, forme geometriche, immagini e formule matematiche. Le forme dell’evidenziatore restano semitrasparenti.'],
    ['Aggiorna PDF (Chrome ed Edge su desktop)', 'al primo salvataggio scegli nome e cartella sul tuo dispositivo. Da quel momento il pulsante diventa Aggiorna PDF: le volte successive le modifiche vengono salvate sullo stesso file senza creare copie.'],
    ['Cambio scheda, file bloccato e Salva con nome', 'il collegamento al file esportato viene ricordato anche se cambi scheda o ricarichi la pagina (al primo clic dopo il rientro consenti la scrittura se il browser lo chiede). Se il PDF è aperto con blocco esclusivo in un altro programma, chiudilo prima di aggiornare oppure usa l’icona accanto (Salva con nome) per creare un nuovo file.'],
    ['Dove vengono salvati i PDF esportati', 'su desktop con Chrome/Edge finiscono nella cartella da te scelta; sugli altri browser o su smartphone vengono salvati nella normale cartella Download del dispositivo.'],
    ['Progetto .leopen', 'la voce Salva progetto .leopen del menu File crea un unico file con PDF, tratti, formule e immagini, modificabile in seguito: riaprilo con Apri progetto .leopen, anche su un altro dispositivo.'],
  ]],
  ['9. Backup, spazio e protezione del lavoro', [
    ['Salvataggio automatico', 'mentre lavori la sessione viene salvata a ogni modifica nella memoria del browser. In alto a destra vedi "Sessione salvata" con l’ora dell’ultimo salvataggio. Se compare un avviso rosso, il salvataggio non è riuscito: esporta subito il progetto .leopen.'],
    ['Backup su file', 'la voce Backup su file del menu File apre la finestra del backup automatico. Su Chrome o Edge per computer scegli una cartella: ogni 5 minuti Leo Pen scrive lì una copia .leopen, tenendone due a rotazione. Il pallino accanto alla voce è verde quando il backup è attivo, arancione se serve un tuo consenso o c’è un errore. Il consenso va riconfermato dopo la riapertura del browser.'],
    ['Spazio del browser', 'la stessa finestra mostra lo spazio usato e disponibile e se il browser ha concesso la conservazione stabile dei dati. Un browser può cancellare i dati di un sito se lo spazio scarseggia: la copia in una cartella è la protezione più sicura.'],
    ['Una sola scheda alla volta', 'Leo Pen non si apre in due schede o finestre insieme, perché salverebbero nello stesso archivio sovrascrivendosi. Se compare l’avviso, chiudi l’altra scheda e riprova, oppure scegli di usare quella corrente.'],
    ['Errore imprevisto', 'se l’app si blocca compare una schermata di recupero con il pulsante per scaricare una copia di emergenza .leopen del lavoro.'],
  ]],
  ['10. Privacy, Dati e Archivio', [
    ['Spazio di lavoro privato', 'ogni utente, browser e dispositivo lavora in uno spazio separato: altri utenti, o i tuoi stessi altri dispositivi, non vedono i tuoi documenti.'],
    ['Nessuna registrazione né invio di dati', 'Leo Pen non richiede account, non registra audio o video, non usa cookie di profilazione e non salva i tuoi file su un server condiviso.'],
    ['Archivio', 'PDF, annotazioni, formule e immagini sono salvati nella memoria locale del browser (IndexedDB). L’Archivio conserva fino a 15 versioni recenti per ogni documento.'],
    ['Ripristino e cancellazione', 'apri Archivio (dalla Home, dal menu File o dal pannello destro) per salvare una versione (Salva Versione), ripristinarne una precedente (Versioni, Ripristina) o eliminare un documento dal dispositivo (icona cestino). Per rimuovere tutti i dati locali puoi cancellare i dati del sito dalle impostazioni del browser.'],
    ['Avvertenza', 'i dati salvati in locale restano legati al browser e al dispositivo in uso: per conservarli a lungo o trasferirli esporta una copia con Esporta PDF o Salva progetto .leopen, oppure attiva il Backup su file.'],
  ]],
  ['11. Installazione (PWA), uso Offline e Guida', [
    ['Che cos’è', 'Leo Pen non richiede file .exe né App Store / Play Store: si installa dal browser come applicazione autonoma con la propria icona e funziona anche senza Internet.'],
    ['PC (Windows / Mac, Chrome o Edge)', 'apri l’indirizzo dell’app in una scheda del browser, poi scegli Installa Offline nel menu File (o nella schermata iniziale) oppure sull’icona Installa nella barra degli indirizzi e conferma.'],
    ['Android (Chrome)', 'tocca Menu (o File, con un documento aperto) e poi Installa Offline (oppure il menu del browser, Aggiungi a schermata Home). Se il telefono chiede il tipo di installazione, scegli "Installa app" e non "Crea scorciatoia".'],
    ['iPhone / iPad (Safari)', 'apri l’app in Safari, tocca Condividi nella barra di Safari, scorri e seleziona "Aggiungi alla schermata Home".'],
    ['Aggiornamenti', 'quando è pronta una nuova versione compare un avviso: aggiorna quando hai finito di lavorare. Il numero di versione è mostrato nell’app.'],
    ['Indicatore Offline e Manuale', 'senza Internet compare l’avviso "Modalità Offline" in basso a sinistra, ma puoi continuare a scrivere, inserire formule ed esportare PDF. Anche questo Manuale resta consultabile offline.'],
  ]],
];

const shortcuts = [
  ['Ctrl + Z (Mac: Cmd + Z)', 'Annulla l’ultimo tratto o operazione'],
  ['Ctrl + Shift + Z (Mac: Cmd + Shift + Z)', 'Ripristina l’operazione annullata'],
  ['Ctrl + C / Ctrl + X', 'Copia / taglia gli elementi selezionati con il Lazo'],
  ['Ctrl + V (Mac: Cmd + V)', 'Incolla gli elementi copiati o un’immagine dagli appunti sulla pagina che stai guardando'],
  ['Ctrl + F (Mac: Cmd + F)', 'Apre la ricerca nel PDF, nei segnalibri e nelle formule'],
  ['Ctrl + Rotella mouse', 'Aumenta o riduce lo zoom del foglio'],
  ['Canc o Backspace', 'Elimina gli elementi selezionati con il Lazo'],
  ['Esc', 'Toglie la selezione (forma o lazo), chiude la ricerca o un menu, esce dalla modalità Proiezione'],
  ['P / H / E / L / R', 'Scelgono Penna, Evidenziatore, Gomma, Lazo, Laser (non funzionano dentro un campo di testo)'],
  ['[ e ]', 'Riducono o aumentano di un passo lo spessore di penna ed evidenziatore'],
];

const pdf = await PDFDocument.create();
const font = await pdf.embedFont(StandardFonts.Helvetica);
const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
const W = 595.28, H = 841.89, M = 50, TOP = H - 56, BOTTOM = 60;
const ink = rgb(0.06, 0.09, 0.16), accent = rgb(0.11, 0.31, 0.65), grey = rgb(0.4, 0.45, 0.52);
let page, y;
const pages = [];
const newPage = () => { page = pdf.addPage([W, H]); pages.push(page); y = TOP; };
const ensure = (h) => { if (y - h < BOTTOM) newPage(); };

function wrap(text, f, size, maxW) {
  const words = text.split(/\s+/); const lines = []; let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (f.widthOfTextAtSize(t, size) <= maxW) cur = t; else { if (cur) lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

newPage();
page.drawText(TITLE, { x: M, y, size: 20, font: bold, color: ink }); y -= 22;
page.drawText(SUB, { x: M, y, size: 10.5, font, color: grey }); y -= 12;
page.drawText(`Versione ${pkg.version}`, { x: M, y, size: 9, font, color: grey }); y -= 26;

for (const [title, items] of sections) {
  ensure(60);
  page.drawText(title, { x: M, y, size: 13, font: bold, color: accent }); y -= 18;
  for (const [term, desc] of items) {
    const size = 10, lh = 13.5, indent = 14;
    const maxW = W - 2 * M - indent;
    // primo rigo: termine in grassetto, poi la descrizione sullo stesso rigo
    const lead = term ? term + ':' : '';
    const leadW = lead ? bold.widthOfTextAtSize(lead, size) + 3.5 : 0;
    const words = desc.split(/\s+/);
    const lines = []; let cur = '', first = true;
    for (const w of words) {
      const avail = maxW - (first ? leadW : 0);
      const t = cur ? cur + ' ' + w : w;
      if (font.widthOfTextAtSize(t, size) <= avail) cur = t;
      else { lines.push(cur); cur = w; first = false; }
    }
    lines.push(cur);
    ensure(lines.length * lh + 4);
    lines.forEach((ln, i) => {
      if (i === 0 && lead) { page.drawText(lead, { x: M + indent, y, size, font: bold, color: ink }); page.drawText(ln, { x: M + indent + leadW, y, size, font, color: ink }); }
      else page.drawText(ln, { x: M + indent, y, size, font, color: ink });
      y -= lh;
    });
    y -= 4;
  }
  y -= 8;
}

ensure(40 + shortcuts.length * 22);
page.drawText('12. Riepilogo scorciatoie da tastiera (PC)', { x: M, y, size: 13, font: bold, color: accent }); y -= 20;
for (const [k, d] of shortcuts) {
  const dl = wrap(d, font, 10, W - 2 * M - 250);
  ensure(dl.length * 13.5 + 8);
  page.drawText(k, { x: M + 14, y, size: 10, font: bold, color: ink });
  dl.forEach((ln, i) => page.drawText(ln, { x: M + 250, y: y - i * 13.5, size: 10, font, color: ink }));
  y -= dl.length * 13.5 + 8;
}

pages.forEach((p, i) => {
  const t = `${TITLE} · Manuale d’Uso Completo`; const n = `Pagina ${i + 1} di ${pages.length}`;
  p.drawText(t, { x: M, y: 32, size: 8.5, font, color: grey });
  p.drawText(n, { x: W - M - font.widthOfTextAtSize(n, 8.5), y: 32, size: 8.5, font, color: grey });
});
pdf.setTitle(`${TITLE} · Manuale d’Uso Completo`);
pdf.setSubject('Guida utente: strumenti lavagna, LaTeX, PDF, backup, privacy e installazione PWA');
pdf.setAuthor('Leo Pen');
writeFileSync(new URL('../public/Manuale_Leo_Pen.pdf', import.meta.url), await pdf.save());
console.log(`Manuale rigenerato: ${pages.length} pagine`);
