import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/pixel.css';
import App from './App';
import {
  applyDisplaySettings,
  loadDisplaySettings,
} from './systems/displaySettings';

applyDisplaySettings(loadDisplaySettings());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
