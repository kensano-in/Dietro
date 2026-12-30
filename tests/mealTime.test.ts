import { describe, expect, it } from 'vitest'
import {
  buildMealTimePrompt,
  formatGreeting,
  getMealTimeStatus,
  getOpenMealNow,
} from '../src/lib/mealTime.ts'

const at = (hour: number, minute = 0) => new Date(2026, 11, 30, hour, minute, 0, 0)
const TODAY = '2026-12-30'
const YESTERDAY = '2026-12-29'

describe('mealTime windows', () => {
  it('opens each meal only during its scheduled window', () => {
    expect(getMealTimeStatus('breakfast', TODAY, TODAY, at(8, 30))).toBe('open')
    expect(getMealTimeStatus('breakfast', TODAY, TODAY, at(13, 0))).toBe('passed')
    expect(getMealTimeStatus('breakfast', TODAY, TODAY, at(4, 30))).toBe('early')

    expect(getMealTimeStatus('lunch', TODAY, TODAY, at(11, 59))).toBe('early')
    expect(getMealTimeStatus('lunch', TODAY, TODAY, at(12, 0))).toBe('open')
    expect(getMealTimeStatus('lunch', TODAY, TODAY, at(16, 0))).toBe('passed')

    expect(getMealTimeStatus('snacks', TODAY, TODAY, at(10, 0))).toBe('early')
    expect(getMealTimeStatus('snacks', TODAY, TODAY, at(12, 30))).toBe('open')
    expect(getMealTimeStatus('snacks', TODAY, TODAY, at(16, 15))).toBe('open')
    expect(getMealTimeStatus('snacks', TODAY, TODAY, at(18, 0))).toBe('passed')

    expect(getMealTimeStatus('dinner', TODAY, TODAY, at(17, 59))).toBe('early')
    expect(getMealTimeStatus('dinner', TODAY, TODAY, at(18, 0))).toBe('open')
    expect(getMealTimeStatus('dinner', TODAY, TODAY, at(23, 59))).toBe('open')
    expect(getMealTimeStatus('dinner', TODAY, TODAY, at(0, 48))).toBe('passed')
  })

  it('always unlocks past days for backfilling', () => {
    expect(getMealTimeStatus('breakfast', YESTERDAY, TODAY, at(22, 0))).toBe('past_day')
    expect(getMealTimeStatus('dinner', YESTERDAY, TODAY, at(8, 0))).toBe('past_day')
  })

  it('returns the currently active meal or null late at night', () => {
    expect(getOpenMealNow(at(0, 48))).toBeNull()
    expect(getOpenMealNow(at(7, 15))).toBe('breakfast')
    expect(getOpenMealNow(at(13, 0))).toBe('lunch')
    expect(getOpenMealNow(at(16, 30))).toBe('snacks')
    expect(getOpenMealNow(at(20, 0))).toBe('dinner')
  })

  it('personalizes brother/pookie vibe and name in check-in prompts', () => {
    expect(formatGreeting({ sex: 'male' }, 0)).toBe('bruh')
    expect(formatGreeting({ sex: 'female' }, 2)).toBe('pookie')
    expect(formatGreeting({ sex: 'male', name: 'Arjun Sharma' }, 1)).toBe('Arjun, bro')
    expect(formatGreeting({ sex: 'female', name: 'Priya' }, 1)).toBe('Priya, cutie')

    const malePrompt = buildMealTimePrompt(
      'breakfast',
      'passed',
      'Breakfast',
      'Lunch',
      'lunch',
      { sex: 'male' },
      at(13, 0),
    )
    expect(malePrompt.headline).toMatch(/bruh|bro|brother/i)
    expect(malePrompt.question).toContain('forgot to add it')
    expect(malePrompt.switchLabel).toContain('Lunch')
    expect(malePrompt.healthTip.length).toBeGreaterThan(20)

    const femalePrompt = buildMealTimePrompt(
      'breakfast',
      'passed',
      'Breakfast',
      'Lunch',
      'lunch',
      { sex: 'female', name: 'Ananya' },
      at(13, 0),
    )
    expect(femalePrompt.headline).toContain('Ananya')
    expect(femalePrompt.headline).toMatch(/gurl|cutie|pookie/i)
  })
})
