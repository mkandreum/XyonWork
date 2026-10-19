import React from 'react';
import ReactDOM from 'react-dom/client';
// Self-hosted fonts (no Google Fonts request: avoids sending visitors' IP to a third party).
// Only latin + latin-ext subsets; weights match the ones the UI uses.
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-ext-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-ext-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-ext-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/inter/latin-ext-700.css';
import '@fontsource/inter/latin-800.css';
import '@fontsource/inter/latin-ext-800.css';
import '@fontsource/inter/latin-900.css';
import '@fontsource/inter/latin-ext-900.css';
import '@fontsource/inter-tight/latin-700.css';
import '@fontsource/inter-tight/latin-ext-700.css';
import '@fontsource/inter-tight/latin-800.css';
import '@fontsource/inter-tight/latin-ext-800.css';
import '@fontsource/inter-tight/latin-900.css';
import '@fontsource/inter-tight/latin-ext-900.css';
import './index.css';
import App from './App';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);