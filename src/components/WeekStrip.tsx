import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db.ts'
import { addDays, parseKey } from '../lib/date.ts'

/** Last seven days: filled when something was logged. Tap a day to open it. */
export function WeekStrip({ date, today, onDay }: { date: string; today: string; onDay: (d: string) => void }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
  const logged = useLiveQuery(async () => new Set((await db.entries.where('date').between(addDays(today, -6), today, true, true).toArray()).map((e) => e.date)), [today])
  return (
    <div className="grid grid-cols-7 gap-1">
      {days.map((d) => (
        <button key={d} type="button" aria-pressed={d === date} aria-label={`Open ${d}`} onClick={() => onDay(d)}
          className={`rounded-2xl py-1 text-xs ${d === date ? 'bg-raised ring-1 ring-accent' : ''}`}>
          <span className="block text-zinc-500">{parseKey(d).toLocaleDateString('en-GB', { weekday: 'narrow' })}</span>
          <span className={`mx-auto mt-1 grid size-7 place-content-center rounded-lg font-bold ${logged?.has(d) ? 'bg-accent text-black' : 'bg-card text-zinc-400'}`}>{parseKey(d).getDate()}</span>
        </button>
      ))}
    </div>
  )
}
