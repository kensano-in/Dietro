import type { ActivitySession, StepLog, WalkSession, WorkoutSession } from './db.ts'
import type { Profile } from './goals.ts'
import { aggregateStepsByDay } from './activity.ts'
import { computeDailyRestingKcal, getWeekDatesSunSat } from './activityCatalog.ts'
import { dateKey } from './date.ts'

export interface DailyFitMetrics {
  date: string
  steps: number
  heartPoints: number
  moveMinutes: number
  distanceKm: number
  activeCalories: number
  /** Mifflin–St Jeor resting BMR elapsed so far today (or full 24 h for past days). */
  restingCalories: number
  /** Google Fit-style Energy Expended = restingCalories + activeCalories */
  energyExpended: number
  /** True when user hit both Heart Points and Steps daily goals */
  hitBothGoals: boolean
  hitHeartGoal: boolean
  hitStepGoal: boolean
}

export interface UnifiedJournalItem {
  id: string
  kind: 'activity' | 'walk' | 'strength'
  type: string
  title: string
  date: string
  startedAt: number
  endedAt: number
  durationSec: number
  heartPoints: number
  distanceKm: number
  steps: number
  calories: number
  moveMinutes: number
  hasRoute: boolean
  needsConfirmation: boolean
  detectedType?: string
  rawActivity?: ActivitySession
  rawWalk?: WalkSession
  rawWorkout?: WorkoutSession
}

/**
 * Unifies stepLogs, logged/GPS activities, and gym workoutSessions by day
 * without double-counting steps or distance that were already saved to stepLogs.
 */
export function buildDailyFitMap(opts: {
  stepLogs: StepLog[]
  activities: ActivitySession[]
  workouts: WorkoutSession[]
  profile?: Profile
  stepGoal: number
  heartPtGoal: number
  strideCm: number
  today?: string
  now?: Date
}): Map<string, DailyFitMetrics> {
  const today = opts.today ?? dateKey()
  const now = opts.now ?? new Date()
  const weightKg = opts.profile?.weightKg ?? 70
  const stepDayMap = aggregateStepsByDay(opts.stepLogs, weightKg, opts.strideCm)

  const dates = new Set<string>([today])
  for (const d of stepDayMap.keys()) dates.add(d)
  for (const a of opts.activities) dates.add(a.date)
  for (const w of opts.workouts) dates.add(dateKey(new Date(w.startedAt)))

  const actByDate = new Map<string, ActivitySession[]>()
  for (const a of opts.activities) {
    const arr = actByDate.get(a.date) ?? []
    arr.push(a)
    actByDate.set(a.date, arr)
  }

  const woByDate = new Map<string, WorkoutSession[]>()
  for (const w of opts.workouts) {
    const d = dateKey(new Date(w.startedAt))
    const arr = woByDate.get(d) ?? []
    arr.push(w)
    woByDate.set(d, arr)
  }

  const stepLogsByDate = new Map<string, StepLog[]>()
  for (const s of opts.stepLogs) {
    const arr = stepLogsByDate.get(s.date) ?? []
    arr.push(s)
    stepLogsByDate.set(s.date, arr)
  }

  const out = new Map<string, DailyFitMetrics>()
  for (const date of dates) {
    const stepAgg = stepDayMap.get(date)
    const dayStepLogs = stepLogsByDate.get(date) ?? []
    const acts = actByDate.get(date) ?? []
    const wos = woByDate.get(date) ?? []

    const steps = stepAgg?.steps ?? 0
    // Non-step activities (cycling, swimming, yoga, etc.) contribute distance/burn/HP/moveMin cleanly
    const extraDistKm = acts
      .filter((a) => a.steps === 0 && a.distanceKm > 0)
      .reduce((acc, a) => acc + a.distanceKm, 0)
    const distanceKm = Math.round(((stepAgg?.distanceKm ?? 0) + extraDistKm) * 100) / 100

    const actHp = acts.reduce((acc, a) => acc + a.heartPoints, 0)
    // Strength workouts earn ~1 Heart Point per ~1.5-2 active minutes (moderate resistance training ~4.5 MET)
    const woHp = wos.reduce((acc, w) => acc + Math.max(0, Math.round((w.durationSec / 60) * 0.65)), 0)
    // If user walked briskly with no explicit ActivitySession logged for those steps, estimate light HP from high-volume steps (>2.5k)
    const stepOnlyHp =
      acts.some((a) => a.steps > 0) ? 0 : Math.floor(Math.max(0, (steps - 2500) / 350))
    const heartPoints = Math.round(actHp + woHp + stepOnlyHp)

    // Cap stored moveMinutes by real duration so legacy 10 s test sessions never show fake 1–2 min.
    const actMoveMin = acts.reduce(
      (acc, a) => acc + (a.durationSec < 30 ? 0 : Math.min(a.moveMinutes, Math.max(0, Math.round(a.durationSec / 60)))),
      0,
    )
    const woMoveMin = wos.reduce(
      (acc, w) => acc + (w.durationSec < 30 ? 0 : Math.round((w.durationSec / 60) * 0.7)),
      0,
    )
    const stepMoveMin = acts.some((a) => a.steps > 0) ? 0 : stepAgg?.activeMin ?? 0
    const moveMinutes = Math.round(actMoveMin + woMoveMin + stepMoveMin)

    const stepBurn = stepAgg?.calories ?? 0
    const nonStepActBurn = acts.filter((a) => a.steps === 0).reduce((acc, a) => acc + a.activeCalories, 0)
    // Include step-based activities whose active calories aren't already mirrored into stepLogs
    const unmatchedStepActBurn = acts
      .filter((a) => {
        if (a.steps <= 0 || a.activeCalories <= 0) return false
        return !dayStepLogs.some((s) => s.note === a.title && Math.abs(s.createdAt - a.endedAt) < 10_000)
      })
      .reduce((acc, a) => acc + a.activeCalories, 0)
    const woBurn = wos.reduce((acc, w) => acc + (w.caloriesBurned ?? 0), 0)
    const activeCalories = Math.round(stepBurn + nonStepActBurn + unmatchedStepActBurn + woBurn)
    const restingCalories = computeDailyRestingKcal(opts.profile, date === today, now)
    const energyExpended = restingCalories + activeCalories

    const hitHeartGoal = heartPoints >= opts.heartPtGoal
    const hitStepGoal = steps >= opts.stepGoal

    out.set(date, {
      date,
      steps,
      heartPoints,
      moveMinutes,
      distanceKm,
      activeCalories,
      restingCalories,
      energyExpended,
      hitHeartGoal,
      hitStepGoal,
      hitBothGoals: hitHeartGoal && hitStepGoal,
    })
  }
  return out
}

