import { db, replaceDaySteps, saveActivitySession, saveVitalEntry, type ActivitySession, type VitalKind } from './db.ts'
import { autoActivityTitle, calculateActivitySummary } from './activityCatalog.ts'
import { dateKey } from './date.ts'

/**
 * Real runtime environment for health tracking.
 * - `native_health_connect`: Wrapped Android app with Health Connect + TYPE_STEP_COUNTER + Activity Recognition
 * - `native_healthkit`: Wrapped iOS app with HealthKit + CoreMotion
 * - `web_iframe_restricted`: Browser running inside a sandboxed iframe (GPS / motion may be blocked by Permissions Policy)
 * - `web_standard`: Standard mobile/desktop browser tab (live sensors only while tab is open)
 */
export type HealthRuntime =
  | 'native_health_connect'
  | 'native_healthkit'
  | 'web_iframe_restricted'
  | 'web_standard'

export interface HealthPermissionState {
  activityRecognition: 'granted' | 'denied' | 'prompt' | 'unavailable'
  locationForeground: 'granted' | 'denied' | 'prompt' | 'unavailable'
  locationBackground: 'granted' | 'denied' | 'prompt' | 'unavailable'
  healthStoreRead: 'granted' | 'denied' | 'prompt' | 'unavailable'
}

export interface NativeSyncedDay {
  date: string
  steps: number
  distanceKm?: number
  activeCalories?: number
  activeMinutes?: number
}

export interface NativeSyncedSession {
  externalId: string
  type: string
  startedAt: number
  endedAt: number
  distanceKm?: number
  steps?: number
  activeCalories?: number
  avgHr?: number
  elevationGainM?: number
}

export interface NativeSyncedVital {
  externalId: string
  kind: VitalKind
  value: number
  value2?: number
  unit: string
  recordedAt: number
}

export interface NativeHealthSyncPayload {
  days: NativeSyncedDay[]
  sessions?: NativeSyncedSession[]
  vitals?: NativeSyncedVital[]
  syncedAt: number
}

/**
 * Contract that a native Capacitor / Android (Health Connect + SensorManager + ActivityRecognition)
 * or iOS (HealthKit + CoreMotion) plugin attaches to `window.DietroHealth` or `Capacitor.Plugins.DietroHealth`.
 */
export interface DietroNativeHealthPlugin {
  platform: 'android' | 'ios'
  checkPermissions: () => Promise<HealthPermissionState>
  requestPermissions: () => Promise<HealthPermissionState>
  startBackgroundTracking: () => Promise<{ active: boolean }>
  stopBackgroundTracking: () => Promise<{ active: boolean }>
  syncHistory: (opts: { sinceDate: string }) => Promise<NativeHealthSyncPayload>
}

interface GlobalWithNative {
  DietroHealth?: DietroNativeHealthPlugin
  Capacitor?: {
    isNativePlatform?: () => boolean
    Plugins?: {
      DietroHealth?: DietroNativeHealthPlugin
    }
  }
}

export function getNativeHealthPlugin(): DietroNativeHealthPlugin | null {
  if (typeof window === 'undefined') return null
  const g = window as unknown as GlobalWithNative
  return g.DietroHealth ?? g.Capacitor?.Plugins?.DietroHealth ?? null
}

export function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.self !== window.top
  } catch {
    return true
  }
}

export function detectHealthRuntime(): HealthRuntime {
  const plugin = getNativeHealthPlugin()
  if (plugin) {
    return plugin.platform === 'ios' ? 'native_healthkit' : 'native_health_connect'
  }
  if (isEmbeddedIframe()) return 'web_iframe_restricted'
  return 'web_standard'
}

export function isNativePermissionsComplete(perms: HealthPermissionState): boolean {
  return (
    perms.activityRecognition === 'granted' &&
    perms.locationForeground === 'granted' &&
    perms.healthStoreRead === 'granted'
  )
}

/** Query real OS or browser permission states without fabricating granted flags. */
export async function checkHealthPermissions(): Promise<HealthPermissionState> {
  const plugin = getNativeHealthPlugin()
  if (plugin) {
    return plugin.checkPermissions()
  }

  let locationForeground: HealthPermissionState['locationForeground'] = 'unavailable'
  if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
    locationForeground = 'prompt'
    try {
      if ('permissions' in navigator && typeof navigator.permissions.query === 'function') {
        const res = await navigator.permissions.query({ name: 'geolocation' as PermissionName })
        if (res.state === 'granted' || res.state === 'denied' || res.state === 'prompt') {
          locationForeground = res.state
        }
      }
    } catch {
      locationForeground = 'prompt'
    }
  }

  let activityRecognition: HealthPermissionState['activityRecognition'] = 'unavailable'
  if (typeof window !== 'undefined' && 'DeviceMotionEvent' in window) {
    const ctor = window.DeviceMotionEvent as typeof DeviceMotionEvent & {
      requestPermission?: () => Promise<'granted' | 'denied'>
    }
    activityRecognition = typeof ctor.requestPermission === 'function' ? 'prompt' : 'granted'
  }

  return {
    activityRecognition,
    locationForeground,
    locationBackground: 'unavailable',
    healthStoreRead: 'unavailable',
  }
}

/**
 * Request all required health permissions:
 * - On native Android/iOS wrapper: triggers OS Activity Recognition, Fine/Background Location, and Health Connect/HealthKit dialogs.
 * - On web browsers: triggers iOS DeviceMotion permission (when applicable) and checks Geolocation access.
 */
