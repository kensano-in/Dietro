import type { Profile } from './goals.ts'
import { bmr } from './goals.ts'

export type ActivityCategory =
  | 'popular'
  | 'cardio'
  | 'cycling'
  | 'sports'
  | 'strength'
  | 'water'
  | 'mind_body'
  | 'outdoor'
  | 'winter'

export interface ActivityDef {
  id: string
  name: string
  category: ActivityCategory
  /** Compendium of Physical Activities baseline MET value (1 MET = 3.5 mL O2/kg/min). */
  met: number
  /** False for cycling, swimming, rowing, yoga, etc. so steps are strictly suppressed! */
  countsSteps: boolean
  /** True when outdoor GPS route/speed/elevation tracking makes sense. */
  usesGps: boolean
  /** Optional default cruising speed (km/h) for manual logs without distance. */
  defaultSpeedKmh?: number
  /** Optional default cadence (steps/min) for manual step-based activities. */
  defaultCadence?: number
  /** Short category hint for the picker UI. */
  note?: string
}

export const ACTIVITY_CATEGORIES: readonly { id: ActivityCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'popular', label: 'Popular' },
  { id: 'cycling', label: 'Cycling' },
  { id: 'cardio', label: 'Cardio' },
  { id: 'sports', label: 'Sports' },
  { id: 'strength', label: 'Strength' },
  { id: 'outdoor', label: 'Outdoor' },
  { id: 'water', label: 'Water' },
  { id: 'mind_body', label: 'Mind & Body' },
]

/**
 * 65+ activities aligned with Google Fit's activity library & the Adult Compendium
 * of Physical Activities (plus Indian favorites: Cricket, Badminton, Kabaddi, Surya Namaskar).
 */
