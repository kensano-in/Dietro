import { describe, expect, it } from 'vitest'
import {
  BUILTIN_EXERCISES,
  generatePersonalizedRoutines,
  type WorkoutProgram,
  type WorkoutSession,
} from '../src/lib/workoutData.ts'
import {
  computeExercisePRs,
  computeSessionTotals,
  computeStrengthLevel,
  countNewPRsInSession,
  displayToKg,
  estimateOneRepMax,
  getExerciseHistory,
  kgToDisplay,
} from '../src/lib/workoutMath.ts'

describe('workout math & PRs', () => {
  it('converts weights accurately between kg and lbs', () => {
    expect(kgToDisplay(100, 'kg')).toBe(100)
    expect(kgToDisplay(100, 'lbs')).toBeCloseTo(220.5, 1)
    expect(displayToKg(220.46, 'lbs')).toBeCloseTo(100, 1)
  })

  it('estimates 1RM and computes strength tiers', () => {
    expect(estimateOneRepMax(100, 1)).toBe(100)
    expect(estimateOneRepMax(100, 5)).toBeCloseTo(116.7, 1)
    expect(computeStrengthLevel(80, 70, [0.65, 1.0, 1.35, 1.65]).tier).toBe('Intermediate')
    expect(computeStrengthLevel(100, 70, [0.65, 1.0, 1.35, 1.65]).tier).toBe('Advanced')
    expect(computeStrengthLevel(0, 70).tier).toBe('None')
  })

  it('aggregates volume, PRs, and new PR detection across sessions', () => {
    const s1: WorkoutSession = {
      id: 's1',
      name: 'Push A',
      startedAt: 1000,
      endedAt: 4600_000,
      durationSec: 3600,
      totalVolumeKg: 1000,
      completedSets: 3,
      caloriesBurned: 300,
      exercises: [
        {
          id: 'e1',
          exerciseId: 'bench_press_barbell',
          restSec: 90,
          sets: [
            { id: '1', type: 'warmup', weightKg: 40, reps: 10, completed: true },
            { id: '2', type: 'normal', weightKg: 60, reps: 10, completed: true },
            { id: '3', type: 'normal', weightKg: 70, reps: 8, completed: true },
          ],
        },
      ],
    }

    const totals = computeSessionTotals(s1.exercises, 72, 3600)
    expect(totals.completedSets).toBe(3)
    expect(totals.totalVolumeKg).toBe(60 * 10 + 70 * 8)

    const hist = getExerciseHistory('bench_press_barbell', [s1])
    const prs = computeExercisePRs(hist)
    expect(prs.heaviestKg).toBe(70)

    const newPrs = countNewPRsInSession(
      [
        {
          id: 'e2',
          exerciseId: 'bench_press_barbell',
          restSec: 90,
          sets: [{ id: '4', type: 'normal', weightKg: 75, reps: 8, completed: true }],
        },
      ],
      [s1],
    )
    expect(newPrs).toBe(1)
  })
})

describe('personalized workout program generator', () => {
  it('generates equipment-appropriate routines for every requested frequency', () => {
    const base: WorkoutProgram = {
      weightUnit: 'kg',
      distanceUnit: 'km',
      measureUnit: 'cm',
      gender: 'male',
      birthDay: 15,
      birthMonth: 6,
      birthYear: 1998,
      weightKg: 72,
      heightCm: 175,
      goal: 'gain_strength',
      experience: 'intermediate',
      guided: true,
      daysPerWeek: 5,
      cardio: 'start',
      focus: 'core',
      length: 'medium',
      location: 'commercial_gym',
      equipment: ['none', 'barbell', 'dumbbell', 'machine', 'cable', 'plate'],
      createdAt: 1,
    }
    const routines = generatePersonalizedRoutines(base)
    expect(routines).toHaveLength(5)
    for (const r of routines) {
      expect(r.exercises.length).toBeGreaterThanOrEqual(5)
      const firstEx = BUILTIN_EXERCISES.find((e) => e.id === r.exercises[0]!.exerciseId)
      expect(firstEx?.cardio).toBe(true)
    }
    const homeRoutines = generatePersonalizedRoutines({
      ...base,
      daysPerWeek: 3,
      cardio: 'none',
      location: 'at_home',
      equipment: ['none', 'dumbbell'],
    })
    expect(homeRoutines).toHaveLength(3)
  })
})

