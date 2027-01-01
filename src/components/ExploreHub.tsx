import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Home,
  Luggage,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import { EquipmentGlyph } from './EquipmentGlyph.tsx'
import {
  CATALOG_PROGRAMS,
  ROUTINE_CATEGORIES,
  instantiateCatalogRoutine,
  type CatalogProgram,
  type CatalogRoutineSpec,
  type ProgramEquipment,
  type ProgramGoal,
  type ProgramLevel,
  type RoutineCategory,
  type RoutineCategoryId,
} from '../lib/exploreCatalog.ts'
import { getExerciseCaution, type WorkoutHealthScreening } from '../lib/healthProfile.ts'
import { findExercise, type ExerciseDef, type WorkoutRoutine } from '../lib/workoutData.ts'
import { ExerciseRowThumb } from './ExerciseDemoStage.tsx'
import { useBodyScrollLock, useEscapeKey, useFocusRestore } from './ui.tsx'

const BADGE_TONE_CLS: Record<CatalogProgram['badgeTone'], string> = {
  blue: 'text-zinc-200',
  cyan: 'text-sky-300',
  emerald: 'text-zinc-200',
  violet: 'text-zinc-200',
  amber: 'text-amber-300',
}

function CategoryIcon({ id }: { id: RoutineCategoryId }) {
  const cls = 'size-6 text-zinc-200'
  switch (id) {
    case 'at_home':
      return <Home className={cls} />
    case 'travel':
      return <Luggage className={cls} />
    case 'dumbbells':
      return <EquipmentGlyph id="dumbbell" size={24} className={cls} />
    case 'band':
      return <EquipmentGlyph id="resistance_band" size={24} className={cls} />
    case 'cardio_hiit':
      return <EquipmentGlyph id="treadmill" size={24} className={cls} />
    case 'gym':
      return <EquipmentGlyph id="barbell" size={24} className={cls} />
    case 'bodyweight':
      return <EquipmentGlyph id="bodyweight" size={24} className={cls} />
    case 'suspension':
      return <EquipmentGlyph id="suspension" size={24} className={cls} />
  }
}

function countFlaggedExercises(
  specs: CatalogRoutineSpec[],
  customExercises: ExerciseDef[],
  workoutScreening?: WorkoutHealthScreening,
): number {
  if (!workoutScreening || (!workoutScreening.hasDisability && !workoutScreening.hasHealthIssue)) return 0
  let count = 0
  for (const spec of specs) {
    for (const item of spec.exercises) {
      const def = findExercise(item.id, customExercises)
      if (def && getExerciseCaution(def, workoutScreening)) count += 1
    }
  }
  return count
}

function RoutineExerciseList({
  spec,
  customExercises,
  gender,
  workoutScreening,
  onOpenDetail,
}: {
  spec: CatalogRoutineSpec
  customExercises: ExerciseDef[]
  gender: 'male' | 'female'
  workoutScreening?: WorkoutHealthScreening
  onOpenDetail: (ex: ExerciseDef) => void
}) {
  return (
    <div className="divide-y divide-line">
      {spec.exercises.map((item, idx) => {
        const def = findExercise(item.id, customExercises)
        if (!def) return null
        const isSuperset = item.supersetGroup !== undefined
        const caution = workoutScreening ? getExerciseCaution(def, workoutScreening) : null
        return (
          <button
            key={`${item.id}-${idx}`}
            type="button"
            onClick={() => onOpenDetail(def)}
            className="relative flex w-full items-center gap-3 py-2.5 text-left transition-colors hover:bg-raised/50"
          >
            {isSuperset && (
              <span
                aria-hidden="true"
                className="absolute top-1 bottom-1 left-0 w-1 rounded-full bg-zinc-300"
              />
            )}
            <div className={isSuperset ? 'ml-2.5 shrink-0' : 'shrink-0'}>
              <ExerciseRowThumb exercise={def} size={42} gender={gender} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{def.name}</p>
              <p className="text-xs text-zinc-400 tabular-nums">
                {item.sets} {item.sets === 1 ? 'set' : 'sets'} · {item.reps}
                {item.warmup ? ' · +warm-up' : ''}
                {isSuperset ? ' · Superset' : ''}
              </p>
              {caution && (
                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-amber-300">
                  <AlertTriangle size={11} className="shrink-0" aria-hidden="true" />
                  <span className="truncate">{caution}</span>
                </p>
              )}
            </div>
          </button>
        )
      })}
    </div>
  )
}

