export type Adherence = 'none' | 'under' | 'on' | 'over'
/** "On target" means within ±10% of that day's calorie goal. */
export function adherence(calories: number, target: number): Adherence {
  if (calories <= 0 || target <= 0) return 'none'
  if (calories < target * 0.9) return 'under'
  return calories > target * 1.1 ? 'over' : 'on'
}
