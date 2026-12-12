#!/usr/bin/env node
// Decides which per-environment releases the Release workflow builds. A release is tagged
// v<package.json version>-<environment> and carries build.json ({ environment, app_url, version }).
//
//   node build/release-plan.mjs --environment dev --app-url https://dev.example.com
//       one environment (dispatched by the Jobfitly deploy script); skipped when its release for this
//       version already targets the same URL
//   node build/release-plan.mjs
//       every environment that already has a release, with the URL of its latest one (a version bump)
//
// Prints {"include":[{"environment","app_url","tag","replace"}]} — a GitHub Actions matrix.
// Uses the gh CLI (GH_TOKEN) against the current repository (GITHUB_REPOSITORY).

import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import { ROOT_DIR } from './config.mjs'

const TAG_RE = /^v(\d+)\.(\d+)\.(\d+)-([a-z0-9-]+)$/
const ENV_RE = /^[a-z0-9-]+$/

const { values: args } = parseArgs({
  options: { environment: { type: 'string' }, 'app-url': { type: 'string' } },
})
const { version } = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'))

function gh(...ghArgs) {
  return execFileSync('gh', ghArgs, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
}

function releaseTags() {
  return JSON.parse(gh('release', 'list', '--limit', '1000', '--json', 'tagName')).map((r) => r.tagName)
}

function buildInfo(tag) {
  try {
    return JSON.parse(gh('release', 'download', tag, '--pattern', 'build.json', '--output', '-'))
  } catch {
    console.error(`::warning::${tag} has no readable build.json, skipped`)
    return null
  }
}

function compareVersions(a, b) {
  for (let i = 1; i <= 3; i++) {
    const d = Number(a[i]) - Number(b[i])
    if (d !== 0) return d
  }
  return 0
}

function target(environment, appUrl, tags) {
  const tag = `v${version}-${environment}`
  if (!tags.includes(tag)) return { environment, app_url: appUrl, tag, replace: false }
  return buildInfo(tag)?.app_url === appUrl ? null : { environment, app_url: appUrl, tag, replace: true }
}

const tags = releaseTags()
const include = []

if (args.environment !== undefined || args['app-url'] !== undefined) {
  const environment = args.environment ?? ''
  const appUrl = args['app-url'] ?? ''
  if (!ENV_RE.test(environment)) throw new Error(`Invalid environment name "${environment}"`)
  if (new URL(appUrl).protocol !== 'https:') throw new Error(`APP_URL must be https, got "${appUrl}"`)
  const t = target(environment, new URL(appUrl).origin, tags)
  if (t) include.push(t)
} else {
  const latestByEnv = new Map()
  for (const tag of tags) {
    const m = TAG_RE.exec(tag)
    if (!m) continue
    const current = latestByEnv.get(m[4])
    if (!current || compareVersions(m, current) > 0) latestByEnv.set(m[4], m)
  }
  for (const [environment, m] of latestByEnv) {
    const info = buildInfo(m[0])
    if (!info) continue
    const t = target(environment, info.app_url, tags)
    if (t) include.push(t)
  }
}

console.log(JSON.stringify({ include }))
