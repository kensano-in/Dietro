import { round, type Portion } from './nutrition.ts'
import type { UnifiedCatalogFood } from './groceryToFoodCatalog.ts'

export interface ParsedFoodQuery {
  raw: string
  cleanQuery: string
  qty: number | null
  unit: string | null
  hasExplicitQty: boolean
  rawQtyToken?: string
}

const WORD_NUMS: Record<string, number> = {
  a: 1,
  an: 1,
  ek: 1,
  one: 1,
  do: 2,
  two: 2,
  teen: 3,
  three: 3,
  char: 4,
  chaar: 4,
  four: 4,
  paanch: 5,
  panch: 5,
  five: 5,
  chhe: 6,
  six: 6,
  half: 0.5,
  aadha: 0.5,
  adha: 0.5,
  quarter: 0.25,
  dedh: 1.5,
  dhai: 2.5,
}

const UNIT_MAP: Record<string, string> = {
  g: 'g',
  gm: 'g',
  gms: 'g',
  gram: 'g',
  grams: 'g',
  gr: 'g',
  kg: 'kg',
  ml: 'ml',
  mL: 'ml',
  ltr: 'l',
  litre: 'l',
  liter: 'l',
  l: 'l',
  scoop: 'scoop',
  scoops: 'scoop',
  scp: 'scoop',
  serving: 'serving',
  servings: 'serving',
  srv: 'serving',
  serve: 'serving',
  katori: 'katori',
  katoris: 'katori',
  bowl: 'bowl',
  bowls: 'bowl',
  plate: 'plate',
  plates: 'plate',
  cup: 'cup',
  cups: 'cup',
  glass: 'glass',
  glasses: 'glass',
  tbsp: 'tbsp',
  tablespoon: 'tbsp',
  tablespoons: 'tbsp',
  tsp: 'tsp',
  teaspoon: 'tsp',
  teaspoons: 'tsp',
  pc: 'piece',
  pcs: 'piece',
  piece: 'piece',
  pieces: 'piece',
  slice: 'slice',
  slices: 'slice',
  pack: 'pack',
  packs: 'pack',
  packet: 'pack',
  packets: 'pack',
  sachet: 'sachet',
  sachets: 'sachet',
  bottle: 'bottle',
  bottles: 'bottle',
  can: 'can',
  cans: 'can',
  bar: 'piece',
  bars: 'piece',
  tablet: 'tablet',
  tablets: 'tablet',
  tab: 'tablet',
  tabs: 'tablet',
  capsule: 'capsule',
  capsules: 'capsule',
  cap: 'capsule',
  caps: 'capsule',
  roti: 'roti',
  rotis: 'roti',
  paratha: 'paratha',
  parathas: 'paratha',
}

const VESSEL_GRAMS: Record<string, number> = {
  katori: 150,
  bowl: 250,
  plate: 300,
  cup: 150,
  glass: 250,
  tbsp: 15,
  tsp: 5,
}

const UNIT_PATTERN = Object.keys(UNIT_MAP)
  .sort((a, b) => b.length - a.length)
  .join('|')

// Matches things like "45gm", "45 g", "1.5 scoop", "1/2 scoop", "200ml", "2 katori", "1 serving"
const EXPLICIT_NUM_UNIT_RE = new RegExp(
  `(?:^|\\s)(\\d+(?:\\.\\d+)?|\\d+/\\d+)\\s*(${UNIT_PATTERN})\\b`,
  'i',
)

// Matches Hindi/English word numbers with units like "half scoop", "aadha katori", "ek glass"
const WORD_NUM_UNIT_RE = new RegExp(
  `(?:^|\\s)(${Object.keys(WORD_NUMS).join('|')})\\s+(${UNIT_PATTERN})\\b`,
  'i',
)

// Matches leading count without unit like "2 eggs", "3 roti" (avoids percentages or SKU numbers like "WPC 80")
const LEADING_COUNT_RE = /^(\d+(?:\.\d+)?|\d+\/\d+)\s+([a-z])/i

