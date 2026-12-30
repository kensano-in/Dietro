import { useEffect, useMemo, useState } from 'react'
import type { Slug } from 'react-muscle-highlighter'
import {
  AlertTriangle,
  ArrowLeftRight,
  Calculator,
  Check,
  ChevronDown,
  Dumbbell,
  Link2,
  MoreVertical,
  Plus,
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
  ConfirmDiscardDialog,
  MuscleDistributionSheet,
  SmartSwapSheet,
  WorkoutSettingsSheet,
  WorkoutSummaryModal,
} from './ActiveWorkoutSheets.tsx'
import { ExerciseRowThumb } from './ExerciseDemoStage.tsx'
import { DualMusclePreview, MUSCLE_TO_SLUGS } from './MuscleSvg.tsx'
import { WarmupPlateCalculator } from './WarmupPlateCalculator.tsx'

const SET_TYPE_BADGE: Record<SetType, { label: string; cls: string }> = {
  warmup: { label: 'W', cls: 'text-amber-400' },
  normal: { label: '', cls: 'text-zinc-200' },
  drop: { label: 'D', cls: 'text-accent' },
  failure: { label: 'F', cls: 'text-rose-400' },
}

const NEXT_SET_TYPE: Record<SetType, SetType> = {
  normal: 'warmup',
  warmup: 'drop',
  drop: 'failure',
  failure: 'normal',
}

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
  const [restLeft, setRestLeft] = useState(0)
  const [restTotal, setRestTotal] = useState(90)
  const [showSettings, setShowSettings] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [autoRest, setAutoRest] = useState(true)
  const [showRpe, setShowRpe] = useState(() => {
    try {
      return localStorage.getItem('dietro_show_rpe') === '1'
    } catch {
      return false
    }
  })
  const [openMenuExId, setOpenMenuExId] = useState<string | null>(null)
  const [showMuscleSheet, setShowMuscleSheet] = useState(false)
  const [selectedSlug, setSelectedSlug] = useState<Slug | null>(null)
  const [calcTarget, setCalcTarget] = useState<{ exInstanceId: string; name: string; weightDisplay: number } | null>(null)
  const [swapTarget, setSwapTarget] = useState<{ exInstanceId: string; def: ExerciseDef } | null>(null)
  const [summary, setSummary] = useState<WorkoutSession | null>(null)

  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - draft.startedAt) / 1000)))
    }, 1000)
    return () => window.clearInterval(id)
  }, [draft.startedAt])

  useEffect(() => {
    if (restLeft <= 0) return
    const id = window.setInterval(() => {
      setRestLeft((r) => {
        if (r <= 1) {
          navigator.vibrate?.([80, 40, 80])
          return 0
        }
        return r - 1
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [restLeft])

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

  function updateExercise(exInstanceId: string, updater: (we: WorkoutExercise) => WorkoutExercise) {
    onUpdateDraft({
      ...draft,
      exercises: draft.exercises.map((we) => (we.id === exInstanceId ? updater(we) : we)),
    })
  }

  function toggleSetComplete(we: WorkoutExercise, set: WorkoutSet) {
    const nextDone = !set.completed
    updateExercise(we.id, (cur) => ({
      ...cur,
      sets: cur.sets.map((s) => (s.id === set.id ? { ...s, completed: nextDone } : s)),
    }))
    if (nextDone) {
      navigator.vibrate?.(12)
      if (autoRest && we.restSec > 0) {
        setRestTotal(we.restSec)
        setRestLeft(we.restSec)
      }
    }
  }

  function addSet(we: WorkoutExercise) {
    const last = we.sets[we.sets.length - 1]
    const nextSet: WorkoutSet = {
      id: makeId('set'),
      type: 'normal',
      weightKg: last?.weightKg ?? 0,
      reps: last?.reps ?? 10,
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

  async function handleFinish() {
    const endedAt = Date.now()
    const durationSec = Math.max(1, Math.floor((endedAt - draft.startedAt) / 1000))
    const finalTotals = computeSessionTotals(draft.exercises, bodyWeightKg, durationSec)
    const prCount = countNewPRsInSession(draft.exercises, sessions)
    const session: WorkoutSession = {
      id: makeId('ws'),
      name: draft.name.trim() || 'Workout',
      routineId: draft.routineId,
      startedAt: draft.startedAt,
      endedAt,
      durationSec,
      totalVolumeKg: finalTotals.totalVolumeKg,
      completedSets: finalTotals.completedSets,
      caloriesBurned: finalTotals.caloriesBurned,
      exercises: draft.exercises.filter((e) => e.sets.some((s) => s.completed)),
      prCount,
    }
    await onFinish(session)
    setSummary(session)
  }

  if (summary) {
    return (
      <WorkoutSummaryModal
        summary={summary}
        customExercises={customExercises}
        unit={unit}
        gender={gender}
        onDone={onDiscard}
      />
    )
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Active workout" className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      <header className="mx-auto w-full max-w-md border-b border-line px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
        <div className="flex min-h-11 items-center gap-2">
          <button type="button" onClick={onMinimize} aria-label="Minimize workout" className="grid size-10 shrink-0 place-items-center rounded-full text-zinc-300 hover:bg-raised">
            <ChevronDown size={22} />
          </button>
          <input
            type="text"
            aria-label="Workout name"
            value={draft.name}
            onChange={(e) => onUpdateDraft({ ...draft, name: e.target.value })}
            className="min-w-0 flex-1 bg-transparent text-base font-bold text-white focus:outline-none"
          />
          <button
            type="button"
            aria-label="Toggle rest timer"
            onClick={() => {
              if (restLeft > 0) setRestLeft(0)
              else { setRestTotal(90); setRestLeft(90) }
            }}
            className={`grid size-10 shrink-0 place-items-center rounded-full ${restLeft > 0 ? 'bg-accent/20 text-accent' : 'text-zinc-300 hover:bg-raised'}`}
          >
            <Timer size={20} />
          </button>
          <button
            type="button"
            disabled={draft.exercises.length === 0 || totals.completedSets === 0}
            onClick={() => void handleFinish()}
            className="min-h-9 shrink-0 rounded-lg bg-accent px-4 text-sm font-semibold text-[#03150e] disabled:bg-raised disabled:text-zinc-500"
          >
            Finish
          </button>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 px-1">
          <div>
            <p className="text-[11px] text-zinc-400">Duration</p>
            <p className="text-sm font-bold text-accent tabular-nums">{formatWorkoutDuration(elapsedSec)}</p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-400">Volume</p>
            <p className="text-sm font-bold text-white tabular-nums">{formatVolume(totals.totalVolumeKg, unit)}</p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-400">Sets</p>
            <p className="text-sm font-bold text-white tabular-nums">{totals.completedSets}</p>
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
          <div className="space-y-5">
            {draft.exercises.map((we, exIdx) => {
              const def = findExercise(we.exerciseId, customExercises)
              if (!def) return null
              const prevSets = previousSetsByEx.get(we.exerciseId) ?? []
              const pinned = exerciseNotes[we.exerciseId]
              const progHint = getProgressionHint(def, sessions, unit, we.repRange)
              const caution = workoutScreening ? getExerciseCaution(def, workoutScreening) : null
              const hasSuperset = we.supersetGroup !== undefined
              const topWorkingWeightDisplay = kgToDisplay(
                Math.max(0, ...we.sets.filter((s) => s.type !== 'warmup').map((s) => s.weightKg), prevSets[0]?.weightKg ?? 0),
                unit,
              )
              let normalIdx = 0

              return (
                <section
                  key={we.id}
                  className={`relative space-y-2.5 ${hasSuperset ? 'border-l-4 border-violet-500 pl-3' : ''}`}
                >
                  <div className="flex items-center gap-2.5">
                    <button type="button" onClick={() => onOpenExerciseDetail(def)} className="shrink-0">
                      <ExerciseRowThumb exercise={def} size={40} gender={gender} />
                    </button>
                    <button type="button" onClick={() => onOpenExerciseDetail(def)} className="min-w-0 flex-1 text-left">
                      <p className="truncate text-base font-bold text-accent">{def.name}</p>
                      {(hasSuperset || we.repRange) && (
                        <p className="truncate text-[11px] text-zinc-400">
                          {hasSuperset ? 'Superset' : ''}
                          {hasSuperset && we.repRange ? ' · ' : ''}
                          {we.repRange ?? ''}
                        </p>
                      )}
                    </button>
                    <div className="relative">
                      <button
                        type="button"
                        aria-label={`Options for ${def.name}`}
                        onClick={() => setOpenMenuExId((cur) => (cur === we.id ? null : we.id))}
                        className="grid size-9 place-items-center rounded-full text-zinc-400 hover:bg-raised"
                      >
                        <MoreVertical size={18} />
                      </button>
                      {openMenuExId === we.id && (
                        <div className="absolute top-10 right-0 z-20 w-52 rounded-xl border border-line bg-card p-1 shadow-xl">
                          <button
                            type="button"
                            onClick={() => {
                              const cycle = [0, 45, 60, 90, 120, 180]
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
                              <Calculator size={14} /> Warm-up &amp; Plates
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
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-violet-300 hover:bg-raised"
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
                        progHint.kind === 'increase_weight'
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                          : progHint.kind === 'deload'
                            ? 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                            : 'border-accent/30 bg-accent/12 text-zinc-200'
                      }`}
                    >
                      <span className="truncate">{progHint.detail}</span>
                      <span className="shrink-0 font-bold">{progHint.label}</span>
                    </button>
                  )}

                  {pinned && (
                    <p className="rounded-lg border border-line bg-card px-3 py-1.5 text-xs text-zinc-300">
                      {pinned}
                    </p>
                  )}

                  <div className="flex items-center gap-2 text-xs text-accent">
                    <Timer size={13} />
                    <button
                      type="button"
                      onClick={() => {
                        const cycle = [0, 60, 90, 120, 150, 180]
                        const next = cycle[(cycle.indexOf(we.restSec) + 1) % cycle.length] ?? 90
                        updateExercise(we.id, (cur) => ({ ...cur, restSec: next }))
                      }}
                    >
                      Rest Timer: {formatRestLabel(we.restSec)}
                    </button>
                  </div>

                  <div className="space-y-1">
                    <div
                      className={`grid items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500 ${
                        showRpe
                          ? 'grid-cols-[2.25rem_1fr_3.8rem_3.2rem_2.7rem_2.4rem]'
                          : 'grid-cols-[2.75rem_1fr_4.5rem_4rem_2.75rem]'
                      }`}
                    >
                      <span className="text-center">Set</span>
                      <span className="text-center">Previous</span>
                      <span className="text-center">{unit.toUpperCase()}</span>
                      <span className="text-center">{def.cardio ? 'MIN' : 'REPS'}</span>
                      {showRpe && <span className="text-center">RPE</span>}
                      <span className="flex justify-center" aria-label="Completed"><Check size={13} strokeWidth={2.5} /></span>
                    </div>

                    {we.sets.map((s) => {
                      if (s.type === 'normal') normalIdx += 1
                      const setBadge = s.type === 'normal' ? String(normalIdx) : SET_TYPE_BADGE[s.type].label
                      const prev = prevSets[normalIdx - 1]
                      return (
                        <div
                          key={s.id}
                          className={`grid items-center gap-1.5 rounded-lg px-1 py-1 transition-colors ${
                            showRpe
                              ? 'grid-cols-[2.25rem_1fr_3.8rem_3.2rem_2.7rem_2.4rem]'
                              : 'grid-cols-[2.75rem_1fr_4.5rem_4rem_2.75rem]'
                          } ${s.completed ? 'bg-accent/18' : ''}`}
                        >
                          <button
                            type="button"
                            title="Tap to change set type (Normal / Warmup / Drop / Failure)"
                            onClick={() =>
                              updateExercise(we.id, (cur) => ({
                                ...cur,
                                sets: cur.sets.map((row) =>
                                  row.id === s.id ? { ...row, type: NEXT_SET_TYPE[row.type] } : row,
                                ),
                              }))
                            }
                            className={`grid min-h-9 place-items-center rounded-lg text-sm font-bold tabular-nums ${SET_TYPE_BADGE[s.type].cls}`}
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
                                  row.id === s.id ? { ...row, weightKg: prev.weightKg, reps: prev.reps } : row,
                                ),
                              }))
                            }}
                            className="truncate text-center text-xs text-zinc-400 tabular-nums disabled:opacity-60"
                          >
                            {prev ? `${formatWeight(prev.weightKg, unit).replace(` ${unit}`, '')} × ${prev.reps}` : '—'}
                          </button>

                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="any"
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
                            className="min-h-9 w-full rounded-lg bg-transparent text-center text-sm font-bold text-white tabular-nums placeholder:text-zinc-600 focus:bg-raised focus:outline-none"
                          />

                          <input
                            type="number"
                            inputMode="numeric"
                            min="0"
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
                            className="min-h-9 w-full rounded-lg bg-transparent text-center text-sm font-bold text-white tabular-nums placeholder:text-zinc-600 focus:bg-raised focus:outline-none"
                          />

                          {showRpe && (
                            <input
                              type="number"
                              inputMode="decimal"
                              min="5"
                              max="10"
                              step="0.5"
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
                              className="min-h-9 w-full rounded-lg bg-transparent text-center text-xs font-semibold text-amber-300 tabular-nums placeholder:text-zinc-600 focus:bg-raised focus:outline-none"
                            />
                          )}

                          <div className="flex justify-center">
                            <button
                              type="button"
                              aria-label={s.completed ? 'Mark set incomplete' : 'Complete set'}
                              aria-pressed={s.completed}
                              onClick={() => toggleSetComplete(we, s)}
                              className={`grid size-8 place-items-center rounded-lg transition-colors ${
                                s.completed ? 'bg-accent text-[#03150e]' : 'bg-raised text-zinc-400 hover:bg-line'
                              }`}
                            >
                              <Check size={16} strokeWidth={3} />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>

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
              className="h-full rounded-full bg-accent transition-[width] duration-1000 linear"
              style={{ width: `${Math.min(100, (restLeft / Math.max(1, restTotal)) * 100)}%` }}
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => setRestLeft((r) => Math.max(0, r - 15))} className="min-h-9 rounded-lg bg-raised px-3 text-xs font-semibold text-zinc-200 tabular-nums">
              -15s
            </button>
            <span className="text-lg font-bold text-white tabular-nums">{formatClockTimer(restLeft)}</span>
            <button type="button" onClick={() => { setRestLeft((r) => r + 15); setRestTotal((t) => Math.max(t, restLeft + 15)) }} className="min-h-9 rounded-lg bg-raised px-3 text-xs font-semibold text-zinc-200 tabular-nums">
              +15s
            </button>
            <button type="button" onClick={() => setRestLeft(0)} className="min-h-9 rounded-lg bg-accent px-4 text-xs font-semibold text-[#03150e]">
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
          onToggleAutoRest={() => setAutoRest((v) => !v)}
          onToggleShowRpe={() => {
            setShowRpe((v) => {
              const next = !v
              try {
                localStorage.setItem('dietro_show_rpe', next ? '1' : '0')
              } catch {
                /* ignore */
              }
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
          onInsertWarmups={(warmups) => insertWarmups(calcTarget.exInstanceId, warmups)}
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
    </div>
  )
}