export const ACTIVITY_CATALOG: readonly ActivityDef[] = [
  // Popular / Core
  { id: 'walking', name: 'Walking', category: 'popular', met: 3.5, countsSteps: true, usesGps: true, defaultSpeedKmh: 4.8, defaultCadence: 100, note: 'Moderate · ~1 pt/min brisk' },
  { id: 'paced_walking', name: 'Paced walking', category: 'popular', met: 4.3, countsSteps: true, usesGps: true, defaultSpeedKmh: 5.6, defaultCadence: 110, note: 'Audio beat metronome' },
  { id: 'running', name: 'Running', category: 'popular', met: 9.8, countsSteps: true, usesGps: true, defaultSpeedKmh: 9.6, defaultCadence: 162, note: 'Vigorous · 2 pts/min' },
  { id: 'biking', name: 'Biking', category: 'cycling', met: 6.8, countsSteps: false, usesGps: true, defaultSpeedKmh: 15, note: 'Steps suppressed · GPS route' },
  { id: 'strength_training', name: 'Strength training', category: 'strength', met: 4.5, countsSteps: false, usesGps: false, note: 'Weights & machines' },
  { id: 'badminton', name: 'Badminton', category: 'sports', met: 5.5, countsSteps: true, usesGps: false, defaultCadence: 95, note: 'Court cardio' },
  { id: 'cricket', name: 'Cricket', category: 'sports', met: 4.8, countsSteps: true, usesGps: false, defaultCadence: 70, note: 'Batting, bowling & fielding' },
  { id: 'yoga', name: 'Yoga', category: 'mind_body', met: 3.0, countsSteps: false, usesGps: false, note: 'Hatha / flow' },

  // Cycling family (all suppress steps!)
  { id: 'road_biking', name: 'Road biking', category: 'cycling', met: 8.5, countsSteps: false, usesGps: true, defaultSpeedKmh: 21, note: 'Steps suppressed' },
  { id: 'mountain_biking', name: 'Mountain biking', category: 'cycling', met: 8.5, countsSteps: false, usesGps: true, defaultSpeedKmh: 14, note: 'Trails & climbs' },
  { id: 'utility_biking', name: 'Utility / commute biking', category: 'cycling', met: 6.0, countsSteps: false, usesGps: true, defaultSpeedKmh: 13.5, note: 'Daily city riding' },
  { id: 'stationary_biking', name: 'Stationary biking', category: 'cycling', met: 7.0, countsSteps: false, usesGps: false, note: 'Indoor exercise bike' },
  { id: 'spinning', name: 'Spinning', category: 'cycling', met: 8.5, countsSteps: false, usesGps: false, note: 'High-intensity indoor' },
  { id: 'handcycling', name: 'Handcycling', category: 'cycling', met: 6.0, countsSteps: false, usesGps: true, defaultSpeedKmh: 12 },

  // Cardio / Walking / Running
  { id: 'jogging', name: 'Jogging', category: 'cardio', met: 7.0, countsSteps: true, usesGps: true, defaultSpeedKmh: 7.8, defaultCadence: 148 },
  { id: 'fitness_walking', name: 'Fitness / brisk walking', category: 'cardio', met: 4.5, countsSteps: true, usesGps: true, defaultSpeedKmh: 5.8, defaultCadence: 112 },
  { id: 'treadmill_walking', name: 'Treadmill walking', category: 'cardio', met: 3.8, countsSteps: true, usesGps: false, defaultCadence: 102 },
  { id: 'treadmill_running', name: 'Treadmill running', category: 'cardio', met: 9.0, countsSteps: true, usesGps: false, defaultCadence: 158 },
  { id: 'nordic_walking', name: 'Nordic walking', category: 'cardio', met: 4.8, countsSteps: true, usesGps: true, defaultSpeedKmh: 5.5, defaultCadence: 108 },
  { id: 'sand_running', name: 'Sand running', category: 'cardio', met: 10.5, countsSteps: true, usesGps: true, defaultSpeedKmh: 8.5, defaultCadence: 155 },
  { id: 'stroller_walking', name: 'Stroller walking', category: 'cardio', met: 4.0, countsSteps: true, usesGps: true, defaultSpeedKmh: 4.5, defaultCadence: 96 },
  { id: 'interval_training', name: 'Interval training (HIIT)', category: 'cardio', met: 8.0, countsSteps: true, usesGps: false, defaultCadence: 120 },
  { id: 'jumping_rope', name: 'Jumping rope', category: 'cardio', met: 11.8, countsSteps: true, usesGps: false, defaultCadence: 120, note: 'High burn · 2 pts/min' },
  { id: 'aerobics', name: 'Aerobics', category: 'cardio', met: 6.5, countsSteps: true, usesGps: false, defaultCadence: 120 },
  { id: 'dancing', name: 'Dancing', category: 'cardio', met: 5.0, countsSteps: true, usesGps: false, defaultCadence: 105 },
  { id: 'zumba', name: 'Zumba', category: 'cardio', met: 6.8, countsSteps: true, usesGps: false, defaultCadence: 125 },
  { id: 'elliptical', name: 'Elliptical', category: 'cardio', met: 5.0, countsSteps: true, usesGps: false, defaultCadence: 110 },
  { id: 'stair_climbing', name: 'Stair climbing', category: 'cardio', met: 8.0, countsSteps: true, usesGps: false, defaultCadence: 90 },
  { id: 'stair_climbing_machine', name: 'Stair climbing machine', category: 'cardio', met: 9.0, countsSteps: true, usesGps: false, defaultCadence: 95 },
  { id: 'rowing_machine', name: 'Rowing machine', category: 'cardio', met: 7.0, countsSteps: false, usesGps: false },
  { id: 'ergometer', name: 'Ergometer', category: 'cardio', met: 6.5, countsSteps: false, usesGps: false },
  { id: 'wheelchair', name: 'Wheelchair pushing', category: 'cardio', met: 4.5, countsSteps: false, usesGps: true, defaultSpeedKmh: 5.5 },

  // Strength & Conditioning
  { id: 'weightlifting', name: 'Weightlifting', category: 'strength', met: 5.0, countsSteps: false, usesGps: false, note: 'Barbell & free weights' },
  { id: 'calisthenics', name: 'Calisthenics', category: 'strength', met: 5.0, countsSteps: false, usesGps: false, note: 'Push-ups, pull-ups, dips' },
  { id: 'circuit_training', name: 'Circuit training', category: 'strength', met: 8.0, countsSteps: false, usesGps: false },
  { id: 'kettlebell', name: 'Kettlebell training', category: 'strength', met: 8.5, countsSteps: false, usesGps: false },
  { id: 'p90x', name: 'Home conditioning / CrossFit', category: 'strength', met: 8.0, countsSteps: false, usesGps: false },
  { id: 'gymnastics', name: 'Gymnastics', category: 'strength', met: 3.8, countsSteps: false, usesGps: false },
  { id: 'boxing', name: 'Boxing', category: 'strength', met: 7.8, countsSteps: true, usesGps: false, defaultCadence: 85 },
  { id: 'kickboxing', name: 'Kickboxing', category: 'strength', met: 10.0, countsSteps: true, usesGps: false, defaultCadence: 95 },
  { id: 'martial_arts', name: 'Martial arts', category: 'strength', met: 10.3, countsSteps: true, usesGps: false, defaultCadence: 80 },

  // Sports
  { id: 'football', name: 'Football / Soccer', category: 'sports', met: 7.0, countsSteps: true, usesGps: true, defaultSpeedKmh: 7.0, defaultCadence: 115 },
  { id: 'basketball', name: 'Basketball', category: 'sports', met: 6.5, countsSteps: true, usesGps: false, defaultCadence: 105 },
  { id: 'tennis', name: 'Tennis', category: 'sports', met: 7.3, countsSteps: true, usesGps: false, defaultCadence: 100 },
  { id: 'table_tennis', name: 'Table tennis', category: 'sports', met: 4.0, countsSteps: true, usesGps: false, defaultCadence: 70 },
  { id: 'squash', name: 'Squash', category: 'sports', met: 7.3, countsSteps: true, usesGps: false, defaultCadence: 110 },
  { id: 'racquetball', name: 'Racquetball', category: 'sports', met: 7.0, countsSteps: true, usesGps: false, defaultCadence: 105 },
  { id: 'volleyball', name: 'Volleyball', category: 'sports', met: 4.0, countsSteps: true, usesGps: false, defaultCadence: 70 },
  { id: 'indoor_volleyball', name: 'Indoor volleyball', category: 'sports', met: 3.5, countsSteps: true, usesGps: false, defaultCadence: 65 },
  { id: 'beach_volleyball', name: 'Beach volleyball', category: 'sports', met: 8.0, countsSteps: true, usesGps: false, defaultCadence: 95 },
  { id: 'kabaddi', name: 'Kabaddi', category: 'sports', met: 7.5, countsSteps: true, usesGps: false, defaultCadence: 110 },
  { id: 'hockey', name: 'Hockey / Field hockey', category: 'sports', met: 7.8, countsSteps: true, usesGps: false, defaultCadence: 115 },
  { id: 'rugby', name: 'Rugby', category: 'sports', met: 8.3, countsSteps: true, usesGps: false, defaultCadence: 115 },
  { id: 'baseball', name: 'Baseball', category: 'sports', met: 5.0, countsSteps: true, usesGps: false, defaultCadence: 65 },
  { id: 'softball', name: 'Softball', category: 'sports', met: 5.0, countsSteps: true, usesGps: false, defaultCadence: 65 },
  { id: 'golf', name: 'Golf (walking)', category: 'sports', met: 4.3, countsSteps: true, usesGps: true, defaultSpeedKmh: 3.8, defaultCadence: 75 },
  { id: 'fencing', name: 'Fencing', category: 'sports', met: 6.0, countsSteps: true, usesGps: false, defaultCadence: 80 },
  { id: 'frisbee', name: 'Frisbee / Ultimate', category: 'sports', met: 8.0, countsSteps: true, usesGps: true, defaultSpeedKmh: 6.5, defaultCadence: 110 },
  { id: 'polo', name: 'Polo', category: 'sports', met: 8.0, countsSteps: false, usesGps: false },

  // Outdoor
  { id: 'hiking', name: 'Hiking', category: 'outdoor', met: 6.0, countsSteps: true, usesGps: true, defaultSpeedKmh: 4.0, defaultCadence: 95 },
  { id: 'rock_climbing', name: 'Rock climbing', category: 'outdoor', met: 8.0, countsSteps: false, usesGps: false },
  { id: 'skateboarding', name: 'Skateboarding', category: 'outdoor', met: 5.0, countsSteps: false, usesGps: true, defaultSpeedKmh: 10 },
  { id: 'inline_skating', name: 'Inline skating / rollerblading', category: 'outdoor', met: 7.5, countsSteps: false, usesGps: true, defaultSpeedKmh: 13 },
  { id: 'kick_scooter', name: 'Kick scooter', category: 'outdoor', met: 4.5, countsSteps: false, usesGps: true, defaultSpeedKmh: 10 },
  { id: 'gardening', name: 'Gardening', category: 'outdoor', met: 3.8, countsSteps: true, usesGps: false, defaultCadence: 45 },
  { id: 'paragliding', name: 'Paragliding', category: 'outdoor', met: 3.0, countsSteps: false, usesGps: true, defaultSpeedKmh: 28 },

  // Water
  { id: 'swimming', name: 'Swimming', category: 'water', met: 7.0, countsSteps: false, usesGps: false, defaultSpeedKmh: 2.2 },
  { id: 'pool_swimming', name: 'Pool swimming', category: 'water', met: 7.0, countsSteps: false, usesGps: false },
  { id: 'open_water_swimming', name: 'Open water swimming', category: 'water', met: 8.0, countsSteps: false, usesGps: true, defaultSpeedKmh: 2.4 },
  { id: 'rowing', name: 'Rowing (outdoor)', category: 'water', met: 7.0, countsSteps: false, usesGps: true, defaultSpeedKmh: 7.5 },
  { id: 'kayaking', name: 'Kayaking', category: 'water', met: 5.0, countsSteps: false, usesGps: true, defaultSpeedKmh: 5.5 },
  { id: 'paddle_boarding', name: 'Stand-up paddleboarding', category: 'water', met: 6.0, countsSteps: false, usesGps: true, defaultSpeedKmh: 4.5 },
  { id: 'surfing', name: 'Surfing', category: 'water', met: 3.0, countsSteps: false, usesGps: false },
  { id: 'water_polo', name: 'Water polo', category: 'water', met: 10.0, countsSteps: false, usesGps: false },
  { id: 'diving', name: 'Diving / Scuba', category: 'water', met: 3.0, countsSteps: false, usesGps: false },

  // Mind & Body
  { id: 'surya_namaskar', name: 'Surya Namaskar', category: 'mind_body', met: 4.2, countsSteps: false, usesGps: false, note: 'Dynamic yoga flow' },
  { id: 'power_yoga', name: 'Power / Vinyasa yoga', category: 'mind_body', met: 4.0, countsSteps: false, usesGps: false },
  { id: 'pilates', name: 'Pilates', category: 'mind_body', met: 3.0, countsSteps: false, usesGps: false },
  { id: 'stretching', name: 'Stretching & mobility', category: 'mind_body', met: 2.3, countsSteps: false, usesGps: false },
  { id: 'meditating', name: 'Meditating / Breathwork', category: 'mind_body', met: 1.3, countsSteps: false, usesGps: false, note: '0 Heart Pts · Recovery' },

  // Winter / Misc
  { id: 'skiing', name: 'Skiing', category: 'winter', met: 7.0, countsSteps: false, usesGps: true, defaultSpeedKmh: 22 },
  { id: 'snowboarding', name: 'Snowboarding', category: 'winter', met: 5.3, countsSteps: false, usesGps: true, defaultSpeedKmh: 18 },
  { id: 'other', name: 'Other activity', category: 'popular', met: 4.0, countsSteps: false, usesGps: false },
]

