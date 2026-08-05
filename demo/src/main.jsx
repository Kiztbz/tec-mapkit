import React from 'react';
import ReactDOM from 'react-dom/client';
// MapLibre ships its own CSS; tec-mapkit's engine can fall back to injecting a
// minimal version of it, but a real consumer app should import the genuine
// one — so the demo does exactly what its own README tells you to do.
import 'maplibre-gl/dist/maplibre-gl.css';
import './index.css';
import App from './App.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
