import { useEffect, useMemo, useRef, useState } from 'react'
import type { Slug } from 'react-muscle-highlighter'
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  ArrowUpDown,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  FastForward,
  Flame,
  Link2,
  MoreVertical,
  Plus,
  RotateCcw,
  Settings2,
  Timer,
  Trash2,
} from 'lucide-react'
import { getExerciseCaution, type WorkoutHealthScreening } from '../lib/healthProfile.ts'
import { MUSCLE_META, findExercise, makeId, type ExerciseDef, type MuscleId, type SetType, type WeightUnitPref, type WorkoutExercise, type WorkoutSession, type WorkoutSet } from '../lib/workoutData.ts'
import {
  computeSessionTotals,
  countNewPRsInSession,
  displayToKg,
  estimateOneRepMax,
  formatClockTimer,
  formatRestLabel,
  formatVolume,
  formatWeight,
  formatWorkoutDuration,
  getExerciseHistory,
  getTrainedMuscles,
  kgToDisplay,
  type ActiveWorkoutDraft,
} from '../lib/workoutMath.ts'
import { computeMuscleRecovery, getProgressionHint } from '../lib/smartCoach.ts'
import {
  buildAutoWarmupSets,
  detectExerciseOverlaps,
  detectWorkoutType,
  formatQuickPlateSummary,
  getExerciseOrderMeta,
  isUnilateralExercise,
  needsSmartOrdering,
  smartOrderExercises,
} from '../lib/workoutSmartPlan.ts'
import {
  ConfirmDiscardDialog,
  MuscleDistributionSheet,
  SmartSwapSheet,
  WorkoutSettingsSheet,
  WorkoutSummaryModal,
} from './ActiveWorkoutSheets.tsx'
import { ExerciseRowThumb } from './ExerciseDemoStage.tsx'
import { DualMusclePreview, MUSCLE_TO_SLUGS } from './MuscleSvg.tsx'
import { WarmupPlateCalculator } from './WarmupPlateCalculator.tsx'
import { readStorageString, writeStorageString } from '../lib/safeStorage.ts'
import { useBodyScrollLock, useEscapeKey } from './ui.tsx'

const BAR_PRESETS_KG = [20, 15, 10, 0]
const BAR_PRESETS_LBS = [45, 35, 25, 0]
const getNowMs = () => Date.now()

const SET_TYPE_BADGE: Record<SetType, { label: string; cls: string }> = {
  warmup: { label: 'W', cls: 'text-amber-400' },
  normal: { label: '', cls: 'text-zinc-200' },
  drop: { label: 'D', cls: 'text-zinc-300' },
  failure: { label: 'F', cls: 'text-rose-400' },
}

function getInitialBarWeightKg(): number {
  try {
    const raw = Number(localStorage.getItem('dietro_bar_weight_kg'))
    if (Number.isFinite(raw) && raw >= 0 && raw <= 40) return raw
  } catch {
    /* ignore */
  }
  return 20
}

const SET_TYPE_OPTIONS: { type: SetType; label: string; badge: string }[] = [
  { type: 'normal', label: 'Working Set', badge: '1' },
  { type: 'warmup', label: 'Warm-up', badge: 'W' },
  { type: 'drop', label: 'Drop Set', badge: 'D' },
  { type: 'failure', label: 'To Failure', badge: 'F' },
]

