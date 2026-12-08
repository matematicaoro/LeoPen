/**
 * Evita che due schede o finestre di Leo Pen scrivano lo stesso archivio locale
 * (l'ultima a salvare cancellerebbe il lavoro dell'altra). Usa le Web Locks API.
 */
export const EDITOR_LOCK_NAME = 'leopen-editor';

export interface LockManagerLike {
  request(
    name: string,
    options: { ifAvailable?: boolean; steal?: boolean },
    callback: (lock: unknown | null) => Promise<unknown> | unknown
  ): Promise<unknown>;
}

export type LockOutcome =
  | { state: 'held'; release: () => void; lost: Promise<void> }
  | { state: 'busy' }
  | { state: 'unsupported' };

export async function acquireEditorLock(
  options: { steal?: boolean; locks?: LockManagerLike | undefined } = {}
): Promise<LockOutcome> {
  const locks: LockManagerLike | undefined =
    'locks' in options
      ? options.locks
      : typeof navigator !== 'undefined'
        ? ((navigator as unknown as { locks?: LockManagerLike }).locks)
        : undefined;
  if (!locks || typeof locks.request !== 'function') return { state: 'unsupported' };

  return new Promise<LockOutcome>((resolve) => {
    let release!: () => void;
    const released = new Promise<void>((r) => { release = r; });
    let markLost!: () => void;
    const lost = new Promise<void>((r) => { markLost = r; });

    let request: Promise<unknown>;
    try {
      request = locks.request(
        EDITOR_LOCK_NAME,
        options.steal ? { steal: true } : { ifAvailable: true },
        async (lock) => {
          if (!lock) { resolve({ state: 'busy' }); return; }
          resolve({ state: 'held', release, lost });
          await released;
        }
      );
    } catch {
      resolve({ state: 'unsupported' });
      return;
    }
    // Il blocco finisce quando viene rilasciato o quando un'altra scheda lo "ruba" (la richiesta viene rifiutata).
    request.then(() => markLost(), () => { resolve({ state: 'unsupported' }); markLost(); });
  });
}
