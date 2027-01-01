const pad = (n: number) => String(n).padStart(2, '0')
/** Local-time YYYY-MM-DD (never UTC, so late-night logs stay on the right day). */
export const dateKey = (d: Date = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export function parseKey(key: string): Date {
  const [y = 1970, m = 1, d = 1] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export function addDays(key: string, n: number): string {
  const d = parseKey(key)
  d.setDate(d.getDate() + n)
  return dateKey(d)
}
export const fmtDay = (key: string) => parseKey(key).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
export const fmtShortDate = (tsOrDate: number | Date, withYear = false) =>
  new Date(tsOrDate).toLocaleDateString('en-GB', withYear ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' })
export const fmtWeekdayShortDate = (tsOrDate: number | Date) =>
  new Date(tsOrDate).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
export const fmtClockTime = (tsOrDate: number | Date) =>
  new Date(tsOrDate).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: true })
export function dayTitle(key: string, today: string): string {
  const label = key === today ? 'Today' : key === addDays(today, -1) ? 'Yesterday'
    : parseKey(key).toLocaleDateString('en-GB', { weekday: 'short' })
  return `${label}, ${fmtDay(key)}`
}

