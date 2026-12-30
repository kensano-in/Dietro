import { describe, expect, it } from 'vitest'
import {
  StepDetector,
  aggregateStepsByDay,
  computeStepStreak,
  estimateActiveMinutes,
  estimateStepCalories,
  estimateStrideCm,
  formatDistance,
  formatDuration,
  stepsToKm,
  type StepLog,
} from '../src/lib/activity.ts'
import {
  buildSyncUrlTemplate,
  exportStepsToCsv,
  isPreviewOrigin,
  parseActivityExport,
  parseSyncUrl,
} from '../src/lib/activityImport.ts'

describe('activity math', () => {
  it('estimates stride, distance, active minutes, and calories conservatively', () => {
    expect(estimateStrideCm(170, 'male')).toBe(71)
    expect(estimateStrideCm(160, 'female')).toBe(66)
    expect(stepsToKm(10_000, 76)).toBe(7.6)
    expect(estimateActiveMinutes(8_000)).toBe(80)
    expect(estimateStepCalories(10_000, 70, 76)).toBe(303)
    expect(formatDistance(7.6, 'km')).toBe('7.60 km')
    expect(formatDistance(10.5, 'km')).toBe('10.5 km')
    expect(formatDistance(1.60934, 'mi')).toBe('1.00 mi')
    expect(formatDuration(125)).toBe('02:05')
    expect(formatDuration(3661)).toBe('1:01:01')
  })

  it('aggregates daily totals and computes streaks accurately', () => {
    const logs: StepLog[] = [
      { id: '1', date: '2026-12-27', steps: 5000, source: 'manual', createdAt: 1 },
      { id: '2', date: '2026-12-27', steps: 3500, source: 'walk_sensor', createdAt: 2 },
      { id: '3', date: '2026-12-28', steps: 9000, source: 'google_fit', createdAt: 3 },
      { id: '4', date: '2026-12-29', steps: 2000, source: 'manual', createdAt: 4 },
    ]
    const byDay = aggregateStepsByDay(logs, 70, 70)
    expect(byDay.get('2026-12-27')?.steps).toBe(8500)
    expect(byDay.get('2026-12-27')?.sources).toEqual(['manual', 'walk_sensor'])
    // Today not meeting goal yet keeps yesterday's streak alive.
    expect(computeStepStreak(byDay, 8000, '2026-12-29')).toEqual({ current: 2, best: 2 })
    expect(computeStepStreak(byDay, 9000, '2026-12-29')).toEqual({ current: 1, best: 1 })
  })
})

describe('StepDetector', () => {
  it('counts rhythmic walking waves and rejects rapid double spikes', () => {
    const detector = new StepDetector('normal')
    let steps = 0
    // Warm up gravity estimate
    for (let t = 0; t < 500; t += 20) {
      detector.sample(0, 9.81, 0, t)
    }
    // Simulate ~10 walking steps (period 500ms => 120 spm)
    for (let t = 500; t < 5500; t += 20) {
      const wave = 3.2 * Math.sin((2 * Math.PI * (t - 500)) / 500)
      if (detector.sample(0, 9.81 + wave, 0, t)) steps += 1
    }
    expect(steps).toBeGreaterThanOrEqual(8)
    expect(steps).toBeLessThanOrEqual(11)
    expect(detector.getCadence(5500)).toBeGreaterThan(80)
  })

  it('ignores single extreme shock spikes like dropping the phone', () => {
    const detector = new StepDetector('normal')
    for (let t = 0; t < 400; t += 20) detector.sample(0, 9.81, 0, t)
    expect(detector.sample(0, 45, 0, 420)).toBe(false)
  })
})

