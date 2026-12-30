import { useDeferredValue, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Search, Star } from 'lucide-react'
import type { Meal } from '../../shared/schema.ts'
import { db } from '../lib/db.ts'
import { getHabitScore, isUsualFood, loadFoodHabits, recordFoodPick } from '../lib/foodHabits.ts'
import { getFoodCautions, loadHealthProfile } from '../lib/healthProfile.ts'
import {
  catalogFoodToPortion,
  FOOD_CATEGORY_META,
  REGION_LABELS,
  searchCatalog,
  type CatalogFood,
  type FoodCategory,
} from '../lib/indianFoodsCatalog.ts'
import { estimateLocally } from '../lib/localFoods.ts'
import { round, totals, type Portion } from '../lib/nutrition.ts'

type FilterId = 'all' | 'usuals' | FoodCategory

interface GroupedEntry {
  key: string
  primary: CatalogFood
  variants: CatalogFood[]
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
    .replace('Full Cream', 'Full Cream')
}

export function FoodSearch({ onAdd, meal }: { onAdd: (p: Portion) => void; meal?: Meal }) {
  const [q, setQ] = useState('')
  const deferredQ = useDeferredValue(q)
  const [cat, setCat] = useState<FilterId>('all')
  const [selectedVariant, setSelectedVariant] = useState<Record<string, string>>({})
  const [vegOnly] = useState(() => localStorage.getItem('veg') === '1')
  const [habitTick, setHabitTick] = useState(0)
  const dietScreening = useMemo(() => loadHealthProfile().diet, [])

  const dbData = useLiveQuery(async () => {
    const saved = await db.foods.orderBy('lastUsed').reverse().limit(40).toArray()
    const entries = await db.entries.orderBy('date').reverse().limit(250).toArray()
    const counts = new Map<string, number>()
    for (const e of entries) {
      const k = e.name.trim().toLowerCase()
      counts.set(k, (counts.get(k) ?? 0) + 1)
    }
    return {
      saved: saved.map(({ id, uses, lastUsed, ...p }) => p as Portion),
      counts,
    }
  }, [])

  const typed = useMemo(() => (deferredQ.trim() ? estimateLocally(deferredQ).portions : []), [deferredQ])

  const grouped = useMemo<GroupedEntry[]>(() => {
    // Re-read habits after any add click
    void habitTick
    const habits = loadFoodHabits()
    const counts = dbData?.counts
    const lowerQ = deferredQ.trim().toLowerCase()

    const catalogMatches = searchCatalog(deferredQ, {
      category: cat === 'all' || cat === 'usuals' ? 'all' : cat,
      vegOnly,
      limit: 180,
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

    entries.sort((a, b) => {
      // ALWAYS prioritize 100% Atta bread first when searching "bread"
      if (lowerQ.includes('bread')) {
        const aAtta = a.primary.category === 'bread' && a.primary.name.toLowerCase().includes('atta') ? 1 : 0
        const bAtta = b.primary.category === 'bread' && b.primary.name.toLowerCase().includes('atta') ? 1 : 0
        if (aAtta !== bAtta) return bAtta - aAtta
      }
      if (a.habitScore !== b.habitScore) return b.habitScore - a.habitScore
      return (b.primary.priority ?? 50) - (a.primary.priority ?? 50)
    })

    return entries.slice(0, cat === 'milk' ? 50 : 28)
  }, [deferredQ, cat, vegOnly, dbData?.counts, habitTick, meal])

  const savedMatches = useMemo(() => {
    const saved = dbData?.saved ?? []
    const lowerQ = deferredQ.trim().toLowerCase()
    const catNames = new Set(grouped.flatMap((g) => g.variants.map((v) => v.name.toLowerCase())))
    return saved
      .filter((p) => {
        const k = p.name.toLowerCase()
        if (catNames.has(k)) return false
        if (lowerQ && !k.includes(lowerQ)) return false
        return cat === 'all' || cat === 'usuals'
      })
      .slice(0, 4)
  }, [dbData?.saved, grouped, deferredQ, cat])

  function handleAddPortion(p: Portion, brand?: string) {
    navigator.vibrate?.(10)
    recordFoodPick(p, meal, brand)
    setHabitTick((t) => t + 1)
    onAdd(p)
  }

  return (
    <section className="space-y-2">
      <div className="relative">
        <Search size={15} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-zinc-500" />
        <input
          className="field !rounded-full !pl-9 !text-sm"
          placeholder="Search Amul, Country Delight, Red Cow, atta bread, oats…"
          aria-label="Search food"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Food categories">
        {([
          { id: 'all' as const, label: 'All' },
          { id: 'usuals' as const, label: 'Usuals', star: true },
          ...FOOD_CATEGORY_META,
        ]).map((chip) => {
          const active = cat === chip.id
          return (
            <button
              key={chip.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-medium transition ${
                active
                  ? 'bg-accent text-[#03150e] shadow-sm'
                  : 'bg-white/5 text-zinc-300 ring-1 ring-white/10 hover:text-white'
              }`}
              onClick={() => setCat(chip.id)}
            >
              {'star' in chip && chip.star && <Star size={12} className={active ? 'fill-current' : 'text-amber-400'} />}
              {chip.label}
            </button>
          )
        })}
      </div>

      {/* Exact parsed quantity matches when user types e.g. "200ml amul taaza" */}
      {typed.length > 0 && cat === 'all' && (
        <div className="space-y-1">
          {typed.map((p) => {
            const t = totals(p)
            return (
              <div key={`typed-${p.name}-${p.servings}-${p.unit}`} className="flex items-center gap-2 rounded-xl bg-accent/10 px-3 py-2 ring-1 ring-accent/25">
                <p className="min-w-0 flex-1 truncate text-sm font-semibold">
                  {p.name}
                  <span className="block text-xs font-normal text-zinc-400 tabular-nums">
                    {round(t.calories)} kcal · {round(t.proteinG)}g P · {p.servings} {p.unit}
                  </span>
                </p>
                <button
                  type="button"
                  className="icon-btn text-accent"
                  aria-label={`Add ${p.name}`}
                  onClick={() => handleAddPortion(p)}
                >
                  <Plus size={18} />
                </button>
              </div>
            )
          })}
        </div>
      )}

      {/* User's saved custom foods */}
      {savedMatches.map((p) => {
        const t = totals(p)
        return (
          <div key={`saved-${p.name}`} className="surface-raised flex items-center gap-2 rounded-xl px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <span className="truncate">{p.name}</span>
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                  <Star size={9} className="fill-current" /> Saved
                </span>
              </p>
              <p className="text-xs text-zinc-400 tabular-nums">
                {round(t.calories)} kcal · {round(t.proteinG)}g P · {p.servings} {p.unit}
              </p>
            </div>
            <button
              type="button"
              className="icon-btn text-accent"
              aria-label={`Add ${p.name}`}
              onClick={() => handleAddPortion(p)}
            >
              <Plus size={18} />
            </button>
          </div>
        )
      })}

      {/* Grouped Indian Foods & Brand Pack Variant Switchers */}
      <div className="space-y-1.5">
        {grouped.map((g) => {
          const pickedId = selectedVariant[g.key]
          const activeItem = g.variants.find((v) => v.id === pickedId) ?? g.primary
          const portion = catalogFoodToPortion(activeItem)
          const t = totals(portion)
          const isRecommended = activeItem.category === 'bread' && activeItem.name.toLowerCase().includes('atta')
          const subtitleBits: string[] = []
          if (activeItem.region) subtitleBits.push(REGION_LABELS[activeItem.region])
          if (activeItem.note) subtitleBits.push(activeItem.note)
          const caution = getFoodCautions(activeItem.name, dietScreening)

          return (
            <div key={g.key} className="fast-row surface-raised rounded-xl px-3 py-2.5 transition-colors hover:border-white/20">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-sm font-semibold text-zinc-100">
                      {g.variants.length > 1 ? g.title : activeItem.name}
                    </p>
                    {g.usual && (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                        <Star size={9} className="fill-current" /> Usual
                      </span>
                    )}
                    {isRecommended && !g.usual && (
                      <span className="shrink-0 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                        Best Pick
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-400 tabular-nums">
                    {round(t.calories)} kcal · <strong className="text-zinc-200">{round(t.proteinG, 1)}g P</strong> · {portion.servings} {portion.unit}
                    {activeItem.unit === 'ml' || activeItem.unit === 'g' ? '' : ` (${round(activeItem.grams)}g)`}
                  </p>
                  {subtitleBits.length > 0 && (
                    <p className="mt-0.5 text-[11px] text-zinc-500">{subtitleBits.join(' · ')}</p>
                  )}
                  {caution && (
                    <p className="mt-0.5 text-[11px] font-medium text-amber-400">{caution}</p>
                  )}
                </div>
                <button
                  type="button"
                  className="icon-spring flex size-9 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent ring-1 ring-accent/30 hover:bg-accent/25"
                  aria-label={`Add ${activeItem.name}`}
                  onClick={() => handleAddPortion(portion, activeItem.brand)}
                >
                  <Plus size={18} />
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
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                          selected
                            ? 'bg-accent/20 text-accent ring-1 ring-accent/45'
                            : 'bg-white/5 text-zinc-400 hover:text-zinc-200'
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
          )
        })}

        {grouped.length === 0 && savedMatches.length === 0 && typed.length === 0 && (
          <p className="py-4 text-center text-xs text-zinc-500">
            {cat === 'usuals'
              ? 'Foods you log frequently will appear here automatically.'
              : 'No matches found. Try AI Text or Manual entry.'}
          </p>
        )}
      </div>
    </section>
  )
}
