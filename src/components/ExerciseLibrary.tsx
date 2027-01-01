import { useMemo, useState } from 'react'
import { Check, Info, Search, X } from 'lucide-react'
import {
  EQUIPMENT_FILTER_ORDER,
  EQUIPMENT_META,
  MUSCLE_META,
  getAllExercises,
  makeId,
  type EquipmentId,
  type ExerciseDef,
  type MuscleId,
} from '../lib/workoutData.ts'
import { getExerciseCaution, loadHealthProfile } from '../lib/healthProfile.ts'
import { ExerciseRowThumb } from './ExerciseDemoStage.tsx'
import { EquipmentCircle, MuscleThumb } from './MuscleSvg.tsx'
import { useBodyScrollLock, useEscapeKey, useFocusRestore } from './ui.tsx'

const UPPER_MUSCLES: MuscleId[] = [
  'abdominals', 'biceps', 'chest', 'forearms', 'lats', 'lower_back', 'neck', 'shoulders', 'traps', 'triceps', 'upper_back',
]
const LOWER_MUSCLES: MuscleId[] = ['abductors', 'adductors', 'calves', 'glutes', 'hamstrings', 'quadriceps']
const OTHER_MUSCLES: MuscleId[] = ['cardio', 'full_body', 'other']

export function ExerciseLibrary({
  customExercises,
  onCreateCustom,
  onSelectExerciseDetail,
  onAddExercises,
  onCancel,
  mode = 'multi',
  gender = 'male',
  onChangeGender,
}: {
  customExercises: ExerciseDef[]
  onCreateCustom: (ex: ExerciseDef) => Promise<void>
  onSelectExerciseDetail: (ex: ExerciseDef) => void
  onAddExercises: (exercises: ExerciseDef[]) => void
  onCancel: () => void
  mode?: 'multi' | 'single'
  gender?: 'male' | 'female'
  onChangeGender?: (g: 'male' | 'female') => void
}) {
  const [query, setQuery] = useState('')
  const [selectedEq, setSelectedEq] = useState<Set<EquipmentId>>(new Set())
  const [selectedMuscles, setSelectedMuscles] = useState<Set<MuscleId>>(new Set())
  const [sheet, setSheet] = useState<'none' | 'equipment' | 'muscles' | 'create'>('none')
  const [pickedIds, setPickedIds] = useState<Set<string>>(new Set())
  useBodyScrollLock()
  useFocusRestore()
  useEscapeKey(() => {
    if (sheet !== 'none') setSheet('none')
    else onCancel()
  })

  // Custom exercise form
  const [cName, setCName] = useState('')
  const [cMuscle, setCMuscle] = useState<MuscleId>('chest')
  const [cEq, setCEq] = useState<EquipmentId>('dumbbell')
  const [cTip, setCTip] = useState('')

  const allExercises = useMemo(() => getAllExercises(customExercises), [customExercises])
  const workoutScreening = useMemo(() => loadHealthProfile().workout, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return allExercises.filter((ex) => {
      if (q && !ex.name.toLowerCase().includes(q) && !MUSCLE_META[ex.primaryMuscle].label.toLowerCase().includes(q)) {
        return false
      }
      if (selectedEq.size > 0 && !selectedEq.has(ex.equipment)) return false
      if (selectedMuscles.size > 0 && !selectedMuscles.has(ex.primaryMuscle)) return false
      return true
    })
  }, [allExercises, query, selectedEq, selectedMuscles])

  const popularList = useMemo(() => filtered.filter((e) => e.popular).slice(0, 12), [filtered])
  const sortedAll = useMemo(() => [...filtered].sort((a, b) => a.name.localeCompare(b.name)), [filtered])

  function togglePick(ex: ExerciseDef) {
    if (mode === 'single') {
      onAddExercises([ex])
      return
    }
    const next = new Set(pickedIds)
    if (next.has(ex.id)) next.delete(ex.id)
    else next.add(ex.id)
    setPickedIds(next)
  }

  function toggleEq(id: EquipmentId) {
    const next = new Set(selectedEq)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelectedEq(next)
  }

  function toggleMuscle(id: MuscleId) {
    const next = new Set(selectedMuscles)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelectedMuscles(next)
  }

  async function saveCustom(e: React.FormEvent) {
    e.preventDefault()
    const clean = cName.trim()
    if (!clean) return
    const created: ExerciseDef = {
      id: makeId('custom_ex'),
      name: clean,
      primaryMuscle: cMuscle,
      secondaryMuscles: [],
      equipment: cEq,
      tip: cTip.trim() || 'Log weight and reps consistently to track progression.',
      instructions: ['Perform controlled repetitions through a comfortable full range of motion.'],
      custom: true,
    }
    await onCreateCustom(created)
    setCName('')
    setCTip('')
    setSheet('none')
    setPickedIds((prev) => new Set(prev).add(created.id))
  }

  const renderRow = (ex: ExerciseDef) => {
    const picked = pickedIds.has(ex.id)
    const caution = getExerciseCaution(ex, workoutScreening)
    return (
      <div
        key={ex.id}
        className={`flex min-h-16 items-center gap-3 px-4 py-2 transition-colors ${
          picked ? 'bg-white/10 border-l-4 border-[var(--color-cta-bg)] pl-3' : 'border-l-4 border-transparent'
        }`}
      >
        <button
          type="button"
          onClick={() => togglePick(ex)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <div className="relative shrink-0">
            <ExerciseRowThumb exercise={ex} size={48} gender={gender} />
            {picked && (
              <span className="absolute -right-0.5 -bottom-0.5 grid size-5 place-items-center rounded-full bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)] ring-2 ring-[var(--color-canvas)]">
                <Check size={12} strokeWidth={3} />
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{ex.name}</p>
            <p className="mt-0.5 truncate text-xs text-zinc-400">
              {MUSCLE_META[ex.primaryMuscle].label} · {EQUIPMENT_META[ex.equipment].label}
              {ex.custom ? ' · Custom' : ''}
            </p>
            {caution && (
              <p className="mt-0.5 truncate text-[11px] font-medium text-amber-400">{caution}</p>
            )}
          </div>
        </button>
        <button
          type="button"
          aria-label={`Details for ${ex.name}`}
          onClick={() => onSelectExerciseDetail(ex)}
          className="grid size-10 shrink-0 place-items-center rounded-full text-zinc-400 hover:bg-raised hover:text-white"
        >
          <Info size={18} />
        </button>
      </div>
    )
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Add exercise" className="fixed inset-0 z-50 flex flex-col bg-[var(--color-canvas)] text-white">
      {/* Header */}
      <header className="mx-auto w-full max-w-md border-b border-line px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <div className="flex min-h-10 items-center justify-between">
          <button type="button" onClick={onCancel} className="text-sm font-medium text-zinc-300 hover:text-white">
            Cancel
          </button>
          <h2 className="text-base font-bold text-white">Add Exercise</h2>
          <button type="button" onClick={() => setSheet('create')} className="text-sm font-semibold text-white">
            Create
          </button>
        </div>

        <div className="relative mt-3">
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-zinc-500" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search exercise"
            className="w-full rounded-xl border border-line bg-card py-2.5 pr-3 pl-10 text-sm text-white placeholder:text-zinc-500 focus:border-[var(--color-cta-bg)] focus:outline-none"
          />
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setSheet('equipment')}
            className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition-colors ${
              selectedEq.size > 0 ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'bg-raised text-zinc-200'
            }`}
          >
            <span className="truncate">{selectedEq.size > 0 ? `Equipment (${selectedEq.size})` : 'All Equipment'}</span>
            {selectedEq.size > 0 && (
              <span
                role="button"
                tabIndex={0}
                aria-label="Clear equipment filter"
                onClick={(e) => { e.stopPropagation(); setSelectedEq(new Set()) }}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); setSelectedEq(new Set()) } }}
                className="grid size-4 place-items-center rounded-full bg-current/15"
              >
                <X size={11} />
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSheet('muscles')}
            className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition-colors ${
              selectedMuscles.size > 0 ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'bg-raised text-zinc-200'
            }`}
          >
            <span className="truncate">{selectedMuscles.size > 0 ? `Muscles (${selectedMuscles.size})` : 'All Muscles'}</span>
            {selectedMuscles.size > 0 && (
              <span
                role="button"
                tabIndex={0}
                aria-label="Clear muscles filter"
                onClick={(e) => { e.stopPropagation(); setSelectedMuscles(new Set()) }}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); setSelectedMuscles(new Set()) } }}
                className="grid size-4 place-items-center rounded-full bg-white/25"
              >
                <X size={11} />
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Exercise List */}
      <div className="mx-auto min-h-0 w-full max-w-md flex-1 overflow-y-auto pb-28">
        {filtered.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-semibold text-zinc-300">No exercises match those filters</p>
            <button
              type="button"
              onClick={() => { setQuery(''); setSelectedEq(new Set()); setSelectedMuscles(new Set()) }}
              className="mt-3 rounded-xl bg-raised px-4 py-2 text-xs font-semibold text-white"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <>
            {popularList.length > 0 && !query.trim() && (
              <section className="pt-3">
                <h3 className="px-4 pb-1.5 text-sm font-semibold text-zinc-400">Popular Exercises</h3>
                <div className="divide-y divide-zinc-900">{popularList.map(renderRow)}</div>
              </section>
            )}
            <section className="pt-4">
              <h3 className="px-4 pb-1.5 text-sm font-semibold text-zinc-400">
                All Exercises ({sortedAll.length})
              </h3>
              <div className="divide-y divide-zinc-900">{sortedAll.map(renderRow)}</div>
            </section>
          </>
        )}
      </div>

      {/* Multi-select sticky add bar */}
      {mode === 'multi' && pickedIds.size > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-10 mx-auto max-w-md bg-gradient-to-t from-[var(--color-canvas)] via-[var(--color-canvas)] to-transparent px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={() => onAddExercises(allExercises.filter((e) => pickedIds.has(e.id)))}
            className="min-h-12 w-full rounded-xl bg-[var(--color-cta-bg)] text-sm font-semibold text-[var(--color-cta-fg)] shadow-lg"
          >
            Add {pickedIds.size} {pickedIds.size === 1 ? 'exercise' : 'exercises'}
          </button>
        </div>
      )}

      {/* Equipment Filter Bottom Sheet */}
      {sheet === 'equipment' && (
        <div role="dialog" aria-modal="true" aria-label="Filter by equipment" className="fixed inset-0 z-60 flex items-end bg-black/70" onClick={() => setSheet('none')}>
          <div className="sheet-up mx-auto flex max-h-[82dvh] w-full max-w-md flex-col rounded-t-3xl border-t border-line bg-card" onClick={(e) => e.stopPropagation()}>
            <span aria-hidden="true" className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-zinc-700" />
            <h3 className="px-4 py-3 text-center text-base font-bold text-white">Equipment</h3>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
              <div className="grid grid-cols-2 gap-2.5">
                {EQUIPMENT_FILTER_ORDER.map((id) => {
                  const active = selectedEq.has(id)
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => toggleEq(id)}
                      className={`flex min-h-15 items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                        active ? 'border-[var(--color-cta-bg)] bg-white/10 text-white' : 'border-line bg-raised text-zinc-200'
                      }`}
                    >
                      <EquipmentCircle id={id} size={36} />
                      <span className="min-w-0 flex-1 text-xs font-semibold leading-tight">{EQUIPMENT_META[id].label}</span>
                    </button>
                  )
                })}
              </div>
            </div>
            <footer className="grid grid-cols-2 gap-2.5 border-t border-line px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button type="button" onClick={() => setSelectedEq(new Set())} className="min-h-11 rounded-xl bg-raised text-sm font-semibold text-white">
                Clear Filters
              </button>
              <button type="button" onClick={() => setSheet('none')} className="min-h-11 rounded-xl bg-[var(--color-cta-bg)] text-sm font-semibold text-[var(--color-cta-fg)] tabular-nums">
                Show {filtered.length} results
              </button>
            </footer>
          </div>
        </div>
      )}

      {/* Muscle Group Filter Bottom Sheet */}
      {sheet === 'muscles' && (
        <div role="dialog" aria-modal="true" aria-label="Filter by muscle group" className="fixed inset-0 z-60 flex items-end bg-black/70" onClick={() => setSheet('none')}>
          <div className="sheet-up mx-auto flex max-h-[85dvh] w-full max-w-md flex-col rounded-t-3xl border-t border-line bg-card" onClick={(e) => e.stopPropagation()}>
            <span aria-hidden="true" className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-zinc-700" />
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <h3 className="text-base font-bold text-white">Muscle Group</h3>
              {onChangeGender && (
                <div
                  role="group"
                  aria-label="Anatomy model"
                  className="flex items-center gap-0.5 rounded-full bg-raised p-0.5 text-[11px] font-semibold text-zinc-400 ring-1 ring-zinc-800"
                >
                  {(['male', 'female'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      aria-pressed={gender === g}
                      onClick={() => onChangeGender(g)}
                      className={`rounded-full px-2.5 py-1 capitalize transition-colors ${
                        gender === g ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'hover:text-white'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-4">
              {([
                ['Upper Body', UPPER_MUSCLES],
                ['Lower Body', LOWER_MUSCLES],
                ['Other', OTHER_MUSCLES],
              ] as const).map(([label, list]) => (
                <div key={label} className="space-y-2">
                  <p className="text-xs font-semibold text-zinc-400">{label}</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {list.map((m) => {
                      const active = selectedMuscles.has(m)
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => toggleMuscle(m)}
                          className={`flex min-h-15 items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors ${
                            active ? 'border-[var(--color-cta-bg)] bg-white/10 text-white' : 'border-line bg-raised text-zinc-200'
                          }`}
                        >
                          <MuscleThumb muscle={m} size={44} highlight="var(--color-accent)" gender={gender} />
                          <span className="min-w-0 flex-1 text-xs font-semibold leading-tight">{MUSCLE_META[m].label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
            <footer className="grid grid-cols-2 gap-2.5 border-t border-line px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button type="button" onClick={() => setSelectedMuscles(new Set())} className="min-h-11 rounded-xl bg-raised text-sm font-semibold text-white">
                Clear Filters
              </button>
              <button type="button" onClick={() => setSheet('none')} className="min-h-11 rounded-xl bg-[var(--color-cta-bg)] text-sm font-semibold text-[var(--color-cta-fg)] tabular-nums">
                Show {filtered.length} results
              </button>
            </footer>
          </div>
        </div>
      )}

      {/* Create Custom Exercise Sheet */}
      {sheet === 'create' && (
        <div role="dialog" aria-modal="true" aria-label="Create custom exercise" className="fixed inset-0 z-60 flex items-end bg-black/70" onClick={() => setSheet('none')}>
          <form onSubmit={(e) => void saveCustom(e)} className="sheet-up mx-auto w-full max-w-md space-y-4 rounded-t-3xl border-t border-line bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Create Custom Exercise</h3>
              <button type="button" onClick={() => setSheet('none')} className="grid size-9 place-items-center rounded-full text-zinc-400 hover:bg-zinc-800"><X size={18} /></button>
            </div>
            <label className="block space-y-1">
              <span className="text-xs text-zinc-400">Exercise name</span>
              <input value={cName} onChange={(e) => setCName(e.target.value)} placeholder="e.g. Cable Bayesian Curl" className="field" required />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-zinc-400">Primary muscle</span>
                <select value={cMuscle} onChange={(e) => setCMuscle(e.target.value as MuscleId)} className="field">
                  {Object.entries(MUSCLE_META).map(([id, meta]) => (
                    <option key={id} value={id}>{meta.label}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-zinc-400">Equipment</span>
                <select value={cEq} onChange={(e) => setCEq(e.target.value as EquipmentId)} className="field">
                  {EQUIPMENT_FILTER_ORDER.map((id) => (
                    <option key={id} value={id}>{EQUIPMENT_META[id].label}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-xs text-zinc-400">Logging tip (optional)</span>
              <input value={cTip} onChange={(e) => setCTip(e.target.value)} placeholder="Form cue or weight setup" className="field" />
            </label>
            <button type="submit" className="min-h-12 w-full rounded-xl bg-[var(--color-cta-bg)] text-sm font-semibold text-[var(--color-cta-fg)]">
              Save Exercise
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
