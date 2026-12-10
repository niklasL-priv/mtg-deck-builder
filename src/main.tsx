import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { CollectionProvider } from './hooks/useCollection';
import { DecksProvider } from './hooks/useDecks';
import { PriceHistoryProvider } from './hooks/usePriceHistory';
import { registerServiceWorker } from './lib/pwa';
import { ToastProvider } from './components/Toast';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';

const root = document.getElementById('root');
if (!root) throw new Error('#root fehlt');
createRoot(root).render(
  <StrictMode>
    <DecksProvider>
      <CollectionProvider>
        <PriceHistoryProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </PriceHistoryProvider>
      </CollectionProvider>
    </DecksProvider>
  </StrictMode>,
);

registerServiceWorker();
