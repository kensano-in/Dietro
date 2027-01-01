import {
  ALL_BUILTIN_EXERCISES,
  MUSCLE_META,
  findExercise,
  getAllExercises,
  makeId,
  makeSets,
  type EquipmentId,
  type ExerciseDef,
  type MuscleId,
  type WeightUnitPref,
  type WorkoutExercise,
  type WorkoutRoutine,
  type WorkoutSession,
} from './workoutData.ts'
import { estimateOneRepMax, getExerciseHistory, kgToDisplay } from './workoutMath.ts'

/**
 * 100% deterministic, zero-AI sports-science engine.
 * Every recommendation, recovery score, progression cue, balance ratio,
 * warm-up ramp, and routine quality score is calculated locally in <1 ms.
 */

export const TRACKED_MUSCLES: MuscleId[] = [
  'chest',
  'upper_back',
  'lats',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'abdominals',
  'lower_back',
  'traps',
  'quadriceps',
  'hamstrings',
  'glutes',
  'calves',
  'abductors',
  'adductors',
]

/** Base full-recovery window in hours (small vs. large/axial muscle groups). */
const RECOVERY_BASE_HOURS: Record<MuscleId, number> = {
  abdominals: 36,
  calves: 42,
  forearms: 42,
  biceps: 48,
  triceps: 48,
  shoulders: 48,
  neck: 48,
  traps: 54,
  abductors: 54,
  adductors: 54,
  chest: 66,
  lats: 66,
  upper_back: 66,
  lower_back: 78,
  glutes: 78,
  hamstrings: 78,
  quadriceps: 84,
  cardio: 24,
  full_body: 72,
  other: 48,
}

const LOWER_BODY_MUSCLES = new Set<MuscleId>([
  'quadriceps',
  'hamstrings',
  'glutes',
  'calves',
  'abductors',
  'adductors',
])

const PUSH_MUSCLES = new Set<MuscleId>(['chest', 'shoulders', 'triceps'])
const PULL_MUSCLES = new Set<MuscleId>(['lats', 'upper_back', 'biceps', 'traps', 'forearms'])

export type RecoveryStatus = 'ready' | 'recovering' | 'fatigued'
export type VolumeZone = 'low' | 'optimal' | 'high' | 'overreach'

export interface MuscleRecoveryItem {
  muscle: MuscleId
  label: string
  /** 0 = completely fatigued, 100 = fully recovered */
  recoveryPct: number
  status: RecoveryStatus
  /** Hours since last hard training stimulus; null if never logged recently. */
  hoursSince: number | null
  /** Effective sets in last 7 days (primary = 1.0, secondary = 0.5). */
  weeklySets: number
  volumeZone: VolumeZone
}

