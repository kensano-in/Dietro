import type { GroceryAisle } from './groceryList.ts'
import {
  catalogFoodToPortion,
  FOOD_CATEGORY_META,
  INDIAN_FOODS_CATALOG,
  searchCatalog,
  type CatalogFood,
  type FoodCategory,
} from './indianFoodsCatalog.ts'
import { INDIAN_GROCERY_CATALOG, type CatalogGroceryItem } from './indianGroceryCatalog.ts'
import type { Portion } from './nutrition.ts'
import { EXPANDED_PROTEIN_FOODS } from './foods/proteins.ts'
import { EXPANDED_INDIAN_DISHES } from './foods/indianDishes.ts'
import { EXPANDED_STAPLES_PRODUCE } from './foods/staplesProduce.ts'
import { EXPANDED_REGIONAL_BRANDS } from './foods/regionalAndBrands.ts'
import { GENERIC_FILLER_TOKENS, parseSmartFoodQuery, tokenMatchesHaystack } from './smartFoodQuery.ts'

export type UnifiedFoodCategory =
  | FoodCategory
  | 'meat'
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

export interface UnifiedCatalogFood extends CatalogFood {
  unifiedCategory: UnifiedFoodCategory
  /** True when macros come from typical category/item estimates rather than brand-verified labels. */
  estimated?: boolean
}

export const UNIFIED_CATEGORY_META: { id: UnifiedFoodCategory; label: string }[] = [
  ...FOOD_CATEGORY_META,
  { id: 'meat', label: 'Chicken & Fish' },
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'bakery', label: 'Pav & Bakery' },
  { id: 'grains', label: 'Atta & Millets' },
  { id: 'dals', label: 'Dal & Pulses' },
  { id: 'rice', label: 'Rice & Noodles' },
  { id: 'dryfruits', label: 'Dry Fruits' },
  { id: 'produce', label: 'Vegetables' },
  { id: 'fruits', label: 'Fruits' },
  { id: 'snacks', label: 'Snacks & Bars' },
  { id: 'beverages', label: 'Tea & Drinks' },
  { id: 'frozen', label: 'Frozen & RTE' },
  { id: 'regional', label: 'Vrat & Regional' },
  { id: 'condiments', label: 'Sauces & Achar' },
  { id: 'sweeteners', label: 'Honey & Baking' },
  { id: 'oils', label: 'Oils' },
  { id: 'spices', label: 'Spices' },
]

type Per100 = [kcal: number, protein: number, carbs: number, fat: number, fiber: number]

interface NutritionProfile {
  unit: string
  grams: number
  per: Per100
  veg?: boolean
  categoryOverride?: FoodCategory
}

const NON_FOOD_RE =
  /(paper towel|aluminium foil|parchment|cling wrap|zip-lock|napkin|tissue|dishwash|steel scrubber|sponge|surface cleaner|garbage bag)/i

const NON_VEG_RE =
  /\b(egg|eggs|anda|chicken|murgh|mutton|gosht|goat|lamb|fish|machli|rohu|katla|hilsa|ilish|surmai|salmon|rawas|basa|tilapia|pomfret|paplet|bangda|mackerel|sardine|mathi|prawn|jhinga|shrimp|crab|kekda|squid|calamari|bombil|sukat|fish oil|omega-3)\b/i

function normalizeKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function mapGroceryCategory(item: CatalogGroceryItem): {
  category: FoodCategory
  unifiedCategory: UnifiedFoodCategory
} {
  const n = item.name.toLowerCase()
  switch (item.aisle) {
    case 'dairy':
      if (n.includes('paneer')) return { category: 'paneer', unifiedCategory: 'paneer' }
      if (/(dahi|curd|yogurt|skyr|shrikhand|mishti doi|chaas|buttermilk|lassi)/.test(n)) {
        return { category: 'curd', unifiedCategory: 'curd' }
      }
      if (/(milk|doodh|milkshake)/.test(n) && !/(butter|ghee|cheese|cream|whitener|powder)/.test(n)) {
        return { category: 'milk', unifiedCategory: 'milk' }
      }
      return { category: 'staples', unifiedCategory: 'staples' }
    case 'protein':
      if (/(peanut butter|almond butter|cashew butter|\bpb\b)/.test(n)) {
        return { category: 'pb_honey', unifiedCategory: 'pb_honey' }
      }
      if (/(soya|soy|tofu|tempeh)/.test(n)) return { category: 'soya', unifiedCategory: 'soya' }
      if (/(whey|isolate|casein|mass gainer|plant protein|vegan protein|creatine|electrolyte|ors|omega|multivitamin|ashwagandha|shilajit)/.test(n)) {
        return { category: 'protein', unifiedCategory: 'protein' }
      }
      return { category: 'staples', unifiedCategory: 'staples' }
    case 'breakfast':
      if (n.includes('oats')) return { category: 'oats', unifiedCategory: 'oats' }
      return { category: 'staples', unifiedCategory: 'breakfast' }
    case 'bakery':
      if (/(bread|sourdough|multigrain)/.test(n) && !/(crumb|garlic|pizza)/.test(n)) {
        return { category: 'bread', unifiedCategory: 'bakery' }
      }
      return { category: 'staples', unifiedCategory: 'bakery' }
    case 'meat':
      return { category: 'staples', unifiedCategory: 'meat' }
    case 'grains':
      return { category: 'staples', unifiedCategory: 'grains' }
    case 'dals':
      return { category: 'staples', unifiedCategory: 'dals' }
    case 'rice':
      return { category: 'staples', unifiedCategory: 'rice' }
    case 'dryfruits':
      return { category: 'staples', unifiedCategory: 'dryfruits' }
    case 'produce':
      return { category: 'staples', unifiedCategory: 'produce' }
    case 'fruits':
      return { category: 'staples', unifiedCategory: 'fruits' }
    case 'spices':
      return { category: 'staples', unifiedCategory: 'spices' }
    case 'oils':
      return { category: 'staples', unifiedCategory: 'oils' }
    case 'condiments':
      return { category: 'staples', unifiedCategory: 'condiments' }
    case 'sweeteners':
      if (n.includes('honey')) return { category: 'pb_honey', unifiedCategory: 'sweeteners' }
      return { category: 'staples', unifiedCategory: 'sweeteners' }
    case 'snacks':
      return { category: 'staples', unifiedCategory: 'snacks' }
    case 'beverages':
      return { category: 'staples', unifiedCategory: 'beverages' }
    case 'frozen':
      return { category: 'staples', unifiedCategory: 'frozen' }
    case 'regional':
      return { category: 'staples', unifiedCategory: 'regional' }
    case 'other':
      return { category: 'staples', unifiedCategory: 'spices' }
  }
}

/**
 * Estimates typical Indian nutrition (per 100g/ml) and sensible serving sizes
 * for grocery catalog items not already covered by brand-verified entries.
 */
