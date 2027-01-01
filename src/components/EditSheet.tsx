import { useState } from 'react'
import { MEALS, type Meal } from '../../shared/schema.ts'
import { db, type Entry } from '../lib/db.ts'
import { sanity } from '../lib/limits.ts'
import { mealShortName } from '../lib/prefs.ts'
import { PortionCard } from './PortionCard.tsx'
import { Segmented, Sheet } from './ui.tsx'

export function EditSheet({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const [value, setValue] = useState(entry)
  const warning = sanity(value)
  return (
    <Sheet title="Edit item" onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary w-full !min-h-12" disabled={warning?.block}
          onClick={() => void db.entries.put(value).then(onClose)}>Save changes</button>
      }>
      <div className="space-y-3">
        {warning && <p role="alert" className={`text-sm ${warning.block ? 'text-red-300' : 'text-carbs'}`}>{warning.message}</p>}
        <Segmented<Meal> label="Meal" value={value.meal} onChange={(meal) => setValue({ ...value, meal })}
          options={MEALS.map((m) => ({ id: m, label: mealShortName(m) }))} />
        <PortionCard portion={value} onChange={(p) => setValue({ ...value, ...p })} />
        <button type="button" className="btn btn-ghost w-full !text-red-400"
          onClick={() => void db.entries.delete(entry.id).then(onClose)}>Delete item</button>
      </div>
    </Sheet>
  )
}
