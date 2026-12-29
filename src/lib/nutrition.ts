import type { AiItem } from '../../shared/schema.ts'

export interface Macros { calories: number; proteinG: number; carbsG: number; fatG: number; fiberG: number }
export const MACRO_KEYS = ['calories', 'proteinG', 'carbsG', 'fatG', 'fiberG'] as const

/**
 * A food portion. Macros are stored per ONE native unit and `servings` counts native
 * units, so editing quantity or switching to grams never destroys information.
 */
export interface Portion {
  name: string
  unit: string
  servings: number
  gramsPerUnit: number // 0 = unknown
  per: Macros
  showGrams: boolean
  custom?: boolean
  confidence: AiItem['confidence']
}

export const zeroMacros = (): Macros => ({ calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 })

export function scale(m: Macros, k: number): Macros {
  const out = zeroMacros()
  for (const key of MACRO_KEYS) out[key] = m[key] * k
  return out
}

export function sum(list: Macros[]): Macros {
  const out = zeroMacros()
  for (const m of list) for (const key of MACRO_KEYS) out[key] += m[key]
  return out
}

export const totals = (p: Portion): Macros => scale(p.per, p.servings)

const isGramUnit = (u: string) => u === 'g' || u === 'ml'

export function fromItem(i: AiItem): Portion {
  const unit = i.unit.toLowerCase()
  return {
    name: i.name,
    unit,
    servings: i.quantity,
    gramsPerUnit: isGramUnit(unit) ? 1 : i.gramsEstimate / i.quantity,
    per: scale(i, 1 / i.quantity),
    showGrams: false,
    confidence: i.confidence,
  }
}

export const canToggleGrams = (p: Portion) => !isGramUnit(p.unit) && p.gramsPerUnit > 0
export const displayUnit = (p: Portion) => (p.showGrams ? 'g' : p.unit)
export const displayQty = (p: Portion) => round(p.showGrams ? p.servings * p.gramsPerUnit : p.servings, 2)

export function withQty(p: Portion, qty: number): Portion {
  if (!Number.isFinite(qty) || qty <= 0 || qty > 10_000) return p
  return { ...p, servings: p.showGrams ? qty / p.gramsPerUnit : qty }
}

export const stepFor = (p: Portion) => (p.showGrams || isGramUnit(p.unit) ? 10 : 0.5)

export function step(p: Portion, dir: 1 | -1): Portion {
  const s = stepFor(p)
  const current = displayQty(p)
  const next = round(current + dir * s, 2)
  return next > 0 ? withQty(p, next) : p
}

export function round(n: number, dp = 0): number {
  const f = 10 ** dp
  return Math.round(n * f) / f
}
