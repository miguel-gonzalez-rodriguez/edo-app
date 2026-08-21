import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { todayISO } from './date'

describe('todayISO', () => {
  const originalTZ = process.env.TZ

  beforeEach(() => {
    // Pin to a fixed UTC+2 timezone so this test is deterministic
    // regardless of the machine/CI running it.
    process.env.TZ = 'Europe/Madrid'
  })

  afterEach(() => {
    vi.useRealTimers()
    process.env.TZ = originalTZ
  })

  it('uses local time, not UTC, near midnight', () => {
    // 2026-08-20 23:30 in UTC+2 is still 2026-08-20 locally,
    // but 2026-08-21 in UTC — this pins the bug from Finding 3.
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-20T23:30:00+02:00'))
    expect(todayISO()).toBe('2026-08-20')
  })

  it('returns a YYYY-MM-DD string', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-05T10:00:00Z'))
    expect(todayISO()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})
