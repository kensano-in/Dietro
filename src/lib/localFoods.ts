/**
 * Offline estimator for common foods. Values are approximate, per 100 g as eaten.
 * Matching is deliberately strict: an unknown dish is reported, never guessed.
 */
import { fromItem, type Portion } from './nutrition.ts'

type Per100 = [kcal: number, protein: number, carbs: number, fat: number, fiber: number]
interface Food { name: string; aliases: string[]; unit: string; grams: number; per: Per100; loose?: boolean }

const f = (name: string, aliases: string, unit: string, grams: number, per: Per100, loose = false): Food =>
  ({ name, aliases: [name.toLowerCase(), ...aliases.split('|').filter(Boolean)], unit, grams, per, loose })

/** `loose` foods can be measured in katori, bowl, plate, cup and so on. */
const FOODS: Food[] = [
  f('Boiled egg', 'egg|anda|boiled anda', 'piece', 50, [155, 12.6, 1.1, 10.6, 0]),
  f('Egg bhurji', 'anda bhurji|scrambled egg', 'serving', 70, [185, 11, 3, 14, 0.5], true),
  f('Omelette', 'egg omelette|omlet|omelet', 'piece', 65, [185, 11.5, 1.5, 14.5, 0]),
  f('Roti', 'chapati|phulka|chapathi|sukhi roti|tawa roti|sukha phulka', 'roti', 40, [265, 8.5, 50, 3.5, 6]),
  f('Paratha', 'plain paratha', 'paratha', 80, [300, 7, 42, 12, 5]),
  f('Aloo paratha', 'stuffed paratha', 'paratha', 130, [240, 5.5, 34, 9, 4]),
  f('Naan', 'butter naan', 'piece', 90, [310, 9, 50, 8, 2]),
  f('Puri', 'poori', 'piece', 25, [360, 7, 45, 17, 3]),
  f('Bread', 'bread slice|brown bread|toast', 'slice', 30, [260, 9, 49, 3.5, 3]),
  f('Cooked rice', 'rice|chawal|white rice|steamed rice', 'katori', 150, [130, 2.7, 28, 0.3, 0.4], true),
  f('Dal', 'toor dal|arhar dal|moong dal|yellow dal|dal tadka', 'katori', 150, [105, 5.5, 13, 3.5, 3], true),
  f('Rajma', 'rajma curry', 'katori', 150, [125, 6, 17, 4, 5], true),
  f('Chole', 'chana masala|chole curry', 'katori', 150, [150, 6.5, 19, 6, 5], true),
  f('Sambar', '', 'katori', 150, [65, 3, 9, 2, 2], true),
  f('Mixed vegetable sabzi', 'sabzi|sabji|vegetable curry|mix veg', 'katori', 150, [95, 2.5, 10, 5, 3], true),
  f('Paneer sabzi', 'paneer curry|paneer butter masala|matar paneer', 'katori', 150, [190, 8, 8, 14, 2], true),
  f('Paneer', 'cottage cheese', 'serving', 100, [290, 18, 4, 22, 0]),
  f('Chicken curry', '', 'katori', 150, [160, 14, 4, 10, 1], true),
  f('Chicken breast', 'grilled chicken|boiled chicken', 'serving', 100, [165, 31, 0, 3.6, 0]),
  f('Chicken biryani', 'biryani', 'plate', 300, [175, 9, 21, 6, 1], true),
  f('Poha', '', 'plate', 200, [150, 3, 25, 4.5, 1.5], true),
  f('Upma', '', 'bowl', 200, [140, 3.5, 20, 5, 2], true),
  f('Khichdi', '', 'bowl', 250, [120, 4, 19, 3, 2], true),
  f('Idli', '', 'piece', 40, [140, 4.5, 29, 0.5, 1.5]),
  f('Dosa', 'plain dosa', 'piece', 90, [200, 4.5, 32, 6, 1.5]),
  f('Curd', 'dahi|yogurt|yoghurt', 'katori', 150, [62, 3.5, 4.7, 3.3, 0], true),
  f('Milk', 'doodh', 'glass', 250, [62, 3.2, 4.8, 3.3, 0], true),
  f('Full-cream milk', 'full cream milk|full cream doodh', 'glass', 250, [87, 3.2, 5, 6, 0], true),
  f('Tea with milk and sugar', 'tea|chai', 'cup', 150, [50, 1.2, 7, 1.7, 0], true),
  f('Banana', 'kela', 'piece', 110, [89, 1.1, 23, 0.3, 2.6]),
  f('Apple', '', 'piece', 180, [52, 0.3, 14, 0.2, 2.4]),
  f('Oats (dry)', 'oats', 'serving', 40, [389, 17, 66, 7, 11]),
  f('Whey protein', 'whey|protein shake|protein powder', 'scoop', 32, [390, 75, 9, 5, 1]),
  f('Almonds', 'almond|badam', 'piece', 1.2, [580, 21, 22, 50, 12]),
  f('Peanut butter', '', 'tbsp', 16, [590, 25, 20, 50, 6]),
  f('Ghee', '', 'tsp', 5, [900, 0, 0, 100, 0]),
  f('Samosa', '', 'piece', 80, [300, 5, 32, 17, 2.5]),
  f('Soya chunks', 'nutrela soya chunks|nutrela|soya|soy chunks|meal maker', 'serving', 50, [345, 52, 33, 0.5, 13]),
  f('Boiled egg white', 'egg white|egg whites|safedi', 'piece', 33, [52, 10.9, 0.7, 0.2, 0]),
  f('Atta bread', '100% atta bread|whole wheat bread|zero maida bread', 'slice', 30, [248, 10.1, 46.5, 2.1, 6.4]),
  f('High protein oats', 'protein oats|yogabar oats|pintola oats', 'serving', 50, [375, 26, 55.2, 7.8, 9.8]),
  f('Greek yogurt', 'epigamia turbo|protein yogurt', 'serving', 150, [65, 12, 4, 0.1, 0], true),
  f('Skyr', 'milky mist skyr', 'serving', 100, [96, 11, 9.5, 1.5, 0], true),
  f('Sattu', 'chana sattu|roasted chana sattu', 'serving', 40, [375, 22.5, 58, 5.5, 10]),
  f('Roasted chana', 'bhuna chana|chana', 'serving', 40, [369, 20, 58, 5.8, 12]),
  f('Honey', 'shahad|dabur honey', 'tbsp', 20, [320, 0, 80, 0, 0]),
  f('Tofu', 'firm tofu|soy paneer|soya paneer', 'serving', 100, [144, 15.8, 3, 8.7, 2.3]),
  f('Makhana', 'fox nuts|roasted makhana', 'serving', 30, [347, 9.7, 76.9, 0.1, 14.5]),
  f('Besan chilla', 'chilla', 'piece', 80, [185, 9.5, 25, 5.2, 4.5]),
  f('Moong dal chilla', 'moong chilla|pesarattu', 'piece', 85, [162, 10.5, 23, 3, 4.8]),
  f('Moong sprouts', 'sprouts|ankurit moong', 'katori', 100, [82, 7.2, 13.5, 0.5, 3.8], true),
  f('Chaas', 'buttermilk|amul chaas|chhach', 'glass', 200, [34, 1.7, 2.7, 1.8, 0], true),
  f('Toned milk', 'amul taaza|taaza|low fat milk', 'glass', 250, [58, 3.1, 4.7, 3.0, 0], true),
  f('Lactose free milk', 'amul lactose free', 'glass', 250, [60, 3.0, 4.8, 3.1, 0], true),
  f('High protein paneer', 'amul high protein paneer|low fat paneer', 'serving', 100, [179, 25, 2.5, 7.5, 0]),
]

