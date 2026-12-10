import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { DecksProvider } from './hooks/useDecks';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('#root fehlt');
createRoot(root).render(
  <StrictMode>
    <DecksProvider>
      <App />
    </DecksProvider>
  </StrictMode>,
);
