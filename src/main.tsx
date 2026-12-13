import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  const notifyQuota = () => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  };
  (window as unknown as { gm_authFailure?: () => void }).gm_authFailure = notifyQuota;
  const origError = console.error;
  console.error = (...args: unknown[]) => {
    if (
      args.some(
        (a) =>
          typeof a === 'string' &&
          (a.includes('OverQuotaMapError') || a.includes('QuotaExceededError'))
      )
    ) {
      notifyQuota();
    }
    origError.apply(console, args);
  };
}

createRoot(document.getElementById('root')!).render(<App />);

