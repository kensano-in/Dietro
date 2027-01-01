import Dexie, { type EntityTable } from 'dexie'
import { z } from 'zod'
import { MEALS, type Meal } from '../../shared/schema.ts'
import { PROVIDER_IDS } from '../../shared/providers.ts'
import { ProfileSchema, TargetsSchema, type Profile, type Targets } from './goals.ts'
import type { Portion } from './nutrition.ts'
import { dateKey } from './date.ts'
import {
  STEP_SOURCES,
  removeLegacyStepTrackers,
  stepsFromLegacyTrackers,
  type StepLog,
  type StepSource,
  type WalkSession,
} from './activity.ts'
import type { ActivitySplit, GpsTrackPoint, SeriesSample } from './motionGps.ts'
import type {
  ExerciseDef,
  ExerciseNote,
  WorkoutRoutine,
  WorkoutSession,
} from './workoutData.ts'

import { PREF_KEYS } from './storageKeys.ts'

export type { ExerciseDef, ExerciseNote, StepLog, StepSource, WalkSession, WorkoutRoutine, WorkoutSession }

export type ActivitySessionSource = 'live_gps' | 'live_sensor' | 'manual' | 'workout_sync'

export interface ActivitySession {
  id: string
  /** Activity ID from ACTIVITY_CATALOG (e.g. 'biking', 'walking', 'running', 'badminton'). */
  type: string
  title: string
  /** YYYY-MM-DD */
  date: string
  startedAt: number
  endedAt: number
  durationSec: number
  moveMinutes: number
  heartPoints: number
  distanceKm: number
  /** Always 0 for non-step activities (cycling, swimming, yoga, etc.). */
  steps: number
  activeCalories: number
  grossCalories: number
  avgSpeedKmh: number
  maxSpeedKmh?: number
  avgCadence?: number
  elevationGainM?: number
  avgHr?: number
  met: number
  source: ActivitySessionSource
  route?: GpsTrackPoint[]
  speedSamples?: SeriesSample[]
  elevationSamples?: SeriesSample[]
  splits?: ActivitySplit[]
  /** When multi-sensor fusion disagrees with the chosen activity type. */
  detectedType?: string
  detectionConfirmed?: boolean
  notes?: string
}

export type VitalKind =
  | 'blood_pressure'
  | 'heart_rate'
  | 'resting_hr'
  | 'respiratory_rate'
  | 'glucose'
  | 'spo2'
  | 'body_temp'
  | 'sleep_hours'

export interface VitalEntry {
  id: string
  date: string
  createdAt: number
  kind: VitalKind
  /** Primary numeric value (for BP this is systolic mmHg). */
  value: number
  /** Diastolic mmHg for blood pressure. */
  value2?: number
  /** Optional pulse bpm recorded with blood pressure. */
  pulse?: number
  bodyPosition?: 'sitting' | 'standing' | 'lying'
  armLocation?: 'left' | 'right'
  unit: string
  note?: string
}

export interface Entry extends Portion { id: string; date: string; meal: Meal; createdAt: number }
export interface Food extends Portion { id: string; uses: number; lastUsed: number }
export interface BarcodeFood { code: string; name: string; per100: Portion['per'] }
export interface WaterDay { date: string; ml: number }
export interface Weight { date: string; kg: number }
/** Targets in force on a given day, so editing goals doesn't rewrite history. */
export interface DayGoal { date: string; calories: number; proteinG: number }
export interface AiSettings { provider: (typeof PROVIDER_IDS)[number]; textModel: string; visionModel: string; accessCode: string }
export interface Settings { id: 'main'; profile: Profile; targets: Targets; ai: AiSettings }

/** Comprehensive body measurement snapshot (stored in metric kg / cm, converted on display). */
export interface BodyMeasurement {
  id: string
  /** YYYY-MM-DD */
  date: string
  createdAt: number
  weightKg?: number
  bodyFatPct?: number
  neckCm?: number
  shouldersCm?: number
  chestCm?: number
  leftBicepCm?: number
  rightBicepCm?: number
  leftForearmCm?: number
  rightForearmCm?: number
  waistCm?: number
  abdomenCm?: number
  hipsCm?: number
  leftThighCm?: number
  rightThighCm?: number
  leftCalfCm?: number
  rightCalfCm?: number
  notes?: string
}

