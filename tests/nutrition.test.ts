import { describe, expect, it } from 'vitest'
import { fromItem, step, totals, withQty } from '../src/lib/nutrition.ts'
import { computeTargets } from '../src/lib/goals.ts'
import { addDays } from '../src/lib/date.ts'

const roti = fromItem({ name: 'Roti', quantity: 2, unit: 'roti', gramsEstimate: 80, calories: 220, proteinG: 6, carbsG: 40, fatG: 3, fiberG: 4, confidence: 'high' })

describe('portions', () => {
  it('scales from the base so repeated edits never drift', () => {
    let p = roti
    for (let i = 0; i < 20; i++) p = step(p, 1)
    for (let i = 0; i < 20; i++) p = step(p, -1)
    expect(totals(p).calories).toBeCloseTo(220)
  })
  it('keeps macros when toggling units', () => {
    const grams = { ...roti, showGrams: true }
    expect(totals(grams)).toEqual(totals(roti))
    expect(totals(withQty(grams, 40)).calories).toBeCloseTo(110)
  })
  it('ignores zero, negative and non-numeric quantities', () => {
    for (const bad of [0, -1, NaN]) expect(totals(withQty(roti, bad)).calories).toBeCloseTo(220)
  })
})

describe('goals', () => {
  const p = { age: 25, sex: 'male', heightCm: 175, weightKg: 70, activity: 'moderate', goal: 'maintain' } as const
  it('computes Mifflin–St Jeor TDEE and consistent macros', () => {
    const t = computeTargets(p)
    expect(t.calories).toBe(2590)
    expect(Math.abs(t.proteinG * 4 + t.carbsG * 4 + t.fatG * 9 - t.calories)).toBeLessThan(10)
  })
  it('applies no deficit when underweight', () => {
    expect(computeTargets({ ...p, weightKg: 50, goal: 'lose' })).toEqual(computeTargets({ ...p, weightKg: 50 }))
  })
})

it('moves across month and year boundaries', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
})