export const ACTIVITY_MAP = new Map<string, ActivityDef>(ACTIVITY_CATALOG.map((a) => [a.id, a]))

export function getActivityDef(id: string): ActivityDef {
  return ACTIVITY_MAP.get(id) ?? ACTIVITY_MAP.get('walking')!
}

/** Google Fit / Tanaka-aligned formula for estimated Maximum Heart Rate. */
export function estimateMaxHr(age = 25): number {
  const safeAge = Math.min(100, Math.max(10, age))
  return Math.round(205.8 - 0.685 * safeAge)
}

/**
 * Dynamic Compendium MET refined by real speed (km/h) for cycling, walking, and running.
 * Avoids flat-rate calorie lies when a user rides leisurely vs sprints hard.
 */
export function dynamicMet(activityId: string, speedKmh?: number): number {
  const def = getActivityDef(activityId)
  if (!speedKmh || !Number.isFinite(speedKmh) || speedKmh <= 0) return def.met

  if (
    activityId === 'biking' ||
    activityId === 'road_biking' ||
    activityId === 'utility_biking' ||
    activityId === 'mountain_biking'
  ) {
    if (speedKmh < 12) return 4.0
    if (speedKmh < 16) return 5.5
    if (speedKmh < 19.2) return 6.8
    if (speedKmh < 22.4) return 8.0
    if (speedKmh < 25.6) return 10.0
    return 12.0
  }

  if (activityId === 'running' || activityId === 'jogging' || activityId === 'treadmill_running') {
    if (speedKmh < 7.5) return 7.0
    if (speedKmh < 8.5) return 8.3
    if (speedKmh < 10.0) return 9.8
    if (speedKmh < 11.5) return 11.0
    if (speedKmh < 13.0) return 12.5
    if (speedKmh < 14.5) return 14.0
    return 16.0
  }

  if (
    activityId === 'walking' ||
    activityId === 'paced_walking' ||
    activityId === 'fitness_walking' ||
    activityId === 'hiking'
  ) {
    if (speedKmh < 3.5) return 2.5
    if (speedKmh < 4.5) return 3.3
    if (speedKmh < 5.3) return 3.8
    if (speedKmh < 6.0) return 4.3
    if (speedKmh < 6.8) return 5.0
    return 6.5
  }

  return def.met
}

