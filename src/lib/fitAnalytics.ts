import type { ActivitySession, StepLog, WalkSession, WorkoutSession } from './db.ts'
import type { DailyFitMetrics } from './fitSummary.ts'
import { SOURCE_META } from './activity.ts'
import { getActivityDef, getWeekDatesSunSat } from './activityCatalog.ts'
import { dateKey, fmtClockTime } from './date.ts'

export type AnalyticsMetric = 'heartPoints' | 'steps' | 'energyExpended'

export interface HourlyBucket {
  /** 0..23 */
  hour: number
  steps: number
  heartPoints: number
  restingKcal: number
  activeKcal: number
  energyExpended: number
  /** Exact timestamp of the strongest event in this hour, for tooltip display (e.g. "19:45"). */
  peakTimestamp?: number
}

export interface MonthWeekRow {
  startDate: string
  endDate: string
  dates: string[]
  steps: number
  heartPoints: number
  restingKcal: number
  activeKcal: number
  energyExpended: number
}

export interface DaySourceRow {
  id: string
  rawId: string
  kind: 'stepLog' | 'activity' | 'walk' | 'workout'
  sourceLabel: string
  title: string
  timestamp: number
  timeLabel: string
  steps: number
  heartPoints: number
  calories: number
  deletable: boolean
}

function distributeAcrossHours(
  startMs: number,
  endMs: number,
  total: number,
  target: number[],
  peakTs: (number | undefined)[],
  referenceDay: string,
) {
  if (total <= 0) return
  const clampedStart = Math.min(startMs, endMs)
  const clampedEnd = Math.max(startMs, endMs)
  const [y, m, d] = referenceDay.split('-').map(Number)
  const dayStart = new Date(y!, (m ?? 1) - 1, d ?? 1, 0, 0, 0, 0).getTime()
  const dayEnd = dayStart + 86_400_000

  const effStart = Math.max(dayStart, clampedStart)
  const effEnd = Math.min(dayEnd - 1, Math.max(effStart, clampedEnd))
  if (effStart >= dayEnd || effEnd < dayStart) return

  const hStart = new Date(effStart).getHours()
  const hEnd = new Date(effEnd).getHours()

  if (hStart === hEnd) {
    target[hStart] = (target[hStart] ?? 0) + total
    peakTs[hStart] = peakTs[hStart] ?? effStart
    return
  }

  const totalSpan = Math.max(1, effEnd - effStart)
  for (let h = hStart; h <= hEnd; h++) {
    const slotStart = dayStart + h * 3_600_000
    const slotEnd = slotStart + 3_600_000
    const overlap = Math.max(0, Math.min(effEnd, slotEnd) - Math.max(effStart, slotStart))
    const share = (overlap / totalSpan) * total
    target[h] = (target[h] ?? 0) + share
    peakTs[h] = peakTs[h] ?? Math.max(effStart, slotStart)
  }
}

/**
 * Build real 24-hour buckets (00:00..23:59) for any YYYY-MM-DD date from actual IndexedDB records.
 * Avoids double-counting steps/burn that were already recorded into `stepLogs` alongside an `ActivitySession`.
 */