export function buildWeeklyHeartPoints(
  dailyMap: Map<string, DailyFitMetrics>,
  anchorDate: string,
): { dates: string[]; total: number; daily: DailyFitMetrics[] } {
  const dates = getWeekDatesSunSat(anchorDate)
  const daily = dates.map((d) => dailyMap.get(d) ?? {
    date: d,
    steps: 0,
    heartPoints: 0,
    moveMinutes: 0,
    distanceKm: 0,
    activeCalories: 0,
    restingCalories: 0,
    energyExpended: 0,
    hitBothGoals: false,
    hitHeartGoal: false,
    hitStepGoal: false,
  })
  const total = daily.reduce((acc, d) => acc + d.heartPoints, 0)
  return { dates, total, daily }
}

/** Merges ActivitySessions, legacy WalkSessions (without duplicate ActivitySession), and Strength Workouts into one chronological journal. */
export function buildUnifiedJournal(
  activities: ActivitySession[],
  walks: WalkSession[],
  workouts: WorkoutSession[],
): UnifiedJournalItem[] {
  const items: UnifiedJournalItem[] = []
  const actTimes = activities.map((a) => a.startedAt)

  for (const a of activities) {
    items.push({
      id: `act-${a.id}`,
      kind: 'activity',
      type: a.type,
      title: a.title,
      date: a.date,
      startedAt: a.startedAt,
      endedAt: a.endedAt,
      durationSec: a.durationSec,
      heartPoints: a.heartPoints,
      distanceKm: a.distanceKm,
      steps: a.steps,
      calories: a.activeCalories,
      moveMinutes: a.moveMinutes,
      hasRoute: Boolean(a.route && a.route.length >= 2),
      needsConfirmation: Boolean(a.detectedType && a.detectedType !== a.type && !a.detectionConfirmed),
      detectedType: a.detectedType,
      rawActivity: a,
    })
  }

  for (const w of walks) {
    // Avoid duplicating a walk that already has a matching ActivitySession
    if (actTimes.some((t) => Math.abs(t - w.startedAt) < 10_000)) continue
    items.push({
      id: `walk-${w.id}`,
      kind: 'walk',
      type: 'walking',
      title: w.source === 'walk_sensor' ? 'Recorded walk' : 'Logged walk',
      date: w.date,
      startedAt: w.startedAt,
      endedAt: w.endedAt,
      durationSec: w.durationSec,
      heartPoints: Math.round(Math.max(0, (w.durationSec / 60) * (w.avgCadence >= 130 ? 2 : w.avgCadence >= 100 ? 1 : 0.35))),
      distanceKm: w.distanceKm,
      steps: w.steps,
      calories: w.calories,
      moveMinutes: w.durationSec < 30 ? 0 : Math.round(w.durationSec / 60),
      hasRoute: false,
      needsConfirmation: false,
      rawWalk: w,
    })
  }

  for (const wo of workouts) {
    const d = dateKey(new Date(wo.startedAt))
    const durMin = wo.durationSec < 30 ? 0 : Math.round(wo.durationSec / 60)
    items.push({
      id: `wo-${wo.id}`,
      kind: 'strength',
      type: 'strength_training',
      title: wo.name,
      date: d,
      startedAt: wo.startedAt,
      endedAt: wo.endedAt,
      durationSec: wo.durationSec,
      heartPoints: Math.round(durMin * 0.65),
      distanceKm: 0,
      steps: 0,
      calories: Math.round(wo.caloriesBurned ?? 0),
      moveMinutes: Math.round(durMin * 0.7),
      hasRoute: false,
      needsConfirmation: false,
      rawWorkout: wo,
    })
  }

  return items.sort((a, b) => b.startedAt - a.startedAt)
}
