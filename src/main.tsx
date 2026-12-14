import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    gm_authFailure?: () => void;
    __tracenestGmpQuotaBannerFired?: boolean;
  }
}

// Case A Google Maps Demo Key quota-exceeded global listener
window.gm_authFailure = () => {
  if (!window.__tracenestGmpQuotaBannerFired) {
    window.__tracenestGmpQuotaBannerFired = true;
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { source: 'gm_authFailure' } }));
  }
};

const originalConsoleError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  originalConsoleError(...args);
  const joined = args.map((a) => (typeof a === 'string' ? a : '')).join(' ');
  if (
    joined.includes('OverQuotaMapError') ||
    joined.includes('QuotaExceededError') ||
    joined.includes('ApiNotActivatedMapError')
  ) {
    if (!window.__tracenestGmpQuotaBannerFired) {
      window.__tracenestGmpQuotaBannerFired = true;
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { source: 'console' } }));
    }
  }
};

createRoot(document.getElementById('root')!).render(<App />);
