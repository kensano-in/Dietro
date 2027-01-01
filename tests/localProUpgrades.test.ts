import { describe, expect, it } from 'vitest'
import { BackupSchema } from '../src/lib/db.ts'
import { summarizeDayTraining } from '../src/lib/recoverySync.ts'
import { evaluateAdaptiveCheckIn } from '../src/lib/adaptiveCalories.ts'
import {
  buildSmartGroceryItems,
  detectAisle,
  formatGroceryShareText,
  type GroceryItem,
} from '../src/lib/groceryList.ts'
import { dateKey, parseKey } from '../src/lib/date.ts'
import type { Profile, Targets } from '../src/lib/goals.ts'
import type { WorkoutSession } from '../src/lib/workoutData.ts'

const baseBackup = {
  app: 'thali' as const,
  version: 1 as const,
  exportedAt: '2026-12-30T00:00:00.000Z',
  entries: [],
  foods: [],
  water: [],
  weights: [],
  dayGoals: [],
  settings: {
    profile: { age: 26, sex: 'male' as const, heightCm: 175, weightKg: 72, activity: 'moderate' as const, goal: 'lose' as const },
    targets: { calories: 2200, proteinG: 140, carbsG: 230, fatG: 70, waterMl: 3000 },
    ai: { provider: 'gemini' as const, textModel: '', visionModel: '' },
  },
}

function makeDays(today: string, count: number, kcal: number) {
  const base = parseKey(today).getTime()
  return Array.from({ length: count }, (_, i) => ({
    date: dateKey(new Date(base - (i + 1) * 86_400_000)),
    kcal,
  }))
}

describe('complete backup & restore schema', () => {
  it('accepts full workout tables and local pro preference keys', () => {
    const workoutRoutines = [{
      id: 'r1',
      name: 'Push Day',
      subtitle: 'Chest & Shoulders',
      folder: 'PPL',
      source: 'user' as const,
      createdAt: 1000,
      updatedAt: 2000,
      exercises: [{
        id: 'e1',
        exerciseId: 'bench_press',
        restSec: 120,
        repRange: '6-8',
        sets: [{ id: 's1', type: 'normal' as const, weightKg: 80, reps: 8, rpe: 8, completed: true }],
      }],
    }]
    const workoutSessions = [{
      id: 'ws1',
      name: 'Push Day',
      routineId: 'r1',
      startedAt: 10_000,
      endedAt: 10_000 + 3600_000,
      durationSec: 3600,
      totalVolumeKg: 4800,
      completedSets: 12,
      caloriesBurned: 320,
      prCount: 2,
      exercises: workoutRoutines[0]!.exercises,
    }]
    const customExercises = [{
      id: 'ce1',
      name: 'Weighted Dips',
      primaryMuscle: 'chest' as const,
      secondaryMuscles: ['triceps' as const, 'shoulders' as const],
      equipment: 'other' as const,
      instructions: ['Lower under control', 'Press up smoothly'],
      tip: 'Keep shoulders packed',
      custom: true,
    }]
    const exerciseNotes = [{ exerciseId: 'bench_press', text: 'Pinch shoulder blades', updatedAt: 3000 }]
    const prefs = {
      dietro_food_habits: '{"entries":[]}',
      dietro_grocery_list: '[]',
      dietro_adaptive_last: '2026-12-28',
      dietro_workout_burn_enabled: '1',
      dietro_coach_quota: '{"date":"2026-12-30","count":2}',
      dietro_coach_cache: '{}',
      fastHistory: '[]',
    }

    const parsed = BackupSchema.parse({
      ...baseBackup,
      workoutRoutines,
      workoutSessions,
      customExercises,
      exerciseNotes,
      prefs,
    })

    expect(parsed.workoutRoutines).toEqual(workoutRoutines)
    expect(parsed.workoutSessions).toEqual(workoutSessions)
    expect(parsed.customExercises).toEqual(customExercises)
    expect(parsed.exerciseNotes).toEqual(exerciseNotes)
    expect(parsed.prefs).toEqual(prefs)
  })

  it('remains compatible with minimal v1 backups missing workout fields', () => {
    const parsed = BackupSchema.parse(baseBackup)
    expect(parsed.workoutRoutines).toBeUndefined()
    expect(parsed.workoutSessions).toBeUndefined()
    expect(parsed.customExercises).toBeUndefined()
    expect(parsed.exerciseNotes).toBeUndefined()
  })
})

