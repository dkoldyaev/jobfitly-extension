# Jobfitly browser extension

Chrome (Manifest V3) extension for [Jobfitly](https://jobfitly.app): saves a job vacancy from the open tab in one click
and parses vacancy pages the Jobfitly backend cannot fetch itself (sites behind login or bot protection).

Vacancy parsing comes from [@jobfitly/parsers](https://github.com/dkoldyaev/jobfitly-parsers), the same package the
Jobfitly backend uses. Its parser domains become the extension's `host_permissions`.

## Layout

| Path | What it is |
|---|---|
| `background.js` | Service worker: context menu, API calls, task queue via Mercure |
| `offscreen.js`, `offscreen.html` | Offscreen document that runs the parsers on fetched HTML (needs `DOMParser`) |
| `popup-src/` | Popup UI (React + MUI, built with Vite) |
| `build/` | Build scripts: config from env, manifest generation, release assets |
| `changelog.json` | Changelog by version and locale; published with every release |

## Build

Requires Node.js 22.13+.

```sh
npm ci
cp .env.example .env   # set APP_URL
npm run build          # development build in dist/, load it via chrome://extensions → "Load unpacked"
```

The development build prints the extension ID; the web app needs it as `EXTENSION_ID`.

Production build (store package `jobfitly-extension.zip`):

```sh
APP_URL=https://jobfitly.app npm run build:prod
```

Configuration (`.env`, `.env.<mode>` or the environment, see `.env.example`):

- `APP_URL` — required, origin of the web app. Production requires https and not localhost.
- `EXTENSION_KEY` — optional, development only: pins the unpacked extension ID to the published one.
- `EXTENSION_SENTRY_DSN` — optional: Sentry DSN; empty disables error reporting.

## Release

1. Bump `version` in `package.json` and add the matching entry to `changelog.json`.
2. Commit, tag `vX.Y.Z` and push the tag.
3. The Release workflow builds the production package and publishes a GitHub Release with
   `jobfitly-extension.zip` and `changelog.json`.
4. Upload `jobfitly-extension.zip` to the Chrome Web Store.

The web app links to `releases/latest/download/jobfitly-extension.zip` and reads `changelog.json` from the latest
release to suggest updates.

## License

[MIT](LICENSE)
