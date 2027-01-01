import type {
  ExerciseDef,
  MuscleId,
  WeightUnitPref,
  WorkoutExercise,
  WorkoutProgram,
  WorkoutSession,
} from './workoutData.ts'
import { findExercise } from './workoutData.ts'
import { KG_TO_LBS, formatVolume, formatWorkoutDuration } from './workoutFormat.ts'

export { formatVolume, formatWorkoutDuration }

const WORKOUT_PROGRAM_KEY = 'workoutProgram'
const ACTIVE_WORKOUT_KEY = 'activeWorkoutDraft'
const WORKOUT_UNIT_KEY = 'workoutWeightUnit'

export function kgToDisplay(kg: number, unit: WeightUnitPref): number {
  if (!Number.isFinite(kg) || kg <= 0) return 0
  return unit === 'lbs' ? Math.round(kg * KG_TO_LBS * 10) / 10 : Math.round(kg * 10) / 10
}

export function displayToKg(val: number, unit: WeightUnitPref): number {
  if (!Number.isFinite(val) || val <= 0) return 0
  return unit === 'lbs' ? Math.round((val / KG_TO_LBS) * 100) / 100 : val
}

export function formatWeight(kg: number, unit: WeightUnitPref): string {
  const v = kgToDisplay(kg, unit)
  const text = Number.isInteger(v) ? v.toLocaleString() : v.toFixed(1)
  return `${text} ${unit}`
}

export function formatClockTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const m = Math.floor(s / 60)
  const rem = s % 60
  return `${m}:${String(rem).padStart(2, '0')}`
}

export function formatRestLabel(sec: number): string {
  if (sec <= 0) return 'Off'
  const m = Math.floor(sec / 60)
  const s = sec % 60
  if (m === 0) return `${s}s`
  return s === 0 ? `${m}min` : `${m}min ${s}s`
}

/** Epley estimated 1RM formula. Returns weight itself for 1-rep sets. */
export function estimateOneRepMax(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0
  if (reps === 1) return weightKg
  return Math.round(weightKg * (1 + Math.min(reps, 20) / 30) * 10) / 10
}

export function computeSessionTotals(exercises: WorkoutExercise[], bodyWeightKg = 70, durationSec = 0) {
  let totalVolumeKg = 0
  let completedSets = 0
  let skippedSets = 0
  for (const ex of exercises) {
    for (const s of ex.sets) {
      if (s.skipped) {
        skippedSets += 1
        continue
      }
      if (!s.completed) continue
      completedSets += 1
      if (s.type !== 'warmup' && s.weightKg > 0 && s.reps > 0) {
        totalVolumeKg += s.weightKg * s.reps
      }
    }
  }
  const minutes = Math.max(1, Math.round(durationSec / 60))
  // Conservative resistance training estimate (~5 METs scaled mildly by volume).
  const caloriesBurned = completedSets > 0
    ? Math.round((minutes * 4.5 * Math.max(45, bodyWeightKg)) / 60 + completedSets * 4)
    : 0
  return { totalVolumeKg: Math.round(totalVolumeKg), completedSets, skippedSets, caloriesBurned }
}

export interface ExerciseHistoryPoint {
  sessionId: string
  date: number
  sessionName: string
  sets: WorkoutExercise['sets']
  heaviestKg: number
  best1RMKg: number
  bestSetVolKg: number
  sessionVolKg: number
  totalReps: number
}

export function getExerciseHistory(
  exerciseId: string,
  sessions: WorkoutSession[],
): ExerciseHistoryPoint[] {
  const points: ExerciseHistoryPoint[] = []
  const sorted = [...sessions].sort((a, b) => a.startedAt - b.startedAt)
  for (const sess of sorted) {
    const matching = sess.exercises.filter((e) => e.exerciseId === exerciseId)
    if (matching.length === 0) continue
    const allSets = matching.flatMap((m) => m.sets).filter((s) => s.completed && !s.skipped)
    if (allSets.length === 0) continue
    let heaviestKg = 0
    let best1RMKg = 0
    let bestSetVolKg = 0
    let sessionVolKg = 0
    let totalReps = 0
    for (const s of allSets) {
      const vol = s.weightKg * s.reps
      const orm = estimateOneRepMax(s.weightKg, s.reps)
      if (s.weightKg > heaviestKg) heaviestKg = s.weightKg
      if (orm > best1RMKg) best1RMKg = orm
      if (vol > bestSetVolKg) bestSetVolKg = vol
      sessionVolKg += vol
      totalReps += s.reps
    }
    points.push({
      sessionId: sess.id,
      date: sess.startedAt,
      sessionName: sess.name,
      sets: allSets,
      heaviestKg,
      best1RMKg,
      bestSetVolKg,
      sessionVolKg,
      totalReps,
    })
  }
  return points
}

export interface ExercisePRs {
  heaviestKg: number
  best1RMKg: number
  bestSetVolKg: number
  bestSessionVolKg: number
  totalReps: number
}

