/** Returns today's date as YYYY-MM-DD in the local timezone (not UTC). */
export function todayISO(): string {
  return new Date().toLocaleDateString('sv-SE')
}
