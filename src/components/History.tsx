import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db.ts'
import { fmtDay } from '../lib/date.ts'
import { round, totals } from '../lib/nutrition.ts'

const HISTORY_WINDOW_START = Date.now() - 7 * 86_400_000

/** True when every word is found, allowing one wrong, missing or extra letter. */
function near(name: string, query: string) {
  const one = (a: string, b: string) => {
    let i = 0
    while (i < a.length && a[i] === b[i]) i++
    return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i)
  }
  const words = name.toLowerCase().split(/\W+/)
  return query.toLowerCase().split(/\s+/).every((q) => name.toLowerCase().includes(q) || (q.length > 3 && words.some((w) => one(w, q))))
}

export function History({ onDay, proteinGoal }: { onDay: (d: string) => void; proteinGoal: number }) {
  const [q, setQ] = useState('')
  const entries = useLiveQuery(() => db.entries.orderBy('date').reverse().toArray(), []) ?? []
  const hits = q.trim().length < 2 ? [] : entries.filter((e) => near(e.name, q.trim())).slice(0, 15)
  const protein = new Map<string, number>()
  for (const e of entries) protein.set(e.date, (protein.get(e.date) ?? 0) + totals(e).proteinG)
  const days = protein.size
  const [by, setBy] = useState<'calories' | 'proteinG'>('proteinG')
  const since = HISTORY_WINDOW_START
  const sums = new Map<string, number>()
  for (const e of entries) if (e.createdAt >= since) sums.set(e.name, (sums.get(e.name) ?? 0) + totals(e)[by])
  const top = [...sums].sort((a, b) => b[1] - a[1]).slice(0, 5)
  const proteinDays = [...protein.values()].filter((p) => p >= proteinGoal * 0.9).length
  const badges: [string, number, number][] = [
    ['First log', days, 1], ['7 days logged', days, 7], ['30 days logged', days, 30],
    ['Protein x5', proteinDays, 5], ['Protein x20', proteinDays, 20], ['100 foods', entries.length, 100],
  ]
  return (
    <>
      <section className="card space-y-2">
        <h2 className="font-bold">Top foods, last 7 days</h2>
        <div className="grid grid-cols-2 gap-2">
          {([['proteinG', 'Protein'], ['calories', 'Calories']] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={by === k} className={`btn ${by === k ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setBy(k)}>{label}</button>
          ))}
        </div>
        {top.map(([name, v]) => (
          <div key={name} className="text-sm">
            <p className="flex justify-between gap-2"><span className="truncate">{name}</span><span className="shrink-0 tabular-nums">{round(v)} {by === 'calories' ? 'kcal' : 'g'}</span></p>
            <div className="h-1.5 rounded-full bg-[var(--color-cta-bg)]" style={{ width: `${(v / (top[0]![1] || 1)) * 100}%` }} />
          </div>
        ))}
        {!top.length && <p className="text-xs text-zinc-500">Log some food to see this.</p>}
      </section>
      <section className="card space-y-2">
        <h2 className="font-bold">Badges</h2>
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          {badges.map(([name, have, need]) => (
            <p key={name} className={`rounded-xl p-2 ${have >= need ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)] font-semibold' : 'bg-raised text-zinc-500'}`}>
              {name}<span className="block tabular-nums">{Math.min(have, need)}/{need}</span>
            </p>
          ))}
        </div>
      </section>
      <section className="card space-y-2">
        <h2 className="font-bold">Food history search</h2>
        <p className="text-xs text-zinc-500">Find past meals and jump to that date.</p>
        <div className="flex gap-2 overflow-x-auto">
          {[...new Set(entries.map((e) => e.name))].slice(0, 6).map((n) => (
            <button key={n} type="button" className="min-h-9 shrink-0 rounded-full bg-raised px-3 text-xs" onClick={() => setQ(n)}>{n}</button>
          ))}
        </div>
        <input className="field" placeholder="Search history, e.g. paneer" aria-label="Search food history" value={q} onChange={(e) => setQ(e.target.value)} />
        {hits.map((e) => (
          <button key={e.id} type="button" className="block min-h-11 w-full text-left text-sm" onClick={() => onDay(e.date)}>
            {e.name}<span className="block text-xs text-zinc-500">{fmtDay(e.date)} · {round(totals(e).calories)} kcal</span>
          </button>
        ))}
        {q.trim().length >= 2 && !hits.length && <p className="text-xs text-zinc-500">Not found in your history.</p>}
      </section>
    </>
  )
}