function inferNutrition(item: CatalogGroceryItem): NutritionProfile {
  const n = `${item.name} ${item.note ?? ''}`.toLowerCase()
  const aisle: GroceryAisle = item.aisle

  // Supplements & capsules (tiny serving size)
  if (/(multivitamin|tablet)/.test(n)) return { unit: 'tablet', grams: 1.5, per: [50, 0, 10, 0, 0], veg: true }
  if (/(omega-3|fish oil)/.test(n)) return { unit: 'capsule', grams: 1.4, per: [720, 15, 0, 72, 0], veg: false }
  if (/creatine/.test(n)) return { unit: 'scoop', grams: 3, per: [0, 0, 0, 0, 0], veg: true }
  if (/(ashwagandha|shilajit)/.test(n)) return { unit: 'serving', grams: 2, per: [250, 5, 50, 2, 10], veg: true }
  if (/(electral|ors|electrolyte|reload)/.test(n)) return { unit: 'sachet', grams: 21, per: [310, 0, 77, 0, 0], veg: true }

  // Eggs & Dairy
  if (/egg white/.test(n)) return { unit: 'ml', grams: 100, per: [52, 10.9, 0.7, 0.2, 0], veg: false }
  if (/quail egg/.test(n)) return { unit: 'piece', grams: 9, per: [158, 13, 0.4, 11, 0], veg: false }
  if (/\b(egg|eggs|anda)\b/.test(n)) return { unit: 'piece', grams: 50, per: [155, 12.6, 1.1, 10.6, 0], veg: false }
  if (/(ghee)/.test(n)) return { unit: 'tsp', grams: 5, per: [900, 0, 0, 100, 0] }
  if (/(butter|makhan)/.test(n) && !/(peanut|almond|cashew)/.test(n)) return { unit: 'tbsp', grams: 10, per: [722, 0.5, 0, 80, 0] }
  if (/cream cheese/.test(n)) return { unit: 'tbsp', grams: 15, per: [342, 6, 4, 34, 0] }
  if (/(cheese|mozzarella|cheddar)/.test(n)) return { unit: 'slice', grams: 20, per: [311, 20, 1.5, 25, 0] }
  if (/(fresh cream|malai)/.test(n) && !/paneer/.test(n)) return { unit: 'tbsp', grams: 15, per: [250, 2, 3, 25, 0] }
  if (/(khoya|mawa)/.test(n)) return { unit: 'g', grams: 30, per: [360, 18, 22, 22, 0] }
  if (/(shrikhand|mishti doi)/.test(n)) return { unit: 'g', grams: 100, per: [185, 5, 28, 6, 0] }
  if (/dairy whitener|milk powder/.test(n)) return { unit: 'tbsp', grams: 10, per: [490, 21, 44, 24, 0] }
  if (/high protein paneer/.test(n)) return { unit: 'g', grams: 100, per: [179, 25, 2.5, 7.5, 0] }
  if (/paneer/.test(n)) return { unit: 'g', grams: 100, per: [290, 18, 4, 22, 0] }
  if (/skyr/.test(n)) return { unit: 'g', grams: 100, per: [96, 11, 9.5, 1.5, 0] }
  if (/greek yogurt|turbo/.test(n)) return { unit: 'g', grams: 100, per: [75, 10, 4.5, 2, 0] }
  if (/buttermilk|chaas/.test(n)) return { unit: 'ml', grams: 200, per: [34, 1.8, 2.7, 1.7, 0] }
  if (/lassi/.test(n)) return { unit: 'ml', grams: 200, per: [70, 3.2, 10, 1.8, 0] }
  if (/(dahi|curd)/.test(n)) return { unit: 'katori', grams: 150, per: [62, 3.5, 4.7, 3.3, 0] }
  if (/protein milkshake/.test(n)) return { unit: 'ml', grams: 250, per: [88, 10, 7, 2, 0] }
  if (/high protein milk/.test(n)) return { unit: 'ml', grams: 250, per: [78, 14, 4.8, 0.5, 0] }
  if (/kool/.test(n)) return { unit: 'ml', grams: 200, per: [78, 3, 11, 2.5, 0] }
  if (/(double toned|low-fat|slim)/.test(n) && /milk/.test(n)) return { unit: 'ml', grams: 250, per: [47, 3.2, 4.9, 1.5, 0] }
  if (/full cream|buffalo/.test(n) && /milk/.test(n)) return { unit: 'ml', grams: 250, per: [87, 3.3, 5, 6, 0] }
  if (/skimmed/.test(n) && /milk/.test(n)) return { unit: 'ml', grams: 250, per: [35, 3.5, 5, 0.2, 0] }
  if (/milk/.test(n) && !/(soy|almond|oat|coconut|condensed)/.test(n)) return { unit: 'ml', grams: 250, per: [60, 3.1, 4.8, 3.2, 0] }

  // Chicken, Mutton & Seafood
  if (aisle === 'meat' || /(chicken momo|chicken nugget|chicken sausage)/.test(n)) {
    if (/(nugget|sausage|kebab|lollipop|tikka)/.test(n)) return { unit: 'g', grams: 100, per: [220, 17, 9, 13, 0.5], veg: false }
    if (/(breast)/.test(n)) return { unit: 'g', grams: 100, per: [165, 31, 0, 3.6, 0], veg: false }
    if (/(thigh|drumstick|tangdi|keema|curry cut|country chicken)/.test(n)) return { unit: 'g', grams: 100, per: [175, 22, 0, 9, 0], veg: false }
    if (/liver|gizzard|kaleji/.test(n)) return { unit: 'g', grams: 100, per: [135, 20, 1, 5, 0], veg: false }
    if (/(mutton|goat|nalli|chop)/.test(n)) return { unit: 'g', grams: 100, per: [210, 21, 0, 14, 0], veg: false }
    if (/(prawn|jhinga|shrimp)/.test(n)) return { unit: 'g', grams: 100, per: [99, 24, 0.2, 0.3, 0], veg: false }
    if (/(crab|kekda|squid)/.test(n)) return { unit: 'g', grams: 100, per: [97, 19, 0.5, 1.5, 0], veg: false }
    if (/(dried fish|bombil|sukat)/.test(n)) return { unit: 'g', grams: 30, per: [290, 58, 0, 5, 0], veg: false }
    return { unit: 'g', grams: 120, per: [140, 21, 0, 5.8, 0], veg: false }
  }

  // Protein, PB & Soya
  if (/(mass gainer)/.test(n)) return { unit: 'scoop', grams: 100, per: [380, 15, 75, 2, 1] }
  if (/(isolate|iso100)/.test(n)) return { unit: 'scoop', grams: 30, per: [375, 86, 3, 1.5, 0] }
  if (/(casein)/.test(n)) return { unit: 'scoop', grams: 33, per: [360, 74, 8, 2.5, 1] }
  if (/(whey|plant protein|vegan protein)/.test(n)) return { unit: 'scoop', grams: 33, per: [385, 75, 9, 5, 1.5] }
  if (/(peanut butter|almond butter|cashew butter)/.test(n)) return { unit: 'tbsp', grams: 16, per: [600, 30, 18, 46, 7] }
  if (/(soya chunk|soya mini|soya granule)/.test(n)) return { unit: 'g', grams: 50, per: [345, 52, 33, 0.5, 13] }
  if (/(tofu)/.test(n)) return { unit: 'g', grams: 100, per: [144, 15.8, 3, 8.7, 2.3] }
  if (/(tempeh)/.test(n)) return { unit: 'g', grams: 100, per: [193, 19, 9, 11, 6] }
  if (/(sattu)/.test(n)) return { unit: 'g', grams: 40, per: [375, 22.5, 58, 5.5, 10] }
  if (/(roasted chana|bhuna chana)/.test(n)) return { unit: 'g', grams: 40, per: [369, 20, 58, 5.8, 12] }

  // Breakfast, Oats & Bakery
  if (/high protein oats/.test(n)) return { unit: 'g', grams: 50, per: [375, 26, 55, 7.5, 9.5] }
  if (/masala oats/.test(n)) return { unit: 'g', grams: 40, per: [368, 10.5, 67, 6.2, 8] }
  if (/oats/.test(n)) return { unit: 'g', grams: 40, per: [389, 13.5, 66, 7, 10.6] }
  if (/high protein muesli/.test(n)) return { unit: 'g', grams: 50, per: [380, 24, 52, 8, 9] }
  if (/(muesli|granola)/.test(n)) return { unit: 'g', grams: 50, per: [400, 10, 68, 9, 8] }
  if (/(corn flakes|all-bran|ragi bites|chocos)/.test(n)) return { unit: 'g', grams: 30, per: [378, 8, 80, 2.5, 4] }
  if (/batter/.test(n)) return { unit: 'g', grams: 100, per: [148, 4.8, 29, 1, 2] }
  if (/parota|paratha/.test(n)) return { unit: 'piece', grams: 80, per: [300, 7, 42, 12, 4] }
  if (/chapati/.test(n)) return { unit: 'piece', grams: 40, per: [265, 8.5, 50, 3.5, 6] }
  if (/(pancake|chilla|dosa mix|idli|upma mix|poha mix)/.test(n)) return { unit: 'g', grams: 50, per: [350, 11, 66, 3.5, 6] }

  if (aisle === 'bakery') {
    if (/(rusk|toast|khari)/.test(n)) return { unit: 'piece', grams: 15, per: [410, 8, 72, 10, 3] }
    if (/(pav|bun|kulcha|pizza base|wrap)/.test(n)) return { unit: 'piece', grams: 50, per: [275, 8.5, 52, 3.5, 3] }
    if (/protein bread/.test(n)) return { unit: 'slice', grams: 32, per: [260, 16, 35, 5, 6] }
    return { unit: 'slice', grams: 30, per: [252, 9.8, 47, 2.5, 5.5] }
  }

  // Grains, Dals, Rice, Dry Fruits
  if (aisle === 'grains') return { unit: 'g', grams: 40, per: [345, 11.5, 70, 2.2, 9] }
  if (aisle === 'dals') return { unit: 'g', grams: 30, per: [340, 22, 58, 1.5, 12] }
  if (aisle === 'rice') {
    if (/(noodle|maggi|yippee)/.test(n)) return { unit: 'pack', grams: 70, per: [420, 9, 63, 14, 3] }
    if (/pasta|vermicelli|seviyan/.test(n)) return { unit: 'g', grams: 60, per: [355, 12, 72, 2, 5] }
    if (/murmura|kurmura|puffed/.test(n)) return { unit: 'g', grams: 30, per: [380, 7.5, 82, 1, 2] }
    return { unit: 'g', grams: 60, per: [355, 7.5, 78, 1, 2] }
  }
  if (aisle === 'dryfruits') {
    if (/makhana/.test(n)) return { unit: 'g', grams: 30, per: [347, 9.7, 76.9, 0.1, 14.5] }
    if (/(dates|khajoor|raisin|kishmish|munakka|fig|anjeer|apricot|khubani)/.test(n)) {
      return { unit: 'g', grams: 30, per: [290, 2.5, 73, 0.5, 7] }
    }
    if (/(chia|flax|alsi|sabja|basil seed)/.test(n)) return { unit: 'tbsp', grams: 12, per: [490, 17, 36, 33, 30] }
    return { unit: 'g', grams: 25, per: [585, 20, 20, 50, 9] }
  }

  // Fresh Produce & Fruits
  if (aisle === 'produce') {
    if (/(potato|aloo)/.test(n) && !/sweet/.test(n)) return { unit: 'g', grams: 100, per: [77, 2, 17, 0.1, 2.2] }
    if (/sweet potato|shakarkandi/.test(n)) return { unit: 'g', grams: 120, per: [86, 1.6, 20, 0.1, 3] }
    if (/(coconut|nariyal)/.test(n)) return { unit: 'g', grams: 30, per: [354, 3.3, 15, 33, 9] }
    if (/(green peas|matar)/.test(n)) return { unit: 'g', grams: 80, per: [81, 5.4, 14, 0.4, 5.1] }
    if (/sprouts/.test(n)) return { unit: 'katori', grams: 100, per: [82, 7.2, 13.5, 0.5, 3.8] }
    if (/(sweet corn|bhutta|baby corn)/.test(n)) return { unit: 'g', grams: 100, per: [86, 3.2, 19, 1.2, 2.7] }
    if (/(mushroom)/.test(n)) return { unit: 'g', grams: 100, per: [22, 3.1, 3.3, 0.3, 1] }
    return { unit: 'g', grams: 100, per: [32, 1.8, 6.2, 0.2, 2.6] }
  }
  if (aisle === 'fruits') {
    if (/banana|kela/.test(n)) return { unit: 'piece', grams: 110, per: [89, 1.1, 23, 0.3, 2.6] }
    if (/avocado/.test(n)) return { unit: 'g', grams: 80, per: [160, 2, 9, 15, 7] }
    if (/tender coconut/.test(n)) return { unit: 'ml', grams: 250, per: [19, 0.7, 3.7, 0.2, 1.1] }
    if (/mango|aam|sitafal|chikoo|sapota|grape|angoor/.test(n)) return { unit: 'g', grams: 100, per: [72, 0.8, 17, 0.3, 2] }
    return { unit: 'g', grams: 120, per: [50, 0.6, 12.5, 0.2, 2.5] }
  }

  // Spices, Oils, Condiments & Sweeteners
  if (aisle === 'spices' || aisle === 'other') {
    if (/salt|namak/.test(n)) return { unit: 'tsp', grams: 5, per: [0, 0, 0, 0, 0] }
    return { unit: 'tsp', grams: 4, per: [290, 10, 50, 8, 22] }
  }
  if (aisle === 'oils') {
    if (/vinegar|sirka/.test(n)) return { unit: 'tbsp', grams: 15, per: [21, 0, 1, 0, 0] }
    if (/spray/.test(n)) return { unit: 'serving', grams: 1, per: [884, 0, 0, 100, 0] }
    return { unit: 'tbsp', grams: 14, per: [884, 0, 0, 100, 0] }
  }
  if (aisle === 'condiments') {
    if (/mayo/.test(n)) return { unit: 'tbsp', grams: 15, per: [390, 1, 10, 38, 0] }
    if (/hummus|pesto/.test(n)) return { unit: 'tbsp', grams: 20, per: [230, 6, 12, 18, 4] }
    if (/papad/.test(n)) return { unit: 'piece', grams: 15, per: [340, 21, 55, 3, 14] }
    if (/pickle|achar/.test(n)) return { unit: 'tbsp', grams: 15, per: [180, 2, 12, 14, 3] }
    if (/coconut milk/.test(n)) return { unit: 'ml', grams: 60, per: [190, 2, 3, 19, 0] }
    return { unit: 'tbsp', grams: 15, per: [110, 1.5, 22, 1.5, 1] }
  }
  if (aisle === 'sweeteners') {
    if (/stevia|monk fruit/.test(n)) return { unit: 'tsp', grams: 2, per: [0, 0, 0, 0, 0] }
    if (/honey|shahad/.test(n)) return { unit: 'tbsp', grams: 20, per: [320, 0, 80, 0, 0] }
    if (/condensed milk|milkmaid/.test(n)) return { unit: 'tbsp', grams: 20, per: [325, 8, 55, 8, 0] }
    if (/cocoa/.test(n)) return { unit: 'tbsp', grams: 10, per: [228, 19.6, 58, 14, 33] }
    if (/baking powder|baking soda|yeast|vanilla/.test(n)) return { unit: 'tsp', grams: 4, per: [100, 0, 28, 0, 0] }
    return { unit: 'tbsp', grams: 15, per: [385, 0.5, 96, 0, 0] }
  }

  // Snacks, Beverages, Frozen & Regional
  if (aisle === 'snacks') {
    if (/protein bar/.test(n)) return { unit: 'piece', grams: 60, per: [380, 30, 38, 12, 10] }
    if (/protein wafer/.test(n)) return { unit: 'piece', grams: 40, per: [440, 25, 45, 18, 4] }
    if (/protein chip/.test(n)) return { unit: 'g', grams: 30, per: [420, 20, 56, 12, 6] }
    if (/dark chocolate/.test(n)) return { unit: 'g', grams: 25, per: [545, 7.5, 45, 38, 8] }
    if (/makhana/.test(n)) return { unit: 'g', grams: 30, per: [400, 9, 68, 10, 11] }
    if (/chikki|gajak/.test(n)) return { unit: 'g', grams: 30, per: [490, 12, 55, 24, 5] }
    if (/trail mix|date bite/.test(n)) return { unit: 'g', grams: 30, per: [470, 11, 48, 26, 7] }
    if (/khakhra/.test(n)) return { unit: 'piece', grams: 20, per: [430, 10, 62, 15, 7] }
    return { unit: 'g', grams: 30, per: [470, 8, 60, 22, 4] }
  }
  if (aisle === 'beverages') {
    if (/(tea|chai|kahwa|coffee|brew)/.test(n) && !/cold/.test(n)) return { unit: 'cup', grams: 150, per: [2, 0.1, 0.3, 0, 0] }
    if (/coconut water/.test(n)) return { unit: 'ml', grams: 200, per: [19, 0.7, 3.7, 0.2, 1] }
    if (/(soy milk|almond milk|oat milk)/.test(n)) return { unit: 'ml', grams: 250, per: [38, 2.5, 3, 1.8, 0.5] }
    if (/(sharbat|rooh afza|kokum)/.test(n)) return { unit: 'tbsp', grams: 20, per: [280, 0, 70, 0, 0] }
    return { unit: 'ml', grams: 200, per: [45, 0.5, 11, 0, 0] }
  }
  if (aisle === 'frozen') {
    if (/(peas|matar|sweet corn|mixed veg)/.test(n)) return { unit: 'g', grams: 80, per: [78, 4.5, 14, 0.4, 4] }
    if (/(momo)/.test(n)) return { unit: 'piece', grams: 30, per: [180, 7, 26, 5, 2] }
    if (/(french fries|tikki|nugget|smile)/.test(n)) return { unit: 'g', grams: 100, per: [240, 3.5, 32, 11, 3] }
    if (/(soup)/.test(n)) return { unit: 'cup', grams: 150, per: [45, 1.2, 8.5, 0.6, 1] }
    return { unit: 'g', grams: 150, per: [165, 5.5, 20, 7, 3.5] }
  }
  if (aisle === 'regional') {
    if (/(atta|flour|bhajani|rice|sabudana|podi)/.test(n)) return { unit: 'g', grams: 45, per: [345, 9.5, 72, 2, 7] }
    if (/(masala|panch phoron)/.test(n)) return { unit: 'tsp', grams: 5, per: [290, 10, 50, 9, 20] }
    if (/(kasundi|thecha)/.test(n)) return { unit: 'tbsp', grams: 15, per: [140, 3, 10, 10, 3] }
    return { unit: 'g', grams: 60, per: [295, 9, 55, 4.5, 6] }
  }

  return { unit: 'serving', grams: 100, per: [200, 6, 30, 6, 3] }
}