describe('activityImport parsers', () => {
  it('parses Google Fit REST dataset JSON', () => {
    const t1 = Date.parse('2026-12-28T08:00:00Z') * 1_000_000
    const t2 = Date.parse('2026-12-28T18:00:00Z') * 1_000_000
    const json = JSON.stringify({
      point: [
        { startTimeNanos: String(t1), value: [{ intVal: 4200 }] },
        { startTimeNanos: String(t2), value: [{ intVal: 3800 }] },
      ],
    })
    const res = parseActivityExport(json, 'dataset.json')
    expect(res.source).toBe('google_fit')
    expect(res.days).toHaveLength(1)
    expect(res.days[0]?.steps).toBe(8000)
  })

  it('parses Google Fit aggregate bucket JSON', () => {
    const json = JSON.stringify({
      bucket: [
        {
          startTimeMillis: String(Date.parse('2026-12-27T00:00:00Z')),
          dataset: [{ point: [{ value: [{ intVal: 6500 }] }] }],
        },
        {
          startTimeMillis: String(Date.parse('2026-12-28T00:00:00Z')),
          dataset: [{ point: [{ value: [{ intVal: 10200 }] }] }],
        },
      ],
    })
    const res = parseActivityExport(json, 'aggregate.json')
    expect(res.source).toBe('google_fit')
    expect(res.totalSteps).toBe(16700)
  })

  it('parses Samsung Health CSV with metadata header row', () => {
    const csv = [
      'com.samsung.shealth.tracker.pedometer_day_summary,1,2026-12-28',
      'day_time,step_count,distance,calorie',
      '2026-12-27 00:00:00.000,7400,5600,220',
      '2026-12-28 00:00:00.000,9100,6900,295',
    ].join('\n')
    const res = parseActivityExport(csv, 'pedometer.csv')
    expect(res.source).toBe('samsung_health')
    expect(res.days).toEqual([
      { date: '2026-12-27', steps: 7400, distanceKm: 5.6, calories: 220 },
      { date: '2026-12-28', steps: 9100, distanceKm: 6.9, calories: 295 },
    ])
  })

  it('parses Google Fit daily metrics CSV', () => {
    const csv = [
      '\uFEFFDate,Step count,Distance (m),Calories (kcal),Move Minutes count',
      '2026-12-26,5200,3900,180,45',
      '2026-12-27,0,0,0,0',
      '2026-12-28,"8,450",6300,260,72',
    ].join('\n')
    const res = parseActivityExport(csv, 'Daily activity metrics.csv')
    expect(res.source).toBe('google_fit')
    expect(res.days).toHaveLength(2)
    expect(res.days[1]).toEqual({
      date: '2026-12-28', steps: 8450, distanceKm: 6.3, calories: 260, activeMin: 72,
    })
  })

  it('parses Apple Health export.xml step records', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<HealthData>
  <Record type="HKQuantityTypeIdentifierStepCount" unit="count" startDate="2026-12-28 09:00:00 +0530" value="3200" />
  <Record type="HKQuantityTypeIdentifierStepCount" unit="count" startDate="2026-12-28 19:30:00 +0530" value="4850" />
  <Record type="HKQuantityTypeIdentifierHeartRate" unit="count/min" startDate="2026-12-28 10:00:00 +0530" value="72" />
</HealthData>`
    const res = parseActivityExport(xml, 'export.xml')
    expect(res.source).toBe('apple_health')
    expect(res.days).toEqual([{ date: '2026-12-28', steps: 8050 }])
  })

  it('parses and validates 1-tap sync URLs (new and legacy) and escapes exported CSV notes', () => {
    expect(parseSyncUrl('?sync_source=health_connect&steps=9250&date=2026-12-29')).toEqual({
      steps: 9250,
      date: '2026-12-29',
      source: 'health_connect',
      distanceKm: undefined,
      calories: undefined,
    })
    expect(parseSyncUrl('?sync_source=apple_health&steps=999999')).toBeNull()
    expect(buildSyncUrlTemplate('https://dietro.app/', 'apple_health')).toBe(
      'https://dietro.app/?sync_source=apple_health&steps={{steps}}&date=YYYY-MM-DD',
    )
    expect(isPreviewOrigin('http://localhost:3000')).toBe(true)
    expect(isPreviewOrigin('https://ais-dev-demo.asia-northeast1.run.app')).toBe(true)
    expect(isPreviewOrigin('https://demo.usercontent.goog')).toBe(true)
    expect(isPreviewOrigin('https://dietro.app')).toBe(false)

    expect(parseSyncUrl('?syncSteps=8420&date=2026-12-29&source=apple_health')).toEqual({
      steps: 8420,
      date: '2026-12-29',
      source: 'apple_health',
      distanceKm: undefined,
      calories: undefined,
    })
    expect(parseSyncUrl('?syncSteps=999999')).toBeNull()
    expect(parseSyncUrl('?foo=bar')).toBeNull()

    const csv = exportStepsToCsv([
      { date: '2026-12-29', steps: 5000, source: 'manual', note: '=SUM(A1)' },
    ])
    expect(csv).toContain(`"'=SUM(A1)"`)
  })
})
