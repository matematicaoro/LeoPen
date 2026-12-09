import { useEffect, useState } from 'react';

type Katex = typeof import('katex').default;
let cached: Katex | null = null;
let pending: Promise<Katex> | null = null;

export function loadKatex(): Promise<Katex> {
  if (cached) return Promise.resolve(cached);
  if (!pending) {
    pending = import('katex').then((m) => (cached = m.default)).catch((err) => { pending = null; throw err; });
  }
  return pending;
}

/** KaTeX, caricato al primo uso: `null` finché non è pronto. */
export function useKatex(): Katex | null {
  const [katex, setKatex] = useState<Katex | null>(cached);
  useEffect(() => {
    if (katex) return;
    let alive = true;
    loadKatex().then((k) => { if (alive) setKatex(() => k); }).catch(() => {});
    return () => { alive = false; };
  }, [katex]);
  return katex;
}