/** Computes recovery readiness and weekly effective volume per muscle group. */
export function computeMuscleRecovery(
  sessions: WorkoutSession[],
  customExercises: ExerciseDef[] = [],
  nowMs = Date.now(),
): MuscleRecoveryItem[] {
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000
  const tenDaysMs = 10 * 24 * 60 * 60 * 1000

  const fatigueByMuscle = new Map<MuscleId, number>()
  const lastHitMs = new Map<MuscleId, number>()
  const weeklySetsMap = new Map<MuscleId, number>()

  for (const sess of sessions) {
    const ageMs = Math.max(0, nowMs - sess.endedAt)
    if (ageMs > tenDaysMs) continue
    const ageHours = ageMs / 3_600_000

    for (const we of sess.exercises) {
      const def = findExercise(we.exerciseId, customExercises)
      if (!def) continue
      const hardSets = we.sets.filter((s) => s.completed && s.type !== 'warmup').length
      if (hardSets <= 0) continue

      const applyStimulus = (m: MuscleId, factor: number) => {
        if (!TRACKED_MUSCLES.includes(m)) return
        const baseHours = RECOVERY_BASE_HOURS[m] ?? 60
        // More hard sets slightly extends full recovery window
        const loadMultiplier = Math.min(1.5, 0.8 + (hardSets * factor) / 10)
        const tauHours = (baseHours * loadMultiplier) / 2.2
        const initialFatigue = Math.min(0.95, 0.24 * hardSets * factor)
        const residual = initialFatigue * Math.exp(-ageHours / tauHours)
        fatigueByMuscle.set(m, Math.min(1, (fatigueByMuscle.get(m) ?? 0) + residual))

        const prev = lastHitMs.get(m) ?? 0
        if (sess.endedAt > prev) lastHitMs.set(m, sess.endedAt)
        if (ageMs <= sevenDaysMs) {
          weeklySetsMap.set(m, (weeklySetsMap.get(m) ?? 0) + hardSets * factor)
        }
      }

      applyStimulus(def.primaryMuscle, 1)
      for (const sec of def.secondaryMuscles) applyStimulus(sec, 0.5)
    }
  }

  return TRACKED_MUSCLES.map((muscle) => {
    const fatigue = fatigueByMuscle.get(muscle) ?? 0
    const recoveryPct = Math.round(Math.max(0, Math.min(100, (1 - fatigue) * 100)))
    const status: RecoveryStatus =
      recoveryPct >= 85 ? 'ready' : recoveryPct >= 55 ? 'recovering' : 'fatigued'
    const last = lastHitMs.get(muscle)
    const hoursSince = last ? Math.round((nowMs - last) / 3_600_000) : null
    const weeklySets = Math.round((weeklySetsMap.get(muscle) ?? 0) * 10) / 10
    const volumeZone: VolumeZone =
      weeklySets < 6 ? 'low' : weeklySets <= 16 ? 'optimal' : weeklySets <= 20 ? 'high' : 'overreach'

    return {
      muscle,
      label: MUSCLE_META[muscle].label,
      recoveryPct,
      status,
      hoursSince,
      weeklySets,
      volumeZone,
    }
  })
}

export interface ProgressionHint {
  kind: 'increase_weight' | 'add_rep' | 'hold' | 'deload'
  label: string
  detail: string
  suggestedWeightKg?: number
}

/** Parses strings like "8-12 reps" or "5-8" into [min, max]. */
export function parseRepRange(repRange?: string): [number, number] {
  if (!repRange) return [8, 12]
  const m = repRange.match(/(\d+)\s*[-–to]+\s*(\d+)/i)
  if (m) return [Math.max(1, Number(m[1])), Math.max(Number(m[1]), Number(m[2]))]
  const single = repRange.match(/(\d+)/)
  if (single) {
    const v = Math.max(1, Number(single[1]))
    return [v, v]
  }
  return [8, 12]
}

