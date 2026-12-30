import { beforeEach, describe, expect, it } from 'vitest'
import {
  buildCompactCoachPrompt,
  tryLocalCoachReply,
} from '../src/lib/coachEngine.ts'
import {
  getHabitScore,
  getPreferredMilkBrand,
  getTopFrequentNames,
  isUsualFood,
  recordFoodPick,
} from '../src/lib/foodHabits.ts'
import {
  getVariantsForGroup,
  INDIAN_FOODS_CATALOG,
  MILK_BRAND_LIST,
  searchCatalog,
} from '../src/lib/indianFoodsCatalog.ts'

const REQUIRED_MILK_BRANDS = [
  // National
  'Amul',
  'Mother Dairy',
  'Nestlé a+',
  'Britannia',
  'Dabur',
  'Goodlife',
  // D2C
  'Country Delight',
  'Akshayakalpa',
  'Pride of Cows',
  'Provilac',
  'Humpy Farms',
  "Sid's Farm",
  'Mr. Milk',
  'Whyte Farms',
  // East India
  'Metro Dairy',
  'Banglar Dairy',
  'Red Cow Dairy',
  'Thacker Dairy',
  'Sudha',
  'Omfed',
  'Purabi',
  'Medha',
  // South India
  'Nandini',
  'Aavin',
  'Milma',
  'Arokya',
  'Dodla Dairy',
  'Heritage Foods',
  'Tirumala',
  'Jersey',
  'Milky Mist',
  'Vijaya',
  // North & West India
  'Verka',
  'Vita',
  'Saras',
  'Parag',
  'Gokul',
  'Gowardhan',
  'Chitale Bandhu',
  'Paras',
  'Ananda',
  'Madhusudan',
  'Gyan',
  'Sanchi',
  'Sumul',
  'Dudhsagar',
  'Mahanand',
  'Warana',
  'Katraj',
]

function makeMemoryStorage(): Storage {
  const data = new Map<string, string>()
  return {
    get length() { return data.size },
    clear() { data.clear() },
    getItem(k: string) { return data.get(k) ?? null },
    key(i: number) { return [...data.keys()][i] ?? null },
    removeItem(k: string) { data.delete(k) },
    setItem(k: string, v: string) { data.set(k, v) },
  }
}

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: makeMemoryStorage(),
    configurable: true,
  })
})

describe('Indian foods & dairy catalog', () => {
  it('includes every requested national, D2C, and regional milk brand', () => {
    const joined = MILK_BRAND_LIST.join(' | ').toLowerCase()
    for (const brand of REQUIRED_MILK_BRANDS) {
      expect(joined, `Missing brand: ${brand}`).toContain(brand.toLowerCase())
    }
  })

  it('supports Red Cow alias "recow" and Amul pack variants', () => {
    const recow = searchCatalog('recow')
    expect(recow.length).toBeGreaterThanOrEqual(1)
    expect(recow[0]?.brand).toBe('Red Cow Dairy')

    const amulVariants = getVariantsForGroup('milk_amul')
    const labels = amulVariants.map((v) => v.variant?.toLowerCase() ?? '')
    expect(labels.some((l) => l.includes('full cream'))).toBe(true)
    expect(labels.some((l) => l.includes('toned'))).toBe(true)
    expect(labels.some((l) => l.includes('low fat'))).toBe(true)
    expect(labels.some((l) => l.includes('lactose free'))).toBe(true)

    const lactoseFree = searchCatalog('amul lactose free')
    expect(lactoseFree[0]?.name).toContain('Lactose Free')
  })

  it('always ranks 100% Atta bread before White bread when searching "bread"', () => {
    const results = searchCatalog('bread')
    expect(results.length).toBeGreaterThan(2)
    expect(results[0]?.name.toLowerCase()).toContain('atta')
    const whiteIdx = results.findIndex((r) => r.id === 'bread_white')
    expect(whiteIdx).toBeGreaterThan(0)
  })

  it('includes protein oats, soya chunks, paneer, peanut butter, honey, curd/skyr, and whey', () => {
    expect(searchCatalog('protein oats').length).toBeGreaterThanOrEqual(3)
    expect(searchCatalog('nutrela soya').length).toBeGreaterThanOrEqual(1)
    expect(searchCatalog('amul high protein paneer')[0]?.per[1]).toBe(25)
    expect(searchCatalog('pintola').length).toBeGreaterThanOrEqual(2)
    expect(searchCatalog('dabur honey').length).toBeGreaterThanOrEqual(1)
    expect(searchCatalog('epigamia turbo').length).toBeGreaterThanOrEqual(1)
    expect(searchCatalog('milky mist skyr').length).toBeGreaterThanOrEqual(1)
    expect(searchCatalog('nakpro').length).toBeGreaterThanOrEqual(1)
    expect(INDIAN_FOODS_CATALOG.length).toBeGreaterThan(150)
  })
})

