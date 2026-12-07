#!/usr/bin/env node
// Manages the throwaway Quiltt session for the provider sandbox smoke test.
// See ../README.md for the full run.
//
//   mint    Creates a fresh, empty profile in the sandbox environment and a
//           session token for it, using the environment's API secret. Refuses
//           any environment but the one named in QUILTT_SANDBOX_ENVIRONMENT_ID.
//   build   Builds a Capacitor example app with that token and syncs it into
//           the generated native project for <platform>.
//   verify  Asks the Quiltt API, as the session's profile, which Connections it
//           owns. Passes only if it owns exactly one OAuth Finicity Connection.
//           Prints the IDs the on-device assertion flow compares against.
//   revoke  Revokes the session, so the token bundled into the device build
//           stops working.
//
// Secrets stay out of output: the API secret is only read from the
// environment, and the session token is only written to a 0600 file in the run
// directory and handed to the build's environment, never printed. Profile and
// Connection IDs are not secrets and are printed.
//
// Usage:
//   node sandbox-session.mjs mint   --run-dir <dir>
//   node sandbox-session.mjs build  --run-dir <dir> --app <app dir> --platform <android|ios>
//   node sandbox-session.mjs verify --run-dir <dir> [--timeout 300]
//   node sandbox-session.mjs revoke --run-dir <dir>

import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

// The Capacitor SDK always loads the Connector from https://<id>.quiltt.app,
// which is served by the same deployment as these hosts. A sandbox ("test"
// mode) environment lives on that deployment; nothing here targets another.
const AUTH_URL = 'https://auth.quiltt.io'
const API_URL = 'https://api.quiltt.io'

const EXPECTED_PROVIDER = 'FINICITY'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    'run-dir': { type: 'string' },
    app: { type: 'string' },
    platform: { type: 'string' },
    timeout: { type: 'string', default: '300' },
  },
})

const [command] = positionals
const runDir = values['run-dir']

const fail = (message) => {
  console.error(`sandbox-session: ${message}`)
  process.exit(1)
}

if (!runDir || !['mint', 'build', 'verify', 'revoke'].includes(command)) {
  fail('usage: sandbox-session.mjs <mint|build|verify|revoke> --run-dir <dir> [options]')
}

const sessionPath = join(runDir, 'session.json')

const requireEnv = (name) => {
  const value = process.env[name]?.trim()
  if (!value) fail(`${name} is not set`)
  return value
}

const readSession = () => {
  if (!existsSync(sessionPath)) fail(`${sessionPath} not found; run mint first`)
  return JSON.parse(readFileSync(sessionPath, 'utf8'))
}

// Error bodies are summarised, never echoed: a 4xx body can repeat request
// fields back.
const request = async (url, init) => {
  const response = await fetch(url, init)
  const text = await response.text()
  let body
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = null
  }
  return { status: response.status, ok: response.ok, body }
}

