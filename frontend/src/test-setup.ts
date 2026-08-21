import '@testing-library/jest-dom'
import { vi } from 'vitest'

// @testing-library/dom's waitFor/findBy* only detect fake timers via a global
// `jest` object (see @testing-library/dom/dist/helpers.js#jestFakeTimersAreEnabled).
// Vitest doesn't define that global, so without this shim, waitFor falls back to
// setInterval-based polling that is itself faked by vi.useFakeTimers() and never
// fires, hanging until the test timeout (or worse, causing runaway re-renders).
// This shim lets waitFor detect fake timers and drive them itself.
if (typeof (globalThis as { jest?: unknown }).jest === 'undefined') {
  ;(globalThis as unknown as { jest: { advanceTimersByTime: typeof vi.advanceTimersByTime } }).jest = {
    advanceTimersByTime: vi.advanceTimersByTime.bind(vi),
  }
}