export const db = new Dexie('thali') as Dexie & {
  entries: EntityTable<Entry, 'id'>
  foods: EntityTable<Food, 'id'>
  water: EntityTable<WaterDay, 'date'>
  weights: EntityTable<Weight, 'date'>
  dayGoals: EntityTable<DayGoal, 'date'>
  settings: EntityTable<Settings, 'id'>
  barcodes: EntityTable<BarcodeFood, 'code'>
  stepLogs: EntityTable<StepLog, 'id'>
  walkSessions: EntityTable<WalkSession, 'id'>
  workoutRoutines: EntityTable<WorkoutRoutine, 'id'>
  workoutSessions: EntityTable<WorkoutSession, 'id'>
  customExercises: EntityTable<ExerciseDef, 'id'>
  exerciseNotes: EntityTable<ExerciseNote, 'exerciseId'>
  bodyMeasurements: EntityTable<BodyMeasurement, 'id'>
  activities: EntityTable<ActivitySession, 'id'>
  vitals: EntityTable<VitalEntry, 'id'>
}
db.version(1).stores({
  entries: 'id, date, [date+meal]',
  foods: 'id, lastUsed, name',
  water: 'date',
  weights: 'date',
  dayGoals: 'date',
  settings: 'id',
})

db.version(2).stores({ barcodes: 'code' })

db.version(3).stores({
  stepLogs: 'id, date, source',
  walkSessions: 'id, date, startedAt',
})

db.version(4).stores({
  stepLogs: 'id, date, source, createdAt',
})

db.version(5).stores({
  workoutRoutines: 'id, source, updatedAt',
  workoutSessions: 'id, startedAt, routineId',
  customExercises: 'id, name, primaryMuscle, equipment',
  exerciseNotes: 'exerciseId, updatedAt',
})

db.version(6).stores({
  bodyMeasurements: 'id, date, createdAt',
})

db.version(7).stores({
  activities: 'id, date, startedAt, type',
  vitals: 'id, date, kind, createdAt',
})

export const defaultAi = (): AiSettings => ({ provider: 'gemini', textModel: '', visionModel: '', accessCode: '' })
export const uid = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

async function stampDay(date: string) {
  if (await db.dayGoals.get(date)) return
  const s = await db.settings.get('main')
  if (s) await db.dayGoals.put({ date, calories: s.targets.calories, proteinG: s.targets.proteinG })
}

export async function addEntries(date: string, meal: Meal, portions: Portion[]) {
  await db.transaction('rw', db.entries, db.dayGoals, db.settings, async () => {
    const now = Date.now()
    await db.entries.bulkAdd(portions.map((p, i) => ({ ...p, id: uid(), date, meal, createdAt: now + i })))
    await stampDay(date)
  })
}

export async function saveFood(p: Portion) {
  const existing = await db.foods.where('name').equalsIgnoreCase(p.name).first()
  await db.foods.put({ ...p, id: existing?.id ?? uid(), uses: (existing?.uses ?? 0) + 1, lastUsed: Date.now() })
}

export async function addWater(date: string, delta: number) {
  await db.transaction('rw', db.water, async () => {
    const current = (await db.water.get(date))?.ml ?? 0
    await db.water.put({ date, ml: Math.min(6_000, Math.max(0, current + delta)) })
  })
}

export async function saveGoals(profile: Profile, targets: Targets) {
  await db.transaction('rw', db.settings, db.dayGoals, db.weights, async () => {
    const prev = await db.settings.get('main')
    await db.settings.put({ id: 'main', profile, targets, ai: prev?.ai ?? defaultAi() })
    const today = dateKey()
    await db.dayGoals.put({ date: today, calories: targets.calories, proteinG: targets.proteinG })
    if (!prev) await db.weights.put({ date: today, kg: profile.weightKg })
  })
}

