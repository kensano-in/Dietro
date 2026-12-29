import { useEffect, useState } from 'react'
import { dateKey } from './date.ts'

/** Current local date; updates after midnight or when the PWA is resumed. */
export function useToday(): string {
  const [today, setToday] = useState(dateKey)
  useEffect(() => {
    const tick = () => setToday(dateKey())
    const id = window.setInterval(tick, 30_000)
    document.addEventListener('visibilitychange', tick)
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick) }
  }, [])
  return today
}
