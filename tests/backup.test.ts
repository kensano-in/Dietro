import { describe, expect, it } from 'vitest'
import { BackupSchema } from '../src/lib/db.ts'

const old = {
  app: 'thali', version: 1, exportedAt: '2026-12-01T00:00:00.000Z',
  entries: [], foods: [], water: [], weights: [], dayGoals: [],
  settings: {
    profile: { age: 25, sex: 'male', heightCm: 170, weightKg: 60, activity: 'moderate', goal: 'maintain' },
    targets: { calories: 2400, proteinG: 100, carbsG: 300, fatG: 80, waterMl: 7000 },
    ai: { provider: 'gemini', textModel: '', visionModel: '' },
  },
}

describe('backup', () => {
  it('still imports an old backup and caps water at 6 L', () => {
    const r = BackupSchema.parse(old)
    expect(r.barcodes).toBeUndefined()
    expect(r.settings.targets.waterMl).toBe(6000)
  })
  it('keeps barcodes, step logs, walk sessions, and preferences', () => {
    const barcodes = [{ code: '8901234567890', name: 'Curd', per100: { calories: 60, proteinG: 3, carbsG: 4, fatG: 3, fiberG: 0 } }]
    const stepLogs = [{ id: 's1', date: '2026-12-29', steps: 8200, source: 'google_fit' as const, createdAt: 1000 }]
    const walkSessions = [{ id: 'w1', date: '2026-12-29', startedAt: 1000, endedAt: 2800000, durationSec: 2799, steps: 4200, distanceKm: 3.1, calories: 130, avgCadence: 90, source: 'walk_sensor' as const }]
    const r = BackupSchema.parse({ ...old, barcodes, stepLogs, walkSessions, prefs: { cup: '300', stepGoal: '10000' } })
    expect(r.barcodes).toEqual(barcodes)
    expect(r.stepLogs).toEqual(stepLogs)
    expect(r.walkSessions).toEqual(walkSessions)
    expect(r.prefs).toEqual({ cup: '300', stepGoal: '10000' })
  })
})
