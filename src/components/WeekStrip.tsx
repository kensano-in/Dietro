import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db.ts'
import { addDays, parseKey } from '../lib/date.ts'

/** Last seven days: filled when something was logged. Tap a day to open it. */
export function WeekStrip({ date, today, onDay }: { date: string; today: string; onDay: (d: string) => void }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
  const logged = useLiveQuery(async () => new Set((await db.entries.where('date').between(addDays(today, -6), today, true, true).toArray()).map((e) => e.date)), [today])
  return (
    <div className="grid grid-cols-7 gap-1">
      {days.map((d) => {
        const selected = d === date
        const isToday = d === today
        const hasLog = logged?.has(d) ?? false
        return (
          <button
            key={d}
            type="button"
            aria-pressed={selected}
            aria-label={`Open ${d}`}
            onClick={() => onDay(d)}
            className={`icon-spring relative flex flex-col items-center rounded-2xl border py-1.5 text-xs transition-colors duration-150 ${
              selected
                ? 'border-[var(--color-cta-bg)]/55 bg-white/8'
                : 'border-transparent hover:bg-white/5'
            }`}
          >
            <span className={`text-[11px] font-medium ${selected ? 'text-white' : 'text-zinc-500'}`}>
              {parseKey(d).toLocaleDateString('en-GB', { weekday: 'narrow' })}
            </span>
            <span
              className={`mt-1 grid size-8 place-content-center rounded-xl text-[13px] font-semibold tabular-nums transition-colors duration-150 ${
                hasLog
                  ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)] font-bold'
                  : selected
                    ? 'bg-raised text-white'
                    : 'text-zinc-400'
              }`}
            >
              {parseKey(d).getDate()}
            </span>
            <span
              aria-hidden="true"
              className={`mt-1 h-1 w-1 rounded-full transition-opacity ${isToday ? 'bg-[var(--color-cta-bg)] opacity-100' : 'opacity-0'}`}
            />
          </button>
        )
      })}
    </div>
  )
}
