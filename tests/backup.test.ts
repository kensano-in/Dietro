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
  it('keeps barcodes and preferences', () => {
    const barcodes = [{ code: '8901234567890', name: 'Curd', per100: { calories: 60, proteinG: 3, carbsG: 4, fatG: 3, fiberG: 0 } }]
    const r = BackupSchema.parse({ ...old, barcodes, prefs: { cup: '300' } })
    expect(r.barcodes).toEqual(barcodes)
    expect(r.prefs).toEqual({ cup: '300' })
  })
})