export async function addStepLog(log: Omit<StepLog, 'id' | 'createdAt'>) {
  await db.stepLogs.add({
    ...log,
    steps: Math.min(200_000, Math.max(1, Math.round(log.steps))),
    id: uid(),
    createdAt: Date.now(),
  })
}

export async function replaceDaySteps(
  date: string,
  steps: number,
  source: StepSource,
  extra: { distanceKm?: number; activeMin?: number; calories?: number; note?: string } = {},
) {
  await db.transaction('rw', db.stepLogs, async () => {
    await db.stepLogs.where('date').equals(date).delete()
    if (steps > 0) {
      await db.stepLogs.add({
        id: uid(),
        date,
        steps: Math.min(200_000, Math.round(steps)),
        source,
        createdAt: Date.now(),
        ...extra,
      })
    }
  })
}

export async function saveWalkSession(session: Omit<WalkSession, 'id'>) {
  await db.transaction('rw', db.walkSessions, db.stepLogs, async () => {
    const id = uid()
    await db.walkSessions.add({ ...session, id })
    if (session.steps > 0) {
      await db.stepLogs.add({
        id: uid(),
        date: session.date,
        steps: Math.round(session.steps),
        source: session.source,
        createdAt: session.endedAt,
        distanceKm: session.distanceKm,
        activeMin: Math.max(1, Math.round(session.durationSec / 60)),
        calories: session.calories,
        note: `Walk session (${Math.max(1, Math.round(session.durationSec / 60))} min)`,
      })
    }
  })
}

export async function saveActivitySession(
  session: Omit<ActivitySession, 'id'>,
  options: { alsoAddSteps?: boolean } = {},
): Promise<string> {
  const id = uid()
  await db.transaction('rw', db.activities, db.stepLogs, async () => {
    await db.activities.add({ ...session, id })
    if (options.alsoAddSteps && session.steps > 0) {
      await db.stepLogs.add({
        id: uid(),
        date: session.date,
        steps: Math.round(session.steps),
        source: session.source === 'manual' ? 'manual' : 'walk_sensor',
        createdAt: session.endedAt,
        distanceKm: session.distanceKm,
        activeMin: session.moveMinutes,
        calories: session.activeCalories,
        note: session.title,
      })
    }
  })
  return id
}

export async function saveVitalEntry(entry: Omit<VitalEntry, 'id'>): Promise<string> {
  const id = uid()
  await db.vitals.add({ ...entry, id })
  return id
}

/**
 * Imports daily step totals from health app exports without duplicating days.
 * - 'keep_higher': only updates a day if the imported total exceeds the current total.
 * - 'replace': replaces each imported day's step logs with the imported entry.
 */
export async function importStepDays(
  days: { date: string; steps: number; distanceKm?: number; calories?: number; activeMin?: number }[],
  source: StepSource,
  strategy: 'keep_higher' | 'replace',
): Promise<{ savedDays: number; skippedDays: number }> {
  let savedDays = 0
  let skippedDays = 0
  await db.transaction('rw', db.stepLogs, async () => {
    const now = Date.now()
    for (let i = 0; i < days.length; i++) {
      const d = days[i]!
      if (d.steps <= 0) { skippedDays += 1; continue }
      const existing = await db.stepLogs.where('date').equals(d.date).toArray()
      const currentTotal = existing.reduce((s, r) => s + r.steps, 0)
      if (strategy === 'keep_higher' && currentTotal >= d.steps) {
        skippedDays += 1
        continue
      }
      if (existing.length > 0) await db.stepLogs.bulkDelete(existing.map((e) => e.id))
      await db.stepLogs.add({
        id: uid(),
        date: d.date,
        steps: Math.min(200_000, Math.round(d.steps)),
        source,
        createdAt: now + i,
        ...(d.distanceKm !== undefined ? { distanceKm: d.distanceKm } : {}),
        ...(d.activeMin !== undefined ? { activeMin: d.activeMin } : {}),
        ...(d.calories !== undefined ? { calories: d.calories } : {}),
        note: `Imported from ${source.replace(/_/g, ' ')}`,
      })
      savedDays += 1
    }
  })
  return { savedDays, skippedDays }
}