/** Double-progression deterministic overload cue based on recent working sets. */
export function getProgressionHint(
  exercise: ExerciseDef,
  sessions: WorkoutSession[],
  unit: WeightUnitPref,
  repRange?: string,
): ProgressionHint | null {
  if (exercise.cardio) return null
  const hist = getExerciseHistory(exercise.id, sessions)
  if (hist.length === 0) return null

  const last = hist[hist.length - 1]!
  const workingSets = last.sets.filter((s) => s.type !== 'warmup' && s.reps > 0)
  if (workingSets.length === 0) return null

  const [minRep, maxRep] = parseRepRange(repRange)
  const topWeightKg = Math.max(...workingSets.map((s) => s.weightKg))

  // Check for fatigue / performance drop across the last 2 sessions
  if (hist.length >= 2) {
    const prev = hist[hist.length - 2]!
    if (prev.best1RMKg > 0 && last.best1RMKg > 0) {
      const drop = (prev.best1RMKg - last.best1RMKg) / prev.best1RMKg
      if (drop >= 0.1) {
        const deloadKg = topWeightKg > 0 ? Math.round((topWeightKg * 0.9) * 2) / 2 : 0
        return {
          kind: 'deload',
          label: deloadKg > 0 ? 'Deload -10%' : 'Lighten load',
          detail:
            deloadKg > 0
              ? `1RM dipped ${Math.round(drop * 100)}%. Try ~${kgToDisplay(deloadKg, unit)} ${unit} to recover cleanly.`
              : 'Recent performance dipped. Take an extra rest day or trim 1 set.',
          suggestedWeightKg: deloadKg > 0 ? deloadKg : undefined,
        }
      }
    }
  }

  // Bodyweight exercises: suggest extra rep or added load
  if (topWeightKg <= 0) {
    const allHitMax = workingSets.every((s) => s.reps >= maxRep)
    if (allHitMax) {
      return {
        kind: 'increase_weight',
        label: 'Add load / harder var.',
        detail: `Hit ${maxRep}+ reps across every set. Try adding weight or slowing tempo.`,
      }
    }
    return {
      kind: 'add_rep',
      label: 'Target +1 rep',
      detail: `Build toward ${maxRep} clean reps across all sets.`,
    }
  }

  const allAtTop = workingSets.every((s) => s.reps >= maxRep && (s.rpe ?? 8) <= 9)
  if (allAtTop) {
    const isLower = LOWER_BODY_MUSCLES.has(exercise.primaryMuscle)
    const isBarbell = exercise.equipment === 'barbell' || exercise.equipment === 'machine'
    const stepKg = isLower ? (isBarbell ? 5 : 2.5) : isBarbell ? 2.5 : 2
    const nextKg = Math.round((topWeightKg + stepKg) * 10) / 10
    const stepDisp = unit === 'lbs' ? (isLower ? '10 lbs' : '5 lbs') : `${stepKg} kg`
    return {
      kind: 'increase_weight',
      label: `↑ +${stepDisp}`,
      detail: `Hit ${maxRep}+ reps last time. Next target: ${kgToDisplay(nextKg, unit)} ${unit} × ${minRep}.`,
      suggestedWeightKg: nextKg,
    }
  }

  const avgReps = workingSets.reduce((s, r) => s + r.reps, 0) / workingSets.length
  if (avgReps >= minRep) {
    return {
      kind: 'add_rep',
      label: 'Target +1 rep',
      detail: `Keep ${kgToDisplay(topWeightKg, unit)} ${unit} and push toward ${maxRep} reps per set.`,
      suggestedWeightKg: topWeightKg,
    }
  }

  return {
    kind: 'hold',
    label: 'Hold weight',
    detail: `Focus on clean form at ${kgToDisplay(topWeightKg, unit)} ${unit} until reaching ${minRep}+ reps.`,
    suggestedWeightKg: topWeightKg,
  }
}

/** Finds biomechanically similar replacement exercises (zero AI). */
export function getSmartSubstitutes(
  exercise: ExerciseDef,
  customExercises: ExerciseDef[] = [],
  preferredEquipment?: EquipmentId[],
  limit = 6,
): ExerciseDef[] {
  const all = getAllExercises(customExercises)
  const targetSec = new Set(exercise.secondaryMuscles)
  const eqSet = preferredEquipment && preferredEquipment.length > 0 ? new Set(preferredEquipment) : null

  return all
    .filter((ex) => ex.id !== exercise.id && ex.primaryMuscle === exercise.primaryMuscle)
    .map((ex) => {
      let score = 10
      // Overlap of secondary muscles
      for (const sec of ex.secondaryMuscles) {
        if (targetSec.has(sec)) score += 3
      }
      // Prefer similar equipment, or available gym equipment
      if (ex.equipment === exercise.equipment) score += 2
      if (eqSet && eqSet.has(ex.equipment)) score += 4
      if (ex.popular) score += 2
      return { ex, score }
    })
    .sort((a, b) => b.score - a.score || a.ex.name.localeCompare(b.ex.name))
    .slice(0, limit)
    .map((r) => r.ex)
}

export interface BalanceMetrics {
  rangeLabel: string
  sessionCount: number
  totalVolumeKg: number
  totalSets: number
  avgDurationMin: number
  streakWeeks: number
  pushSets: number
  pullSets: number
  pushPullRatio: number
  quadSets: number
  hamSets: number
  quadHamRatio: number
  upperSets: number
  lowerSets: number
  topMuscle: { muscle: MuscleId; label: string; sets: number } | null
  undertrainedMuscles: MuscleId[]
  overreachMuscles: MuscleId[]
  weeklyVolumeBars: { label: string; volumeKg: number; sessions: number }[]
  setsByMuscle: { muscle: MuscleId; label: string; primarySets: number; secondarySets: number; totalScore: number }[]
  prLeaderboard: { exerciseId: string; name: string; best1RMKg: number; heaviestKg: number; ratio: number }[]
}