const CORE_TO_UNIFIED: UnifiedCatalogFood[] = INDIAN_FOODS_CATALOG.map((food) => ({
  ...food,
  unifiedCategory: food.category,
  estimated: false,
}))

const EXPANDED_VERIFIED_SOURCES: UnifiedCatalogFood[] = [
  ...CORE_TO_UNIFIED,
  ...EXPANDED_PROTEIN_FOODS,
  ...EXPANDED_INDIAN_DISHES,
  ...EXPANDED_STAPLES_PRODUCE,
  ...EXPANDED_REGIONAL_BRANDS,
]

const SEEN_VERIFIED_KEYS = new Set<string>()
const DEDUPED_VERIFIED: UnifiedCatalogFood[] = []
for (const food of EXPANDED_VERIFIED_SOURCES) {
  const key = normalizeKey(food.name)
  if (!key || SEEN_VERIFIED_KEYS.has(key)) continue
  SEEN_VERIFIED_KEYS.add(key)
  DEDUPED_VERIFIED.push(food)
}

const VERIFIED_NAMES = SEEN_VERIFIED_KEYS

const GROCERY_AS_FOODS: UnifiedCatalogFood[] = INDIAN_GROCERY_CATALOG
  .filter((item) => !NON_FOOD_RE.test(item.name))
  .filter((item) => !VERIFIED_NAMES.has(normalizeKey(item.name)))
  .map((item, idx) => {
    const { category, unifiedCategory } = mapGroceryCategory(item)
    const nutrition = inferNutrition(item)
    const veg = nutrition.veg ?? !NON_VEG_RE.test(item.name)
    const aliasTokens = [
      item.name.toLowerCase(),
      item.brand?.toLowerCase() ?? '',
      item.note?.toLowerCase() ?? '',
    ].filter(Boolean)
    return {
      id: `groc_${idx}_${normalizeKey(item.name).replace(/\s+/g, '_').slice(0, 32)}`,
      name: item.name,
      brand: item.brand,
      category,
      unifiedCategory,
      aliases: aliasTokens,
      unit: nutrition.unit,
      grams: nutrition.grams,
      per: nutrition.per,
      veg,
      priority: item.essential ? 72 : 52,
      note: item.note ? `Est. · ${item.note}` : 'Estimated typical values',
      estimated: true,
    }
  })

