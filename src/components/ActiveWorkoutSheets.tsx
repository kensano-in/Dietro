import { useMemo, useState } from 'react'
import { AlertTriangle, BookmarkPlus, Plus, RotateCcw, Share2, Star, Trophy, X } from 'lucide-react'
import type { Slug } from 'react-muscle-highlighter'
import { getExerciseCaution, type WorkoutHealthScreening } from '../lib/healthProfile.ts'
import { getSmartSubstitutes } from '../lib/smartCoach.ts'
import {
  MUSCLE_META,
  type ExerciseDef,
  type MuscleId,
  type WeightUnitPref,
  type WorkoutSession,
} from '../lib/workoutData.ts'
import {
  formatVolume,
  formatWeight,
  formatWorkoutDuration,
  getTrainedMuscles,
} from '../lib/workoutMath.ts'
import { buildSessionSummaryInsights } from '../lib/workoutSummaryInsights.ts'
import { ExerciseRowThumb } from './ExerciseDemoStage.tsx'
import { DualMusclePreview, SLUG_LABEL } from './MuscleSvg.tsx'
import { SharePosterModal } from './SharePosterModal.tsx'
import { ToggleSwitch, useBodyScrollLock, useEscapeKey, useFocusRestore } from './ui.tsx'

export interface MuscleBreakdownRow {
  muscle: MuscleId
  label: string
  score: number
  primarySets: number
  secondarySets: number
  completedSets: number
  exerciseNames: string[]
}

