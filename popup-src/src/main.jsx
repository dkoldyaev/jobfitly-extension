import React from 'react';
import ReactDOM from 'react-dom/client';
import { ErrorBoundary } from '@sentry/react';
import Popup from './Popup';
import { initExtensionSentry } from './sentry.js';
import { msg } from '../../messages.js';

initExtensionSentry({ dsn: __SENTRY_DSN__, environment: __SENTRY_ENVIRONMENT__, context: 'popup' });

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {/* A render error goes to Sentry; the user gets plain words */}
    <ErrorBoundary fallback={<p style={{ padding: 16 }}>{msg('unexpected')}</p>}>
      <Popup />
    </ErrorBoundary>
  </React.StrictMode>,
);
