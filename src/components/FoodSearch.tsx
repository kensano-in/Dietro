import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db.ts'
import { estimateLocally } from '../lib/localFoods.ts'
import { round, totals, type Portion } from '../lib/nutrition.ts'

const STAPLES = '1 roti, 1 katori cooked rice, 1 katori dal, 1 katori curd, 100g paneer, 1 boiled egg, 1 banana, 1 glass milk, 100g chicken breast, 100g oats'

export function FoodSearch({ onAdd }: { onAdd: (p: Portion) => void }) {
  const [q, setQ] = useState('')
  const mine = useLiveQuery(async () => {
    const saved = await db.foods.orderBy('lastUsed').reverse().toArray()
    const past = (await db.entries.toArray()).sort((a, b) => b.createdAt - a.createdAt).slice(0, 200)
    return [
      ...saved.map(({ id, uses, lastUsed, ...p }) => p as Portion),
      ...past.map(({ id, date, meal, createdAt, ...p }) => p as Portion),
    ]
  }, []) ?? []
  const typed = estimateLocally(q).portions
  const seen = new Set<string>()
  const list = [...typed, ...mine, ...estimateLocally(STAPLES).portions]
    .filter((p, i) => {
      const key = p.name.toLowerCase()
      if (seen.has(key) || (i >= typed.length && !key.includes(q.trim().toLowerCase()))) return false
      seen.add(key)
      return true
    })
    .slice(0, 8)
  return (
    <section className="space-y-1">
      <input className="field !rounded-full" placeholder="Search food" aria-label="Search food" value={q} onChange={(e) => setQ(e.target.value)} />
      {list.map((p) => (
        <div key={p.name} className="flex items-center gap-2 rounded-xl bg-card px-3 py-2">
          <p className="min-w-0 flex-1 truncate text-sm font-semibold">{p.name}
            <span className="block text-xs font-normal text-zinc-500">{round(totals(p).calories)} kcal · {round(totals(p).proteinG)}g protein · {p.servings} {p.unit}</span>
          </p>
          <button type="button" className="icon-btn text-accent" aria-label={`Add ${p.name}`} onClick={() => { navigator.vibrate?.(10); onAdd(p) }}>＋</button>
        </div>
      ))}
    </section>
  )
}
