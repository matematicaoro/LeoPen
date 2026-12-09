import {describe, expect, it} from 'vitest';
import {formatBytes, isQuotaError, readStorageHealth, requestPersistence} from '../src/utils/storageHealth';

describe('storageHealth', () => {
  it('calcola la percentuale di spazio usato', async () => {
    const h = await readStorageHealth({persisted: async () => true, estimate: async () => ({usage: 80, quota: 100})});
    expect(h).toEqual({persisted: true, usage: 80, quota: 100, ratio: 0.8});
  });

  it('non fallisce se il browser non espone le API', async () => {
    expect(await readStorageHealth(undefined)).toEqual({persisted: null, usage: null, quota: null, ratio: null});
    const broken = {persisted: async () => { throw new Error('x'); }, estimate: async () => { throw new Error('y'); }};
    expect((await readStorageHealth(broken)).ratio).toBeNull();
  });

  it('chiede la persistenza solo se non già concessa', async () => {
    let calls = 0;
    expect(await requestPersistence({persisted: async () => true, persist: async () => { calls++; return true; }})).toBe(true);
    expect(calls).toBe(0);
    expect(await requestPersistence({persisted: async () => false, persist: async () => { calls++; return false; }})).toBe(false);
    expect(calls).toBe(1);
    expect(await requestPersistence(undefined)).toBeNull();
  });

  it('riconosce gli errori di spazio esaurito', () => {
    expect(isQuotaError(new DOMException('x', 'QuotaExceededError'))).toBe(true);
    expect(isQuotaError({message: 'The quota has been exceeded'})).toBe(true);
    expect(isQuotaError(new Error('altro'))).toBe(false);
    expect(isQuotaError(null)).toBe(false);
  });

  it('formatta le dimensioni', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(50 * 1024 * 1024)).toBe('50 MB');
  });
});