describe('workout recovery sync', () => {
  const sampleSession = (id: string, name: string, dateStr: string, durationSec: number, caloriesBurned: number, sets: number, prCount = 0): WorkoutSession => ({
    id,
    name,
    startedAt: parseKey(dateStr).getTime() + 8 * 3600_000,
    endedAt: parseKey(dateStr).getTime() + 8 * 3600_000 + durationSec * 1000,
    durationSec,
    totalVolumeKg: 3500,
    completedSets: sets,
    caloriesBurned,
    prCount,
    exercises: [],
  })

  it('returns null when no workout matches targetDate', () => {
    const sessions = [sampleSession('1', 'Push', '2026-12-28', 2400, 220, 10)]
    expect(summarizeDayTraining(sessions, '2026-12-30')).toBeNull()
  })

  it('aggregates multiple sessions on the same day and detects heavy leg day tip', () => {
    const sessions = [
      sampleSession('1', 'Leg Day', '2026-12-30', 2700, 310, 12, 1),
      sampleSession('2', 'Core Finisher', '2026-12-30', 900, 70, 4, 0),
    ]
    const summary = summarizeDayTraining(sessions, '2026-12-30')
    expect(summary).not.toBeNull()
    expect(summary!.count).toBe(2)
    expect(summary!.durationMin).toBe(60)
    expect(summary!.sets).toBe(16)
    expect(summary!.caloriesBurned).toBe(380)
    expect(summary!.prCount).toBe(1)
    expect(summary!.summaryLine).toContain('Leg Day + Core Finisher')
    expect(summary!.coachingTip.toLowerCase()).toContain('lower-body')
  })

  it('gives hydration-focused tip for cardio sessions', () => {
    const sessions = [sampleSession('3', 'Evening Cardio Run', '2026-12-30', 1800, 260, 1)]
    const summary = summarizeDayTraining(sessions, '2026-12-30')
    expect(summary!.coachingTip.toLowerCase()).toContain('rehydrate')
  })
})

