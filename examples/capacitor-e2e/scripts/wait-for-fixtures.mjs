#!/usr/bin/env node
// Waits until serve-fixtures.mjs answers on both origins, verifying the fixture
// Connector's certificate against the fixture CA the device will trust. Uses
// Node's TLS stack so the check is the same on Linux and macOS runners.
//
// Usage: node wait-for-fixtures.mjs --ca ca.pem

import { readFileSync } from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import { parseArgs } from 'node:util'

const { values } = parseArgs({ options: { ca: { type: 'string' } } })
if (!values.ca) {
  console.error('Usage: wait-for-fixtures.mjs --ca ca.pem')
  process.exit(1)
}
const ca = readFileSync(values.ca)

const check = (client, options) =>
  new Promise((resolve, reject) => {
    const request = client.get(options, (response) => {
      response.resume()
      if (response.statusCode === 200) resolve()
      else reject(new Error(`${options.path} returned ${response.statusCode}`))
    })
    request.on('error', reject)
  })

let lastError
for (let attempt = 0; attempt < 30; attempt++) {
  try {
    await check(http, { host: '127.0.0.1', port: 8973, path: '/popup-frame.html' })
    await check(https, {
      host: '127.0.0.1',
      port: 443,
      path: '/',
      servername: 'fixture.quiltt.app',
      headers: { host: 'fixture.quiltt.app' },
      ca,
    })
    console.log('Fixtures are being served')
    process.exit(0)
  } catch (error) {
    lastError = error
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
}

console.error(`Fixtures are not being served: ${lastError?.message}`)
process.exit(1)
