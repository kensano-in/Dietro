import { z } from 'zod'

export const ACTIVITY = [
  { id: 'sedentary', label: 'Sedentary', hint: 'Desk job, little exercise', factor: 1.2 },
  { id: 'light', label: 'Light', hint: '1–3 workouts a week', factor: 1.375 },
  { id: 'moderate', label: 'Moderate', hint: '3–5 workouts a week', factor: 1.55 },
  { id: 'active', label: 'Active', hint: '6–7 workouts a week', factor: 1.725 },
  { id: 'athlete', label: 'Athlete', hint: 'Hard training or physical job', factor: 1.9 },
] as const

export const ProfileSchema = z.object({
  name: z.string().trim().max(40).optional(),
  age: z.number().int().min(18).max(100),
  dob: z.string().max(10).optional(),
  diet: z.enum(['nonveg', 'egg', 'veg', 'jain']).optional(),
  sex: z.enum(['male', 'female']),
  heightCm: z.number().min(120).max(230),
  weightKg: z.number().min(35).max(300),
  activity: z.enum(['sedentary', 'light', 'moderate', 'active', 'athlete']),
  goal: z.enum(['lose', 'maintain', 'gain']),
})
export type Profile = z.infer<typeof ProfileSchema>

export const TargetsSchema = z.object({
  calories: z.number().int().min(1000).max(6000),
  proteinG: z.number().int().min(0).max(500),
  carbsG: z.number().int().min(0).max(900),
  fatG: z.number().int().min(0).max(300),
  waterMl: z.number().int().min(500).max(8000).transform((v) => Math.min(v, 6000)),
})
export type Targets = z.infer<typeof TargetsSchema>

export const bmi = (p: Pick<Profile, 'weightKg' | 'heightCm'>) => p.weightKg / (p.heightCm / 100) ** 2

/** Mifflin–St Jeor resting metabolic rate (kcal / 24 h). */
export function bmr(p: Pick<Profile, 'weightKg' | 'heightCm' | 'age' | 'sex'>): number {
  return 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'male' ? 5 : -161)
}

/** Mifflin–St Jeor resting energy × activity factor. */
export function tdee(p: Profile): number {
  return Math.round(bmr(p) * ACTIVITY.find((a) => a.id === p.activity)!.factor)
}

export function computeTargets(p: Profile): Targets {
  const burn = tdee(p)
  const goal = p.goal === 'lose' && bmi(p) < 18.5 ? 'maintain' : p.goal
  let calories = burn
  if (goal === 'gain') calories = burn + 300
  if (goal === 'lose') {
    const floor = p.sex === 'male' ? 1500 : 1200
    calories = Math.min(burn, Math.max(floor, burn - Math.min(500, burn * 0.2)))
  }
  calories = Math.min(6000, Math.max(1000, Math.round(calories / 10) * 10))

  // Protein is set from a BMI-25 reference weight when heavier than that.
  const refWeight = Math.min(p.weightKg, 25 * (p.heightCm / 100) ** 2)
  const perKg = goal !== 'maintain' || p.activity === 'active' || p.activity === 'athlete' ? 2 : 1.6
  const proteinG = Math.round(Math.min(refWeight * perKg, (calories * 0.35) / 4))
  const fatG = Math.round((calories * 0.27) / 9)
  const carbsG = Math.max(0, Math.round((calories - proteinG * 4 - fatG * 9) / 4))
  const waterMl = Math.min(4000, Math.max(1500, Math.round((p.weightKg * 35) / 250) * 250))
  return { calories, proteinG, carbsG, fatG, waterMl }
}
