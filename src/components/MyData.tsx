import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db.ts'
import type { Macros } from '../lib/nutrition.ts'

const KEYS = [['calories', 'kcal'], ['proteinG', 'P'], ['carbsG', 'C'], ['fatG', 'F']] as const

function Row({ title, hint, name, macros, onSave, onDelete }: {
  title: string; hint: string; name: string; macros: Macros; onSave: (n: string, m: Macros) => void; onDelete: () => void
}) {
  const [open, setOpen] = useState(false)
  const set = (k: keyof Macros, v: string) => { const n = Number(v); if (v !== '' && n >= 0 && n <= 10_000) onSave(name, { ...macros, [k]: n }) }
  return (
    <li className="rounded-xl bg-raised p-2">
      <button type="button" className="min-h-10 w-full text-left text-sm" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="block truncate font-semibold">{title}</span><span className="text-xs text-zinc-500">{hint}</span>
      </button>
      {open && (
        <div className="grid grid-cols-4 gap-1 text-xs text-zinc-400">
          <input className="field col-span-4" aria-label="Name" defaultValue={name} onBlur={(e) => e.target.value.trim() && onSave(e.target.value.trim(), macros)} />
          {KEYS.map(([k, label]) => (
            <label key={k}>{label}<input className="field !px-1" type="number" inputMode="decimal" defaultValue={Math.round(macros[k] * 10) / 10} onBlur={(e) => set(k, e.target.value)} /></label>
          ))}
          <button type="button" className="col-span-4 min-h-10 text-red-300" onClick={onDelete}>Delete</button>
        </div>
      )}
    </li>
  )
}

export function MyData() {
  const [q, setQ] = useState('')
  const foods = useLiveQuery(() => db.foods.orderBy('lastUsed').reverse().toArray(), []) ?? []
  const codes = useLiveQuery(() => db.barcodes.toArray(), []) ?? []
  const match = (n: string) => n.toLowerCase().includes(q.toLowerCase())
  return (
    <details className="card">
      <summary className="min-h-10 font-bold">My foods ({foods.length}) · Barcodes ({codes.length})</summary>
      <input className="field my-2" placeholder="Search" aria-label="Search saved items" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="space-y-1">
        {foods.filter((f) => match(f.name)).map((f) => (
          <Row key={f.id} title={f.name} name={f.name} macros={f.per} hint={`${Math.round(f.per.calories)} kcal per ${f.unit}`}
            onSave={(name, per) => void db.foods.update(f.id, { name, per })} onDelete={() => void db.foods.delete(f.id)} />
        ))}
        {codes.filter((c) => match(c.name)).map((c) => (
          <Row key={c.code} title={c.name} name={c.name} macros={c.per100} hint={`${c.code} · ${Math.round(c.per100.calories)} kcal per 100`}
            onSave={(name, per100) => void db.barcodes.update(c.code, { name, per100 })} onDelete={() => void db.barcodes.delete(c.code)} />
        ))}
      </ul>
    </details>
  )
}