describe('food habit tracker', () => {
  it('learns frequent foods and preferred milk brand locally', () => {
    recordFoodPick({ name: 'Red Cow Dairy Toned Milk' }, 'breakfast', 'Red Cow Dairy')
    recordFoodPick({ name: 'Red Cow Dairy Toned Milk' }, 'breakfast', 'Red Cow Dairy')
    recordFoodPick({ name: 'Amul High Protein Paneer' }, 'dinner', 'Amul')

    expect(isUsualFood('Red Cow Dairy Toned Milk')).toBe(true)
    expect(isUsualFood('Amul High Protein Paneer')).toBe(false)
    expect(getPreferredMilkBrand(MILK_BRAND_LIST)).toBe('Red Cow Dairy')
    expect(getHabitScore('Red Cow Dairy Toned Milk', 'Red Cow Dairy', 'breakfast')).toBeGreaterThan(
      getHabitScore('Amul Toned (Taaza) Milk', 'Amul', 'breakfast'),
    )
    expect(getTopFrequentNames(2)[0]).toBe('red cow dairy toned milk')
  })
})

describe('zero-token smart coach engine', () => {
  it('answers bread, milk, and dinner questions locally with 0 tokens and no leaked instructions', () => {
    const breadReply = tryLocalCoachReply({
      question: 'What bread should I eat?',
      kcalLeft: 1200,
      proteinLeft: 90,
      vegOnly: true,
      lang: 'English',
      mealSlot: 'breakfast',
      usuals: [],
      eatenShort: '',
    })
    expect(breadReply?.source).toBe('smart')
    expect(breadReply?.answer.toLowerCase()).toContain('atta')
    expect(breadReply?.answer.toLowerCase()).not.toContain('push vegetarian swaps')

    recordFoodPick({ name: 'Country Delight Fresh Cow Milk' }, 'breakfast', 'Country Delight')
    const milkReply = tryLocalCoachReply({
      question: 'Which milk is best for me?',
      kcalLeft: 1500,
      proteinLeft: 80,
      vegOnly: true,
      lang: 'Hinglish',
      mealSlot: 'breakfast',
      usuals: [],
      eatenShort: '',
    })
    expect(milkReply?.source).toBe('smart')
    expect(milkReply?.answer).toContain('Country Delight')
    expect(milkReply?.answer).toContain('Toned')

    const nonVegReply = tryLocalCoachReply({
      question: 'High-protein dinner?',
      kcalLeft: 900,
      proteinLeft: 60,
      vegOnly: false,
      lang: 'Auto',
      mealSlot: 'dinner',
      usuals: [],
      eatenShort: '',
    })
    expect(nonVegReply?.meal.toLowerCase()).toContain('chicken')

    const vegReply = tryLocalCoachReply({
      question: 'High-protein dinner?',
      kcalLeft: 900,
      proteinLeft: 60,
      vegOnly: true,
      lang: 'Hindi',
      mealSlot: 'dinner',
      usuals: [],
      eatenShort: '',
    })
    expect(vegReply?.meal.toLowerCase()).not.toContain('chicken')
    expect(vegReply?.answer).toMatch(/[\u0900-\u097F]/)
  })

  it('builds a compact LLM prompt under 220 characters for typical inputs', () => {
    const prompt = buildCompactCoachPrompt({
      question: 'Give me a post-workout smoothie under 350 kcal',
      kcalLeft: 1850,
      proteinLeft: 92,
      vegOnly: true,
      lang: 'English',
      mealSlot: 'snacks',
      usuals: ['Amul Toned', 'Yogabar Oats'],
      eatenShort: '2 boiled eggs, poha',
    })
    expect(prompt.length).toBeLessThan(220)
    expect(prompt).not.toContain('do not push vegetarian swaps')
  })
})
