import { describe, expect, it } from 'vitest'
import type { ExerciseDef, WorkoutExercise } from '../src/lib/workoutData.ts'
import {
  buildAutoWarmupSets,
  detectExerciseOverlaps,
  detectWorkoutType,
  formatQuickPlateSummary,
  getExerciseOrderMeta,
  isUnilateralExercise,
  needsSmartOrdering,
  smartOrderExercises,
} from '../src/lib/workoutSmartPlan.ts'
import { computeSessionTotals } from '../src/lib/workoutMath.ts'
import { findExercise } from '../src/lib/workoutData.ts'

function we(id: string, exerciseId: string, setsCount = 3, restSec = 90): WorkoutExercise {
  return {
    id,
    exerciseId,
    restSec,
    sets: Array.from({ length: setsCount }, (_, i) => ({
      id: `${id}_s${i + 1}`,
      type: 'normal',
      weightKg: 0,
      reps: 10,
      completed: false,
    })),
  }
}

const VIDEO_CUSTOM: ExerciseDef[] = [
  {
    id: 'custom_straight_leg_dl',
    name: 'Straight Leg Deadlift',
    equipment: 'barbell',
    primaryMuscle: 'hamstrings',
    secondaryMuscles: ['glutes', 'lower_back'],
    instructions: [],
    tip: '',
    custom: true,
  },
  {
    id: 'custom_assisted_pistol',
    name: 'Assisted Pistol Squats',
    equipment: 'none',
    primaryMuscle: 'quadriceps',
    secondaryMuscles: ['glutes'],
    instructions: [],
    tip: '',
    custom: true,
  },
  {
    id: 'custom_seated_calf',
    name: 'Seated Calf Raise',
    equipment: 'machine',
    primaryMuscle: 'calves',
    secondaryMuscles: [],
    instructions: [],
    tip: '',
    custom: true,
  },
]

