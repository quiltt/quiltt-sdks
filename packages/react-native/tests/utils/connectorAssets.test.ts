import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  checkConnectorUrl,
  extractConnectorAssetUrls,
  probeConnectorAssets,
} from '@/utils/connectorAssets'
import type { ErrorReporter } from '@/utils/error/ErrorReporter'

const DOCUMENT_URL = 'https://example.quiltt.app/?mode=webview&agent=react-native'

const documentWith = (head: string) =>
  `<!doctype html><html><head>${head}</head><body></body></html>`

describe('extractConnectorAssetUrls', () => {
  it('extracts the module entry and its preload dependencies in order', () => {
    const html = documentWith(`
      <link rel="modulepreload" href="https://cdn.quiltt.io/vite/assets/components-CAvRjkX1.js">
      <script type="module" src="https://cdn.quiltt.io/vite/connector/application.js"></script>
      <link rel="preload" as="script" href="https://cdn.quiltt.io/vite/assets/ScreenInspector-DWVe7A-M.js">
    `)

    expect(extractConnectorAssetUrls(html, DOCUMENT_URL)).toEqual([
      'https://cdn.quiltt.io/vite/assets/components-CAvRjkX1.js',
      'https://cdn.quiltt.io/vite/connector/application.js',
      'https://cdn.quiltt.io/vite/assets/ScreenInspector-DWVe7A-M.js',
    ])
  })

  it('resolves relative assets against the document URL and deduplicates them', () => {
    const html = documentWith(`
      <link rel="modulepreload" href="/vite/assets/entry.js">
      <link rel="modulepreload" href="https://example.quiltt.app/vite/assets/entry.js">
      <script type="module" src="/vite/connector/application.js"></script>
    `)

    expect(extractConnectorAssetUrls(html, DOCUMENT_URL)).toEqual([
      'https://example.quiltt.app/vite/assets/entry.js',
      'https://example.quiltt.app/vite/connector/application.js',
    ])
  })

  it('ignores non-module scripts, non-script preloads, and third-party URLs', () => {
    const html = documentWith(`
      <link rel="stylesheet" href="https://cdn.quiltt.io/vite/assets/index.css">
      <link rel="icon" href="https://cdn.quiltt.io/favicon.ico">
      <link rel="preload" as="font" href="https://cdn.quiltt.io/fonts/inter.woff2">
      <link rel="preload" as="script" href="https://evil.example.com/analytics.js">
      <script src="https://cdn.quiltt.io/legacy.js"></script>
      <script type="module" src="http://cdn.quiltt.io/insecure.js"></script>
      <script type="module" src="https://cdn.quiltt.io/vite/connector/application.js"></script>
    `)

    expect(extractConnectorAssetUrls(html, DOCUMENT_URL)).toEqual([
      'https://cdn.quiltt.io/vite/connector/application.js',
    ])
  })

  it('caps the probe at twelve assets', () => {
    const links = Array.from(
      { length: 20 },
      (_, index) =>
        `<link rel="modulepreload" href="https://cdn.quiltt.io/vite/assets/chunk-${index}.js">`
    ).join('')

    expect(extractConnectorAssetUrls(documentWith(links), DOCUMENT_URL)).toHaveLength(12)
  })

  it('returns an empty list when the document declares no module graph', () => {
    expect(
      extractConnectorAssetUrls(documentWith('<title>Connector</title>'), DOCUMENT_URL)
    ).toEqual([])
  })
})