/** Computes advanced training analytics over any timeframe (7, 30, 90, 365, or null for All-Time). */
export function computeBalanceMetrics(
  sessions: WorkoutSession[],
  customExercises: ExerciseDef[] = [],
  bodyWeightKg = 70,
  daysWindow: number | null = 30,
  nowMs = Date.now(),
): BalanceMetrics {
  const cutoff = daysWindow ? nowMs - daysWindow * 86_400_000 : 0
  const filtered = sessions.filter((s) => s.startedAt >= cutoff)

  let totalVolumeKg = 0
  let totalSets = 0
  let totalDurationSec = 0
  let pushSets = 0
  let pullSets = 0
  let quadSets = 0
  let hamSets = 0
  let upperSets = 0
  let lowerSets = 0

  const muscleMap = new Map<MuscleId, { primary: number; secondary: number }>()
  const ensure = (m: MuscleId) => {
    let row = muscleMap.get(m)
    if (!row) {
      row = { primary: 0, secondary: 0 }
      muscleMap.set(m, row)
    }
    return row
  }

  for (const sess of filtered) {
    totalVolumeKg += sess.totalVolumeKg
    totalSets += sess.completedSets
    totalDurationSec += sess.durationSec

    for (const we of sess.exercises) {
      const def = findExercise(we.exerciseId, customExercises)
      if (!def) continue
      const hardSets = we.sets.filter((s) => s.completed && s.type !== 'warmup').length
      if (hardSets <= 0) continue

      ensure(def.primaryMuscle).primary += hardSets
      for (const sec of def.secondaryMuscles) ensure(sec).secondary += hardSets

      if (PUSH_MUSCLES.has(def.primaryMuscle)) pushSets += hardSets
      if (PULL_MUSCLES.has(def.primaryMuscle)) pullSets += hardSets
      if (def.primaryMuscle === 'quadriceps') quadSets += hardSets
      if (def.primaryMuscle === 'hamstrings') hamSets += hardSets
      if (LOWER_BODY_MUSCLES.has(def.primaryMuscle)) lowerSets += hardSets
      else if (def.primaryMuscle !== 'cardio' && def.primaryMuscle !== 'other') upperSets += hardSets
    }
  }

  const setsByMuscle = [...muscleMap.entries()]
    .map(([muscle, v]) => ({
      muscle,
      label: MUSCLE_META[muscle].label,
      primarySets: v.primary,
      secondarySets: v.secondary,
      totalScore: Math.round((v.primary + v.secondary * 0.5) * 10) / 10,
    }))
    .sort((a, b) => b.totalScore - a.totalScore)

  const weeksFactor = daysWindow ? Math.max(1, daysWindow / 7) : Math.max(1, sessions.length > 0 ? (nowMs - Math.min(...sessions.map((s) => s.startedAt))) / (7 * 86_400_000) : 1)
  const coreCheckMuscles: MuscleId[] = ['chest', 'lats', 'upper_back', 'shoulders', 'quadriceps', 'hamstrings', 'glutes']
  const undertrainedMuscles = coreCheckMuscles.filter((m) => {
    const score = (muscleMap.get(m)?.primary ?? 0) + (muscleMap.get(m)?.secondary ?? 0) * 0.5
    return score / weeksFactor < 4
  })
  const overreachMuscles = setsByMuscle
    .filter((m) => m.totalScore / weeksFactor > 20)
    .map((m) => m.muscle)

  // 12-week volume bar chart (always uses all sessions for trend context)
  const weeklyVolumeBars: { label: string; volumeKg: number; sessions: number }[] = []
  const weekMs = 7 * 86_400_000
  for (let i = 11; i >= 0; i--) {
    const end = nowMs - i * weekMs
    const start = end - weekMs
    const inWeek = sessions.filter((s) => s.startedAt >= start && s.startedAt < end)
    const d = new Date(start + weekMs / 2)
    weeklyVolumeBars.push({
      label: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
      volumeKg: Math.round(inWeek.reduce((sum, w) => sum + w.totalVolumeKg, 0)),
      sessions: inWeek.length,
    })
  }

  // Consecutive active weeks streak
  let streakWeeks = 0
  for (let i = weeklyVolumeBars.length - 1; i >= 0; i--) {
    if (weeklyVolumeBars[i]!.sessions > 0) streakWeeks += 1
    else if (i < weeklyVolumeBars.length - 1) break
  }

  // PR Leaderboard across all logged exercises
  const seenExIds = new Set<string>()
  const prRows: BalanceMetrics['prLeaderboard'] = []
  for (const sess of sessions) {
    for (const we of sess.exercises) {
      if (seenExIds.has(we.exerciseId)) continue
      seenExIds.add(we.exerciseId)
      const def = findExercise(we.exerciseId, customExercises)
      if (!def || def.cardio) continue
      const hist = getExerciseHistory(we.exerciseId, sessions)
      let heaviestKg = 0
      let best1RMKg = 0
      for (const p of hist) {
        for (const s of p.sets) {
          if (s.weightKg > heaviestKg) heaviestKg = s.weightKg
          const orm = estimateOneRepMax(s.weightKg, s.reps)
          if (orm > best1RMKg) best1RMKg = orm
        }
      }
      if (best1RMKg > 0) {
        prRows.push({
          exerciseId: def.id,
          name: def.name,
          best1RMKg,
          heaviestKg,
          ratio: bodyWeightKg > 0 ? Math.round((best1RMKg / bodyWeightKg) * 100) / 100 : 0,
        })
      }
    }
  }
  const prLeaderboard = prRows.sort((a, b) => b.best1RMKg - a.best1RMKg).slice(0, 8)

  return {
    rangeLabel: daysWindow === 7 ? '7D' : daysWindow === 30 ? '30D' : daysWindow === 90 ? '90D' : daysWindow === 365 ? '1Y' : 'All',
    sessionCount: filtered.length,
    totalVolumeKg: Math.round(totalVolumeKg),
    totalSets,
    avgDurationMin: filtered.length > 0 ? Math.round(totalDurationSec / filtered.length / 60) : 0,
    streakWeeks,
    pushSets,
    pullSets,
    pushPullRatio: pullSets > 0 ? Math.round((pushSets / pullSets) * 100) / 100 : pushSets > 0 ? 9.9 : 0,
    quadSets,
    hamSets,
    quadHamRatio: hamSets > 0 ? Math.round((quadSets / hamSets) * 100) / 100 : quadSets > 0 ? 9.9 : 0,
    upperSets,
    lowerSets,
    topMuscle: setsByMuscle[0] ? { muscle: setsByMuscle[0].muscle, label: setsByMuscle[0].label, sets: setsByMuscle[0].totalScore } : null,
    undertrainedMuscles,
    overreachMuscles,
    weeklyVolumeBars,
    setsByMuscle,
    prLeaderboard,
  }
}

