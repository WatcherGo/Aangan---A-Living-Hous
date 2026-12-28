import { ConvexAuthProvider } from '@convex-dev/auth/react';
import { ConvexReactClient } from 'convex/react';
import { createRoot } from 'react-dom/client';
import { api } from '../convex/_generated/api';
import App from './App.tsx';
import { I18nProvider } from './i18n/I18nContext.tsx';
import './index.css';

const convexUrl = (import.meta.env.VITE_CONVEX_URL ?? '').trim();
const convexClient = convexUrl ? new ConvexReactClient(convexUrl) : null;

const rootEl = document.getElementById('root')!;

if (convexClient) {
  createRoot(rootEl).render(
    <I18nProvider>
      <ConvexAuthProvider
        client={convexClient}
        api={{
          refreshSession: api.auth.refreshSession,
          signOut: api.auth.signOut,
          isAuthenticated: api.auth.isAuthenticated,
        }}
      >
        <App hasConvex={true} />
      </ConvexAuthProvider>
    </I18nProvider>,
  );
} else {
  createRoot(rootEl).render(
    <I18nProvider>
      <App hasConvex={false} />
    </I18nProvider>,
  );
}
