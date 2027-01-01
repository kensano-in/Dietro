import { useDeferredValue, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { LayoutGrid, Plus, Star } from 'lucide-react'
import type { Meal } from '../../shared/schema.ts'
import { db } from '../lib/db.ts'
import { getHabitScore, isUsualFood, loadFoodHabits, recordFoodPick } from '../lib/foodHabits.ts'
import { getFoodCautions, loadHealthProfile } from '../lib/healthProfile.ts'
import { REGION_LABELS } from '../lib/indianFoodsCatalog.ts'
import {
  getUnifiedCategoryCounts,
  searchUnifiedFoodCatalog,
  UNIFIED_CATEGORY_META,
  UNIFIED_FOOD_CATALOG,
  unifiedFoodToPortion,
  type UnifiedCatalogFood,
  type UnifiedFoodCategory,
} from '../lib/groceryToFoodCatalog.ts'
import { parseSmartFoodQuery, scaleUnifiedFood } from '../lib/smartFoodQuery.ts'
import { round, totals, type Portion } from '../lib/nutrition.ts'

type FilterId = 'all' | 'usuals' | UnifiedFoodCategory

interface GroupedEntry {
  key: string
  primary: UnifiedCatalogFood
  variants: UnifiedCatalogFood[]
  title: string
  habitScore: number
  usual: boolean
}

function shortVariant(v: string): string {
  return v
    .replace('Full Cream (Gold)', 'Gold')
    .replace('Toned (Taaza)', 'Taaza')
    .replace('Low Fat (Slim n Trim)', 'Slim')
    .replace('Skimmed (UHT)', 'Zero Fat')
    .replace('Double Toned (Low Fat)', 'Low Fat')
    .replace('Cow Milk (A2)', 'Cow A2')
    .replace('Buffalo A2', 'Buff A2')
    .replace('Gold (Full Cream)', 'Gold')
    .replace('Shakti (Standard)', 'Shakti')
    .replace('Healthy (Toned)', 'Toned')
    .replace('Nice (Toned / Blue)', 'Blue')
    .replace('Full Cream (Orange)', 'Orange')
    .replace('Diet (Low Fat)', 'Diet')
    .replace('Rich (Full Cream)', 'Rich')
    .replace('Smart (Low Fat)', 'Smart')
    .replace('Smart (Toned)', 'Smart')
    .replace('Toned (Blue)', 'Blue')
    .replace('Shubham (Full Cream)', 'Gold')
    .replace('Special (Green)', 'Green')
    .replace('Slim (Double Toned)', 'Slim')
    .replace('Taaza (Toned)', 'Taaza')
    .replace('Fresh Cow Milk', 'Cow')
    .replace('Fresh Buffalo Milk', 'Buffalo')
    .replace('Farm Fresh A2', 'A2')
    .replace('High Protein Skim', 'HP Skim')
    .replace('Standardized', 'Std')
    .replace('Double Toned', 'Low Fat')
}

export function FoodSearch({
  onAdd,
  meal,
  query,
  showUsualsBar = true,
  limit,
}: {
  onAdd: (p: Portion, meta?: { scaled?: boolean; estimated?: boolean }) => void
  meal?: Meal
  query: string
  showUsualsBar?: boolean
  limit?: number
}) {
  const deferredQ = useDeferredValue(query)
  const parsedQuery = useMemo(() => parseSmartFoodQuery(deferredQ), [deferredQ])
  const [cat, setCat] = useState<FilterId>('all')
  const [showGrid, setShowGrid] = useState(false)
  const [selectedVariant, setSelectedVariant] = useState<Record<string, string>>({})
  const [vegOnly] = useState(() => localStorage.getItem('veg') === '1')
  const [habitTick, setHabitTick] = useState(0)
  const dietScreening = useMemo(() => loadHealthProfile().diet, [])
  const categoryCounts = useMemo(() => getUnifiedCategoryCounts(), [])

  const dbData = useLiveQuery(async () => {
    const saved = await db.foods.orderBy('lastUsed').reverse().limit(40).toArray()
    const entries = await db.entries.orderBy('date').reverse().limit(300).toArray()
    const counts = new Map<string, number>()
    const latestByName = new Map<string, Portion>()
    for (const e of entries) {
      const k = e.name.trim().toLowerCase()
      counts.set(k, (counts.get(k) ?? 0) + 1)
      if (!latestByName.has(k)) {
        latestByName.set(k, {
          name: e.name,
          unit: e.unit,
          servings: e.servings,
          gramsPerUnit: e.gramsPerUnit,
          per: e.per,
          showGrams: e.showGrams,
          confidence: e.confidence,
        })
      }
    }
    return {
      saved: saved.map(({ id, uses, lastUsed, ...p }) => p as Portion),
      counts,
      latestByName,
    }
  }, [])

  // Auto-surface frequently logged real foods (protein, milk, curd, eggs, etc.)
  const frequentChips = useMemo<Portion[]>(() => {
    void habitTick
    if (!showUsualsBar || deferredQ.trim().length > 0) return []
    const counts = dbData?.counts
    const latestByName = dbData?.latestByName
    const saved = dbData?.saved ?? []
    const seen = new Set<string>()
    const out: Portion[] = []

    // Rank from real entry frequency first
    if (counts && latestByName) {
      const ranked = [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
      for (const [k] of ranked) {
        const p = latestByName.get(k)
        if (!p || seen.has(k)) continue
        seen.add(k)
        out.push(p)
        if (out.length >= 6) break
      }
    }

    // Fill remaining slots with saved custom foods the user actually created/picked
    for (const p of saved) {
      const k = p.name.trim().toLowerCase()
      if (seen.has(k)) continue
      seen.add(k)
      out.push(p)
      if (out.length >= 8) break
    }
    return out
  }, [dbData?.counts, dbData?.latestByName, dbData?.saved, deferredQ, showUsualsBar, habitTick])

  const grouped = useMemo<GroupedEntry[]>(() => {
    void habitTick
    const habits = loadFoodHabits()
    const counts = dbData?.counts
    const lowerQ = parsedQuery.cleanQuery

    const catalogMatches = searchUnifiedFoodCatalog(deferredQ, {
      category: cat === 'all' || cat === 'usuals' ? 'all' : cat,
      vegOnly,
      limit: deferredQ.trim() ? 90 : 160,
    })

    const map = new Map<string, GroupedEntry>()
    const order: string[] = []

    for (const item of catalogMatches) {
      const groupId = item.groupKey ?? item.id
      const score = getHabitScore(item.name, item.brand, meal, counts, habits)
      const isUsual = isUsualFood(item.name, counts, habits)
      const existing = map.get(groupId)
      if (!existing) {
        const title = item.groupKey && item.brand
          ? item.category === 'milk'
            ? `${item.brand} Milk`
            : item.category === 'paneer'
              ? `${item.brand} Paneer`
              : item.category === 'soya'
                ? `${item.brand} Soya Chunks`
                : item.category === 'pb_honey'
                  ? `${item.brand} Peanut Butter`
                  : item.name
          : item.name
        map.set(groupId, {
          key: groupId,
          primary: item,
          variants: [item],
          title,
          habitScore: score,
          usual: isUsual,
        })
        order.push(groupId)
      } else {
        existing.variants.push(item)
        existing.habitScore = Math.max(existing.habitScore, score)
        existing.usual = existing.usual || isUsual
      }
    }

    let entries = order.map((k) => map.get(k)!)

    if (cat === 'usuals') {
      entries = entries.filter((e) => e.habitScore > 0 || e.usual)
    }

    // Only float user habits hard when browsing or when scores are close; keep exact query relevance intact
    entries.sort((a, b) => {
      if (lowerQ.includes('bread')) {
        const aAtta = a.primary.category === 'bread' && a.primary.name.toLowerCase().includes('atta') ? 1 : 0
        const bAtta = b.primary.category === 'bread' && b.primary.name.toLowerCase().includes('atta') ? 1 : 0
        if (aAtta !== bAtta) return bAtta - aAtta
      }
      if (!lowerQ) {
        if (a.habitScore !== b.habitScore) return b.habitScore - a.habitScore
        const aVer = a.primary.estimated ? 0 : 12
        const bVer = b.primary.estimated ? 0 : 12
        return (bVer + (b.primary.priority ?? 50)) - (aVer + (a.primary.priority ?? 50))
      }
      const aBoost = Math.min(a.habitScore, 40)
      const bBoost = Math.min(b.habitScore, 40)
      const aMatch = a.primary.name.toLowerCase().startsWith(lowerQ) ? 25 : 0
      const bMatch = b.primary.name.toLowerCase().startsWith(lowerQ) ? 25 : 0
      const aVer = a.primary.estimated ? 0 : 15
      const bVer = b.primary.estimated ? 0 : 15
      return (bBoost + bMatch + bVer + (b.primary.priority ?? 50)) - (aBoost + aMatch + aVer + (a.primary.priority ?? 50))
    })

    const maxRows = limit ?? (deferredQ.trim() ? 24 : cat === 'milk' || cat === 'protein' ? 40 : 28)
    return entries.slice(0, maxRows)
  }, [deferredQ, parsedQuery.cleanQuery, cat, vegOnly, dbData?.counts, habitTick, meal, limit])

  const savedMatches = useMemo(() => {
    const saved = dbData?.saved ?? []
    const lowerQ = parsedQuery.cleanQuery
    if (!lowerQ) return []
    const catNames = new Set(grouped.flatMap((g) => g.variants.map((v) => v.name.toLowerCase())))
    return saved
      .filter((p) => {
        const k = p.name.toLowerCase()
        if (catNames.has(k)) return false
        return k.includes(lowerQ)
      })
      .slice(0, 3)
  }, [dbData?.saved, grouped, parsedQuery.cleanQuery])

  function handleAddPortion(p: Portion, brand?: string, meta?: { scaled?: boolean; estimated?: boolean }) {
    navigator.vibrate?.(10)
    recordFoodPick(p, meal, brand)
    setHabitTick((t) => t + 1)
    onAdd(p, meta)
  }

  return (
    <section className="space-y-2.5">
      {/* Sleek frequent foods bar (real history only) */}
      {frequentChips.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-[0.04em] text-zinc-500 uppercase">
              <Star size={10} className="fill-current text-zinc-400" /> Frequent
            </span>
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-0.5" aria-label="Your frequent foods">
            {frequentChips.map((p) => {
              const t = totals(p)
              return (
                <button
                  key={`freq-${p.name}`}
                  type="button"
                  onClick={() => handleAddPortion(p)}
                  className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-full border border-line bg-card px-2.5 py-1 text-xs transition-colors hover:border-zinc-400 hover:bg-raised"
                >
                  <span className="max-w-[9.5rem] truncate font-medium text-zinc-100">{p.name}</span>
                  <span className="shrink-0 text-[11px] text-zinc-500 tabular-nums">{round(t.calories)}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Slim category filter strip (always accessible, zero clutter) */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-expanded={showGrid}
            aria-label="Toggle all food categories"
            onClick={() => setShowGrid((v) => !v)}
            className={`flex min-h-7 shrink-0 items-center gap-1 rounded-full border px-2 text-[11px] font-medium transition-colors ${
              showGrid
                ? 'border-[var(--color-cta-bg)] bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
                : 'border-line bg-card text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <LayoutGrid size={12} />
            <span>{UNIFIED_CATEGORY_META.length}</span>
          </button>
          <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Food categories">
            {([
              { id: 'all' as const, label: 'All' },
              { id: 'usuals' as const, label: 'Usuals', star: true },
              ...UNIFIED_CATEGORY_META,
            ]).map((chip) => {
              const active = cat === chip.id
              return (
                <button
                  key={chip.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`inline-flex min-h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-[11px] font-medium transition-colors ${
                    active
                      ? 'border-[var(--color-cta-bg)] bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
                      : 'border-line/80 bg-card/60 text-zinc-400 hover:text-zinc-100'
                  }`}
                  onClick={() => setCat(chip.id)}
                >
                  {'star' in chip && chip.star && <Star size={10} className={active ? 'fill-current' : 'text-zinc-500'} />}
                  {chip.label}
                </button>
              )
            })}
          </div>
        </div>

        {showGrid && (
          <div className="grid grid-cols-2 gap-1 rounded-2xl border border-line bg-card p-1.5">
            <button
              type="button"
              onClick={() => {
                setCat('all')
                setShowGrid(false)
              }}
              className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${
                cat === 'all'
                  ? 'bg-[var(--color-cta-bg)] font-semibold text-[var(--color-cta-fg)]'
                  : 'text-zinc-300 hover:bg-raised'
              }`}
            >
              <span className="truncate">All foods</span>
              <span className="shrink-0 tabular-nums opacity-70">{UNIFIED_FOOD_CATALOG.length.toLocaleString('en-IN')}</span>
            </button>
            {UNIFIED_CATEGORY_META.map((c) => {
              const active = cat === c.id
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setCat(c.id)
                    setShowGrid(false)
                  }}
                  className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${
                    active
                      ? 'bg-[var(--color-cta-bg)] font-semibold text-[var(--color-cta-fg)]'
                      : 'text-zinc-300 hover:bg-raised'
                  }`}
                >
                  <span className="truncate">{c.label}</span>
                  <span className="shrink-0 tabular-nums opacity-70">{categoryCounts.get(c.id) ?? 0}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Subtle header row with live database count */}
      <div className="flex items-center justify-between px-0.5 text-[11px] text-zinc-500">
        <span>
          {deferredQ.trim()
            ? parsedQuery.hasExplicitQty
              ? `Auto-scaled to ${parsedQuery.unit === 'g' || parsedQuery.unit === 'ml' ? `${round(parsedQuery.qty ?? 0, 0)} ${parsedQuery.unit}` : parsedQuery.rawQtyToken}`
              : 'Instant offline matches'
            : `${UNIFIED_FOOD_CATALOG.length.toLocaleString('en-IN')} Indian & protein foods`}
        </span>
        <span className="tabular-nums">{grouped.length + savedMatches.length}</span>
      </div>

      {/* User's saved custom foods matching search */}
      {savedMatches.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
          {savedMatches.map((p) => {
            const t = totals(p)
            return (
              <li key={`saved-${p.name}`}>
                <button
                  type="button"
                  onClick={() => handleAddPortion(p)}
                  className="flex min-h-[3rem] w-full items-center gap-3 px-3.5 py-2 text-left transition-colors hover:bg-raised/45"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-sm font-medium text-zinc-100">
                      <span className="truncate">{p.name}</span>
                      <Star size={10} className="shrink-0 fill-current text-zinc-400" />
                    </span>
                    <span className="block text-xs text-zinc-400 tabular-nums">
                      {round(t.calories)} kcal · <strong className="text-zinc-200">{round(t.proteinG, 1)}g P</strong> · {p.servings} {p.unit}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="grid size-7 shrink-0 place-items-center rounded-full border border-line bg-raised text-zinc-200"
                  >
                    <Plus size={14} />
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {/* Clean unified hairline-divided result list */}
      {grouped.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
          {grouped.map((g) => {
            const pickedId = selectedVariant[g.key]
            const activeItem = g.variants.find((v) => v.id === pickedId) ?? g.primary
            const scaled = parsedQuery.hasExplicitQty
              ? scaleUnifiedFood(activeItem, parsedQuery)
              : { portion: unifiedFoodToPortion(activeItem), qtyLabel: activeItem.unit === 'g' || activeItem.unit === 'ml' ? `${round(activeItem.grams, 0)} ${activeItem.unit}` : `1 ${activeItem.unit} (${round(activeItem.grams, 0)}g)`, scaledNote: undefined }
            const { portion, qtyLabel, scaledNote } = scaled
            const t = totals(portion)
            const caution = getFoodCautions(activeItem.name, dietScreening)
            const subtitle = scaledNote
              ? [activeItem.brand, scaledNote].filter(Boolean).join(' · ')
              : activeItem.region
                ? REGION_LABELS[activeItem.region]
                : [activeItem.brand, activeItem.note].filter(Boolean).join(' · ')

            return (
              <li key={g.key} className="fast-row">
                <div className="px-3.5 py-2.5 transition-colors hover:bg-raised/40">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      onClick={() =>
                        handleAddPortion(portion, activeItem.brand, {
                          scaled: Boolean(scaledNote),
                          estimated: activeItem.estimated,
                        })
                      }
                    >
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-medium text-zinc-100">
                          {g.variants.length > 1 ? g.title : activeItem.name}
                        </span>
                        {g.usual && (
                          <Star size={10} className="shrink-0 fill-current text-zinc-400" aria-label="Frequent food" />
                        )}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-zinc-400 tabular-nums">
                        {round(t.calories)} kcal · <strong className="text-zinc-200">{round(t.proteinG, 1)}g P</strong> · {qtyLabel}
                      </span>
                      {subtitle && (
                        <span className="mt-0.5 block truncate text-[11px] text-zinc-500">{subtitle}</span>
                      )}
                      {caution && (
                        <span className="mt-0.5 block truncate text-[11px] font-medium text-amber-400">{caution}</span>
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label={`Add ${activeItem.name}`}
                      onClick={() =>
                        handleAddPortion(portion, activeItem.brand, {
                          scaled: Boolean(scaledNote),
                          estimated: activeItem.estimated,
                        })
                      }
                      className="icon-spring grid size-7 shrink-0 place-items-center rounded-full border border-line bg-raised text-zinc-200 transition-colors hover:border-zinc-400 hover:text-white"
                    >
                      <Plus size={14} />
                    </button>
                  </div>

                  {g.variants.length > 1 && (
                    <div className="mt-2 flex gap-1 overflow-x-auto pb-0.5" role="group" aria-label={`${g.title} pack variants`}>
                      {g.variants.map((v) => {
                        const selected = v.id === activeItem.id
                        return (
                          <button
                            key={v.id}
                            type="button"
                            aria-pressed={selected}
                            className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium transition ${
                              selected
                                ? 'border-[var(--color-cta-bg)] bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
                                : 'border-line bg-raised/40 text-zinc-400 hover:text-zinc-200'
                            }`}
                            onClick={() => setSelectedVariant((prev) => ({ ...prev, [g.key]: v.id }))}
                          >
                            {shortVariant(v.variant ?? v.name)}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {grouped.length === 0 && savedMatches.length === 0 && (
        <p className="rounded-2xl border border-dashed border-line py-6 text-center text-xs text-zinc-500">
          {cat === 'usuals'
            ? 'Foods you log frequently will appear here automatically.'
            : 'No offline match — tap AI above or add in Manual.'}
        </p>
      )}
    </section>
  )
}
