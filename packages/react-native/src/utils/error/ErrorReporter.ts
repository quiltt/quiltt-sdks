// Custom Error Reporter to avoid hooking into or colliding with a client's Honeybadger singleton
import { version } from '@/version'

interface HoneybadgerClient {
  setContext: (context: Record<string, unknown>) => unknown
  notify: (error: Error) => unknown
  clear: () => unknown
}

/** @internal */
class ErrorReporter {
  private clientPromise: Promise<HoneybadgerClient | null> | null = null

  constructor(private readonly sdkAgent: string) {}

  private getClient(): Promise<HoneybadgerClient | null> {
    if (!this.clientPromise) {
      this.clientPromise = this.createClient()
    }

    return this.clientPromise
  }

  private async createClient(): Promise<HoneybadgerClient | null> {
    // Honeybadger ships native code, so only load it in apps that opted in by
    // configuring an API key.
    const apiKey = process.env.HONEYBADGER_API_KEY_REACT_NATIVE
    if (!apiKey) return null

    try {
      const { default: Honeybadger } = await import('@honeybadger-io/react-native')

      // Create an isolated Honeybadger instance to avoid colliding with client's singleton
      const client = Honeybadger.factory({
        apiKey,
        environment: this.sdkAgent,
        revision: version,
        reportData: true,
        enableUncaught: false, // Don't hook into global error handlers
        enableUnhandledRejection: false, // Don't hook into global rejection handlers
      })

      if (!client) {
        console.warn('ErrorReporter: Honeybadger client not initialized')
      }

      return client
    } catch (err) {
      console.warn('ErrorReporter: Failed to load Honeybadger', err)
      return null
    }
  }

  async notify(error: Error, context?: any): Promise<void> {
    const client = await this.getClient()
    if (!client) return

    try {
      // Set context for this error report
      if (context) {
        client.setContext(context)
      }

      // Notify Honeybadger
      await client.notify(error)
    } catch (err) {
      console.error('ErrorReporter: Failed to send error report', err)
    } finally {
      // Clear context after reporting (always runs if context was set)
      if (context) {
        client.clear()
      }
    }
  }
}

export { ErrorReporter }
