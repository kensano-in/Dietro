import type { Meal } from '../../shared/schema.ts'
import type { Profile } from './goals.ts'

export interface MealWindow {
  meal: Meal
  startMin: number // inclusive, minutes since local midnight
  endMin: number   // inclusive, minutes since local midnight
  rangeLabel: string
  shortLabel: string
}

export const MEAL_WINDOWS: Record<Meal, MealWindow> = {
  breakfast: {
    meal: 'breakfast',
    startMin: 6 * 60,        // 06:00
    endMin: 11 * 60 + 59,    // 11:59
    rangeLabel: '6:00 AM – 12:00 PM',
    shortLabel: '6 AM – 12 PM',
  },
  lunch: {
    meal: 'lunch',
    startMin: 12 * 60,       // 12:00
    endMin: 15 * 60 + 59,    // 15:59
    rangeLabel: '12:00 PM – 4:00 PM',
    shortLabel: '12 PM – 4 PM',
  },
  snacks: {
    meal: 'snacks',
    startMin: 12 * 60,       // 12:00
    endMin: 17 * 60 + 59,    // 17:59
    rangeLabel: '12:00 PM – 6:00 PM',
    shortLabel: '12 PM – 6 PM',
  },
  dinner: {
    meal: 'dinner',
    startMin: 18 * 60,       // 18:00
    endMin: 23 * 60 + 59,    // 23:59
    rangeLabel: '6:00 PM – 11:59 PM',
    shortLabel: '6 PM – 11:59 PM',
  },
}

const TIME_LOCK_STORAGE_KEY = 'dietro_meal_time_lock'

export function isMealTimeLockEnabled(): boolean {
  try {
    return localStorage.getItem(TIME_LOCK_STORAGE_KEY) !== '0'
  } catch {
    return true
  }
}

export function setMealTimeLockEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(TIME_LOCK_STORAGE_KEY, enabled ? '1' : '0')
  } catch {
    /* ignore storage errors */
  }
}

export type MealTimeStatus = 'open' | 'passed' | 'early' | 'past_day'

