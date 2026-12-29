import { dateKey, parseKey } from './date.ts'
import type { Portion } from './nutrition.ts'


export const NON_VEG = /egg|anda|chicken|fish|mutton|meat|prawn/i
/** Foods ranked by protein per calorie that fit what is left today. */
export function suggest(foods: Portion[], kcalLeft: number, veg: boolean) {
  return foods
    .filter((f) => f.per.calories > 0 && f.per.calories <= kcalLeft && f.per.proteinG >= 3 && !(veg && NON_VEG.test(f.name)))
    .sort((a, b) => b.per.proteinG / b.per.calories - a.per.proteinG / a.per.calories)
    .slice(0, 3)
}

/** Intake minus stored energy (7700 kcal per kg). null until there is enough data. */
export function maintenance(days: { date: string; kcal: number }[], weights: { date: string; kg: number }[], today = dateKey()) {
  const from = dateKey(new Date(parseKey(today).getTime() - 28 * 86_400_000))
  const d = days.filter((x) => x.date >= from && x.date < today && x.kcal > 800)
  const w = weights.filter((x) => x.date >= from)
  if (d.length < 14 || w.length < 4) return null
  const span = (parseKey(w.at(-1)!.date).getTime() - parseKey(w[0]!.date).getTime()) / 86_400_000
  if (span < 14) return null
  const avg = d.reduce((s, x) => s + x.kcal, 0) / d.length
  return Math.round((avg - ((w.at(-1)!.kg - w[0]!.kg) * 7700) / span) / 10) * 10
}
