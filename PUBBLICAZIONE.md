# Leo Pen — GitHub Pages

1. Accedi a GitHub con l'account matematicaoro e crea un repository pubblico chiamato esattamente `LeoPen`, con branch `main`.
2. Estrai lo ZIP. Carica tutti i file e le cartelle nella radice del repository, inclusa `.github/workflows/pages.yml` (la cartella nascosta è indispensabile). Non caricare lo ZIP stesso. Puoi usare GitHub Desktop o Git.
3. In Settings → Pages → Build and deployment → Source seleziona GitHub Actions.
4. In Actions → Pubblica Leo Pen → Run workflow, avvia il workflow sul branch main.
5. Attendi che build e deploy siano verdi. Apri https://matematicaoro.github.io/LeoPen/.
6. In Edge installa l'app dal menu App. Verifica apertura PDF, salvataggio, esportazione e funzionamento offline prima della lezione.

Gli aggiornamenti al branch main avviano automaticamente una nuova compilazione. Il workflow non usa Gemini. Il repository pubblico rende visibile il codice, non i documenti salvati localmente nel browser. Non caricare documenti personali nel repository.

Se la compilazione fallisce, apri Actions e copia il messaggio di errore. Le versioni delle dipendenze sono quelle del progetto originale; non sono state verificate contro npm in questo ambiente. Il lockfile `package-lock.json` è incluso e va committato insieme alle modifiche alle dipendenze. Non è stato eseguito un collaudo browser o offline. Il manuale PDF preesistente non è stato riscritto.
