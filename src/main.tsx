import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/pixel.css';
import './styles/v2.css';
import './styles/title.css';
import { V2App } from './v2/ui/V2App';
import {
  applyDisplaySettings,
  loadDisplaySettings,
} from './systems/displaySettings';

applyDisplaySettings(loadDisplaySettings());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <V2App />
  </StrictMode>,
);
