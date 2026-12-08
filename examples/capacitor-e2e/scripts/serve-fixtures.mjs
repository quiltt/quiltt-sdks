#!/usr/bin/env node
// Serves the native E2E fixtures to the emulator or simulator:
//
// - http://<host>:8973 serves fixtures/ (popup probe frame and landed page, the
//   fixture bank). The Android emulator reaches it as 10.0.2.2.
// - https://fixture.quiltt.app (port 443) serves the fixture Connector, when
//   `--cert` and `--key` are given. The SDK only loads a Connector from a Quiltt
//   host over HTTPS, so the test maps that name to this machine and trusts the
//   certificate from scripts/make-fixture-certs.sh.
//
// Every request is logged, so a failed run shows what the device fetched.
//
// Usage: node serve-fixtures.mjs [--cert cert.pem --key key.pem [--https-port 443]]

import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import http from 'node:http'
import https from 'node:https'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const HTTP_PORT = 8973

const fixturesDir = fileURLToPath(new URL('../fixtures/', import.meta.url))
const contentTypes = { '.html': 'text/html; charset=utf-8' }

const { values } = parseArgs({
  options: {
    cert: { type: 'string' },
    key: { type: 'string' },
    'https-port': { type: 'string', default: '443' },
  },
})

const log = (scheme, request, status) => {
  console.log(`${new Date().toISOString()} ${scheme} ${request.method} ${request.url} ${status}`)
}

const sendFile = async (scheme, request, response, path) => {
  try {
    const body = await readFile(path)
    response.writeHead(200, {
      'content-type': contentTypes[extname(path)] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    })
    response.end(body)
    log(scheme, request, 200)
  } catch {
    response.writeHead(404).end('Not found')
    log(scheme, request, 404)
  }
}

http
  .createServer((request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://fixtures')
    const path = normalize(join(fixturesDir, pathname))

    if (!path.startsWith(fixturesDir)) {
      response.writeHead(403).end()
      log('http', request, 403)
      return
    }

    void sendFile('http', request, response, path)
  })
  .listen(HTTP_PORT, () => console.log(`Fixtures on http://127.0.0.1:${HTTP_PORT}`))

if (values.cert && values.key) {
  https
    .createServer(
      { cert: readFileSync(values.cert), key: readFileSync(values.key) },
      (request, response) => {
        // The SDK loads the Connector at its origin root with query parameters.
        void sendFile('https', request, response, join(fixturesDir, 'connector.html'))
      }
    )
    .listen(Number(values['https-port']), () =>
      console.log(`Fixture Connector on https://127.0.0.1:${values['https-port']}`)
    )
}
