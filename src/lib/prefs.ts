import type { Meal } from '../../shared/schema.ts'

export const fiberGoal = () => Number(localStorage.getItem('fiberGoal')) || 30
export const mealName = (m: Meal) => localStorage.getItem(`meal-${m}`) || m[0]!.toUpperCase() + m.slice(1)
