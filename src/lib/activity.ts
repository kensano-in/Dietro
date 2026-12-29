import { addDays, dateKey } from './date.ts'

export const STEP_SOURCES = [
  'manual',
  'walk_sensor',
  'google_fit',
  'health_connect',
  'apple_health',
  'samsung_health',
  'fitbit',
  'garmin',
  'strava',
  'csv',
  'shortcut',
] as const

export type StepSource = (typeof STEP_SOURCES)[number]

export const SOURCE_META: Record<StepSource, { label: string; short: string; color: string }> = {
  manual: { label: 'Manual', short: 'Manual', color: '#a1a1aa' },
  walk_sensor: { label: 'Live Walk', short: 'Walk', color: '#34d399' },
  google_fit: { label: 'Google Fit', short: 'Fit', color: '#4285f4' },
  health_connect: { label: 'Health Connect', short: 'HC', color: '#3987e5' },
  apple_health: { label: 'Apple Health', short: 'Apple', color: '#f43f5e' },
  samsung_health: { label: 'Samsung Health', short: 'Samsung', color: '#22c55e' },
  fitbit: { label: 'Fitbit', short: 'Fitbit', color: '#00b0b9' },
  garmin: { label: 'Garmin Connect', short: 'Garmin', color: '#007cc3' },
  strava: { label: 'Strava', short: 'Strava', color: '#fc4c02' },
  csv: { label: 'CSV / JSON', short: 'File', color: '#c98500' },
  shortcut: { label: '1-Tap Sync', short: 'Sync', color: '#a78bfa' },
}

export const CONNECTED_APP_IDS = [
  'google_fit',
  'health_connect',
  'apple_health',
  'samsung_health',
  'fitbit',
  'garmin',
  'strava',
  'csv',
] as const

export type ConnectedAppId = (typeof CONNECTED_APP_IDS)[number]

export interface ConnectedAppMeta {
  id: ConnectedAppId
  lastSyncedAt?: number
  importedDays?: number
  totalSteps?: number
  mode: 'file' | 'shortcut'
}

export interface StepLog {
  id: string
  date: string
  steps: number
  source: StepSource
  createdAt: number
  distanceKm?: number
  activeMin?: number
  calories?: number
  note?: string
}

export interface WalkSession {
  id: string
  date: string
  startedAt: number
  endedAt: number
  durationSec: number
  steps: number
  distanceKm: number
  calories: number
  avgCadence: number
  source: 'walk_sensor' | 'manual'
}

export interface DayActivity {
  date: string
  steps: number
  distanceKm: number
  activeMin: number
  calories: number
  sources: StepSource[]
}

export const STEP_GOAL_PRESETS = [5_000, 8_000, 10_000, 12_000, 15_000] as const

/** Reads user step preferences with safe defaults. */
export function getStepGoal(): number {
  const n = Number(localStorage.getItem('stepGoal'))
  return Number.isFinite(n) && n >= 1_000 && n <= 100_000 ? Math.round(n) : 8_000
}

export function setStepGoal(goal: number) {
  const clamped = Math.min(100_000, Math.max(1_000, Math.round(goal)))
  localStorage.setItem('stepGoal', String(clamped))
  return clamped
}

export function getCustomStrideCm(): number | null {
  const n = Number(localStorage.getItem('strideCm'))
  return Number.isFinite(n) && n >= 40 && n <= 120 ? Math.round(n) : null
}

export function setCustomStrideCm(cm: number | null) {
  if (cm === null) localStorage.removeItem('strideCm')
  else localStorage.setItem('strideCm', String(Math.min(120, Math.max(40, Math.round(cm)))))
}

export function isStepBurnEnabled(): boolean {
  return localStorage.getItem('stepBurnEnabled') === '1'
}

export function setStepBurnEnabled(on: boolean) {
  localStorage.setItem('stepBurnEnabled', on ? '1' : '0')
}

export function getDistanceUnit(): 'km' | 'mi' {
  return localStorage.getItem('dUnit') === 'mi' ? 'mi' : 'km'
}

export function loadConnectedApps(): Partial<Record<ConnectedAppId, ConnectedAppMeta>> {
  try {
    const raw = JSON.parse(localStorage.getItem('connectedApps') ?? '{}') as unknown
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
    return raw as Partial<Record<ConnectedAppId, ConnectedAppMeta>>
  } catch {
    return {}
  }
}