const WORDS: Record<string, number> = { a: 1, an: 1, one: 1, ek: 1, two: 2, do: 2, three: 3, teen: 3, four: 4, five: 5, six: 6, half: 0.5 }
const VESSELS: Record<string, number> = { katori: 150, bowl: 250, plate: 300, cup: 150, glass: 250, serving: 0, tbsp: 15, tsp: 5 }
const UNIT_ALIASES: Record<string, string> = {
  g: 'g', gm: 'g', gms: 'g', gram: 'g', grams: 'g', ml: 'ml', katori: 'katori', katoris: 'katori', bowl: 'bowl', bowls: 'bowl',
  plate: 'plate', plates: 'plate', cup: 'cup', cups: 'cup', glass: 'glass', glasses: 'glass', scoop: 'scoop', scoops: 'scoop',
  piece: 'piece', pieces: 'piece', pc: 'piece', pcs: 'piece', slice: 'slice', slices: 'slice', serving: 'serving', servings: 'serving',
  tbsp: 'tbsp', tsp: 'tsp',
}

const findFood = (name: string) => {
  const tries = [name, name.replace(/es$/, ''), name.replace(/s$/, '')]
  return FOODS.find((food) => tries.some((t) => food.aliases.includes(t)))
}

function parseOne(segment: string): Portion | null {
  const weight = /\((\d+(?:\.\d+)?)\s*(?:g|ml)\)/.exec(segment)
  const stated = weight ? Number(weight[1]) : 0
  const words = segment.replace(/\([^)]*\)/g, ' ').replace(/(\d)([a-z])/g, '$1 $2').split(/\s+/).filter(Boolean)
  let qty: number | null = null
  const first = words[0] ?? ''
  const fraction = /^(\d+)\/(\d+)$/.exec(first)
  if (fraction) qty = Number(fraction[1]) / Number(fraction[2])
  else if (/^\d+(\.\d+)?$/.test(first)) qty = Number(first)
  else if (first in WORDS) qty = WORDS[first]!
  if (qty !== null) words.shift()

  const unit = words.length > 1 ? UNIT_ALIASES[words[0]!] : undefined
  if (unit) words.shift()
  if (words[0] === 'of') words.shift()

  const label = words.join(' ')
  const food = findFood(label) ?? findFood(label.replace(/\b(medium|plain|fresh|full[- ]cream)\s+/g, ''))
  const amount = qty ?? 1
  if (!food || !(amount > 0) || amount > 5000) return null

  let u = food.unit
  let gramsEach = food.grams
  if (unit === 'g' || unit === 'ml') { u = unit; gramsEach = 1 }
  else if (unit && unit !== food.unit) {
    if (unit === 'piece' && ['roti', 'paratha', 'slice'].includes(food.unit)) u = food.unit
    else if (food.loose && unit in VESSELS) { u = unit; gramsEach = VESSELS[unit] || food.grams }
    else return null
  }
  const grams = stated && u !== 'g' && u !== 'ml' ? stated : gramsEach * amount
  const k = grams / 100
  const [kcal, p, c, fat, fiber] = food.per
  return fromItem({
    name: food.name, quantity: amount, unit: u, gramsEstimate: grams,
    calories: kcal * k, proteinG: p * k, carbsG: c * k, fatG: fat * k, fiberG: fiber * k, confidence: 'estimated',
  })
}

export function estimateLocally(text: string): { portions: Portion[]; missed: string[] } {
  const portions: Portion[] = []
  const missed: string[] = []
  for (const part of text.toLowerCase().split(/[,+\n;]|\band\b|\bwith\b/)) {
    const segment = part.trim().replace(/\.$/, '')
    if (!segment) continue
    const portion = parseOne(segment)
    if (portion) portions.push(portion)
    else missed.push(segment)
  }
  return { portions: portions.slice(0, 30), missed }
}
