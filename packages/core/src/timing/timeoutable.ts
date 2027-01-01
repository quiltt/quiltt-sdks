import type { Observer } from '../observables'

/**
 * Schedules callbacks to run after a delay, one timer per callback, so a singleton can hold several
 * holders' timers without one registration cancelling another.
 *
 * @remarks
 * Timers are keyed by callback identity: setting the same function again replaces its timer, while
 * two distinct functions keep two timers. Pass the same function to reschedule it or to clear it.
 */
export class Timeoutable {
  private timeouts = new Map<Observer<void>, ReturnType<typeof setTimeout>>()

  /**
   * Schedules `callback` to run after `delay` milliseconds, replacing any timer the same callback
   * already had. Other callbacks keep their own timers.
   */
  set = (callback: Observer<void>, delay: number | undefined) => {
    this.clear(callback)

    // A non-number delay is a deadline that could not be computed. `setTimeout` would read it as
    // 0 ms and run the callback at once.
    if (typeof delay === 'number' && !Number.isFinite(delay)) return

    const timeout = setTimeout(() => {
      this.timeouts.delete(callback)
      callback(undefined)
    }, delay)

    this.timeouts.set(callback, timeout)
  }

  /** Cancels the pending timer `observer` was set with. */
  clear = (observer: Observer<void>) => {
    const timeout = this.timeouts.get(observer)
    if (timeout === undefined) return

    clearTimeout(timeout)
    this.timeouts.delete(observer)
  }
}
