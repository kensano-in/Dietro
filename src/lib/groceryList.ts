import { APP_NAME } from './app.ts'

export type GroceryAisle = 'dairy' | 'protein' | 'grains' | 'produce' | 'other'

export interface GroceryItem {
  id: string
  name: string
  aisle: GroceryAisle
  checked: boolean
  source: 'usual' | 'template' | 'custom'
}

export const GROCERY_AISLES: { id: GroceryAisle; label: string }[] = [
  { id: 'dairy', label: 'Dairy & Eggs' },
  { id: 'protein', label: 'Protein & Supplements' },
  { id: 'grains', label: 'Pantry & Grains' },
  { id: 'produce', label: 'Produce' },
  { id: 'other', label: 'Other' },
]

const GROCERY_KEY = 'dietro_grocery_list'

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

export function detectAisle(name: string): GroceryAisle {
  const n = name.toLowerCase()
  if (/(peanut butter|almond butter|cashew butter|\bpb\b|whey|isolate|casein)/.test(n)) {
    return 'protein'
  }
  if (/(milk|doodh|curd|dahi|yogurt|skyr|paneer|chaas|cheese|butter|ghee|egg|anda)/.test(n)) {
    return 'dairy'
  }
  if (/(protein|soya|soy|tofu|chicken|fish|rohu|mutton|sattu)/.test(n)) {
    return 'protein'
  }
  if (/(bread|atta|oats|roti|chapati|rice|chawal|dal|rajma|chole|poha|upma|chana|makhana|honey|almond|badam|chia|flax|seed)/.test(n)) {
    return 'grains'
  }
  if (/(banana|kela|apple|seb|fruit|spinach|palak|onion|tomato|potato|sprouts|sabzi|veg|berry|mango|dates)/.test(n)) {
    return 'produce'
  }
  return 'other'
}

export function loadGroceryList(): GroceryItem[] {
  const s = safeStorage()
  if (!s) return []
  try {
    const raw = JSON.parse(s.getItem(GROCERY_KEY) ?? '[]') as Partial<GroceryItem>[]
    if (!Array.isArray(raw)) return []
    return raw
      .filter((x) => typeof x?.name === 'string' && x.name.trim())
      .map((x) => ({
        id: typeof x.id === 'string' ? x.id : `g-${x.name!.toLowerCase()}`,
        name: x.name!.trim(),
        aisle: GROCERY_AISLES.some((a) => a.id === x.aisle) ? x.aisle! : detectAisle(x.name!),
        checked: Boolean(x.checked),
        source: x.source === 'usual' || x.source === 'template' ? x.source : 'custom',
      }))
  } catch {
    return []
  }
}

export function saveGroceryList(items: GroceryItem[]): void {
  try {
    safeStorage()?.setItem(GROCERY_KEY, JSON.stringify(items.slice(0, 120)))
  } catch {
    /* ignore quota */
  }
}

function normalizeName(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ')
}

function titleCase(s: string): string {
  return s
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}

/**
 * Merges usual foods and saved meal template ingredients into an aisle-grouped
 * grocery checklist without losing custom items or checked states.
 */
export function buildSmartGroceryItems(
  existing: GroceryItem[],
  sources: { usualNames: string[]; templateNames: string[] },
): GroceryItem[] {
  const map = new Map<string, GroceryItem>()
  for (const item of existing) {
    map.set(normalizeName(item.name), item)
  }

  for (const raw of sources.usualNames) {
    const key = normalizeName(raw)
    if (!key || map.has(key)) continue
    map.set(key, {
      id: `u-${key.replace(/[^a-z0-9]/g, '_').slice(0, 32)}`,
      name: titleCase(raw),
      aisle: detectAisle(raw),
      checked: false,
      source: 'usual',
    })
  }

  for (const raw of sources.templateNames) {
    const key = normalizeName(raw)
    if (!key || map.has(key)) continue
    map.set(key, {
      id: `t-${key.replace(/[^a-z0-9]/g, '_').slice(0, 32)}`,
      name: titleCase(raw),
      aisle: detectAisle(raw),
      checked: false,
      source: 'template',
    })
  }

  const order = new Map(GROCERY_AISLES.map((a, i) => [a.id, i]))
  return [...map.values()].sort((a, b) => {
    if (a.checked !== b.checked) return a.checked ? 1 : -1
    const ao = order.get(a.aisle) ?? 9
    const bo = order.get(b.aisle) ?? 9
    if (ao !== bo) return ao - bo
    return a.name.localeCompare(b.name)
  })
}

export function formatGroceryShareText(items: GroceryItem[]): string {
  const active = items.filter((i) => !i.checked)
  if (!active.length) return 'Grocery list is empty.'
  const lines: string[] = [`${APP_NAME} Grocery List`]
  for (const aisle of GROCERY_AISLES) {
    const group = active.filter((i) => i.aisle === aisle.id)
    if (!group.length) continue
    lines.push('', `${aisle.label}:`)
    for (const item of group) lines.push(`• ${item.name}`)
  }
  return lines.join('\n')
}
