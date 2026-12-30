import { isPenNear } from './penProximity';

/** Oltre questi limiti non è un tocco deliberato su un pulsante, ma il polso appoggiato. */
const MAX_CONTACT_PX = 45;
const MAX_TAP_MS = 700;
const MAX_MOVE_PX = 14;
/** Tempo lasciato al browser per il suo clic, così non se ne fanno due. */
const NATIVE_CLICK_MS = 60;

/**
 * Con un altro contatto sullo schermo (il polso, o un tocco rimasto «appeso» dopo che si è aperta la barra di
 * Windows) il browser non trasforma il tocco in clic e i pulsanti sembrano morti. Qui il clic si fa a mano.
 */
export function installTapFallback(doc: Document = document): void {
  const downs = new Map<number, { button: HTMLButtonElement; x: number; y: number; at: number }>();
  let lastClick: { button: Element | null; at: number } = { button: null, at: -Infinity };

  doc.addEventListener('click', (e) => {
    lastClick = { button: (e.target as Element | null)?.closest?.('button') ?? null, at: performance.now() };
  }, true);

  doc.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || e.isPrimary) return;
    const button = (e.target as Element | null)?.closest?.('button');
    if (!button || isPenNear() || Math.max(e.width, e.height) > MAX_CONTACT_PX) return;
    downs.set(e.pointerId, { button, x: e.clientX, y: e.clientY, at: performance.now() });
  }, true);

  doc.addEventListener('pointerup', (e) => {
    const down = downs.get(e.pointerId);
    downs.delete(e.pointerId);
    if (!down || isPenNear()) return;
    if (performance.now() - down.at > MAX_TAP_MS || Math.hypot(e.clientX - down.x, e.clientY - down.y) > MAX_MOVE_PX) return;
    window.setTimeout(() => {
      const alreadyClicked = lastClick.button === down.button && lastClick.at >= down.at;
      if (!alreadyClicked && down.button.isConnected) down.button.click();
    }, NATIVE_CLICK_MS);
  }, true);

  doc.addEventListener('pointercancel', (e) => downs.delete(e.pointerId), true);
}
