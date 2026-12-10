// Sentry for the extension's own pages (popup, service worker). Shared by both: the service worker bundle
// (extension/build/build.mjs) imports it from here, where @sentry/browser resolves.
// Reporting is off when the build has no EXTENSION_SENTRY_DSN.
import * as Sentry from '@sentry/browser';

let enabled = false;

function extensionVersion() {
  try {
    return globalThis.chrome?.runtime?.getManifest?.().version ?? null;
  } catch {
    return null;
  }
}

/** @param {{ dsn: string | null, environment: string | null, context: 'popup' | 'background' }} options */
export function initExtensionSentry({ dsn, environment, context }) {
  if (enabled || !dsn) return;
  const version = extensionVersion();
  Sentry.init({
    dsn,
    environment: environment || undefined,
    release: version ? `job-tracker-extension@${version}` : undefined,
    // Nothing about the user or the pages they browse: no cookies, headers, bodies or query strings, and no
    // console or click breadcrumbs (the console holds parsed vacancy data)
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    integrations: (defaults) => [
      ...defaults.filter((integration) => !['Breadcrumbs', 'Console'].includes(integration.name)),
      Sentry.breadcrumbsIntegration({ dom: false }),
    ],
    initialScope: { tags: { context } },
  });
  enabled = true;
}

/** Reports an exception; false when reporting is off. */
export function captureError(error, extra) {
  if (!enabled) return false;
  Sentry.captureException(error, extra ? { extra } : undefined);
  return true;
}

/** Reports an error without an exception object (an HTTP status, a parser verdict); false when reporting is off. */
export function captureErrorMessage(message, extra) {
  if (!enabled) return false;
  Sentry.captureMessage(message, { level: 'error', ...(extra ? { extra } : {}) });
  return true;
}
