import { MUSCLE_META, findExercise, type ExerciseDef, type WeightUnitPref, type WorkoutSession } from './workoutData.ts'
import { computeExercisePRs, estimateOneRepMax, formatWeight, getExerciseHistory, kgToDisplay } from './workoutMath.ts'
import { detectWorkoutType } from './workoutSmartPlan.ts'

export type PrKind = 'weight' | 'e1rm' | 'volume'

export interface ExerciseSummaryRow {
  exerciseId: string
  name: string
  primaryMuscle: string
  isCardio: boolean
  completedSets: number
  workingSets: number
  totalReps: number
  volumeKg: number
  topWeightKg: number
  topReps: number
  bestE1RMKg: number
  topSetLabel: string
  prKinds: PrKind[]
  previousBestWeightKg: number
  previousBestE1RMKg: number
}

export interface MuscleShareRow {
  label: string
  pct: number
  sets: number
}

export interface SessionSummaryInsights {
  splitLabel: string
  exercisesPerformed: ExerciseSummaryRow[]
  prHighlights: ExerciseSummaryRow[]
  topLift: ExerciseSummaryRow | null
  heaviestLift: ExerciseSummaryRow | null
  muscleShare: MuscleShareRow[]
  totalReps: number
  avgVolumePerSetKg: number
  volumePerMinKg: number
  prTotalCount: number
  peakStrengthRatioLabel: string | null
  intensityTag: string
}

/**
 * Computes rich post-workout analytics, per-exercise PR comparisons, top lifts,
 * muscle distribution %, and session density stats from a completed session.
 */