export function WorkoutSummaryModal({
  summary,
  sessions = [],
  customExercises,
  unit,
  gender,
  bodyWeightKg,
  doneLabel = 'Done',
  onRepeat,
  onSaveAsRoutine,
  onDone,
}: {
  summary: WorkoutSession
  sessions?: WorkoutSession[]
  customExercises: ExerciseDef[]
  unit: WeightUnitPref
  gender: 'male' | 'female'
  bodyWeightKg?: number
  doneLabel?: string
  onRepeat?: () => void
  onSaveAsRoutine?: () => void
  onDone: () => void
}) {
  const [showPoster, setShowPoster] = useState(false)
  const trained = getTrainedMuscles(summary.exercises, customExercises, true)
  const insights = useMemo(
    () => buildSessionSummaryInsights(summary, sessions, customExercises, unit, bodyWeightKg),
    [summary, sessions, customExercises, unit, bodyWeightKg],
  )
  const hasPr = insights.prTotalCount > 0 || insights.prHighlights.length > 0
  const spotlight = insights.prHighlights[0] ?? insights.topLift
  const sumPct = insights.muscleShare.reduce((s, r) => s + r.pct, 0) || 100
  const barShades = ['bg-zinc-100', 'bg-zinc-400', 'bg-zinc-600', 'bg-zinc-800']

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Workout summary"
      className="fixed inset-0 z-50 flex flex-col bg-[#070709] text-white"
    >
      <div className="mx-auto min-h-0 w-full max-w-md flex-1 overflow-y-auto px-5 pt-[max(1.75rem,env(safe-area-inset-top))] pb-6">
        <div className="space-y-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-400">
                {insights.splitLabel} · {insights.intensityTag}
              </p>
              <h2 className="mt-1 truncate text-2xl font-extrabold tracking-tight text-white">
                {summary.name}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                {new Date(summary.startedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · {insights.exercisesPerformed.length} exercise{insights.exercisesPerformed.length === 1 ? '' : 's'}
                {(summary.skippedSets ?? 0) > 0 ? ` · ${summary.skippedSets} skipped` : ''}
              </p>
            </div>
            <div
              className={`grid size-11 shrink-0 place-items-center rounded-xl border ${
                hasPr
                  ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                  : 'border-line bg-raised text-zinc-200'
              }`}
            >
              <Trophy size={20} />
            </div>
          </div>

          {/* Architectural KPI Strip */}
          <div className="space-y-2 border-b border-line pb-4">
            <div className="grid grid-cols-4 divide-x divide-line">
              <div className="pr-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Volume</p>
                <p className="mt-1 truncate text-sm font-extrabold text-white tabular-nums">
                  {formatVolume(summary.totalVolumeKg, unit)}
                </p>
              </div>
              <div className="px-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Time</p>
                <p className="mt-1 truncate text-sm font-extrabold text-white tabular-nums">
                  {formatWorkoutDuration(summary.durationSec)}
                </p>
              </div>
              <div className="px-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Sets</p>
                <p className="mt-1 truncate text-sm font-extrabold text-white tabular-nums">
                  {summary.completedSets}
                  {insights.totalReps > 0 ? <span className="font-medium text-zinc-500">/{insights.totalReps}r</span> : null}
                </p>
              </div>
              <div className="pl-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Burn</p>
                <p className="mt-1 truncate text-sm font-extrabold text-white tabular-nums">
                  {summary.caloriesBurned}
                </p>
              </div>
            </div>
            {(summary.totalRestSec ?? 0) > 0 || insights.avgVolumePerSetKg > 0 || insights.volumePerMinKg > 0 ? (
              <p className="text-[11px] text-zinc-500 tabular-nums">
                {(summary.totalRestSec ?? 0) > 0
                  ? `Active ${formatWorkoutDuration(summary.activeSec ?? Math.max(0, summary.durationSec - (summary.totalRestSec ?? 0)))} · Rest ${formatWorkoutDuration(summary.totalRestSec ?? 0)}`
                  : `Avg ${formatWeight(insights.avgVolumePerSetKg, unit)}/set`}
                {insights.volumePerMinKg > 0 ? ` · ${formatWeight(insights.volumePerMinKg, unit)}/min` : ''}
                {insights.peakStrengthRatioLabel ? ` · Peak ${insights.peakStrengthRatioLabel}` : ''}
              </p>
            ) : null}
          </div>

          {/* High PR / Peak Lift Spotlight */}
          {spotlight && (
            <div
              className={`rounded-2xl border p-4 ${
                hasPr
                  ? 'border-amber-400/40 bg-amber-400/[0.06]'
                  : 'border-line bg-card/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] ${
                    hasPr ? 'text-amber-300' : 'text-zinc-400'
                  }`}
                >
                  {hasPr && <Star size={12} fill="currentColor" />}
                  {hasPr
                    ? `${insights.prTotalCount} New Personal Record${insights.prTotalCount === 1 ? '' : 's'}`
                    : 'Peak Lift'}
                </span>
                {spotlight.bestE1RMKg > 0 && (
                  <span className="text-[11px] font-semibold text-zinc-400 tabular-nums">
                    e1RM {formatWeight(spotlight.bestE1RMKg, unit)}
                  </span>
                )}
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-3">
                <p className="truncate text-base font-bold text-white">{spotlight.name}</p>
                <p className={`shrink-0 text-base font-extrabold tabular-nums ${hasPr ? 'text-amber-300' : 'text-zinc-100'}`}>
                  {spotlight.topSetLabel}
                </p>
              </div>
              <p className="mt-1 text-xs text-zinc-400 tabular-nums">
                {spotlight.prKinds.includes('weight') && spotlight.previousBestWeightKg > 0
                  ? `Weight PR: ${formatWeight(spotlight.previousBestWeightKg, unit)} → ${formatWeight(spotlight.topWeightKg, unit)}`
                  : spotlight.prKinds.includes('e1rm') && spotlight.previousBestE1RMKg > 0
                    ? `Est. 1RM PR: ${formatWeight(spotlight.previousBestE1RMKg, unit)} → ${formatWeight(spotlight.bestE1RMKg, unit)}`
                    : `${spotlight.workingSets} working sets · ${formatVolume(spotlight.volumeKg, unit)} lifted`}
              </p>
            </div>
          )}

          {/* Exercises Performed Ledger */}
          {insights.exercisesPerformed.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <span>Exercises Performed</span>
                <span>Top Set</span>
              </div>
              <div className="divide-y divide-line/80 border-t border-b border-line">
                {insights.exercisesPerformed.map((row, idx) => {
                  const isPr = row.prKinds.length > 0
                  return (
                    <div key={row.exerciseId + idx} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="w-5 shrink-0 text-[11px] font-bold text-zinc-600 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-zinc-100">
                            {row.name}
                            {isPr && (
                              <span className="ml-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                                ★ PR
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-zinc-500 tabular-nums">
                            {row.completedSets} sets
                            {row.volumeKg > 0 ? ` · ${formatVolume(row.volumeKg, unit)}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <p className={`text-xs font-bold ${isPr ? 'text-amber-300' : 'text-zinc-200'}`}>
                          {row.topSetLabel}
                        </p>
                        {row.bestE1RMKg > 0 && (
                          <p className="text-[11px] text-zinc-500">
                            1RM {formatWeight(row.bestE1RMKg, unit)}
                          </p>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Muscle Distribution & Anatomy */}
          <div className="space-y-3 pt-1">
            {insights.muscleShare.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Muscle Distribution
                </p>
                <div className="flex h-2.5 w-full gap-1 overflow-hidden">
                  {insights.muscleShare.map((m, i) => (
                    <div
                      key={m.label}
                      className={`h-full rounded-sm ${barShades[i] ?? 'bg-zinc-700'}`}
                      style={{ width: `${(m.pct / sumPct) * 100}%` }}
                    />
                  ))}
                </div>
                <p className="text-xs text-zinc-400 tabular-nums">
                  {insights.muscleShare.map((m) => `${m.label} ${m.pct}%`).join(' · ')}
                </p>
              </div>
            )}

            <div className="flex justify-center pt-1">
              <DualMusclePreview primary={trained.primary} secondary={trained.secondary} size={52} gender={gender} darkSurface />
            </div>
          </div>

        </div>
      </div>

      <div className="mx-auto w-full max-w-md shrink-0 space-y-2.5 border-t border-line bg-[#070709] px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {(onRepeat || onSaveAsRoutine) && (
          <div className="grid grid-cols-2 gap-2.5">
            {onRepeat && (
              <button type="button" onClick={onRepeat} className="btn btn-primary !min-h-11 text-sm">
                <RotateCcw size={15} /> Repeat Workout
              </button>
            )}
            {onSaveAsRoutine && (
              <button type="button" onClick={onSaveAsRoutine} className="btn btn-ghost !min-h-11 text-sm">
                <BookmarkPlus size={15} /> Save Routine
              </button>
            )}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setShowPoster(true)}
            className="btn btn-ghost !min-h-12 text-sm"
          >
            <Share2 size={16} /> Share Poster
          </button>
          <button
            type="button"
            onClick={onDone}
            className={onRepeat || onSaveAsRoutine ? 'btn btn-ghost !min-h-12 text-sm' : 'btn btn-primary !min-h-12 text-sm'}
          >
            {doneLabel}
          </button>
        </div>
      </div>

      {showPoster && (
        <SharePosterModal
          session={summary}
          unit={unit}
          muscles={insights.muscleShare.map((m) => m.label)}
          insights={insights}
          onClose={() => setShowPoster(false)}
        />
      )}
    </div>
  )
}

export function MuscleDistributionSheet({
  exerciseCount,
  plannedMuscles,
  intensityByMuscle,
  muscleBreakdown,
  weeklyRecoveryMap,
  selectedSlug,
  selectedExercises,
  gender,
  onSelectSlug,
  onAddExercise,
  onClose,
}: {
  exerciseCount: number
  plannedMuscles: { primary: MuscleId[]; secondary: MuscleId[] }
  intensityByMuscle: Partial<Record<MuscleId, number>>
  muscleBreakdown: MuscleBreakdownRow[]
  weeklyRecoveryMap: Map<MuscleId, { weeklySets: number }>
  selectedSlug: Slug | null
  selectedExercises: string[]
  gender: 'male' | 'female'
  onSelectSlug: (slug: Slug | null) => void
  onAddExercise: () => void
  onClose: () => void
}) {
  useBodyScrollLock()
  useEscapeKey(onClose)
  useFocusRestore()
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Muscle Distribution"
      className="fixed inset-0 z-60 flex items-end bg-black/75"
      onClick={onClose}
    >
      <div
        className="sheet-up glass-modal mx-auto flex max-h-[90vh] w-full max-w-md flex-col rounded-t-3xl border-t border-line bg-card pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 px-5 pt-3 pb-2">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />
          <div className="relative flex items-center justify-center">
            <h3 className="text-base font-bold text-white">Muscle Distribution</h3>
            <button
              type="button"
              aria-label="Close muscle distribution"
              onClick={onClose}
              className="absolute right-0 grid size-8 place-items-center rounded-full text-zinc-400 hover:bg-raised hover:text-white"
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
              onPressSlug={(slug) => onSelectSlug(selectedSlug === slug ? null : slug)}
            />
            <div className="mt-2 flex w-full max-w-[17.5rem] justify-around text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              <span>Front</span>
              <span>Back</span>
            </div>
            {exerciseCount > 0 && (
              <div className="mt-3 flex items-center gap-4 text-xs text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-[var(--color-cta-bg)]" /> Primary
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-info/60" /> Secondary
                </span>
              </div>
            )}
          </div>

          {exerciseCount === 0 ? (
            <div className="space-y-4 pb-2 text-center">
              <p className="px-4 text-sm text-zinc-400">
                Add an exercise to visualize which muscles are working
              </p>
              <button
                type="button"
                onClick={onAddExercise}
                className="btn btn-primary w-full !min-h-12"
              >
                <Plus size={18} /> Start Adding Exercises
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {selectedSlug ? (
                <div className="flex items-start justify-between gap-3 rounded-2xl border border-line bg-raised p-3.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">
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
                    onClick={() => onSelectSlug(null)}
                    className="shrink-0 rounded-lg bg-raised px-2.5 py-1 text-[11px] font-semibold text-zinc-200"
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
                  const rec = weeklyRecoveryMap.get(item.muscle)
                  const projected = (rec?.weeklySets ?? 0) + item.primarySets + item.secondarySets * 0.5
                  const overWarn = projected > 20
                  return (
                    <div key={item.muscle} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="font-semibold text-zinc-100">
                          {item.label}
                          {overWarn && <span className="ml-1.5 text-[11px] font-semibold text-rose-400">High wk load</span>}
                        </span>
                        <span className="text-zinc-400 tabular-nums">
                          {item.primarySets > 0 ? `${item.primarySets} primary` : `${item.secondarySets} secondary`}
                          {item.completedSets > 0 ? ` · ${item.completedSets} done` : ''}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-raised">
                        <div
                          className={`h-full rounded-full ${overWarn ? 'bg-rose-500' : item.primarySets > 0 ? 'bg-[var(--color-cta-bg)]' : 'bg-info/60'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>

              <button
                type="button"
                onClick={onAddExercise}
                className="btn btn-ghost mt-2 w-full text-xs text-zinc-100"
              >
                <Plus size={15} /> Add Exercise
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export function WorkoutSettingsSheet({
  unit,
  autoRest,
  showRpe,
  onChangeUnit,
  onToggleAutoRest,
  onToggleShowRpe,
  onClose,
}: {
  unit: WeightUnitPref
  autoRest: boolean
  showRpe: boolean
  onChangeUnit: (u: WeightUnitPref) => void
  onToggleAutoRest: () => void
  onToggleShowRpe: () => void
  onClose: () => void
}) {
  useBodyScrollLock()
  useEscapeKey(onClose)
  useFocusRestore()
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Workout Settings"
      className="fixed inset-0 z-60 flex items-end bg-black/75"
      onClick={onClose}
    >
      <div
        className="sheet-up glass-modal mx-auto w-full max-w-md space-y-4 rounded-t-3xl border-t border-line bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-white">Workout Settings</h3>
          <button type="button" onClick={onClose} aria-label="Close settings" className="grid size-10 place-items-center rounded-full text-zinc-400 hover:bg-raised">
            <X size={18} />
          </button>
        </div>
        <div className="flex items-center justify-between py-1">
          <span className="text-sm text-zinc-200">Weight Unit</span>
          <div className="flex gap-1 rounded-xl border border-line bg-raised p-1">
            {(['kg', 'lbs'] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => onChangeUnit(u)}
                className={`min-h-9 rounded-lg px-4 py-1.5 text-xs font-semibold ${unit === u ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'text-zinc-400'}`}
              >
                {u}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between py-1">
          <span className="text-sm text-zinc-200">Auto-start Rest Timer</span>
          <ToggleSwitch label="Auto-start rest timer" checked={autoRest} onChange={onToggleAutoRest} />
        </div>
        <div className="flex items-center justify-between py-1">
          <div>
            <p className="text-sm text-zinc-200">Show RPE Column</p>
            <p className="text-[11px] text-zinc-500">Rate effort 5–10 for smarter overload cues</p>
          </div>
          <ToggleSwitch label="Show RPE column" checked={showRpe} onChange={onToggleShowRpe} />
        </div>
      </div>
    </div>
  )
}

export function SmartSwapSheet({
  targetDef,
  customExercises,
  gender,
  workoutScreening,
  onSwap,
  onClose,
}: {
  targetDef: ExerciseDef
  customExercises: ExerciseDef[]
  gender: 'male' | 'female'
  workoutScreening?: WorkoutHealthScreening
  onSwap: (alt: ExerciseDef) => void
  onClose: () => void
}) {
  useBodyScrollLock()
  useEscapeKey(onClose)
  useFocusRestore()
  const candidates = getSmartSubstitutes(targetDef, customExercises, undefined, 12)
  const ranked = workoutScreening
    ? [...candidates].sort((a, b) => {
        const ac = getExerciseCaution(a, workoutScreening) ? 1 : 0
        const bc = getExerciseCaution(b, workoutScreening) ? 1 : 0
        return ac - bc
      })
    : candidates

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Smart swap exercise"
      className="fixed inset-0 z-[70] flex items-end bg-black/75"
      onClick={onClose}
    >
      <div
        className="sheet-up glass-modal mx-auto flex max-h-[82dvh] w-full max-w-md flex-col rounded-t-3xl border-t border-line bg-card pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-line px-5 py-3.5">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-white">Smart Swap</h3>
            <p className="truncate text-xs text-zinc-400">Matches {targetDef.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close smart swap"
            className="grid size-9 shrink-0 place-items-center rounded-full text-zinc-400 hover:bg-raised"
          >
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 divide-y divide-line overflow-y-auto px-4 py-2">
          {ranked.slice(0, 8).map((alt) => {
            const caution = workoutScreening ? getExerciseCaution(alt, workoutScreening) : null
            return (
              <button
                key={alt.id}
                type="button"
                onClick={() => onSwap(alt)}
                className="flex w-full items-center gap-3 py-3 text-left transition-colors hover:bg-raised/60"
              >
                <ExerciseRowThumb exercise={alt} size={42} gender={gender} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{alt.name}</p>
                  <p className="text-xs text-zinc-400">
                    {MUSCLE_META[alt.primaryMuscle].label} · {alt.equipment.replace('_', ' ')}
                  </p>
                  {caution && (
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-amber-300">
                      <AlertTriangle size={11} className="shrink-0" aria-hidden="true" />
                      <span className="truncate">{caution}</span>
                    </p>
                  )}
                </div>
                <span className="shrink-0 text-xs font-semibold text-zinc-200">Swap</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export function ConfirmDiscardDialog({
  onKeep,
  onDiscard,
}: {
  onKeep: () => void
  onDiscard: () => void
}) {
  useBodyScrollLock()
  useEscapeKey(onKeep)
  useFocusRestore()
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label="Discard workout"
      className="fixed inset-0 z-[80] grid place-items-center bg-black/75 p-4"
      onClick={onKeep}
    >
      <div
        className="glass-modal w-full max-w-xs space-y-4 rounded-2xl border border-line bg-card p-5 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-bold text-white">Discard workout?</h3>
        <p className="text-xs text-zinc-400">Any sets logged in this session will be deleted.</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onKeep} className="btn btn-ghost !min-h-10 text-sm">
            Keep
          </button>
          <button type="button" onClick={onDiscard} className="min-h-10 rounded-xl bg-rose-500 text-sm font-semibold text-white">
            Discard
          </button>
        </div>
      </div>
    </div>
  )
}