/** Moves legacy localStorage `trackers` step items into IndexedDB once. */
export async function migrateLegacyStepLogs() {
  const legacy = stepsFromLegacyTrackers()
  if (!legacy.length) return 0
  await db.transaction('rw', db.stepLogs, async () => {
    await db.stepLogs.bulkPut(legacy)
  })
  removeLegacyStepTrackers()
  return legacy.length
}

// ---------- Backup ----------
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const amount = z.number().finite().min(0).max(100_000)
const portion = {
  name: z.string().min(1).max(120),
  unit: z.string().min(1).max(24),
  servings: z.number().finite().positive().max(100_000),
  gramsPerUnit: amount,
  per: z.object({ calories: amount, proteinG: amount, carbsG: amount, fatG: amount, fiberG: amount }),
  showGrams: z.boolean(),
  confidence: z.enum(['high', 'medium', 'estimated']),
  custom: z.boolean().optional(),
}

const workoutSetSchema = z.object({
  id: z.string(),
  type: z.enum(['warmup', 'normal', 'drop', 'failure']),
  weightKg: amount,
  reps: z.number().finite().min(0).max(10_000),
  durationSec: amount.optional(),
  rpe: z.number().finite().min(0).max(10).optional(),
  completed: z.boolean(),
})
const workoutExerciseSchema = z.object({
  id: z.string(),
  exerciseId: z.string(),
  notes: z.string().max(1_000).optional(),
  restSec: amount,
  sets: z.array(workoutSetSchema),
  supersetGroup: z.number().optional(),
  repRange: z.string().max(40).optional(),
})
const workoutRoutineSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(120),
  subtitle: z.string().max(200).optional(),
  folder: z.string().max(80).optional(),
  exercises: z.array(workoutExerciseSchema),
  source: z.enum(['user', 'program', 'template']),
  createdAt: z.number(),
  updatedAt: z.number(),
})
const workoutSessionSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(120),
  routineId: z.string().optional(),
  startedAt: z.number(),
  endedAt: z.number(),
  durationSec: amount,
  totalVolumeKg: z.number().finite().min(0).max(10_000_000),
  completedSets: z.number().int().min(0).max(10_000),
  caloriesBurned: amount,
  exercises: z.array(workoutExerciseSchema),
  notes: z.string().max(1_000).optional(),
  prCount: z.number().int().min(0).max(1_000).optional(),
})
const muscleEnum = z.enum([
  'abdominals', 'abductors', 'adductors', 'biceps', 'calves', 'chest', 'forearms', 'glutes',
  'hamstrings', 'lats', 'lower_back', 'neck', 'quadriceps', 'shoulders', 'traps', 'triceps',
  'upper_back', 'cardio', 'full_body', 'other',
])
const equipmentEnum = z.enum([
  'none', 'barbell', 'dumbbell', 'kettlebell', 'machine', 'plate', 'cable', 'resistance_band', 'suspension', 'other',
])
const customExerciseSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(120),
  primaryMuscle: muscleEnum,
  secondaryMuscles: z.array(muscleEnum),
  equipment: equipmentEnum,
  popular: z.boolean().optional(),
  cardio: z.boolean().optional(),
  instructions: z.array(z.string().max(500)),
  tip: z.string().max(500),
  standards: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
  custom: z.boolean().optional(),
})
const exerciseNoteSchema = z.object({
  exerciseId: z.string(),
  text: z.string().max(2_000),
  updatedAt: z.number(),
})

