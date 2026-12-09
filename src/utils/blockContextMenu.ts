/**
 * Su un PC touch una pressione prolungata (il polso appoggiato, un dito fermo, il tasto della penna) fa aprire il
 * menu del tasto destro e interrompe la scrittura. Nell'app non serve: si blocca ovunque, tranne nei campi di testo,
 * dove restano utili copia e incolla.
 */
export function shouldBlockContextMenu(target: EventTarget | null): boolean {
  const el = target instanceof Element ? target : null;
  return !el?.closest('input, textarea, select, [contenteditable="true"]');
}

export function installContextMenuBlock(doc: Document = document): void {
  doc.addEventListener('contextmenu', (e) => {
    if (shouldBlockContextMenu(e.target)) e.preventDefault();
  });
}
