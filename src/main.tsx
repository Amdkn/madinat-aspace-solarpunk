import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { startOrchestrator } from './orchestrator/useOrchestrator';

void startOrchestrator();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
