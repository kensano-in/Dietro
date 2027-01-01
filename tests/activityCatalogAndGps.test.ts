import { describe, expect, it } from 'vitest'
import {
  ACTIVITY_CATALOG,
  autoActivityTitle,
  calculateActivitySummary,
  computeDailyEnergyExpended,
  dynamicMet,
  estimateActivityCalories,
  estimateMaxHr,
  getWeekDatesSunSat,
  heartPointsPerMinute,
} from '../src/lib/activityCatalog.ts'
import {
  RhythmicStepDetector,
  acceptGpsPoint,
  analyzeGpsRoute,
  classifyMotionState,
  downsampleRoute,
  formatPaceMinKm,
  haversineMeters,
  type GpsTrackPoint,
} from '../src/lib/motionGps.ts'
import {
  buildDailyFitMap,
  buildUnifiedJournal,
  buildWeeklyHeartPoints,
} from '../src/lib/fitSummary.ts'
import type { ActivitySession, StepLog, WalkSession, WorkoutSession } from '../src/lib/db.ts'

describe('activityCatalog math (AHA / WHO / Compendium)', () => {
  it('ships 65+ activities and marks cycling/water/strength/yoga as non-step-counting', () => {
    expect(ACTIVITY_CATALOG.length).toBeGreaterThanOrEqual(65)
    for (const id of ['biking', 'road_biking', 'mountain_biking', 'stationary_biking', 'swimming', 'yoga', 'strength_training']) {
      const def = ACTIVITY_CATALOG.find((a) => a.id === id)
      expect(def, id).toBeDefined()
      expect(def?.countsSteps, `${id}.countsSteps`).toBe(false)
    }
  })

  it('calculates HRmax with Tanaka/Google Fit formula and clamps age safely', () => {
    expect(estimateMaxHr(20)).toBe(Math.round(205.8 - 0.685 * 20))
    expect(estimateMaxHr(40)).toBe(Math.round(205.8 - 0.685 * 40))
    expect(estimateMaxHr(3)).toBe(estimateMaxHr(10))
    expect(estimateMaxHr(140)).toBe(estimateMaxHr(100))
  })

  it('adjusts MET dynamically based on real speed for biking, running, and walking', () => {
    expect(dynamicMet('biking', 10)).toBe(4.0)
    expect(dynamicMet('biking', 14)).toBe(5.5)
    expect(dynamicMet('biking', 18)).toBe(6.8)
    expect(dynamicMet('biking', 21)).toBe(8.0)
    expect(dynamicMet('biking', 27)).toBe(12.0)

    expect(dynamicMet('running', 7)).toBe(7.0)
    expect(dynamicMet('running', 9.5)).toBe(9.8)
    expect(dynamicMet('running', 15)).toBe(16.0)

    expect(dynamicMet('walking', 3)).toBe(2.5)
    expect(dynamicMet('walking', 5.0)).toBe(3.8)
    expect(dynamicMet('walking', 6.5)).toBe(5.0)
  })

  it('awards Heart Points by HR% first, then cadence, then cycling/MET rules', () => {
    // HRmax at age 30 = round(205.8 - 20.55) = 185
    expect(heartPointsPerMinute({ activityId: 'walking', met: 3.5, avgHr: 140, age: 30 })).toBe(2) // ~75.7%
    expect(heartPointsPerMinute({ activityId: 'walking', met: 3.5, avgHr: 110, age: 30 })).toBe(1) // ~59.5%
    expect(heartPointsPerMinute({ activityId: 'walking', met: 3.5, avgHr: 80, age: 30 })).toBe(0)

    // Cadence priority for step-based activities
    expect(heartPointsPerMinute({ activityId: 'walking', met: 3.5, cadence: 105 })).toBe(1)
    expect(heartPointsPerMinute({ activityId: 'running', met: 9.0, cadence: 145 })).toBe(2)
    expect(heartPointsPerMinute({ activityId: 'walking', met: 2.5, cadence: 70 })).toBe(0)

    // Cycling gets 1 pt/min moderate, 2 pts/min vigorous (>= 8.0 MET)
    expect(heartPointsPerMinute({ activityId: 'biking', met: 6.8 })).toBe(1)
    expect(heartPointsPerMinute({ activityId: 'biking', met: 8.5 })).toBe(2)
    expect(heartPointsPerMinute({ activityId: 'meditating', met: 1.3 })).toBe(0)
  })

  it('strictly zeros steps for biking, swimming, and yoga and adds elevation climb cost', () => {
    const ride = calculateActivitySummary({
      activityId: 'biking',
      durationSec: 1800,
      weightKg: 70,
      distanceKm: 9,
      steps: 1500, // bogus leaked steps MUST be suppressed to 0
      elevationGainM: 100,
    })
    expect(ride.steps).toBe(0)
    expect(ride.avgSpeedKmh).toBe(18)
    expect(ride.heartPoints).toBe(30) // 18 km/h -> 6.8 MET -> 1 pt/min * 30
    expect(ride.moveMinutes).toBe(30)
    expect(ride.grossCalories).toBeGreaterThan(ride.activeCalories)

    const swim = calculateActivitySummary({
      activityId: 'swimming',
      durationSec: 1200,
      weightKg: 70,
      steps: 500,
    })
    expect(swim.steps).toBe(0)

    const yoga = calculateActivitySummary({
      activityId: 'yoga',
      durationSec: 1800,
      weightKg: 70,
      steps: 300,
    })
    expect(yoga.steps).toBe(0)

    const flat = estimateActivityCalories({ activityId: 'walking', weightKg: 70, durationSec: 1800 })
    const climb = estimateActivityCalories({ activityId: 'walking', weightKg: 70, durationSec: 1800, elevationGainM: 100 })
    expect(climb.activeCalories - flat.activeCalories).toBe(25)
  })

  it('computes daily energy expended from elapsed BMR for today and full BMR for past days', () => {
    const profile = { weightKg: 70, heightCm: 175, age: 25, sex: 'male' as const }
    const midday = new Date(2026, 11, 31, 12, 0, 0)
    const todayEnergy = computeDailyEnergyExpended(profile, 300, true, midday)
    const pastEnergy = computeDailyEnergyExpended(profile, 300, false, midday)
    expect(pastEnergy).toBeGreaterThan(todayEnergy)
    // At noon (50% of day), elapsed BMR should be roughly half of full BMR
    expect(Math.abs((todayEnergy - 300) - (pastEnergy - 300) * 0.5)).toBeLessThanOrEqual(2)
  })

  it('builds time-of-day activity titles and Sun–Sat week ranges', () => {
    expect(autoActivityTitle('biking', new Date(2026, 11, 31, 23, 15).getTime())).toBe('Late night bike ride')
    expect(autoActivityTitle('walking', new Date(2026, 11, 31, 7, 30).getTime())).toBe('Morning walking')
    const week = getWeekDatesSunSat('2026-12-31') // Thursday
    expect(week).toHaveLength(7)
    expect(week[0]).toBe('2026-12-27') // Sunday
    expect(week[6]).toBe('2027-01-02') // Saturday
  })
})

