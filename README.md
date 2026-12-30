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
| `quickScore.js` | Rough match percentage of the open vacancy on the icon badge (`npm test`) |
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

Every Jobfitly deployment (Dokploy environment) gets its own build, because the API origin is baked in.
Releases are tagged `v<version>-<environment>` (e.g. `v2.0.0-dev`, `v2.0.0-production`) and carry
`jobfitly-extension.zip`, `changelog.json` and `build.json` (`environment`, `app_url`, `version`).

- The Jobfitly deploy script (`dokploy:deploy`) dispatches the Release workflow with the environment name and its
  public URL after each deploy. Nothing is rebuilt when that release already exists for the same URL.
- A new version: bump `version` in `package.json`, add its entry to `changelog.json`, push to main. The workflow
  rebuilds every environment that has a release, with the URL from its latest `build.json`.
- By hand: `gh workflow run release.yml -f environment=dev -f app_url=https://dev.example.com`.

The `production` release is marked latest; upload its `jobfitly-extension.zip` to the Chrome Web Store. Other
environments are prereleases and their extension is named `Jobfitly (<environment>)`.

The web app finds the newest release of its own environment and serves its zip (`/extension.zip`) and changelog.

## License

[MIT](LICENSE)
