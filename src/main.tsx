import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    try {
      if (sessionStorage.getItem('fmip_sw_reloaded') === '1') return;
      sessionStorage.setItem('fmip_sw_reloaded', '1');
    } catch {
      // ignore storage errors
    }
    window.location.reload();
  });
}

createRoot(document.getElementById('root')!).render(<App />);