export function buildHourlySeriesForDay(opts: {
  date: string
  stepLogs: StepLog[]
  activities: ActivitySession[]
  workouts: WorkoutSession[]
  bmrKcal: number
  isToday?: boolean
  now?: Date
}): HourlyBucket[] {
  const { date, bmrKcal } = opts
  const now = opts.now ?? new Date()
  const currentHour = opts.isToday ? now.getHours() : 23

  const steps = Array<number>(24).fill(0)
  const hp = Array<number>(24).fill(0)
  const resting = Array<number>(24).fill(0)
  const active = Array<number>(24).fill(0)
  const peakTs: (number | undefined)[] = Array<number | undefined>(24).fill(undefined)

  // Baseline resting BMR spread evenly across elapsed hours (current hour scaled by elapsed minutes)
  const bmrPerHour = Math.max(0, bmrKcal) / 24
  for (let h = 0; h <= currentHour; h++) {
    const frac = opts.isToday && h === currentHour ? now.getMinutes() / 60 : 1
    resting[h] = bmrPerHour * frac
  }

  const dayStepLogs = opts.stepLogs.filter((s) => s.date === date)
  const dayActs = opts.activities.filter((a) => a.date === date)
  const dayWos = opts.workouts.filter((w) => dateKey(new Date(w.startedAt)) === date)

  for (const s of dayStepLogs) {
    const h = new Date(s.createdAt).getHours()
    if (h >= 0 && h < 24) {
      steps[h] = (steps[h] ?? 0) + s.steps
      peakTs[h] = peakTs[h] ?? s.createdAt
      if (s.calories && s.calories > 0) {
        active[h] = (active[h] ?? 0) + s.calories
      }
      // If no explicit step-counting ActivitySession exists that day, estimate light hourly HP from brisk logs
      if (!dayActs.some((a) => a.steps > 0) && s.steps >= 350) {
        hp[h] = (hp[h] ?? 0) + Math.floor(s.steps / 350)
      }
    }
  }

  for (const a of dayActs) {
    distributeAcrossHours(a.startedAt, a.endedAt, a.heartPoints, hp, peakTs, date)
    const mirrored =
      a.steps > 0 &&
      dayStepLogs.some((s) => s.note === a.title && Math.abs(s.createdAt - a.endedAt) < 10_000)
    if (!mirrored && a.activeCalories > 0) {
      distributeAcrossHours(a.startedAt, a.endedAt, a.activeCalories, active, peakTs, date)
    }
    // If user had an activity with no matching step log for that day, show its steps too
    if (a.steps > 0 && dayStepLogs.length === 0) {
      distributeAcrossHours(a.startedAt, a.endedAt, a.steps, steps, peakTs, date)
    }
  }

  for (const wo of dayWos) {
    const woHp = Math.max(0, Math.round((wo.durationSec / 60) * 0.65))
    distributeAcrossHours(wo.startedAt, wo.endedAt, woHp, hp, peakTs, date)
    if (wo.caloriesBurned > 0) {
      distributeAcrossHours(wo.startedAt, wo.endedAt, wo.caloriesBurned, active, peakTs, date)
    }
  }

  return Array.from({ length: 24 }, (_, hour) => {
    const restingKcal = Math.round(resting[hour] ?? 0)
    const activeKcal = Math.round(active[hour] ?? 0)
    return {
      hour,
      steps: Math.round(steps[hour] ?? 0),
      heartPoints: Math.round(hp[hour] ?? 0),
      restingKcal,
      activeKcal,
      energyExpended: restingKcal + activeKcal,
      peakTimestamp: peakTs[hour],
    }
  })
}

/**
 * Compute clean human-readable Y-axis scale ticks (0, mid, top) matching Google Fit's gridlines.
 */
export function niceYAxis(values: number[], goal = 0): { max: number; ticks: [number, number, number] } {
  const peak = Math.max(goal, ...values, 1)
  if (peak <= 10) return { max: 10, ticks: [0, 5, 10] }
  if (peak <= 20) return { max: 20, ticks: [0, 10, 20] }
  if (peak <= 50) return { max: 50, ticks: [0, 25, 50] }
  if (peak <= 100) return { max: 100, ticks: [0, 50, 100] }

  const magnitude = Math.pow(10, Math.floor(Math.log10(peak)))
  const norm = peak / magnitude
  let step: number
  if (norm <= 1.1) step = 1.1 * magnitude
  else if (norm <= 1.5) step = 1.5 * magnitude
  else if (norm <= 2) step = 2 * magnitude
  else if (norm <= 2.8) step = 2.8 * magnitude
  else if (norm <= 4) step = 4 * magnitude
  else if (norm <= 5) step = 5 * magnitude
  else if (norm <= 7.5) step = 7.5 * magnitude
  else step = 10 * magnitude

  const top = Math.max(2, Math.ceil(step / 2) * 2)
  return { max: top, ticks: [0, Math.round(top / 2), top] }
}

/**
 * Return Sunday–Saturday week spans overlapping a given month, newest or oldest order.
 */
export function buildMonthWeeksSummary(
  year: number,
  monthIndex: number,
  dailyMap: Map<string, DailyFitMetrics>,
): MonthWeekRow[] {
  const firstOfMonth = new Date(year, monthIndex, 1)
  const lastOfMonth = new Date(year, monthIndex + 1, 0)
  const firstKey = dateKey(firstOfMonth)
  const firstWeek = getWeekDatesSunSat(firstKey)

  const [sy, sm, sd] = firstWeek[0]!.split('-').map(Number)
  const cursor = new Date(sy!, (sm ?? 1) - 1, sd ?? 1)
  const rows: MonthWeekRow[] = []

  while (cursor <= lastOfMonth) {
    const startKey = dateKey(cursor)
    const dates = getWeekDatesSunSat(startKey)
    let steps = 0
    let heartPoints = 0
    let restingKcal = 0
    let activeKcal = 0
    let energyExpended = 0
    for (const d of dates) {
      const m = dailyMap.get(d)
      if (!m) continue
      steps += m.steps
      heartPoints += m.heartPoints
      restingKcal += m.restingCalories
      activeKcal += m.activeCalories
      energyExpended += m.energyExpended
    }
    rows.push({
      startDate: dates[0]!,
      endDate: dates[6]!,
      dates,
      steps,
      heartPoints,
      restingKcal,
      activeKcal,
      energyExpended,
    })
    cursor.setDate(cursor.getDate() + 7)
  }

  return rows
}