export async function requestAllHealthPermissions(): Promise<HealthPermissionState> {
  const plugin = getNativeHealthPlugin()
  if (plugin) {
    const perms = await plugin.requestPermissions()
    if (perms.activityRecognition === 'granted') {
      await plugin.startBackgroundTracking().catch(() => undefined)
    }
    return perms
  }

  const current = await checkHealthPermissions()
  const next: HealthPermissionState = { ...current }

  if (typeof window !== 'undefined' && 'DeviceMotionEvent' in window) {
    const ctor = window.DeviceMotionEvent as typeof DeviceMotionEvent & {
      requestPermission?: () => Promise<'granted' | 'denied'>
    }
    if (typeof ctor.requestPermission === 'function') {
      try {
        const state = await ctor.requestPermission()
        next.activityRecognition = state
      } catch {
        next.activityRecognition = 'denied'
      }
    }
  }

  if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
    await new Promise<void>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        () => {
          next.locationForeground = 'granted'
          resolve()
        },
        (err) => {
          next.locationForeground = err.code === 1 ? 'denied' : 'prompt'
          resolve()
        },
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 5000 },
      )
    })
  }

  return next
}

/**
 * Pull real background steps, workouts/rides, and vitals from the native health bridge
 * into Dietro's local IndexedDB. Never invents or simulates values.
 */
export async function syncFromNativeHealth(opts: {
  sinceDate: string
  weightKg: number
  age?: number
}): Promise<{ ok: boolean; daysSynced: number; sessionsSynced: number; vitalsSynced: number }> {
  const plugin = getNativeHealthPlugin()
  if (!plugin) {
    return { ok: false, daysSynced: 0, sessionsSynced: 0, vitalsSynced: 0 }
  }

  const payload = await plugin.syncHistory({ sinceDate: opts.sinceDate })
  const source = plugin.platform === 'ios' ? 'apple_health' : 'health_connect'
  let daysSynced = 0
  let sessionsSynced = 0
  let vitalsSynced = 0

  for (const day of payload.days) {
    if (!day.date || !Number.isFinite(day.steps) || day.steps < 0) continue
    await replaceDaySteps(day.date, Math.round(day.steps), source, {
      distanceKm: day.distanceKm,
      calories: day.activeCalories,
      activeMin: day.activeMinutes,
      note: 'Synced from native background sensor',
    })
    daysSynced += 1
  }

  for (const s of payload.sessions ?? []) {
    const durSec = Math.max(60, Math.round((s.endedAt - s.startedAt) / 1000))
    const summary = calculateActivitySummary({
      activityId: s.type,
      durationSec: durSec,
      weightKg: opts.weightKg,
      age: opts.age,
      distanceKm: s.distanceKm,
      steps: s.steps,
      avgHr: s.avgHr,
      elevationGainM: s.elevationGainM,
    })
    const existing = await db.activities.where('startedAt').equals(s.startedAt).first()
    if (existing) continue
    const record: Omit<ActivitySession, 'id'> = {
      type: s.type,
      title: autoActivityTitle(s.type, s.startedAt),
      date: dateKey(new Date(s.startedAt)),
      startedAt: s.startedAt,
      endedAt: s.endedAt,
      durationSec: durSec,
      moveMinutes: summary.moveMinutes,
      heartPoints: summary.heartPoints,
      distanceKm: s.distanceKm ?? 0,
      steps: summary.steps,
      activeCalories: s.activeCalories ?? summary.activeCalories,
      grossCalories: summary.grossCalories,
      avgSpeedKmh: summary.avgSpeedKmh,
      avgCadence: summary.avgCadence || undefined,
      avgHr: s.avgHr,
      elevationGainM: s.elevationGainM,
      met: summary.met,
      source: 'workout_sync',
    }
    await saveActivitySession(record, { alsoAddSteps: false })
    sessionsSynced += 1
  }

  for (const v of payload.vitals ?? []) {
    const d = dateKey(new Date(v.recordedAt))
    const existing = await db.vitals.where('date').equals(d).toArray()
    if (existing.some((e) => e.kind === v.kind && Math.abs(e.createdAt - v.recordedAt) < 10_000)) continue
    await saveVitalEntry({
      date: d,
      createdAt: v.recordedAt,
      kind: v.kind,
      value: v.value,
      value2: v.value2,
      unit: v.unit,
      note: 'Synced from device',
    })
    vitalsSynced += 1
  }

  return { ok: true, daysSynced, sessionsSynced, vitalsSynced }
}

export function getWebSensorSupport(): {
  hasGeolocation: boolean
  hasDeviceMotion: boolean
  hasWakeLock: boolean
  isSecureContext: boolean
  isIframe: boolean
} {
  if (typeof window === 'undefined') {
    return {
      hasGeolocation: false,
      hasDeviceMotion: false,
      hasWakeLock: false,
      isSecureContext: false,
      isIframe: false,
    }
  }
  return {
    hasGeolocation: typeof navigator !== 'undefined' && 'geolocation' in navigator,
    hasDeviceMotion: 'DeviceMotionEvent' in window,
    hasWakeLock: typeof navigator !== 'undefined' && 'wakeLock' in navigator,
    isSecureContext: window.isSecureContext,
    isIframe: isEmbeddedIframe(),
  }
}

export function describeRuntimeNote(runtime: HealthRuntime): string {
  switch (runtime) {
    case 'native_health_connect':
      return 'Native Android Health Connect active — hardware step counter, background tracking, and cycling detection are enabled.'
    case 'native_healthkit':
      return 'Native Apple HealthKit active — hardware pedometer and background activity sync are enabled.'
    case 'web_iframe_restricted':
      return 'Preview frame detected: browsers can block GPS and motion sensors inside embedded views. Open Dietro directly on your phone (or install as an app) for live sensors.'
    case 'web_standard':
      return 'Browser mode: live GPS & motion work while this screen stays open. Install Dietro as a native Android/iOS app with Health Connect/HealthKit for 24/7 background steps.'
  }
}
