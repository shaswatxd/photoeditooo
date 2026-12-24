import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { useEditorStore } from './store/useEditorStore';
import { installStaleBuildRecovery } from './utils/staleBuild';
import { registerServiceWorker } from './pwa/serviceWorkerClient';
import { notify } from './components/common/ToastContainer';
// Bundled with the app (no request to Google Fonts): regular, medium and semibold.
import '@fontsource-variable/dinish';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans/700.css';
import './index.css';

// After a deploy, an old tab may request a lazy chunk that no longer exists.
// An empty editor reloads onto the new build; an open document is never discarded.
installStaleBuildRecovery(() => useEditorStore.getState().hasDocument);

const OFFLINE_COPY_DELAY_MS = 10_000;

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const register = () =>
    registerServiceWorker(() => notify('PhotoEditooo is ready to work offline', 'success', 4000));
  window.addEventListener('load', () => {
    // On a first visit the offline copy (about 4 MB) waits, so it doesn't slow down
    // opening the first photo. Later visits check for a new version at once.
    if (navigator.serviceWorker.controller) register();
    else window.setTimeout(register, OFFLINE_COPY_DELAY_MS);
  });
}
