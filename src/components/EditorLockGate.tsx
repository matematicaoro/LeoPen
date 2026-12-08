import React, { useCallback, useEffect, useRef, useState } from 'react';
import { acquireEditorLock, type LockOutcome } from '../utils/editorLock';

type GateState = 'checking' | 'held' | 'busy' | 'lost';

/**
 * Mostra l'app solo se questa è l'unica scheda/finestra che la sta usando.
 * Se un'altra scheda è già aperta, l'app non parte: due schede che salvano nello stesso archivio
 * si sovrascriverebbero a vicenda.
 */
export function EditorLockGate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<GateState>('checking');
  const releaseRef = useRef<(() => void) | null>(null);
  const aliveRef = useRef(true);

  const apply = useCallback((outcome: LockOutcome) => {
    if (!aliveRef.current) {
      if (outcome.state === 'held') outcome.release();
      return;
    }
    if (outcome.state === 'busy') { setState('busy'); return; }
    if (outcome.state === 'unsupported') { setState('held'); return; }
    releaseRef.current?.();
    releaseRef.current = outcome.release;
    setState('held');
    void outcome.lost.then(() => {
      if (aliveRef.current && releaseRef.current === outcome.release) {
        releaseRef.current = null;
        setState('lost');
      }
    });
  }, []);

  const acquire = useCallback(async (steal: boolean) => {
    setState('checking');
    apply(await acquireEditorLock({ steal }));
  }, [apply]);

  useEffect(() => {
    aliveRef.current = true;
    void acquire(false);
    return () => {
      aliveRef.current = false;
      const release = releaseRef.current;
      releaseRef.current = null;
      release?.();
    };
  }, [acquire]);

  if (state === 'held') return <>{children}</>;
  if (state === 'checking') return null;

  return (
    <main role="alertdialog" aria-labelledby="lock-title" style={{ maxWidth: 520, margin: '15vh auto', padding: 24, fontFamily: 'system-ui, sans-serif', color: '#0f172a' }}>
      <h1 id="lock-title" style={{ fontSize: 22, marginBottom: 12 }}>
        {state === 'lost' ? 'Un’altra scheda ha preso il controllo' : 'Leo Pen è già aperto in un’altra scheda o finestra'}
      </h1>
      <p style={{ marginBottom: 16 }}>
        Usare due schede insieme può far perdere il lavoro, perché salvano nello stesso archivio e una cancella le modifiche dell’altra.
        Chiudi l’altra scheda e riprova, oppure usa questa scheda: l’altra verrà bloccata.
      </p>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <button onClick={() => void acquire(false)} style={{ padding: '10px 16px', borderRadius: 8, background: '#0f172a', color: 'white' }}>Riprova</button>
        <button onClick={() => void acquire(true)} style={{ padding: '10px 16px', borderRadius: 8, background: '#e2e8f0' }}>Usa questa scheda</button>
      </div>
    </main>
  );
}
