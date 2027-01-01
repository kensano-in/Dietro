import { describe, expect, it } from 'vitest'
import type { ActivitySession, StepLog, WalkSession, WorkoutSession } from '../src/lib/db.ts'
import type { DailyFitMetrics } from '../src/lib/fitSummary.ts'
import {
  buildHourlySeriesForDay,
  buildMonthWeeksSummary,
  buildSourceDataForDay,
  formatFullDayTitle,
  formatWeekRangeTitle,
  niceYAxis,
} from '../src/lib/fitAnalytics.ts'

function localMs(date: string, hour: number, minute = 0): number {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y!, (m ?? 1) - 1, d ?? 1, hour, minute, 0, 0).getTime()
}

describe('fitAnalytics', () => {
  it('builds 24 hourly buckets and spreads BMR across elapsed hours only when isToday', () => {
    const date = '2026-12-31'
    const now = new Date(2026, 11, 31, 10, 30, 0)
    const series = buildHourlySeriesForDay({
      date,
      stepLogs: [],
      activities: [],
      workouts: [],
      bmrKcal: 2400,
      isToday: true,
      now,
    })

    expect(series).toHaveLength(24)
    expect(series[0]!.restingKcal).toBe(100)
    expect(series[0]!.energyExpended).toBe(100)
    // 10:30 scales the current hour by 30/60 = 0.5
    expect(series[10]!.restingKcal).toBe(50)
    expect(series[10]!.energyExpended).toBe(50)
    expect(series[11]!.energyExpended).toBe(0)
    expect(series[23]!.energyExpended).toBe(0)
    // Sum matches exact elapsed BMR (10.5 / 24 * 2400 = 1050)
    expect(series.reduce((acc, b) => acc + b.restingKcal, 0)).toBe(1050)
  })

  it('distributes multi-hour activities proportionally without double-counting step logs', () => {
    const date = '2026-12-20'
    const stepLogs: StepLog[] = [
      {
        id: 'sl-1',
        date,
        steps: 2000,
        source: 'manual',
        calories: 80,
        createdAt: localMs(date, 9, 15),
      },
    ]
    const activities: ActivitySession[] = [
      {
        id: 'ac-1',
        date,
        type: 'walking',
        title: 'Long walk',
        startedAt: localMs(date, 9, 30),
        endedAt: localMs(date, 10, 30),
        durationSec: 3600,
        moveMinutes: 55,
        steps: 2000,
        distanceKm: 1.5,
        activeCalories: 80,
        grossCalories: 150,
        avgSpeedKmh: 1.5,
        met: 3.5,
        heartPoints: 40,
        source: 'live_sensor',
      },
    ]

    const series = buildHourlySeriesForDay({
      date,
      stepLogs,
      activities,
      workouts: [],
      bmrKcal: 0,
    })

    // Steps must come from stepLogs only (no double-count with activity)
    expect(series.reduce((acc, b) => acc + b.steps, 0)).toBe(2000)
    expect(series[9]!.steps).toBe(2000)
    expect(series[10]!.steps).toBe(0)
    expect(series[9]!.peakTimestamp).toBe(localMs(date, 9, 15))

    // Activity heart points split evenly 50/50 across 09:30-10:00 and 10:00-10:30
    expect(series[9]!.heartPoints).toBe(20)
    expect(series[10]!.heartPoints).toBe(20)
  })

  it('falls back to ActivitySession steps when no stepLogs exist and includes workouts', () => {
    const date = '2026-12-18'
    const activities: ActivitySession[] = [
      {
        id: 'ac-2',
        date,
        type: 'running',
        title: 'Morning run',
        startedAt: localMs(date, 7, 10),
        endedAt: localMs(date, 7, 40),
        durationSec: 1800,
        moveMinutes: 30,
        steps: 3200,
        distanceKm: 3.1,
        activeCalories: 240,
        grossCalories: 290,
        avgSpeedKmh: 6.2,
        met: 8.0,
        heartPoints: 50,
        source: 'live_gps',
      },
    ]
    const workouts: WorkoutSession[] = [
      {
        id: 'wo-1',
        name: 'Upper Power',
        startedAt: localMs(date, 18, 0),
        endedAt: localMs(date, 19, 0),
        durationSec: 3600,
        totalVolumeKg: 5200,
        completedSets: 16,
        caloriesBurned: 300,
        exercises: [],
      },
    ]

    const series = buildHourlySeriesForDay({
      date,
      stepLogs: [],
      activities,
      workouts,
      bmrKcal: 0,
    })

    expect(series[7]!.steps).toBe(3200)
    expect(series[7]!.heartPoints).toBe(50)
    expect(series[18]!.energyExpended).toBe(300)
    expect(series[18]!.heartPoints).toBe(Math.round(60 * 0.65))
  })

  it('computes clean Y-axis ticks respecting both values and goal', () => {
    expect(niceYAxis([2, 4], 8)).toEqual({ max: 10, ticks: [0, 5, 10] })
    const axis = niceYAxis([1200, 3400], 8000)
    expect(axis.ticks[0]).toBe(0)
    expect(axis.ticks[2]).toBe(axis.max)
    expect(axis.max).toBeGreaterThanOrEqual(8000)
    expect(axis.ticks[1]).toBe(Math.round(axis.max / 2))
  })

  it('builds overlapping Sun-Sat week rows for a month and sums daily metrics', () => {
    const dailyMap = new Map<string, DailyFitMetrics>([
      [
        '2026-12-01',
        {
          date: '2026-12-01',
          steps: 4000,
          heartPoints: 20,
          moveMinutes: 35,
          distanceKm: 3,
          activeCalories: 180,
          restingCalories: 1720,
          energyExpended: 1900,
          hitBothGoals: false,
          hitHeartGoal: false,
          hitStepGoal: false,
        },
      ],
      [
        '2026-12-02',
        {
          date: '2026-12-02',
          steps: 6000,
          heartPoints: 30,
          moveMinutes: 50,
          distanceKm: 4.5,
          activeCalories: 260,
          restingCalories: 1840,
          energyExpended: 2100,
          hitBothGoals: false,
          hitHeartGoal: true,
          hitStepGoal: false,
        },
      ],
    ])

    const weeks = buildMonthWeeksSummary(2026, 11, dailyMap)
    expect(weeks.length).toBeGreaterThanOrEqual(4)
    expect(weeks[0]!.dates).toHaveLength(7)
    expect(weeks[0]!.steps).toBe(10000)
    expect(weeks[0]!.heartPoints).toBe(50)
    expect(weeks[0]!.restingKcal).toBe(3560)
    expect(weeks[0]!.activeKcal).toBe(440)
    expect(weeks[0]!.energyExpended).toBe(4000)
  })

  it('builds auditable source rows, dedupes matching walks, and marks workouts non-deletable', () => {
    const date = '2026-12-22'
    const start = localMs(date, 17, 0)
    const stepLogs: StepLog[] = [
      { id: 's1', date, steps: 500, source: 'manual', createdAt: localMs(date, 12, 0) },
    ]
    const activities: ActivitySession[] = [
      {
        id: 'a1',
        date,
        type: 'walking',
        title: 'Evening Walk',
        startedAt: start,
        endedAt: start + 1800_000,
        durationSec: 1800,
        moveMinutes: 30,
        steps: 2200,
        distanceKm: 1.7,
        activeCalories: 110,
        grossCalories: 160,
        avgSpeedKmh: 3.4,
        met: 3.8,
        heartPoints: 25,
        source: 'live_sensor',
      },
    ]
    const walks: WalkSession[] = [
      {
        id: 'w-dup',
        date,
        startedAt: start + 3000,
        endedAt: start + 1800_000,
        durationSec: 1800,
        steps: 2200,
        distanceKm: 1.7,
        calories: 110,
        avgCadence: 115,
        source: 'walk_sensor',
      },
      {
        id: 'w-unique',
        date,
        startedAt: localMs(date, 8, 0),
        endedAt: localMs(date, 8, 20),
        durationSec: 1200,
        steps: 1400,
        distanceKm: 1.0,
        calories: 65,
        avgCadence: 105,
        source: 'walk_sensor',
      },
    ]
    const workouts: WorkoutSession[] = [
      {
        id: 'wo1',
        name: 'Leg Day',
        startedAt: localMs(date, 19, 0),
        endedAt: localMs(date, 20, 0),
        durationSec: 3600,
        totalVolumeKg: 10000,
        completedSets: 20,
        caloriesBurned: 420,
        exercises: [],
      },
    ]

    const rows = buildSourceDataForDay({ date, stepLogs, activities, walks, workouts })
    expect(rows.map((r) => r.rawId)).toEqual(['wo1', 'a1', 's1', 'w-unique'])
    expect(rows[0]!.deletable).toBe(false)
    expect(rows[1]!.deletable).toBe(true)
    expect(rows[1]!.sourceLabel).toBe('Motion sensor')
  })

  it('formats week ranges and full day titles cleanly', () => {
    expect(formatWeekRangeTitle('2026-12-06', '2026-12-12')).toBe('December 6 – 12, 2026')
    expect(formatWeekRangeTitle('2026-11-29', '2026-12-05')).toBe('November 29 – December 5, 2026')
    expect(formatWeekRangeTitle('2026-12-27', '2027-01-02')).toBe('December 27, 2026 – January 2, 2027')
    expect(formatFullDayTitle('2026-11-03')).toBe('Tuesday, November 3, 2026')
  })

  it('keeps 21 steps + brief 10s bike test honest (0m move time, ~1 kcal active, exact resting BMR match)', async () => {
    const { calculateActivitySummary, computeDailyRestingKcal } = await import('../src/lib/activityCatalog.ts')
    const { buildDailyFitMap } = await import('../src/lib/fitSummary.ts')
    const { bmr } = await import('../src/lib/goals.ts')

    const ride = calculateActivitySummary({
      activityId: 'biking',
      durationSec: 10,
      weightKg: 70,
      distanceKm: 0,
      useDefaultSpeed: false,
    })
    expect(ride.moveMinutes).toBe(0)
    expect(ride.avgSpeedKmh).toBe(0)
    expect(ride.heartPoints).toBe(0)
    expect(ride.activeCalories).toBe(1)

    const date = '2027-01-01'
    const now = new Date(2027, 0, 1, 13, 4, 0)
    const profile = { age: 25, sex: 'male' as const, heightCm: 170, weightKg: 70, activity: 'moderate' as const, goal: 'maintain' as const }
    const stepLogs: StepLog[] = [
      { id: 's21', date, steps: 21, source: 'walk_sensor', createdAt: localMs(date, 4, 44) },
    ]
    const activities: ActivitySession[] = [
      {
        id: 'b10',
        date,
        type: 'biking',
        title: 'Morning bike ride',
        startedAt: localMs(date, 8, 21),
        endedAt: localMs(date, 8, 21) + 10_000,
        durationSec: 10,
        moveMinutes: ride.moveMinutes,
        heartPoints: ride.heartPoints,
        distanceKm: 0,
        steps: 0,
        activeCalories: ride.activeCalories,
        grossCalories: ride.grossCalories,
        avgSpeedKmh: ride.avgSpeedKmh,
        met: ride.met,
        source: 'live_sensor',
      },
    ]

    const map = buildDailyFitMap({
      stepLogs,
      activities,
      workouts: [],
      profile,
      stepGoal: 8000,
      heartPtGoal: 20,
      strideCm: 71,
      today: date,
      now,
    })
    const day = map.get(date)!
    const expectedResting = computeDailyRestingKcal(profile, true, now)
    expect(day.steps).toBe(21)
    expect(day.moveMinutes).toBe(0)
    expect(day.activeCalories).toBe(2) // 1 kcal steps + 1 kcal 10s ride
    expect(day.restingCalories).toBe(expectedResting)
    expect(day.energyExpended).toBe(expectedResting + day.activeCalories)

    const hourly = buildHourlySeriesForDay({
      date,
      stepLogs,
      activities,
      workouts: [],
      bmrKcal: Math.round(bmr(profile)),
      isToday: true,
      now,
    })
    const hourlyRestingSum = hourly.reduce((s, b) => s + b.restingKcal, 0)
    expect(Math.abs(hourlyRestingSum - expectedResting)).toBeLessThanOrEqual(8)
  })
})