/**
 * Exact Google Fit / AHA / WHO Heart Points per minute:
 * 1. If heart rate is provided: 50–69% HRmax → 1 pt/min, >= 70% HRmax → 2 pts/min.
 * 2. If walking/running cadence is provided: 100–129 spm → 1 pt/min, >= 130 spm → 2 pts/min.
 * 3. Otherwise MET-based: 3.0–5.9 METs → 1 pt/min, >= 6.0 METs → 2 pts/min.
 */
export function heartPointsPerMinute(opts: {
  activityId: string
  met: number
  avgHr?: number
  age?: number
  cadence?: number
}): number {
  if (opts.avgHr && opts.avgHr > 35) {
    const hrMax = estimateMaxHr(opts.age ?? 25)
    const pct = opts.avgHr / hrMax
    if (pct >= 0.7) return 2
    if (pct >= 0.5) return 1
    return 0
  }

  const def = getActivityDef(opts.activityId)
  if (def.countsSteps && opts.cadence && opts.cadence > 0) {
    if (opts.cadence >= 130) return 2
    if (opts.cadence >= 100) return 1
    if (opts.met >= 6.0) return 2
    if (opts.met >= 4.0) return 1
    return 0
  }

  // Google Fit awards ~1 Heart Point/min for casual cycling; 2 pts/min when vigorous (>=8.0 MET / fast riding)
  if (def.category === 'cycling') {
    if (opts.met >= 8.0) return 2
    if (opts.met >= 3.0) return 1
    return 0
  }

  if (opts.met >= 6.0) return 2
  if (opts.met >= 3.0) return 1
  return 0
}

