import { dateKey } from './date.ts'
import type { WorkoutSession } from './workoutData.ts'

const WORKOUT_BURN_KEY = 'dietro_workout_burn_enabled'

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

export function isWorkoutBurnEnabled(): boolean {
  return safeStorage()?.getItem(WORKOUT_BURN_KEY) === '1'
}

export function setWorkoutBurnEnabled(on: boolean): void {
  const s = safeStorage()
  if (!s) return
  try {
    s.setItem(WORKOUT_BURN_KEY, on ? '1' : '0')
  } catch {
    /* ignore quota */
  }
}

export interface TrainingRecoverySummary {
  count: number
  names: string[]
  durationMin: number
  volumeKg: number
  caloriesBurned: number
  sets: number
  prCount: number
  summaryLine: string
  coachingTip: string
}

/**
 * Summarizes workouts completed on a given YYYY-MM-DD date so Today and Smart Coach
 * can reflect real recovery nutrition needs at zero AI token cost.
 */
export function summarizeDayTraining(
  sessions: WorkoutSession[],
  targetDate: string,
): TrainingRecoverySummary | null {
  const matched = sessions.filter((s) => dateKey(new Date(s.startedAt)) === targetDate)
  if (matched.length === 0) return null

  const names = [...new Set(matched.map((s) => s.name.trim()).filter(Boolean))]
  const durationMin = Math.max(1, Math.round(matched.reduce((a, s) => a + s.durationSec, 0) / 60))
  const volumeKg = Math.round(matched.reduce((a, s) => a + s.totalVolumeKg, 0))
  const caloriesBurned = Math.round(matched.reduce((a, s) => a + s.caloriesBurned, 0))
  const sets = matched.reduce((a, s) => a + s.completedSets, 0)
  const prCount = matched.reduce((a, s) => a + (s.prCount ?? 0), 0)

  const label = names.slice(0, 2).join(' + ')
  const summaryLine = `Trained ${label} · ${durationMin} min · ${sets} sets`
  const joinedLower = label.toLowerCase()
  const isHeavyLegs = /leg|squat|lower|glute|deadlift/.test(joinedLower)
  const isCardio = /cardio|run|hiit|walk|cycle/.test(joinedLower)

  const coachingTip = isHeavyLegs
    ? 'Heavy lower-body day — aim for 30–40g protein and quality carbs (rice, roti, or oats) to refuel glycogen.'
    : isCardio
      ? 'Cardio session done — rehydrate with extra water + electrolytes and steady carbs with lean protein.'
      : 'Prioritize 30–40g protein within your next meal plus balanced carbs to support muscle recovery.'

  return {
    count: matched.length,
    names,
    durationMin,
    volumeKg,
    caloriesBurned,
    sets,
    prCount,
    summaryLine,
    coachingTip,
  }
}
