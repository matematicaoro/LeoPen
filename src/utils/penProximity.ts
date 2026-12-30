/**
 * Vicinanza della penna. Mentre si scrive con la penna il polso appoggiato genera tocchi: se un digitizer li
 * dichiara «piccoli» la sola misura del contatto non basta. Finché la penna è giù, o è stata vista (anche in
 * hover) da meno di PEN_GRACE_MS, i tocchi con le dita vengono ignorati.
 */
export const PEN_GRACE_MS = 700;

let penDown = false;
let penSeenAt = -Infinity;
let installed = false;
const arrivalListeners = new Set<() => void>();

/** Avvisa a ogni evento della penna: chi ha un tocco in corso lo annulla, perché era il polso. */
export function onPenSeen(listener: () => void): () => void {
  arrivalListeners.add(listener);
  return () => arrivalListeners.delete(listener);
}

export function notePenEvent(type: string, now: number = performance.now()): void {
  penSeenAt = now;
  if (type === 'pointerdown') penDown = true;
  else if (type === 'pointerup' || type === 'pointercancel') penDown = false;
}

export function isPenNear(now: number = performance.now()): boolean {
  return penDown || now - penSeenAt < PEN_GRACE_MS;
}

/** La finestra ha perso il fuoco: il «sollevata» della penna può non arrivare mai. Se scrive ancora, conta il movimento. */
export function notePenInterrupted(): void {
  penDown = false;
}

export function resetPenProximity(): void {
  penDown = false;
  penSeenAt = -Infinity;
}

/** Ascolta gli eventi della penna sull'intera finestra (una sola volta). */
export function installPenProximity(target: Window = window): void {
  if (installed) return;
  installed = true;
  target.addEventListener('blur', notePenInterrupted);
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'pointerover']) {
    target.addEventListener(
      type,
      (e) => {
        if ((e as PointerEvent).pointerType !== 'pen') return;
        notePenEvent(type);
        arrivalListeners.forEach((listener) => listener());
      },
      true
    );
  }
}