describe('probeConnectorAssets', () => {
  const assets = [
    'https://cdn.quiltt.io/vite/connector/application.js',
    'https://cdn.quiltt.io/vite/assets/components-CAvRjkX1.js',
  ]

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const mockStatuses = (
    statuses: Record<string, number | (() => number)>,
    calls: Array<{ url: string; method: string }>
  ) => {
    vi.spyOn(global, 'fetch').mockImplementation((input: any, init?: any) => {
      const url = String(input)
      calls.push({ url, method: init?.method ?? 'GET' })

      const status = statuses[url]
      const resolved = typeof status === 'function' ? status() : (status ?? 200)
      return Promise.resolve(new Response(null, { status: resolved }))
    })
  }

  it('passes when every declared asset responds successfully', async () => {
    const calls: Array<{ url: string; method: string }> = []
    mockStatuses({}, calls)

    await expect(probeConnectorAssets(assets)).resolves.toBeNull()
    expect(calls).toHaveLength(2)
    expect(calls.every((call) => call.method === 'HEAD')).toBe(true)
  })

  it('reports a missing asset with its URL and status', async () => {
    const calls: Array<{ url: string; method: string }> = []
    mockStatuses({ [assets[1]]: 404 }, calls)

    await expect(probeConnectorAssets(assets)).resolves.toEqual({
      url: assets[1],
      statusCode: 404,
    })
  })

  it('does not retry a deterministic 404', async () => {
    const calls: Array<{ url: string; method: string }> = []
    mockStatuses({ [assets[0]]: 404 }, calls)

    await probeConnectorAssets([assets[0]])
    expect(calls).toHaveLength(1)
  })

  it('falls back to a ranged GET when the CDN rejects HEAD', async () => {
    const calls: Array<{ url: string; method: string }> = []
    mockStatuses({ [assets[0]]: 405 }, calls)

    await expect(probeConnectorAssets([assets[0]])).resolves.toBeNull()
    expect(calls.map((call) => call.method)).toEqual(['HEAD', 'GET'])
  })

  it('leaves an asset unverified when both HEAD and the ranged GET are blocked', async () => {
    const calls: Array<{ url: string; method: string }> = []
    mockStatuses({ [assets[0]]: 403 }, calls)

    await expect(probeConnectorAssets([assets[0]])).resolves.toBeNull()
    expect(calls.map((call) => call.method)).toEqual(['HEAD', 'GET'])
  })

  it('retries a transient 5xx once', async () => {
    let attempts = 0
    const calls: Array<{ url: string; method: string }> = []
    mockStatuses(
      {
        [assets[0]]: () => {
          attempts += 1
          return attempts === 1 ? 503 : 200
        },
      },
      calls
    )

    await expect(probeConnectorAssets([assets[0]])).resolves.toBeNull()
    expect(attempts).toBe(2)
  })

  it('reports an asset that keeps failing after the retry', async () => {
    const calls: Array<{ url: string; method: string }> = []
    mockStatuses({ [assets[0]]: 503 }, calls)

    await expect(probeConnectorAssets([assets[0]])).resolves.toEqual({
      url: assets[0],
      statusCode: 503,
    })
  })

  it('returns a confirmed failure without waiting for slower probes', async () => {
    let slowProbeAborted = false

    vi.spyOn(global, 'fetch').mockImplementation((input: any, init?: any) => {
      if (String(input) === assets[0]) return Promise.resolve(new Response(null, { status: 404 }))

      // A slow probe that only ever settles when its request is cancelled.
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          slowProbeAborted = true
          reject(new DOMException('Aborted', 'AbortError'))
        })
      })
    })

    await expect(probeConnectorAssets(assets)).resolves.toEqual({
      url: assets[0],
      statusCode: 404,
    })
    expect(slowProbeAborted).toBe(true)
  })

  it('does not wait for a body it does not need', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue(
      new Response(new ReadableStream({ start() {} }), { status: 200 })
    )

    await expect(probeConnectorAssets([assets[0]])).resolves.toBeNull()
  })

  it('keeps a confirmed failure when the deadline aborts another probe', async () => {
    const controller = new AbortController()

    vi.spyOn(global, 'fetch').mockImplementation((input: any, init?: any) => {
      if (String(input) === assets[0]) return Promise.resolve(new Response(null, { status: 404 }))

      // Stays pending until the overall deadline cancels it, like a slow CDN.
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'))
        })
      })
    })

    const probing = probeConnectorAssets(assets, controller.signal)
    await new Promise((resolve) => setTimeout(resolve, 0))
    controller.abort()

    await expect(probing).resolves.toEqual({ url: assets[0], statusCode: 404 })
  })

  it('aborts when the deadline fires and no probe reached a confirmed result', async () => {
    const controller = new AbortController()

    vi.spyOn(global, 'fetch').mockImplementation((_input: any, init?: any) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'))
        })
      })
    })

    const probing = probeConnectorAssets(assets, controller.signal)
    await new Promise((resolve) => setTimeout(resolve, 0))
    controller.abort()

    await expect(probing).rejects.toMatchObject({ name: 'PreflightAbortError' })
  })
})

describe('checkConnectorUrl', () => {
  it('returns the verdict without waiting for the telemetry report', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue(new Response(null, { status: 404 }))

    // A report that never settles must not hold the error screen behind the
    // loading state.
    const notify = vi.fn(() => new Promise<void>(() => {}))
    const reporter = { notify } as unknown as ErrorReporter

    await expect(checkConnectorUrl(DOCUMENT_URL, reporter)).resolves.toEqual({
      checked: true,
      error: 'An error occurred loading the Connector. Response status: 404',
      errorCode: 'preflight_failed',
      statusCode: 404,
    })
    expect(notify).toHaveBeenCalledTimes(1)
  })

  it('keeps a stalled response body inside the preflight deadline', async () => {
    vi.useFakeTimers()

    try {
      vi.spyOn(global, 'fetch').mockImplementation((_input: any, init?: any) =>
        Promise.resolve(
          new Response(
            new ReadableStream({
              start(controller) {
                init?.signal?.addEventListener('abort', () =>
                  controller.error(new DOMException('Aborted', 'AbortError'))
                )
              },
            }),
            { status: 200, headers: { 'Content-Type': 'text/html' } }
          )
        )
      )

      const notify = vi.fn(() => new Promise<void>(() => {}))
      const reporter = { notify } as unknown as ErrorReporter

      const verdict = checkConnectorUrl(DOCUMENT_URL, reporter)
      const expected = expect(verdict).resolves.toMatchObject({
        errorCode: 'preflight_failed',
        error: 'The Connector did not respond in time.',
      })

      await vi.advanceTimersByTimeAsync(15_000)
      await expected
    } finally {
      vi.useRealTimers()
    }
  })
})