export function formatClock12h(now: Date = new Date()): string {
  const h24 = now.getHours()
  const m = now.getMinutes()
  const suffix = h24 >= 12 ? 'PM' : 'AM'
  const h12 = h24 % 12 || 12
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`
}

export function minutesSinceMidnight(now: Date = new Date()): number {
  return now.getHours() * 60 + now.getMinutes()
}

/** Returns the primary meal currently in its open window, or null late at night (00:00–05:59). */
export function getOpenMealNow(now: Date = new Date()): Meal | null {
  const mins = minutesSinceMidnight(now)
  if (mins >= 6 * 60 && mins <= 11 * 60 + 59) return 'breakfast'
  if (mins >= 12 * 60 && mins <= 15 * 60 + 59) return 'lunch'
  if (mins >= 16 * 60 && mins <= 17 * 60 + 59) return 'snacks'
  if (mins >= 18 * 60 && mins <= 23 * 60 + 59) return 'dinner'
  return null
}

export function getMealTimeStatus(
  meal: Meal,
  date: string,
  today: string,
  now: Date = new Date(),
): MealTimeStatus {
  if (date < today) return 'past_day'
  const mins = minutesSinceMidnight(now)
  const w = MEAL_WINDOWS[meal]

  // Late night (00:00–05:59): dinner window from the night just passed is closed; morning meals are early.
  if (mins < 6 * 60) {
    return meal === 'dinner' ? 'passed' : 'early'
  }
  if (mins < w.startMin) return 'early'
  if (mins > w.endMin) return 'passed'
  return 'open'
}

const MALE_TERMS = ['bruh', 'bro', 'brother'] as const
const FEMALE_TERMS = ['gurl', 'cutie', 'pookie'] as const

const HEALTH_TIPS: Record<Meal, { male: string; female: string }> = {
  breakfast: {
    male: 'Eat breakfast on time, brother — it kickstarts your energy, sharpens focus, and keeps junk cravings away all afternoon.',
    female: 'Fuel up with breakfast on time, pookie — steady mornings keep your energy glowing, mood calm, and cravings way lower.',
  },
  lunch: {
    male: 'Lock in lunch on time, bro — skipping midday fuel drains your workout performance and makes you overeat at night.',
    female: 'Have lunch on time, cutie — a steady midday plate keeps your energy smooth and stops that evening crash.',
  },
  snacks: {
    male: 'Keep snacks inside your afternoon window, brother — random late-night snacking messes with digestion and sleep.',
    female: 'Save snacks for your afternoon window, gurl — grazing too late can throw off your sleep and digestion.',
  },
  dinner: {
    male: 'Wrap dinner up on time, brother — eating heavy past midnight hits your recovery, sleep quality, and morning hunger.',
    female: 'Try to finish dinner a little earlier, cutie — giving your body time to digest means way better sleep and recovery.',
  },
}

export function getVibeTerm(profile: Pick<Profile, 'sex'>, seed = 0): string {
  const list = profile.sex === 'female' ? FEMALE_TERMS : MALE_TERMS
  return list[Math.abs(seed) % list.length]!
}

export function formatGreeting(profile: Pick<Profile, 'sex' | 'name'>, seed = 0): string {
  const term = getVibeTerm(profile, seed)
  const first = profile.name?.trim().split(/\s+/)[0]
  return first ? `${first}, ${term}` : term
}

export interface MealTimePrompt {
  meal: Meal
  status: Exclude<MealTimeStatus, 'open' | 'past_day'>
  title: string
  headline: string
  question: string
  healthTip: string
  clockLabel: string
  rangeLabel: string
  suggestedMeal: Meal | null
  yesLabel: string
  switchLabel: string
  /** Optional subtitle shown on the "switch" button */
  switchHint: string
}

const MEAL_ORDER: Record<Meal, number> = {
  breakfast: 0,
  lunch: 1,
  snacks: 2,
  dinner: 3,
}

export function buildMealTimePrompt(
  meal: Meal,
  status: Exclude<MealTimeStatus, 'open' | 'past_day'>,
  mealDisplayName: string,
  suggestedDisplayName: string | null,
  suggestedMeal: Meal | null,
  profile: Pick<Profile, 'sex' | 'name'>,
  now: Date = new Date(),
): MealTimePrompt {
  const w = MEAL_WINDOWS[meal]
  const clockLabel = formatClock12h(now)
  const seed = MEAL_ORDER[meal] + now.getHours()
  const who = formatGreeting(profile, seed)
  const first = profile.name?.trim().split(/\s+/)[0]
  const male = profile.sex !== 'female'
  const isLateNight = minutesSinceMidnight(now) < 6 * 60

  const startStr = w.rangeLabel.split('–')[0]!.trim()
  const endStr = w.rangeLabel.split('–')[1]!.trim()

  if (status === 'passed') {
    const opener = isLateNight
      ? `Hold up ${who} — it's ${clockLabel} already!`
      : `Whoa ${who} — it's ${clockLabel}!`

    return {
      meal,
      status,
      title: `${mealDisplayName} window closed`,
      headline: `${opener} ${mealDisplayName} time was ${w.rangeLabel}.`,
      question: isLateNight
        ? `Did you already finish ${mealDisplayName.toLowerCase()} before ${endStr} and forgot to log it, or are you eating right now?`
        : `Are you eating ${mealDisplayName.toLowerCase()} right now, or did you already eat before ${endStr} and just forgot to add it?`,
      healthTip: HEALTH_TIPS[meal][male ? 'male' : 'female'],
      clockLabel,
      rangeLabel: w.rangeLabel,
      suggestedMeal,
      yesLabel: `Yes, I ate before ${endStr} — let me log`,
      switchLabel: suggestedMeal && suggestedDisplayName
        ? `No, log as ${suggestedDisplayName} instead`
        : `Got it, I'll sleep & log on time`,
      switchHint: suggestedMeal && suggestedDisplayName
        ? `${MEAL_WINDOWS[suggestedMeal].rangeLabel} is open right now`
        : `Next window opens at 6:00 AM`,
    }
  }

  // status === 'early'
  const opener = first
    ? `Easy ${who} — ${mealDisplayName} hasn't opened yet.`
    : male
      ? `Easy ${who} — too early for ${mealDisplayName}.`
      : `Hold on ${who} — too early for ${mealDisplayName}.`

  return {
    meal,
    status,
    title: `${mealDisplayName} opens at ${startStr}`,
    headline: `${opener} It's ${clockLabel}, and ${mealDisplayName} runs ${w.rangeLabel}.`,
    question: `Did you actually eat ${mealDisplayName.toLowerCase()} already, or are you logging what you're having right now?`,
    healthTip: HEALTH_TIPS[meal][male ? 'male' : 'female'],
    clockLabel,
    rangeLabel: w.rangeLabel,
    suggestedMeal,
    yesLabel: `Yes, unlock ${mealDisplayName} & let me log`,
    switchLabel: suggestedMeal && suggestedDisplayName
      ? `Log in ${suggestedDisplayName} instead`
      : `Got it, I'll wait until ${startStr}`,
    switchHint: suggestedMeal && suggestedDisplayName
      ? `${MEAL_WINDOWS[suggestedMeal].rangeLabel} is open right now`
      : `Rest up — meal windows start at 6:00 AM`,
  }
}
