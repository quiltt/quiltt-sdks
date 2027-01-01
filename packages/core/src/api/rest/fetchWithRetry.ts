import crossfetch from 'cross-fetch'

// Use `cross-fetch` only if `fetch` is not available on the `globalThis` object
const effectiveFetch = typeof fetch === 'undefined' ? crossfetch : fetch

type FetchWithRetryOptions = RequestInit & {
  retry?: boolean
  retriesRemaining?: number
  initialRetries?: number
  retries429Remaining?: number
  initial429Retries?: number
  validateStatus?: (status: number) => boolean
}

/** @internal */
export type FetchResponse<T> = {
  data: T | null
  status: number
  statusText: string
  headers: Headers
  ok: boolean
}

const RETRY_DELAY = 150 // ms
const MAX_RETRY_DELAY = 1500 // ms
const RETRIES = 10
// Rate limits get their own, much smaller budget. Retrying a 429 is what turns
// one client request into a self-amplifying storm: when the server is shedding
// load, ten more requests per call make it worse rather than better.
const MAX_429_RETRIES = 1

const getRetryDelay = (attemptNumber: number): number => {
  const exponentialDelay = RETRY_DELAY * 2 ** (attemptNumber - 1)
  return Math.min(exponentialDelay, MAX_RETRY_DELAY)
}

type RetryableError = Error & { retryable?: boolean; status?: number }

const abortError = (): Error =>
  Object.assign(new Error('The operation was aborted'), { name: 'AbortError' })

/** Whether the failure is the caller's `AbortSignal` cancelling the request. */
const isAbortError = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError'

/**
 * Waits out a retry delay, rejecting as soon as `signal` aborts so a cancelled request does not
 * sit through the whole back-off. Callers check the signal before waiting.
 */
const sleep = (delay: number, signal?: AbortSignal | null): Promise<void> =>
  new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timeout)
      // `reason` is missing on older runtimes, so the abort is named here instead.
      reject(signal?.reason ?? abortError())
    }

    const timeout = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, delay)

    signal?.addEventListener('abort', onAbort, { once: true })
  })

/**
 * Reads a successful response's JSON body.
 *
 * A bodyless response reads as `null`: `204` and `205` carry no body by definition, and `identify`
 * answers `202` with an empty body when it sends a passcode. A body that is present but not JSON,
 * or that fails to read, is a failed response — reading it as `null` with `ok: true` handed callers
 * a success whose payload was never there. Neither failure is retried, because the server already
 * answered the request — a second `identify` or `authenticate` could mint another session.
 */
const readJsonBody = async <T>(response: Response): Promise<T | null> => {
  if (response.status === 204 || response.status === 205) return null

  let text: string
  try {
    text = await response.text()
  } catch {
    const error = new Error(
      `Response body could not be read (status ${response.status})`
    ) as RetryableError
    error.retryable = false
    throw error
  }

  if (text.trim() === '') return null

  try {
    return JSON.parse(text) as T
  } catch {
    const error = new Error(
      `Response body is not JSON (status ${response.status})`
    ) as RetryableError
    error.retryable = false
    throw error
  }
}

/**
 * A wrapper around the native `fetch` function that adds automatic retries on failure, including network errors and HTTP 429 responses.
 * Now treats any response with status < 500 as valid.
 *
 * @internal
 */
export const fetchWithRetry = async <T>(
  url: RequestInfo,
  options: FetchWithRetryOptions = { retry: false }
): Promise<FetchResponse<T>> => {
  const {
    retry,
    retriesRemaining,
    initialRetries,
    retries429Remaining,
    initial429Retries,
    validateStatus = (status) => status >= 200 && status < 300, // Default to success for 2xx responses
    ...fetchOptions
  } = options

  try {
    const response = await effectiveFetch(url, fetchOptions)

    const isResponseOk = validateStatus(response.status)

    if (isResponseOk) {
      return {
        data: await readJsonBody<T>(response),
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
        ok: isResponseOk,
      }
    }

    // If validateStatus fails, and retry is enabled, prepare to retry for eligible status codes
    if (retry && (response.status >= 500 || response.status === 429)) {
      const error = new Error(`HTTP error with status ${response.status}`) as RetryableError
      error.retryable = true
      error.status = response.status
      throw error
    }

    const error = new Error(`HTTP error with status ${response.status}`) as RetryableError
    error.retryable = false
    throw error
  } catch (error) {
    const retryableError = error as RetryableError
    // A request the caller aborted is finished, not failed: retrying it would keep cancelled work
    // running for the whole back-off budget.
    const aborted = isAbortError(error) || fetchOptions.signal?.aborted === true
    const shouldRetry = retry && retryableError.retryable !== false && !aborted

    if (shouldRetry) {
      const isRateLimited = retryableError.status === 429
      const currentRetriesRemaining = isRateLimited
        ? (retries429Remaining ?? MAX_429_RETRIES)
        : (retriesRemaining ?? RETRIES)

      if (currentRetriesRemaining > 0) {
        if (isRateLimited) {
          const totalRetries = initial429Retries ?? currentRetriesRemaining
          const attemptNumber = totalRetries - currentRetriesRemaining + 1
          await sleep(getRetryDelay(attemptNumber), fetchOptions.signal)
          return fetchWithRetry(url, {
            ...options,
            retries429Remaining: currentRetriesRemaining - 1,
            initial429Retries: totalRetries,
          })
        }

        const totalRetries = initialRetries ?? currentRetriesRemaining
        const attemptNumber = totalRetries - currentRetriesRemaining + 1
        await sleep(getRetryDelay(attemptNumber), fetchOptions.signal)
        return fetchWithRetry(url, {
          ...options,
          retriesRemaining: currentRetriesRemaining - 1,
          initialRetries: totalRetries,
        })
      }
    }
    return Promise.reject(error)
  }
}
