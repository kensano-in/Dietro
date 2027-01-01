import { APP_NAME } from './app.ts'

export type GroceryAisle =
  | 'dairy'
  | 'meat'
  | 'protein'
  | 'breakfast'
  | 'bakery'
  | 'grains'
  | 'dals'
  | 'rice'
  | 'dryfruits'
  | 'produce'
  | 'fruits'
  | 'spices'
  | 'oils'
  | 'condiments'
  | 'sweeteners'
  | 'snacks'
  | 'beverages'
  | 'frozen'
  | 'regional'
  | 'other'

export interface GroceryItem {
  id: string
  name: string
  aisle: GroceryAisle
  checked: boolean
  source: 'usual' | 'template' | 'custom' | 'catalog'
}

export const GROCERY_AISLES: { id: GroceryAisle; label: string }[] = [
  { id: 'dairy', label: 'Dairy & Eggs' },
  { id: 'meat', label: 'Chicken, Mutton & Seafood' },
  { id: 'protein', label: 'Protein, PB & Supplements' },
  { id: 'breakfast', label: 'Oats, Cereals & Breakfast' },
  { id: 'bakery', label: 'Breads, Pav & Bakery' },
  { id: 'grains', label: 'Atta, Flours & Millets' },
  { id: 'dals', label: 'Dal, Pulses & Legumes' },
  { id: 'rice', label: 'Rice, Poha & Noodles' },
  { id: 'dryfruits', label: 'Dry Fruits, Nuts & Seeds' },
  { id: 'produce', label: 'Fresh Vegetables' },
  { id: 'fruits', label: 'Fresh Fruits' },
  { id: 'spices', label: 'Spices, Masalas & Herbs' },
  { id: 'oils', label: 'Cooking Oils & Vinegars' },
  { id: 'condiments', label: 'Sauces, Pickles & Chutneys' },
  { id: 'sweeteners', label: 'Honey, Jaggery & Baking' },
  { id: 'snacks', label: 'Namkeen, Biscuits & Bars' },
  { id: 'beverages', label: 'Tea, Coffee & Drinks' },
  { id: 'frozen', label: 'Frozen & Ready-to-Eat' },
  { id: 'regional', label: 'Vrat & Regional Specials' },
  { id: 'other', label: 'Salt & Kitchen Essentials' },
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
  if (/(peanut butter|almond butter|cashew butter|\bpb\b|whey|isolate|casein|creatine|electrolyte|omega|multivitamin)/.test(n)) {
    return 'protein'
  }
  if (/(milk|doodh|curd|dahi|yogurt|skyr|paneer|chaas|lassi|cheese|butter|ghee|egg|anda|khoya|mawa)/.test(n)) {
    return 'dairy'
  }
  if (/(protein bar|protein wafer|protein chip)/.test(n)) {
    return 'snacks'
  }
  if (/(protein|soya|soy|tofu|tempeh|sattu|roasted chana|bhuna chana)/.test(n)) {
    return 'protein'
  }
  if (/(chicken|murgh|mutton|gosht|goat|lamb|fish|machli|rohu|katla|hilsa|surmai|salmon|basa|tilapia|pomfret|bangda|kingfish|prawn|jhinga|shrimp|crab|kekda|keema)/.test(n)) {
    return 'meat'
  }
  if (/(frozen|momo|tikki|nugget|ready[- ]to[- ]eat|instant soup|cup poha|cup upma)/.test(n)) {
    return 'frozen'
  }
  if (/(kuttu|singhara|rajgira|samak|varai|dhokla|khaman|thepla|handvo|panch phoron|goda masala|puliyogare|podi|thalipeeth|bhajani|solkadhi|posto|nolen gur|thecha)/.test(n)) {
    return 'regional'
  }
  if (/(bread|roti|chapati|oats|moong dal|atta|suji|rava|besan|dalia)/.test(n) && !/(noodle|mix|paratha pack|rusk|pav)/.test(n)) {
    return 'grains'
  }
  if (/(pav|burger bun|kulcha|rusk|khari|toast|pizza base|croissant|bun maska|sourdough|bagel)/.test(n)) {
    return 'bakery'
  }
  if (/(muesli|granola|cornflakes|chocos|batter|parota|pancake|chilla|ragi bites)/.test(n)) {
    return 'breakfast'
  }
  if (/(rajma|chole|kabuli|kala chana|lobia|urad|masoor|toor|arhar|kulthi|matki|moth|chana dal|\bdal\b)/.test(n)) {
    return 'dals'
  }
  if (/(basmati|sona masoori|kolam|ponni|matta|idli rice|poha|sabudana|murmura|kurmura|vermicelli|seviyan|quinoa|pasta|noodle|maggi|yippee|rice)/.test(n)) {
    return 'rice'
  }
  if (/(almond|badam|walnut|akhrot|cashew|kaju|pistachio|pista|raisin|kishmish|munakka|anjeer|fig|dates|khajoor|apricot|khubani|chia|flax|alsi|pumpkin seed|sunflower seed|sesame|\btil\b|sabja|chironji|charoli|peanut|moongfali|khopra)/.test(n)) {
    return 'dryfruits'
  }
  if (/(oil|tel|vinegar|sirka)/.test(n)) {
    return 'oils'
  }
  if (/(sauce|ketchup|pickle|achar|papad|puree|paste|chutney|mayo|hummus|pesto|kasundi|thecha)/.test(n)) {
    return 'condiments'
  }
  if (/(turmeric|haldi|masala|jeera|cumin|ajwain|saunf|hing|cardamom|elaichi|clove|laung|cinnamon|dalchini|bay leaf|tej patta|amchur|kasuri|black pepper|kali mirch|mustard seed|rai|kalonji|mace|javitri|nutmeg|jaiphal|star anise|shahjeera|chilli powder|coriander powder|oregano|chilli flake|peri peri|poppy seed|khus khus)/.test(n)) {
    return 'spices'
  }
  if (/(honey|shahad|jaggery|gur|gud|sugar|cheeni|mishri|stevia|monk fruit|cocoa|baking powder|baking soda|yeast|custard|vanilla|condensed milk|bournvita|horlicks|complan|karupatti)/.test(n)) {
    return 'sweeteners'
  }
  if (/(wafer|khakhra|chikki|gajak|biscuit|cookie|chips|trail mix|namkeen|bhujia|sev|mixture|chiwda|murukku|chakli|mathri|makhana|popcorn|rusk)/.test(n)) {
    return 'snacks'
  }
  if (/(chai|tea|coffee|decoction|sharbat|rooh afza|kokum|thandai|jaljeera|coconut water|nariyal paani|soy milk|almond milk|oat milk|juice|kombucha|badam milk)/.test(n)) {
    return 'beverages'
  }
  if (/(banana|kela|sprouts|spinach|palak|methi|onion|pyaaz|tomato|tamatar|potato|aloo|garlic|lahsun|ginger|adrak|chilli|coriander|dhania leaf|mint|pudina|lemon|nimbu|cucumber|kheera|gourd|lauki|turai|karela|parwal|tindora|tinda|bhindi|gobhi|broccoli|carrot|gajar|beetroot|peas|matar|sabzi|veg|brinjal|baingan|capsicum|drumstick|arbi|suran|mooli|radish|mushroom|sweet corn|bhutta|coconut|curry leaf|kadi patta|saag|kaddu|beans)/.test(n)) {
    return 'produce'
  }
  if (/(apple|seb|mango|aam|papaya|papeeta|guava|amrood|pomegranate|anar|orange|santra|mosambi|kinnow|watermelon|tarbooz|muskmelon|kharbooja|grape|angoor|pear|nashpati|chikoo|sapota|pineapple|ananas|kiwi|amla|sitafal|jamun|litchi|plum|peach|dragon fruit|avocado|strawberr|berry|fruit)/.test(n)) {
    return 'fruits'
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
        source:
          x.source === 'usual' || x.source === 'template' || x.source === 'catalog'
            ? x.source
            : 'custom',
      }))
  } catch {
    return []
  }
}