/**
 * Auditable list of exact raw records contributing to a single day (powers "See source data").
 */
export function buildSourceDataForDay(opts: {
  date: string
  stepLogs: StepLog[]
  activities: ActivitySession[]
  walks: WalkSession[]
  workouts: WorkoutSession[]
}): DaySourceRow[] {
  const rows: DaySourceRow[] = []

  for (const s of opts.stepLogs) {
    if (s.date !== opts.date) continue
    rows.push({
      id: `sl-${s.id}`,
      rawId: s.id,
      kind: 'stepLog',
      sourceLabel: SOURCE_META[s.source]?.label ?? s.source,
      title: s.note?.trim() || `${SOURCE_META[s.source]?.label ?? s.source} steps`,
      timestamp: s.createdAt,
      timeLabel: fmtClockTime(s.createdAt),
      steps: s.steps,
      heartPoints: 0,
      calories: Math.round(s.calories ?? 0),
      deletable: true,
    })
  }

  for (const a of opts.activities) {
    if (a.date !== opts.date) continue
    const def = getActivityDef(a.type)
    const srcLabel =
      a.source === 'live_gps'
        ? 'Live GPS'
        : a.source === 'live_sensor'
          ? 'Motion sensor'
          : a.source === 'workout_sync'
            ? 'Device sync'
            : 'Manual log'
    rows.push({
      id: `ac-${a.id}`,
      rawId: a.id,
      kind: 'activity',
      sourceLabel: srcLabel,
      title: a.title || def.name,
      timestamp: a.startedAt,
      timeLabel: fmtClockTime(a.startedAt),
      steps: a.steps,
      heartPoints: a.heartPoints,
      calories: a.activeCalories,
      deletable: true,
    })
  }

  const actTimes = opts.activities.filter((a) => a.date === opts.date).map((a) => a.startedAt)
  for (const w of opts.walks) {
    if (w.date !== opts.date) continue
    if (actTimes.some((t) => Math.abs(t - w.startedAt) < 10_000)) continue
    rows.push({
      id: `wk-${w.id}`,
      rawId: w.id,
      kind: 'walk',
      sourceLabel: w.source === 'walk_sensor' ? 'Walk sensor' : 'Manual walk',
      title: w.source === 'walk_sensor' ? 'Recorded walk' : 'Logged walk',
      timestamp: w.startedAt,
      timeLabel: fmtClockTime(w.startedAt),
      steps: w.steps,
      heartPoints: Math.round(Math.max(0, (w.durationSec / 60) * (w.avgCadence >= 130 ? 2 : w.avgCadence >= 100 ? 1 : 0.35))),
      calories: Math.round(w.calories),
      deletable: true,
    })
  }

  for (const wo of opts.workouts) {
    if (dateKey(new Date(wo.startedAt)) !== opts.date) continue
    rows.push({
      id: `wo-${wo.id}`,
      rawId: wo.id,
      kind: 'workout',
      sourceLabel: 'Dietro Workout',
      title: wo.name,
      timestamp: wo.startedAt,
      timeLabel: fmtClockTime(wo.startedAt),
      steps: 0,
      heartPoints: Math.max(0, Math.round((wo.durationSec / 60) * 0.65)),
      calories: Math.round(wo.caloriesBurned ?? 0),
      deletable: false,
    })
  }

  return rows.sort((a, b) => b.timestamp - a.timestamp)
}

/** Formats a clean date-range title like "December 27, 2026 – January 2, 2027" or "December 6 – 12, 2026". */
export function formatWeekRangeTitle(startDate: string, endDate: string): string {
  const [sy, sm, sd] = startDate.split('-').map(Number)
  const [ey, em, ed] = endDate.split('-').map(Number)
  const s = new Date(sy!, (sm ?? 1) - 1, sd ?? 1)
  const e = new Date(ey!, (em ?? 1) - 1, ed ?? 1)
  const sMonth = s.toLocaleDateString('en-US', { month: 'long' })
  const eMonth = e.toLocaleDateString('en-US', { month: 'long' })
  if (sy !== ey) return `${sMonth} ${sd}, ${sy} – ${eMonth} ${ed}, ${ey}`
  if (sm !== em) return `${sMonth} ${sd} – ${eMonth} ${ed}, ${ey}`
  return `${sMonth} ${sd} – ${ed}, ${ey}`
}

/** Formats a full day heading like "Tuesday, November 3, 2026". */
export function formatFullDayTitle(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y!, (m ?? 1) - 1, d ?? 1).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}