/**
 * Exact Compendium energy expenditure formula:
 * - Gross kcal = MET * 3.5 * weightKg / 200 * durationMin (total burned during session)
 * - Net Active kcal = max(0, MET - 1) * 3.5 * weightKg / 200 * durationMin (above resting BMR)
 */
export function estimateActivityCalories(opts: {
  activityId: string
  weightKg: number
  durationSec: number
  speedKmh?: number
  elevationGainM?: number
}): { met: number; activeCalories: number; grossCalories: number } {
  const safeWeight = Math.max(30, opts.weightKg || 70)
  const durationMin = Math.max(0, opts.durationSec) / 60
  const met = dynamicMet(opts.activityId, opts.speedKmh)
  const gross = (met * 3.5 * safeWeight) / 200 * durationMin
  const net = (Math.max(0, met - 1) * 3.5 * safeWeight) / 200 * durationMin
  // Extra climbing cost (~2.5 kcal per 10m climbed per 70kg body)
  const climbBonus =
    opts.elevationGainM && opts.elevationGainM > 0
      ? (opts.elevationGainM / 10) * 2.5 * (safeWeight / 70)
      : 0

  return {
    met,
    activeCalories: Math.round(net + climbBonus),
    grossCalories: Math.round(gross + climbBonus),
  }
}

