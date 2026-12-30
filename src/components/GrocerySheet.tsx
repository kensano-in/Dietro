import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Copy, Plus, RefreshCw, Share2, Trash2 } from 'lucide-react'
import { APP_NAME } from '../lib/app.ts'
import { db } from '../lib/db.ts'
import { getTopFrequentNames } from '../lib/foodHabits.ts'
import {
  buildSmartGroceryItems,
  detectAisle,
  formatGroceryShareText,
  GROCERY_AISLES,
  loadGroceryList,
  saveGroceryList,
  type GroceryAisle,
  type GroceryItem,
} from '../lib/groceryList.ts'
import { Sheet } from './ui.tsx'

export function GrocerySheet({ onClose }: { onClose: () => void }) {
  const [items, setItems] = useState<GroceryItem[]>(loadGroceryList)
  const [aisleFilter, setAisleFilter] = useState<'all' | GroceryAisle>('all')
  const [draft, setDraft] = useState('')
  const [status, setStatus] = useState('')

  const recentEntries = useLiveQuery(() => db.entries.orderBy('date').reverse().limit(200).toArray(), [])

  function commit(next: GroceryItem[]) {
    setItems(next)
    saveGroceryList(next)
  }

  function rebuildFromUsuals() {
    const counts = new Map<string, number>()
    for (const e of recentEntries ?? []) {
      const k = e.name.trim().toLowerCase()
      counts.set(k, (counts.get(k) ?? 0) + 1)
    }
    const usualNames = getTopFrequentNames(16, undefined, counts)
    const templateNames = (() => {
      try {
        const raw = JSON.parse(localStorage.getItem('templates') ?? '[]') as { items?: { name?: string }[] }[]
        return raw.flatMap((t) => (t.items ?? []).map((i) => i.name ?? '')).filter(Boolean)
      } catch {
        return []
      }
    })()
    if (!usualNames.length && !templateNames.length) {
      setStatus('Log a few meals first so your usuals can auto-fill.')
      return
    }
    const next = buildSmartGroceryItems(items, { usualNames, templateNames })
    const added = next.length - items.length
    commit(next)
    setStatus(added > 0 ? `Added ${added} item${added === 1 ? '' : 's'} from usuals.` : 'Already up to date with your usuals.')
  }

  function addCustom() {
    const clean = draft.trim()
    if (!clean) return
    const next = buildSmartGroceryItems(items, { usualNames: [], templateNames: [] })
    const id = `c-${Date.now().toString(36)}`
    commit([
      { id, name: clean, aisle: detectAisle(clean), checked: false, source: 'custom' },
      ...next,
    ])
    setDraft('')
    setStatus('')
  }

  function toggleItem(id: string) {
    navigator.vibrate?.(8)
    commit(items.map((i) => (i.id === id ? { ...i, checked: !i.checked } : i)))
  }

  function removeItem(id: string) {
    commit(items.filter((i) => i.id !== id))
  }

  function clearChecked() {
    commit(items.filter((i) => !i.checked))
    setStatus('Cleared checked items.')
  }

  async function shareList() {
    const text = formatGroceryShareText(items)
    if (navigator.share) {
      try {
        await navigator.share({ title: `${APP_NAME} Grocery List`, text })
        return
      } catch {
        /* fallback to copy */
      }
    }
    try {
      await navigator.clipboard.writeText(text)
      setStatus('Copied grocery list.')
    } catch {
      setStatus('Could not copy automatically.')
    }
  }

  const visible = useMemo(
    () => items.filter((i) => aisleFilter === 'all' || i.aisle === aisleFilter),
    [items, aisleFilter],
  )
  const checkedCount = items.filter((i) => i.checked).length
  const remainingCount = items.length - checkedCount

  return (
    <Sheet
      title="Grocery list"
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <button type="button" className="btn btn-ghost flex-1" onClick={rebuildFromUsuals}>
            <RefreshCw size={16} /> From usuals
          </button>
          <button type="button" className="btn btn-primary flex-1" disabled={remainingCount === 0} onClick={() => void shareList()}>
            {typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? <Share2 size={16} /> : <Copy size={16} />}
            Share list
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        <p className="text-xs text-zinc-400 tabular-nums">
          {remainingCount} left · {checkedCount} checked · grouped by aisle
        </p>

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            addCustom()
          }}
        >
          <input
            className="field min-w-0 flex-1 !rounded-full !text-sm"
            placeholder="Add milk, atta bread, paneer…"
            aria-label="Add grocery item"
            maxLength={60}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button type="submit" aria-label="Add item" className="btn btn-primary !min-h-11 !w-11 !rounded-full !p-0" disabled={!draft.trim()}>
            <Plus size={18} />
          </button>
        </form>

        <div className="flex gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Filter by aisle">
          {([{ id: 'all' as const, label: 'All' }, ...GROCERY_AISLES]).map((a) => {
            const active = aisleFilter === a.id
            return (
              <button
                key={a.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`min-h-8 shrink-0 whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors ${
                  active ? 'bg-accent text-[#03150e]' : 'bg-white/5 text-zinc-300'
                }`}
                onClick={() => setAisleFilter(a.id)}
              >
                {a.label}
              </button>
            )
          })}
        </div>

        {status && <p role="status" className="text-xs text-accent">{status}</p>}

        {visible.length === 0 ? (
          <div className="surface-raised rounded-2xl px-4 py-8 text-center">
            <p className="text-sm font-semibold text-zinc-200">No items here yet</p>
            <p className="mt-1 text-xs text-zinc-400">
              Tap From usuals below to auto-fill your frequent foods and saved templates.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {GROCERY_AISLES.map((aisle) => {
              const group = visible.filter((i) => i.aisle === aisle.id)
              if (group.length === 0) return null
              return (
                <div key={aisle.id} className="space-y-1">
                  <h3 className="px-1 text-xs font-semibold text-zinc-400">{aisle.label}</h3>
                  <ul className="divide-y divide-white/6 rounded-2xl bg-white/[0.04]">
                    {group.map((item) => (
                      <li key={item.id} className="flex items-center gap-1 pr-1">
                        <button
                          type="button"
                          aria-pressed={item.checked}
                          onClick={() => toggleItem(item.id)}
                          className="flex min-h-11 min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left"
                        >
                          <span
                            className={`grid size-5 shrink-0 place-items-center rounded-md border transition-colors ${
                              item.checked ? 'border-accent bg-accent text-[#03150e]' : 'border-zinc-600'
                            }`}
                          >
                            {item.checked && <Check size={13} strokeWidth={3} />}
                          </span>
                          <span className={`min-w-0 flex-1 truncate text-sm ${item.checked ? 'text-zinc-500 line-through' : 'text-zinc-100'}`}>
                            {item.name}
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${item.name}`}
                          onClick={() => removeItem(item.id)}
                          className="icon-btn !size-10 text-zinc-500 hover:text-red-300"
                        >
                          <Trash2 size={15} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )
            })}
          </div>
        )}

        {checkedCount > 0 && (
          <button type="button" className="btn btn-ghost w-full text-xs" onClick={clearChecked}>
            Clear {checkedCount} checked item{checkedCount === 1 ? '' : 's'}
          </button>
        )}
      </div>
    </Sheet>
  )
}
