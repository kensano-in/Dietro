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
