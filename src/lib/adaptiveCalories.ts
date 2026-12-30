import { dateKey, parseKey } from './date.ts'
import { bmi, type Profile, type Targets } from './goals.ts'
import { buildDietSafetyPlan, type DietHealthScreening } from './healthProfile.ts'
import { maintenance } from './smart.ts'

const LAST_CHECKIN_KEY = 'dietro_adaptive_last'
const MAX_WEEKLY_STEP_KCAL = 150

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

export function getLastCheckInDate(): string | null {
  return safeStorage()?.getItem(LAST_CHECKIN_KEY) ?? null
}

export function markCheckInComplete(today: string): void {
  try {
    safeStorage()?.setItem(LAST_CHECKIN_KEY, today)
  } catch {
    /* ignore */
  }
}

export interface AdaptiveCheckIn {
  ready: boolean
  due: boolean
  loggedDaysCount: number
  weighInsCount: number
  spanDays: number
  estimatedMaintenance: number | null
  currentCalories: number
  recommendedCalories: number | null
  deltaKcal: number
  nextTargets: Targets | null
  reason: string
  safetyNote: string | null
}

/**
 * Deterministic MacroFactor-style weekly adaptive calorie check-in.
 * Requires >= 14 logged days (> 800 kcal) and >= 4 weigh-ins spanning >= 14 days
 * within the last 28 days. Weekly adjustments are safely capped at ±150 kcal,
 * respect sex-specific calorie floors, and honor active diet health screening rules.
 */
export function evaluateAdaptiveCheckIn({
  days,
  weights,
  profile,
  targets,
  diet,
  today = dateKey(),
}: {
  days: { date: string; kcal: number }[]
  weights: { date: string; kg: number }[]
  profile: Profile
  targets: Targets
  diet?: DietHealthScreening
  today?: string
}): AdaptiveCheckIn {
  const from = dateKey(new Date(parseKey(today).getTime() - 28 * 86_400_000))
  const validDays = days.filter((d) => d.date >= from && d.date < today && d.kcal > 800)
  const validWeights = [...weights]
    .filter((w) => w.date >= from)
    .sort((a, b) => a.date.localeCompare(b.date))
  const spanDays = validWeights.length >= 2
    ? Math.max(0, Math.round((parseKey(validWeights.at(-1)!.date).getTime() - parseKey(validWeights[0]!.date).getTime()) / 86_400_000))
    : 0

  const last = getLastCheckInDate()
  const daysSinceLast = last
    ? Math.round((parseKey(today).getTime() - parseKey(last).getTime()) / 86_400_000)
    : 999

  const realMaint = maintenance(days, weights, today)
  if (realMaint === null) {
    const needDays = Math.max(0, 14 - validDays.length)
    const needWeights = Math.max(0, 4 - validWeights.length)
    const needSpan = Math.max(0, 14 - spanDays)
    const parts: string[] = []
    if (needDays > 0) parts.push(`${needDays} more logged day${needDays === 1 ? '' : 's'}`)
    if (needWeights > 0) parts.push(`${needWeights} more weigh-in${needWeights === 1 ? '' : 's'}`)
    if (needWeights === 0 && needSpan > 0) parts.push(`${needSpan} more day${needSpan === 1 ? '' : 's'} of weight trend`)
    return {
      ready: false,
      due: false,
      loggedDaysCount: validDays.length,
      weighInsCount: validWeights.length,
      spanDays,
      estimatedMaintenance: null,
      currentCalories: targets.calories,
      recommendedCalories: null,
      deltaKcal: 0,
      nextTargets: null,
      reason: parts.length ? `Needs ${parts.join(', ')} over 2–4 weeks.` : 'Needs more consistent data.',
      safetyNote: null,
    }
  }

  const effectiveGoal = profile.goal === 'lose' && bmi(profile) < 18.5 ? 'maintain' : profile.goal
  const floor = profile.sex === 'male' ? 1500 : 1200
  const rawIdeal = effectiveGoal === 'lose'
    ? realMaint - 400
    : effectiveGoal === 'gain'
      ? realMaint + 250
      : realMaint

  const boundedIdeal = effectiveGoal === 'lose'
    ? Math.max(floor, rawIdeal)
    : Math.max(1000, Math.min(6000, rawIdeal))

  const rawDelta = boundedIdeal - targets.calories
  const cappedDelta = Math.max(-MAX_WEEKLY_STEP_KCAL, Math.min(MAX_WEEKLY_STEP_KCAL, rawDelta))
  const recommendedCalories = Math.max(
    effectiveGoal === 'lose' ? floor : 1000,
    Math.min(6000, Math.round((targets.calories + cappedDelta) / 10) * 10),
  )
  const deltaKcal = recommendedCalories - targets.calories

  // Preserve protein target cleanly, adjust fat (~27%) & carbs remainder
  const proteinG = Math.min(targets.proteinG, Math.round((recommendedCalories * 0.38) / 4))
  const fatG = Math.round((recommendedCalories * 0.27) / 9)
  const carbsG = Math.max(0, Math.round((recommendedCalories - proteinG * 4 - fatG * 9) / 4))
  let nextTargets: Targets = {
    ...targets,
    calories: recommendedCalories,
    proteinG,
    fatG,
    carbsG,
  }

  let safetyNote: string | null = null
  if (diet && diet.conditions.length > 0) {
    const plan = buildDietSafetyPlan(diet, nextTargets, profile.weightKg)
    const macroChanged = plan.adjustedTargets.proteinG !== nextTargets.proteinG
      || plan.adjustedTargets.fatG !== nextTargets.fatG
      || plan.adjustedTargets.carbsG !== nextTargets.carbsG
      || plan.adjustedTargets.waterMl !== nextTargets.waterMl
    nextTargets = plan.adjustedTargets
    if (macroChanged) {
      const notes: string[] = []
      if (diet.conditions.includes('gout_kidney')) notes.push(`protein capped at ${nextTargets.proteinG}g`)
      if (diet.conditions.includes('high_cholesterol')) notes.push(`fat capped at ${nextTargets.fatG}g`)
      if (diet.conditions.includes('diabetes_insulin') || diet.conditions.includes('pcos')) {
        notes.push('glycemic carb/protein balance applied')
      }
      safetyNote = `Adjusted for your health profile${notes.length ? ` (${notes.join(', ')})` : ''}.`
    }
  }

  const meaningful = Math.abs(deltaKcal) >= 30
  const reason = meaningful
    ? deltaKcal < 0
      ? `Weight trend suggests trimming ${-deltaKcal} kcal/day (capped at −${MAX_WEEKLY_STEP_KCAL} kcal/week).`
      : `Real maintenance is ~${realMaint} kcal/day — raising target by +${deltaKcal} kcal/day.`
    : `You're right on track with your estimated maintenance (~${realMaint} kcal/day).`

  return {
    ready: true,
    due: meaningful && daysSinceLast >= 7,
    loggedDaysCount: validDays.length,
    weighInsCount: validWeights.length,
    spanDays,
    estimatedMaintenance: realMaint,
    currentCalories: targets.calories,
    recommendedCalories,
    deltaKcal,
    nextTargets,
    reason,
    safetyNote,
  }
}
