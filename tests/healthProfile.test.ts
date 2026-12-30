import { describe, expect, it } from 'vitest'
import {
  applySafetyToRoutine,
  buildDietSafetyPlan,
  buildWorkoutSafetyRules,
  DEFAULT_HEALTH_PROFILE,
  getExerciseCaution,
  getFoodCautions,
  HEALTH_PROFILE_KEY,
  type DietHealthScreening,
  type WorkoutHealthScreening,
} from '../src/lib/healthProfile.ts'
import { evaluateAdaptiveCheckIn } from '../src/lib/adaptiveCalories.ts'
import { buildCoachCacheKey, buildCompactCoachPrompt, tryLocalCoachReply } from '../src/lib/coachEngine.ts'
import { PREF_KEYS } from '../src/lib/storageKeys.ts'
import { makeSets, type WorkoutRoutine } from '../src/lib/workoutData.ts'

const baseWorkout: WorkoutHealthScreening = {
  ...DEFAULT_HEALTH_PROFILE.workout,
  completedAt: 1,
}

const baseDiet: DietHealthScreening = {
  ...DEFAULT_HEALTH_PROFILE.diet,
  completedAt: 1,
}

const baseTargets = {
  calories: 2200,
  proteinG: 140,
  carbsG: 240,
  fatG: 70,
  waterMl: 2500,
}

function makeRoutine(exerciseIds: string[]): WorkoutRoutine {
  return {
    id: 'test_r',
    name: 'Test Routine',
    exercises: exerciseIds.map((exerciseId, idx) => ({
      id: `we_${idx}`,
      exerciseId,
      restSec: 60,
      sets: makeSets(4, 6, 0, true),
    })),
    source: 'program',
    createdAt: 1,
    updatedAt: 1,
  }
}

