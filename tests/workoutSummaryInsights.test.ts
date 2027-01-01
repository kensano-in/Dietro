import { describe, expect, it } from 'vitest'
import type { WorkoutSession } from '../src/lib/workoutData.ts'
import { buildSessionSummaryInsights } from '../src/lib/workoutSummaryInsights.ts'

function makeSession(overrides: Partial<WorkoutSession>): WorkoutSession {
  return {
    id: 'ws_default',
    name: 'Leg Day',
    startedAt: 1_700_000_000_000,
    endedAt: 1_700_003_600_000,
    durationSec: 3600,
    totalVolumeKg: 0,
    completedSets: 0,
    caloriesBurned: 420,
    exercises: [],
    ...overrides,
  }
}

describe('buildSessionSummaryInsights', () => {
  it('detects weight and e1RM PRs against prior sessions and computes exercise breakdown & density', () => {
    const prior = makeSession({
      id: 'ws_prev',
      startedAt: 1_699_000_000_000,
      totalVolumeKg: 4200,
      completedSets: 6,
      exercises: [
        {
          id: 'ex1',
          exerciseId: 'squat_barbell',
          restSec: 150,
          sets: [
            { id: 's1', type: 'normal', weightKg: 90, reps: 5, completed: true },
            { id: 's2', type: 'normal', weightKg: 90, reps: 5, completed: true },
          ],
        },
        {
          id: 'ex2',
          exerciseId: 'romanian_deadlift_barbell',
          restSec: 120,
          sets: [{ id: 's3', type: 'normal', weightKg: 70, reps: 8, completed: true }],
        },
      ],
    })

    const current = makeSession({
      id: 'ws_curr',
      name: 'My Routine',
      startedAt: 1_700_000_000_000,
      durationSec: 4200,
      totalVolumeKg: 12800,
      completedSets: 10,
      exercises: [
        {
          id: 'c1',
          exerciseId: 'squat_barbell',
          restSec: 150,
          sets: [
            { id: 'w1', type: 'warmup', weightKg: 20, reps: 10, completed: true },
            { id: 'cs1', type: 'normal', weightKg: 100, reps: 5, completed: true },
            { id: 'cs2', type: 'normal', weightKg: 100, reps: 5, completed: true },
          ],
        },
        {
          id: 'c2',
          exerciseId: 'romanian_deadlift_barbell',
          restSec: 120,
          sets: [{ id: 'cs3', type: 'normal', weightKg: 70, reps: 10, completed: true }],
        },
        {
          id: 'c3',
          exerciseId: 'leg_extension_machine',
          restSec: 60,
          sets: [{ id: 'cs4', type: 'normal', weightKg: 45, reps: 12, completed: true }],
        },
      ],
    })

    const insights = buildSessionSummaryInsights(current, [prior, current], [], 'kg', 75)
    expect(insights.splitLabel).toBe('Leg Day')
    expect(insights.exercisesPerformed).toHaveLength(3)
    expect(insights.prHighlights.length).toBeGreaterThanOrEqual(2)

    const squatPr = insights.prHighlights.find((r) => r.exerciseId === 'squat_barbell')!
    expect(squatPr.prKinds).toContain('weight')
    expect(squatPr.previousBestWeightKg).toBe(90)
    expect(squatPr.topWeightKg).toBe(100)
    expect(squatPr.topSetLabel).toBe('100 kg × 5')

    const rdlPr = insights.prHighlights.find((r) => r.exerciseId === 'romanian_deadlift_barbell')!
    expect(rdlPr.prKinds).toContain('e1rm')

    expect(insights.topLift?.exerciseId).toBe('squat_barbell')
    expect(insights.peakStrengthRatioLabel).toBe('1.56× BW')
    expect(insights.muscleShare[0]?.label).toBe('Quadriceps')
    expect(insights.totalReps).toBe(32) // 5+5+10+12 working reps
    expect(insights.avgVolumePerSetKg).toBeGreaterThan(0)
    expect(insights.volumePerMinKg).toBeGreaterThan(0)
    expect(insights.intensityTag).toBe('High Volume')
  })

  it('handles first-ever sessions gracefully with no false PRs while surfacing Peak Lift', () => {
    const first = makeSession({
      id: 'ws_first',
      name: 'First Push',
      durationSec: 2700,
      totalVolumeKg: 3000,
      completedSets: 6,
      exercises: [
        {
          id: 'e1',
          exerciseId: 'bench_press_barbell',
          restSec: 120,
          sets: [
            { id: 's1', type: 'normal', weightKg: 60, reps: 8, completed: true },
            { id: 's2', type: 'normal', weightKg: 65, reps: 6, completed: true },
          ],
        },
      ],
    })

    const insights = buildSessionSummaryInsights(first, [first], [], 'kg', 70)
    expect(insights.prHighlights).toHaveLength(0)
    expect(insights.prTotalCount).toBe(0)
    expect(insights.topLift?.name).toBe('Bench Press (Barbell)')
    expect(insights.topLift?.topSetLabel).toBe('65 kg × 6')
  })

  it('ignores skipped sets and formats asymmetric unilateral sets with L/R reps', () => {
    const unilateralSession = makeSession({
      id: 'ws_uni',
      name: 'Leg Accessory',
      durationSec: 2400,
      totalVolumeKg: 280,
      completedSets: 1,
      exercises: [
        {
          id: 'u1',
          exerciseId: 'bulgarian_split_squat',
          restSec: 90,
          unilateral: true,
          sets: [
            {
              id: 's1',
              type: 'normal',
              weightKg: 20,
              reps: 14,
              leftReps: 6,
              rightReps: 8,
              completed: true,
            },
            {
              id: 's2',
              type: 'normal',
              weightKg: 40,
              reps: 10,
              completed: true,
              skipped: true,
            },
          ],
        },
      ],
    })

    const insights = buildSessionSummaryInsights(unilateralSession, [unilateralSession], [], 'kg', 70)
    expect(insights.exercisesPerformed).toHaveLength(1)
    expect(insights.exercisesPerformed[0]!.completedSets).toBe(1)
    expect(insights.exercisesPerformed[0]!.topSetLabel).toBe('20 kg × L6/R8')
  })
})