export function saveGroceryList(items: GroceryItem[]): void {
  try {
    safeStorage()?.setItem(GROCERY_KEY, JSON.stringify(items.slice(0, 1200)))
  } catch {
    /* ignore quota */
  }
}

export function normalizeGroceryName(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ')
}

function titleCase(s: string): string {
  return s
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}

function sortGroceryItems(items: Iterable<GroceryItem>): GroceryItem[] {
  const order = new Map(GROCERY_AISLES.map((a, i) => [a.id, i]))
  return [...items].sort((a, b) => {
    if (a.checked !== b.checked) return a.checked ? 1 : -1
    const ao = order.get(a.aisle) ?? 9
    const bo = order.get(b.aisle) ?? 9
    if (ao !== bo) return ao - bo
    return a.name.localeCompare(b.name)
  })
}

/**
 * Adds a batch of catalog items without duplicating existing entries or wiping checked states.
 */
export function addCatalogItems(
  existing: GroceryItem[],
  toAdd: readonly { name: string; aisle: GroceryAisle }[],
): GroceryItem[] {
  const map = new Map<string, GroceryItem>()
  for (const item of existing) {
    map.set(normalizeGroceryName(item.name), item)
  }
  for (const entry of toAdd) {
    const key = normalizeGroceryName(entry.name)
    if (!key || map.has(key)) continue
    map.set(key, {
      id: `k-${key.replace(/[^a-z0-9]/g, '_').slice(0, 42)}`,
      name: entry.name.trim(),
      aisle: entry.aisle,
      checked: false,
      source: 'catalog',
    })
  }
  return sortGroceryItems(map.values())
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
    map.set(normalizeGroceryName(item.name), item)
  }

  for (const raw of sources.usualNames) {
    const key = normalizeGroceryName(raw)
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
    const key = normalizeGroceryName(raw)
    if (!key || map.has(key)) continue
    map.set(key, {
      id: `t-${key.replace(/[^a-z0-9]/g, '_').slice(0, 32)}`,
      name: titleCase(raw),
      aisle: detectAisle(raw),
      checked: false,
      source: 'template',
    })
  }

  return sortGroceryItems(map.values())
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