export const UNIFIED_FOOD_CATALOG: UnifiedCatalogFood[] = [...DEDUPED_VERIFIED, ...GROCERY_AS_FOODS]

const UNIFIED_INDEX = new Map<string, string>(
  UNIFIED_FOOD_CATALOG.map((food) => [
    food.id,
    [food.name, food.brand ?? '', food.variant ?? '', ...food.aliases]
      .join(' ')
      .toLowerCase()
      .replace(/[^a-z0-9\s]+/g, ' '),
  ]),
)

export function unifiedFoodToPortion(food: UnifiedCatalogFood, amount?: number): Portion {
  const portion = catalogFoodToPortion(food, amount)
  return food.estimated ? { ...portion, confidence: 'estimated' } : portion
}

export function getUnifiedCategoryCounts(): Map<UnifiedFoodCategory, number> {
  const counts = new Map<UnifiedFoodCategory, number>()
  for (const food of UNIFIED_FOOD_CATALOG) {
    counts.set(food.unifiedCategory, (counts.get(food.unifiedCategory) ?? 0) + 1)
  }
  return counts
}

/**
 * Searches the full 2,000+ Indian & global food/protein database (excluding non-food
 * utilities) with smart quantity stripping ("45gm nakpro protein" -> "nakpro protein"),
 * brand shorthands ("mb", "on", "twt", "smp", "milk solid"), and soft filler-word
 * matching so typed quantities never produce zero results.
 */