describe('weekly adaptive calorie check-in', () => {
  const today = '2026-12-30'
  const maleProfile: Profile = { age: 26, sex: 'male', heightCm: 175, weightKg: 75, activity: 'moderate', goal: 'lose' }
  const femaleProfile: Profile = { age: 26, sex: 'female', heightCm: 162, weightKg: 58, activity: 'moderate', goal: 'lose' }

  it('reports not ready when there are fewer than 14 logged days or 4 weigh-ins', () => {
    const res = evaluateAdaptiveCheckIn({
      days: makeDays(today, 10, 2100),
      weights: [
        { date: '2026-12-10', kg: 75 },
        { date: '2026-12-29', kg: 74.8 },
      ],
      profile: maleProfile,
      targets: { calories: 2000, proteinG: 140, carbsG: 200, fatG: 65, waterMl: 3000 },
      today,
    })
    expect(res.ready).toBe(false)
    expect(res.due).toBe(false)
    expect(res.recommendedCalories).toBeNull()
    expect(res.reason).toContain('logged days')
    expect(res.reason).toContain('weigh-ins')
  })

  it('caps weekly adjustment at ±150 kcal', () => {
    const days = makeDays(today, 20, 2000)
    // Stable weight around 75kg => estimated maintenance ~2000 kcal, ideal lose target ~1600 kcal
    // From current 2500 kcal, raw delta is -900, must be capped at -150 => 2350 kcal
    const weights = [
      { date: '2026-12-05', kg: 75 },
      { date: '2026-12-12', kg: 75 },
      { date: '2026-12-19', kg: 75 },
      { date: '2026-12-28', kg: 75 },
    ]
    const targets: Targets = { calories: 2500, proteinG: 150, carbsG: 290, fatG: 75, waterMl: 3000 }
    const res = evaluateAdaptiveCheckIn({ days, weights, profile: maleProfile, targets, today })
    expect(res.ready).toBe(true)
    expect(res.deltaKcal).toBe(-150)
    expect(res.recommendedCalories).toBe(2350)
  })

  it('respects sex-specific safety floors for male (1500) and female (1200)', () => {
    const days = makeDays(today, 20, 1500)
    const weights = [
      { date: '2026-12-05', kg: 60 },
      { date: '2026-12-12', kg: 60 },
      { date: '2026-12-19', kg: 60 },
      { date: '2026-12-28', kg: 60 },
    ]
    const maleRes = evaluateAdaptiveCheckIn({
      days,
      weights,
      profile: maleProfile,
      targets: { calories: 1500, proteinG: 120, carbsG: 140, fatG: 50, waterMl: 3000 },
      today,
    })
    expect(maleRes.recommendedCalories).toBeGreaterThanOrEqual(1500)

    const femaleDays = makeDays(today, 20, 1200)
    const femaleRes = evaluateAdaptiveCheckIn({
      days: femaleDays,
      weights,
      profile: femaleProfile,
      targets: { calories: 1200, proteinG: 95, carbsG: 110, fatG: 40, waterMl: 2500 },
      today,
    })
    expect(femaleRes.recommendedCalories).toBeGreaterThanOrEqual(1200)
  })

  it('never pushes below maintenance when BMI < 18.5 even if goal is lose', () => {
    const underweight: Profile = { age: 22, sex: 'male', heightCm: 180, weightKg: 56, activity: 'moderate', goal: 'lose' }
    const days = makeDays(today, 20, 2200)
    const weights = [
      { date: '2026-12-05', kg: 56 },
      { date: '2026-12-12', kg: 56 },
      { date: '2026-12-19', kg: 56 },
      { date: '2026-12-28', kg: 56 },
    ]
    const res = evaluateAdaptiveCheckIn({
      days,
      weights,
      profile: underweight,
      targets: { calories: 2200, proteinG: 110, carbsG: 290, fatG: 65, waterMl: 2500 },
      today,
    })
    expect(res.ready).toBe(true)
    expect(res.recommendedCalories).toBeGreaterThanOrEqual(2200)
  })
})