export function ExploreHub({
  customExercises,
  gender,
  workoutScreening,
  onSaveRoutine,
  onSaveProgram,
  onOpenSmartCoach,
  onOpenExerciseDetail,
  onClose,
}: {
  customExercises: ExerciseDef[]
  gender: 'male' | 'female'
  workoutScreening?: WorkoutHealthScreening
  onSaveRoutine: (routine: WorkoutRoutine) => Promise<void>
  onSaveProgram: (routines: WorkoutRoutine[], programTitle: string) => Promise<void>
  onOpenSmartCoach: () => void
  onOpenExerciseDetail: (ex: ExerciseDef) => void
  onClose: () => void
}) {
  const [levelFilter, setLevelFilter] = useState<'All' | ProgramLevel>('All')
  const [goalFilter, setGoalFilter] = useState<'All' | ProgramGoal>('All')
  const [eqFilter, setEqFilter] = useState<'All' | ProgramEquipment>('All')
  const [showAllPrograms, setShowAllPrograms] = useState(false)
  const [activeProgram, setActiveProgram] = useState<CatalogProgram | null>(null)
  const [activeCategory, setActiveCategory] = useState<RoutineCategory | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  useBodyScrollLock()
  useFocusRestore()
  useEscapeKey(() => {
    if (activeProgram) setActiveProgram(null)
    else if (activeCategory) setActiveCategory(null)
    else onClose()
  })

  const filteredPrograms = useMemo(() => {
    return CATALOG_PROGRAMS.filter((p) => {
      if (levelFilter !== 'All' && p.level !== levelFilter) return false
      if (goalFilter !== 'All' && p.goal !== goalFilter) return false
      if (eqFilter !== 'All' && p.equipment !== eqFilter) return false
      return true
    })
  }, [levelFilter, goalFilter, eqFilter])

  const visiblePrograms = showAllPrograms ? filteredPrograms : filteredPrograms.slice(0, 6)

  async function handleSaveProg(prog: CatalogProgram) {
    setSavingId(prog.id)
    try {
      const built = prog.routines.map((r) => instantiateCatalogRoutine(r, prog.title, 'template'))
      await onSaveProgram(built, prog.title)
      setActiveProgram(null)
    } finally {
      setSavingId(null)
    }
  }

  async function handleSaveSingle(spec: CatalogRoutineSpec, folder: string) {
    setSavingId(spec.name)
    try {
      await onSaveRoutine(instantiateCatalogRoutine(spec, folder, 'template'))
    } finally {
      setSavingId(null)
    }
  }

  if (activeCategory) {
    const flaggedInCat = countFlaggedExercises(activeCategory.routines, customExercises, workoutScreening)
    return (
      <div role="dialog" aria-modal="true" aria-label={activeCategory.label} className="fixed inset-0 z-50 flex flex-col bg-[var(--color-canvas)] text-white">
        <header className="mx-auto flex w-full max-w-md items-center gap-2 border-b border-line px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
          <button
            type="button"
            onClick={() => setActiveCategory(null)}
            aria-label="Back to Explore"
            className="grid size-10 place-items-center rounded-full text-zinc-200 hover:bg-raised"
          >
            <ArrowLeft size={20} />
          </button>
          <h2 className="text-lg font-bold">{activeCategory.label} Routines</h2>
        </header>
        <div className="mx-auto min-h-0 w-full max-w-md flex-1 space-y-4 overflow-y-auto px-4 py-4 pb-20">
          {flaggedInCat > 0 && (
            <p className="flex items-start gap-2 rounded-xl border border-line bg-raised px-3 py-2.5 text-xs text-zinc-200">
              <ShieldCheck size={15} className="mt-0.5 shrink-0 text-white" aria-hidden="true" />
              <span>{flaggedInCat} flagged exercise{flaggedInCat === 1 ? '' : 's'} will automatically be swapped or adjusted for your health profile when saved.</span>
            </p>
          )}
          {activeCategory.routines.map((spec) => (
            <section key={spec.name} className="card space-y-3">
              <div>
                <h3 className="text-base font-bold text-white">{spec.name}</h3>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">{spec.description}</p>
              </div>
              <button
                type="button"
                disabled={savingId === spec.name}
                onClick={() => void handleSaveSingle(spec, activeCategory.label)}
                className="btn btn-primary w-full !min-h-10 text-sm"
              >
                {savingId === spec.name ? 'Saving…' : 'Save Routine'}
              </button>
              <RoutineExerciseList
                spec={spec}
                customExercises={customExercises}
                gender={gender}
                workoutScreening={workoutScreening}
                onOpenDetail={onOpenExerciseDetail}
              />
            </section>
          ))}
        </div>
      </div>
    )
  }

  if (activeProgram) {
    const flaggedInProg = countFlaggedExercises(activeProgram.routines, customExercises, workoutScreening)
    return (
      <div role="dialog" aria-modal="true" aria-label={activeProgram.title} className="fixed inset-0 z-50 flex flex-col bg-[var(--color-canvas)] text-white">
        <header className="mx-auto flex w-full max-w-md items-center gap-2 border-b border-line px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
          <button
            type="button"
            onClick={() => setActiveProgram(null)}
            aria-label="Back to Explore"
            className="grid size-10 place-items-center rounded-full text-zinc-200 hover:bg-raised"
          >
            <ArrowLeft size={20} />
          </button>
          <h2 className="min-w-0 flex-1 truncate text-base font-bold">Program</h2>
        </header>
        <div className="mx-auto min-h-0 w-full max-w-md flex-1 space-y-4 overflow-y-auto px-4 py-4 pb-28">
          <div className="space-y-3">
            <h3 className="text-xl font-bold leading-snug text-white">{activeProgram.title}</h3>
            <p className="text-xs leading-relaxed text-zinc-400">{activeProgram.description}</p>
            <div className="card grid grid-cols-3 gap-2 text-center text-xs">
              <div>
                <p className="text-zinc-500">Level</p>
                <p className="mt-0.5 font-bold text-white">{activeProgram.level}</p>
              </div>
              <div>
                <p className="text-zinc-500">Goal</p>
                <p className="mt-0.5 font-bold text-white">{activeProgram.goal}</p>
              </div>
              <div>
                <p className="text-zinc-500">Gear</p>
                <p className="mt-0.5 font-bold text-white">{activeProgram.equipment}</p>
              </div>
            </div>
            {flaggedInProg > 0 && (
              <p className="flex items-start gap-2 rounded-xl border border-line bg-raised px-3 py-2.5 text-xs text-zinc-200">
                <ShieldCheck size={15} className="mt-0.5 shrink-0 text-white" aria-hidden="true" />
                <span>{flaggedInProg} exercise{flaggedInProg === 1 ? '' : 's'} flagged by your health screening — saving adapts them automatically with safer swaps and rest floors.</span>
              </p>
            )}
          </div>

          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-zinc-400">
              Routines ({activeProgram.routines.length})
            </h4>
            {activeProgram.routines.map((r) => (
              <div key={r.name} className="card space-y-2.5">
                <div>
                  <p className="text-base font-bold text-white">{r.name}</p>
                  <p className="mt-0.5 text-xs text-zinc-400">{r.description}</p>
                </div>
                <RoutineExerciseList
                  spec={r}
                  customExercises={customExercises}
                  gender={gender}
                  workoutScreening={workoutScreening}
                  onOpenDetail={onOpenExerciseDetail}
                />
              </div>
            ))}
          </div>
        </div>
        <div className="fixed inset-x-0 bottom-0 z-10 mx-auto max-w-md border-t border-line bg-card px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            disabled={savingId === activeProgram.id}
            onClick={() => void handleSaveProg(activeProgram)}
            className="btn btn-primary w-full !min-h-12"
          >
            {savingId === activeProgram.id
              ? 'Saving Program…'
              : `Save Program (${activeProgram.routines.length} routines)`}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Explore programs and routines" className="fixed inset-0 z-50 flex flex-col bg-[var(--color-canvas)] text-white">
      <header className="mx-auto flex w-full max-w-md items-center justify-between border-b border-line px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back"
            className="grid size-9 place-items-center rounded-full text-zinc-200 hover:bg-raised"
          >
            <ArrowLeft size={20} />
          </button>
          <h2 className="text-lg font-bold">Explore</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="grid size-9 place-items-center rounded-full text-zinc-400 hover:bg-raised"
        >
          <X size={18} />
        </button>
      </header>

      <div className="mx-auto min-h-0 w-full max-w-md flex-1 space-y-5 overflow-y-auto px-4 py-4 pb-20">
        <section className="space-y-3">
          <h3 className="text-base font-bold text-white">Programs</h3>

          <div className="grid grid-cols-3 gap-2">
            <select
              aria-label="Filter by level"
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value as 'All' | ProgramLevel)}
              className="min-h-10 rounded-xl border border-line bg-card px-2.5 text-xs font-semibold text-white focus:border-[var(--color-cta-bg)] focus:outline-none"
            >
              <option value="All">Level: All</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
            <select
              aria-label="Filter by goal"
              value={goalFilter}
              onChange={(e) => setGoalFilter(e.target.value as 'All' | ProgramGoal)}
              className="min-h-10 rounded-xl border border-line bg-card px-2.5 text-xs font-semibold text-white focus:border-[var(--color-cta-bg)] focus:outline-none"
            >
              <option value="All">Goal: All</option>
              <option value="Gain Muscle">Gain Muscle</option>
              <option value="Build Strength">Build Strength</option>
              <option value="Fat Loss">Fat Loss</option>
            </select>
            <select
              aria-label="Filter by equipment"
              value={eqFilter}
              onChange={(e) => setEqFilter(e.target.value as 'All' | ProgramEquipment)}
              className="min-h-10 rounded-xl border border-line bg-card px-2.5 text-xs font-semibold text-white focus:border-[var(--color-cta-bg)] focus:outline-none"
            >
              <option value="All">Gear: All</option>
              <option value="Gym">Gym</option>
              <option value="Dumbbells">Dumbbells</option>
              <option value="Bodyweight">Bodyweight</option>
            </select>
          </div>

          {filteredPrograms.length === 0 ? (
            <div className="card py-10 text-center text-xs text-zinc-400">
              No programs match those filters.
            </div>
          ) : (
            <div className="space-y-2.5">
              {visiblePrograms.map((prog) => {
                const flagged = countFlaggedExercises(prog.routines, customExercises, workoutScreening)
                return (
                  <button
                    key={prog.id}
                    type="button"
                    onClick={() => setActiveProgram(prog)}
                    className="flex w-full overflow-hidden rounded-2xl border border-line bg-card text-left transition-colors hover:border-zinc-500"
                  >
                    <div className="flex w-28 shrink-0 flex-col items-center justify-center bg-raised px-2 py-3 text-center">
                      <span
                        className={`whitespace-pre-line text-sm font-black italic leading-tight tracking-tight ${BADGE_TONE_CLS[prog.badgeTone]}`}
                      >
                        {prog.badge}
                      </span>
                    </div>
                    <div className="flex min-w-0 flex-1 items-center justify-between gap-2 px-3.5 py-3">
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-sm font-bold leading-snug text-white">{prog.title}</p>
                        <p className="mt-1 text-xs text-zinc-400 tabular-nums">
                          {prog.routines.length} routines · {prog.level}
                          {flagged > 0 ? ' · adapts' : ''}
                        </p>
                      </div>
                      <ChevronRight size={16} className="shrink-0 text-zinc-500" />
                    </div>
                  </button>
                )
              })}

              {filteredPrograms.length > 6 && (
                <button
                  type="button"
                  onClick={() => setShowAllPrograms((v) => !v)}
                  className="btn btn-ghost w-full text-xs"
                >
                  {showAllPrograms
                    ? 'Show fewer programs'
                    : `Show all ${filteredPrograms.length} programs`}
                </button>
              )}
            </div>
          )}
        </section>

        <section>
          <button
            type="button"
            onClick={onOpenSmartCoach}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-card p-4 text-left transition-colors hover:border-zinc-500"
          >
            <div className="min-w-0 space-y-1">
              <p className="flex items-center gap-1.5 text-base font-bold text-white">
                <Sparkles size={16} className="text-white" /> Smart Coach
              </p>
              <p className="text-xs text-zinc-300">
                Science-based plans built from your goal, equipment &amp; recovery — zero AI fees.
              </p>
              <span className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-white">
                Personalize now <ArrowRight size={13} />
              </span>
            </div>
          </button>
        </section>

        <section className="space-y-3">
          <h3 className="text-base font-bold text-white">Routines</h3>
          <div className="grid grid-cols-2 gap-2.5">
            {ROUTINE_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className="flex min-h-20 items-center justify-between gap-2 rounded-2xl border border-line bg-card px-3.5 py-3 text-left transition-colors hover:border-zinc-500"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-white">{cat.label}</p>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    {cat.routines.length} routines
                  </p>
                </div>
                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-raised">
                  <CategoryIcon id={cat.id} />
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
