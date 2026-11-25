import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { useEditorStore } from './store/useEditorStore';
import { installStaleBuildRecovery } from './utils/staleBuild';
import './index.css';

// After a deploy, an old tab may request a lazy chunk that no longer exists.
// An empty editor reloads onto the new build; an open document is never discarded.
installStaleBuildRecovery(() => useEditorStore.getState().hasDocument);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}