export function recordConnectedAppSync(
  id: ConnectedAppId,
  stats: { importedDays: number; totalSteps: number; mode: 'file' | 'shortcut' },
) {
  const all = loadConnectedApps()
  all[id] = {
    id,
    lastSyncedAt: Date.now(),
    importedDays: stats.importedDays,
    totalSteps: stats.totalSteps,
    mode: stats.mode,
  }
  localStorage.setItem('connectedApps', JSON.stringify(all))
  return all
}

export function clearConnectedApp(id: ConnectedAppId) {
  const all = loadConnectedApps()
  delete all[id]
  localStorage.setItem('connectedApps', JSON.stringify(all))
  return all
}

/** Standard stride estimate from height & sex (clamped to realistic adult range). */
export function estimateStrideCm(heightCm = 170, sex: 'male' | 'female' = 'male'): number {
  const factor = sex === 'female' ? 0.413 : 0.415
  return Math.min(100, Math.max(50, Math.round(heightCm * factor)))
}

export function effectiveStrideCm(heightCm = 170, sex: 'male' | 'female' = 'male'): number {
  return getCustomStrideCm() ?? estimateStrideCm(heightCm, sex)
}

export function stepsToKm(steps: number, strideCm: number): number {
  if (steps <= 0 || strideCm <= 0) return 0
  return Math.round(((steps * strideCm) / 100_000) * 100) / 100
}

export function formatDistance(km: number, unit: 'km' | 'mi' = 'km'): string {
  const val = unit === 'mi' ? km * 0.621371 : km
  return `${val < 10 ? val.toFixed(2) : val.toFixed(1)} ${unit}`
}

/** Conservative net active kcal above resting BMR (~0.57 kcal/kg/km) so users don't over-eat. */
export function estimateStepCalories(steps: number, weightKg = 70, strideCm = 70): number {
  if (steps <= 0) return 0
  const km = (steps * strideCm) / 100_000
  return Math.round(km * Math.max(30, weightKg) * 0.57)
}