describe('healthProfile workout safety engine', () => {
  it('enforces strict cardiac guardrails for heart_condition', () => {
    const w: WorkoutHealthScreening = {
      ...baseWorkout,
      hasHealthIssue: true,
      injuries: ['heart_condition'],
    }
    const rules = buildWorkoutSafetyRules(w)
    expect(rules.intensityCap).toBe('gentle')
    expect(rules.medicalClearanceRequired).toBe(true)
    expect(rules.minRestSec).toBeGreaterThanOrEqual(120)
    expect(rules.repRangeFloor).toBeGreaterThanOrEqual(12)
    expect(rules.blockedIds.has('burpee')).toBe(true)
    expect(rules.blockedIds.has('jump_rope')).toBe(true)
    expect(rules.blockedIds.has('hiit_sprint')).toBe(true)

    const adapted = applySafetyToRoutine(makeRoutine(['burpee', 'treadmill_run', 'chest_press_machine']), w)
    expect(adapted.exercises.some((e) => e.exerciseId === 'burpee')).toBe(false)
    expect(adapted.subtitle).toMatch(/Gentle/i)
    const chest = adapted.exercises.find((e) => e.exerciseId === 'chest_press_machine')
    expect(chest).toBeTruthy()
    expect(chest!.restSec).toBeGreaterThanOrEqual(120)
    expect(chest!.sets.every((s) => s.reps >= 12)).toBe(true)
  })

  it('swaps high-shear knee lifts for ACL/meniscus injury', () => {
    const w: WorkoutHealthScreening = {
      ...baseWorkout,
      hasHealthIssue: true,
      injuries: ['acl_meniscus_knee'],
    }
    const adapted = applySafetyToRoutine(makeRoutine(['squat_barbell', 'bulgarian_split_squat', 'leg_extension_machine']), w)
    const ids = adapted.exercises.map((e) => e.exerciseId)
    expect(ids).not.toContain('squat_barbell')
    expect(ids).not.toContain('bulgarian_split_squat')
    expect(ids).not.toContain('leg_extension_machine')
    expect(ids.some((id) => ['hip_thrust_barbell', 'glute_bridge_barbell', 'lying_leg_curl_machine'].includes(id))).toBe(true)
    expect(getExerciseCaution({ id: 'squat_barbell', name: 'Barbell Squat' }, w)).toBeTruthy()
    expect(getExerciseCaution({ id: 'bulgarian_split_squat', name: 'Bulgarian Split Squat' }, w)).toBeTruthy()
    expect(getExerciseCaution({ id: 'glute_bridge_barbell', name: 'Barbell Glute Bridge' }, w)).toBeNull()
  })

  it('protects lower back / herniated disc by swapping spinal-loaded lifts', () => {
    const w: WorkoutHealthScreening = {
      ...baseWorkout,
      hasHealthIssue: true,
      injuries: ['lower_back_disc'],
    }
    const adapted = applySafetyToRoutine(makeRoutine(['romanian_deadlift_barbell', 'bent_over_row_barbell', 'crunch']), w)
    const ids = adapted.exercises.map((e) => e.exerciseId)
    expect(ids).not.toContain('romanian_deadlift_barbell')
    expect(ids).not.toContain('bent_over_row_barbell')
    expect(ids).not.toContain('crunch')
    expect(ids).toContain('seated_cable_row')
    expect(ids).toContain('plank')
  })

  it('filters standing/lower-body exercises for wheelchair/seated mode', () => {
    const w: WorkoutHealthScreening = {
      ...baseWorkout,
      hasDisability: true,
      disabilities: ['wheelchair_seated'],
    }
    const adapted = applySafetyToRoutine(makeRoutine(['squat_barbell', 'bench_press_barbell', 'bent_over_row_barbell', 'seated_cable_row']), w)
    const ids = adapted.exercises.map((e) => e.exerciseId)
    expect(ids).not.toContain('squat_barbell')
    expect(ids).not.toContain('bent_over_row_barbell')
    expect(ids).toContain('chest_press_machine')
    expect(ids).toContain('seated_cable_row')
  })

  it('trims lifting volume when paired with weekly field sports', () => {
    const w: WorkoutHealthScreening = {
      ...baseWorkout,
      activities: ['football'],
      activityHoursPerWeek: 4,
    }
    const rules = buildWorkoutSafetyRules(w)
    expect(rules.volumeMultiplier).toBeLessThanOrEqual(0.85)
    expect(rules.scienceNotes.some((n) => /football/i.test(n))).toBe(true)
  })
})