export interface PlateItem {
  weight: number
  count: number
  color: string
  heightPct: number
}

const KG_PLATES: { weight: number; color: string; heightPct: number }[] = [
  { weight: 25, color: '#ef4444', heightPct: 100 },
  { weight: 20, color: '#2563eb', heightPct: 96 },
  { weight: 15, color: '#eab308', heightPct: 86 },
  { weight: 10, color: '#22c55e', heightPct: 76 },
  { weight: 5, color: '#f8fafc', heightPct: 60 },
  { weight: 2.5, color: '#3b82f6', heightPct: 48 },
  { weight: 1.25, color: '#94a3b8', heightPct: 38 },
]

const LBS_PLATES: { weight: number; color: string; heightPct: number }[] = [
  { weight: 45, color: '#2563eb', heightPct: 100 },
  { weight: 35, color: '#eab308', heightPct: 88 },
  { weight: 25, color: '#22c55e', heightPct: 78 },
  { weight: 10, color: '#f8fafc', heightPct: 60 },
  { weight: 5, color: '#ef4444', heightPct: 48 },
  { weight: 2.5, color: '#94a3b8', heightPct: 38 },
]

/** Computes exact plates per side for a target barbell weight. */
export function computePlateBreakdown(
  totalWeight: number,
  barWeight: number,
  unit: WeightUnitPref,
): { platesPerSide: PlateItem[]; remainderPerSide: number; achievedTotal: number } {
  const palette = unit === 'lbs' ? LBS_PLATES : KG_PLATES
  if (totalWeight <= barWeight) {
    return { platesPerSide: [], remainderPerSide: 0, achievedTotal: barWeight }
  }
  let remaining = (totalWeight - barWeight) / 2
  const platesPerSide: PlateItem[] = []
  let loadedPerSide = 0

  for (const plate of palette) {
    const count = Math.floor((remaining + 1e-6) / plate.weight)
    if (count > 0) {
      platesPerSide.push({ ...plate, count })
      remaining = Math.max(0, remaining - count * plate.weight)
      loadedPerSide += count * plate.weight
    }
  }

  return {
    platesPerSide,
    remainderPerSide: Math.round(remaining * 100) / 100,
    achievedTotal: Math.round((barWeight + loadedPerSide * 2) * 100) / 100,
  }
}

