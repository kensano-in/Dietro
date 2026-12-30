import { useEffect, useMemo, useState } from 'react'
import type { Slug } from 'react-muscle-highlighter'
import {
  Check,
  ChevronDown,
  Dumbbell,
  MoreVertical,
  Plus,
  Settings2,
  Timer,
  Trash2,
  Trophy,
  X,
} from 'lucide-react'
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
import { ExerciseRowThumb } from './ExerciseDemoStage.tsx'
import { DualMusclePreview, MUSCLE_TO_SLUGS, SLUG_LABEL } from './MuscleSvg.tsx'

const SET_TYPE_BADGE: Record<SetType, { label: string; cls: string }> = {
  warmup: { label: 'W', cls: 'text-amber-400' },
  normal: { label: '', cls: 'text-zinc-200' },
  drop: { label: 'D', cls: 'text-[#3b82f6]' },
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
  const [openMenuExId, setOpenMenuExId] = useState<string | null>(null)
  const [showMuscleSheet, setShowMuscleSheet] = useState(false)
  const [selectedSlug, setSelectedSlug] = useState<Slug | null>(null)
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
      // Scale slightly higher when sets are completed
      const doneBoost = row.completedSets > 0 ? 0.2 : 0
      out[row.muscle] = Math.min(1, row.score / maxScore + doneBoost)
    }
    return out
  }, [muscleBreakdown])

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
    const trained = getTrainedMuscles(summary.exercises, customExercises, true)
    return (
      <div role="dialog" aria-modal="true" aria-label="Workout complete" className="fixed inset-0 z-50 flex flex-col justify-between bg-black p-5 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-white">
        <div className="mx-auto w-full max-w-md space-y-5 text-center">
          <div className="mx-auto grid size-16 place-items-center rounded-full bg-[#2b7fff]/20 text-[#3b82f6]">
            <Trophy size={30} />
          </div>
          <div>
            <h2 className="text-2xl font-bold">Workout Complete!</h2>
            <p className="mt-1 text-sm text-zinc-400">{summary.name}</p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-left">
            <div className="rounded-2xl border border-zinc-800 bg-[#141519] p-4">
              <p className="text-xs text-zinc-400">Duration</p>
              <p className="mt-1 text-lg font-bold tabular-nums">{formatWorkoutDuration(summary.durationSec)}</p>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-[#141519] p-4">
              <p className="text-xs text-zinc-400">Volume</p>
              <p className="mt-1 text-lg font-bold tabular-nums">{formatVolume(summary.totalVolumeKg, unit)}</p>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-[#141519] p-4">
              <p className="text-xs text-zinc-400">Completed Sets</p>
              <p className="mt-1 text-lg font-bold tabular-nums">{summary.completedSets}</p>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-[#141519] p-4">
              <p className="text-xs text-zinc-400">Est. Burn</p>
              <p className="mt-1 text-lg font-bold tabular-nums">{summary.caloriesBurned} kcal</p>
            </div>
          </div>
          {(summary.prCount ?? 0) > 0 && (
            <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 py-2.5 text-sm font-semibold text-amber-300">
              {summary.prCount} new personal {summary.prCount === 1 ? 'record' : 'records'}!
            </p>
          )}
          <div className="flex justify-center pt-2">
            <DualMusclePreview primary={trained.primary} secondary={trained.secondary} size={56} gender={gender} darkSurface />
          </div>
        </div>
        <div className="mx-auto w-full max-w-md">
          <button type="button" onClick={onDiscard} className="min-h-12 w-full rounded-xl bg-[#2b7fff] text-sm font-semibold text-white">
            Done
          </button>
        </div>
      </div>
    )
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Active workout" className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      {/* Header */}
      <header className="mx-auto w-full max-w-md border-b border-zinc-900 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
        <div className="flex min-h-11 items-center gap-2">
          <button type="button" onClick={onMinimize} aria-label="Minimize workout" className="grid size-10 shrink-0 place-items-center rounded-full text-zinc-300 hover:bg-zinc-900">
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
            className={`grid size-10 shrink-0 place-items-center rounded-full ${restLeft > 0 ? 'bg-[#2b7fff]/20 text-[#3b82f6]' : 'text-zinc-300 hover:bg-zinc-900'}`}
          >
            <Timer size={20} />
          </button>
          <button
            type="button"
            disabled={draft.exercises.length === 0 || totals.completedSets === 0}
            onClick={() => void handleFinish()}
            className="min-h-9 shrink-0 rounded-lg bg-[#2b7fff] px-4 text-sm font-semibold text-white disabled:bg-zinc-800 disabled:text-zinc-500"
          >
            Finish
          </button>
        </div>

        {/* Live Metrics Bar */}
        <div className="mt-2 flex items-center justify-between gap-2 px-1">
          <div>
            <p className="text-[11px] text-zinc-400">Duration</p>
            <p className="text-sm font-bold text-[#3b82f6] tabular-nums">{formatWorkoutDuration(elapsedSec)}</p>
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
            className="rounded-xl p-1 transition-colors hover:bg-zinc-900 active:scale-95"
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

      {/* Body */}
      <div className="mx-auto min-h-0 w-full max-w-md flex-1 overflow-y-auto px-3 pt-4 pb-36">
        {draft.exercises.length === 0 ? (
          <div className="flex flex-col items-center py-14 text-center">
            <Dumbbell size={44} className="mb-3 text-zinc-500" />
            <h3 className="text-lg font-bold text-white">Get started</h3>
            <p className="mt-1 text-sm text-zinc-400">Add an exercise to start your workout</p>
            <button
              type="button"
              onClick={onOpenLibrary}
              className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#2b7fff] text-sm font-semibold text-white"
            >
              <Plus size={18} /> Add Exercise
            </button>
            <div className="mt-3 grid w-full grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="min-h-11 rounded-xl bg-[#18191e] text-sm font-semibold text-white"
              >
                Settings
              </button>
              <button
                type="button"
                onClick={() => setConfirmDiscard(true)}
                className="min-h-11 rounded-xl bg-[#18191e] text-sm font-semibold text-rose-400"
              >
                Discard Workout
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {draft.exercises.map((we) => {
              const def = findExercise(we.exerciseId, customExercises)
              if (!def) return null
              const prevSets = previousSetsByEx.get(we.exerciseId) ?? []
              const pinned = exerciseNotes[we.exerciseId]
              let normalIdx = 0

              return (
                <section key={we.id} className="space-y-2.5">
                  <div className="flex items-center gap-2.5">
                    <button type="button" onClick={() => onOpenExerciseDetail(def)} className="shrink-0">
                      <ExerciseRowThumb exercise={def} size={40} gender={gender} />
                    </button>
                    <button type="button" onClick={() => onOpenExerciseDetail(def)} className="min-w-0 flex-1 text-left">
                      <p className="truncate text-base font-bold text-[#3b82f6]">{def.name}</p>
                    </button>
                    <div className="relative">
                      <button
                        type="button"
                        aria-label={`Options for ${def.name}`}
                        onClick={() => setOpenMenuExId((cur) => (cur === we.id ? null : we.id))}
                        className="grid size-9 place-items-center rounded-full text-zinc-400 hover:bg-zinc-900"
                      >
                        <MoreVertical size={18} />
                      </button>
                      {openMenuExId === we.id && (
                        <div className="absolute top-10 right-0 z-20 w-44 rounded-xl border border-zinc-800 bg-[#141519] p-1 shadow-xl">
                          <button
                            type="button"
                            onClick={() => {
                              const cycle = [0, 45, 60, 90, 120, 180]
                              const next = cycle[(cycle.indexOf(we.restSec) + 1) % cycle.length] ?? 90
                              updateExercise(we.id, (cur) => ({ ...cur, restSec: next }))
                              setOpenMenuExId(null)
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                          >
                            <Timer size={14} /> Rest: {formatRestLabel(we.restSec)}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeExercise(we.id)}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-rose-400 hover:bg-zinc-800"
                          >
                            <Trash2 size={14} /> Remove exercise
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {pinned && (
                    <p className="rounded-lg bg-[#141519] px-3 py-1.5 text-xs text-zinc-300 border border-zinc-800/70">
                      {pinned}
                    </p>
                  )}

                  <div className="flex items-center gap-2 text-xs text-[#3b82f6]">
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

                  {/* Sets table */}
                  <div className="space-y-1">
                    <div className="grid grid-cols-[2.75rem_1fr_4.5rem_4rem_2.75rem] items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                      <span className="text-center">Set</span>
                      <span className="text-center">Previous</span>
                      <span className="text-center">{unit.toUpperCase()}</span>
                      <span className="text-center">{def.cardio ? 'MIN' : 'REPS'}</span>
                      <span className="text-center">✓</span>
                    </div>

                    {we.sets.map((s) => {
                      if (s.type === 'normal') normalIdx += 1
                      const setBadge = s.type === 'normal' ? String(normalIdx) : SET_TYPE_BADGE[s.type].label
                      const prev = prevSets[normalIdx - 1]
                      return (
                        <div
                          key={s.id}
                          className={`grid grid-cols-[2.75rem_1fr_4.5rem_4rem_2.75rem] items-center gap-1.5 rounded-lg px-1 py-1 transition-colors ${
                            s.completed ? 'bg-emerald-500/20' : ''
                          }`}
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
                            className="min-h-9 w-full rounded-lg bg-transparent text-center text-sm font-bold text-white tabular-nums placeholder:text-zinc-600 focus:bg-zinc-900 focus:outline-none"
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
                            className="min-h-9 w-full rounded-lg bg-transparent text-center text-sm font-bold text-white tabular-nums placeholder:text-zinc-600 focus:bg-zinc-900 focus:outline-none"
                          />

                          <div className="flex justify-center">
                            <button
                              type="button"
                              aria-label={s.completed ? 'Mark set incomplete' : 'Complete set'}
                              aria-pressed={s.completed}
                              onClick={() => toggleSetComplete(we, s)}
                              className={`grid size-8 place-items-center rounded-lg transition-colors ${
                                s.completed ? 'bg-emerald-500 text-black' : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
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
                      className="flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#18191e] text-xs font-semibold text-white hover:bg-zinc-800"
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
                        className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#18191e] text-zinc-400 hover:text-rose-400"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </section>
              )
            })}

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={onOpenLibrary}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#2b7fff] text-sm font-semibold text-white"
              >
                <Plus size={18} /> Add Exercise
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowSettings(true)}
                  className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#18191e] text-sm font-semibold text-white"
                >
                  <Settings2 size={15} /> Settings
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDiscard(true)}
                  className="min-h-11 rounded-xl bg-[#18191e] text-sm font-semibold text-rose-400"
                >
                  Discard Workout
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Live Rest Timer Bottom Bar */}
      {restLeft > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md border-t border-zinc-800 bg-[#0d0e11] px-4 pt-3 pb-[max(0.9rem,env(safe-area-inset-bottom))]">
          <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full rounded-full bg-[#2b7fff] transition-all duration-1000 linear"
              style={{ width: `${Math.min(100, (restLeft / Math.max(1, restTotal)) * 100)}%` }}
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => setRestLeft((r) => Math.max(0, r - 15))} className="min-h-9 rounded-lg bg-[#18191e] px-3 text-xs font-semibold text-zinc-200 tabular-nums">
              -15s
            </button>
            <span className="text-lg font-bold text-white tabular-nums">{formatClockTimer(restLeft)}</span>
            <button type="button" onClick={() => { setRestLeft((r) => r + 15); setRestTotal((t) => Math.max(t, restLeft + 15)) }} className="min-h-9 rounded-lg bg-[#18191e] px-3 text-xs font-semibold text-zinc-200 tabular-nums">
              +15s
            </button>
            <button type="button" onClick={() => setRestLeft(0)} className="min-h-9 rounded-lg bg-[#2b7fff] px-4 text-xs font-semibold text-white">
              Skip
            </button>
          </div>
        </div>
      )}

      {/* Muscle Distribution Bottom Sheet */}
      {showMuscleSheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Muscle Distribution"
          className="fixed inset-0 z-60 flex items-end bg-black/75"
          onClick={() => setShowMuscleSheet(false)}
        >
          <div
            className="sheet-up mx-auto flex max-h-[90vh] w-full max-w-md flex-col rounded-t-3xl border-t border-zinc-800 bg-[#0d0e11] pb-[max(1.25rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 px-5 pt-3 pb-2">
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-zinc-700" />
              <div className="relative flex items-center justify-center">
                <h3 className="text-base font-bold text-white">Muscle Distribution</h3>
                <button
                  type="button"
                  aria-label="Close muscle distribution"
                  onClick={() => setShowMuscleSheet(false)}
                  className="absolute right-0 grid size-8 place-items-center rounded-full text-zinc-400 hover:bg-zinc-800 hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 pt-2 pb-3">
              <div className="flex flex-col items-center">
                <DualMusclePreview
                  primary={plannedMuscles.primary}
                  secondary={plannedMuscles.secondary}
                  intensityByMuscle={intensityByMuscle}
                  secondaryColor="rgba(96, 165, 250, 0.45)"
                  size={128}
                  gender={gender}
                  darkSurface
                  gapClass="gap-6"
                  onPressSlug={(slug) => setSelectedSlug((cur) => (cur === slug ? null : slug))}
                />
                <div className="mt-2 flex w-full max-w-[17.5rem] justify-around text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <span>Front</span>
                  <span>Back</span>
                </div>
                {draft.exercises.length > 0 && (
                  <div className="mt-3 flex items-center gap-4 text-xs text-zinc-400">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2.5 rounded-full bg-[#2b7fff]" /> Primary
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2.5 rounded-full bg-[#60a5fa]" /> Secondary
                    </span>
                  </div>
                )}
              </div>

              {draft.exercises.length === 0 ? (
                <div className="space-y-4 pb-2 text-center">
                  <p className="px-4 text-sm text-zinc-400">
                    Add an exercise to visualize which muscles are working
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMuscleSheet(false)
                      onOpenLibrary()
                    }}
                    className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#2b7fff] text-sm font-semibold text-white"
                  >
                    <Plus size={18} /> Start Adding Exercises
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {selectedSlug ? (
                    <div className="flex items-start justify-between gap-3 rounded-2xl border border-[#2b7fff]/40 bg-[#142033] p-3.5">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#5ea1ff]">
                          {SLUG_LABEL[selectedSlug] ?? selectedSlug}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-200">
                          {selectedExercises.length > 0
                            ? selectedExercises.join(' · ')
                            : 'Not targeted in this workout yet.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedSlug(null)}
                        className="shrink-0 rounded-lg bg-zinc-800/80 px-2.5 py-1 text-[11px] font-semibold text-zinc-200"
                      >
                        Show all
                      </button>
                    </div>
                  ) : (
                    <p className="text-center text-xs text-zinc-500">
                      Tap any muscle on the diagram to see which exercises hit it
                    </p>
                  )}

                  <div className="space-y-2.5">
                    {muscleBreakdown.map((item) => {
                      const maxScore = Math.max(1, muscleBreakdown[0]?.score ?? 1)
                      const pct = Math.max(8, Math.round((item.score / maxScore) * 100))
                      return (
                        <div key={item.muscle} className="space-y-1">
                          <div className="flex items-baseline justify-between gap-2 text-xs">
                            <span className="font-semibold text-zinc-100">{item.label}</span>
                            <span className="text-zinc-400 tabular-nums">
                              {item.primarySets > 0 ? `${item.primarySets} primary` : `${item.secondarySets} secondary`}
                              {item.completedSets > 0 ? ` · ${item.completedSets} done` : ''}
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
                            <div
                              className={`h-full rounded-full ${item.primarySets > 0 ? 'bg-[#2b7fff]' : 'bg-[#60a5fa]'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setShowMuscleSheet(false)
                      onOpenLibrary()
                    }}
                    className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#18191e] text-xs font-semibold text-[#5ea1ff] hover:bg-zinc-800"
                  >
                    <Plus size={15} /> Add Exercise
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Settings Sheet */}
      {showSettings && (
        <div className="fixed inset-0 z-60 flex items-end bg-black/70" onClick={() => setShowSettings(false)}>
          <div className="sheet-up mx-auto w-full max-w-md space-y-4 rounded-t-3xl border-t border-zinc-800 bg-[#0d0e11] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Workout Settings</h3>
              <button type="button" onClick={() => setShowSettings(false)} className="grid size-9 place-items-center rounded-full text-zinc-400 hover:bg-zinc-800"><X size={18} /></button>
            </div>
            <div className="flex items-center justify-between py-1">
              <span className="text-sm text-zinc-200">Weight Unit</span>
              <div className="flex gap-1 rounded-xl bg-zinc-900 p-1">
                {(['kg', 'lbs'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => onChangeUnit(u)}
                    className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${unit === u ? 'bg-[#2b7fff] text-white' : 'text-zinc-400'}`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between py-1">
              <span className="text-sm text-zinc-200">Auto-start Rest Timer</span>
              <button
                type="button"
                role="switch"
                aria-checked={autoRest}
                onClick={() => setAutoRest((v) => !v)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${autoRest ? 'bg-[#2b7fff]' : 'bg-zinc-700'}`}
              >
                <span className={`inline-block size-4 rounded-full bg-white transition-transform ${autoRest ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Discard Sheet */}
      {confirmDiscard && (
        <div className="fixed inset-0 z-60 grid place-items-center bg-black/75 p-4" onClick={() => setConfirmDiscard(false)}>
          <div className="w-full max-w-xs space-y-4 rounded-2xl border border-zinc-800 bg-[#141519] p-5 text-center" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-bold text-white">Discard workout?</h3>
            <p className="text-xs text-zinc-400">Any sets logged in this session will be deleted.</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setConfirmDiscard(false)} className="min-h-10 rounded-xl bg-[#1f2027] text-sm font-semibold text-white">
                Keep
              </button>
              <button type="button" onClick={onDiscard} className="min-h-10 rounded-xl bg-rose-500 text-sm font-semibold text-white">
                Discard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