describe('workoutSmartPlan', () => {
  it('auto-detects leg, chest/push, back/pull, arms, upper, core, and full body splits', () => {
    const leg = detectWorkoutType([
      we('1', 'squat_barbell', 4),
      we('2', 'romanian_deadlift_barbell', 3),
      we('3', 'leg_extension_machine', 3),
      we('4', 'standing_calf_raise', 3),
    ])
    expect(leg.id).toBe('leg_day')

    const chest = detectWorkoutType([
      we('1', 'bench_press_barbell', 4),
      we('2', 'incline_bench_dumbbell', 3),
      we('3', 'triceps_rope_pushdown', 3),
    ])
    expect(chest.id).toBe('chest_push')

    const back = detectWorkoutType([
      we('1', 'lat_pulldown_cable', 4),
      we('2', 'bent_over_row_barbell', 4),
      we('3', 'seated_cable_row', 3),
    ])
    expect(back.id).toBe('back_pull')

    const arms = detectWorkoutType([
      we('1', 'overhead_press_barbell', 3),
      we('2', 'lateral_raise_dumbbell', 3),
      we('3', 'bicep_curl_dumbbell', 3),
      we('4', 'triceps_rope_pushdown', 3),
    ])
    expect(arms.id).toBe('shoulders_arms')

    const upper = detectWorkoutType([
      we('1', 'bench_press_barbell', 4),
      we('2', 'bent_over_row_barbell', 4),
      we('3', 'pull_up', 3),
    ])
    expect(upper.id).toBe('upper_body')

    const core = detectWorkoutType([
      we('1', 'plank', 3),
      we('2', 'hanging_leg_raise', 3),
      we('3', 'russian_twist', 3),
    ])
    expect(core.id).toBe('core_cardio')

    const full = detectWorkoutType([
      we('1', 'squat_barbell', 3),
      we('2', 'bench_press_barbell', 3),
      we('3', 'bent_over_row_barbell', 3),
    ])
    expect(full.id).toBe('full_body')
  })

  it('provides distinct day-specific warm-up plans for leg, chest, and back days', () => {
    const legWarmup = detectWorkoutType([we('1', 'squat_barbell'), we('2', 'leg_press_machine')]).warmup
    const chestWarmup = detectWorkoutType([we('1', 'bench_press_barbell'), we('2', 'incline_bench_dumbbell')]).warmup
    const backWarmup = detectWorkoutType([we('1', 'lat_pulldown_cable'), we('2', 'bent_over_row_barbell')]).warmup

    expect(legWarmup.title).toContain('Leg')
    expect(chestWarmup.title).toContain('Chest')
    expect(backWarmup.title).toContain('Back')

    const legDrills = legWarmup.drills.map((d) => d.name)
    const chestDrills = chestWarmup.drills.map((d) => d.name)
    const backDrills = backWarmup.drills.map((d) => d.name)

    expect(legDrills).not.toEqual(chestDrills)
    expect(legDrills).not.toEqual(backDrills)
    expect(chestDrills).not.toEqual(backDrills)
  })

  it('reorders the video leg day sequence compounds → unilateral → isolation → finishers and tunes rest', () => {
    const videoList: WorkoutExercise[] = [
      we('e1', 'squat_barbell'),
      we('e2', 'leg_extension_machine'),
      we('e3', 'bulgarian_split_squat'),
      we('e4', 'custom_assisted_pistol'),
      we('e5', 'goblet_squat'),
      we('e6', 'hip_adduction_machine'),
      we('e7', 'custom_seated_calf'),
      we('e8', 'romanian_deadlift_barbell'),
      we('e9', 'custom_straight_leg_dl'),
    ]

    expect(needsSmartOrdering(videoList, VIDEO_CUSTOM)).toBe(true)

    const sorted = smartOrderExercises(videoList, VIDEO_CUSTOM, true)
    const ids = sorted.map((e) => e.exerciseId)

    expect(ids[0]).toBe('squat_barbell')
    expect(sorted[0]!.restSec).toBe(150)

    const rdlIdx = ids.indexOf('romanian_deadlift_barbell')
    const sldlIdx = ids.indexOf('custom_straight_leg_dl')
    const bssIdx = ids.indexOf('bulgarian_split_squat')
    const gobletIdx = ids.indexOf('goblet_squat')
    const pistolIdx = ids.indexOf('custom_assisted_pistol')
    const extIdx = ids.indexOf('leg_extension_machine')
    const addIdx = ids.indexOf('hip_adduction_machine')
    const calfIdx = ids.indexOf('custom_seated_calf')

    // Secondary hip hinges before unilateral, unilateral before isolation, isolation before finishers
    expect(rdlIdx).toBeGreaterThan(0)
    expect(rdlIdx).toBeLessThan(bssIdx)
    expect(sldlIdx).toBeLessThan(bssIdx)
    expect(sorted[rdlIdx]!.restSec).toBe(120)
    expect(gobletIdx).toBeLessThan(extIdx)
    expect(bssIdx).toBeLessThan(pistolIdx)
    expect(extIdx).toBeLessThan(addIdx)
    expect(extIdx).toBeLessThan(calfIdx)
    expect(sorted[calfIdx]!.restSec).toBe(60)
    expect(needsSmartOrdering(sorted, VIDEO_CUSTOM)).toBe(false)
  })

  it('flags overlapping hip-hinge exercises (RDL + Straight Leg Deadlift)', () => {
    const overlaps = detectExerciseOverlaps(
      [we('a', 'romanian_deadlift_barbell'), we('b', 'custom_straight_leg_dl'), we('c', 'squat_barbell')],
      VIDEO_CUSTOM,
    )
    expect(overlaps.length).toBe(1)
    expect(overlaps[0]!.pattern).toBe('hip_hinge')
    expect(overlaps[0]!.exerciseNames).toEqual(['Romanian Deadlift (Barbell)', 'Straight Leg Deadlift'])
  })

  it('formats quick per-side barbell plate summaries accurately', () => {
    expect(formatQuickPlateSummary(0, 20, 'kg')).toBe('Bar: 20 kg')
    expect(formatQuickPlateSummary(20, 20, 'kg')).toBe('Empty 20 kg bar')
    expect(formatQuickPlateSummary(15, 20, 'kg')).toBe('Below 20 kg bar')
    expect(formatQuickPlateSummary(60, 20, 'kg')).toBe('20 bar + 20/side (1×20)')
    expect(formatQuickPlateSummary(80, 0, 'kg')).toContain('40 kg/side')
  })

  it('generates warm-up ramp sets starting with empty bar for heavy squats', () => {
    const squat = findExercise('squat_barbell')!
    expect(getExerciseOrderMeta(squat).tier).toBe(1)
    const ramp = buildAutoWarmupSets(100, 20, 'kg')
    expect(ramp.length).toBeGreaterThanOrEqual(2)
    expect(ramp[0]!.weightDisplay).toBe(20)
  })

  it('detects unilateral exercises accurately for L/R tracking', () => {
    expect(isUnilateralExercise(findExercise('bulgarian_split_squat')!)).toBe(true)
    expect(isUnilateralExercise(VIDEO_CUSTOM[1]!)).toBe(true) // Assisted Pistol Squats
    expect(
      isUnilateralExercise({
        id: 'custom_conc_curl',
        name: 'Concentration Curl (Dumbbell)',
        equipment: 'dumbbell',
        primaryMuscle: 'biceps',
        secondaryMuscles: [],
        instructions: [],
        tip: '',
        custom: true,
      }),
    ).toBe(true)
    expect(
      isUnilateralExercise({
        id: 'custom_single_arm_row',
        name: 'Single-Arm Row (Band)',
        equipment: 'resistance_band',
        primaryMuscle: 'lats',
        secondaryMuscles: ['biceps'],
        instructions: [],
        tip: '',
        custom: true,
      }),
    ).toBe(true)
    expect(isUnilateralExercise(findExercise('squat_barbell')!)).toBe(false)
    expect(isUnilateralExercise(findExercise('bench_press_barbell')!)).toBe(false)
    expect(isUnilateralExercise(findExercise('leg_extension_machine')!)).toBe(false)
  })

  it('excludes skipped sets from completed sets and total volume', () => {
    const totals = computeSessionTotals(
      [
        {
          id: 'ex1',
          exerciseId: 'squat_barbell',
          restSec: 120,
          sets: [
            { id: 's1', type: 'normal', weightKg: 100, reps: 5, completed: true },
            { id: 's2', type: 'normal', weightKg: 100, reps: 5, completed: true, skipped: true },
            { id: 's3', type: 'normal', weightKg: 100, reps: 5, completed: false, skipped: true },
            { id: 's4', type: 'normal', weightKg: 80, reps: 8, completed: true },
          ],
        },
      ],
      75,
      1800,
    )
    expect(totals.completedSets).toBe(2)
    expect(totals.skippedSets).toBe(2)
    expect(totals.totalVolumeKg).toBe(100 * 5 + 80 * 8)
  })
})