describe('smart Indian grocery list', () => {
  it('classifies common Indian foods into the right aisles', () => {
    expect(detectAisle('Amul Taaza Toned Milk')).toBe('dairy')
    expect(detectAisle('Low-fat Paneer')).toBe('dairy')
    expect(detectAisle('Boiled Eggs')).toBe('dairy')
    expect(detectAisle('Whey Protein Isolate')).toBe('protein')
    expect(detectAisle('Soya Chunks')).toBe('protein')
    expect(detectAisle('Peanut Butter Unsweetened')).toBe('protein')
    expect(detectAisle('Whole Wheat Atta Bread')).toBe('grains')
    expect(detectAisle('Rolled Oats')).toBe('grains')
    expect(detectAisle('Moong Dal')).toBe('grains')
    expect(detectAisle('Banana')).toBe('produce')
    expect(detectAisle('Sprouts')).toBe('produce')
    expect(detectAisle('Rock Salt')).toBe('other')
  })

  it('deduplicates, preserves checked/custom items, and formats share text', () => {
    const existing: GroceryItem[] = [
      { id: 'c1', name: 'Amul Toned Milk', aisle: 'dairy', checked: true, source: 'usual' },
      { id: 'c2', name: 'Green Tea', aisle: 'other', checked: false, source: 'custom' },
    ]
    const merged = buildSmartGroceryItems(existing, {
      usualNames: ['amul toned milk', 'atta bread', 'soya chunks'],
      templateNames: ['Rolled oats', 'Banana', 'Soya Chunks'],
    })

    expect(merged).toHaveLength(6)
    expect(merged.find((i) => i.name === 'Amul Toned Milk')?.checked).toBe(true)
    expect(merged.find((i) => i.name === 'Green Tea')?.source).toBe('custom')
    expect(merged.at(-1)?.checked).toBe(true)

    const text = formatGroceryShareText(merged)
    expect(text).toContain('Dietro Grocery List')
    expect(text).toContain('• Atta Bread')
    expect(text).toContain('• Soya Chunks')
    expect(text).toContain('• Green Tea')
    expect(text).not.toContain('Amul Toned Milk') // checked items excluded
  })

  it('includes a complete 20-category Indian branded grocery catalog with zero beef or pork', async () => {
    const { addCatalogItems, GROCERY_AISLES } = await import('../src/lib/groceryList.ts')
    const { getEssentialIndianGroceries, INDIAN_GROCERY_CATALOG } = await import('../src/lib/indianGroceryCatalog.ts')

    expect(GROCERY_AISLES.length).toBe(20)
    expect(INDIAN_GROCERY_CATALOG.length).toBeGreaterThanOrEqual(400)
    expect(getEssentialIndianGroceries().length).toBeGreaterThanOrEqual(25)
    expect(detectAisle('Turmeric Powder')).toBe('spices')
    expect(detectAisle('Garam Masala')).toBe('spices')
    expect(detectAisle('Mustard Oil')).toBe('oils')
    expect(detectAisle('Chicken Breast')).toBe('meat')
    expect(detectAisle('Ladi Pav')).toBe('bakery')
    expect(detectAisle('Rajma')).toBe('dals')
    expect(detectAisle('India Gate Basmati Rice')).toBe('rice')
    expect(detectAisle('Almonds Badam')).toBe('dryfruits')
    expect(detectAisle('Mango')).toBe('fruits')
    expect(detectAisle('Mango Pickle Achar')).toBe('condiments')
    expect(detectAisle('Jaggery Gur')).toBe('sweeteners')
    expect(detectAisle('Tata Tea Gold')).toBe('beverages')
    expect(detectAisle('Frozen Veg Momos')).toBe('frozen')
    expect(detectAisle('Kuttu Atta')).toBe('regional')

    // Every category must be populated
    const coveredAisles = new Set(INDIAN_GROCERY_CATALOG.map((i) => i.aisle))
    for (const aisle of GROCERY_AISLES) {
      expect(coveredAisles.has(aisle.id)).toBe(true)
    }

    // Strictly zero beef, pork, pig, bacon, ham, or lard
    const excluded = /\b(beef|veal|pork|pig|bacon|ham|lard|prosciutto|pepperoni|chorizo)\b/i
    for (const item of INDIAN_GROCERY_CATALOG) {
      expect(excluded.test(`${item.name} ${item.note ?? ''}`)).toBe(false)
    }

    const brands = new Set(INDIAN_GROCERY_CATALOG.map((i) => i.brand).filter(Boolean))
    for (const required of ['Amul', 'Pintola', 'Yogabar', 'MuscleBlaze', 'MyFitness', 'Alpino', 'The Whole Truth', 'Harvest Gold', 'The Health Factory', 'Britannia', 'Tata Sampann', 'Aashirvaad', 'Fortune', 'Everest', 'MDH']) {
      expect(brands.has(required)).toBe(true)
    }

    const firstPass = addCatalogItems([], getEssentialIndianGroceries())
    const secondPass = addCatalogItems(firstPass, INDIAN_GROCERY_CATALOG)
    expect(secondPass.length).toBe(INDIAN_GROCERY_CATALOG.length)
  })
})
