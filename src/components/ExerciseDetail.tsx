import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  BarChart2,
  Clock,
  Lightbulb,
  Pin,
  Share2,
  Trophy,
} from 'lucide-react'
import {
  EQUIPMENT_META,
  MUSCLE_META,
  getEquipmentTipHeading,
  type ExerciseDef,
  type WeightUnitPref,
  type WorkoutSession,
} from '../lib/workoutData.ts'
import {
  computeExercisePRs,
  computeStrengthLevel,
  estimateOneRepMax,
  formatVolume,
  formatWeight,
  getExerciseHistory,
  kgToDisplay,
} from '../lib/workoutMath.ts'
import { ExerciseDemoStage } from './ExerciseDemoStage.tsx'

type DetailTab = 'summary' | 'history' | 'howto' | 'standards'
type ChartMetric = 'heaviest' | '1rm' | 'bestSetVol' | 'sessionVol' | 'totalReps'

const METRIC_LABELS: Record<ChartMetric, string> = {
  heaviest: 'Heaviest Weight',
  '1rm': 'One Rep Max',
  bestSetVol: 'Best Set Volume',
  sessionVol: 'Session Volume',
  totalReps: 'Total Reps',
}

export function ExerciseDetail({
  exercise,
  sessions,
  unit,
  bodyWeightKg,
  gender = 'male',
  onChangeGender,
  pinnedNote,
  onSaveNote,
  onAddExercise,
  onClose,
}: {
  exercise: ExerciseDef
  sessions: WorkoutSession[]
  unit: WeightUnitPref
  bodyWeightKg: number
  gender?: 'male' | 'female'
  onChangeGender?: (g: 'male' | 'female') => void
  pinnedNote: string
  onSaveNote: (text: string) => Promise<void>
  onAddExercise?: () => void
  onClose: () => void
}) {
  const [tab, setTab] = useState<DetailTab>('summary')
  const [metric, setMetric] = useState<ChartMetric>('heaviest')
  const [editingNote, setEditingNote] = useState(false)
  const [noteDraft, setNoteDraft] = useState(pinnedNote)
  const [toast, setToast] = useState('')

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(''), 2200)
    return () => window.clearTimeout(id)
  }, [toast])

  const history = useMemo(() => getExerciseHistory(exercise.id, sessions), [exercise.id, sessions])
  const prs = useMemo(() => computeExercisePRs(history), [history])
  const strength = useMemo(
    () => computeStrengthLevel(prs.best1RMKg, bodyWeightKg, exercise.standards),
    [prs.best1RMKg, bodyWeightKg, exercise.standards],
  )

  const chartPoints = useMemo(() => {
    return history.slice(-10).map((p) => {
      let value: number
      if (metric === 'heaviest') value = kgToDisplay(p.heaviestKg, unit)
      else if (metric === '1rm') value = kgToDisplay(p.best1RMKg, unit)
      else if (metric === 'bestSetVol') value = kgToDisplay(p.bestSetVolKg, unit)
      else if (metric === 'sessionVol') value = kgToDisplay(p.sessionVolKg, unit)
      else value = p.totalReps
      return {
        label: new Date(p.date).toLocaleDateString([], { month: 'short', day: 'numeric' }),
        value,
      }
    })
  }, [history, metric, unit])

  const maxChartVal = Math.max(1, ...chartPoints.map((p) => p.value))
  const [bRatio, iRatio, aRatio, eRatio] = exercise.standards ?? [0.5, 0.85, 1.2, 1.5]

  async function shareExercise() {
    const text = prs.heaviestKg > 0
      ? `${exercise.name} PR: ${formatWeight(prs.heaviestKg, unit)} (est. 1RM ${formatWeight(prs.best1RMKg, unit)})`
      : `${exercise.name} — ${MUSCLE_META[exercise.primaryMuscle].label} (${EQUIPMENT_META[exercise.equipment].label})`
    try {
      if (navigator.share) await navigator.share({ title: exercise.name, text })
      else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text)
        setToast('Copied summary')
      }
    } catch {
      /* cancelled */
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={exercise.name} className="fixed inset-0 z-[70] flex flex-col bg-black text-white">
      <header className="mx-auto w-full max-w-md border-b border-zinc-900 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex min-h-11 items-center gap-2 px-3 pb-2">
          <button type="button" onClick={onClose} aria-label="Back" className="grid size-10 shrink-0 place-items-center rounded-full text-zinc-200 hover:bg-zinc-900">
            <ArrowLeft size={20} />
          </button>
          <h2 className="min-w-0 flex-1 truncate text-base font-bold text-white">{exercise.name}</h2>
          <button type="button" onClick={() => void shareExercise()} aria-label="Share exercise" className="grid size-10 shrink-0 place-items-center rounded-full text-zinc-300 hover:bg-zinc-900">
            <Share2 size={18} />
          </button>
        </div>
        <div className="grid grid-cols-4 border-t border-zinc-900" role="tablist">
          {([
            ['summary', 'Summary'],
            ['history', 'History'],
            ['howto', 'How to'],
            ['standards', 'Standards'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`min-h-11 border-b-2 text-xs font-semibold transition-colors ${
                tab === id ? 'border-[#2b7fff] text-[#3b82f6]' : 'border-transparent text-zinc-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <div className="mx-auto min-h-0 w-full max-w-md flex-1 overflow-y-auto px-4 pt-4 pb-28">
        {tab === 'summary' && (
          <div className="space-y-5">
            {/* Real multi-frame demonstration stage with Demo | Muscles toggle */}
            <ExerciseDemoStage exercise={exercise} gender={gender} onChangeGender={onChangeGender} />

            <div>
              <h3 className="text-xl font-bold text-white">{exercise.name}</h3>
              <p className="mt-1 text-sm text-zinc-400">
                Primary: <span className="text-zinc-200">{MUSCLE_META[exercise.primaryMuscle].label}</span>
                {exercise.secondaryMuscles.length > 0 && (
                  <> · Secondary: {exercise.secondaryMuscles.map((m) => MUSCLE_META[m].label).join(', ')}</>
                )}
              </p>
              <div className="mt-3 flex items-start gap-2 rounded-xl bg-[#141519] p-3 text-xs text-zinc-300 border border-zinc-800/70">
                <Lightbulb size={15} className="mt-0.5 shrink-0 text-[#3b82f6]" />
                <span><strong className="text-white">{getEquipmentTipHeading(exercise.equipment)}</strong> {exercise.tip}</span>
              </div>
            </div>

            {/* Chart Card */}
            <div className="rounded-2xl border border-zinc-800/80 bg-[#141519] p-4">
              {chartPoints.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-zinc-400">
                  <BarChart2 size={32} className="mb-2 text-zinc-500" />
                  <p className="text-sm font-semibold">No data yet</p>
                  <p className="mt-1 text-xs text-zinc-500">Log this exercise in a workout to unlock progression charts.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-medium text-zinc-400">{METRIC_LABELS[metric]}</span>
                    <span className="text-sm font-bold text-[#3b82f6] tabular-nums">
                      {chartPoints[chartPoints.length - 1]!.value.toLocaleString()} {metric === 'totalReps' ? 'reps' : unit}
                    </span>
                  </div>
                  <svg viewBox="0 0 280 120" className="w-full" aria-label={`${METRIC_LABELS[metric]} chart`}>
                    <line x1="12" y1="100" x2="268" y2="100" stroke="#27272a" strokeWidth="1" />
                    <line x1="12" y1="56" x2="268" y2="56" stroke="#27272a" strokeDasharray="4 4" strokeWidth="1" />
                    {chartPoints.length > 1 && (
                      <polyline
                        fill="none"
                        stroke="#2b7fff"
                        strokeWidth="2.5"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        points={chartPoints
                          .map((p, idx) => {
                            const x = 18 + (idx / Math.max(1, chartPoints.length - 1)) * 244
                            const y = 96 - (p.value / maxChartVal) * 76
                            return `${x},${y}`
                          })
                          .join(' ')}
                      />
                    )}
                    {chartPoints.map((p, idx) => {
                      const x = chartPoints.length === 1 ? 140 : 18 + (idx / Math.max(1, chartPoints.length - 1)) * 244
                      const y = 96 - (p.value / maxChartVal) * 76
                      return (
                        <g key={`${p.label}-${idx}`}>
                          <circle cx={x} cy={y} r="4" fill="#2b7fff" />
                          {(idx === 0 || idx === chartPoints.length - 1) && (
                            <text x={x} y="114" textAnchor="middle" fill="#a1a1aa" fontSize="9">
                              {p.label}
                            </text>
                          )}
                        </g>
                      )
                    })}
                  </svg>
                </div>
              )}
            </div>

            {/* Metric Selector Pills */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              {(Object.keys(METRIC_LABELS) as ChartMetric[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMetric(m)}
                  className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
                    metric === m ? 'bg-[#2b7fff] text-white' : 'bg-[#18191e] text-zinc-300'
                  }`}
                >
                  {METRIC_LABELS[m]}
                </button>
              ))}
            </div>

            {/* Personal Records */}
            <section className="space-y-2.5">
              <h4 className="text-base font-bold text-white">Personal Records</h4>
              <div className="divide-y divide-zinc-800/70 rounded-2xl border border-zinc-800/80 bg-[#141519] px-4">
                <div className="flex items-center gap-2 py-3 text-sm font-semibold text-white">
                  <Trophy size={16} className="text-amber-400" />
                  All time
                </div>
                {([
                  ['Heaviest Weight', prs.heaviestKg > 0 ? formatWeight(prs.heaviestKg, unit) : '—'],
                  ['Best 1RM', prs.best1RMKg > 0 ? formatWeight(prs.best1RMKg, unit) : '—'],
                  ['Best Set Volume', prs.bestSetVolKg > 0 ? formatVolume(prs.bestSetVolKg, unit) : '—'],
                  ['Best Session Volume', prs.bestSessionVolKg > 0 ? formatVolume(prs.bestSessionVolKg, unit) : '—'],
                ] as const).map(([label, val]) => (
                  <div key={label} className="flex items-center justify-between py-3 text-sm">
                    <span className="text-zinc-300">{label}</span>
                    <span className="font-semibold text-white tabular-nums">{val}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* Strength Level */}
            <section className="space-y-2.5">
              <h4 className="text-base font-bold text-white">Strength Level</h4>
              <div className="rounded-2xl border border-zinc-800/80 bg-[#141519] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <div>
                    <p>Best 1RM</p>
                    <p className="mt-0.5 text-base font-bold text-white tabular-nums">
                      {prs.best1RMKg > 0 ? `${formatWeight(prs.best1RMKg, unit)} (${strength.ratio}× BW)` : '—'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p>Level</p>
                    <p className="mt-0.5 text-base font-bold text-[#3b82f6]">{strength.tier === 'None' ? '—' : strength.tier}</p>
                  </div>
                </div>
                <div className="relative h-2.5 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-[#2b7fff] transition-all duration-500"
                    style={{ width: `${Math.round(strength.progress * 100)}%` }}
                  />
                </div>
                <div className="grid grid-cols-4 text-center text-[11px] text-zinc-500">
                  <span className={strength.tier === 'Beginner' ? 'font-semibold text-white' : ''}>Beginner</span>
                  <span className={strength.tier === 'Intermediate' ? 'font-semibold text-white' : ''}>Intermediate</span>
                  <span className={strength.tier === 'Advanced' ? 'font-semibold text-white' : ''}>Advanced</span>
                  <span className={strength.tier === 'Elite' ? 'font-semibold text-white' : ''}>Elite</span>
                </div>
              </div>
            </section>
          </div>
        )}

        {tab === 'history' && (
          <div className="space-y-3">
            {history.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-center text-zinc-400">
                <Clock size={36} className="mb-3 text-zinc-500" />
                <p className="text-base font-bold text-white">No exercise history</p>
                <p className="mt-1 max-w-xs text-sm text-zinc-500">
                  When you log a workout with this exercise, your history will appear here.
                </p>
              </div>
            ) : (
              [...history].reverse().map((h) => (
                <div key={h.sessionId} className="rounded-2xl border border-zinc-800/80 bg-[#141519] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-white">{h.sessionName}</p>
                      <p className="text-xs text-zinc-400">
                        {new Date(h.date).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#3b82f6] tabular-nums">
                      {formatVolume(h.sessionVolKg, unit)}
                    </span>
                  </div>
                  <div className="divide-y divide-zinc-800/60 text-xs">
                    {h.sets.map((s, idx) => (
                      <div key={s.id} className="flex items-center justify-between py-1.5 tabular-nums">
                        <span className="text-zinc-400">Set {idx + 1}{s.type === 'warmup' ? ' (W)' : s.type === 'drop' ? ' (D)' : s.type === 'failure' ? ' (F)' : ''}</span>
                        <span className="font-semibold text-white">{formatWeight(s.weightKg, unit)} × {s.reps}</span>
                        <span className="text-zinc-500">1RM {formatWeight(estimateOneRepMax(s.weightKg, s.reps), unit)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'howto' && (
          <div className="space-y-5">
            <ExerciseDemoStage exercise={exercise} gender={gender} onChangeGender={onChangeGender} />

            <div className="space-y-3">
              <h3 className="text-lg font-bold text-white">{exercise.name}</h3>
              <ol className="space-y-3">
                {exercise.instructions.map((stepText, idx) => (
                  <li key={idx} className="flex gap-3 text-sm leading-relaxed text-zinc-200">
                    <span className="w-5 shrink-0 font-semibold text-zinc-500 tabular-nums">{idx + 1}.</span>
                    <span>{stepText}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="space-y-2.5 border-t border-zinc-900 pt-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-white">Pinned exercise notes</h4>
                <button
                  type="button"
                  onClick={() => {
                    if (!editingNote) setNoteDraft(pinnedNote)
                    setEditingNote((v) => !v)
                  }}
                  className="text-xs font-semibold text-[#3b82f6]"
                >
                  {editingNote ? 'Cancel' : pinnedNote ? 'Edit Note' : 'Add Note'}
                </button>
              </div>
              {editingNote ? (
                <div className="space-y-2">
                  <textarea
                    rows={3}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Seat pin 4, controlled 3s eccentric, pause at chest…"
                    className="field text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void onSaveNote(noteDraft.trim()).then(() => {
                        setEditingNote(false)
                        setToast('Note pinned')
                      })
                    }}
                    className="min-h-10 rounded-xl bg-[#2b7fff] px-4 text-xs font-semibold text-white"
                  >
                    Save Note
                  </button>
                </div>
              ) : pinnedNote ? (
                <p className="rounded-xl border border-zinc-800 bg-[#141519] p-3 text-sm text-zinc-200">{pinnedNote}</p>
              ) : (
                <div className="rounded-2xl border border-zinc-800/70 bg-[#141519] py-8 text-center text-zinc-400">
                  <Pin size={22} className="mx-auto mb-2 text-zinc-500" />
                  <p className="text-xs">Add a note here to see it every time you log this exercise.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'standards' && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-zinc-800/80 bg-[#141519] p-5 text-center space-y-2">
              <div className="mx-auto grid size-14 place-items-center rounded-full bg-emerald-500/20 text-lg font-bold text-emerald-400">
                {strength.tier === 'None' ? '—' : strength.tier[0]}
              </div>
              <h3 className="text-lg font-bold text-white">Strength Targets</h3>
              <p className="text-xs text-zinc-400">
                Estimated 1RM benchmarks for your bodyweight ({formatWeight(bodyWeightKg, unit)}). All records stay private on this device.
              </p>
            </div>

            <div className="divide-y divide-zinc-800/70 rounded-2xl border border-zinc-800/80 bg-[#141519] px-4">
              {([
                ['Beginner', bRatio],
                ['Intermediate', iRatio],
                ['Advanced', aRatio],
                ['Elite', eRatio],
              ] as const).map(([label, mult]) => {
                const targetKg = Math.round(bodyWeightKg * mult)
                const reached = prs.best1RMKg >= targetKg && prs.best1RMKg > 0
                return (
                  <div key={label} className="flex items-center justify-between py-3.5 text-sm">
                    <span className={reached ? 'font-semibold text-emerald-400' : 'text-zinc-300'}>
                      {label} ({mult}× BW)
                    </span>
                    <span className="font-semibold text-white tabular-nums">
                      {formatWeight(targetKg, unit)} {reached ? '✓' : ''}
                    </span>
                  </div>
                )
              })}
            </div>

            {prs.best1RMKg > 0 && history.length > 0 ? (
              <button
                type="button"
                onClick={() => void shareExercise()}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#2b7fff] text-sm font-semibold text-white"
              >
                <Share2 size={16} /> Share My Personal Record
              </button>
            ) : (
              <div className="rounded-xl border border-zinc-800/80 bg-[#141519] px-4 py-3.5 text-center text-xs text-zinc-400">
                Log a set in a workout to unlock your Strength Level &amp; PR card.
              </div>
            )}
          </div>
        )}
      </div>

      {onAddExercise && (
        <div className="fixed inset-x-0 bottom-0 z-10 mx-auto max-w-md bg-gradient-to-t from-black via-black to-transparent px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onAddExercise}
            className="min-h-12 w-full rounded-xl bg-[#2b7fff] text-sm font-semibold text-white"
          >
            Add exercise
          </button>
        </div>
      )}

      {toast && (
        <p role="status" className="fixed inset-x-0 bottom-24 z-20 mx-auto w-fit rounded-full bg-zinc-100 px-4 py-2 text-xs font-semibold text-black">
          ✓ {toast}
        </p>
      )}
    </div>
  )
}
