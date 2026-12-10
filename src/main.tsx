import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { CollectionProvider } from './hooks/useCollection';
import { DecksProvider } from './hooks/useDecks';
import { PriceHistoryProvider } from './hooks/usePriceHistory';
import { registerServiceWorker } from './lib/pwa';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('#root fehlt');
createRoot(root).render(
  <StrictMode>
    <DecksProvider>
      <CollectionProvider>
        <PriceHistoryProvider>
          <App />
        </PriceHistoryProvider>
      </CollectionProvider>
    </DecksProvider>
  </StrictMode>,
);

registerServiceWorker();