describe('healthProfile diet safety & coach integration', () => {
  it('adjusts fiber, fat, protein, and water for clinical diet conditions', () => {
    const cholPlan = buildDietSafetyPlan({ ...baseDiet, conditions: ['high_cholesterol'] }, baseTargets, 70)
    expect(cholPlan.fiberGoalG).toBeGreaterThanOrEqual(35)
    expect(cholPlan.adjustedTargets.fatG).toBeLessThan(baseTargets.fatG)

    const goutPlan = buildDietSafetyPlan({ ...baseDiet, conditions: ['gout_kidney'] }, baseTargets, 70)
    expect(goutPlan.adjustedTargets.proteinG).toBeLessThanOrEqual(80)
    expect(goutPlan.waterBoostMl).toBeGreaterThanOrEqual(500)
    expect(goutPlan.medicalNote).toBeTruthy()

    const dmPlan = buildDietSafetyPlan({ ...baseDiet, conditions: ['diabetes_insulin'] }, baseTargets, 70)
    expect(dmPlan.adjustedTargets.carbsG).toBeLessThan(baseTargets.carbsG)
    expect(dmPlan.fiberGoalG).toBeGreaterThanOrEqual(34)
  })

  it('flags conflicting foods accurately without false positives on plant milk or peanut butter', () => {
    const lactose: DietHealthScreening = { ...baseDiet, intolerances: ['lactose'] }
    expect(getFoodCautions('Amul Toned Milk', lactose)).toBe('Contains lactose')
    expect(getFoodCautions('Amul Lactose-Free Milk', lactose)).toBeNull()
    expect(getFoodCautions('Unsweetened Soy Milk', lactose)).toBeNull()

    const dairy: DietHealthScreening = { ...baseDiet, intolerances: ['casein_dairy'] }
    expect(getFoodCautions('Amul Gold Milk', dairy)).toBe('Contains dairy')
    expect(getFoodCautions('Pintola Peanut Butter', dairy)).toBeNull()
    expect(getFoodCautions('Almond Milk Unsweetened', dairy)).toBeNull()

    expect(getFoodCautions('Pintola Peanut Butter', { ...baseDiet, intolerances: ['peanut_tree_nut'] })).toBe('Contains nuts')
    expect(getFoodCautions('Harvest Gold 100% Atta Bread', { ...baseDiet, intolerances: ['gluten'] })).toBe('Contains gluten')
    expect(getFoodCautions('Nutrela Soya Chunks', { ...baseDiet, intolerances: ['soy'] })).toBe('Contains soy')
    expect(getFoodCautions('Boiled Egg', { ...baseDiet, intolerances: ['egg'] })).toBe('Contains egg')
    expect(getFoodCautions('Cow Ghee', { ...baseDiet, conditions: ['high_cholesterol'] })).toBe('Higher saturated fat')
  })

  it('routes Smart Coach replies safely and separates cache keys by diet profile', () => {
    const dietLactose: DietHealthScreening = { ...baseDiet, intolerances: ['lactose'] }
    const ctx = {
      question: 'Best milk option?',
      kcalLeft: 800,
      proteinLeft: 80,
      vegOnly: true,
      lang: 'English' as const,
      mealSlot: 'breakfast',
      usuals: [],
      eatenShort: '',
      diet: dietLactose,
    }
    const reply = tryLocalCoachReply(ctx)
    expect(reply?.meal.toLowerCase()).toContain('lactose-free')

    const pbReply = tryLocalCoachReply({
      ...ctx,
      question: 'peanut butter?',
      diet: { ...baseDiet, intolerances: ['peanut_tree_nut'] },
    })
    expect(pbReply?.answer).toMatch(/allergy/i)

    expect(buildCoachCacheKey(ctx)).not.toBe(buildCoachCacheKey({ ...ctx, diet: baseDiet }))
    expect(buildCompactCoachPrompt(ctx)).toContain('Intolerances:lactose')
  })

  it('backs up diet & workout health profile in PREF_KEYS', () => {
    expect(PREF_KEYS).toContain(HEALTH_PROFILE_KEY)
  })

  it('enforces gout_kidney protein cap and high_cholesterol fat cap in adaptive calorie check-in', () => {
    const today = '2026-12-30'
    const days = Array.from({ length: 20 }, (_, i) => {
      const d = new Date('2026-12-30T00:00:00Z')
      d.setUTCDate(d.getUTCDate() - (20 - i))
      return { date: d.toISOString().slice(0, 10), kcal: 2200 }
    })
    const weights = [
      { date: '2026-12-05', kg: 75.0 },
      { date: '2026-12-12', kg: 75.0 },
      { date: '2026-12-19', kg: 75.0 },
      { date: '2026-12-26', kg: 75.0 },
      { date: '2026-12-29', kg: 75.0 },
    ]
    const profile = {
      sex: 'male' as const,
      age: 30,
      heightCm: 175,
      weightKg: 75,
      activity: 'moderate' as const,
      goal: 'lose' as const,
    }
    const res = evaluateAdaptiveCheckIn({
      days,
      weights,
      profile,
      targets: baseTargets,
      diet: { ...baseDiet, conditions: ['gout_kidney', 'high_cholesterol'] },
      today,
    })
    expect(res.ready).toBe(true)
    expect(res.nextTargets).toBeTruthy()
    expect(res.nextTargets!.proteinG).toBeLessThanOrEqual(83)
    expect(res.nextTargets!.fatG).toBeLessThanOrEqual(Math.round((res.nextTargets!.calories * 0.25) / 9) + 1)
    expect(res.safetyNote).toMatch(/protein capped/i)
    expect(res.safetyNote).toMatch(/fat capped/i)
  })
})