describe('motionGps filtering, route analysis, and step suppression', () => {
  it('computes haversine distance accurately and rejects bad GPS fixes', () => {
    // 0.001 degree latitude is ~111.19 m
    const d = haversineMeters(28.6139, 77.2090, 28.6149, 77.2090)
    expect(d).toBeGreaterThan(109)
    expect(d).toBeLessThan(113)

    const p0: GpsTrackPoint = { lat: 28.6139, lng: 77.2090, ts: 1000, accuracyM: 8 }
    expect(acceptGpsPoint(null, p0).accepted).toBe(true)

    // Low accuracy fix rejected
    expect(acceptGpsPoint(p0, { lat: 28.6145, lng: 77.2090, ts: 6000, accuracyM: 80 })).toMatchObject({
      accepted: false,
      reason: 'low_accuracy',
    })

    // Stationary drift jitter rejected
    expect(acceptGpsPoint(p0, { lat: 28.61391, lng: 77.2090, ts: 3000, accuracyM: 6, speedMs: 0.2 })).toMatchObject({
      accepted: false,
      reason: 'jitter',
    })

    // Teleport spike rejected (~11 km in 2 seconds)
    expect(acceptGpsPoint(p0, { lat: 28.7139, lng: 77.2090, ts: 3000, accuracyM: 6 })).toMatchObject({
      accepted: false,
      reason: 'spike',
    })

    // Clean movement accepted
    const good = acceptGpsPoint(p0, { lat: 28.6141, lng: 77.2090, ts: 6000, accuracyM: 6, speedMs: 4.5 })
    expect(good.accepted).toBe(true)
    expect(good.deltaMeters).toBeGreaterThan(18)
  })

  it('analyzes route distance, elevation hysteresis, 1 km splits, and trailing partial split', () => {
    const startTs = 1_700_000_000_000
    const pts: GpsTrackPoint[] = []
    // ~2.4 km straight north (~0.0216 deg lat) in 12 minutes (200m/min = 12 km/h)
    const steps = 24
    for (let i = 0; i <= steps; i++) {
      const frac = i / steps
      // Include +/- 1.5m altitude noise plus a real 10m climb
      const alt = 200 + frac * 10 + (i % 2 === 0 ? 1.2 : -1.2)
      pts.push({
        lat: 28.6000 + frac * 0.0216,
        lng: 77.2000,
        alt,
        ts: startTs + i * 30_000,
        speedMs: 3.33,
      })
    }
    const analysis = analyzeGpsRoute(pts)
    expect(analysis.distanceKm).toBeGreaterThan(2.3)
    expect(analysis.distanceKm).toBeLessThan(2.5)
    expect(analysis.splits.length).toBe(3) // 1 km, 2 km, trailing partial
    expect(analysis.splits[0]?.distanceKm).toBe(1)
    expect(analysis.splits[1]?.distanceKm).toBe(2)
    expect(analysis.splits[2]?.distanceKm).toBeGreaterThan(2.2)
    expect(analysis.elevationGainM).toBeGreaterThanOrEqual(8)
    expect(analysis.elevationGainM).toBeLessThanOrEqual(16)
    expect(analysis.speedSamples.length).toBeGreaterThan(3)
    expect(analysis.elevationSamples.length).toBeGreaterThan(3)

    expect(formatPaceMinKm(12)).toBe('5:00 /km')
    expect(formatPaceMinKm(0)).toBe('—')
    expect(downsampleRoute(pts, 10)).toHaveLength(10)
  })

  it('classifies cycling and vehicle states accurately to suppress phantom steps', () => {
    expect(classifyMotionState({ gpsSpeedKmh: 38, cadenceSpm: 0 })).toBe('vehicle')
    expect(classifyMotionState({ gpsSpeedKmh: 16, cadenceSpm: 20 })).toBe('cycling')
    expect(classifyMotionState({ gpsSpeedKmh: 9.5, cadenceSpm: 40 })).toBe('cycling')
    expect(classifyMotionState({ gpsSpeedKmh: 10, cadenceSpm: 160 })).toBe('running')
    expect(classifyMotionState({ gpsSpeedKmh: 4.8, cadenceSpm: 105 })).toBe('walking')
    expect(classifyMotionState({ gpsSpeedKmh: 0.3, cadenceSpm: 0 })).toBe('still')
  })

  it('locks onto steady walking rhythm with a 4-step confirmation gate and suppresses when cycling', () => {
    const det = new RhythmicStepDetector('normal')
    for (let t = 0; t < 500; t += 20) det.sample(0, 9.81, 0, t)

    // First few regular steps remain buffered until the 4th step unlocks all 4 at once
    const emitted: number[] = []
    let total = 0
    for (let t = 500; t < 5500; t += 20) {
      const wave = 3.2 * Math.sin((2 * Math.PI * (t - 500)) / 500)
      const n = det.sample(0, 9.81 + wave, 0, t, false)
      if (n > 0) emitted.push(n)
      total += n
    }
    expect(emitted[0]).toBe(4)
    expect(total).toBeGreaterThanOrEqual(8)
    expect(total).toBeLessThanOrEqual(11)

    // When suppressed (cycling/vehicle), detector returns 0 and resets gate
    let suppressedSum = 0
    for (let t = 5500; t < 7500; t += 20) {
      const wave = 3.5 * Math.sin((2 * Math.PI * (t - 5500)) / 500)
      suppressedSum += det.sample(0, 9.81 + wave, 0, t, true)
    }
    expect(suppressedSum).toBe(0)

    // Irregular bumps/potholes should fail CV regularity check
    const bumpy = new RhythmicStepDetector('normal')
    for (let t = 0; t < 500; t += 20) bumpy.sample(0, 9.81, 0, t)
    const bumpTimes = [600, 900, 1900, 2210, 3450, 3760]
    let bumpSteps = 0
    for (const bt of bumpTimes) {
      for (let t = bt - 60; t <= bt + 120; t += 20) {
        bumpSteps += bumpy.sample(0, t === bt ? 14.5 : 9.81, 0, t)
      }
    }
    expect(bumpSteps).toBe(0)
  })
})

