# Lavori rimandati

Quando si riprende un punto: aggiornare `version` in `package.json` e aggiungere una nota in `NOTE_1.2.md`.

## Da fare
- **Manuale PDF:** si rigenera con `node scripts/genera-manuale.mjs` (testo nello script); aggiornarlo quando cambiano le funzioni.

## Limiti noti
- Se si cambiano gli estremi di una forma con le maniglie (non spostandola né ridimensionandola intera), «Mantieni tratto libero» riporta il tratto com'era stato disegnato, non la forma modificata.
- L'archivio tiene un solo PDF per documento: se in futuro un documento potesse cambiare PDF, gli snapshot più vecchi userebbero quello nuovo.
- Alla chiusura improvvisa il salvataggio dell'archivio può non fare in tempo a completarsi; la sessione attiva è comunque salvata a ogni modifica.