const mint = async () => {
  const apiSecret = requireEnv('QUILTT_SANDBOX_API_SECRET')
  const environmentId = requireEnv('QUILTT_SANDBOX_ENVIRONMENT_ID')

  if (existsSync(sessionPath)) {
    fail(`${sessionPath} already exists; each run needs a fresh profile, so use a new --run-dir`)
  }

  // No userId or uuid: the server creates a new, empty profile.
  const { status, ok, body } = await request(`${AUTH_URL}/v1/users/sessions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiSecret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  })

  if (!ok || !body?.token || !body?.userId) fail(`session create failed with HTTP ${status}`)

  if (body.environmentId !== environmentId) {
    // Wrong environment: kill the token before anything can use it.
    await revokeToken(body.token)
    fail(
      `the API secret belongs to environment ${body.environmentId}, not ` +
        `QUILTT_SANDBOX_ENVIRONMENT_ID (${environmentId}); the session was revoked`
    )
  }

  mkdirSync(runDir, { recursive: true, mode: 0o700 })
  writeFileSync(
    sessionPath,
    JSON.stringify(
      {
        token: body.token,
        profileId: body.userId,
        environmentId: body.environmentId,
        expiresAt: body.expiresAt ?? null,
        mintedAt: new Date().toISOString(),
      },
      null,
      2
    ),
    { mode: 0o600 }
  )
  chmodSync(sessionPath, 0o600)

  console.log(`PROFILE_ID=${body.userId}`)
  console.log(`ENVIRONMENT_ID=${body.environmentId}`)
  if (body.expiresAt) console.log(`EXPIRES_AT=${body.expiresAt}`)
}

const build = () => {
  const { app, platform } = values
  if (!app || !['android', 'ios'].includes(platform)) {
    fail('build needs --app <example app dir> and --platform <android|ios>')
  }
  const appLauncherUrl = requireEnv('QUILTT_SANDBOX_APP_LINK')
  const connectorId = requireEnv('QUILTT_SANDBOX_CONNECTOR_ID')
  const { token } = readSession()

  if (!appLauncherUrl.startsWith('https://')) {
    fail('QUILTT_SANDBOX_APP_LINK must be an https:// Universal Link / App Link')
  }

  const env = {
    ...process.env,
    VITE_QUILTT_AUTH_TOKEN: token,
    VITE_QUILTT_CONNECTOR_ID: connectorId,
    VITE_APP_LAUNCHER_URL: appLauncherUrl,
    VITE_QUILTT_SANDBOX_SMOKE: 'true',
    // The fixture popup probe and its mixed-content allowance stay out.
    VITE_QUILTT_E2E: 'false',
  }
  // The secret is not needed past mint; keep it out of the build's children.
  delete env.QUILTT_SANDBOX_API_SECRET

  const cwd = resolve(app)
  for (const args of [
    ['run', 'build'],
    ['exec', 'cap', 'sync', platform],
  ]) {
    const result = spawnSync('pnpm', args, { cwd, env, stdio: 'inherit' })
    if (result.status !== 0) fail(`pnpm ${args.join(' ')} failed`)
  }
}

const verify = async () => {
  const { token, profileId } = readSession()
  const deadline = Date.now() + Number(values.timeout) * 1000

  // Connections are created from Finicity's webhooks, which can trail the
  // Connector's exit, so poll until one shows up.
  let last
  while (Date.now() < deadline) {
    const { status, ok, body } = await request(`${API_URL}/v1/graphql`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: '{ profile { id } connections { id provider oauth status } }',
      }),
    })
    if (!ok || body?.errors) {
      fail(`GraphQL query failed with HTTP ${status}${body?.errors ? ' and GraphQL errors' : ''}`)
    }

    last = body.data
    if (last.connections?.length) break
    await new Promise((done) => setTimeout(done, 5000))
  }

  const connections = last?.connections ?? []
  const problems = []
  if (last?.profile?.id !== profileId) {
    problems.push(`session resolves to profile ${last?.profile?.id}, expected ${profileId}`)
  }
  if (connections.length !== 1) {
    problems.push(`profile owns ${connections.length} Connections, expected exactly 1`)
  }
  const [connection] = connections
  if (connection && String(connection.provider).toUpperCase() !== EXPECTED_PROVIDER) {
    problems.push(`Connection provider is ${connection.provider}, expected ${EXPECTED_PROVIDER}`)
  }
  if (connection && connection.oauth !== true) {
    problems.push(`Connection oauth is ${connection.oauth}, expected true`)
  }

  for (const connectionSummary of connections) {
    console.error(
      `  ${connectionSummary.id} provider=${connectionSummary.provider} ` +
        `oauth=${connectionSummary.oauth} status=${connectionSummary.status}`
    )
  }
  if (problems.length) fail(`ownership check failed:\n  - ${problems.join('\n  - ')}`)

  console.log(`PROFILE_ID=${profileId}`)
  console.log(`CONNECTION_ID=${connection.id}`)
}

const revokeToken = (token) =>
  request(`${AUTH_URL}/v1/users/session`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })

const revoke = async () => {
  const { token } = readSession()
  const { status, ok } = await revokeToken(token)
  // 401 means the token is already dead, which is the goal.
  if (!ok && status !== 401) fail(`session revoke failed with HTTP ${status}`)
  console.log('Session revoked')
}

await { mint, build, verify, revoke }[command]()
