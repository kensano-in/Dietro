import { MEALS } from '../../shared/schema.ts'

/**
 * Single source of truth for backed-up localStorage preference keys.
 * Key names intentionally remain unchanged for full backwards compatibility.
 */
export const PREF_KEYS = [
  'cup',
  'fiberGoal',
  'templates',
  'veg',
  'coachLang',
  'wUnit',
  'hUnit',
  'dUnit',
  'stepGoal',
  'heartPtGoal',
  'strideCm',
  'stepBurnEnabled',
  'connectedApps',
  'workoutProgram',
  'workoutWeightUnit',
  'dietro_anatomy_gender',
  'dietro_show_rpe',
  'dietro_auto_rest',
  'dietro_bar_weight_kg',
  'dietro_food_habits',
  'dietro_grocery_list',
  'dietro_adaptive_last',
  'dietro_workout_burn_enabled',
  'dietro_coach_quota',
  'dietro_coach_cache',
  'dietro_health_profile',
  'trackers',
  'habits',
  'fastStart',
  'fastGoal',
  'fastHistory',
  'coachChat',
  'habitList',
  'reminders',
  'theme',
  'accent',
  ...MEALS.map((m) => `meal-${m}`),
] as const

export const APP_LOG_EVENT = 'dietro:log'