export function searchUnifiedFoodCatalog(
  query: string,
  options?: { category?: UnifiedFoodCategory | 'all'; vegOnly?: boolean; limit?: number },
): UnifiedCatalogFood[] {
  const parsed = parseSmartFoodQuery(query)
  const q = parsed.cleanQuery
  const allTokens = q.replace(/[^a-z0-9\s]+/g, ' ').split(/\s+/).filter(Boolean)
  const strongTokens = allTokens.filter((t) => !GENERIC_FILLER_TOKENS.has(t))
  const requiredTokens = strongTokens.length > 0 ? strongTokens : allTokens
  const bonusTokens = strongTokens.length > 0 ? allTokens.filter((t) => GENERIC_FILLER_TOKENS.has(t)) : []
  const vegOnly = options?.vegOnly ?? false
  const cat = options?.category ?? 'all'
  const limit = options?.limit ?? 80

  // Preserve exact searchCatalog ranking for core categories when browsing empty/simple queries
  const coreOnly =
    cat !== 'all' && FOOD_CATEGORY_META.some((c) => c.id === cat) && !allTokens.length
  if (coreOnly) {
    const core = searchCatalog(query, {
      category: cat as FoodCategory,
      vegOnly,
      limit,
    }).map((f) => ({ ...f, unifiedCategory: f.category as UnifiedFoodCategory, estimated: false }))
    const coreIds = new Set(core.map((c) => c.id))
    const extra = UNIFIED_FOOD_CATALOG.filter((food) => {
      if (vegOnly && !food.veg) return false
      if (food.unifiedCategory !== cat) return false
      if (coreIds.has(food.id)) return false
      return true
    })
    return [...core, ...extra].slice(0, limit)
  }

  return UNIFIED_FOOD_CATALOG.filter((food) => {
    if (vegOnly && !food.veg) return false
    if (cat !== 'all' && food.unifiedCategory !== cat) return false
    if (!requiredTokens.length) return true
    const hay = UNIFIED_INDEX.get(food.id) ?? ''
    return requiredTokens.every((tok) => tokenMatchesHaystack(tok, hay))
  })
    .map((food) => {
      const hay = UNIFIED_INDEX.get(food.id) ?? ''
      const lowerName = food.name.toLowerCase()
      let score = food.priority ?? 50
      // Prefer brand-verified macros over estimated grocery fallbacks
      if (!food.estimated) score += 20
      // Exact/prefix name match boost
      if (q && lowerName === q) score += 50
      else if (q && lowerName.startsWith(q)) score += 30
      else if (q && lowerName.includes(q)) score += 16
      // Bonus when strong tokens appear directly in the product name (not just aliases)
      for (const tok of requiredTokens) {
        if (lowerName.includes(tok)) score += 10
      }
      // Soft bonus when generic words like "protein" or "powder" also match
      for (const tok of bonusTokens) {
        if (tokenMatchesHaystack(tok, hay)) score += 14
        if (tok === 'protein' && food.category === 'protein') score += 16
      }
      // Float 100% Atta bread first when searching "bread"
      if (q.includes('bread') && food.category === 'bread' && lowerName.includes('atta')) {
        score += 40
      }
      return { food, score }
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.food)
}