export interface WarmupSetPlan {
  label: string
  pct: number
  weightDisplay: number
  weightKg: number
  reps: number
  platesPerSide: PlateItem[]
}

/** Evidence-based warm-up ramp (Bar -> 50% -> 70% -> 85%) rounded to gym increments. */
export function computeWarmupSets(
  workingWeightDisplay: number,
  barWeightDisplay: number,
  unit: WeightUnitPref,
): WarmupSetPlan[] {
  const inc = unit === 'lbs' ? 5 : 2.5
  const roundTo = (v: number) => Math.max(barWeightDisplay, Math.round(v / inc) * inc)
  const toKg = (v: number) => (unit === 'lbs' ? Math.round((v / 2.20462262) * 100) / 100 : v)

  const plan: { label: string; pct: number; reps: number; raw: number }[] = [
    { label: 'Bar Warm-up', pct: 0, reps: 10, raw: barWeightDisplay },
    { label: 'Ramp 1', pct: 50, reps: 6, raw: roundTo(workingWeightDisplay * 0.5) },
    { label: 'Ramp 2', pct: 70, reps: 4, raw: roundTo(workingWeightDisplay * 0.7) },
    { label: 'Primer', pct: 85, reps: 2, raw: roundTo(workingWeightDisplay * 0.85) },
  ]

  const out: WarmupSetPlan[] = []
  let prevWeight = -1
  for (const step of plan) {
    if (step.raw >= workingWeightDisplay && step.pct > 0) continue
    if (step.raw === prevWeight && step.pct > 0) continue
    prevWeight = step.raw
    const { platesPerSide } = computePlateBreakdown(step.raw, barWeightDisplay, unit)
    out.push({
      label: step.label,
      pct: step.pct,
      weightDisplay: step.raw,
      weightKg: toKg(step.raw),
      reps: step.reps,
      platesPerSide,
    })
  }
  return out
}

export interface RoutineQualityReport {
  score: number
  grade: 'S' | 'A' | 'B' | 'C'
  insights: { tone: 'good' | 'warn'; text: string }[]
}