/**
 * Google Fit-style Move Minutes:
 * Only count real active bouts (>= 30 s with MET >= 1.8 and cadence >= 30 spm when walking).
 * Prevents accidental 5–20 s taps from inflating the day's Move time to 1–2 min.
 */
export function estimateMoveMinutes(opts: {
  durationSec: number
  met: number
  cadence?: number
}): number {
  if (opts.durationSec < 30) return 0
  if (opts.cadence && opts.cadence > 0 && opts.cadence < 30 && opts.met < 2.0) return 0
  if (opts.met < 1.8) return 0
  return Math.round(opts.durationSec / 60)
}

/**
 * Compute all Google Fit–grade metrics for a finished or manual activity.
 */
export function calculateActivitySummary(opts: {
  activityId: string
  durationSec: number
  weightKg: number
  age?: number
  distanceKm?: number
  steps?: number
  avgHr?: number
  elevationGainM?: number
  /** False for live GPS/sensor sessions so 0 km recordings don't fabricate a default cruising speed. */
  useDefaultSpeed?: boolean
}): {
  met: number
  avgSpeedKmh: number
  avgCadence: number
  moveMinutes: number
  heartPoints: number
  activeCalories: number
  grossCalories: number
  steps: number
} {
  const def = getActivityDef(opts.activityId)
  const durationMin = Math.max(0, opts.durationSec) / 60
  const distKm = opts.distanceKm ?? 0
  const useDefault = opts.useDefaultSpeed ?? true
  const avgSpeedKmh =
    distKm > 0 && durationMin > 0
      ? Math.round((distKm / (durationMin / 60)) * 100) / 100
      : useDefault
        ? def.defaultSpeedKmh ?? 0
        : 0

  const effectiveSteps = def.countsSteps ? Math.max(0, Math.round(opts.steps ?? 0)) : 0
  const avgCadence =
    def.countsSteps && effectiveSteps > 0 && durationMin > 0
      ? Math.round(effectiveSteps / durationMin)
      : def.countsSteps && useDefault
        ? def.defaultCadence ?? 0
        : 0

  const { met, activeCalories, grossCalories } = estimateActivityCalories({
    activityId: opts.activityId,
    weightKg: opts.weightKg,
    durationSec: opts.durationSec,
    speedKmh: distKm > 0 ? avgSpeedKmh : undefined,
    elevationGainM: opts.elevationGainM,
  })

  const hpPerMin = heartPointsPerMinute({
    activityId: opts.activityId,
    met,
    avgHr: opts.avgHr,
    age: opts.age,
    cadence: effectiveSteps > 0 ? avgCadence : undefined,
  })
  const heartPoints = Math.round(hpPerMin * Math.floor(durationMin))
  const moveMinutes = estimateMoveMinutes({ durationSec: opts.durationSec, met, cadence: avgCadence })

  return {
    met,
    avgSpeedKmh,
    avgCadence,
    moveMinutes,
    heartPoints,
    activeCalories,
    grossCalories,
    steps: effectiveSteps,
  }
}

