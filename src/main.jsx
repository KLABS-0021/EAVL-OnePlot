// Starting point: puts the app on the page.
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import CrashGuard from './components/CrashScreen.jsx';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <CrashGuard><App /></CrashGuard>
  </React.StrictMode>
);