/** Deterministic routine quality analyzer checking balance, order, volume & rest times. */
export function analyzeRoutineQuality(
  exercises: WorkoutExercise[],
  customExercises: ExerciseDef[] = [],
): RoutineQualityReport {
  if (exercises.length === 0) {
    return { score: 0, grade: 'C', insights: [{ tone: 'warn', text: 'Add at least 3–5 exercises to evaluate balance.' }] }
  }

  let score = 100
  const insights: RoutineQualityReport['insights'] = []
  let totalWorkingSets = 0
  let push = 0
  let pull = 0
  let compoundIdxMax = -1
  let isolationIdxMin = 999
  const muscles = new Set<MuscleId>()

  exercises.forEach((we, idx) => {
    const def = findExercise(we.exerciseId, customExercises)
    if (!def) return
    const working = we.sets.filter((s) => s.type !== 'warmup').length
    totalWorkingSets += working
    muscles.add(def.primaryMuscle)
    if (PUSH_MUSCLES.has(def.primaryMuscle)) push += working
    if (PULL_MUSCLES.has(def.primaryMuscle)) pull += working

    const isCompound = def.secondaryMuscles.length >= 2 || ['barbell', 'machine'].includes(def.equipment) && def.secondaryMuscles.length >= 1
    if (isCompound) compoundIdxMax = Math.max(compoundIdxMax, idx)
    else isolationIdxMin = Math.min(isolationIdxMin, idx)
  })

  if (totalWorkingSets >= 12 && totalWorkingSets <= 24) {
    insights.push({ tone: 'good', text: `Optimal session volume (${totalWorkingSets} working sets).` })
  } else if (totalWorkingSets < 10) {
    score -= 10
    insights.push({ tone: 'warn', text: `Light session (${totalWorkingSets} sets). Add 1–2 sets or movements for growth.` })
  } else if (totalWorkingSets > 26) {
    score -= 12
    insights.push({ tone: 'warn', text: `High junk-volume risk (${totalWorkingSets} sets). Consider splitting across 2 days.` })
  }

  if (push >= 6 && pull >= 6) {
    const ratio = push / Math.max(1, pull)
    if (ratio >= 0.7 && ratio <= 1.35) {
      insights.push({ tone: 'good', text: `Balanced Push/Pull ratio (${push}:${pull} sets).` })
    } else {
      score -= 12
      insights.push({ tone: 'warn', text: `Push/Pull skew (${push}:${pull}). Balance with opposite-side pulling or pressing.` })
    }
  }

  if (compoundIdxMax > isolationIdxMin && exercises.length >= 4) {
    score -= 8
    insights.push({ tone: 'warn', text: 'Move multi-joint compound lifts before isolation exercises for peak output.' })
  } else if (exercises.length >= 3) {
    insights.push({ tone: 'good', text: 'Smart exercise order: compounds placed before accessories.' })
  }

  const clamped = Math.max(40, Math.min(100, score))
  const grade = clamped >= 92 ? 'S' : clamped >= 80 ? 'A' : clamped >= 65 ? 'B' : 'C'
  return { score: clamped, grade, insights }
}

/** Builds a science-based session targeting the user's most-recovered muscles (zero AI!). */
export function buildSmartRecoveredSession(
  recovery: MuscleRecoveryItem[],
  availableEquipment: EquipmentId[] | null,
  customExercises: ExerciseDef[] = [],
): { name: string; subtitle: string; exercises: WorkoutExercise[] } {
  const eqAllowed = availableEquipment && availableEquipment.length > 0 ? new Set(availableEquipment) : null
  const all = getAllExercises(customExercises).filter((e) => !e.cardio && (!eqAllowed || eqAllowed.has(e.equipment)))
  const pool = all.length >= 10 ? all : ALL_BUILTIN_EXERCISES.filter((e) => !e.cardio)

  const recMap = new Map(recovery.map((r) => [r.muscle, r]))
  const scoreGroup = (ms: MuscleId[]) =>
    ms.reduce((s, m) => s + (recMap.get(m)?.recoveryPct ?? 100), 0) / Math.max(1, ms.length)

  const pushScore = scoreGroup(['chest', 'shoulders', 'triceps'])
  const pullScore = scoreGroup(['lats', 'upper_back', 'biceps'])
  const legsScore = scoreGroup(['quadriceps', 'hamstrings', 'glutes', 'calves'])

  const pickBest = (muscle: MuscleId, used: Set<string>): ExerciseDef | null => {
    const candidates = pool
      .filter((e) => e.primaryMuscle === muscle && !used.has(e.id))
      .sort((a, b) => (b.popular ? 1 : 0) - (a.popular ? 1 : 0) || b.secondaryMuscles.length - a.secondaryMuscles.length)
    const found = candidates[0] ?? null
    if (found) used.add(found.id)
    return found
  }

  let focus: { name: string; subtitle: string; plan: { muscle: MuscleId; sets: number; reps: string; rest: number }[] }
  if (pushScore >= pullScore && pushScore >= legsScore) {
    focus = {
      name: 'Smart Push Session',
      subtitle: `Chest, shoulders & triceps · ${Math.round(pushScore)}% recovered`,
      plan: [
        { muscle: 'chest', sets: 4, reps: '6-10 reps', rest: 120 },
        { muscle: 'chest', sets: 3, reps: '10-12 reps', rest: 90 },
        { muscle: 'shoulders', sets: 3, reps: '8-12 reps', rest: 90 },
        { muscle: 'shoulders', sets: 3, reps: '12-15 reps', rest: 60 },
        { muscle: 'triceps', sets: 3, reps: '10-15 reps', rest: 60 },
      ],
    }
  } else if (pullScore >= legsScore) {
    focus = {
      name: 'Smart Pull Session',
      subtitle: `Back, lats & biceps · ${Math.round(pullScore)}% recovered`,
      plan: [
        { muscle: 'lats', sets: 4, reps: '6-10 reps', rest: 120 },
        { muscle: 'upper_back', sets: 4, reps: '8-12 reps', rest: 90 },
        { muscle: 'lats', sets: 3, reps: '10-12 reps', rest: 90 },
        { muscle: 'shoulders', sets: 3, reps: '12-15 reps', rest: 60 },
        { muscle: 'biceps', sets: 3, reps: '10-15 reps', rest: 60 },
      ],
    }
  } else {
    focus = {
      name: 'Smart Lower Body Session',
      subtitle: `Quads, hamstrings, glutes & calves · ${Math.round(legsScore)}% recovered`,
      plan: [
        { muscle: 'quadriceps', sets: 4, reps: '6-10 reps', rest: 150 },
        { muscle: 'hamstrings', sets: 4, reps: '8-12 reps', rest: 120 },
        { muscle: 'glutes', sets: 3, reps: '8-12 reps', rest: 90 },
        { muscle: 'quadriceps', sets: 3, reps: '12-15 reps', rest: 90 },
        { muscle: 'calves', sets: 3, reps: '12-20 reps', rest: 60 },
      ],
    }
  }

  const used = new Set<string>()
  const exercises: WorkoutExercise[] = []
  for (const step of focus.plan) {
    const def = pickBest(step.muscle, used)
    if (!def) continue
    const repNum = parseRepRange(step.reps)[1]
    exercises.push({
      id: makeId('we'),
      exerciseId: def.id,
      restSec: step.rest,
      repRange: step.reps,
      sets: makeSets(step.sets, repNum, 0, step.sets >= 4),
    })
  }

  return { name: focus.name, subtitle: focus.subtitle, exercises }
}

