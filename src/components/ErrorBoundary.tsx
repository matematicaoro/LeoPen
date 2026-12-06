import React from 'react';
import { loadActiveDocumentLocal } from '../utils/localDocStore';
import { exportProject } from '../utils/projectFile';

interface State { error: Error | null; exportMessage: string | null }

/**
 * Evita la pagina bianca in aula: se un componente va in errore mostra una
 * schermata di recupero con ricarica e copia di emergenza (.leopen) dell'ultimo
 * stato salvato nell'archivio locale.
 */
export class ErrorBoundary extends React.Component<{children: React.ReactNode}, State> {
  state: State = { error: null, exportMessage: null };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Leo Pen: errore di interfaccia', error, info.componentStack);
  }

  private emergencyExport = async () => {
    try {
      const doc = await loadActiveDocumentLocal();
      if (!doc) { this.setState({ exportMessage: 'Nessun documento salvato da esportare.' }); return; }
      await exportProject(doc);
      this.setState({ exportMessage: 'Copia di emergenza scaricata.' });
    } catch (e) {
      console.error('Leo Pen: esportazione di emergenza', e);
      this.setState({ exportMessage: 'Esportazione non riuscita.' });
    }
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main role="alert" style={{maxWidth: 520, margin: '15vh auto', padding: 24, fontFamily: 'system-ui, sans-serif', color: '#0f172a'}}>
        <h1 style={{fontSize: 22, marginBottom: 12}}>Qualcosa è andato storto</h1>
        <p style={{marginBottom: 16}}>
          Il lavoro salvato non è stato cancellato. Puoi ricaricare l'app oppure scaricare subito una copia di emergenza dell'ultimo stato salvato.
        </p>
        <div style={{display: 'flex', gap: 12, flexWrap: 'wrap'}}>
          <button onClick={() => window.location.reload()} style={{padding: '10px 16px', borderRadius: 8, background: '#0f172a', color: 'white'}}>Ricarica</button>
          <button onClick={this.emergencyExport} style={{padding: '10px 16px', borderRadius: 8, background: '#e2e8f0'}}>Scarica copia di emergenza (.leopen)</button>
        </div>
        {this.state.exportMessage && <p style={{marginTop: 12}}>{this.state.exportMessage}</p>}
        <pre style={{marginTop: 20, fontSize: 11, color: '#64748b', whiteSpace: 'pre-wrap'}}>{this.state.error.message}</pre>
      </main>
    );
  }
}
