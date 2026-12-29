import Dexie, { type EntityTable } from 'dexie'
import { z } from 'zod'
import { MEALS, type Meal } from '../../shared/schema.ts'
import { PROVIDER_IDS } from '../../shared/providers.ts'
import { ProfileSchema, TargetsSchema, type Profile, type Targets } from './goals.ts'
import type { Portion } from './nutrition.ts'
import { dateKey } from './date.ts'

export interface Entry extends Portion { id: string; date: string; meal: Meal; createdAt: number }
export interface Food extends Portion { id: string; uses: number; lastUsed: number }
export interface BarcodeFood { code: string; name: string; per100: Portion['per'] }
export interface WaterDay { date: string; ml: number }
export interface Weight { date: string; kg: number }
/** Targets in force on a given day, so editing goals doesn't rewrite history. */
export interface DayGoal { date: string; calories: number; proteinG: number }
export interface AiSettings { provider: (typeof PROVIDER_IDS)[number]; textModel: string; visionModel: string; accessCode: string }
export interface Settings { id: 'main'; profile: Profile; targets: Targets; ai: AiSettings }

export const db = new Dexie('thali') as Dexie & {
  entries: EntityTable<Entry, 'id'>
  foods: EntityTable<Food, 'id'>
  water: EntityTable<WaterDay, 'date'>
  weights: EntityTable<Weight, 'date'>
  dayGoals: EntityTable<DayGoal, 'date'>
  settings: EntityTable<Settings, 'id'>
  barcodes: EntityTable<BarcodeFood, 'code'>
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
const PREF_KEYS = ['cup', 'fiberGoal', 'templates', 'veg', 'coachLang', 'wUnit', 'hUnit', 'trackers', 'habits', 'fastStart', 'fastGoal', 'coachChat', 'habitList', 'reminders', 'theme', 'accent', ...MEALS.map((m) => `meal-${m}`)]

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
  prefs: z.record(z.string(), z.string().max(100_000)).optional(),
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
    await db.settings.put({ id: 'main', ...backup.settings, ai: { ...backup.settings.ai, accessCode } })
  })
  // Only after the data is safely written. Unknown keys are ignored.
  for (const k of PREF_KEYS) {
    const v = backup.prefs?.[k]
    if (v !== undefined && (k !== 'templates' || v.startsWith('['))) localStorage.setItem(k, v)
  }
}