export const BackupSchema = z.object({
  app: z.literal('thali'),
  version: z.literal(1),
  exportedAt: z.string(),
  entries: z.array(z.object({ ...portion, id: z.string(), date: day, meal: z.enum(MEALS), createdAt: z.number() })),
  foods: z.array(z.object({ ...portion, id: z.string(), uses: z.number(), lastUsed: z.number() })),
  water: z.array(z.object({ date: day, ml: amount })),
  weights: z.array(z.object({ date: day, kg: z.number().min(20).max(400) })),
  dayGoals: z.array(z.object({ date: day, calories: amount, proteinG: amount })),
  barcodes: z.array(z.object({
    code: z.string().min(1).max(32), name: z.string().min(1).max(120),
    per100: z.object({ calories: amount, proteinG: amount, carbsG: amount, fatG: amount, fiberG: amount }),
  })).optional(),
  stepLogs: z.array(z.object({
    id: z.string(), date: day, steps: z.number().int().min(1).max(200_000),
    source: z.enum(STEP_SOURCES), createdAt: z.number(),
    distanceKm: amount.optional(), activeMin: amount.optional(), calories: amount.optional(),
    note: z.string().max(120).optional(),
  })).optional(),
  walkSessions: z.array(z.object({
    id: z.string(), date: day, startedAt: z.number(), endedAt: z.number(),
    durationSec: z.number().min(0).max(86_400), steps: z.number().int().min(0).max(200_000),
    distanceKm: amount, calories: amount, avgCadence: amount,
    source: z.enum(['walk_sensor', 'manual']),
  })).optional(),
  bodyMeasurements: z.array(z.object({
    id: z.string(),
    date: day,
    createdAt: z.number(),
    weightKg: z.number().min(20).max(400).optional(),
    bodyFatPct: z.number().min(1).max(75).optional(),
    neckCm: amount.optional(),
    shouldersCm: amount.optional(),
    chestCm: amount.optional(),
    leftBicepCm: amount.optional(),
    rightBicepCm: amount.optional(),
    leftForearmCm: amount.optional(),
    rightForearmCm: amount.optional(),
    waistCm: amount.optional(),
    abdomenCm: amount.optional(),
    hipsCm: amount.optional(),
    leftThighCm: amount.optional(),
    rightThighCm: amount.optional(),
    leftCalfCm: amount.optional(),
    rightCalfCm: amount.optional(),
    notes: z.string().max(240).optional(),
  })).optional(),
  workoutRoutines: z.array(workoutRoutineSchema).optional(),
  workoutSessions: z.array(workoutSessionSchema).optional(),
  customExercises: z.array(customExerciseSchema).optional(),
  exerciseNotes: z.array(exerciseNoteSchema).optional(),
  activities: z.array(z.object({
    id: z.string(),
    type: z.string().min(1).max(60),
    title: z.string().min(1).max(120),
    date: day,
    startedAt: z.number(),
    endedAt: z.number(),
    durationSec: amount,
    moveMinutes: amount,
    heartPoints: amount,
    distanceKm: amount,
    steps: z.number().int().min(0).max(200_000),
    activeCalories: amount,
    grossCalories: amount,
    avgSpeedKmh: amount,
    maxSpeedKmh: amount.optional(),
    avgCadence: amount.optional(),
    elevationGainM: amount.optional(),
    avgHr: amount.optional(),
    met: z.number().finite().min(0).max(30),
    source: z.enum(['live_gps', 'live_sensor', 'manual', 'workout_sync']),
    route: z.array(z.object({
      lat: z.number(),
      lng: z.number(),
      alt: z.number().nullable().optional(),
      ts: z.number(),
      speedMs: z.number().nullable().optional(),
      accuracyM: z.number().optional(),
    })).max(500).optional(),
    speedSamples: z.array(z.object({ sec: z.number(), value: z.number() })).max(200).optional(),
    elevationSamples: z.array(z.object({ sec: z.number(), value: z.number() })).max(200).optional(),
    splits: z.array(z.object({
      distanceKm: z.number(),
      splitSec: z.number(),
      totalSec: z.number(),
      speedKmh: z.number(),
      paceMinPerKm: z.number().optional(),
    })).max(200).optional(),
    detectedType: z.string().max(60).optional(),
    detectionConfirmed: z.boolean().optional(),
    notes: z.string().max(500).optional(),
  })).optional(),
  vitals: z.array(z.object({
    id: z.string(),
    date: day,
    createdAt: z.number(),
    kind: z.enum(['blood_pressure', 'heart_rate', 'resting_hr', 'respiratory_rate', 'glucose', 'spo2', 'body_temp', 'sleep_hours']),
    value: z.number().finite().min(0).max(1_000),
    value2: z.number().finite().min(0).max(500).optional(),
    pulse: z.number().finite().min(20).max(260).optional(),
    bodyPosition: z.enum(['sitting', 'standing', 'lying']).optional(),
    armLocation: z.enum(['left', 'right']).optional(),
    unit: z.string().max(20),
    note: z.string().max(240).optional(),
  })).optional(),
  prefs: z.record(z.string(), z.string().max(200_000)).optional(),
  settings: z.object({
    profile: ProfileSchema,
    targets: TargetsSchema,
    ai: z.object({ provider: z.enum(PROVIDER_IDS), textModel: z.string(), visionModel: z.string() }),
  }),
})
export type Backup = z.infer<typeof BackupSchema>

