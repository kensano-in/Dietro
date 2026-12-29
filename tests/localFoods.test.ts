import { describe, expect, it } from 'vitest'
import { estimateLocally } from '../src/lib/localFoods.ts'
import { totals } from '../src/lib/nutrition.ts'

describe('offline estimate', () => {
  it('reads the phrase from the screen recording', () => {
    const r = estimateLocally('2 boiled eggs, 1 egg bhurji')
    expect(r.missed).toEqual([])
    expect(r.portions.map((p) => [p.name, p.servings])).toEqual([['Boiled egg', 2], ['Egg bhurji', 1]])
    expect(totals(r.portions[0]!).calories).toBeCloseTo(155)
  })
  it('handles Indian units, grams and words', () => {
    const r = estimateLocally('two roti and 1 bowl dal, 100g paneer, half plate poha')
    expect(r.missed).toEqual([])
    expect(totals(r.portions[1]!).calories).toBeCloseTo(262.5)
    expect(totals(r.portions[2]!).proteinG).toBeCloseTo(18)
  })
  it('never guesses unknown dishes or odd units', () => {
    expect(estimateLocally('egg fried rice, 1 bowl banana, -2 roti').portions).toEqual([])
  })
})