describe('fitSummary daily aggregation and unified journal', () => {
  const stepLogs: StepLog[] = [
    { id: 's1', date: '2026-12-30', steps: 4000, source: 'walk_sensor', createdAt: 100 },
  ]
  const activities: ActivitySession[] = [
    {
      id: 'a1',
      date: '2026-12-30',
      type: 'biking',
      title: 'Evening bike ride',
      startedAt: Date.parse('2026-12-30T18:00:00Z'),
      endedAt: Date.parse('2026-12-30T18:30:00Z'),
      durationSec: 1800,
      distanceKm: 8.5,
      steps: 0,
      heartPoints: 30,
      moveMinutes: 30,
      activeCalories: 240,
      grossCalories: 280,
      avgSpeedKmh: 17,
      maxSpeedKmh: 24,
      elevationGainM: 35,
      met: 6.8,
      source: 'live_gps',
    },
    {
      id: 'a2',
      date: '2026-12-30',
      type: 'walking',
      title: 'Morning walk',
      startedAt: Date.parse('2026-12-30T07:00:00Z'),
      endedAt: Date.parse('2026-12-30T07:30:00Z'),
      durationSec: 1800,
      distanceKm: 2.8,
      steps: 4000,
      heartPoints: 18,
      moveMinutes: 25,
      activeCalories: 130,
      grossCalories: 165,
      avgSpeedKmh: 5.6,
      met: 4.3,
      source: 'live_gps',
      detectedType: 'biking',
    },
  ]
  const walks: WalkSession[] = [
    // Duplicate of a2 (within 10s) -> should be excluded from journal
    {
      id: 'w_dup',
      date: '2026-12-30',
      startedAt: Date.parse('2026-12-30T07:00:02Z'),
      endedAt: Date.parse('2026-12-30T07:30:02Z'),
      durationSec: 1800,
      steps: 4000,
      distanceKm: 2.8,
      calories: 130,
      avgCadence: 112,
      source: 'walk_sensor',
    },
    // Unique legacy walk -> should stay
    {
      id: 'w_old',
      date: '2026-12-28',
      startedAt: Date.parse('2026-12-28T10:00:00Z'),
      endedAt: Date.parse('2026-12-28T10:20:00Z'),
      durationSec: 1200,
      steps: 2200,
      distanceKm: 1.6,
      calories: 80,
      avgCadence: 110,
      source: 'walk_sensor',
    },
  ]
  const workouts: WorkoutSession[] = [
    {
      id: 'wo1',
      name: 'Leg day',
      startedAt: Date.parse('2026-12-30T11:00:00Z'),
      endedAt: Date.parse('2026-12-30T12:00:00Z'),
      durationSec: 3600,
      exercises: [],
      totalVolumeKg: 4500,
      completedSets: 12,
      caloriesBurned: 260,
    },
  ]

  it('merges daily metrics without double-counting walking steps or distance', () => {
    const map = buildDailyFitMap({
      stepLogs,
      activities,
      workouts,
      profile: {
        name: 'Test',
        age: 26,
        sex: 'male',
        heightCm: 175,
        weightKg: 70,
        activity: 'moderate',
        goal: 'maintain',
      },
      stepGoal: 8000,
      heartPtGoal: 20,
      strideCm: 72,
      today: '2026-12-31',
    })
    const day = map.get('2026-12-30')!
    expect(day.steps).toBe(4000) // not 8000!
    // distance = stepLog distance (2.88 km) + biking non-step distance (8.5 km)
    expect(day.distanceKm).toBeCloseTo(11.38, 1)
    // Heart points = biking (30) + walking (18) + strength (round(60 * 0.65) = 39)
    expect(day.heartPoints).toBe(87)
    expect(day.hitHeartGoal).toBe(true)
    expect(day.hitStepGoal).toBe(false)
    expect(day.hitBothGoals).toBe(false)

    const weekly = buildWeeklyHeartPoints(map, '2026-12-30')
    expect(weekly.total).toBe(87)
  })

  it('builds a deduplicated unified journal and flags misclassified bike rides', () => {
    const journal = buildUnifiedJournal(activities, walks, workouts)
    // a1, a2, w_old, wo1 (w_dup omitted)
    expect(journal).toHaveLength(4)
    expect(journal.some((j) => j.id === 'walk-w_dup')).toBe(false)
    expect(journal.some((j) => j.id === 'walk-w_old')).toBe(true)
    const flagged = journal.find((j) => j.id === 'act-a2')
    expect(flagged?.needsConfirmation).toBe(true)
    expect(flagged?.detectedType).toBe('biking')
    // Sorted newest first
    expect(journal[0]?.startedAt).toBeGreaterThanOrEqual(journal[1]!.startedAt)
  })
})