export function ActiveWorkout({
  draft,
  sessions,
  customExercises,
  exerciseNotes,
  unit,
  bodyWeightKg,
  gender = 'male',
  workoutScreening,
  onChangeUnit,
  onUpdateDraft,
  onOpenLibrary,
  onOpenExerciseDetail,
  onMinimize,
  onDiscard,
  onFinish,
}: {
  draft: ActiveWorkoutDraft
  sessions: WorkoutSession[]
  customExercises: ExerciseDef[]
  exerciseNotes: Record<string, string>
  unit: WeightUnitPref
  bodyWeightKg: number
  gender?: 'male' | 'female'
  workoutScreening?: WorkoutHealthScreening
  onChangeUnit: (u: WeightUnitPref) => void
  onUpdateDraft: (next: ActiveWorkoutDraft) => void
  onOpenLibrary: () => void
  onOpenExerciseDetail: (ex: ExerciseDef) => void
  onMinimize: () => void
  onDiscard: () => void
  onFinish: (session: WorkoutSession) => Promise<void>
}) {
  const [elapsedSec, setElapsedSec] = useState(() => Math.max(0, Math.floor((Date.now() - draft.startedAt) / 1000)))
  const [showSettings, setShowSettings] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [autoRest, setAutoRest] = useState(() => readStorageString('dietro_auto_rest', '1') !== '0')
  const [showRpe, setShowRpe] = useState(() => readStorageString('dietro_show_rpe', '0') === '1')
  const [openMenuExId, setOpenMenuExId] = useState<string | null>(null)
  const [showMuscleSheet, setShowMuscleSheet] = useState(false)
  const [selectedSlug, setSelectedSlug] = useState<Slug | null>(null)
  const [calcTarget, setCalcTarget] = useState<{ exInstanceId: string; name: string; weightDisplay: number } | null>(null)
  const [swapTarget, setSwapTarget] = useState<{ exInstanceId: string; def: ExerciseDef } | null>(null)
  const [summary, setSummary] = useState<WorkoutSession | null>(null)
  const [barWeightKg, setBarWeightKg] = useState<number>(getInitialBarWeightKg)
  const [showWarmup, setShowWarmup] = useState(true)
  const [warmupDoneIds, setWarmupDoneIds] = useState<string[]>([])
  const [restEndsAt, setRestEndsAt] = useState<number | null>(() => {
    return draft.restEndsAt && draft.restEndsAt > Date.now() ? draft.restEndsAt : null
  })
  const [restTotal, setRestTotal] = useState<number>(() => draft.restTotalSec ?? 90)
  const [restLeft, setRestLeft] = useState<number>(() => {
    return draft.restEndsAt && draft.restEndsAt > Date.now()
      ? Math.max(0, Math.ceil((draft.restEndsAt - Date.now()) / 1000))
      : 0
  })
  const [totalRestSec, setTotalRestSec] = useState<number>(() => draft.totalRestSec ?? 0)
  const totalRestRef = useRef<number>(draft.totalRestSec ?? 0)
  const lastRestTickRef = useRef<number | null>(null)
  const [undoTarget, setUndoTarget] = useState<{ exInstanceId: string; setId: string; exName: string; setLabel: string } | null>(null)
  const [activeSetMenu, setActiveSetMenu] = useState<{ exInstanceId: string; setId: string; exName: string; setLabel: string; set: WorkoutSet } | null>(null)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null)

  useBodyScrollLock()
  useEscapeKey(() => {
    if (undoTarget) { setUndoTarget(null); return }
    if (activeSetMenu) { setActiveSetMenu(null); return }
    if (showSettings || showMuscleSheet || calcTarget || swapTarget || confirmDiscard || summary) return
    onMinimize()
  })

  useEffect(() => {
    totalRestRef.current = totalRestSec
  }, [totalRestSec])

  useEffect(() => {
    if (!toastMsg) return
    const t = window.setTimeout(() => setToastMsg(null), 2400)
    return () => window.clearTimeout(t)
  }, [toastMsg])

  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - draft.startedAt) / 1000)))
    }, 1000)
    return () => window.clearInterval(id)
  }, [draft.startedAt])

  useEffect(() => {
    if (!restEndsAt) {
      lastRestTickRef.current = null
      return
    }
    const tick = () => {
      const now = Date.now()
      if (lastRestTickRef.current !== null) {
        const delta = Math.max(0, Math.min(3600, Math.round((now - lastRestTickRef.current) / 1000)))
        if (delta > 0) {
          setTotalRestSec((t) => {
            const next = t + delta
            totalRestRef.current = next
            return next
          })
          lastRestTickRef.current = now
        }
      } else {
        lastRestTickRef.current = now
      }
      const remaining = Math.max(0, Math.ceil((restEndsAt - now) / 1000))
      setRestLeft(remaining)
      if (remaining <= 0) {
        navigator.vibrate?.([80, 40, 80])
        setRestEndsAt(null)
        lastRestTickRef.current = null
      }
    }
    tick()
    const id = window.setInterval(tick, 500)
    return () => window.clearInterval(id)
  }, [restEndsAt])

  const activeLiftSec = Math.max(0, elapsedSec - totalRestSec)

  const totals = useMemo(
    () => computeSessionTotals(draft.exercises, bodyWeightKg, elapsedSec),
    [draft.exercises, bodyWeightKg, elapsedSec],
  )
  const muscles = useMemo(
    () => getTrainedMuscles(draft.exercises, customExercises, true),
    [draft.exercises, customExercises],
  )
  const plannedMuscles = useMemo(
    () => getTrainedMuscles(draft.exercises, customExercises, false),
    [draft.exercises, customExercises],
  )

  const muscleBreakdown = useMemo(() => {
    const map = new Map<
      MuscleId,
      { muscle: MuscleId; label: string; score: number; primarySets: number; secondarySets: number; completedSets: number; exercises: Set<string> }
    >()
    const ensure = (m: MuscleId) => {
      let row = map.get(m)
      if (!row) {
        row = {
          muscle: m,
          label: MUSCLE_META[m].label,
          score: 0,
          primarySets: 0,
          secondarySets: 0,
          completedSets: 0,
          exercises: new Set<string>(),
        }
        map.set(m, row)
      }
      return row
    }
    for (const we of draft.exercises) {
      const def = findExercise(we.exerciseId, customExercises)
      if (!def) continue
      const totalSets = Math.max(1, we.sets.length)
      const doneSets = we.sets.filter((s) => s.completed).length
      const pRow = ensure(def.primaryMuscle)
      pRow.primarySets += totalSets
      pRow.completedSets += doneSets
      pRow.score += totalSets
      pRow.exercises.add(def.name)
      for (const sec of def.secondaryMuscles) {
        const sRow = ensure(sec)
        sRow.secondarySets += totalSets
        sRow.completedSets += doneSets
        sRow.score += totalSets * 0.5
        sRow.exercises.add(def.name)
      }
    }
    return [...map.values()]
      .sort((a, b) => b.score - a.score)
      .map((r) => ({ ...r, exerciseNames: [...r.exercises] }))
  }, [draft.exercises, customExercises])

  const intensityByMuscle = useMemo(() => {
    const out: Partial<Record<MuscleId, number>> = {}
    const maxScore = Math.max(1, muscleBreakdown[0]?.score ?? 1)
    for (const row of muscleBreakdown) {
      const doneBoost = row.completedSets > 0 ? 0.2 : 0
      out[row.muscle] = Math.min(1, row.score / maxScore + doneBoost)
    }
    return out
  }, [muscleBreakdown])

  const weeklyRecoveryMap = useMemo(() => {
    const items = computeMuscleRecovery(sessions, customExercises)
    return new Map(items.map((r) => [r.muscle, r]))
  }, [sessions, customExercises])

  const selectedExercises = useMemo(() => {
    if (!selectedSlug) return []
    const names = new Set<string>()
    for (const we of draft.exercises) {
      const def = findExercise(we.exerciseId, customExercises)
      if (!def) continue
      const allMuscles = [def.primaryMuscle, ...def.secondaryMuscles]
      if (allMuscles.some((m) => (MUSCLE_TO_SLUGS[m] ?? []).includes(selectedSlug))) {
        names.add(def.name)
      }
    }
    return [...names]
  }, [selectedSlug, draft.exercises, customExercises])

  const previousSetsByEx = useMemo(() => {
    const map = new Map<string, WorkoutSet[]>()
    for (const we of draft.exercises) {
      if (map.has(we.exerciseId)) continue
      const hist = getExerciseHistory(we.exerciseId, sessions)
      if (hist.length > 0) map.set(we.exerciseId, hist[hist.length - 1]!.sets)
    }
    return map
  }, [draft.exercises, sessions])

  const detectedType = useMemo(
    () => detectWorkoutType(draft.exercises, customExercises),
    [draft.exercises, customExercises],
  )
  const needsOrder = useMemo(
    () => needsSmartOrdering(draft.exercises, customExercises),
    [draft.exercises, customExercises],
  )
  const overlaps = useMemo(
    () => detectExerciseOverlaps(draft.exercises, customExercises),
    [draft.exercises, customExercises],
  )
  const estDurationMin = useMemo(() => {
    let sec = 0
    for (const we of draft.exercises) {
      sec += we.sets.length * 40 + Math.max(0, we.sets.length - 1) * Math.max(45, we.restSec || 90)
    }
    return Math.max(10, Math.round(sec / 60))
  }, [draft.exercises])
  const workingSetsCount = useMemo(
    () => draft.exercises.reduce((sum, we) => sum + we.sets.filter((s) => s.type !== 'warmup').length, 0),
    [draft.exercises],
  )

  const barWeightDisplay = useMemo(() => {
    if (unit === 'lbs') {
      const approx = Math.round(barWeightKg * 2.20462)
      const nearest = BAR_PRESETS_LBS.reduce((best, cur) =>
        Math.abs(cur - approx) < Math.abs(best - approx) ? cur : best,
      )
      return nearest
    }
    return barWeightKg
  }, [barWeightKg, unit])

  const barPresets = unit === 'lbs' ? BAR_PRESETS_LBS : BAR_PRESETS_KG
  const warmupDoneCount = detectedType.warmup.drills.filter((d) => warmupDoneIds.includes(d.id)).length
  const isGenericName = !draft.name.trim() || /^(workout|new workout|untitled)/i.test(draft.name.trim())

  function persistBarWeightDisplay(displayVal: number) {
    const kgVal = unit === 'lbs' ? Math.round((displayVal / 2.20462262) * 10) / 10 : displayVal
    setBarWeightKg(kgVal)
    try {
      localStorage.setItem('dietro_bar_weight_kg', String(kgVal))
    } catch {
      /* ignore */
    }
  }

  function updateExercise(exInstanceId: string, updater: (we: WorkoutExercise) => WorkoutExercise) {
    onUpdateDraft({
      ...draft,
      totalRestSec: totalRestRef.current,
      exercises: draft.exercises.map((we) => (we.id === exInstanceId ? updater(we) : we)),
    })
  }

  function handleCheckTap(we: WorkoutExercise, def: ExerciseDef, set: WorkoutSet, setLabel: string) {
    if (set.skipped) {
      // Unskip cleanly first
      updateExercise(we.id, (cur) => ({
        ...cur,
        sets: cur.sets.map((s) => (s.id === set.id ? { ...s, skipped: false } : s)),
      }))
      setToastMsg(`Set ${setLabel} restored`)
      return
    }
    if (set.completed) {
      // Safety guard: never silently undo a completed set!
      setUndoTarget({ exInstanceId: we.id, setId: set.id, exName: def.name, setLabel })
      return
    }
    const now = getNowMs()
    const nextExercises = draft.exercises.map((item) =>
      item.id === we.id
        ? {
            ...item,
            sets: item.sets.map((s) =>
              s.id === set.id ? { ...s, completed: true, skipped: false, completedAt: now } : s,
            ),
          }
        : item,
    )
    navigator.vibrate?.(12)
    if (autoRest && we.restSec > 0) {
      const endsAt = now + we.restSec * 1000
      lastRestTickRef.current = now
      setRestTotal(we.restSec)
      setRestLeft(we.restSec)
      setRestEndsAt(endsAt)
      onUpdateDraft({
        ...draft,
        totalRestSec: totalRestRef.current,
        restEndsAt: endsAt,
        restTotalSec: we.restSec,
        exercises: nextExercises,
      })
    } else {
      onUpdateDraft({
        ...draft,
        totalRestSec: totalRestRef.current,
        exercises: nextExercises,
      })
    }
  }

  function confirmUndoSet() {
    if (!undoTarget) return
    updateExercise(undoTarget.exInstanceId, (cur) => ({
      ...cur,
      sets: cur.sets.map((s) =>
        s.id === undoTarget.setId ? { ...s, completed: false, completedAt: undefined } : s,
      ),
    }))
    setToastMsg(`Undid set ${undoTarget.setLabel}`)
    setUndoTarget(null)
  }

  function toggleSkipSet(exInstanceId: string, setId: string, currentlySkipped: boolean) {
    updateExercise(exInstanceId, (cur) => ({
      ...cur,
      sets: cur.sets.map((s) =>
        s.id === setId
          ? { ...s, skipped: !currentlySkipped, completed: currentlySkipped ? s.completed : false }
          : s,
      ),
    }))
    setToastMsg(currentlySkipped ? 'Set restored' : 'Set skipped')
    setActiveSetMenu(null)
  }

  function toggleUnilateral(we: WorkoutExercise, def: ExerciseDef) {
    const currentlyUni = we.unilateral ?? isUnilateralExercise(def)
    const nextUni = !currentlyUni
    updateExercise(we.id, (cur) => ({
      ...cur,
      unilateral: nextUni,
      sets: cur.sets.map((s) => {
        if (!nextUni) return s
        if (s.leftReps !== undefined && s.rightReps !== undefined) return s
        const halfL = Math.ceil((s.reps || 0) / 2)
        const halfR = Math.floor((s.reps || 0) / 2)
        return { ...s, leftReps: halfL, rightReps: halfR }
      }),
    }))
    setToastMsg(nextUni ? 'Switched to Left / Right tracking' : 'Switched to single rep count')
    setOpenMenuExId(null)
  }

  function addSet(we: WorkoutExercise) {
    const last = we.sets[we.sets.length - 1]
    const nextSet: WorkoutSet = {
      id: makeId('set'),
      type: 'normal',
      weightKg: last?.weightKg ?? 0,
      reps: last?.reps ?? 10,
      leftReps: last?.leftReps,
      rightReps: last?.rightReps,
      completed: false,
    }
    updateExercise(we.id, (cur) => ({ ...cur, sets: [...cur.sets, nextSet] }))
  }

  function removeSet(we: WorkoutExercise, setId: string) {
    updateExercise(we.id, (cur) => ({ ...cur, sets: cur.sets.filter((s) => s.id !== setId) }))
  }

  function removeExercise(exInstanceId: string) {
    onUpdateDraft({ ...draft, exercises: draft.exercises.filter((we) => we.id !== exInstanceId) })
    setOpenMenuExId(null)
  }

  function toggleSupersetWithNext(idx: number) {
    const cur = draft.exercises[idx]
    const next = draft.exercises[idx + 1]
    if (!cur) return
    if (cur.supersetGroup !== undefined) {
      const grp = cur.supersetGroup
      onUpdateDraft({
        ...draft,
        exercises: draft.exercises.map((we) => (we.supersetGroup === grp ? { ...we, supersetGroup: undefined } : we)),
      })
    } else if (next) {
      const used = Math.max(0, ...draft.exercises.map((e) => e.supersetGroup ?? 0)) + 1
      onUpdateDraft({
        ...draft,
        exercises: draft.exercises.map((we, i) => (i === idx || i === idx + 1 ? { ...we, supersetGroup: used } : we)),
      })
    }
    setOpenMenuExId(null)
  }

  function swapExercise(exInstanceId: string, nextDef: ExerciseDef) {
    onUpdateDraft({
      ...draft,
      exercises: draft.exercises.map((we) => (we.id === exInstanceId ? { ...we, exerciseId: nextDef.id } : we)),
    })
    setSwapTarget(null)
  }

  function insertWarmups(exInstanceId: string, warmups: { weightKg: number; reps: number }[]) {
    const newSets: WorkoutSet[] = warmups.map((w) => ({
      id: makeId('set'),
      type: 'warmup',
      weightKg: w.weightKg,
      reps: w.reps,
      completed: false,
    }))
    updateExercise(exInstanceId, (cur) => ({
      ...cur,
      sets: [...newSets, ...cur.sets.filter((s) => s.type !== 'warmup')],
    }))
  }

  function applyWorkingWeight(exInstanceId: string, workingWeightKg: number, nextBarWeightKg?: number) {
    if (nextBarWeightKg !== undefined) {
      setBarWeightKg(nextBarWeightKg)
      try {
        localStorage.setItem('dietro_bar_weight_kg', String(nextBarWeightKg))
      } catch {
        /* ignore */
      }
    }
    updateExercise(exInstanceId, (cur) => ({
      ...cur,
      sets: cur.sets.map((s) =>
        !s.completed && s.type !== 'warmup' ? { ...s, weightKg: workingWeightKg } : s,
      ),
    }))
    setToastMsg(`Set working weight to ${formatWeight(workingWeightKg, unit)}`)
  }

  function applyWeightAndWarmups(
    exInstanceId: string,
    workingWeightKg: number,
    nextBarWeightKg: number,
    warmups: { weightKg: number; reps: number }[],
  ) {
    setBarWeightKg(nextBarWeightKg)
    try {
      localStorage.setItem('dietro_bar_weight_kg', String(nextBarWeightKg))
    } catch {
      /* ignore */
    }
    const newWarmups: WorkoutSet[] = warmups.map((w) => ({
      id: makeId('set'),
      type: 'warmup',
      weightKg: w.weightKg,
      reps: w.reps,
      completed: false,
    }))
    updateExercise(exInstanceId, (cur) => ({
      ...cur,
      sets: [
        ...newWarmups,
        ...cur.sets
          .filter((s) => s.type !== 'warmup')
          .map((s) => (!s.completed ? { ...s, weightKg: workingWeightKg } : s)),
      ],
    }))
    setToastMsg(`Applied ${formatWeight(workingWeightKg, unit)} + ${warmups.length} warm-ups`)
  }

  function moveExercise(idx: number, delta: -1 | 1) {
    const target = idx + delta
    if (target < 0 || target >= draft.exercises.length) return
    const next = [...draft.exercises]
    const [item] = next.splice(idx, 1)
    if (!item) return
    next.splice(target, 0, item)
    navigator.vibrate?.(10)
    onUpdateDraft({ ...draft, exercises: next })
  }

  function handleSmartOrder(tuneRest: boolean) {
    const sorted = smartOrderExercises(draft.exercises, customExercises, tuneRest)
    navigator.vibrate?.(14)
    onUpdateDraft({ ...draft, exercises: sorted })
    setToastMsg(tuneRest ? 'Smart ordered & tuned rest timers' : 'Ordered compounds first, finishers last')
  }

  function handleFillAllSets(we: WorkoutExercise, weightKg: number) {
    updateExercise(we.id, (cur) => ({
      ...cur,
      sets: cur.sets.map((s) => (!s.completed && s.type !== 'warmup' ? { ...s, weightKg } : s)),
    }))
    setToastMsg(`Filled working sets with ${formatWeight(weightKg, unit)}`)
  }

  function handleAddAutoRampToFirst() {
    const firstWe = draft.exercises.find((we) => {
      const d = findExercise(we.exerciseId, customExercises)
      return d && !d.cardio
    })
    if (!firstWe) return
    const firstDef = findExercise(firstWe.exerciseId, customExercises)
    const prevSets = previousSetsByEx.get(firstWe.exerciseId) ?? []
    const topKg = Math.max(
      0,
      ...firstWe.sets.filter((s) => s.type !== 'warmup').map((s) => s.weightKg),
      prevSets[0]?.weightKg ?? 0,
    )
    const workingDisplay = topKg > 0 ? kgToDisplay(topKg, unit) : unit === 'lbs' ? 135 : 60
    const activeBarDisplay = firstDef?.equipment === 'barbell' ? barWeightDisplay : 0
    const plan = buildAutoWarmupSets(workingDisplay, activeBarDisplay, unit)
    if (plan.length === 0) return
    insertWarmups(
      firstWe.id,
      plan.map((p) => ({ weightKg: p.weightKg, reps: p.reps })),
    )
    setToastMsg(`Added ${plan.length} ramp sets to ${firstDef?.name ?? '#1'}`)
  }

  function toggleWarmupDrill(drillId: string) {
    setWarmupDoneIds((cur) => (cur.includes(drillId) ? cur.filter((id) => id !== drillId) : [...cur, drillId]))
  }

  async function handleFinish() {
    const endedAt = Date.now()
    const durationSec = Math.max(1, Math.floor((endedAt - draft.startedAt) / 1000))
    const finalRestSec = Math.min(durationSec, totalRestRef.current)
    const finalActiveSec = Math.max(0, durationSec - finalRestSec)
    const finalTotals = computeSessionTotals(draft.exercises, bodyWeightKg, durationSec)
    const prCount = countNewPRsInSession(draft.exercises, sessions)
    const session: WorkoutSession = {
      id: makeId('ws'),
      name: draft.name.trim() || 'Workout',
      routineId: draft.routineId,
      startedAt: draft.startedAt,
      endedAt,
      durationSec,
      activeSec: finalActiveSec,
      totalRestSec: finalRestSec,
      skippedSets: finalTotals.skippedSets,
      totalVolumeKg: finalTotals.totalVolumeKg,
      completedSets: finalTotals.completedSets,
      caloriesBurned: finalTotals.caloriesBurned,
      exercises: draft.exercises.filter((e) => e.sets.some((s) => s.completed || s.skipped)),
      prCount,
    }
    await onFinish(session)
    setSummary(session)
  }

  if (summary) {
    return (
      <WorkoutSummaryModal
        summary={summary}
        sessions={sessions}
        customExercises={customExercises}
        unit={unit}
        gender={gender}
        bodyWeightKg={bodyWeightKg}
        onDone={onDiscard}
      />
    )
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Active workout" className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      <header className="mx-auto w-full max-w-md border-b border-line px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
        <div className="flex min-h-11 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onUpdateDraft({ ...draft, totalRestSec: totalRestRef.current })
              onMinimize()
            }}
            aria-label="Minimize workout"
            className="grid size-10 shrink-0 place-items-center rounded-full text-zinc-300 hover:bg-raised"
          >
            <ChevronDown size={22} />
          </button>
          <input
            type="text"
            aria-label="Workout name"
            value={draft.name}
            onChange={(e) => onUpdateDraft({ ...draft, totalRestSec: totalRestRef.current, name: e.target.value })}
            className="min-w-0 flex-1 bg-transparent text-base font-bold text-white focus:outline-none"
          />
          <button
            type="button"
            aria-label="Toggle rest timer"
            onClick={() => {
              if (restLeft > 0) setRestLeft(0)
              else { setRestTotal(90); setRestLeft(90) }
            }}
            className={`grid size-10 shrink-0 place-items-center rounded-full ${restLeft > 0 ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'text-zinc-300 hover:bg-raised'}`}
          >
            <Timer size={20} />
          </button>
          <button
            type="button"
            disabled={draft.exercises.length === 0 || totals.completedSets === 0}
            onClick={() => void handleFinish()}
            className="min-h-9 shrink-0 rounded-lg bg-[var(--color-cta-bg)] px-4 text-sm font-semibold text-[var(--color-cta-fg)] disabled:bg-raised disabled:text-zinc-500"
          >
            Finish
          </button>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 px-1">
          <div>
            <p className="text-[11px] text-zinc-400">Duration</p>
            <p className="text-sm font-bold text-white tabular-nums">{formatWorkoutDuration(elapsedSec)}</p>
            {totalRestSec > 0 && (
              <p className="text-[11px] text-zinc-500 tabular-nums">
                Lift {formatWorkoutDuration(activeLiftSec)} · Rest {formatWorkoutDuration(totalRestSec)}
              </p>
            )}
          </div>
          <div>
            <p className="text-[11px] text-zinc-400">Volume</p>
            <p className="text-sm font-bold text-white tabular-nums">{formatVolume(totals.totalVolumeKg, unit)}</p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-400">Sets</p>
            <p className="text-sm font-bold text-white tabular-nums">
              {totals.completedSets}<span className="font-normal text-zinc-500">/{workingSetsCount}</span>
            </p>
          </div>
          <button
            type="button"
            aria-label="View muscle distribution"
            onClick={() => {
              setSelectedSlug(null)
              setShowMuscleSheet(true)
            }}
            className="rounded-xl p-1 transition-colors hover:bg-raised active:scale-95"
          >
            <DualMusclePreview
              primary={muscles.primary.length > 0 ? muscles.primary : plannedMuscles.primary}
              secondary={muscles.primary.length > 0 ? muscles.secondary : plannedMuscles.secondary}
              intensityByMuscle={intensityByMuscle}
              size={22}
              gender={gender}
              darkSurface
            />
          </button>
        </div>
      </header>

      {toastMsg && (
        <div
          role="status"
          className="pointer-events-none fixed top-[max(5.5rem,calc(env(safe-area-inset-top)+4.5rem))] left-1/2 z-[65] -translate-x-1/2 rounded-full border border-line bg-card px-4 py-1.5 text-xs font-semibold whitespace-nowrap text-white shadow-xl"
        >
          {toastMsg}
        </div>
      )}

      <div className="mx-auto min-h-0 w-full max-w-md flex-1 overflow-y-auto px-3 pt-4 pb-36">
        {draft.exercises.length === 0 ? (
          <div className="flex flex-col items-center py-14 text-center">
            <Dumbbell size={44} className="mb-3 text-zinc-500" />
            <h3 className="text-lg font-bold text-white">Get started</h3>
            <p className="mt-1 text-sm text-zinc-400">Add an exercise to start your workout</p>
            <button type="button" onClick={onOpenLibrary} className="btn btn-primary mt-6 w-full !min-h-12">
              <Plus size={18} /> Add Exercise
            </button>
            <div className="mt-3 grid w-full grid-cols-2 gap-2.5">
              <button type="button" onClick={() => setShowSettings(true)} className="btn btn-ghost">
                Settings
              </button>
              <button type="button" onClick={() => setConfirmDiscard(true)} className="min-h-11 rounded-xl bg-raised text-sm font-semibold text-rose-400">
                Discard Workout
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Smart Session Cockpit */}
            <section className="space-y-2.5 rounded-2xl border border-line bg-card/85 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Auto-detected · ~{estDurationMin} min
                  </p>
                  <h2 className="truncate text-base font-bold text-white">{detectedType.label}</h2>
                  {detectedType.focusMuscles.length > 0 && (
                    <p className="mt-0.5 truncate text-xs capitalize text-zinc-400">
                      Focus: {detectedType.focusMuscles.join(' · ')}
                    </p>
                  )}
                </div>
                {isGenericName && (
                  <button
                    type="button"
                    onClick={() => onUpdateDraft({ ...draft, name: detectedType.label })}
                    className="shrink-0 rounded-lg border border-line bg-raised px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 hover:text-white"
                  >
                    Use name
                  </button>
                )}
              </div>

              {needsOrder && (
                <div className="space-y-2 rounded-xl border border-line bg-raised/70 p-2.5">
                  <p className="text-xs text-zinc-300">
                    Reorder for best strength: heavy compounds first, single-leg &amp; isolations next, finishers last.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleSmartOrder(false)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[var(--color-cta-bg)] px-3 text-xs font-semibold text-[var(--color-cta-fg)]"
                    >
                      <ArrowUpDown size={13} /> Smart Order (1→{draft.exercises.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSmartOrder(true)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-xs font-semibold text-zinc-200 hover:text-white"
                    >
                      <Timer size={13} /> Order + Tune Rest
                    </button>
                  </div>
                </div>
              )}

              {overlaps.map((ov) => {
                const secondId = ov.exerciseIds[1]
                const secondWe = draft.exercises.find((e) => e.id === secondId)
                const secondDef = secondWe ? findExercise(secondWe.exerciseId, customExercises) : null
                return (
                  <div
                    key={ov.pattern}
                    className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <AlertTriangle size={13} className="shrink-0 text-amber-400" aria-hidden="true" />
                      <span className="truncate">
                        {ov.exerciseIds.length} {ov.label} moves: {ov.exerciseNames.join(', ')}
                      </span>
                    </span>
                    {secondWe && secondDef && (
                      <button
                        type="button"
                        onClick={() => setSwapTarget({ exInstanceId: secondWe.id, def: secondDef })}
                        className="shrink-0 font-bold text-amber-300 underline-offset-2 hover:underline"
                      >
                        Swap
                      </button>
                    )}
                  </div>
                )
              })}

              {/* Day-Specific Smart Warm-Up Plan */}
              <div className="rounded-xl border border-line bg-raised/45">
                <button
                  type="button"
                  onClick={() => setShowWarmup((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Flame size={15} className="shrink-0 text-amber-400" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">{detectedType.warmup.title}</p>
                      <p className="truncate text-[11px] text-zinc-400 tabular-nums">
                        {detectedType.warmup.durationMin} min · {warmupDoneCount}/{detectedType.warmup.drills.length} done · {detectedType.warmup.focus}
                      </p>
                    </div>
                  </div>
                  {showWarmup ? (
                    <ChevronUp size={16} className="shrink-0 text-zinc-400" />
                  ) : (
                    <ChevronDown size={16} className="shrink-0 text-zinc-400" />
                  )}
                </button>

                {showWarmup && (
                  <div className="space-y-2 border-t border-line px-3 pt-2.5 pb-3">
                    <div className="divide-y divide-line/60">
                      {detectedType.warmup.drills.map((drill) => {
                        const done = warmupDoneIds.includes(drill.id)
                        return (
                          <button
                            key={drill.id}
                            type="button"
                            onClick={() => toggleWarmupDrill(drill.id)}
                            className="flex w-full items-center justify-between gap-2.5 py-2 text-left"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`grid size-5 shrink-0 place-items-center rounded-md border transition-colors ${
                                  done
                                    ? 'border-[var(--color-cta-bg)] bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
                                    : 'border-line bg-card text-transparent'
                                }`}
                              >
                                <Check size={12} strokeWidth={3} />
                              </span>
                              <div className="min-w-0">
                                <p className={`truncate text-xs font-semibold ${done ? 'text-zinc-500 line-through' : 'text-zinc-100'}`}>
                                  {drill.name}
                                </p>
                                <p className="truncate text-[11px] text-zinc-500">{drill.detail}</p>
                              </div>
                            </div>
                            <span className="shrink-0 text-[11px] font-medium text-zinc-400 tabular-nums">
                              {drill.duration}
                            </span>
                          </button>
                        )
                      })}
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
                      <p className="min-w-0 flex-1 text-[11px] text-zinc-400">
                        {detectedType.warmup.rampNote}
                      </p>
                      {draft.exercises.some((e) => !findExercise(e.exerciseId, customExercises)?.cardio) && (
                        <button
                          type="button"
                          onClick={handleAddAutoRampToFirst}
                          className="shrink-0 rounded-lg border border-line bg-card px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-raised"
                        >
                          + Ramp Sets to #1
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>

            {draft.exercises.length >= 2 && (
              <p className="px-1 text-[11px] text-zinc-500">
                Order #1→#{draft.exercises.length}: swipe exercise headers or use arrows to reorder.
              </p>
            )}

            {draft.exercises.map((we, exIdx) => {
              const def = findExercise(we.exerciseId, customExercises)
              if (!def) return null
              const orderMeta = getExerciseOrderMeta(def)
              const prevSets = previousSetsByEx.get(we.exerciseId) ?? []
              const pinned = exerciseNotes[we.exerciseId]
              const progHint = getProgressionHint(def, sessions, unit, we.repRange)
              const caution = workoutScreening ? getExerciseCaution(def, workoutScreening) : null
              const hasSuperset = we.supersetGroup !== undefined
              const isBarbell = def.equipment === 'barbell'
              const normalSets = we.sets.filter((s) => s.type !== 'warmup')
              const firstFilledWeightKg = normalSets.find((s) => s.weightKg > 0)?.weightKg ?? 0
              const set1WeightKg = normalSets[0]?.weightKg ?? 0
              const canFillAll =
                firstFilledWeightKg > 0 &&
                normalSets.some((s) => !s.completed && Math.abs(s.weightKg - firstFilledWeightKg) > 0.01)
              const topWorkingWeightDisplay = kgToDisplay(
                Math.max(0, ...normalSets.map((s) => s.weightKg), prevSets[0]?.weightKg ?? 0),
                unit,
              )
              const activePlateDisplay = set1WeightKg > 0 ? kgToDisplay(set1WeightKg, unit) : kgToDisplay(firstFilledWeightKg, unit)
              const best1RMKg = normalSets.reduce(
                (best, s) => (s.weightKg > 0 && s.reps > 0 ? Math.max(best, estimateOneRepMax(s.weightKg, s.reps)) : best),
                0,
              )
              let normalIdx = 0

              return (
                <section
                  key={we.id}
                  className={`relative space-y-2.5 rounded-2xl border border-line bg-card/55 p-3 ${
                    hasSuperset ? 'border-l-4 border-l-zinc-300' : ''
                  }`}
                >
                  <div
                    className="flex items-center gap-2"
                    onTouchStart={(e) => {
                      const t = e.touches[0]
                      if (t) swipeStartRef.current = { x: t.clientX, y: t.clientY }
                    }}
                    onTouchEnd={(e) => {
                      const start = swipeStartRef.current
                      swipeStartRef.current = null
                      const t = e.changedTouches[0]
                      if (!start || !t) return
                      const dx = t.clientX - start.x
                      const dy = t.clientY - start.y
                      if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
                        moveExercise(exIdx, dx > 0 ? -1 : 1)
                      }
                    }}
                  >
                    <button type="button" onClick={() => onOpenExerciseDetail(def)} className="shrink-0">
                      <ExerciseRowThumb exercise={def} size={40} gender={gender} />
                    </button>
                    <button type="button" onClick={() => onOpenExerciseDetail(def)} className="min-w-0 flex-1 text-left">
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex h-4.5 min-w-4.5 shrink-0 items-center justify-center rounded bg-raised px-1 text-[11px] font-bold text-zinc-200 tabular-nums">
                          #{exIdx + 1}
                        </span>
                        <span className="truncate text-sm font-bold text-white">{def.name}</span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-zinc-400 tabular-nums">
                        {orderMeta.roleLabel}
                        {hasSuperset ? ' · Superset' : ''}
                        {we.repRange ? ` · ${we.repRange}` : ''}
                        {best1RMKg > 0 ? ` · e1RM ${formatWeight(best1RMKg, unit)}` : ''}
                      </p>
                    </button>

                    {draft.exercises.length > 1 && (
                      <div className="flex shrink-0 flex-col gap-0.5">
                        <button
                          type="button"
                          disabled={exIdx === 0}
                          aria-label={`Move ${def.name} up`}
                          onClick={() => moveExercise(exIdx, -1)}
                          className="grid size-6 place-items-center rounded text-zinc-400 hover:bg-raised hover:text-white disabled:opacity-25"
                        >
                          <ArrowUp size={13} />
                        </button>
                        <button
                          type="button"
                          disabled={exIdx === draft.exercises.length - 1}
                          aria-label={`Move ${def.name} down`}
                          onClick={() => moveExercise(exIdx, 1)}
                          className="grid size-6 place-items-center rounded text-zinc-400 hover:bg-raised hover:text-white disabled:opacity-25"
                        >
                          <ArrowDown size={13} />
                        </button>
                      </div>
                    )}

                    <div className="relative">
                      <button
                        type="button"
                        aria-label={`Options for ${def.name}`}
                        onClick={() => setOpenMenuExId((cur) => (cur === we.id ? null : we.id))}
                        className="grid size-8 place-items-center rounded-full text-zinc-400 hover:bg-raised hover:text-white"
                      >
                        <MoreVertical size={17} />
                      </button>
                      {openMenuExId === we.id && (
                        <div className="absolute top-9 right-0 z-20 w-52 rounded-xl border border-line bg-card p-1 shadow-xl">
                          <button
                            type="button"
                            onClick={() => {
                              const cycle = [0, 45, 60, 90, 120, 150, 180]
                              const next = cycle[(cycle.indexOf(we.restSec) + 1) % cycle.length] ?? 90
                              updateExercise(we.id, (cur) => ({ ...cur, restSec: next }))
                              setOpenMenuExId(null)
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-zinc-200 hover:bg-raised"
                          >
                            <Timer size={14} /> Rest: {formatRestLabel(we.restSec)}
                          </button>
                          {!def.cardio && (
                            <button
                              type="button"
                              onClick={() => {
                                setCalcTarget({
                                  exInstanceId: we.id,
                                  name: def.name,
                                  weightDisplay: topWorkingWeightDisplay || (unit === 'lbs' ? 135 : 60),
                                })
                                setOpenMenuExId(null)
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-zinc-200 hover:bg-raised"
                            >
                              <Calculator size={14} /> Weight, Bar &amp; Plates
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSwapTarget({ exInstanceId: we.id, def })
                              setOpenMenuExId(null)
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-zinc-200 hover:bg-raised"
                          >
                            <ArrowLeftRight size={14} /> Smart Swap
                          </button>
                          {(hasSuperset || exIdx < draft.exercises.length - 1) && (
                            <button
                              type="button"
                              onClick={() => toggleSupersetWithNext(exIdx)}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-zinc-200 hover:bg-raised"
                            >
                              <Link2 size={14} /> {hasSuperset ? 'Unlink Superset' : 'Superset w/ Next'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => removeExercise(we.id)}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-rose-400 hover:bg-raised"
                          >
                            <Trash2 size={14} /> Remove exercise
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Working Weight & Bar Weight Helper */}
                  {!def.cardio && (isBarbell || canFillAll) && (
                    <div className="space-y-2 rounded-xl border border-line/80 bg-raised/50 px-2.5 py-2">
                      {isBarbell && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            <span className="mr-1 text-[11px] font-medium text-zinc-400">Bar</span>
                            {barPresets.map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => persistBarWeightDisplay(preset)}
                                className={`min-h-6 rounded-md px-2 text-[11px] font-semibold tabular-nums transition-colors ${
                                  barWeightDisplay === preset
                                    ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
                                    : 'bg-card text-zinc-400 hover:text-white'
                                }`}
                              >
                                {preset === 0 ? 'None' : `${preset}`}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setCalcTarget({
                                exInstanceId: we.id,
                                name: def.name,
                                weightDisplay: topWorkingWeightDisplay || (unit === 'lbs' ? 135 : 60),
                              })
                            }
                            className="inline-flex min-h-6 items-center gap-1 rounded-md border border-line bg-card px-2 text-[11px] font-semibold text-zinc-200 hover:text-white"
                          >
                            <Calculator size={11} /> Load &amp; Plates
                          </button>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[11px] text-zinc-400 tabular-nums">
                          {isBarbell
                            ? formatQuickPlateSummary(activePlateDisplay, barWeightDisplay, unit)
                            : `Set 1 target: ${formatWeight(firstFilledWeightKg, unit)}`}
                        </span>
                        {canFillAll && (
                          <button
                            type="button"
                            onClick={() => handleFillAllSets(we, firstFilledWeightKg)}
                            className="shrink-0 text-[11px] font-semibold text-zinc-200 underline-offset-2 hover:text-white hover:underline"
                          >
                            Fill all sets
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {!def.cardio && !isBarbell && !canFillAll && (
                    <div className="flex items-center justify-end px-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setCalcTarget({
                            exInstanceId: we.id,
                            name: def.name,
                            weightDisplay: topWorkingWeightDisplay || (unit === 'lbs' ? 40 : 20),
                          })
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-white"
                      >
                        <Calculator size={11} /> Set weight &amp; warm-ups
                      </button>
                    </div>
                  )}

                  {caution && (
                    <button
                      type="button"
                      onClick={() => setSwapTarget({ exInstanceId: we.id, def })}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-left text-[11px] text-amber-300"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <AlertTriangle size={13} className="shrink-0" aria-hidden="true" />
                        <span className="truncate">{caution}</span>
                      </span>
                      <span className="shrink-0 font-bold">Swap</span>
                    </button>
                  )}

                  {progHint && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!progHint.suggestedWeightKg) return
                        updateExercise(we.id, (cur) => ({
                          ...cur,
                          sets: cur.sets.map((row) =>
                            !row.completed && row.type !== 'warmup'
                              ? { ...row, weightKg: progHint.suggestedWeightKg! }
                              : row,
                          ),
                        }))
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-left text-[11px] transition-colors ${
                        progHint.kind === 'deload'
                          ? 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                          : 'border-line bg-raised text-zinc-200'
                      }`}
                    >
                      <span className="truncate">{progHint.detail}</span>
                      <span className="shrink-0 font-bold text-white">{progHint.label}</span>
                    </button>
                  )}

                  {pinned && (
                    <p className="rounded-lg border border-line bg-raised/60 px-3 py-1.5 text-xs text-zinc-300">
                      {pinned}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 hover:text-white"
                        onClick={() => {
                          const cycle = [0, 45, 60, 90, 120, 150, 180]
                          const next = cycle[(cycle.indexOf(we.restSec) + 1) % cycle.length] ?? 90
                          updateExercise(we.id, (cur) => ({ ...cur, restSec: next }))
                        }}
                      >
                        <Timer size={13} />
                        Rest: <span className="font-semibold text-zinc-200">{formatRestLabel(we.restSec)}</span>
                      </button>
                      {!def.cardio && (
                        <button
                          type="button"
                          onClick={() => toggleUnilateral(we, def)}
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                            (we.unilateral ?? isUnilateralExercise(def))
                              ? 'border-zinc-300 bg-zinc-100 text-zinc-950'
                              : 'border-line bg-raised text-zinc-400 hover:text-white'
                          }`}
                        >
                          L/R {(we.unilateral ?? isUnilateralExercise(def)) ? 'On' : 'Off'}
                        </button>
                      )}
                    </div>
                    {we.restSec !== orderMeta.recommendedRestSec && (
                      <button
                        type="button"
                        onClick={() =>
                          updateExercise(we.id, (cur) => ({ ...cur, restSec: orderMeta.recommendedRestSec }))
                        }
                        className="rounded-md border border-line bg-raised px-2 py-0.5 text-[11px] font-medium text-zinc-300 hover:text-white"
                      >
                        Use rec: {formatRestLabel(orderMeta.recommendedRestSec)}
                      </button>
                    )}
                  </div>

                  {(() => {
                    const useLR = !def.cardio && (we.unilateral ?? isUnilateralExercise(def))
                    const imbalanceSet = useLR
                      ? we.sets.find(
                          (s) =>
                            !s.skipped &&
                            s.leftReps !== undefined &&
                            s.rightReps !== undefined &&
                            (s.leftReps > 0 || s.rightReps > 0) &&
                            Math.abs(s.leftReps - s.rightReps) >= 2,
                        )
                      : undefined
                    const gridCols = useLR
                      ? 'grid-cols-[2.1rem_3.6rem_3.8rem_2.65rem_2.65rem_2.3rem]'
                      : showRpe
                        ? 'grid-cols-[2.25rem_1fr_3.8rem_3.2rem_2.7rem_2.4rem]'
                        : 'grid-cols-[2.5rem_1fr_4.25rem_3.75rem_2.5rem]'

                    return (
                      <div className="space-y-1">
                        <div className={`grid items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500 ${gridCols}`}>
                          <span className="text-center">Set</span>
                          <span className="text-center">Prev</span>
                          <span className="text-center">{unit.toUpperCase()}</span>
                          {useLR ? (
                            <>
                              <span className="text-center">L</span>
                              <span className="text-center">R</span>
                            </>
                          ) : (
                            <span className="text-center">{def.cardio ? 'MIN' : 'REPS'}</span>
                          )}
                          {!useLR && showRpe && <span className="text-center">RPE</span>}
                          <span className="flex justify-center" aria-label="Completed"><Check size={13} strokeWidth={2.5} /></span>
                        </div>

                        {we.sets.map((s) => {
                          if (s.type === 'normal') normalIdx += 1
                          const setBadge = s.skipped ? '—' : s.type === 'normal' ? String(normalIdx) : SET_TYPE_BADGE[s.type].label
                          const prev = prevSets[normalIdx - 1]
                          const lVal = s.leftReps !== undefined ? s.leftReps : Math.ceil((s.reps || 0) / 2)
                          const rVal = s.rightReps !== undefined ? s.rightReps : Math.floor((s.reps || 0) / 2)

                          return (
                            <div
                              key={s.id}
                              className={`grid items-center gap-1.5 rounded-lg px-1 py-1 transition-colors ${gridCols} ${
                                s.skipped
                                  ? 'bg-raised/25 opacity-55'
                                  : s.completed
                                    ? 'bg-white/[0.06]'
                                    : ''
                              }`}
                            >
                              <button
                                type="button"
                                title="Tap for set type, skip, or remove"
                                onClick={() =>
                                  setActiveSetMenu({
                                    exInstanceId: we.id,
                                    setId: s.id,
                                    exName: def.name,
                                    setLabel: s.type === 'normal' ? String(normalIdx) : SET_TYPE_BADGE[s.type].label,
                                    set: s,
                                  })
                                }
                                className={`grid min-h-9 place-items-center rounded-lg border border-transparent text-sm font-bold tabular-nums hover:border-line hover:bg-raised ${
                                  s.skipped ? 'text-zinc-500' : SET_TYPE_BADGE[s.type].cls
                                }`}
                              >
                                {setBadge}
                              </button>

                              <button
                                type="button"
                                disabled={!prev}
                                onClick={() => {
                                  if (!prev) return
                                  updateExercise(we.id, (cur) => ({
                                    ...cur,
                                    sets: cur.sets.map((row) =>
                                      row.id === s.id
                                        ? {
                                            ...row,
                                            weightKg: prev.weightKg,
                                            reps: prev.reps,
                                            leftReps: prev.leftReps,
                                            rightReps: prev.rightReps,
                                          }
                                        : row,
                                    ),
                                  }))
                                }}
                                className="truncate text-center text-[11px] text-zinc-400 tabular-nums disabled:opacity-50"
                              >
                                {prev
                                  ? prev.leftReps !== undefined && prev.rightReps !== undefined
                                    ? `${formatWeight(prev.weightKg, unit).replace(` ${unit}`, '')}·${prev.leftReps}/${prev.rightReps}`
                                    : `${formatWeight(prev.weightKg, unit).replace(` ${unit}`, '')}×${prev.reps}`
                                  : '—'}
                              </button>

                              <input
                                type="number"
                                inputMode="decimal"
                                min="0"
                                step="any"
                                disabled={Boolean(s.skipped)}
                                aria-label={`${def.name} weight (${unit})`}
                                value={s.weightKg > 0 ? String(kgToDisplay(s.weightKg, unit)) : ''}
                                placeholder="0"
                                onChange={(e) => {
                                  const raw = Number(e.target.value)
                                  const kg = e.target.value === '' || !Number.isFinite(raw) ? 0 : displayToKg(raw, unit)
                                  updateExercise(we.id, (cur) => ({
                                    ...cur,
                                    sets: cur.sets.map((row) => (row.id === s.id ? { ...row, weightKg: kg } : row)),
                                  }))
                                }}
                                className="min-h-9 w-full rounded-lg bg-raised/60 text-center text-sm font-bold text-white tabular-nums placeholder:text-zinc-600 focus:bg-raised focus:outline-none disabled:line-through"
                              />

                              {useLR ? (
                                <>
                                  <input
                                    type="number"
                                    inputMode="numeric"
                                    min="0"
                                    disabled={Boolean(s.skipped)}
                                    aria-label={`${def.name} left side reps`}
                                    value={s.leftReps !== undefined ? (s.leftReps > 0 ? String(s.leftReps) : '') : lVal > 0 ? String(lVal) : ''}
                                    placeholder="L"
                                    onChange={(e) => {
                                      const raw = Number(e.target.value)
                                      const nextL = e.target.value === '' || !Number.isFinite(raw) ? 0 : Math.max(0, Math.round(raw))
                                      updateExercise(we.id, (cur) => ({
                                        ...cur,
                                        sets: cur.sets.map((row) => {
                                          if (row.id !== s.id) return row
                                          const curR = row.rightReps !== undefined ? row.rightReps : rVal
                                          return { ...row, leftReps: nextL, rightReps: curR, reps: nextL + curR }
                                        }),
                                      }))
                                    }}
                                    className="min-h-9 w-full rounded-lg bg-raised/60 text-center text-sm font-bold text-white tabular-nums placeholder:text-zinc-500 focus:bg-raised focus:outline-none"
                                  />
                                  <input
                                    type="number"
                                    inputMode="numeric"
                                    min="0"
                                    disabled={Boolean(s.skipped)}
                                    aria-label={`${def.name} right side reps`}
                                    value={s.rightReps !== undefined ? (s.rightReps > 0 ? String(s.rightReps) : '') : rVal > 0 ? String(rVal) : ''}
                                    placeholder="R"
                                    onChange={(e) => {
                                      const raw = Number(e.target.value)
                                      const nextR = e.target.value === '' || !Number.isFinite(raw) ? 0 : Math.max(0, Math.round(raw))
                                      updateExercise(we.id, (cur) => ({
                                        ...cur,
                                        sets: cur.sets.map((row) => {
                                          if (row.id !== s.id) return row
                                          const curL = row.leftReps !== undefined ? row.leftReps : lVal
                                          return { ...row, leftReps: curL, rightReps: nextR, reps: curL + nextR }
                                        }),
                                      }))
                                    }}
                                    className="min-h-9 w-full rounded-lg bg-raised/60 text-center text-sm font-bold text-white tabular-nums placeholder:text-zinc-500 focus:bg-raised focus:outline-none"
                                  />
                                </>
                              ) : (
                                <input
                                  type="number"
                                  inputMode="numeric"
                                  min="0"
                                  disabled={Boolean(s.skipped)}
                                  aria-label={`${def.name} reps`}
                                  value={s.reps > 0 ? String(s.reps) : ''}
                                  placeholder="0"
                                  onChange={(e) => {
                                    const raw = Number(e.target.value)
                                    const reps = e.target.value === '' || !Number.isFinite(raw) ? 0 : Math.max(0, Math.round(raw))
                                    updateExercise(we.id, (cur) => ({
                                      ...cur,
                                      sets: cur.sets.map((row) => (row.id === s.id ? { ...row, reps } : row)),
                                    }))
                                  }}
                                  className="min-h-9 w-full rounded-lg bg-raised/60 text-center text-sm font-bold text-white tabular-nums placeholder:text-zinc-600 focus:bg-raised focus:outline-none"
                                />
                              )}

                              {!useLR && showRpe && (
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  min="5"
                                  max="10"
                                  step="0.5"
                                  disabled={Boolean(s.skipped)}
                                  aria-label={`${def.name} RPE`}
                                  value={s.rpe !== undefined ? String(s.rpe) : ''}
                                  placeholder="—"
                                  onChange={(e) => {
                                    const raw = Number(e.target.value)
                                    const rpe =
                                      e.target.value === '' || !Number.isFinite(raw)
                                        ? undefined
                                        : Math.min(10, Math.max(5, raw))
                                    updateExercise(we.id, (cur) => ({
                                      ...cur,
                                      sets: cur.sets.map((row) => (row.id === s.id ? { ...row, rpe } : row)),
                                    }))
                                  }}
                                  className="min-h-9 w-full rounded-lg bg-raised/60 text-center text-xs font-semibold text-amber-300 tabular-nums placeholder:text-zinc-600 focus:bg-raised focus:outline-none"
                                />
                              )}

                              <div className="flex justify-center">
                                <button
                                  type="button"
                                  aria-label={s.skipped ? 'Restore skipped set' : s.completed ? 'Undo completed set' : 'Complete set'}
                                  aria-pressed={s.completed}
                                  onClick={() => handleCheckTap(we, def, s, setBadge)}
                                  className={`grid size-8 place-items-center rounded-lg transition-colors ${
                                    s.skipped
                                      ? 'bg-raised text-zinc-500 hover:text-white'
                                      : s.completed
                                        ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
                                        : 'bg-raised text-zinc-400 hover:bg-line'
                                  }`}
                                >
                                  {s.skipped ? <RotateCcw size={13} /> : <Check size={16} strokeWidth={3} />}
                                </button>
                              </div>
                            </div>
                          )
                        })}

                        {imbalanceSet && (
                          <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                            Left {imbalanceSet.leftReps} vs Right {imbalanceSet.rightReps} — start next set on your{' '}
                            <span className="font-bold">
                              {(imbalanceSet.leftReps ?? 0) < (imbalanceSet.rightReps ?? 0) ? 'Left' : 'Right'}
                            </span>{' '}
                            side to stay balanced.
                          </p>
                        )}
                      </div>
                    )
                  })()}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => addSet(we)}
                      className="btn btn-ghost flex-1 !min-h-10 text-xs"
                    >
                      <Plus size={14} /> Add Set
                    </button>
                    {we.sets.length > 1 && (
                      <button
                        type="button"
                        aria-label="Remove last set"
                        onClick={() => {
                          const last = we.sets[we.sets.length - 1]
                          if (last) removeSet(we, last.id)
                        }}
                        className="grid size-10 shrink-0 place-items-center rounded-xl bg-raised text-zinc-400 hover:text-rose-400"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </section>
              )
            })}

            <div className="space-y-2.5 pt-2">
              <button type="button" onClick={onOpenLibrary} className="btn btn-primary w-full !min-h-12">
                <Plus size={18} /> Add Exercise
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button type="button" onClick={() => setShowSettings(true)} className="btn btn-ghost">
                  <Settings2 size={15} /> Settings
                </button>
                <button type="button" onClick={() => setConfirmDiscard(true)} className="min-h-11 rounded-xl bg-raised text-sm font-semibold text-rose-400">
                  Discard Workout
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {restLeft > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md border-t border-line bg-card px-4 pt-3 pb-[max(0.9rem,env(safe-area-inset-bottom))]">
          <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-raised">
            <div
              className="h-full rounded-full bg-[var(--color-cta-bg)] transition-[width] duration-1000 linear"
              style={{ width: `${Math.min(100, (restLeft / Math.max(1, restTotal)) * 100)}%` }}
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                const nextEndsAt = Math.max(Date.now(), (restEndsAt ?? Date.now()) - 15_000)
                const nextLeft = Math.max(0, Math.ceil((nextEndsAt - Date.now()) / 1000))
                setRestEndsAt(nextLeft > 0 ? nextEndsAt : null)
                setRestLeft(nextLeft)
                onUpdateDraft({ ...draft, totalRestSec: totalRestRef.current, restEndsAt: nextLeft > 0 ? nextEndsAt : undefined, restTotalSec: restTotal })
              }}
              className="min-h-10 rounded-lg bg-raised px-3 text-xs font-semibold text-zinc-200 tabular-nums"
            >
              -15s
            </button>
            <span className="text-lg font-bold text-white tabular-nums">{formatClockTimer(restLeft)}</span>
            <button
              type="button"
              onClick={() => {
                const nextEndsAt = (restEndsAt ?? Date.now()) + 15_000
                const nextLeft = Math.max(0, Math.ceil((nextEndsAt - Date.now()) / 1000))
                const nextTotal = Math.max(restTotal, nextLeft)
                setRestEndsAt(nextEndsAt)
                setRestLeft(nextLeft)
                setRestTotal(nextTotal)
                onUpdateDraft({ ...draft, totalRestSec: totalRestRef.current, restEndsAt: nextEndsAt, restTotalSec: nextTotal })
              }}
              className="min-h-10 rounded-lg bg-raised px-3 text-xs font-semibold text-zinc-200 tabular-nums"
            >
              +15s
            </button>
            <button
              type="button"
              onClick={() => {
                setRestEndsAt(null)
                setRestLeft(0)
                onUpdateDraft({ ...draft, totalRestSec: totalRestRef.current, restEndsAt: undefined })
              }}
              className="min-h-10 rounded-lg bg-[var(--color-cta-bg)] px-4 text-xs font-semibold text-[var(--color-cta-fg)]"
            >
              Skip
            </button>
          </div>
        </div>
      )}

      {showMuscleSheet && (
        <MuscleDistributionSheet
          exerciseCount={draft.exercises.length}
          plannedMuscles={plannedMuscles}
          intensityByMuscle={intensityByMuscle}
          muscleBreakdown={muscleBreakdown}
          weeklyRecoveryMap={weeklyRecoveryMap}
          selectedSlug={selectedSlug}
          selectedExercises={selectedExercises}
          gender={gender}
          onSelectSlug={setSelectedSlug}
          onAddExercise={() => {
            setShowMuscleSheet(false)
            onOpenLibrary()
          }}
          onClose={() => setShowMuscleSheet(false)}
        />
      )}

      {showSettings && (
        <WorkoutSettingsSheet
          unit={unit}
          autoRest={autoRest}
          showRpe={showRpe}
          onChangeUnit={onChangeUnit}
          onToggleAutoRest={() => {
            setAutoRest((v) => {
              const next = !v
              writeStorageString('dietro_auto_rest', next ? '1' : '0')
              return next
            })
          }}
          onToggleShowRpe={() => {
            setShowRpe((v) => {
              const next = !v
              writeStorageString('dietro_show_rpe', next ? '1' : '0')
              return next
            })
          }}
          onClose={() => setShowSettings(false)}
        />
      )}

      {calcTarget && (
        <WarmupPlateCalculator
          unit={unit}
          exerciseName={calcTarget.name}
          initialWeightDisplay={calcTarget.weightDisplay}
          initialBarWeightDisplay={barWeightDisplay}
          onBarWeightChange={setBarWeightKg}
          onApplyWorkingWeight={(wKg, bKg) => applyWorkingWeight(calcTarget.exInstanceId, wKg, bKg)}
          onInsertWarmups={(warmups) => insertWarmups(calcTarget.exInstanceId, warmups)}
          onApplyBoth={(wKg, bKg, warmups) => applyWeightAndWarmups(calcTarget.exInstanceId, wKg, bKg, warmups)}
          onClose={() => setCalcTarget(null)}
        />
      )}

      {swapTarget && (
        <SmartSwapSheet
          targetDef={swapTarget.def}
          customExercises={customExercises}
          gender={gender}
          workoutScreening={workoutScreening}
          onSwap={(alt) => swapExercise(swapTarget.exInstanceId, alt)}
          onClose={() => setSwapTarget(null)}
        />
      )}

      {confirmDiscard && (
        <ConfirmDiscardDialog
          onKeep={() => setConfirmDiscard(false)}
          onDiscard={onDiscard}
        />
      )}

      {undoTarget && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Undo completed set"
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 px-5"
          onClick={() => setUndoTarget(null)}
        >
          <div
            className="opaque-sheet w-full max-w-sm space-y-4 rounded-2xl border border-line p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-base font-bold">Undo completed set?</h3>
              <p className="mt-1.5 text-sm text-zinc-400">
                <span className="font-semibold text-zinc-200">{undoTarget.exName}</span> · Set {undoTarget.setLabel} is already marked done. Did you tap it by mistake?
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setUndoTarget(null)}
                className="btn btn-primary !min-h-11 text-sm"
              >
                Keep Done
              </button>
              <button
                type="button"
                onClick={confirmUndoSet}
                className="min-h-11 rounded-xl border border-rose-500/35 bg-rose-500/10 text-sm font-semibold text-rose-300"
              >
                Yes, Undo
              </button>
            </div>
          </div>
        </div>
      )}

      {activeSetMenu && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Set options"
          className="fixed inset-0 z-[80] flex items-end bg-black/80"
          onClick={() => setActiveSetMenu(null)}
        >
          <div
            className="sheet-up opaque-sheet mx-auto w-full max-w-md space-y-3 rounded-t-3xl border-t border-line px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-zinc-600/60" />
            <div>
              <p className="text-xs text-zinc-400">{activeSetMenu.exName}</p>
              <h3 className="text-base font-bold">Set {activeSetMenu.setLabel} options</h3>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {SET_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.type}
                  type="button"
                  onClick={() => {
                    updateExercise(activeSetMenu.exInstanceId, (cur) => ({
                      ...cur,
                      sets: cur.sets.map((s) => (s.id === activeSetMenu.setId ? { ...s, type: opt.type } : s)),
                    }))
                    setActiveSetMenu(null)
                  }}
                  className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 text-left text-xs font-semibold ${
                    activeSetMenu.set.type === opt.type
                      ? 'border-[var(--color-cta-bg)] bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
                      : 'border-line bg-raised text-zinc-200'
                  }`}
                >
                  <span className="w-4 font-bold">{opt.badge}</span>
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  toggleSkipSet(
                    activeSetMenu.exInstanceId,
                    activeSetMenu.setId,
                    Boolean(activeSetMenu.set.skipped),
                  )
                }
                className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-line bg-raised text-xs font-semibold text-zinc-100"
              >
                {activeSetMenu.set.skipped ? <RotateCcw size={14} /> : <FastForward size={14} />}
                {activeSetMenu.set.skipped ? 'Restore Set' : 'Skip This Set'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const ex = draft.exercises.find((e) => e.id === activeSetMenu.exInstanceId)
                  if (ex && ex.sets.length > 1) {
                    removeSet(ex, activeSetMenu.setId)
                    setToastMsg('Set removed')
                  } else {
                    setToastMsg('Keep at least 1 set or remove exercise')
                  }
                  setActiveSetMenu(null)
                }}
                className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs font-semibold text-rose-300"
              >
                <Trash2 size={14} /> Remove Set
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
