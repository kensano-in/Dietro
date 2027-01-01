import type { Meal } from '../../shared/schema.ts'

const DEFAULT_MEAL_NAMES: Record<Meal, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snacks: 'Snacks',
  late_night: 'Late-night cravings',
}

const SHORT_MEAL_NAMES: Record<Meal, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snacks: 'Snacks',
  late_night: 'Late',
}

export const fiberGoal = () => Number(localStorage.getItem('fiberGoal')) || 30
export const mealName = (m: Meal) => localStorage.getItem(`meal-${m}`)?.trim() || DEFAULT_MEAL_NAMES[m]
export const mealShortName = (m: Meal) => {
  const custom = localStorage.getItem(`meal-${m}`)?.trim()
  if (custom) return custom
  return SHORT_MEAL_NAMES[m]
}