export function buildSessionSummaryInsights(
  session: WorkoutSession,
  allSessions: WorkoutSession[] = [],
  customExercises: ExerciseDef[] = [],
  unit: WeightUnitPref = 'kg',
  bodyWeightKg?: number,
): SessionSummaryInsights {
  const priorSessions = allSessions.filter(
    (s) => s.id !== session.id && s.startedAt < session.startedAt,
  )

  const split = detectWorkoutType(session.exercises, customExercises)
  const rows: ExerciseSummaryRow[] = []
  const muscleScore = new Map<string, number>()

  let totalReps = 0
  let workingSetTotal = 0

  for (const we of session.exercises) {
    const done = we.sets.filter((s) => s.completed && !s.skipped)
    if (done.length === 0) continue

    const def = findExercise(we.exerciseId, customExercises)
    const name = def?.name ?? we.exerciseId.replace(/_/g, ' ')
    const primaryMuscle = def ? MUSCLE_META[def.primaryMuscle].label : 'General'
    const isCardio = Boolean(def?.cardio)

    const working = done.filter((s) => s.type !== 'warmup')
    const counted = working.length > 0 ? working : done

    let topWeightKg = 0
    let topReps = 0
    let bestE1RMKg = 0
    let bestE1RMWeight = 0
    let bestE1RMReps = 0
    let bestSetLeft: number | undefined
    let bestSetRight: number | undefined
    let volumeKg = 0
    let exReps = 0
    let bestSetVol = 0

    for (const s of counted) {
      exReps += s.reps
      const setVol = s.weightKg * s.reps
      if (!isCardio && s.weightKg > 0 && s.reps > 0) {
        volumeKg += setVol
        if (setVol > bestSetVol) bestSetVol = setVol
      }
      if (s.weightKg > topWeightKg || (s.weightKg === topWeightKg && s.reps > topReps)) {
        topWeightKg = s.weightKg
        topReps = s.reps
      }
      const orm = !isCardio && s.weightKg > 0 && s.reps > 0 ? estimateOneRepMax(s.weightKg, s.reps) : 0
      if (orm > bestE1RMKg) {
        bestE1RMKg = orm
        bestE1RMWeight = s.weightKg
        bestE1RMReps = s.reps
        bestSetLeft = s.leftReps
        bestSetRight = s.rightReps
      }
    }

    totalReps += exReps
    workingSetTotal += counted.length

    // Compare against prior completed sessions for accurate PR detection
    const hist = getExerciseHistory(we.exerciseId, priorSessions)
    const prevPrs = computeExercisePRs(hist)
    const prKinds: PrKind[] = []
    if (!isCardio && hist.length > 0) {
      if (prevPrs.heaviestKg > 0 && topWeightKg > prevPrs.heaviestKg + 0.05) {
        prKinds.push('weight')
      }
      if (prevPrs.best1RMKg > 0 && bestE1RMKg > prevPrs.best1RMKg + 0.25) {
        prKinds.push('e1rm')
      } else if (prKinds.length === 0 && prevPrs.bestSetVolKg > 0 && bestSetVol > prevPrs.bestSetVolKg + 1) {
        prKinds.push('volume')
      }
    }

    const displayTopW = bestE1RMWeight > 0 ? bestE1RMWeight : topWeightKg
    const displayTopR = bestE1RMReps > 0 ? bestE1RMReps : topReps
    const sideStr =
      bestSetLeft !== undefined && bestSetRight !== undefined
        ? `L${bestSetLeft}/R${bestSetRight}`
        : String(displayTopR)
    const topSetLabel = isCardio
      ? `${exReps} min`
      : displayTopW > 0
        ? `${formatWeight(displayTopW, unit)} × ${sideStr}`
        : `BW × ${sideStr}`

    // Muscle share weighting (primary 1.0, secondary 0.35)
    if (def) {
      muscleScore.set(primaryMuscle, (muscleScore.get(primaryMuscle) ?? 0) + counted.length)
      for (const sec of def.secondaryMuscles) {
        const secLabel = MUSCLE_META[sec].label
        muscleScore.set(secLabel, (muscleScore.get(secLabel) ?? 0) + counted.length * 0.35)
      }
    } else {
      muscleScore.set(primaryMuscle, (muscleScore.get(primaryMuscle) ?? 0) + counted.length)
    }

    rows.push({
      exerciseId: we.exerciseId,
      name,
      primaryMuscle,
      isCardio,
      completedSets: done.length,
      workingSets: counted.length,
      totalReps: exReps,
      volumeKg: Math.round(volumeKg),
      topWeightKg,
      topReps,
      bestE1RMKg: Math.round(bestE1RMKg * 10) / 10,
      topSetLabel,
      prKinds,
      previousBestWeightKg: prevPrs.heaviestKg,
      previousBestE1RMKg: prevPrs.best1RMKg,
    })
  }

  const totalScore = [...muscleScore.values()].reduce((a, b) => a + b, 0) || 1
  const muscleShare: MuscleShareRow[] = [...muscleScore.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([label, score]) => ({
      label,
      sets: Math.round(score),
      pct: Math.max(1, Math.round((score / totalScore) * 100)),
    }))

  const weightedRows = rows.filter((r) => !r.isCardio && r.bestE1RMKg > 0)
  const topLift = [...weightedRows].sort((a, b) => b.bestE1RMKg - a.bestE1RMKg)[0] ?? null
  const heaviestLift = [...weightedRows].sort((a, b) => b.topWeightKg - a.topWeightKg)[0] ?? null

  const prHighlights = rows
    .filter((r) => r.prKinds.length > 0)
    .sort((a, b) => {
      const aW = a.prKinds.includes('weight') ? 2 : 1
      const bW = b.prKinds.includes('weight') ? 2 : 1
      if (bW !== aW) return bW - aW
      return b.bestE1RMKg - a.bestE1RMKg
    })

  const durationMin = Math.max(1, session.durationSec / 60)
  const effectiveVolume = session.totalVolumeKg > 0
    ? session.totalVolumeKg
    : rows.reduce((sum, r) => sum + r.volumeKg, 0)
  const avgVolumePerSetKg = workingSetTotal > 0 ? Math.round(effectiveVolume / workingSetTotal) : 0
  const volumePerMinKg = Math.round(effectiveVolume / durationMin)

  let peakStrengthRatioLabel: string | null = null
  if (topLift && bodyWeightKg && bodyWeightKg > 30) {
    const ratio = topLift.bestE1RMKg / bodyWeightKg
    if (ratio >= 0.4) {
      peakStrengthRatioLabel = `${ratio.toFixed(2)}× BW`
    }
  }

  const intensityTag =
    session.completedSets >= 22 || effectiveVolume >= 12000
      ? 'High Volume'
      : prHighlights.length >= 2
        ? 'Peak PR'
        : volumePerMinKg >= 160
          ? 'High Density'
          : session.completedSets >= 14
            ? 'Solid Output'
            : 'Focused Session'

  return {
    splitLabel: split.confidence >= 0.45 ? split.label : 'Training Session',
    exercisesPerformed: rows,
    prHighlights,
    topLift,
    heaviestLift,
    muscleShare,
    totalReps,
    avgVolumePerSetKg,
    volumePerMinKg,
    prTotalCount: Math.max(session.prCount ?? 0, prHighlights.length),
    peakStrengthRatioLabel,
    intensityTag,
  }
}

export function formatShortVolumeValue(kg: number, unit: WeightUnitPref): string {
  const v = Math.round(kgToDisplay(kg, unit))
  return `${v.toLocaleString()} ${unit}`
}
