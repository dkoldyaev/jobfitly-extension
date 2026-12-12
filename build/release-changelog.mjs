#!/usr/bin/env node
// Prepares the release assets that describe the current version:
//   dist-release/changelog.json  — changelog.json plus latest_version (from package.json), read by the web app
//   dist-release/notes.md        — release notes for the GitHub Release
// Fails when changelog.json has no entry for the package.json version.

import fs from 'node:fs'
import path from 'node:path'
import { ROOT_DIR } from './config.mjs'

const OUT_DIR = path.join(ROOT_DIR, 'dist-release')

const { version } = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'))
const changelog = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'changelog.json'), 'utf8'))
const release = changelog.releases?.[version]

if (!release) {
  console.error(`changelog.json has no entry for version ${version} (package.json)`)
  process.exit(1)
}

const notes = [`Released ${release.date}`, '']
for (const [locale, changes] of Object.entries(release.changes)) {
  notes.push(`### ${locale}`, ...changes.map((c) => `- ${c}`), '')
}

fs.mkdirSync(OUT_DIR, { recursive: true })
fs.writeFileSync(
  path.join(OUT_DIR, 'changelog.json'),
  JSON.stringify({ latest_version: version, ...changelog }, null, 2) + '\n',
)
fs.writeFileSync(path.join(OUT_DIR, 'notes.md'), notes.join('\n'))
console.log(`✔ Release assets for ${version}: ${OUT_DIR}`)
