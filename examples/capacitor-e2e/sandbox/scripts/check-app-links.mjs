#!/usr/bin/env node
// Preflight for the provider sandbox smoke test: checks that the HTTPS
// appLauncherUrl is set up to open the signed app as an iOS Universal Link and
// a verified Android App Link, before anyone spends a device run on it.
//
// It checks what the OS will fetch: apple-app-site-association and
// assetlinks.json on the link's host. It cannot check that the OS has accepted
// them on a particular device; see ../README.md for that.
//
// Usage:
//   node check-app-links.mjs --app-link https://host/path \
//     [--ios-app-id TEAMID.bundle.id] \
//     [--android-package app.id --android-sha256 AA:BB:...]

import { parseArgs } from 'node:util'

const { values } = parseArgs({
  options: {
    'app-link': { type: 'string' },
    'ios-app-id': { type: 'string' },
    'android-package': { type: 'string' },
    'android-sha256': { type: 'string' },
  },
})

const problems = []
const passes = []

const appLink = values['app-link']
let url
try {
  url = new URL(appLink ?? '')
} catch {
  console.error('Usage: check-app-links.mjs --app-link https://host/path [platform options]')
  process.exit(1)
}

if (url.protocol !== 'https:') {
  // A custom scheme would bypass the OS verification this test is about.
  problems.push(`appLauncherUrl must be https://, got ${url.protocol}`)
}
if (url.hash) problems.push('appLauncherUrl must not have a fragment; the Connector rejects it')

if (!values['ios-app-id'] && !values['android-package']) {
  problems.push('pass --ios-app-id and/or --android-package with --android-sha256')
}
if (values['android-package'] && !values['android-sha256']) {
  problems.push('--android-package needs --android-sha256, the signing certificate fingerprint')
}

// Both files must be served directly over HTTPS: neither OS follows redirects
// for them.
const fetchJson = async (path) => {
  const target = new URL(path, url.origin)
  let response
  try {
    response = await fetch(target, { redirect: 'manual' })
  } catch (error) {
    problems.push(`${target} could not be fetched: ${error.message}`)
    return null
  }
  if (response.status !== 200) {
    problems.push(`${target} returned HTTP ${response.status}; it must be a direct 200`)
    return null
  }
  try {
    return await response.json()
  } catch {
    problems.push(`${target} is not valid JSON`)
    return null
  }
}

// apple-app-site-association path patterns: `*` matches any run of characters,
// `?` matches one.
const globMatches = (pattern, value) => {
  const source = pattern
    .split('')
    .map((char) => {
      if (char === '*') return '.*'
      if (char === '?') return '.'
      return char.replace(/[.+^${}()|[\]\\]/g, '\\$&')
    })
    .join('')
  return new RegExp(`^${source}$`).test(value)
}

const iosPathMatches = (detail, path) => {
  if (Array.isArray(detail.components)) {
    for (const component of detail.components) {
      if (component['/'] === undefined || !globMatches(component['/'], path)) continue
      return component.exclude !== true
    }
    return false
  }
  if (Array.isArray(detail.paths)) {
    for (const pattern of detail.paths) {
      if (pattern.startsWith('NOT ')) {
        if (globMatches(pattern.slice(4), path)) return false
      } else if (globMatches(pattern, path)) {
        return true
      }
    }
  }
  return false
}

if (values['ios-app-id'] && url.protocol === 'https:') {
  const appId = values['ios-app-id']
  const aasa = await fetchJson('/.well-known/apple-app-site-association')
  if (aasa) {
    const details = aasa.applinks?.details ?? []
    const detail = details.find((entry) =>
      [...(entry.appIDs ?? []), ...(entry.appID ? [entry.appID] : [])].includes(appId)
    )
    if (!detail) {
      problems.push(`apple-app-site-association has no applinks entry for ${appId}`)
    } else if (!iosPathMatches(detail, url.pathname)) {
      problems.push(`apple-app-site-association entry for ${appId} does not match ${url.pathname}`)
    } else {
      passes.push(`iOS: ${url.host}${url.pathname} is a Universal Link for ${appId}`)
    }
  }
}

if (values['android-package'] && values['android-sha256'] && url.protocol === 'https:') {
  const packageName = values['android-package']
  const fingerprint = values['android-sha256'].toUpperCase()
  const statements = await fetchJson('/.well-known/assetlinks.json')
  if (statements) {
    const statement = (Array.isArray(statements) ? statements : []).find(
      (entry) =>
        entry.relation?.includes('delegate_permission/common.handle_all_urls') &&
        entry.target?.namespace === 'android_app' &&
        entry.target?.package_name === packageName
    )
    if (!statement) {
      problems.push(`assetlinks.json has no handle_all_urls statement for ${packageName}`)
    } else if (
      !(statement.target.sha256_cert_fingerprints ?? [])
        .map((value) => value.toUpperCase())
        .includes(fingerprint)
    ) {
      problems.push(
        `assetlinks.json lists ${packageName} without the signing fingerprint ${fingerprint}`
      )
    } else {
      passes.push(`Android: ${url.host} delegates App Links to ${packageName}`)
    }
  }
}

for (const message of passes) console.log(`ok  ${message}`)
if (problems.length) {
  for (const message of problems) console.error(`err ${message}`)
  process.exit(1)
}