export function computeExercisePRs(history: ExerciseHistoryPoint[]): ExercisePRs {
  return history.reduce<ExercisePRs>(
    (acc, p) => ({
      heaviestKg: Math.max(acc.heaviestKg, p.heaviestKg),
      best1RMKg: Math.max(acc.best1RMKg, p.best1RMKg),
      bestSetVolKg: Math.max(acc.bestSetVolKg, p.bestSetVolKg),
      bestSessionVolKg: Math.max(acc.bestSessionVolKg, p.sessionVolKg),
      totalReps: Math.max(acc.totalReps, p.totalReps),
    }),
    { heaviestKg: 0, best1RMKg: 0, bestSetVolKg: 0, bestSessionVolKg: 0, totalReps: 0 },
  )
}

export type StrengthTier = 'None' | 'Beginner' | 'Intermediate' | 'Advanced' | 'Elite'

export function computeStrengthLevel(
  best1RMKg: number,
  bodyWeightKg: number,
  standards?: [number, number, number, number],
): { tier: StrengthTier; progress: number; ratio: number } {
  if (best1RMKg <= 0 || bodyWeightKg <= 0) return { tier: 'None', progress: 0, ratio: 0 }
  const ratio = Math.round((best1RMKg / bodyWeightKg) * 100) / 100
  const [b, i, a, e] = standards ?? [0.5, 0.85, 1.2, 1.5]
  if (ratio >= e) return { tier: 'Elite', progress: 1, ratio }
  if (ratio >= a) return { tier: 'Advanced', progress: 0.75 + ((ratio - a) / Math.max(0.05, e - a)) * 0.25, ratio }
  if (ratio >= i) return { tier: 'Intermediate', progress: 0.5 + ((ratio - i) / Math.max(0.05, a - i)) * 0.25, ratio }
  if (ratio >= b) return { tier: 'Beginner', progress: 0.25 + ((ratio - b) / Math.max(0.05, i - b)) * 0.25, ratio }
  return { tier: 'Beginner', progress: Math.max(0.08, (ratio / Math.max(0.05, b)) * 0.25), ratio }
}

export function countNewPRsInSession(
  exercises: WorkoutExercise[],
  previousSessions: WorkoutSession[],
): number {
  let prs = 0
  const checked = new Set<string>()
  for (const ex of exercises) {
    if (checked.has(ex.exerciseId)) continue
    checked.add(ex.exerciseId)
    const done = ex.sets.filter((s) => s.completed && s.weightKg > 0 && s.reps > 0)
    if (done.length === 0) continue
    const prev = computeExercisePRs(getExerciseHistory(ex.exerciseId, previousSessions))
    const maxWeight = Math.max(...done.map((s) => s.weightKg))
    const max1RM = Math.max(...done.map((s) => estimateOneRepMax(s.weightKg, s.reps)))
    if (prev.heaviestKg > 0 && maxWeight > prev.heaviestKg) prs += 1
    else if (prev.best1RMKg > 0 && max1RM > prev.best1RMKg) prs += 1
  }
  return prs
}

export function getTrainedMuscles(
  exercises: WorkoutExercise[],
  customExercises: ExerciseDef[] = [],
  onlyCompleted = false,
): { primary: MuscleId[]; secondary: MuscleId[] } {
  const primary = new Set<MuscleId>()
  const secondary = new Set<MuscleId>()
  for (const ex of exercises) {
    if (onlyCompleted && !ex.sets.some((s) => s.completed)) continue
    const def = findExercise(ex.exerciseId, customExercises)
    if (!def) continue
    primary.add(def.primaryMuscle)
    for (const m of def.secondaryMuscles) secondary.add(m)
  }
  return { primary: [...primary], secondary: [...secondary] }
}

export function loadWorkoutProgram(): WorkoutProgram | null {
  try {
    const raw = localStorage.getItem(WORKOUT_PROGRAM_KEY)
    return raw ? (JSON.parse(raw) as WorkoutProgram) : null
  } catch {
    return null
  }
}

export function saveWorkoutProgram(program: WorkoutProgram) {
  localStorage.setItem(WORKOUT_PROGRAM_KEY, JSON.stringify(program))
  localStorage.setItem(WORKOUT_UNIT_KEY, program.weightUnit)
}

export function getWorkoutWeightUnit(): WeightUnitPref {
  return localStorage.getItem(WORKOUT_UNIT_KEY) === 'lbs' ? 'lbs' : 'kg'
}

export function setWorkoutWeightUnit(unit: WeightUnitPref) {
  localStorage.setItem(WORKOUT_UNIT_KEY, unit)
}

export interface ActiveWorkoutDraft {
  name: string
  routineId?: string
  startedAt: number
  /** Cumulative seconds spent resting during this workout. */
  totalRestSec?: number
  /** Absolute epoch ms when active rest timer ends (survives minimize/reload/sleep). */
  restEndsAt?: number
  /** Total duration of the currently active rest countdown in seconds. */
  restTotalSec?: number
  exercises: WorkoutExercise[]
}

export function loadActiveWorkoutDraft(): ActiveWorkoutDraft | null {
  try {
    const raw = localStorage.getItem(ACTIVE_WORKOUT_KEY)
    return raw ? (JSON.parse(raw) as ActiveWorkoutDraft) : null
  } catch {
    return null
  }
}

export function saveActiveWorkoutDraft(draft: ActiveWorkoutDraft | null) {
  if (!draft) localStorage.removeItem(ACTIVE_WORKOUT_KEY)
  else localStorage.setItem(ACTIVE_WORKOUT_KEY, JSON.stringify(draft))
}
