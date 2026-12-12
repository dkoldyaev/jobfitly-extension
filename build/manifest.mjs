// Generates manifest.json for the given build config.
// Edit this file instead of dist/manifest.json (which is overwritten on every build).

import fs from 'node:fs'
import path from 'node:path'
import { registry } from '@jobfitly/parsers'
import { ROOT_DIR } from './config.mjs'

// The extension version lives in package.json only.
const { version } = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'))

// Origins of the web app allowed to talk to the extension via
// chrome.runtime.sendMessage(EXTENSION_ID, …) — see externally_connectable.
// Chrome match patterns without an explicit port match any port,
// so "http://localhost/*" covers both Vite (5173) and the backend (8000).
function webAppMatches({ mode, apiBase }) {
  if (mode === 'development') {
    const matches = ['http://localhost/*', 'http://127.0.0.1/*']
    if (apiBase) {
      try {
        const u = new URL(apiBase)
        if (u.hostname !== 'localhost' && u.hostname !== '127.0.0.1') {
          matches.push(`${u.protocol}//${u.hostname}/*`)
        }
      } catch {}
    }
    return matches
  }
  return [`${apiBase}/*`]
}

function getParserPermissions() {
  const permissions = new Set()
  for (const parser of registry.allParsers()) {
    if (parser.domains) {
      for (const domain of parser.domains) {
        permissions.add(`*://*.${domain}/*`)
        permissions.add(`*://${domain}/*`)
      }
    }
  }
  return Array.from(permissions)
}

// The store build of the production deployment is plain "Jobfitly"; every other build says what it targets.
function extensionName({ mode, environment }) {
  if (mode === 'development') return 'Jobfitly (dev)'
  return environment && environment !== 'production' ? `Jobfitly (${environment})` : 'Jobfitly'
}

// Copied from icons/ by build.mjs (also used for notifications)
const ICONS = { 16: 'icons/icon-16.png', 48: 'icons/icon-48.png', 128: 'icons/icon-128.png' }

export function buildManifest(config) {
  const manifest = {
    manifest_version: 3,
    name: extensionName(config),
    version,
    description: 'Save job vacancies to Jobfitly in one click.',
    permissions: [
      'activeTab',
      'scripting',
      'tabs',
      'alarms',
      'contextMenus',
      'notifications',
      'storage',
      'offscreen',
    ],
    host_permissions: [
      // API origin: lets the service worker call the backend with cookies, bypassing CORS.
      `${config.apiBase}/*`,
      // Dynamically generated parser permissions
      ...getParserPermissions()
    ],
    background: {
      service_worker: 'background.js',
      type: 'module',
    },
    icons: ICONS,
    action: {
      default_icon: ICONS,
      default_popup: 'popup/index.html',
      default_title: 'Add to Jobfitly',
    },
    externally_connectable: {
      matches: webAppMatches(config),
    },
  }

  if (config.extensionKey) {
    manifest.key = config.extensionKey
  }

  return manifest
}