function parseNum(raw: string): number {
  if (raw.includes('/')) {
    const [a, b] = raw.split('/').map(Number)
    if (a && b) return a / b
  }
  return Number(raw)
}

/**
 * Parses natural-language food queries like:
 * - "45gm nakpro protein" -> { qty: 45, unit: 'g', cleanQuery: 'nakpro protein' }
 * - "Nakpro 45gm"         -> { qty: 45, unit: 'g', cleanQuery: 'nakpro' }
 * - "1.5 scoop mb biozyme"-> { qty: 1.5, unit: 'scoop', cleanQuery: 'mb biozyme' }
 * - "1 serving nakpro"    -> { qty: 1, unit: 'serving', cleanQuery: 'nakpro' }
 * - "200ml amul taaza"    -> { qty: 200, unit: 'ml', cleanQuery: 'amul taaza' }
 * - "half scoop whey"     -> { qty: 0.5, unit: 'scoop', cleanQuery: 'whey' }
 */
export function parseSmartFoodQuery(rawInput: string): ParsedFoodQuery {
  const raw = rawInput.trim()
  if (!raw) {
    return { raw: '', cleanQuery: '', qty: null, unit: null, hasExplicitQty: false }
  }

  let working = raw
  let qty: number | null = null
  let unit: string | null = null
  let rawQtyToken: string | undefined

  const m1 = working.match(EXPLICIT_NUM_UNIT_RE)
  if (m1) {
    const parsedQty = parseNum(m1[1]!)
    const mappedUnit = UNIT_MAP[m1[2]!.toLowerCase()] ?? m1[2]!.toLowerCase()
    if (Number.isFinite(parsedQty) && parsedQty > 0) {
      if (mappedUnit === 'kg') {
        qty = parsedQty * 1000
        unit = 'g'
      } else if (mappedUnit === 'l') {
        qty = parsedQty * 1000
        unit = 'ml'
      } else {
        qty = parsedQty
        unit = mappedUnit
      }
      rawQtyToken = m1[0].trim()
      working = working.replace(m1[0], ' ')
    }
  } else {
    const m2 = working.match(WORD_NUM_UNIT_RE)
    if (m2) {
      const parsedQty = WORD_NUMS[m2[1]!.toLowerCase()] ?? null
      const mappedUnit = UNIT_MAP[m2[2]!.toLowerCase()] ?? null
      if (parsedQty && mappedUnit) {
        qty = parsedQty
        unit = mappedUnit
        rawQtyToken = m2[0].trim()
        working = working.replace(m2[0], ' ')
      }
    } else {
      const m3 = working.match(LEADING_COUNT_RE)
      if (m3 && !working.startsWith('100%') && !/^\d+%/.test(working)) {
        const parsedQty = parseNum(m3[1]!)
        // Only treat leading numbers as count if small realistic meal count (0.25..20)
        if (Number.isFinite(parsedQty) && parsedQty > 0 && parsedQty <= 20) {
          qty = parsedQty
          unit = 'count'
          rawQtyToken = m3[1]
          working = working.slice(m3[1]!.length)
        }
      }
    }
  }

  // Strip stray connector words left behind (e.g., "of", "for")
  const cleanQuery = working
    .replace(/\b(of|approx|about|around)\b/gi, ' ')
    .replace(/[^a-zA-Z0-9\s%'-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()

  return {
    raw,
    cleanQuery: cleanQuery || raw.toLowerCase(),
    qty,
    unit,
    hasExplicitQty: qty !== null && unit !== null,
    rawQtyToken,
  }
}

/**
 * Scales a catalog food accurately based on a parsed quantity/unit.
 * For example:
 * - "45gm nakpro protein" on Nakpro Perform Whey (33g scoop, 72.7g P / 100g)
 *   -> 45 g, 175 kcal, 32.7g P, scaledNote: "scaled from 33g scoop"
 * - "1.5 scoop mb biozyme" on MuscleBlaze Biozyme (36g scoop)
 *   -> 1.5 scoop (54g), scaled exact macros
 */
export function scaleUnifiedFood(
  food: UnifiedCatalogFood,
  parsed: ParsedFoodQuery,
): { portion: Portion; qtyLabel: string; scaledNote?: string } {
  const [kcal100, p100, c100, f100, fib100] = food.per
  const baseUnit = food.unit
  const baseGrams = food.grams > 0 ? food.grams : 100
  const baseIsWeight = baseUnit === 'g' || baseUnit === 'ml'

  const makePortion = (servings: number, unit: string, totalGrams: number, note?: string) => {
    const safeGrams = Math.max(0.1, totalGrams)
    const safeServings = Math.max(0.1, servings)
    const isWeight = unit === 'g' || unit === 'ml'
    const gramsPerUnit = isWeight ? 1 : round(safeGrams / safeServings, 2)
    const perUnit = {
      calories: round(((kcal100 * safeGrams) / 100) / safeServings, 3),
      proteinG: round(((p100 * safeGrams) / 100) / safeServings, 3),
      carbsG: round(((c100 * safeGrams) / 100) / safeServings, 3),
      fatG: round(((f100 * safeGrams) / 100) / safeServings, 3),
      fiberG: round(((fib100 * safeGrams) / 100) / safeServings, 3),
    }
    const portion: Portion = {
      name: food.name,
      unit,
      servings: round(safeServings, safeServings < 10 ? 2 : 1),
      gramsPerUnit,
      per: perUnit,
      showGrams: false,
      confidence: food.estimated ? 'estimated' : 'high',
    }
    const qtyLabel =
      isWeight
        ? `${round(safeServings, 0)} ${unit}`
        : `${round(safeServings, safeServings % 1 === 0 ? 0 : 1)} ${unit} (${round(safeGrams, 0)}g)`
    return { portion, qtyLabel, scaledNote: note }
  }

  // No explicit quantity entered -> return food's native single serving
  if (!parsed.hasExplicitQty || !parsed.qty || !parsed.unit) {
    if (baseIsWeight) {
      return makePortion(baseGrams, baseUnit, baseGrams)
    }
    return makePortion(1, baseUnit, baseGrams)
  }

  const q = parsed.qty
  const u = parsed.unit

  // Direct weight or volume override ("45gm", "200ml")
  if (u === 'g' || u === 'ml') {
    const scaledNote =
      q !== baseGrams
        ? baseIsWeight
          ? `scaled from ${round(baseGrams, 0)}${baseUnit} serving`
          : `scaled from ${round(baseGrams, 0)}g ${baseUnit}`
        : undefined
    return makePortion(q, u, q, scaledNote)
  }

  // Generic count or "serving" -> multiply native serving
  if (u === 'count' || u === 'serving' || u === baseUnit) {
    if (baseIsWeight) {
      const totalG = q * baseGrams
      return makePortion(totalG, baseUnit, totalG, q !== 1 ? `${round(q, 1)} × ${round(baseGrams, 0)}${baseUnit}` : undefined)
    }
    return makePortion(q, baseUnit, q * baseGrams, q !== 1 ? `${round(q, 1)} × ${round(baseGrams, 0)}g` : undefined)
  }

  // Scoop on any powder
  if (u === 'scoop') {
    const scoopG = baseUnit === 'scoop' ? baseGrams : 30
    return makePortion(q, 'scoop', q * scoopG, baseUnit !== 'scoop' ? '30g est. scoop' : undefined)
  }

  // Indian vessels (katori, bowl, plate, cup, glass, tbsp, tsp)
  if (VESSEL_GRAMS[u]) {
    const totalG = q * VESSEL_GRAMS[u]!
    return makePortion(q, u, totalG, `~${round(totalG, 0)}g`)
  }

  // Fallback for mismatched unit (piece/slice/pack/etc.)
  return makePortion(q, u, q * baseGrams)
}

/** Generic words that shouldn't kill search results if the brand/core word matches. */
export const GENERIC_FILLER_TOKENS = new Set([
  'protein',
  'powder',
  'food',
  'plain',
  'fresh',
  'regular',
  'pack',
  'packet',
  'wala',
  'with',
  'and',
  'the',
  'for',
  'original',
  'classic',
])

/** Indian + brand shorthand synonyms for forgiving, instant search. */
const SYNONYMS: Record<string, string[]> = {
  mb: ['muscleblaze', 'mb'],
  on: ['optimum', 'on'],
  twt: ['whole', 'truth', 'twt'],
  osn: ['one', 'science', 'osn'],
  hk: ['healthkart', 'hk'],
  smp: ['skimmed', 'milk', 'powder', 'smp', 'milk solids'],
  wmp: ['whole', 'milk', 'powder', 'wmp'],
  mpc: ['milk', 'protein', 'concentrate', 'mpc'],
  wpc: ['whey', 'concentrate', 'wpc'],
  wpi: ['whey', 'isolate', 'wpi'],
  solid: ['solid', 'solids', 'smp', 'whitener'],
  solids: ['solid', 'solids', 'smp', 'whitener'],
  dahi: ['dahi', 'curd', 'yogurt'],
  curd: ['dahi', 'curd', 'yogurt'],
  yogurt: ['dahi', 'curd', 'yogurt'],
  yoghurt: ['dahi', 'curd', 'yogurt'],
  doodh: ['doodh', 'milk'],
  milk: ['milk', 'doodh'],
  anda: ['anda', 'egg', 'eggs'],
  eggs: ['egg', 'eggs', 'anda'],
  egg: ['egg', 'eggs', 'anda'],
  roti: ['roti', 'chapati', 'phulka'],
  chapati: ['roti', 'chapati', 'phulka'],
  phulka: ['roti', 'chapati', 'phulka'],
  soya: ['soya', 'soy'],
  soy: ['soy', 'soya'],
  chana: ['chana', 'gram', 'chickpea'],
  badaam: ['almond', 'badam'],
  badam: ['almond', 'badam'],
  kaju: ['cashew', 'kaju'],
  akhrot: ['walnut', 'akhrot'],
  moongfali: ['peanut', 'moongfali'],
  kela: ['banana', 'kela'],
  seb: ['apple', 'seb'],
  aam: ['mango', 'aam'],
  aloo: ['potato', 'aloo'],
  pyaz: ['onion', 'pyaz'],
  tamatar: ['tomato', 'tamatar'],
  pb: ['peanut', 'butter', 'pb'],
  momo: ['momo', 'momos', 'dumpling'],
  momos: ['momo', 'momos', 'dumpling'],
  chaas: ['chaas', 'buttermilk'],
  buttermilk: ['chaas', 'buttermilk'],
  chawal: ['rice', 'chawal'],
  rice: ['rice', 'chawal'],
  dal: ['dal', 'lentil'],
}

const SHORT_RE_CACHE = new Map<string, RegExp>()

function matchesWord(hay: string, term: string): boolean {
  if (term.length <= 3 && !term.includes(' ')) {
    let re = SHORT_RE_CACHE.get(term)
    if (!re) {
      re = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`)
      SHORT_RE_CACHE.set(term, re)
    }
    return re.test(hay)
  }
  return hay.includes(term)
}

export function tokenMatchesHaystack(token: string, hay: string): boolean {
  if (token === 'on') {
    return matchesWord(hay, 'on') || hay.includes('optimum nutrition')
  }
  if (token === 'mb') {
    return matchesWord(hay, 'mb') || hay.includes('muscleblaze')
  }
  if (token === 'twt') {
    return matchesWord(hay, 'twt') || hay.includes('whole truth')
  }
  if (token === 'osn') {
    return matchesWord(hay, 'osn') || hay.includes('one science')
  }
  if (matchesWord(hay, token)) return true
  const syns = SYNONYMS[token]
  if (!syns) return false
  return syns.some((s) => matchesWord(hay, s))
}