export async function exportBackup(): Promise<Backup> {
  const s = (await db.settings.get('main'))!
  return BackupSchema.parse({
    app: 'thali', version: 1, exportedAt: new Date().toISOString(),
    entries: await db.entries.toArray(), foods: await db.foods.toArray(), water: await db.water.toArray(),
    weights: await db.weights.toArray(), dayGoals: await db.dayGoals.toArray(),
    barcodes: await db.barcodes.toArray(),
    stepLogs: await db.stepLogs.toArray(),
    walkSessions: await db.walkSessions.toArray(),
    bodyMeasurements: await db.bodyMeasurements.toArray(),
    workoutRoutines: await db.workoutRoutines.toArray(),
    workoutSessions: await db.workoutSessions.toArray(),
    customExercises: await db.customExercises.toArray(),
    exerciseNotes: await db.exerciseNotes.toArray(),
    activities: await db.activities.toArray(),
    vitals: await db.vitals.toArray(),
    prefs: Object.fromEntries(PREF_KEYS.flatMap((k) => { const v = localStorage.getItem(k); return v ? [[k, v]] : [] })),
    settings: s, // the schema strips the access code
  })
}

/** Replaces all data atomically. The access code on this device is kept. */
export async function importBackup(backup: Backup) {
  await db.transaction('rw', db.tables, async () => {
    const accessCode = (await db.settings.get('main'))?.ai.accessCode ?? ''
    await Promise.all(db.tables.filter((t) => t.name !== 'barcodes').map((t) => t.clear()))
    await db.entries.bulkPut(backup.entries)
    await db.foods.bulkPut(backup.foods)
    await db.water.bulkPut(backup.water)
    await db.weights.bulkPut(backup.weights)
    await db.dayGoals.bulkPut(backup.dayGoals)
    await db.barcodes.bulkPut(backup.barcodes ?? []) // merged: packets already on this phone stay
    await db.stepLogs.bulkPut(backup.stepLogs ?? [])
    await db.walkSessions.bulkPut(backup.walkSessions ?? [])
    await db.bodyMeasurements.bulkPut(backup.bodyMeasurements ?? [])
    await db.workoutRoutines.bulkPut(backup.workoutRoutines ?? [])
    await db.workoutSessions.bulkPut(backup.workoutSessions ?? [])
    await db.customExercises.bulkPut(backup.customExercises ?? [])
    await db.exerciseNotes.bulkPut(backup.exerciseNotes ?? [])
    await db.activities.bulkPut(backup.activities ?? [])
    await db.vitals.bulkPut(backup.vitals ?? [])
    await db.settings.put({ id: 'main', ...backup.settings, ai: { ...backup.settings.ai, accessCode } })
  })
  // Only after the data is safely written. Unknown keys are ignored.
  for (const k of PREF_KEYS) {
    const v = backup.prefs?.[k]
    if (v !== undefined && (k !== 'templates' || v.startsWith('['))) localStorage.setItem(k, v)
  }
}