/** Daily Heart Points goal (Google Fit default: 20 pts/day ≈ ~140–150/week). */
export const HEART_PT_GOAL_PRESETS = [15, 20, 30, 40, 60] as const
export const WEEKLY_HEART_PT_TARGET = 150

export function getHeartPointGoal(): number {
  const n = Number(localStorage.getItem('heartPtGoal'))
  return Number.isFinite(n) && n >= 5 && n <= 300 ? Math.round(n) : 20
}

export function setHeartPointGoal(goal: number): number {
  const clamped = Math.min(300, Math.max(5, Math.round(goal)))
  localStorage.setItem('heartPtGoal', String(clamped))
  return clamped
}

/**
 * Resting metabolism (Mifflin–St Jeor BMR) elapsed so far today, or full 24h for past days.
 * Shared across Overview, Energy drill-down, and hourly charts so totals always match.
 */
export function computeDailyRestingKcal(
  profile: Pick<Profile, 'weightKg' | 'heightCm' | 'age' | 'sex'> | undefined,
  isToday: boolean,
  now: Date = new Date(),
): number {
  const dailyBmr = profile ? bmr(profile) : 1550
  const frac = isToday
    ? Math.min(1, Math.max(0, (now.getHours() * 60 + now.getMinutes()) / 1440))
    : 1
  return Math.round(dailyBmr * frac)
}

/**
 * Total Energy Expended for a day (Google Fit model: elapsed resting BMR + active burn).
 * For past days, returns full 24h BMR + active burn. For today, scales BMR by elapsed day fraction.
 */
export function computeDailyEnergyExpended(
  profile: Pick<Profile, 'weightKg' | 'heightCm' | 'age' | 'sex'> | undefined,
  activeBurnKcal: number,
  isToday: boolean,
  now: Date = new Date(),
): number {
  return computeDailyRestingKcal(profile, isToday, now) + Math.round(Math.max(0, activeBurnKcal))
}

/** Formats time-of-day label like Google Fit ("Late night bike ride", "Morning walk"). */
export function autoActivityTitle(activityId: string, startedAt: number): string {
  const def = getActivityDef(activityId)
  const h = new Date(startedAt).getHours()
  const tod =
    h >= 22 || h < 5
      ? 'Late night'
      : h < 12
        ? 'Morning'
        : h < 17
          ? 'Afternoon'
          : 'Evening'
  const shortName =
    activityId === 'biking' || activityId === 'road_biking' || activityId === 'utility_biking'
      ? 'bike ride'
      : def.name.toLowerCase()
  return `${tod} ${shortName}`
}

/** Returns Sunday-to-Saturday week dates containing `anchorDate` (YYYY-MM-DD). */
export function getWeekDatesSunSat(anchorDate: string): string[] {
  const [y, m, d] = anchorDate.split('-').map(Number)
  const dt = new Date(y!, (m ?? 1) - 1, d ?? 1)
  const dow = dt.getDay() // 0=Sun
  const start = new Date(dt)
  start.setDate(dt.getDate() - dow)
  const out: string[] = []
  for (let i = 0; i < 7; i++) {
    const cur = new Date(start)
    cur.setDate(start.getDate() + i)
    const yy = cur.getFullYear()
    const mm = String(cur.getMonth() + 1).padStart(2, '0')
    const dd = String(cur.getDate()).padStart(2, '0')
    out.push(`${yy}-${mm}-${dd}`)
  }
  return out
}