export function estimateActiveMinutes(steps: number, cadence = 100): number {
  if (steps <= 0) return 0
  return Math.round(steps / Math.max(40, cadence))
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const hrs = Math.floor(s / 3600)
  const mins = Math.floor((s % 3600) / 60)
  const secs = s % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`
}

export function aggregateStepsByDay(
  logs: StepLog[],
  weightKg = 70,
  strideCm = 70,
): Map<string, DayActivity> {
  const map = new Map<string, DayActivity>()
  for (const l of logs) {
    if (!Number.isFinite(l.steps) || l.steps <= 0) continue
    const prev = map.get(l.date) ?? {
      date: l.date,
      steps: 0,
      distanceKm: 0,
      activeMin: 0,
      calories: 0,
      sources: [],
    }
    const km = l.distanceKm !== undefined && l.distanceKm > 0 ? l.distanceKm : stepsToKm(l.steps, strideCm)
    const min = l.activeMin !== undefined && l.activeMin > 0 ? l.activeMin : estimateActiveMinutes(l.steps)
    const kcal = l.calories !== undefined && l.calories > 0 ? l.calories : estimateStepCalories(l.steps, weightKg, strideCm)
    prev.steps += Math.round(l.steps)
    prev.distanceKm = Math.round((prev.distanceKm + km) * 100) / 100
    prev.activeMin += Math.round(min)
    prev.calories += Math.round(kcal)
    if (!prev.sources.includes(l.source)) prev.sources.push(l.source)
    map.set(l.date, prev)
  }
  return map
}

export function computeStepStreak(
  totals: Map<string, DayActivity>,
  goal: number,
  today = dateKey(),
): { current: number; best: number } {
  const hitDays = [...totals.values()]
    .filter((d) => d.steps >= goal)
    .map((d) => d.date)
    .sort()

  let best = 0
  let run = 0
  let prev = ''
  for (const d of hitDays) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1
    if (run > best) best = run
    prev = d
  }

  let current = 0
  let cursor = (totals.get(today)?.steps ?? 0) >= goal ? today : addDays(today, -1)
  while ((totals.get(cursor)?.steps ?? 0) >= goal) {
    current += 1
    cursor = addDays(cursor, -1)
  }
  return { current, best }
}

export type StepSensitivity = 'low' | 'normal' | 'high'

const THRESHOLDS: Record<StepSensitivity, number> = {
  low: 2.2,
  normal: 1.6,
  high: 1.15,
}

const MIN_STEP_MS = 280
const MAX_SHOCK_MS2 = 16
const GRAVITY_ALPHA = 0.88
const SMOOTH_WINDOW = 3

/**
 * Pure accelerometer peak-detection pedometer (gravity-filtered magnitude).
 * Works cleanly with DeviceMotionEvent.accelerationIncludingGravity and is unit-testable.
 */
export class StepDetector {
  private gravity: number | null = null
  private window: number[] = []
  private above = false
  private lastStepAt = 0
  private recentSteps: number[] = []
  private threshold: number

  constructor(sensitivity: StepSensitivity = 'normal') {
    this.threshold = THRESHOLDS[sensitivity]
  }

  setSensitivity(sensitivity: StepSensitivity) {
    this.threshold = THRESHOLDS[sensitivity]
  }

  reset() {
    this.gravity = null
    this.window = []
    this.above = false
    this.lastStepAt = 0
    this.recentSteps = []
  }

  /** Feed one (x, y, z) sample in m/s² plus timestamp in ms. Returns true when a step is detected. */
  sample(x: number, y: number, z: number, timestampMs: number): boolean {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return false
    const mag = Math.sqrt(x * x + y * y + z * z)
    if (this.gravity === null) {
      this.gravity = mag
      return false
    }
    this.gravity = GRAVITY_ALPHA * this.gravity + (1 - GRAVITY_ALPHA) * mag
    const linear = mag - this.gravity
    // Ignore extreme taps / phone drops.
    if (Math.abs(linear) > MAX_SHOCK_MS2) return false

    this.window.push(linear)
    if (this.window.length > SMOOTH_WINDOW) this.window.shift()
    const smoothed = this.window.reduce((a, b) => a + b, 0) / this.window.length

    if (!this.above && smoothed >= this.threshold) {
      this.above = true
      if (this.lastStepAt === 0 || timestampMs - this.lastStepAt >= MIN_STEP_MS) {
        this.lastStepAt = timestampMs
        this.recentSteps.push(timestampMs)
        this.recentSteps = this.recentSteps.filter((t) => timestampMs - t <= 10_000)
        return true
      }
      return false
    }

    if (this.above && smoothed <= this.threshold * 0.35) {
      this.above = false
    }
    return false
  }

  /** Steps per minute over the last 10 seconds. */
  getCadence(nowMs: number): number {
    this.recentSteps = this.recentSteps.filter((t) => nowMs - t <= 10_000)
    if (this.recentSteps.length < 2) return 0
    const spanSec = Math.max(1, (nowMs - this.recentSteps[0]!) / 1000)
    if (nowMs - this.recentSteps.at(-1)! > 3_500) return 0
    return Math.round(((this.recentSteps.length - 1) / spanSec) * 60)
  }
}

export function stepsFromLegacyTrackers(): StepLog[] {
  try {
    const raw = JSON.parse(localStorage.getItem('trackers') ?? '[]') as unknown
    if (!Array.isArray(raw)) return []
    const out: StepLog[] = []
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue
      const row = item as { id?: number; kind?: string; date?: string; value?: number }
      if (row.kind !== 'steps' || typeof row.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) continue
      if (typeof row.value !== 'number' || !Number.isFinite(row.value) || row.value <= 0) continue
      out.push({
        id: `legacy-${row.id ?? Math.random().toString(36).slice(2)}`,
        date: row.date,
        steps: Math.round(row.value),
        source: 'manual',
        createdAt: typeof row.id === 'number' ? row.id : Date.now(),
        note: 'Migrated from Health tracker',
      })
    }
    return out
  } catch {
    return []
  }
}

export function removeLegacyStepTrackers() {
  try {
    const raw = JSON.parse(localStorage.getItem('trackers') ?? '[]') as unknown
    if (!Array.isArray(raw)) return
    const kept = raw.filter((item) => (item as { kind?: string })?.kind !== 'steps')
    localStorage.setItem('trackers', JSON.stringify(kept))
  } catch {
    // ignore corrupted legacy data
  }
}
