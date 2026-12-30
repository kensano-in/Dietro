import type { WeightUnitPref } from './workoutData.ts'

export const KG_TO_LBS = 2.20462262

/** Lightweight pure formatters kept separate from workoutData so share cards stay tiny. */
export function formatVolume(kg: number, unit: WeightUnitPref): string {
  const v = unit === 'lbs' ? Math.round(kg * KG_TO_LBS) : Math.round(kg)
  return `${v.toLocaleString()} ${unit}`
}

export function formatWorkoutDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const rem = s % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${String(rem).padStart(2, '0')}s`
  return `${rem}s`
}