describe('explore catalog & zero-AI smart coach', () => {
  it('resolves every single exercise ID in CATALOG_PROGRAMS and ROUTINE_CATEGORIES against ALL_BUILTIN_EXERCISES', async () => {
    const { ALL_BUILTIN_EXERCISES } = await import('../src/lib/workoutData.ts')
    const { CATALOG_PROGRAMS, ROUTINE_CATEGORIES } = await import('../src/lib/exploreCatalog.ts')
    const ids = new Set(ALL_BUILTIN_EXERCISES.map((e) => e.id))
    const missing: string[] = []
    for (const p of CATALOG_PROGRAMS) {
      for (const r of p.routines) {
        for (const ex of r.exercises) {
          if (!ids.has(ex.id)) missing.push(`prog:${p.id}:${ex.id}`)
        }
      }
    }
    for (const c of ROUTINE_CATEGORIES) {
      for (const r of c.routines) {
        for (const ex of r.exercises) {
          if (!ids.has(ex.id)) missing.push(`cat:${c.id}:${ex.id}`)
        }
      }
    }
    expect(missing).toEqual([])
  })

  it('computes recovery, double progression, plate loading, warm-up ramps, and CSV export accurately', async () => {
    const { findExercise } = await import('../src/lib/workoutData.ts')
    const {
      computeMuscleRecovery,
      computePlateBreakdown,
      computeWarmupSets,
      getProgressionHint,
      getSmartSubstitutes,
      sessionsToCsv,
    } = await import('../src/lib/smartCoach.ts')

    const now = 1_700_000_000_000
    const recentSession: WorkoutSession = {
      id: 'recent_1',
      name: 'Push Day',
      startedAt: now - 4 * 3_600_000,
      endedAt: now - 3 * 3_600_000,
      durationSec: 3600,
      totalVolumeKg: 2400,
      completedSets: 4,
      caloriesBurned: 300,
      exercises: [
        {
          id: 'we1',
          exerciseId: 'bench_press_barbell',
          restSec: 120,
          repRange: '8-10 reps',
          sets: [
            { id: 'a', type: 'normal', weightKg: 60, reps: 10, rpe: 8, completed: true },
            { id: 'b', type: 'normal', weightKg: 60, reps: 10, rpe: 8, completed: true },
            { id: 'c', type: 'normal', weightKg: 60, reps: 10, rpe: 8.5, completed: true },
            { id: 'd', type: 'normal', weightKg: 60, reps: 10, rpe: 8.5, completed: true },
          ],
        },
      ],
    }

    const recovery = computeMuscleRecovery([recentSession], [], now)
    const chest = recovery.find((r) => r.muscle === 'chest')
    const quads = recovery.find((r) => r.muscle === 'quadriceps')
    expect(chest!.recoveryPct).toBeLessThan(60)
    expect(quads!.recoveryPct).toBe(100)

    const bench = findExercise('bench_press_barbell')!
    const hint = getProgressionHint(bench, [recentSession], 'kg', '8-10 reps')
    expect(hint?.kind).toBe('increase_weight')
    expect(hint?.suggestedWeightKg).toBe(62.5)

    const swaps = getSmartSubstitutes(bench, [], ['dumbbell', 'machine'], 4)
    expect(swaps.length).toBe(4)
    expect(swaps.every((s) => s.primaryMuscle === 'chest' && s.id !== bench.id)).toBe(true)

    const plates = computePlateBreakdown(100, 20, 'kg')
    expect(plates.achievedTotal).toBe(100)
    expect(plates.platesPerSide.map((p) => `${p.count}x${p.weight}`)).toEqual(['1x25', '1x15'])

    const warmups = computeWarmupSets(100, 20, 'kg')
    expect(warmups.length).toBe(4)
    expect(warmups[0]!.weightDisplay).toBe(20)

    const csv = sessionsToCsv([recentSession], 'kg')
    expect(csv).toContain('Bench Press (Barbell)')
    expect(csv.split('\n').length).toBe(5)
  })
})

