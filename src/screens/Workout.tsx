import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowRight,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  Dumbbell,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { db } from '../lib/db.ts'
import type { Profile } from '../lib/goals.ts'
import {
  EXPLORE_TEMPLATES,
  MUSCLE_META,
  findExercise,
  makeId,
  makeSets,
  type ExerciseDef,
  type WeightUnitPref,
  type WorkoutExercise,
  type WorkoutProgram,
  type WorkoutRoutine,
  type WorkoutSession,
} from '../lib/workoutData.ts'
import {
  formatClockTimer,
  formatVolume,
  formatWorkoutDuration,
  getWorkoutWeightUnit,
  loadActiveWorkoutDraft,
  loadWorkoutProgram,
  saveActiveWorkoutDraft,
  saveWorkoutProgram,
  setWorkoutWeightUnit,
  type ActiveWorkoutDraft,
} from '../lib/workoutMath.ts'
import { ActiveWorkout } from '../components/ActiveWorkout.tsx'
import { ExerciseDetail } from '../components/ExerciseDetail.tsx'
import { ExerciseLibrary } from '../components/ExerciseLibrary.tsx'
import { WorkoutWizard } from '../components/WorkoutWizard.tsx'

const nowMs = () => Date.now()

export function Workout({ profile }: { profile: Profile }) {
  const routines = useLiveQuery(async () => (await db.workoutRoutines.toArray()).sort((a, b) => b.updatedAt - a.updatedAt), []) ?? []
  const sessions = useLiveQuery(async () => (await db.workoutSessions.toArray()).sort((a, b) => b.startedAt - a.startedAt), []) ?? []
  const customExercises = useLiveQuery(() => db.customExercises.toArray(), []) ?? []
  const noteRows = useLiveQuery(() => db.exerciseNotes.toArray(), [])
  const latestWeightKg = useLiveQuery(async () => (await db.weights.orderBy('date').last())?.kg ?? null, [])

  const exerciseNotes = useMemo(
    () => Object.fromEntries((noteRows ?? []).map((n) => [n.exerciseId, n.text])),
    [noteRows],
  )

  const [unit, setUnit] = useState<WeightUnitPref>(getWorkoutWeightUnit)
  const [program, setProgram] = useState<WorkoutProgram | null>(loadWorkoutProgram)
  const [draft, setDraft] = useState<ActiveWorkoutDraft | null>(loadActiveWorkoutDraft)
  const [showActive, setShowActive] = useState(false)
  const [showWizard, setShowWizard] = useState(false)
  const [showExplore, setShowExplore] = useState(false)
  const [showLibraryFor, setShowLibraryFor] = useState<'none' | 'active' | 'routine'>('none')
  const [editingRoutine, setEditingRoutine] = useState<WorkoutRoutine | null>(null)
  const [detailExercise, setDetailExercise] = useState<ExerciseDef | null>(null)
  const [pendingStart, setPendingStart] = useState<{ type: 'empty' } | { type: 'routine'; routine: WorkoutRoutine } | null>(null)
  const [confirmDiscardDock, setConfirmDiscardDock] = useState(false)
  const [tickNow, setTickNow] = useState(() => Date.now())
  const [toast, setToast] = useState('')

  const [anatomyGenderOverride, setAnatomyGenderOverride] = useState<'male' | 'female' | null>(() => {
    try {
      const saved = window.localStorage.getItem('dietro_anatomy_gender')
      return saved === 'male' || saved === 'female' ? saved : null
    } catch {
      return null
    }
  })

  const gender: 'male' | 'female' =
    anatomyGenderOverride ??
    (program?.gender === 'female'
      ? 'female'
      : program?.gender === 'male'
        ? 'male'
        : profile.sex === 'female'
          ? 'female'
          : 'male')

  function handleChangeGender(next: 'male' | 'female') {
    setAnatomyGenderOverride(next)
    try {
      window.localStorage.setItem('dietro_anatomy_gender', next)
    } catch {
      /* ignore storage errors */
    }
    if (program && program.gender !== next) {
      const updated: WorkoutProgram = { ...program, gender: next }
      saveWorkoutProgram(updated)
      setProgram(updated)
    }
  }
  const resolvedBodyWeightKg =
    (typeof latestWeightKg === 'number' && latestWeightKg > 0 ? latestWeightKg : null) ??
    (program?.weightKg && program.weightKg > 0 ? program.weightKg : null) ??
    (profile.weightKg > 0 ? profile.weightKg : 70)

  useEffect(() => {
    saveActiveWorkoutDraft(draft)
  }, [draft])

  useEffect(() => {
    if (!draft || showActive) return
    const id = window.setInterval(() => {
      setTickNow(Date.now())
    }, 1000)
    return () => window.clearInterval(id)
  }, [draft, showActive])

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(id)
  }, [toast])

  function changeUnit(u: WeightUnitPref) {
    setUnit(u)
    setWorkoutWeightUnit(u)
  }

  function executeStart(action: { type: 'empty' } | { type: 'routine'; routine: WorkoutRoutine }) {
    const startedAt = nowMs()
    setTickNow(startedAt)
    if (action.type === 'empty') {
      setDraft({
        name: 'Empty Workout',
        startedAt,
        exercises: [],
      })
    } else {
      const r = action.routine
      const cloned: WorkoutExercise[] = r.exercises.map((e) => ({
        ...e,
        id: makeId('we'),
        sets: e.sets.map((s) => ({ ...s, id: makeId('set'), completed: false })),
      }))
      setDraft({
        name: r.name,
        routineId: r.id,
        startedAt,
        exercises: cloned,
      })
    }
    setPendingStart(null)
    setShowActive(true)
  }

  function startEmptyWorkout() {
    if (draft) {
      setPendingStart({ type: 'empty' })
      return
    }
    executeStart({ type: 'empty' })
  }

  function startRoutine(r: WorkoutRoutine) {
    if (draft) {
      setPendingStart({ type: 'routine', routine: r })
      return
    }
    executeStart({ type: 'routine', routine: r })
  }

  function openNewRoutine() {
    const now = Date.now()
    setEditingRoutine({
      id: makeId('routine'),
      name: '',
      exercises: [],
      source: 'user',
      createdAt: now,
      updatedAt: now,
    })
  }

  async function saveRoutine(r: WorkoutRoutine) {
    const clean: WorkoutRoutine = {
      ...r,
      name: r.name.trim() || 'My Routine',
      updatedAt: Date.now(),
    }
    await db.workoutRoutines.put(clean)
    setEditingRoutine(null)
    setToast('Routine saved')
  }

  async function addTemplate(tplId: string) {
    const tpl = EXPLORE_TEMPLATES.find((t) => t.id === tplId)
    if (!tpl) return
    const now = nowMs()
    const routine: WorkoutRoutine = {
      id: makeId('routine'),
      name: tpl.name,
      subtitle: tpl.subtitle,
      source: 'template',
      createdAt: now,
      updatedAt: now,
      exercises: tpl.exercises.map((e) => ({
        id: makeId('we'),
        exerciseId: e.id,
        restSec: e.restSec,
        sets: makeSets(e.sets, e.reps, 0, false),
      })),
    }
    await db.workoutRoutines.put(routine)
    setShowExplore(false)
    setToast(`Added ${tpl.name}`)
  }

  async function handleWizardComplete(nextProgram: WorkoutProgram, generated: WorkoutRoutine[]) {
    saveWorkoutProgram(nextProgram)
    setProgram(nextProgram)
    setUnit(nextProgram.weightUnit)
    if (nextProgram.gender === 'male' || nextProgram.gender === 'female') {
      setAnatomyGenderOverride(nextProgram.gender)
      try {
        window.localStorage.setItem('dietro_anatomy_gender', nextProgram.gender)
      } catch {
        /* ignore storage errors */
      }
    }
    if (generated.length > 0) {
      await db.transaction('rw', db.workoutRoutines, async () => {
        const oldProgram = await db.workoutRoutines.where('source').equals('program').toArray()
        if (oldProgram.length > 0) await db.workoutRoutines.bulkDelete(oldProgram.map((r) => r.id))
        await db.workoutRoutines.bulkPut(generated)
      })
      setToast(`Created ${generated.length} personalized routines`)
    } else {
      setToast('Workout preferences saved')
    }
    setShowWizard(false)
  }

  async function saveCustomExercise(ex: ExerciseDef) {
    await db.customExercises.put(ex)
    setToast(`Created ${ex.name}`)
  }

  async function savePinnedNote(exerciseId: string, text: string) {
    if (!text) await db.exerciseNotes.delete(exerciseId)
    else await db.exerciseNotes.put({ exerciseId, text, updatedAt: Date.now() })
  }

  function handleAddFromLibrary(picked: ExerciseDef[]) {
    const created: WorkoutExercise[] = picked.map((ex) => ({
      id: makeId('we'),
      exerciseId: ex.id,
      restSec: ex.cardio ? 60 : 90,
      sets: makeSets(ex.cardio ? 1 : 3, ex.cardio ? 15 : 10, 0, false),
    }))
    if (showLibraryFor === 'active' && draft) {
      setDraft({ ...draft, exercises: [...draft.exercises, ...created] })
    } else if (showLibraryFor === 'routine' && editingRoutine) {
      setEditingRoutine({ ...editingRoutine, exercises: [...editingRoutine.exercises, ...created] })
    }
    setShowLibraryFor('none')
  }

  async function finishWorkout(session: WorkoutSession) {
    await db.workoutSessions.add(session)
  }

  function routineMuscleSummary(r: WorkoutRoutine): string {
    const labels = [...new Set(r.exercises.map((e) => {
      const def = findExercise(e.exerciseId, customExercises)
      return def ? MUSCLE_META[def.primaryMuscle].label : ''
    }).filter(Boolean))]
    return labels.slice(0, 3).join(', ')
  }

  const totalWorkouts = sessions.length
  const totalVolumeAllTime = sessions.reduce((s, w) => s + w.totalVolumeKg, 0)

  const dockElapsedSec = draft ? Math.max(0, Math.floor((tickNow - draft.startedAt) / 1000)) : 0

  return (
    <div className={`space-y-4 ${draft && !showActive ? 'pb-24' : ''}`}>
      {/* Header */}
      <header className="flex items-center justify-between px-1 pt-1">
        <h1 className="text-2xl font-bold tracking-tight text-white">Workout</h1>
        <button
          type="button"
          onClick={() => setShowWizard(true)}
          className="flex min-h-9 items-center gap-1.5 rounded-xl bg-[#18191e] px-3 text-xs font-semibold text-[#5ea1ff] hover:bg-zinc-800"
        >
          <Sparkles size={13} /> {program ? 'Program' : 'Setup'}
        </button>
      </header>

      {/* Quick Start Empty Workout */}
      <button
        type="button"
        onClick={startEmptyWorkout}
        className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-zinc-800/80 bg-[#141519] px-4 text-left transition-colors hover:border-zinc-700"
      >
        <Plus size={20} className="shrink-0 text-white" />
        <span className="text-base font-semibold text-white">Start Empty Workout</span>
      </button>

      {/* Routines Actions */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-lg font-bold text-white">Routines</h2>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={openNewRoutine}
            className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border border-zinc-800/80 bg-[#141519] p-4 text-sm font-semibold text-white hover:border-zinc-700"
          >
            <ClipboardList size={22} className="text-zinc-200" />
            <span>New Routine</span>
          </button>
          <button
            type="button"
            onClick={() => setShowExplore(true)}
            className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border border-zinc-800/80 bg-[#141519] p-4 text-sm font-semibold text-white hover:border-zinc-700"
          >
            <Search size={22} className="text-zinc-200" />
            <span>Explore Routines</span>
          </button>
        </div>
      </section>

      {/* Saved / Generated Routines */}
      {routines.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="px-1 text-sm font-semibold text-zinc-400">
            My Routines ({routines.length})
          </h3>
          <div className="space-y-2.5">
            {routines.map((r) => (
              <div key={r.id} className="space-y-3 rounded-2xl border border-zinc-800/80 bg-[#141519] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-base font-bold text-white">{r.name}</p>
                      {r.source === 'program' && (
                        <span className="shrink-0 text-[11px] font-medium text-[#5ea1ff]">Plan</span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-zinc-400">
                      {r.subtitle || routineMuscleSummary(r) || `${r.exercises.length} exercises`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Edit ${r.name}`}
                      onClick={() => setEditingRoutine(r)}
                      className="grid size-8 place-items-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white"
                    >
                      <ChevronRight size={17} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${r.name}`}
                      onClick={() => void db.workoutRoutines.delete(r.id)}
                      className="grid size-8 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => startRoutine(r)}
                  className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#2b7fff] text-sm font-semibold text-white"
                >
                  <Play size={14} fill="currentColor" /> Start Routine
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* How to get started / Program Setup */}
      {!program && routines.length === 0 && (
        <button
          type="button"
          onClick={() => setShowWizard(true)}
          className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border border-[#2b7fff]/40 bg-[#172336] px-4 text-left"
        >
          <span className="text-sm font-semibold text-white">How to get started</span>
          <ArrowRight size={18} className="text-white" />
        </button>
      )}

      {/* Recent Workouts History */}
      <section className="space-y-2.5 pt-1">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-semibold text-zinc-400">Recent Workouts</h3>
          {totalWorkouts > 0 && (
            <span className="text-xs text-zinc-500 tabular-nums">
              {totalWorkouts} total · {formatVolume(totalVolumeAllTime, unit)}
            </span>
          )}
        </div>
        {sessions.length === 0 ? (
          <div className="rounded-2xl border border-zinc-800/70 bg-[#141519] px-4 py-7 text-center">
            <Dumbbell size={26} className="mx-auto mb-2 text-zinc-500" />
            <p className="text-sm font-semibold text-zinc-300">No workouts logged yet</p>
            <p className="mt-1 text-xs text-zinc-500">Start an empty workout or build a guided program above.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {sessions.slice(0, 8).map((ws) => (
              <div key={ws.id} className="flex items-center gap-3 rounded-2xl border border-zinc-800/80 bg-[#141519] px-4 py-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#2b7fff]/15 text-[#3b82f6]">
                  <Dumbbell size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-white">{ws.name}</p>
                  <p className="mt-0.5 text-xs text-zinc-400 tabular-nums">
                    {new Date(ws.startedAt).toLocaleDateString([], { month: 'short', day: 'numeric' })} · {formatWorkoutDuration(ws.durationSec)} · {formatVolume(ws.totalVolumeKg, unit)} · {ws.completedSets} sets
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Delete ${ws.name}`}
                  onClick={() => void db.workoutSessions.delete(ws.id)}
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Explore Routines Sheet */}
      {showExplore && (
        <div role="dialog" aria-modal="true" aria-label="Explore routines" className="fixed inset-0 z-50 flex flex-col bg-black text-white">
          <header className="mx-auto flex w-full max-w-md items-center justify-between border-b border-zinc-900 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
            <h2 className="text-lg font-bold">Explore Routines</h2>
            <button type="button" onClick={() => setShowExplore(false)} aria-label="Close" className="grid size-9 place-items-center rounded-full text-zinc-300 hover:bg-zinc-900">
              <X size={20} />
            </button>
          </header>
          <div className="mx-auto min-h-0 w-full max-w-md flex-1 space-y-3 overflow-y-auto px-4 py-4 pb-20">
            {EXPLORE_TEMPLATES.map((tpl) => (
              <div key={tpl.id} className="space-y-3 rounded-2xl border border-zinc-800/80 bg-[#141519] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-base font-bold text-white">{tpl.name}</p>
                    <p className="mt-0.5 text-xs text-zinc-400">{tpl.subtitle}</p>
                  </div>
                  <span className="text-xs font-semibold text-[#5ea1ff]">{tpl.badge}</span>
                </div>
                <p className="text-xs text-zinc-500">
                  {tpl.exercises.map((e) => findExercise(e.id)?.name ?? e.id).join(' · ')}
                </p>
                <button
                  type="button"
                  onClick={() => void addTemplate(tpl.id)}
                  className="min-h-10 w-full rounded-xl bg-[#2b7fff] text-xs font-semibold text-white"
                >
                  Save to My Routines
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Routine Builder / Editor */}
      {editingRoutine && (
        <div role="dialog" aria-modal="true" aria-label="Edit routine" className="fixed inset-0 z-50 flex flex-col bg-black text-white">
          <header className="mx-auto flex w-full max-w-md items-center justify-between border-b border-zinc-900 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
            <button type="button" onClick={() => setEditingRoutine(null)} className="text-sm font-medium text-zinc-400">Cancel</button>
            <h2 className="text-base font-bold">Routine</h2>
            <button type="button" onClick={() => void saveRoutine(editingRoutine)} className="text-sm font-semibold text-[#3b82f6]">Save</button>
          </header>
          <div className="mx-auto min-h-0 w-full max-w-md flex-1 space-y-4 overflow-y-auto px-4 py-4 pb-24">
            <input
              type="text"
              value={editingRoutine.name}
              onChange={(e) => setEditingRoutine({ ...editingRoutine, name: e.target.value })}
              placeholder="Routine title (e.g. Push Day)"
              className="field text-base font-semibold"
            />
            {editingRoutine.exercises.length === 0 ? (
              <p className="py-10 text-center text-sm text-zinc-500">No exercises yet. Tap below to add exercises.</p>
            ) : (
              <div className="space-y-2.5">
                {editingRoutine.exercises.map((we) => {
                  const def = findExercise(we.exerciseId, customExercises)
                  if (!def) return null
                  return (
                    <div key={we.id} className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-800/80 bg-[#141519] px-4 py-3">
                      <button type="button" onClick={() => setDetailExercise(def)} className="min-w-0 flex-1 text-left">
                        <p className="truncate text-sm font-bold text-[#3b82f6]">{def.name}</p>
                        <p className="text-xs text-zinc-400 tabular-nums">{we.sets.length} sets · {MUSCLE_META[def.primaryMuscle].label}</p>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${def.name}`}
                        onClick={() => setEditingRoutine({ ...editingRoutine, exercises: editingRoutine.exercises.filter((x) => x.id !== we.id) })}
                        className="grid size-8 place-items-center rounded-lg text-zinc-500 hover:text-rose-400"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowLibraryFor('routine')}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#2b7fff] text-sm font-semibold text-white"
            >
              <Plus size={18} /> Add Exercise
            </button>
          </div>
        </div>
      )}

      {/* Setup Wizard */}
      {showWizard && (
        <WorkoutWizard
          profile={profile}
          initialProgram={program}
          onClose={() => setShowWizard(false)}
          onComplete={(prog, generated) => void handleWizardComplete(prog, generated)}
        />
      )}

      {/* Live Active Workout */}
      {showActive && draft && (
        <ActiveWorkout
          draft={draft}
          sessions={sessions}
          customExercises={customExercises}
          exerciseNotes={exerciseNotes}
          unit={unit}
          bodyWeightKg={resolvedBodyWeightKg}
          gender={gender}
          onChangeUnit={changeUnit}
          onUpdateDraft={setDraft}
          onOpenLibrary={() => setShowLibraryFor('active')}
          onOpenExerciseDetail={setDetailExercise}
          onMinimize={() => {
            setTickNow(nowMs())
            setShowActive(false)
          }}
          onDiscard={() => { setDraft(null); setShowActive(false) }}
          onFinish={finishWorkout}
        />
      )}

      {/* Exercise Library Picker */}
      {showLibraryFor !== 'none' && (
        <ExerciseLibrary
          customExercises={customExercises}
          gender={gender}
          onChangeGender={handleChangeGender}
          onCreateCustom={saveCustomExercise}
          onSelectExerciseDetail={setDetailExercise}
          onAddExercises={handleAddFromLibrary}
          onCancel={() => setShowLibraryFor('none')}
        />
      )}

      {/* Exercise Detail View */}
      {detailExercise && (
        <ExerciseDetail
          exercise={detailExercise}
          sessions={sessions}
          unit={unit}
          bodyWeightKg={resolvedBodyWeightKg}
          gender={gender}
          onChangeGender={handleChangeGender}
          pinnedNote={exerciseNotes[detailExercise.id] ?? ''}
          onSaveNote={(txt) => savePinnedNote(detailExercise.id, txt)}
          onAddExercise={
            showLibraryFor !== 'none'
              ? () => {
                  handleAddFromLibrary([detailExercise])
                  setDetailExercise(null)
                }
              : undefined
          }
          onClose={() => setDetailExercise(null)}
        />
      )}

      {/* Floating Minimized Active Workout Dock */}
      {draft && !showActive && (
        <div
          role="region"
          aria-label="Workout in progress"
          className="fixed inset-x-0 bottom-[calc(5.4rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md px-3"
        >
          <div className="flex items-center gap-2.5 rounded-2xl border border-zinc-800/90 bg-[#141519]/95 px-2.5 py-2 shadow-2xl backdrop-blur-md">
            <button
              type="button"
              aria-label="Expand active workout"
              onClick={() => setShowActive(true)}
              className="grid size-9 shrink-0 place-items-center rounded-xl text-zinc-300 hover:bg-zinc-800 hover:text-white"
            >
              <ChevronUp size={20} />
            </button>
            <button
              type="button"
              onClick={() => setShowActive(true)}
              className="min-w-0 flex-1 text-center"
            >
              <p className="flex items-center justify-center gap-1.5 text-sm font-bold text-white tabular-nums">
                <span className="inline-block size-2 animate-pulse rounded-full bg-emerald-400" />
                <span>Workout {formatClockTimer(dockElapsedSec)}</span>
              </p>
              <p className="truncate text-xs text-zinc-400">
                {draft.exercises.length === 0
                  ? 'No exercise'
                  : `${draft.exercises.length} ${draft.exercises.length === 1 ? 'exercise' : 'exercises'} · ${draft.name}`}
              </p>
            </button>
            <button
              type="button"
              aria-label="Discard active workout"
              onClick={() => setConfirmDiscardDock(true)}
              className="grid size-9 shrink-0 place-items-center rounded-xl text-rose-400 hover:bg-rose-500/15"
            >
              <Trash2 size={18} />
            </button>
          </div>
        </div>
      )}

      {/* Workout-in-progress Guard Modal */}
      {pendingStart && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Workout in progress"
          className="fixed inset-0 z-60 grid place-items-center bg-black/75 p-4"
          onClick={() => setPendingStart(null)}
        >
          <div
            className="w-full max-w-xs space-y-4 rounded-2xl border border-zinc-800 bg-[#141519] p-5 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-white">You have a workout in progress</h3>
              <p className="text-xs text-zinc-400">
                If you start a new workout, your old workout will be permanently deleted.
              </p>
            </div>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setPendingStart(null)
                  setShowActive(true)
                }}
                className="min-h-11 w-full rounded-xl bg-[#2b7fff] text-sm font-semibold text-white"
              >
                Resume workout in progress
              </button>
              <button
                type="button"
                onClick={() => executeStart(pendingStart)}
                className="min-h-11 w-full rounded-xl bg-[#1f2027] text-sm font-semibold text-rose-400 hover:bg-zinc-800"
              >
                Start new workout
              </button>
              <button
                type="button"
                onClick={() => setPendingStart(null)}
                className="min-h-11 w-full rounded-xl bg-[#1f2027] text-sm font-semibold text-zinc-200 hover:bg-zinc-800"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Discard from Minimized Dock */}
      {confirmDiscardDock && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Discard workout"
          className="fixed inset-0 z-60 grid place-items-center bg-black/75 p-4"
          onClick={() => setConfirmDiscardDock(false)}
        >
          <div
            className="w-full max-w-xs space-y-4 rounded-2xl border border-zinc-800 bg-[#141519] p-5 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-white">Discard workout?</h3>
            <p className="text-xs text-zinc-400">Any sets logged in this session will be deleted.</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscardDock(false)}
                className="min-h-10 rounded-xl bg-[#1f2027] text-sm font-semibold text-white"
              >
                Keep
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscardDock(false)
                  setDraft(null)
                }}
                className="min-h-10 rounded-xl bg-rose-500 text-sm font-semibold text-white"
              >
                Discard
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <p role="status" className="fixed inset-x-0 bottom-24 z-50 mx-auto w-fit rounded-full bg-zinc-100 px-4 py-2 text-xs font-semibold text-black">
          ✓ {toast}
        </p>
      )}
    </div>
  )
}