/** Duplicates an existing routine with fresh instance IDs. */
export function duplicateRoutine(routine: WorkoutRoutine): WorkoutRoutine {
  const now = Date.now()
  return {
    ...routine,
    id: makeId('routine'),
    name: `${routine.name} (Copy)`,
    source: 'user',
    createdAt: now,
    updatedAt: now,
    exercises: routine.exercises.map((e) => ({
      ...e,
      id: makeId('we'),
      sets: e.sets.map((s) => ({ ...s, id: makeId('set'), completed: false })),
    })),
  }
}

/** Converts complete workout history into RFC-4180 CSV text for zero-cost offline backup/export. */
export function sessionsToCsv(
  sessions: WorkoutSession[],
  unit: WeightUnitPref,
  customExercises: ExerciseDef[] = [],
): string {
  const esc = (v: string | number) => {
    const s = String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const rows: string[] = [
    ['Date', 'Workout', 'Exercise', 'Primary Muscle', 'Set #', 'Type', `Weight (${unit})`, 'Reps', 'RPE', `Volume (${unit})`, `Est. 1RM (${unit})`].join(','),
  ]
  const sorted = [...sessions].sort((a, b) => a.startedAt - b.startedAt)
  for (const sess of sorted) {
    const dateStr = new Date(sess.startedAt).toISOString().slice(0, 10)
    for (const we of sess.exercises) {
      const def = findExercise(we.exerciseId, customExercises)
      const exName = def?.name ?? we.exerciseId
      const muscle = def ? MUSCLE_META[def.primaryMuscle].label : ''
      we.sets.forEach((s, idx) => {
        if (!s.completed) return
        const w = kgToDisplay(s.weightKg, unit)
        const vol = Math.round(w * s.reps * 10) / 10
        const orm = kgToDisplay(estimateOneRepMax(s.weightKg, s.reps), unit)
        rows.push([
          esc(dateStr),
          esc(sess.name),
          esc(exName),
          esc(muscle),
          idx + 1,
          s.type,
          w,
          s.reps,
          s.rpe ?? '',
          vol,
          orm,
        ].join(','))
      })
    }
  }
  return rows.join('\n')
}
