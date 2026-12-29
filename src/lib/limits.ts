import { displayQty, totals, type Portion } from './nutrition.ts'

export const MAX_DAY_KCAL = 10_000
const COUNTED = ['roti', 'paratha', 'piece', 'scoop', 'bowl', 'katori', 'plate', 'cup', 'glass', 'slice', 'serving']

/** block = can't be saved. Otherwise it's only a "please check" warning. */
export function sanity(p: Portion): { block: boolean; message: string } | null {
  const qty = displayQty(p)
  const kcal = Math.round(totals(p).calories)
  const counted = !p.showGrams && COUNTED.includes(p.unit)
  const max = counted ? (p.gramsPerUnit > 0 && p.gramsPerUnit < 10 ? 200 : 30) : p.showGrams || p.unit === 'g' || p.unit === 'ml' ? 3000 : Infinity
  const block = qty > max || kcal > 5000
  if (!block && !(kcal > 1800 || (p.unit === 'roti' && !p.showGrams && qty > 10))) return null
  return { block, message: `${qty} ${p.showGrams ? 'g' : p.unit} ${p.name} (${kcal.toLocaleString('en-IN')} kcal) ${block ? 'looks like a typo. Correct it to save.' : 'is a lot for one item. Please check it.'}` }
}
