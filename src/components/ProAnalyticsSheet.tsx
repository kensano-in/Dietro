import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  BarChart3,
  Download,
  Flame,
  ShieldCheck,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react'
import {
  MUSCLE_META,
  type ExerciseDef,
  type MuscleId,
  type WeightUnitPref,
  type WorkoutSession,
} from '../lib/workoutData.ts'
import { formatVolume, formatWeight } from '../lib/workoutMath.ts'
import {
  computeBalanceMetrics,
  computeMuscleRecovery,
  getProgressionHint,
  sessionsToCsv,
} from '../lib/smartCoach.ts'
import { buildSessionSummaryInsights } from '../lib/workoutSummaryInsights.ts'
import { DualMusclePreview } from './MuscleSvg.tsx'
import { useBodyScrollLock, useEscapeKey, useFocusRestore } from './ui.tsx'

type Tab = 'overview' | 'recovery' | 'muscles' | 'export'
type WindowKey = '7D' | '30D' | '90D' | '1Y' | 'All'

const WINDOW_DAYS: Record<WindowKey, number | null> = {
  '7D': 7,
  '30D': 30,
  '90D': 90,
  '1Y': 365,
  All: null,
}

export function ProAnalyticsSheet({
  sessions,
  customExercises,
  unit,
  bodyWeightKg,
  gender,
  onChangeGender,
  onStartSmartSession,
  onClose,
}: {
  sessions: WorkoutSession[]
  customExercises: ExerciseDef[]
  unit: WeightUnitPref
  bodyWeightKg: number
  gender: 'male' | 'female'
  onChangeGender: (g: 'male' | 'female') => void
  onStartSmartSession: () => void
  onClose: () => void
}) {
  const [tab, setTab] = useState<Tab>('overview')
  const [win, setWin] = useState<WindowKey>('30D')
  const [exported, setExported] = useState(false)
  useBodyScrollLock()
  useEscapeKey(onClose)
  useFocusRestore()

  const metrics = useMemo(
    () => computeBalanceMetrics(sessions, customExercises, bodyWeightKg, WINDOW_DAYS[win]),
    [sessions, customExercises, bodyWeightKg, win],
  )
  const recovery = useMemo(
    () => computeMuscleRecovery(sessions, customExercises),
    [sessions, customExercises],
  )

  const readyMuscles = recovery.filter((r) => r.status === 'ready').map((r) => r.muscle)
  const recoveringMuscles = recovery.filter((r) => r.status === 'recovering').map((r) => r.muscle)
  const fatiguedMuscles = recovery.filter((r) => r.status === 'fatigued').map((r) => r.muscle)

  const muscleHeatIntensity = useMemo(() => {
    const out: Partial<Record<MuscleId, number>> = {}
    const maxScore = Math.max(1, metrics.setsByMuscle[0]?.totalScore ?? 1)
    for (const row of metrics.setsByMuscle) {
      out[row.muscle] = Math.min(1, row.totalScore / maxScore)
    }
    return out
  }, [metrics.setsByMuscle])

  const maxBarVol = Math.max(1, ...metrics.weeklyVolumeBars.map((b) => b.volumeKg))

  const prTimeline = useMemo(() => {
    const chrono = [...sessions].sort((a, b) => a.startedAt - b.startedAt)
    const items: {
      id: string
      date: number
      workoutName: string
      exerciseName: string
      detail: string
      topLabel: string
    }[] = []
    for (const s of chrono) {
      const ins = buildSessionSummaryInsights(s, chrono, customExercises, unit, bodyWeightKg)
      for (const pr of ins.prHighlights) {
        const delta =
          pr.prKinds.includes('weight') && pr.previousBestWeightKg > 0
            ? `${formatWeight(pr.previousBestWeightKg, unit)} → ${formatWeight(pr.topWeightKg, unit)}`
            : pr.prKinds.includes('e1rm') && pr.previousBestE1RMKg > 0
              ? `1RM ${formatWeight(pr.previousBestE1RMKg, unit)} → ${formatWeight(pr.bestE1RMKg, unit)}`
              : 'Volume PR'
        items.push({
          id: `${s.id}_${pr.exerciseId}`,
          date: s.startedAt,
          workoutName: s.name,
          exerciseName: pr.name,
          detail: delta,
          topLabel: pr.topSetLabel,
        })
      }
    }
    return items.sort((a, b) => b.date - a.date).slice(0, 14)
  }, [sessions, customExercises, unit, bodyWeightKg])

  const milestones = useMemo(() => {
    const priorityIds = new Set([
      'squat_barbell',
      'bench_press_barbell',
      'romanian_deadlift_barbell',
      'overhead_press_barbell',
      'bent_over_row_barbell',
      'leg_press_machine',
    ])
    const sorted = [...metrics.prLeaderboard].sort((a, b) => {
      const ap = priorityIds.has(a.exerciseId) ? 1 : 0
      const bp = priorityIds.has(b.exerciseId) ? 1 : 0
      if (bp !== ap) return bp - ap
      return b.best1RMKg - a.best1RMKg
    })
    return sorted.slice(0, 6).map((pr) => {
      const def = customExercises.find((e) => e.id === pr.exerciseId)
      const hint = getProgressionHint(
        def ?? {
          id: pr.exerciseId,
          name: pr.name,
          primaryMuscle: 'quadriceps',
          secondaryMuscles: [],
          equipment: 'barbell',
          instructions: [],
          tip: '',
        },
        sessions,
        unit,
      )
      return { ...pr, readiness: hint?.label ?? null }
    })
  }, [metrics.prLeaderboard, customExercises, sessions, unit])

  function downloadCsv() {
    const csv = sessionsToCsv(sessions, unit, customExercises)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `dietro-workouts-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    setExported(true)
    window.setTimeout(() => setExported(false), 2400)
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Advanced statistics" className="fixed inset-0 z-[65] flex flex-col bg-black text-white">
      <header className="mx-auto w-full max-w-md border-b border-line pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex min-h-11 items-center justify-between gap-2 px-4 pb-2">
          <div className="flex items-center gap-2">
            <BarChart3 size={18} className="text-zinc-200" />
            <h2 className="text-lg font-bold">Analytics &amp; Recovery</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close analytics"
            className="grid size-9 place-items-center rounded-full text-zinc-300 hover:bg-raised"
          >
            <X size={20} />
          </button>
        </div>
        <div className="grid grid-cols-4 border-t border-line" role="tablist">
          {([
            ['overview', 'Overview'],
            ['recovery', 'Recovery'],
            ['muscles', 'Muscles'],
            ['export', 'PRs & CSV'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`min-h-11 border-b-2 text-xs font-semibold transition-colors ${
                tab === id ? 'border-white text-white' : 'border-transparent text-zinc-500'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <div className="mx-auto min-h-0 w-full max-w-md flex-1 space-y-4 overflow-y-auto px-4 pt-4 pb-24">
        {(tab === 'overview' || tab === 'muscles') && (
          <div className="flex gap-1 rounded-xl border border-line bg-card p-1">
            {(['7D', '30D', '90D', '1Y', 'All'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setWin(k)}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                  win === k ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {k}
              </button>
            ))}
          </div>
        )}

        {tab === 'overview' && (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl border border-line bg-card p-4">
                <p className="text-xs text-zinc-400">Workouts ({win})</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">{metrics.sessionCount}</p>
                <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                  {metrics.avgDurationMin > 0 ? `Avg ${metrics.avgDurationMin} min` : 'No sessions yet'}
                </p>
              </div>
              <div className="rounded-2xl border border-line bg-card p-4">
                <p className="text-xs text-zinc-400">Total Volume</p>
                <p className="mt-1 text-xl font-bold tabular-nums">{formatVolume(metrics.totalVolumeKg, unit)}</p>
                <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">{metrics.totalSets} sets</p>
              </div>
              <div className="rounded-2xl border border-line bg-card p-4">
                <p className="text-xs text-zinc-400">Weekly Streak</p>
                <p className="mt-1 flex items-center gap-1.5 text-2xl font-bold tabular-nums">
                  <Flame size={20} className="text-amber-400" /> {metrics.streakWeeks}w
                </p>
              </div>
              <div className="rounded-2xl border border-line bg-card p-4">
                <p className="text-xs text-zinc-400">Top Muscle</p>
                <p className="mt-1 truncate text-base font-bold text-white">
                  {metrics.topMuscle ? metrics.topMuscle.label : '—'}
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                  {metrics.topMuscle ? `${metrics.topMuscle.sets} eff. sets` : 'Log a workout'}
                </p>
              </div>
            </div>

            {/* 12-week volume bar chart */}
            <div className="rounded-2xl border border-line bg-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">12-Week Volume Trend</h3>
                <span className="text-[11px] text-zinc-500">All history</span>
              </div>
              <div className="flex h-28 items-end gap-1.5 pt-2">
                {metrics.weeklyVolumeBars.map((bar, idx) => {
                  const pct = bar.volumeKg > 0 ? Math.max(8, Math.round((bar.volumeKg / maxBarVol) * 100)) : 3
                  return (
                    <div key={`${bar.label}-${idx}`} className="flex flex-1 flex-col items-center gap-1">
                      <div className="flex h-20 w-full items-end">
                        <div
                          className={`w-full rounded-t-sm transition-colors ${
                            bar.volumeKg > 0 ? 'bg-zinc-200' : 'bg-zinc-800'
                          }`}
                          style={{ height: `${pct}%` }}
                          title={`${bar.label}: ${formatVolume(bar.volumeKg, unit)} (${bar.sessions} workouts)`}
                        />
                      </div>
                      <span className="text-[11px] text-zinc-500">
                        {idx % 3 === 0 || idx === 11 ? bar.label.split(' ')[0] : ''}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Smart Balance Ratios */}
            <div className="rounded-2xl border border-line bg-card p-4 space-y-3">
              <h3 className="text-sm font-bold">Biomechanical Balance</h3>
              <div className="space-y-2.5 text-xs">
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="text-zinc-300">Push vs. Pull ({metrics.pushSets}:{metrics.pullSets} sets)</span>
                    <span
                      className={`font-semibold tabular-nums ${
                        metrics.pushPullRatio >= 0.7 && metrics.pushPullRatio <= 1.3
                          ? 'text-zinc-200'
                          : 'text-amber-300'
                      }`}
                    >
                      {metrics.pushPullRatio > 0 ? `${metrics.pushPullRatio}:1` : '—'}
                    </span>
                  </div>
                  <div className="flex h-2 overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="bg-zinc-100"
                      style={{
                        width: `${Math.round((metrics.pushSets / Math.max(1, metrics.pushSets + metrics.pullSets)) * 100)}%`,
                      }}
                    />
                    <div className="flex-1 bg-zinc-500" />
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="text-zinc-300">Quads vs. Hamstrings ({metrics.quadSets}:{metrics.hamSets} sets)</span>
                    <span
                      className={`font-semibold tabular-nums ${
                        metrics.quadHamRatio >= 0.8 && metrics.quadHamRatio <= 1.6
                          ? 'text-zinc-200'
                          : 'text-amber-300'
                      }`}
                    >
                      {metrics.quadHamRatio > 0 ? `${metrics.quadHamRatio}:1` : '—'}
                    </span>
                  </div>
                  <div className="flex h-2 overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="bg-zinc-100"
                      style={{
                        width: `${Math.round((metrics.quadSets / Math.max(1, metrics.quadSets + metrics.hamSets)) * 100)}%`,
                      }}
                    />
                    <div className="flex-1 bg-zinc-500" />
                  </div>
                </div>
              </div>
              {metrics.undertrainedMuscles.length > 0 && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-400" />
                  <span>
                    Low weekly volume (&lt;4 eff. sets/wk):{' '}
                    <strong>{metrics.undertrainedMuscles.slice(0, 4).map((m) => MUSCLE_META[m].label).join(', ')}</strong>.
                  </span>
                </div>
              )}
              {metrics.overreachMuscles.length > 0 && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0 text-rose-400" />
                  <span>
                    High fatigue (&gt;20 sets/wk):{' '}
                    <strong>{metrics.overreachMuscles.map((m) => MUSCLE_META[m].label).join(', ')}</strong>. Consider a light deload.
                  </span>
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'recovery' && (
          <>
            <div className="rounded-2xl border border-line bg-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">Readiness Map</h3>
                <div className="flex rounded-full bg-card p-0.5 text-[11px] font-semibold">
                  {(['male', 'female'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => onChangeGender(g)}
                      className={`rounded-full px-2.5 py-1 capitalize ${gender === g ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'text-zinc-400'}`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-col items-center py-1">
                <DualMusclePreview
                  primary={fatiguedMuscles.length > 0 ? fatiguedMuscles : readyMuscles}
                  secondary={recoveringMuscles}
                  primaryColor={fatiguedMuscles.length > 0 ? '#f43f5e' : '#10b981'}
                  secondaryColor="#f59e0b"
                  size={104}
                  gender={gender}
                  darkSurface
                  gapClass="gap-6"
                />
                <div className="mt-3 flex flex-wrap justify-center gap-3 text-[11px] text-zinc-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-emerald-500" /> Ready ({readyMuscles.length})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-amber-400" /> Recovering ({recoveringMuscles.length})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-rose-500" /> Fatigued ({fatiguedMuscles.length})
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onStartSmartSession}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-cta-bg)] text-xs font-semibold text-[var(--color-cta-fg)]"
              >
                <Sparkles size={15} /> Build Smart Workout for Recovered Muscles
              </button>
            </div>

            <div className="divide-y divide-line rounded-2xl border border-line bg-card">
              {recovery.map((item) => {
                const barCls =
                  item.status === 'ready'
                    ? 'bg-emerald-500'
                    : item.status === 'recovering'
                      ? 'bg-amber-400'
                      : 'bg-rose-500'
                const textCls =
                  item.status === 'ready'
                    ? 'text-emerald-400'
                    : item.status === 'recovering'
                      ? 'text-amber-300'
                      : 'text-rose-400'
                return (
                  <div key={item.muscle} className="space-y-1.5 px-4 py-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white">{item.label}</span>
                      <span className={`font-bold tabular-nums ${textCls}`}>
                        {item.recoveryPct}% ready
                        <span className="ml-1.5 font-normal text-zinc-500">
                          {item.hoursSince === null
                            ? '· fresh'
                            : item.hoursSince >= 24
                              ? `· ${Math.round(item.hoursSince / 24)}d ago`
                              : `· ${item.hoursSince}h ago`}
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
                      <div className={`h-full rounded-full ${barCls}`} style={{ width: `${item.recoveryPct}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        )}

        {tab === 'muscles' && (
          <>
            <div className="rounded-2xl border border-line bg-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">Muscle Heat Map ({win})</h3>
                <div className="flex rounded-full bg-card p-0.5 text-[11px] font-semibold">
                  {(['male', 'female'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => onChangeGender(g)}
                      className={`rounded-full px-2.5 py-1 capitalize ${gender === g ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'text-zinc-400'}`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex justify-center py-1">
                <DualMusclePreview
                  primary={metrics.setsByMuscle.filter((m) => m.primarySets > 0).map((m) => m.muscle)}
                  secondary={metrics.setsByMuscle.filter((m) => m.primarySets === 0 && m.secondarySets > 0).map((m) => m.muscle)}
                  intensityByMuscle={muscleHeatIntensity}
                  size={108}
                  gender={gender}
                  darkSurface
                  gapClass="gap-6"
                />
              </div>
            </div>

            {metrics.setsByMuscle.length === 0 ? (
              <p className="py-10 text-center text-xs text-zinc-500">Log workouts to see muscle set distribution.</p>
            ) : (
              <div className="space-y-2.5 rounded-2xl border border-line bg-card p-4">
                {metrics.setsByMuscle.map((row) => {
                  const maxScore = Math.max(1, metrics.setsByMuscle[0]?.totalScore ?? 1)
                  const pct = Math.max(8, Math.round((row.totalScore / maxScore) * 100))
                  return (
                    <div key={row.muscle} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-white">{row.label}</span>
                        <span className="text-zinc-400 tabular-nums">
                          {row.primarySets}p · {row.secondarySets}s ({row.totalScore} eff.)
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
                        <div className="h-full rounded-full bg-zinc-200" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}

        {tab === 'export' && (
          <>
            {/* Strength Milestones */}
            {milestones.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-white">Strength Milestones</h3>
                <div className="grid grid-cols-2 gap-2.5">
                  {milestones.map((m) => (
                    <div key={m.exerciseId} className="rounded-2xl border border-line bg-card p-3.5">
                      <p className="truncate text-xs font-semibold text-zinc-300">{m.name}</p>
                      <p className="mt-1.5 text-lg font-extrabold text-white tabular-nums">
                        {formatWeight(m.best1RMKg, unit)}
                      </p>
                      <p className="text-[11px] text-zinc-500 tabular-nums">
                        Best {formatWeight(m.heaviestKg, unit)} · {m.ratio}× BW
                      </p>
                      {m.readiness && (
                        <p className="mt-1.5 text-[11px] font-semibold text-amber-300">{m.readiness}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recent PR Timeline */}
            {prTimeline.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                  <Trophy size={15} className="text-amber-300" /> Recent PR Timeline
                </h3>
                <div className="divide-y divide-line rounded-2xl border border-line bg-card">
                  {prTimeline.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-white">{item.exerciseName}</p>
                        <p className="mt-0.5 truncate text-[11px] text-zinc-400 tabular-nums">
                          {item.detail} · {new Date(item.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-bold text-amber-300 tabular-nums">
                        {item.topLabel}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-line bg-card p-4 space-y-3">
              <div className="flex items-start gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-raised text-zinc-200">
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Full Offline CSV Export</h3>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Export every logged set, weight, reps, RPE, volume, and estimated 1RM directly on your device. Zero cloud, zero limits.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={sessions.length === 0}
                onClick={downloadCsv}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-cta-bg)] text-sm font-semibold text-[var(--color-cta-fg)] disabled:bg-zinc-800 disabled:text-zinc-500"
              >
                <Download size={16} />
                {exported ? 'CSV Exported!' : `Export ${sessions.length} Workouts (CSV)`}
              </button>
            </div>

            <div className="space-y-2.5">
              <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                <Trophy size={15} className="text-zinc-300" /> Personal Record Leaderboard
              </h3>
              {metrics.prLeaderboard.length === 0 ? (
                <p className="rounded-2xl border border-line bg-card py-10 text-center text-xs text-zinc-500">
                  Complete sets with weight to build your PR leaderboard.
                </p>
              ) : (
                <div className="divide-y divide-line rounded-2xl border border-line bg-card">
                  {metrics.prLeaderboard.map((pr, idx) => (
                    <div key={pr.exerciseId} className="flex items-center gap-3 px-4 py-3">
                      <span className="w-5 text-center text-xs font-bold text-zinc-500 tabular-nums">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">{pr.name}</p>
                        <p className="text-[11px] text-zinc-400 tabular-nums">
                          Best set: {formatWeight(pr.heaviestKg, unit)} · {pr.ratio}× BW
                        </p>
                      </div>
                      <span className="text-xs font-bold text-white tabular-nums">
                        {formatWeight(pr.best1RMKg, unit)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
