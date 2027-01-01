import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowRight,
  BarChart3,
  Calculator,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Compass,
  Copy,
  Dumbbell,
  HeartPulse,
  Play,
  Plus,
  Ruler,
  Share2,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { db } from '../lib/db.ts'
import { buildSessionSummaryInsights } from '../lib/workoutSummaryInsights.ts'
import type { Profile } from '../lib/goals.ts'
import {
  MUSCLE_META,
  findExercise,
  generatePersonalizedRoutines,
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
  applySafetyToRoutine,
  buildWorkoutSafetyRules,
  getScienceLiftingGuide,
  loadHealthProfile,
  type HealthProfile,
} from '../lib/healthProfile.ts'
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
import {
  analyzeRoutineQuality,
  buildSmartRecoveredSession,
  computeMuscleRecovery,
  duplicateRoutine,
} from '../lib/smartCoach.ts'
import { ActiveWorkout } from '../components/ActiveWorkout.tsx'
import { WorkoutSummaryModal } from '../components/ActiveWorkoutSheets.tsx'
import { BodyMeasurementsSheet } from '../components/BodyMeasurementsSheet.tsx'
import { ExerciseDetail } from '../components/ExerciseDetail.tsx'
import { ExerciseLibrary } from '../components/ExerciseLibrary.tsx'
import { ExploreHub } from '../components/ExploreHub.tsx'
import { HealthScreeningModal } from '../components/HealthScreeningModal.tsx'
import { ProAnalyticsSheet } from '../components/ProAnalyticsSheet.tsx'
import { SharePosterModal } from '../components/SharePosterModal.tsx'
import { WarmupPlateCalculator } from '../components/WarmupPlateCalculator.tsx'
import { WorkoutWizard } from '../components/WorkoutWizard.tsx'

const nowMs = () => Date.now()

