import type { Meal } from '../../shared/schema.ts'

export interface HabitRecord {
  count: number
  lastUsed: number
  meals: Partial<Record<Meal, number>>
  brand?: string
}

export interface FoodHabitsStore {
  items: Record<string, HabitRecord>
  brands: Record<string, { count: number; lastUsed: number }>
}

const STORAGE_KEY = 'dietro_food_habits'

const emptyStore = (): FoodHabitsStore => ({ items: {}, brands: {} })

function norm(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ')
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

export function loadFoodHabits(): FoodHabitsStore {
  const storage = safeStorage()
  if (!storage) return emptyStore()
  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (!raw) return emptyStore()
    const parsed = JSON.parse(raw) as Partial<FoodHabitsStore>
    return {
      items: parsed && typeof parsed.items === 'object' && parsed.items ? parsed.items : {},
      brands: parsed && typeof parsed.brands === 'object' && parsed.brands ? parsed.brands : {},
    }
  } catch {
    return emptyStore()
  }
}

function saveFoodHabits(store: FoodHabitsStore): void {
  const storage = safeStorage()
  if (!storage) return
  try {
    // Keep top 160 most relevant items to keep storage lean.
    const keys = Object.keys(store.items)
    if (keys.length > 160) {
      keys.sort((a, b) => (store.items[b]?.lastUsed ?? 0) - (store.items[a]?.lastUsed ?? 0))
      const trimmed: Record<string, HabitRecord> = {}
      for (const k of keys.slice(0, 160)) trimmed[k] = store.items[k]!
      store.items = trimmed
    }
    storage.setItem(STORAGE_KEY, JSON.stringify(store))
  } catch {
    // Ignore storage quota errors silently.
  }
}

/**
 * Records a user's food selection locally so Food Search and Coach adapt
 * to their favourite foods, brands, and meal-time habits without any server call.
 */
export function recordFoodPick(
  portion: { name: string },
  meal?: Meal,
  brand?: string,
): void {
  const key = norm(portion.name)
  if (!key) return
  const store = loadFoodHabits()
  const now = Date.now()
  const prev = store.items[key] ?? { count: 0, lastUsed: 0, meals: {} }
  const meals = { ...prev.meals }
  if (meal) meals[meal] = (meals[meal] ?? 0) + 1
  const cleanBrand = brand?.trim()
  store.items[key] = {
    count: prev.count + 1,
    lastUsed: now,
    meals,
    brand: cleanBrand || prev.brand,
  }
  if (cleanBrand) {
    const bKey = norm(cleanBrand)
    const bPrev = store.brands[bKey] ?? { count: 0, lastUsed: 0 }
    store.brands[bKey] = { count: bPrev.count + 1, lastUsed: now }
  }
  saveFoodHabits(store)
}

export function getHabitScore(
  foodName: string,
  brand: string | undefined,
  meal: Meal | undefined,
  entryCounts?: Map<string, number>,
  habitsInput?: FoodHabitsStore,
): number {
  const habits = habitsInput ?? loadFoodHabits()
  const key = norm(foodName)
  const rec = habits.items[key]
  const dbCount = entryCounts?.get(key) ?? 0
  let score = 0

  if (rec) {
    score += Math.min(rec.count, 30) * 6
    if (meal && rec.meals[meal]) score += Math.min(rec.meals[meal]!, 15) * 4
    const daysAgo = Math.max(0, (Date.now() - rec.lastUsed) / 86_400_000)
    score += Math.max(0, 14 - daysAgo) * 1.5
  }

  if (dbCount > 0) {
    score += Math.min(dbCount, 25) * 4
  }

  if (brand) {
    const bRec = habits.brands[norm(brand)]
    if (bRec) score += Math.min(bRec.count, 20) * 2.5
  }

  return score
}

export function isUsualFood(
  foodName: string,
  entryCounts?: Map<string, number>,
  habitsInput?: FoodHabitsStore,
): boolean {
  const habits = habitsInput ?? loadFoodHabits()
  const key = norm(foodName)
  const count = (habits.items[key]?.count ?? 0) + (entryCounts?.get(key) ?? 0)
  return count >= 2
}

export function getTopFrequentNames(
  limit = 6,
  meal?: Meal,
  entryCounts?: Map<string, number>,
): string[] {
  const habits = loadFoodHabits()
  const names = new Map<string, { display: string; score: number }>()

  for (const [k, rec] of Object.entries(habits.items)) {
    const mealBoost = meal && rec.meals[meal] ? rec.meals[meal]! * 3 : 0
    const score = rec.count * 2 + mealBoost + (entryCounts?.get(k) ?? 0)
    names.set(k, { display: k, score })
  }
  if (entryCounts) {
    for (const [k, c] of entryCounts.entries()) {
      const existing = names.get(k)
      names.set(k, { display: k, score: (existing?.score ?? 0) + c })
    }
  }

  return [...names.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.display)
}

export function getPreferredBrand(knownBrands?: string[]): string | undefined {
  const habits = loadFoodHabits()
  const entries = Object.entries(habits.brands)
  if (!entries.length) return undefined
  const allowed = knownBrands ? new Set(knownBrands.map(norm)) : null
  const best = entries
    .filter(([k]) => (!allowed ? true : allowed.has(k)))
    .sort((a, b) => b[1].count - a[1].count || b[1].lastUsed - a[1].lastUsed)[0]
  if (!best) return undefined
  if (knownBrands) return knownBrands.find((b) => norm(b) === best[0])
  return best[0].replace(/\b\w/g, (ch) => ch.toUpperCase())
}

export function getPreferredMilkBrand(milkBrands: string[]): string | undefined {
  return getPreferredBrand(milkBrands)
}
