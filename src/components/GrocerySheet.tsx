import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Copy, LayoutGrid, Plus, RefreshCw, Search, Share2, Trash2, X } from 'lucide-react'
import { APP_NAME } from '../lib/app.ts'
import { db } from '../lib/db.ts'
import { getTopFrequentNames } from '../lib/foodHabits.ts'
import {
  addCatalogItems,
  buildSmartGroceryItems,
  detectAisle,
  formatGroceryShareText,
  GROCERY_AISLES,
  loadGroceryList,
  normalizeGroceryName,
  saveGroceryList,
  type GroceryAisle,
  type GroceryItem,
} from '../lib/groceryList.ts'
import {
  getEssentialIndianGroceries,
  INDIAN_GROCERY_CATALOG,
  POPULAR_GROCERY_BRANDS,
  type CatalogGroceryItem,
} from '../lib/indianGroceryCatalog.ts'
import { Segmented, Sheet } from './ui.tsx'

type TabId = 'list' | 'catalog'

export function GrocerySheet({ onClose }: { onClose: () => void }) {
  const [items, setItems] = useState<GroceryItem[]>(loadGroceryList)
  const [tab, setTab] = useState<TabId>(() => (loadGroceryList().length === 0 ? 'list' : 'list'))
  const [aisleFilter, setAisleFilter] = useState<'all' | GroceryAisle>('all')
  const [catalogAisle, setCatalogAisle] = useState<'all' | GroceryAisle>('all')
  const [showCategoryGrid, setShowCategoryGrid] = useState(false)
  const [selectedBrand, setSelectedBrand] = useState<string | null>(null)
  const [catalogQuery, setCatalogQuery] = useState('')
  const [draft, setDraft] = useState('')
  const [status, setStatus] = useState('')

  const recentEntries = useLiveQuery(() => db.entries.orderBy('date').reverse().limit(200).toArray(), [])

  const existingKeys = useMemo(
    () => new Set(items.map((i) => normalizeGroceryName(i.name))),
    [items],
  )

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
      setStatus('No logged meals yet — browse Indian Catalog to add staples.')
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
    const key = normalizeGroceryName(clean)
    if (existingKeys.has(key)) {
      setStatus(`${clean} is already on your list.`)
      setDraft('')
      return
    }
    const next = buildSmartGroceryItems(items, { usualNames: [], templateNames: [] })
    const id = `c-${Date.now().toString(36)}`
    commit([
      { id, name: clean, aisle: detectAisle(clean), checked: false, source: 'custom' },
      ...next,
    ])
    setDraft('')
    setStatus('')
  }

  function toggleCatalogItem(entry: CatalogGroceryItem) {
    navigator.vibrate?.(8)
    const key = normalizeGroceryName(entry.name)
    if (existingKeys.has(key)) {
      commit(items.filter((i) => normalizeGroceryName(i.name) !== key))
      return
    }
    commit(addCatalogItems(items, [entry]))
    setStatus('')
  }

  function addEssentials() {
    const essentials = getEssentialIndianGroceries()
    const next = addCatalogItems(items, essentials)
    const added = next.length - items.length
    commit(next)
    navigator.vibrate?.(12)
    setStatus(added > 0 ? `Added ${added} Indian kitchen essentials.` : 'All essentials are already on your list.')
    if (tab === 'list') setAisleFilter('all')
  }

  function addAllCatalogVisible(list: readonly CatalogGroceryItem[]) {
    const next = addCatalogItems(items, list)
    const added = next.length - items.length
    commit(next)
    navigator.vibrate?.(12)
    setStatus(added > 0 ? `Added ${added} item${added === 1 ? '' : 's'} to your list.` : 'All shown items are already on your list.')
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

  const catalogVisible = useMemo(() => {
    const q = catalogQuery.trim().toLowerCase()
    const brandNeedle = selectedBrand?.toLowerCase() ?? null
    return INDIAN_GROCERY_CATALOG.filter((item) => {
      if (catalogAisle !== 'all' && item.aisle !== catalogAisle) return false
      if (brandNeedle && item.brand?.toLowerCase() !== brandNeedle) return false
      if (!q) return true
      return (
        item.name.toLowerCase().includes(q) ||
        (item.brand?.toLowerCase().includes(q) ?? false) ||
        (item.note?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [catalogAisle, selectedBrand, catalogQuery])

  const listAisles = useMemo(() => {
    const present = new Set(items.map((i) => i.aisle))
    return GROCERY_AISLES.filter((a) => present.has(a.id))
  }, [items])

  const catalogAisleCounts = useMemo(() => {
    const counts = new Map<GroceryAisle, number>()
    for (const item of INDIAN_GROCERY_CATALOG) {
      counts.set(item.aisle, (counts.get(item.aisle) ?? 0) + 1)
    }
    return counts
  }, [])

  const missingCatalogCount = useMemo(
    () => catalogVisible.filter((i) => !existingKeys.has(normalizeGroceryName(i.name))).length,
    [catalogVisible, existingKeys],
  )

  const checkedCount = items.filter((i) => i.checked).length
  const remainingCount = items.length - checkedCount

  return (
    <Sheet
      title="Grocery list"
      onClose={onClose}
      footer={
        tab === 'list' ? (
          <div className="flex gap-2">
            <button type="button" className="btn btn-ghost flex-1" onClick={rebuildFromUsuals}>
              <RefreshCw size={15} /> From usuals
            </button>
            <button type="button" className="btn btn-primary flex-1" disabled={remainingCount === 0} onClick={() => void shareList()}>
              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? <Share2 size={15} /> : <Copy size={15} />}
              Share list
            </button>
          </div>
        ) : (
          <div className="flex gap-2">
            <button type="button" className="btn btn-ghost flex-1" onClick={addEssentials}>
              <Plus size={15} /> Essentials
            </button>
            <button type="button" className="btn btn-primary flex-1 tabular-nums" onClick={() => setTab('list')}>
              My list ({items.length})
            </button>
          </div>
        )
      }
    >
      <div className="space-y-3">
        <Segmented
          label="Grocery view"
          value={tab}
          onChange={(next) => {
            setTab(next)
            setStatus('')
          }}
          options={[
            { id: 'list', label: `My list (${items.length})` },
            { id: 'catalog', label: `Indian Catalog (${INDIAN_GROCERY_CATALOG.length})` },
          ]}
        />

        {tab === 'list' ? (
          <>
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
              <button
                type="submit"
                aria-label="Add item"
                className="btn btn-primary !min-h-11 !w-11 !rounded-full !p-0"
                disabled={!draft.trim()}
              >
                <Plus size={18} />
              </button>
            </form>

            {listAisles.length > 0 && (
              <div className="flex gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Filter by aisle">
                {([{ id: 'all' as const, label: 'All' }, ...listAisles]).map((a) => {
                  const active = aisleFilter === a.id
                  return (
                    <button
                      key={a.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`min-h-8 shrink-0 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[var(--color-cta-bg)] bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
                          : 'border-line bg-raised/50 text-zinc-300'
                      }`}
                      onClick={() => setAisleFilter(a.id)}
                    >
                      {a.label}
                    </button>
                  )
                })}
              </div>
            )}

            {status && <p role="status" className="text-xs text-zinc-300">{status}</p>}

            {visible.length === 0 ? (
              <div className="space-y-3 rounded-2xl border border-line bg-card px-4 py-7 text-center">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-white">No items here yet</p>
                  <p className="text-xs leading-relaxed text-zinc-400">
                    Pick from the full Indian pantry catalog or add everyday staples in one tap.
                  </p>
                </div>
                <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                  <button
                    type="button"
                    className="btn btn-primary flex-1 !min-h-10 text-xs"
                    onClick={() => setTab('catalog')}
                  >
                    Browse Indian Catalog
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost flex-1 !min-h-10 text-xs"
                    onClick={addEssentials}
                  >
                    Add essentials
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3.5">
                {GROCERY_AISLES.map((aisle) => {
                  const group = visible.filter((i) => i.aisle === aisle.id)
                  if (group.length === 0) return null
                  return (
                    <div key={aisle.id} className="space-y-1.5">
                      <h3 className="px-1 text-[11px] font-semibold tracking-[0.05em] text-zinc-500 uppercase">
                        {aisle.label} · {group.length}
                      </h3>
                      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
                        {group.map((item) => (
                          <li key={item.id} className="flex items-center gap-1 pr-1">
                            <button
                              type="button"
                              aria-pressed={item.checked}
                              onClick={() => toggleItem(item.id)}
                              className="flex min-h-11 min-w-0 flex-1 items-center gap-3 px-3.5 py-2 text-left"
                            >
                              <span
                                className={`grid size-5 shrink-0 place-items-center rounded-md border transition-colors ${
                                  item.checked
                                    ? 'border-[var(--color-cta-bg)] bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
                                    : 'border-zinc-600/80'
                                }`}
                              >
                                {item.checked && <Check size={12} strokeWidth={3} />}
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
                              <Trash2 size={14} />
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
          </>
        ) : (
          <>
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                className="field !min-h-10 !rounded-full !pl-9 !pr-9 !text-sm"
                placeholder="Search brand, item, or Hindi (Pintola, Amul, dahi…)"
                aria-label="Search Indian grocery catalog"
                value={catalogQuery}
                onChange={(e) => setCatalogQuery(e.target.value)}
              />
              {catalogQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2.5 grid size-6 -translate-y-1/2 place-items-center rounded-full text-zinc-400 hover:text-white"
                  onClick={() => setCatalogQuery('')}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-expanded={showCategoryGrid}
                  onClick={() => setShowCategoryGrid((v) => !v)}
                  className={`flex min-h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors ${
                    showCategoryGrid
                      ? 'border-[var(--color-cta-bg)] bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
                      : 'border-line bg-card text-zinc-300'
                  }`}
                >
                  <LayoutGrid size={13} />
                  <span>{GROCERY_AISLES.length}</span>
                </button>
                <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Filter catalog by aisle">
                  {([{ id: 'all' as const, label: 'All' }, ...GROCERY_AISLES]).map((a) => {
                    const active = catalogAisle === a.id
                    return (
                      <button
                        key={a.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        className={`min-h-8 shrink-0 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-colors ${
                          active
                            ? 'border-[var(--color-cta-bg)] bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
                            : 'border-line bg-raised/50 text-zinc-300'
                        }`}
                        onClick={() => setCatalogAisle(a.id)}
                      >
                        {a.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {showCategoryGrid && (
                <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-line bg-card p-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCatalogAisle('all')
                      setShowCategoryGrid(false)
                    }}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                      catalogAisle === 'all'
                        ? 'border-[var(--color-cta-bg)] bg-[var(--color-cta-bg)] font-semibold text-[var(--color-cta-fg)]'
                        : 'border-line bg-raised/40 text-zinc-200 hover:bg-raised/70'
                    }`}
                  >
                    <span className="truncate">All categories</span>
                    <span className="shrink-0 tabular-nums opacity-70">{INDIAN_GROCERY_CATALOG.length}</span>
                  </button>
                  {GROCERY_AISLES.map((a) => {
                    const active = catalogAisle === a.id
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          setCatalogAisle(a.id)
                          setShowCategoryGrid(false)
                        }}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                          active
                            ? 'border-[var(--color-cta-bg)] bg-[var(--color-cta-bg)] font-semibold text-[var(--color-cta-fg)]'
                            : 'border-line bg-raised/40 text-zinc-200 hover:bg-raised/70'
                        }`}
                      >
                        <span className="truncate">{a.label}</span>
                        <span className="shrink-0 tabular-nums opacity-70">{catalogAisleCounts.get(a.id) ?? 0}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5" aria-label="Popular Indian brands">
              {selectedBrand && (
                <button
                  type="button"
                  onClick={() => setSelectedBrand(null)}
                  className="flex min-h-7 shrink-0 items-center gap-1 rounded-full border border-[var(--color-cta-bg)] bg-[var(--color-cta-bg)] px-2.5 text-[11px] font-semibold text-[var(--color-cta-fg)]"
                >
                  <span>{selectedBrand}</span>
                  <X size={11} />
                </button>
              )}
              {POPULAR_GROCERY_BRANDS.filter((b) => b !== selectedBrand).map((brand) => (
                <button
                  key={brand}
                  type="button"
                  onClick={() => setSelectedBrand(brand)}
                  className="min-h-7 shrink-0 whitespace-nowrap rounded-full border border-line bg-card px-2.5 text-[11px] font-medium text-zinc-400 transition-colors hover:border-zinc-500 hover:text-zinc-200"
                >
                  {brand}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 px-0.5">
              <p className="text-xs text-zinc-400 tabular-nums">
                {catalogVisible.length} item{catalogVisible.length === 1 ? '' : 's'} · {GROCERY_AISLES.length} categories
                {selectedBrand ? ` · ${selectedBrand}` : ''}
                {missingCatalogCount < catalogVisible.length && ` · ${catalogVisible.length - missingCatalogCount} added`}
              </p>
              {catalogVisible.length > 0 && missingCatalogCount > 0 && (
                <button
                  type="button"
                  onClick={() => addAllCatalogVisible(catalogVisible)}
                  className="text-xs font-semibold text-white hover:underline"
                >
                  + Add all ({missingCatalogCount})
                </button>
              )}
            </div>

            {status && <p role="status" className="text-xs text-zinc-300">{status}</p>}

            {catalogVisible.length === 0 ? (
              <div className="space-y-2 rounded-2xl border border-line bg-card px-4 py-8 text-center">
                <p className="text-sm font-semibold text-white">No matches found</p>
                <p className="text-xs text-zinc-400">Try clearing the brand filter or searching a simpler keyword.</p>
                {selectedBrand && (
                  <button
                    type="button"
                    className="btn btn-ghost !min-h-9 px-3 text-xs"
                    onClick={() => setSelectedBrand(null)}
                  >
                    Clear {selectedBrand} filter
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3.5">
                {GROCERY_AISLES.map((aisle) => {
                  const group = catalogVisible.filter((i) => i.aisle === aisle.id)
                  if (group.length === 0) return null
                  return (
                    <div key={aisle.id} className="space-y-1.5">
                      <h3 className="px-1 text-[11px] font-semibold tracking-[0.05em] text-zinc-500 uppercase">
                        {aisle.label} · {group.length}
                      </h3>
                      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
                        {group.map((entry) => {
                          const added = existingKeys.has(normalizeGroceryName(entry.name))
                          const subtitle = [entry.brand, entry.note].filter(Boolean).join(' · ')
                          return (
                            <li key={`${entry.aisle}-${entry.name}`} className="fast-row">
                              <button
                                type="button"
                                aria-pressed={added}
                                onClick={() => toggleCatalogItem(entry)}
                                className={`flex min-h-[3.25rem] w-full items-center gap-3 px-3.5 py-2 text-left transition-colors ${
                                  added ? 'bg-raised/65' : 'hover:bg-raised/35'
                                }`}
                              >
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-sm font-medium text-zinc-100">{entry.name}</span>
                                  {subtitle && (
                                    <span className="block truncate text-[11.5px] text-zinc-500">{subtitle}</span>
                                  )}
                                </span>
                                <span
                                  aria-hidden="true"
                                  className={`grid size-7 shrink-0 place-items-center rounded-full border transition-colors ${
                                    added
                                      ? 'border-[var(--color-cta-bg)] bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
                                      : 'border-line bg-raised text-zinc-200'
                                  }`}
                                >
                                  {added ? <Check size={13} strokeWidth={3} /> : <Plus size={14} />}
                                </span>
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}
      </div>
    </Sheet>
  )
}