export function Workout({ profile }: { profile: Profile }) {
  const routinesRaw = useLiveQuery(async () => (await db.workoutRoutines.toArray()).sort((a, b) => b.updatedAt - a.updatedAt), [])
  const sessionsRaw = useLiveQuery(async () => (await db.workoutSessions.toArray()).sort((a, b) => b.startedAt - a.startedAt), [])
  const customExercisesRaw = useLiveQuery(() => db.customExercises.toArray(), [])
  const routines = useMemo(() => routinesRaw ?? [], [routinesRaw])
  const sessions = useMemo(() => sessionsRaw ?? [], [sessionsRaw])
  const customExercises = useMemo(() => customExercisesRaw ?? [], [customExercisesRaw])
  const noteRows = useLiveQuery(() => db.exerciseNotes.toArray(), [])
  const latestWeightKg = useLiveQuery(async () => (await db.weights.orderBy('date').last())?.kg ?? null, [])

  const exerciseNotes = useMemo(
    () => Object.fromEntries((noteRows ?? []).map((n) => [n.exerciseId, n.text])),
    [noteRows],
  )

  const [unit, setUnit] = useState<WeightUnitPref>(getWorkoutWeightUnit)
  const [program, setProgram] = useState<WorkoutProgram | null>(loadWorkoutProgram)
  const [healthProfile, setHealthProfile] = useState<HealthProfile>(loadHealthProfile)
  const [showScreening, setShowScreening] = useState(() => loadHealthProfile().workout.completedAt === null)
  const [draft, setDraft] = useState<ActiveWorkoutDraft | null>(loadActiveWorkoutDraft)
  const [showActive, setShowActive] = useState(false)
  const [showWizard, setShowWizard] = useState(false)
  const [showExplore, setShowExplore] = useState(false)
  const [showAnalytics, setShowAnalytics] = useState(false)
  const [showMeasurements, setShowMeasurements] = useState(false)
  const [showPlateCalc, setShowPlateCalc] = useState(false)
  const [folderFilter, setFolderFilter] = useState<string>('All')
  const [showLibraryFor, setShowLibraryFor] = useState<'none' | 'active' | 'routine'>('none')
  const [editingRoutine, setEditingRoutine] = useState<WorkoutRoutine | null>(null)
  const [detailExercise, setDetailExercise] = useState<ExerciseDef | null>(null)
  const [pendingStart, setPendingStart] = useState<{ type: 'empty' } | { type: 'routine'; routine: WorkoutRoutine } | null>(null)
  const [confirmDiscardDock, setConfirmDiscardDock] = useState(false)
  const [selectedSession, setSelectedSession] = useState<WorkoutSession | null>(null)
  const [posterSession, setPosterSession] = useState<WorkoutSession | null>(null)
  const [showAllSessions, setShowAllSessions] = useState(false)
  const [undoRoutine, setUndoRoutine] = useState<WorkoutRoutine | null>(null)
  const [undoSession, setUndoSession] = useState<WorkoutSession | null>(null)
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

  useEffect(() => {
    if (!undoRoutine) return
    const id = window.setTimeout(() => setUndoRoutine(null), 5000)
    return () => window.clearTimeout(id)
  }, [undoRoutine])

  useEffect(() => {
    if (!undoSession) return
    const id = window.setTimeout(() => setUndoSession(null), 5000)
    return () => window.clearTimeout(id)
  }, [undoSession])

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

  async function saveCatalogRoutine(routine: WorkoutRoutine) {
    const adapted = applySafetyToRoutine(routine, healthProfile.workout, program?.equipment)
    const wasAdapted = adapted.subtitle !== routine.subtitle || adapted.exercises.length !== routine.exercises.length
      || adapted.exercises.some((ex, i) => ex.exerciseId !== routine.exercises[i]?.exerciseId)
    await db.workoutRoutines.put(adapted)
    setToast(wasAdapted ? `Saved ${adapted.name} (safety-adapted)` : `Saved ${adapted.name}`)
  }

  async function saveCatalogProgram(nextRoutines: WorkoutRoutine[], title: string) {
    const adapted = nextRoutines.map((r) => applySafetyToRoutine(r, healthProfile.workout, program?.equipment))
    const anyAdapted = adapted.some((r, ri) => {
      const orig = nextRoutines[ri]!
      return r.subtitle !== orig.subtitle || r.exercises.length !== orig.exercises.length
        || r.exercises.some((ex, i) => ex.exerciseId !== orig.exercises[i]?.exerciseId)
    })
    await db.workoutRoutines.bulkPut(adapted)
    setShowExplore(false)
    setToast(anyAdapted ? `Added ${title} (${adapted.length} safety-adapted)` : `Added ${title} (${adapted.length} routines)`)
  }

  function startSmartCoachSession() {
    const recovery = computeMuscleRecovery(sessions, customExercises)
    const built = buildSmartRecoveredSession(recovery, program?.equipment ?? null, customExercises)
    const adapted = applySafetyToRoutine(
      {
        id: 'smart_temp',
        name: built.name,
        subtitle: built.subtitle,
        exercises: built.exercises,
        source: 'user',
        createdAt: nowMs(),
        updatedAt: nowMs(),
      },
      healthProfile.workout,
      program?.equipment,
    )
    const now = nowMs()
    setTickNow(now)
    setDraft({
      name: adapted.name,
      startedAt: now,
      exercises: adapted.exercises,
    })
    setShowAnalytics(false)
    setShowActive(true)
    setToast(`${adapted.name} ready`)
  }

  async function handleScreeningSaved(saved: HealthProfile, rebuildRoutines?: boolean) {
    setHealthProfile(saved)
    setShowScreening(false)
    if (rebuildRoutines && program) {
      const rebuilt = generatePersonalizedRoutines(program).map((r) =>
        applySafetyToRoutine(r, saved.workout, program.equipment),
      )
      await db.transaction('rw', db.workoutRoutines, async () => {
        const oldProgram = await db.workoutRoutines.where('source').equals('program').toArray()
        if (oldProgram.length > 0) await db.workoutRoutines.bulkDelete(oldProgram.map((r) => r.id))
        await db.workoutRoutines.bulkPut(rebuilt)
      })
      setToast(`Safety profile saved · ${rebuilt.length} routines adapted`)
    } else {
      setToast('Workout safety profile saved')
    }
  }

  async function handleDuplicateRoutine(r: WorkoutRoutine) {
    try {
      const copy = duplicateRoutine(r)
      await db.workoutRoutines.put(copy)
      setToast(`Duplicated ${r.name}`)
    } catch {
      setToast('Could not save routine — storage may be full')
    }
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
    try {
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
    } catch {
      setToast('Could not save program — storage may be full')
    }
    setShowWizard(false)
  }

  async function saveCustomExercise(ex: ExerciseDef) {
    try {
      await db.customExercises.put(ex)
      setToast(`Created ${ex.name}`)
    } catch {
      setToast('Could not save exercise — storage may be full')
    }
  }

  async function savePinnedNote(exerciseId: string, text: string) {
    try {
      if (!text) await db.exerciseNotes.delete(exerciseId)
      else await db.exerciseNotes.put({ exerciseId, text, updatedAt: Date.now() })
    } catch {
      setToast('Could not save note — storage may be full')
    }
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
    try {
      await db.workoutSessions.add(session)
    } catch {
      setToast('Could not save workout — storage may be full')
    }
  }

  function routineMuscleSummary(r: WorkoutRoutine): string {
    const labels = [...new Set(r.exercises.map((e) => {
      const def = findExercise(e.exerciseId, customExercises)
      return def ? MUSCLE_META[def.primaryMuscle].label : ''
    }).filter(Boolean))]
    return labels.slice(0, 3).join(', ')
  }

  const recovery = useMemo(
    () => computeMuscleRecovery(sessions, customExercises),
    [sessions, customExercises],
  )
  const readyCount = recovery.filter((r) => r.status === 'ready').length
  const suggestedSmart = useMemo(
    () => buildSmartRecoveredSession(recovery, program?.equipment ?? null, customExercises),
    [recovery, program?.equipment, customExercises],
  )
  const safetyRules = useMemo(
    () => buildWorkoutSafetyRules(healthProfile.workout),
    [healthProfile.workout],
  )
  const sciencePrinciples = useMemo(
    () => getScienceLiftingGuide(program, healthProfile.workout),
    [program, healthProfile.workout],
  )
  const activeFlagCount =
    (healthProfile.workout.hasDisability ? healthProfile.workout.disabilities.length : 0) +
    (healthProfile.workout.hasHealthIssue ? healthProfile.workout.injuries.length : 0)
  const routineFolders = useMemo(
    () => ['All', ...new Set(routines.map((r) => r.folder).filter((f): f is string => Boolean(f)))],
    [routines],
  )
  const visibleRoutines = useMemo(
    () => (folderFilter === 'All' ? routines : routines.filter((r) => r.folder === folderFilter)),
    [routines, folderFilter],
  )

  const totalWorkouts = sessions.length
  const totalVolumeAllTime = sessions.reduce((s, w) => s + w.totalVolumeKg, 0)

  const dockElapsedSec = draft ? Math.max(0, Math.floor((tickNow - draft.startedAt) / 1000)) : 0

  return (
    <div className={`space-y-4 ${draft && !showActive ? 'pb-24' : ''}`}>
      {/* Header */}
      <header className="flex items-center justify-between px-0.5 pt-1">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Workout</h1>
          {totalWorkouts > 0 && (
            <p className="text-xs text-zinc-400 tabular-nums">
              {totalWorkouts} session{totalWorkouts === 1 ? '' : 's'} · {formatVolume(totalVolumeAllTime, unit)}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowWizard(true)}
          className="surface-raised icon-spring flex min-h-9 items-center gap-1.5 rounded-xl border border-line px-3 text-xs font-semibold text-zinc-200 hover:border-zinc-500"
        >
          <Sparkles size={13} /> {program ? 'Program' : 'Setup'}
        </button>
      </header>

      {/* Primary CTA: Smart Coach Readiness */}
      <button
        type="button"
        onClick={startSmartCoachSession}
        className="card hero-card icon-spring group flex w-full flex-col gap-2.5 !p-4 text-left hover:border-zinc-600"
      >
        <div className="flex w-full items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-zinc-400">
              Smart Coach · {readyCount}/{recovery.length} fresh
            </p>
            <p className="mt-0.5 truncate text-lg font-semibold tracking-tight text-white">{suggestedSmart.name}</p>
            <p className="truncate text-xs text-zinc-400">{suggestedSmart.subtitle}</p>
          </div>
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)] transition-transform duration-200 group-hover:scale-105">
            <Play size={15} fill="currentColor" className="translate-x-0.5" />
          </span>
        </div>
        <div className="flex items-center gap-2.5" aria-hidden="true">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-raised">
            <div
              className="h-full rounded-full bg-[var(--color-cta-bg)] transition-[width] duration-500"
              style={{ width: `${recovery.length ? Math.round((readyCount / recovery.length) * 100) : 100}%` }}
            />
          </div>
          <span className="text-[11px] font-medium text-zinc-400 tabular-nums">
            {recovery.length ? Math.round((readyCount / recovery.length) * 100) : 100}% ready
          </span>
        </div>
      </button>

      {/* Quiet secondary action: Empty Freestyle Session */}
      <button
        type="button"
        onClick={startEmptyWorkout}
        className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-line bg-card px-3.5 text-left transition-colors hover:border-zinc-600"
      >
        <Plus size={17} className="shrink-0 text-zinc-300" />
        <span className="flex-1 text-sm font-semibold text-white">Start Empty Workout</span>
        <ChevronRight size={16} className="shrink-0 text-zinc-500" />
      </button>

      {/* Compact Tools Rail */}
      <section className="grid grid-cols-4 gap-2" aria-label="Workout tools">
        {[
          { label: 'Explore', Icon: Compass, tone: 'text-zinc-200', onClick: () => setShowExplore(true) },
          { label: 'Analytics', Icon: BarChart3, tone: 'text-zinc-200', onClick: () => setShowAnalytics(true) },
          { label: 'Measure', Icon: Ruler, tone: 'text-zinc-200', onClick: () => setShowMeasurements(true) },
          { label: 'Plates', Icon: Calculator, tone: 'text-amber-300', onClick: () => setShowPlateCalc(true) },
        ].map(({ label, Icon, tone, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={onClick}
            className="icon-spring flex flex-col items-center justify-center gap-1 rounded-2xl border border-line bg-card/65 py-2.5 text-center hover:border-zinc-600"
          >
            <Icon size={17} className={tone} />
            <span className="text-[11px] font-medium text-zinc-200">{label}</span>
          </button>
        ))}
      </section>

      {/* Safety Profile & Science-Based Lifting Guide */}
      <details className="rounded-2xl border border-line bg-card/65">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left">
          {safetyRules.medicalClearanceRequired
            ? <ShieldAlert size={15} className="shrink-0 text-amber-400" />
            : <HeartPulse size={15} className="shrink-0 text-zinc-300" />}
          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-zinc-200">
            Safety &amp; science guide
            <span className="ml-1.5 font-normal text-zinc-400">
              {safetyRules.medicalClearanceRequired
                ? '· Clearance advised'
                : activeFlagCount > 0
                  ? `· ${activeFlagCount} active`
                  : healthProfile.workout.activities.length > 0
                    ? `· ${healthProfile.workout.activities.length} sport${healthProfile.workout.activities.length === 1 ? '' : 's'}`
                    : ''}
            </span>
          </span>
          <ChevronDown size={15} className="summary-chevron shrink-0 text-zinc-500" />
        </summary>
        <div className="space-y-3 border-t border-line px-3.5 pt-3 pb-3.5 text-xs">
          {safetyRules.medicalClearanceRequired && (
            <p className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 leading-relaxed text-amber-200">
              One or more flagged conditions warrant clearance from a doctor or physiotherapist before pushing intensity.
            </p>
          )}
          <div className="space-y-1.5">
            {safetyRules.scienceNotes.map((n, i) => (
              <p key={i} className="leading-relaxed text-zinc-300">• {n}</p>
            ))}
          </div>
          <div className="space-y-2 border-t border-line pt-2.5">
            <p className="font-semibold text-zinc-200">Science-based lifting rules</p>
            {sciencePrinciples.map((p) => (
              <div key={p.title}>
                <p className="font-semibold text-white">{p.title}</p>
                <p className="mt-0.5 leading-relaxed text-zinc-400">{p.detail}</p>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowScreening(true)}
            className="btn btn-ghost w-full !min-h-9 text-xs"
          >
            Edit health &amp; sports screening
          </button>
        </div>
      </details>

      {/* Routines */}
      <section className="space-y-2.5 pt-1">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-sm font-bold text-zinc-200">
            Routines {routines.length > 0 ? <span className="font-normal text-zinc-500">({visibleRoutines.length})</span> : ''}
          </h2>
          <button
            type="button"
            onClick={openNewRoutine}
            className="icon-spring flex min-h-8 items-center gap-1 text-xs font-semibold text-zinc-200 hover:text-white"
          >
            <Plus size={14} /> New
          </button>
        </div>

        {routineFolders.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {routineFolders.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFolderFilter(f)}
                className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                  folderFilter === f ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'bg-raised text-zinc-400'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        )}

        {routines.length === 0 ? (
          <button
            type="button"
            onClick={() => setShowWizard(true)}
            className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-line bg-raised px-4 text-left transition-colors hover:border-zinc-500"
          >
            <span className="text-sm font-semibold text-white">Build your guided program</span>
            <ArrowRight size={17} className="text-zinc-300" />
          </button>
        ) : (
          <div className="space-y-2">
            {visibleRoutines.map((r) => {
              const quality = analyzeRoutineQuality(r.exercises, customExercises)
              return (
                <div key={r.id} className="card space-y-2.5 !p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-bold text-white">{r.name}</p>
                        {r.exercises.length > 0 && (
                          <span
                            title={quality.insights[0]?.text ?? ''}
                            className={`shrink-0 text-[11px] font-bold ${
                              quality.grade === 'S' || quality.grade === 'A'
                                ? 'text-zinc-200'
                                : 'text-amber-300'
                            }`}
                          >
                            {quality.grade} · {quality.score}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-zinc-400">
                        {r.subtitle || routineMuscleSummary(r) || `${r.exercises.length} exercises`}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        aria-label={`Duplicate ${r.name}`}
                        onClick={() => void handleDuplicateRoutine(r)}
                        className="icon-spring grid size-9 place-items-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
                      >
                        <Copy size={15} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Edit ${r.name}`}
                        onClick={() => setEditingRoutine(r)}
                        className="icon-spring grid size-9 place-items-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
                      >
                        <ChevronRight size={17} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${r.name}`}
                        onClick={() => {
                          void db.workoutRoutines.delete(r.id).then(() => {
                            setUndoRoutine(r)
                          })
                        }}
                        className="icon-spring grid size-9 place-items-center rounded-lg text-zinc-500 hover:bg-rose-500/15 hover:text-rose-400"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => startRoutine(r)}
                    className="btn btn-primary w-full !min-h-10 text-xs"
                  >
                    <Play size={13} fill="currentColor" /> Start
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Recent Workouts History */}
      <section className="space-y-2 pt-1">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-sm font-bold text-zinc-200">Recent Workouts</h3>
          {totalWorkouts > 0 && (
            <span className="text-xs text-zinc-500 tabular-nums">{totalWorkouts} total</span>
          )}
        </div>
        {sessions.length === 0 ? (
          <div className="rounded-2xl border border-line bg-card/60 px-4 py-6 text-center">
            <Dumbbell size={20} className="mx-auto mb-2 text-zinc-500" />
            <p className="text-xs text-zinc-400">No workouts logged yet.</p>
          </div>
        ) : (
          <div className="card divide-y divide-line !p-0 overflow-hidden">
            {(showAllSessions ? sessions : sessions.slice(0, 8)).map((ws) => (
              <div key={ws.id} className="flex items-center gap-2 px-3.5 py-3">
                <button
                  type="button"
                  onClick={() => setSelectedSession(ws)}
                  className="min-w-0 flex-1 text-left transition-opacity hover:opacity-85"
                >
                  <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-white">
                    <span className="truncate">{ws.name}</span>
                    {(ws.prCount ?? 0) > 0 && (
                      <span className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                        ★ {ws.prCount} PR
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-400 tabular-nums">
                    {new Date(ws.startedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · {formatWorkoutDuration(ws.durationSec)} · {formatVolume(ws.totalVolumeKg, unit)} · {ws.completedSets} sets
                  </p>
                </button>
                <button
                  type="button"
                  aria-label={`Share ${ws.name} poster`}
                  onClick={() => setPosterSession(ws)}
                  className="icon-spring grid size-9 shrink-0 place-items-center rounded-lg text-zinc-400 hover:text-white"
                >
                  <Share2 size={15} />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${ws.name}`}
                  onClick={() => {
                    void db.workoutSessions.delete(ws.id).then(() => {
                      setUndoSession(ws)
                    })
                  }}
                  className="icon-spring grid size-9 shrink-0 place-items-center rounded-lg text-zinc-500 hover:text-rose-400"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
            {sessions.length > 8 && (
              <button
                type="button"
                onClick={() => setShowAllSessions((v) => !v)}
                className="flex min-h-11 w-full items-center justify-center text-xs font-semibold text-zinc-300 hover:bg-raised hover:text-white"
              >
                {showAllSessions ? 'Show fewer' : `View all ${sessions.length} workouts`}
              </button>
            )}
          </div>
        )}
      </section>

      {/* Explore Programs & Categorized Routines Hub */}
      {showExplore && (
        <ExploreHub
          customExercises={customExercises}
          gender={gender}
          workoutScreening={healthProfile.workout}
          onSaveRoutine={saveCatalogRoutine}
          onSaveProgram={saveCatalogProgram}
          onOpenSmartCoach={() => {
            setShowExplore(false)
            setShowWizard(true)
          }}
          onOpenExerciseDetail={setDetailExercise}
          onClose={() => setShowExplore(false)}
        />
      )}

      {/* Advanced Analytics, Recovery Map & CSV Export */}
      {showAnalytics && (
        <ProAnalyticsSheet
          sessions={sessions}
          customExercises={customExercises}
          unit={unit}
          bodyWeightKg={resolvedBodyWeightKg}
          gender={gender}
          onChangeGender={handleChangeGender}
          onStartSmartSession={startSmartCoachSession}
          onClose={() => setShowAnalytics(false)}
        />
      )}

      {/* 16-Site Body Measurements Tracker */}
      {showMeasurements && (
        <BodyMeasurementsSheet
          weightUnit={unit}
          onClose={() => setShowMeasurements(false)}
        />
      )}

      {/* Standalone Warm-up & Plate Calculator */}
      {showPlateCalc && (
        <WarmupPlateCalculator
          unit={unit}
          onClose={() => setShowPlateCalc(false)}
        />
      )}

      {/* Routine Builder / Editor */}
      {editingRoutine && (
        <div role="dialog" aria-modal="true" aria-label="Edit routine" className="fixed inset-0 z-50 flex flex-col bg-black text-white">
          <header className="mx-auto flex w-full max-w-md items-center justify-between border-b border-line px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
            <button type="button" onClick={() => setEditingRoutine(null)} className="text-sm font-medium text-zinc-400">Cancel</button>
            <h2 className="text-base font-bold">Routine</h2>
            <button type="button" onClick={() => void saveRoutine(editingRoutine)} className="text-sm font-semibold text-white">Save</button>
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
                    <div key={we.id} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3">
                      <button type="button" onClick={() => setDetailExercise(def)} className="min-w-0 flex-1 text-left">
                        <p className="truncate text-sm font-bold text-white">{def.name}</p>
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
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-cta-bg)] text-sm font-semibold text-[var(--color-cta-fg)]"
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

      {/* First-time / Edit Workout Health & Sports Screening */}
      {showScreening && (
        <HealthScreeningModal
          mode="workout"
          profile={profile}
          onClose={() => setShowScreening(false)}
          onSaved={(saved, rebuild) => void handleScreeningSaved(saved, rebuild)}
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
          workoutScreening={healthProfile.workout}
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
          className="fixed inset-x-0 bottom-[calc(5.8rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md px-3"
        >
          <div className="glass-modal toast-in flex items-center gap-2.5 rounded-2xl border border-line bg-card/92 px-2.5 py-2 shadow-2xl ">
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
                <span className="inline-block size-2 rounded-full bg-white" />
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
            className="w-full max-w-xs space-y-4 rounded-2xl border border-line bg-card p-5 text-center shadow-2xl"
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
                className="min-h-11 w-full rounded-xl bg-[var(--color-cta-bg)] text-sm font-semibold text-[var(--color-cta-fg)]"
              >
                Resume workout in progress
              </button>
              <button
                type="button"
                onClick={() => executeStart(pendingStart)}
                className="min-h-11 w-full rounded-xl bg-raised text-sm font-semibold text-rose-400 hover:bg-zinc-800"
              >
                Start new workout
              </button>
              <button
                type="button"
                onClick={() => setPendingStart(null)}
                className="min-h-11 w-full rounded-xl bg-raised text-sm font-semibold text-zinc-200 hover:bg-zinc-800"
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
            className="w-full max-w-xs space-y-4 rounded-2xl border border-line bg-card p-5 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-white">Discard workout?</h3>
            <p className="text-xs text-zinc-400">Any sets logged in this session will be deleted.</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscardDock(false)}
                className="min-h-10 rounded-xl bg-raised text-sm font-semibold text-white"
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

      {selectedSession && (
        <WorkoutSummaryModal
          summary={selectedSession}
          sessions={sessions}
          customExercises={customExercises}
          unit={unit}
          gender={gender}
          bodyWeightKg={resolvedBodyWeightKg}
          doneLabel="Close"
          onRepeat={() => {
            const freshDraft: ActiveWorkoutDraft = {
              name: selectedSession.name,
              routineId: selectedSession.routineId,
              startedAt: Date.now(),
              totalRestSec: 0,
              exercises: selectedSession.exercises.map((ex) => ({
                ...ex,
                id: makeId('wex'),
                sets: ex.sets.map((s) => ({
                  ...s,
                  id: makeId('set'),
                  completed: false,
                  skipped: false,
                  completedAt: undefined,
                })),
              })),
            }
            setSelectedSession(null)
            setDraft(freshDraft)
            setShowActive(true)
          }}
          onSaveAsRoutine={() => {
            const newRoutine: WorkoutRoutine = {
              id: makeId('rt'),
              name: selectedSession.name,
              exercises: selectedSession.exercises.map((ex) => ({
                ...ex,
                id: makeId('wex'),
                sets: ex.sets.map((s) => ({
                  ...s,
                  id: makeId('set'),
                  completed: false,
                  skipped: false,
                  completedAt: undefined,
                })),
              })),
              source: 'user',
              createdAt: nowMs(),
              updatedAt: nowMs(),
            }
            void db.workoutRoutines.put(newRoutine).then(() => {
              setSelectedSession(null)
              setToast('Saved as routine')
            })
          }}
          onDone={() => setSelectedSession(null)}
        />
      )}

      {posterSession && (() => {
        const muscles = [...new Set(posterSession.exercises.map((e) => {
          const def = findExercise(e.exerciseId, customExercises)
          return def ? MUSCLE_META[def.primaryMuscle].label : ''
        }).filter(Boolean))]
        const insights = buildSessionSummaryInsights(posterSession, sessions, customExercises, unit, resolvedBodyWeightKg)
        return (
          <SharePosterModal
            session={posterSession}
            unit={unit}
            muscles={muscles}
            insights={insights}
            onClose={() => setPosterSession(null)}
          />
        )
      })()}

      {undoRoutine && (
        <div role="status" className="fixed inset-x-0 bottom-24 z-50 mx-auto flex w-fit items-center gap-3 rounded-full border border-line bg-zinc-900 px-4 py-2 text-xs font-medium text-white shadow-xl">
          <span>Deleted “{undoRoutine.name}”</span>
          <button
            type="button"
            onClick={() => {
              const r = undoRoutine
              setUndoRoutine(null)
              void db.workoutRoutines.put(r)
            }}
            className="font-bold text-amber-300 hover:underline"
          >
            Undo
          </button>
        </div>
      )}

      {undoSession && (
        <div role="status" className="fixed inset-x-0 bottom-24 z-50 mx-auto flex w-fit items-center gap-3 rounded-full border border-line bg-zinc-900 px-4 py-2 text-xs font-medium text-white shadow-xl">
          <span>Deleted “{undoSession.name}”</span>
          <button
            type="button"
            onClick={() => {
              const s = undoSession
              setUndoSession(null)
              void db.workoutSessions.put(s)
            }}
            className="font-bold text-amber-300 hover:underline"
          >
            Undo
          </button>
        </div>
      )}

      {toast && !undoRoutine && !undoSession && (
        <p role="status" className="fixed inset-x-0 bottom-24 z-50 mx-auto flex w-fit items-center gap-1.5 rounded-full bg-zinc-100 px-4 py-2 text-xs font-semibold text-black shadow-lg">
          <Check size={14} strokeWidth={3} className="text-zinc-900" /> {toast}
        </p>
      )}
    </div>
  )
}
