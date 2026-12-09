import {beforeEach, describe, expect, it} from 'vitest';
import {PEN_GRACE_MS, isPenNear, notePenEvent, resetPenProximity} from '../src/utils/penProximity';

describe('vicinanza della penna', () => {
  beforeEach(() => resetPenProximity());

  it('senza penna i tocchi non sono ignorati', () => {
    expect(isPenNear(1000)).toBe(false);
  });

  it('con la penna giù i tocchi sono ignorati, anche a lungo', () => {
    notePenEvent('pointerdown', 1000);
    expect(isPenNear(1000 + 60_000)).toBe(true);
  });

  it('dopo che la penna si alza c\'è un margine, poi i tocchi tornano validi', () => {
    notePenEvent('pointerdown', 1000);
    notePenEvent('pointerup', 1500);
    expect(isPenNear(1500 + PEN_GRACE_MS - 1)).toBe(true);
    expect(isPenNear(1500 + PEN_GRACE_MS + 1)).toBe(false);
  });

  it('anche la penna in hover (vicina allo schermo) conta', () => {
    notePenEvent('pointermove', 5000);
    expect(isPenNear(5200)).toBe(true);
    expect(isPenNear(5000 + PEN_GRACE_MS + 10)).toBe(false);
  });

  it('un annullamento della penna la considera sollevata', () => {
    notePenEvent('pointerdown', 100);
    notePenEvent('pointercancel', 200);
    expect(isPenNear(200 + PEN_GRACE_MS + 1)).toBe(false);
  });
});
