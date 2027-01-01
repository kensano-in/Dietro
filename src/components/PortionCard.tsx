import { useState } from 'react'
import { Bookmark, Minus, Pencil, ScanBarcode, Plus, Trash2 } from 'lucide-react'
import { canToggleGrams, displayQty, displayUnit, round, step, totals, withQty, type Portion } from '../lib/nutrition.ts'
import { applyPer100 } from '../lib/barcode.ts'
import { BarcodeScannerModal } from './BarcodeScannerModal.tsx'
import { NumberInput } from './ui.tsx'

const TONE = { high: 'text-zinc-200', medium: 'text-info', estimated: 'text-carbs' } as const

type V = [label: string, kcal: number, p: number, c: number, f: number]
// Typical values: per 100 ml/g for milk and curd, per piece for roti.
const MILK: V[] = [['Double toned', 46, 3.1, 4.7, 1.5], ['Toned', 58, 3.1, 4.7, 3], ['Cow', 67, 3.2, 4.8, 4], ['Full cream', 87, 3.1, 5, 6]]
const CURD: V[] = [['Toned', 60, 3.1, 4.4, 3], ['Cow', 67, 3.5, 4.7, 4], ['Full cream', 90, 3.5, 5, 6], ['Greek', 90, 9, 4, 4]]
const ROTI: V[] = [['Sukhi', 104, 3.4, 20, 1.4], ['Ghee roti', 140, 3.4, 20, 5.4], ['Paratha', 240, 6, 33, 10]]

const PANEER: V[] = [['Low fat', 180, 20, 4, 9], ['Full fat', 290, 18, 4, 22]]

function variants(p: Portion) {
  const n = p.name.toLowerCase()
  if (/shake|tea|chai|chocolate|powder|coffee|soy|almond|oat/.test(n)) return []
  if (/\b(roti|phulka|chapati)\b/.test(n)) return ROTI
  if (p.gramsPerUnit <= 0) return []
  if (/^paneer\b(?!.*(curry|masala|sabzi|matar|palak|tikka|paratha))/.test(n)) return PANEER
  return /\b(curd|dahi)\b/.test(n) ? CURD : /\bmilk\b/.test(n) ? MILK : []
}

function applyVariant(p: Portion, [label, calories, proteinG, carbsG, fatG]: V, list: V[]): Portion {
  const k = list === ROTI ? 1 : p.gramsPerUnit / 100
  const base = list === ROTI ? 'Roti' : list === CURD ? 'Curd' : list === PANEER ? 'Paneer' : 'Milk'
  return { ...p, name: `${base} (${label})`, confidence: 'medium',
    per: { calories: calories * k, proteinG: proteinG * k, carbsG: carbsG * k, fatG: fatG * k, fiberG: list === ROTI ? 2.4 : 0 } }
}

export function PortionCard({ portion, onChange, onRemove, onSaveFood, saved }: {
  portion: Portion; onChange: (p: Portion) => void; onRemove?: () => void; onSaveFood?: () => void; saved?: boolean
}) {
  const m = totals(portion)
  const [editing, setEditing] = useState(false)
  const [scanning, setScanning] = useState(false)
  const chips = variants(portion)
  const unit = displayUnit(portion)
  return (
    <article className="card">
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold break-words">{portion.name}</h3>
          <p className={`text-xs ${TONE[portion.confidence]}`}>
            {portion.custom ? 'Custom · Exact' : portion.confidence === 'estimated' ? 'Rough estimate' : `${portion.confidence} confidence`}
          </p>
        </div>
        <button type="button" className="icon-btn -mt-1" aria-label={`Edit ${portion.name}`} aria-pressed={editing} onClick={() => setEditing(!editing)}><Pencil size={17} /></button>
        <button type="button" className="icon-btn -mt-1" aria-label={`Scan barcode for ${portion.name}`} onClick={() => setScanning(true)}><ScanBarcode size={18} /></button>
        {onSaveFood && (
          <button type="button" className="icon-btn -mt-1" aria-label={`Save ${portion.name} to frequent foods`} onClick={onSaveFood}>
            <Bookmark size={18} className={saved ? 'fill-[var(--color-cta-bg)] text-white' : ''} />
          </button>
        )}
        {onRemove && (
          <button type="button" className="icon-btn -mt-1 -mr-2" aria-label={`Remove ${portion.name}`} onClick={onRemove}>
            <Trash2 size={18} />
          </button>
        )}
      </div>

      <div className="mt-2 flex items-center gap-2">
        <button type="button" className="icon-btn bg-raised" aria-label="Decrease quantity" onClick={() => onChange(step(portion, -1))}><Minus size={18} /></button>
        <NumberInput label={`Quantity of ${portion.name}`} className="field !w-20 text-center tabular-nums"
          value={displayQty(portion)} onChange={(n) => onChange(withQty(portion, n))} />
        <button type="button" className="icon-btn bg-raised" aria-label="Increase quantity" onClick={() => onChange(step(portion, 1))}><Plus size={18} /></button>
        {canToggleGrams(portion) ? (
          <button type="button" className="btn btn-ghost ml-auto min-w-0 !px-3" aria-label={`Unit: ${unit}. Switch unit`}
            onClick={() => onChange({ ...portion, showGrams: !portion.showGrams })}>
            <span className="truncate">{unit}</span> ⇄
          </button>
        ) : <span className="ml-auto truncate text-sm text-zinc-400">{unit}</span>}
      </div>

      <dl className="mt-3 grid grid-cols-4 gap-1 text-center tabular-nums">
        {([['kcal', round(m.calories), 'bg-[var(--color-cta-bg)]'], ['protein', `${round(m.proteinG, 1)}g`, 'bg-protein'],
          ['carbs', `${round(m.carbsG, 1)}g`, 'bg-carbs'], ['fat', `${round(m.fatG, 1)}g`, 'bg-fat']] as const).map(([k, v, dot]) => (
          <div key={k} className="flex flex-col-reverse">
            <dt className="text-[11px] text-zinc-500"><span className={`mr-1 inline-block size-1.5 rounded-full align-middle ${dot}`} />{k}</dt>
            <dd className="text-sm font-bold">{v}</dd>
          </div>
        ))}
      </dl>
      {chips.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1">
          {chips.map((v) => (
            <button key={v[0]} type="button" className="min-h-9 rounded-full bg-raised px-3 text-xs" onClick={() => onChange(applyVariant(portion, v, chips))}>{v[0]}</button>
          ))}
        </div>
      )}
      {editing && (
        <div className="mt-3 grid grid-cols-3 gap-2 text-xs text-zinc-400">
          <label className="col-span-3">Name
            <input className="field" maxLength={120} value={portion.name} onChange={(e) => e.target.value && onChange({ ...portion, name: e.target.value })} />
          </label>
          {([['calories', 'kcal'], ['proteinG', 'Protein'], ['carbsG', 'Carbs'], ['fatG', 'Fat'], ['fiberG', 'Fiber']] as const).map(([k, label]) => (
            <label key={k}>{label}
              <NumberInput label={label} value={round(m[k], 1)}
                onChange={(n) => n >= 0 && n <= 10_000 && onChange({ ...portion, custom: true, confidence: 'high', per: { ...portion.per, [k]: n / portion.servings } })} />
            </label>
          ))}
        </div>
      )}
      {scanning && (
        <BarcodeScannerModal onClose={() => setScanning(false)}
          onFound={(f) => { onChange(applyPer100(f.name, f.per100, portion)); setScanning(false) }} />
      )}
    </article>
  )
}
