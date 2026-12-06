import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import 'katex/dist/katex.min.css';
import './index.css';

const updateSW = registerSW({immediate: true, onRegisteredSW(_url, registration) {
  if (!registration) return;
  const check = () => { if (navigator.onLine) void registration.update().catch(() => {}); };
  check();
  window.addEventListener('focus', check);
}, onNeedRefresh() {
  const button = document.createElement('button');
  button.textContent = 'Aggiornamento disponibile · applica dopo la lezione';
  button.style.cssText = 'position:fixed;bottom:8px;right:8px;z-index:9999;background:#334155;color:white;padding:8px 12px;border-radius:6px;font-size:12px';
  button.onclick = () => { if (window.confirm('Hai salvato il progetto? Applicare ora l’aggiornamento?')) void updateSW(true); };
  document.body.appendChild(button);
}});

createRoot(document.getElementById('root')!).render(<App />);
