import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/game.css';
import './styles/title.css';
import { applyDisplaySettings, loadDisplaySettings } from './systems/displaySettings';
import { App } from './ui/App';

applyDisplaySettings(loadDisplaySettings());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
