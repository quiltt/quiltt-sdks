import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type MockResponse = {
  status: number
  statusText: string
  headers: Headers
  text: () => Promise<string>
}

const createResponse = ({
  status,
  statusText = 'OK',
  data,
  bodyText,
}: {
  status: number
  statusText?: string
  data?: unknown
  bodyText?: string
}): MockResponse => ({
  status,
  statusText,
  headers: new Headers(),
  text: () => Promise.resolve(bodyText ?? (data === undefined ? '' : JSON.stringify(data))),
})

describe('fetchWithRetry', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.useFakeTimers()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('returns parsed JSON for successful responses', async () => {
    fetchMock.mockResolvedValueOnce(createResponse({ status: 200, data: { hello: 'world' } }))

    const { fetchWithRetry } = await import('@/api/rest/fetchWithRetry')
    const response = await fetchWithRetry<{ hello: string }>('/test', { method: 'GET' })

    expect(fetchMock).toHaveBeenCalledWith('/test', { method: 'GET' })
    expect(response).toMatchObject({
      data: { hello: 'world' },
      status: 200,
      statusText: 'OK',
      ok: true,
    })
  })

  it('returns null data for a 204 with no body', async () => {
    fetchMock.mockResolvedValueOnce(createResponse({ status: 204 }))

    const { fetchWithRetry } = await import('@/api/rest/fetchWithRetry')
    const response = await fetchWithRetry('/test')

    expect(response.data).toBeNull()
    expect(response.ok).toBe(true)
  })

  it('keeps a bodyless accepted challenge as a successful response', async () => {
    fetchMock.mockResolvedValueOnce(createResponse({ status: 202, statusText: 'Accepted' }))

    const { fetchWithRetry } = await import('@/api/rest/fetchWithRetry')
    const response = await fetchWithRetry('/test', { retry: true })

    expect(response).toMatchObject({ status: 202, data: null, ok: true })
  })

  it('uses custom validateStatus for non-2xx responses', async () => {
    fetchMock.mockResolvedValueOnce(
      createResponse({ status: 404, statusText: 'Not Found', data: null })
    )

    const { fetchWithRetry } = await import('@/api/rest/fetchWithRetry')
    const response = await fetchWithRetry('/test', {
      validateStatus: (status) => status < 500,
    })

    expect(response.status).toBe(404)
    expect(response.ok).toBe(true)
  })

  it('rejects non-retryable statuses when retry is disabled', async () => {
    fetchMock.mockResolvedValueOnce(createResponse({ status: 400, statusText: 'Bad Request' }))

    const { fetchWithRetry } = await import('@/api/rest/fetchWithRetry')

    await expect(fetchWithRetry('/test', { retry: false })).rejects.toThrow(
      'HTTP error with status 400'
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('does not retry non-retryable statuses even when retry is enabled', async () => {
    fetchMock.mockResolvedValueOnce(createResponse({ status: 400, statusText: 'Bad Request' }))

    const { fetchWithRetry } = await import('@/api/rest/fetchWithRetry')

    await expect(fetchWithRetry('/test', { retry: true, retriesRemaining: 3 })).rejects.toThrow(
      'HTTP error with status 400'
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('retries 429 responses when retry is enabled', async () => {
    fetchMock
      .mockResolvedValueOnce(createResponse({ status: 429, statusText: 'Too Many Requests' }))
      .mockResolvedValueOnce(createResponse({ status: 200, data: { success: true } }))

    const { fetchWithRetry } = await import('@/api/rest/fetchWithRetry')
    const promise = fetchWithRetry<{ success: boolean }>('/test', {
      retry: true,
      retriesRemaining: 1,
    })

    await vi.runAllTimersAsync()
    await expect(promise).resolves.toMatchObject({
      status: 200,
      ok: true,
      data: { success: true },
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('caps 429 retries independently of the general retry budget', async () => {
    fetchMock.mockResolvedValue(createResponse({ status: 429, statusText: 'Too Many Requests' }))

    const { fetchWithRetry } = await import('@/api/rest/fetchWithRetry')
    const promise = fetchWithRetry('/test', { retry: true })
    const rejection = expect(promise).rejects.toThrow('HTTP error with status 429')

    await vi.runAllTimersAsync()
    await rejection
    // One initial attempt plus MAX_429_RETRIES (1), not the general RETRIES (10)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('uses the default retry budget when the caller sets none', async () => {
    fetchMock.mockResolvedValue(createResponse({ status: 503, statusText: 'Service Unavailable' }))

    const { fetchWithRetry } = await import('@/api/rest/fetchWithRetry')
    const promise = fetchWithRetry('/test', { retry: true })
    const rejection = expect(promise).rejects.toThrow('HTTP error with status 503')

    await vi.runAllTimersAsync()
    await rejection
    // One initial attempt plus the default budget of 10 retries.
    expect(fetchMock).toHaveBeenCalledTimes(11)
  })

  it('does not apply the 429 cap to server errors', async () => {
    fetchMock.mockResolvedValue(createResponse({ status: 503, statusText: 'Service Unavailable' }))

    const { fetchWithRetry } = await import('@/api/rest/fetchWithRetry')
    const promise = fetchWithRetry('/test', { retry: true, retriesRemaining: 2 })
    const rejection = expect(promise).rejects.toThrow('HTTP error with status 503')

    await vi.runAllTimersAsync()
    await rejection
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('retries network errors and rejects after retries are exhausted', async () => {
    const networkError = new Error('Network down')
    fetchMock.mockRejectedValue(networkError)

    const { fetchWithRetry } = await import('@/api/rest/fetchWithRetry')
    const promise = fetchWithRetry('/test', { retry: true, retriesRemaining: 1 })
    const rejection = expect(promise).rejects.toThrow('Network down')

    await vi.runAllTimersAsync()
    await rejection
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('uses exponential backoff delays (capped) between retries', async () => {
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout')
    fetchMock
      .mockRejectedValueOnce(new Error('First failure'))
      .mockRejectedValueOnce(new Error('Second failure'))
      .mockResolvedValueOnce(createResponse({ status: 200, data: { ok: true } }))

    const { fetchWithRetry } = await import('@/api/rest/fetchWithRetry')
    const promise = fetchWithRetry('/test', { retry: true, retriesRemaining: 2 })

    await vi.runAllTimersAsync()
    await expect(promise).resolves.toMatchObject({
      status: 200,
      ok: true,
      data: { ok: true },
    })

    const delays = setTimeoutSpy.mock.calls.map((call) => call[1])
    expect(delays).toEqual([150, 300])
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('does not retry a request the caller aborted', async () => {
    fetchMock.mockRejectedValue(
      Object.assign(new Error('The operation was aborted'), { name: 'AbortError' })
    )

    const { fetchWithRetry } = await import('@/api/rest/fetchWithRetry')
    const controller = new AbortController()
    const promise = fetchWithRetry('/test', { retry: true, signal: controller.signal })
    const rejection = expect(promise).rejects.toThrow('The operation was aborted')

    await vi.runAllTimersAsync()
    await rejection
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('stops waiting out the back-off when the caller aborts', async () => {
    fetchMock.mockRejectedValueOnce(new Error('Network down'))
    const controller = new AbortController()

    const { fetchWithRetry } = await import('@/api/rest/fetchWithRetry')
    const promise = fetchWithRetry('/test', {
      retry: true,
      retriesRemaining: 5,
      signal: controller.signal,
    })
    const rejection = expect(promise).rejects.toMatchObject({ name: 'AbortError' })

    // Let the first attempt fail and the back-off begin, then cancel it.
    await vi.advanceTimersByTimeAsync(0)
    controller.abort()

    await rejection
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('names the abort itself when the signal carries no reason', async () => {
    fetchMock.mockRejectedValueOnce(new Error('Network down'))
    let onAbort: (() => void) | undefined
    const signal = {
      aborted: false,
      reason: undefined,
      addEventListener: (_event: string, listener: () => void) => {
        onAbort = listener
      },
      removeEventListener: vi.fn(),
    } as unknown as AbortSignal

    const { fetchWithRetry } = await import('@/api/rest/fetchWithRetry')
    const promise = fetchWithRetry('/test', { retry: true, retriesRemaining: 5, signal })
    const rejection = expect(promise).rejects.toMatchObject({ name: 'AbortError' })

    await vi.advanceTimersByTimeAsync(0)
    onAbort?.()

    await rejection
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('rejects a 2xx response whose body is not JSON', async () => {
    fetchMock.mockResolvedValueOnce(
      createResponse({ status: 200, bodyText: '<html>Bad gateway</html>' })
    )

    const { fetchWithRetry } = await import('@/api/rest/fetchWithRetry')

    await expect(fetchWithRetry('/test', { retry: true })).rejects.toThrow(
      'Response body is not JSON (status 200)'
    )
    // Not retried: the server may already have acted on the request.
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('rejects a 2xx response whose body fails to read without retrying', async () => {
    fetchMock.mockResolvedValueOnce({
      ...createResponse({ status: 200 }),
      text: () => Promise.reject(new TypeError('terminated')),
    })

    const { fetchWithRetry } = await import('@/api/rest/fetchWithRetry')

    await expect(fetchWithRetry('/test', { retry: true })).rejects.toThrow(
      'Response body could not be read (status 200)'
    )
    // Not retried: the server already answered, so the action behind the response may have run.
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
