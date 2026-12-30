export const APP_NAME = 'Dietro'
export const APP_SLUG = 'dietro'

/** Locale-aware integer formatter used across step counts, charts, and tooltips. */
export function formatCount(value: number): string {
  if (!Number.isFinite(value)) return '0'
  return Math.round(value).toLocaleString()
}

/** Formats a 24-hour "HH:MM" string as "09:00 AM" / "08:30 PM". */
export function formatTime12h(hhmm: string): string {
  const [hRaw = '0', mRaw = '00'] = hhmm.split(':')
  const h24 = Number(hRaw)
  const m = Number(mRaw)
  if (!Number.isFinite(h24) || !Number.isFinite(m)) return hhmm
  const period = h24 >= 12 ? 'PM' : 'AM'
  const h12 = h24 % 12 || 12
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`
}
