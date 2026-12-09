import {describe, expect, it} from 'vitest';
import {acquireEditorLock, type LockManagerLike} from '../src/utils/editorLock';

/** Simula la semantica delle Web Locks: ifAvailable restituisce null se occupato; steal rifiuta il possessore. */
function fakeLocks(): LockManagerLike {
  let holder: {reject: (e: unknown) => void} | null = null;
  return {
    request(_name, options, callback) {
      if (!options.steal && holder) {
        return options.ifAvailable ? Promise.resolve(callback(null)) : new Promise(() => {});
      }
      if (options.steal && holder) holder.reject(new DOMException('rubato', 'AbortError'));
      return new Promise((resolve, reject) => {
        const me = {reject};
        holder = me;
        Promise.resolve(callback({})).then(
          (v) => { if (holder === me) holder = null; resolve(v); },
          (e) => { if (holder === me) holder = null; reject(e); }
        );
      });
    },
  };
}

describe('blocco editor', () => {
  it('la prima scheda ottiene il blocco, la seconda risulta occupata', async () => {
    const locks = fakeLocks();
    const first = await acquireEditorLock({locks});
    expect(first.state).toBe('held');
    expect((await acquireEditorLock({locks})).state).toBe('busy');
  });

  it('dopo il rilascio il blocco torna disponibile', async () => {
    const locks = fakeLocks();
    const first = await acquireEditorLock({locks});
    if (first.state !== 'held') throw new Error('atteso held');
    first.release();
    await first.lost;
    expect((await acquireEditorLock({locks})).state).toBe('held');
  });

  it('chi usa "steal" prende il controllo e la scheda precedente viene avvisata', async () => {
    const locks = fakeLocks();
    const first = await acquireEditorLock({locks});
    if (first.state !== 'held') throw new Error('atteso held');
    let lost = false;
    void first.lost.then(() => { lost = true; });
    const second = await acquireEditorLock({locks, steal: true});
    expect(second.state).toBe('held');
    await first.lost;
    expect(lost).toBe(true);
  });

  it('senza Web Locks l\'app non viene bloccata', async () => {
    expect((await acquireEditorLock({locks: undefined})).state).toBe('unsupported');
  });

  it('se la richiesta viene rifiutata subito, non blocca l\'app', async () => {
    const broken: LockManagerLike = {request: () => Promise.reject(new Error('SecurityError'))};
    expect((await acquireEditorLock({locks: broken})).state).toBe('unsupported');
  });
});
