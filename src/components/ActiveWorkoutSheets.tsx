import { AlertTriangle, Plus, Trophy, X } from 'lucide-react'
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
  formatWorkoutDuration,
  getTrainedMuscles,
} from '../lib/workoutMath.ts'
import { ExerciseRowThumb } from './ExerciseDemoStage.tsx'
import { DualMusclePreview, SLUG_LABEL } from './MuscleSvg.tsx'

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
  customExercises,
  unit,
  gender,
  onDone,
}: {
  summary: WorkoutSession
  customExercises: ExerciseDef[]
  unit: WeightUnitPref
  gender: 'male' | 'female'
  onDone: () => void
}) {
  const trained = getTrainedMuscles(summary.exercises, customExercises, true)
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Workout complete"
      className="fixed inset-0 z-50 flex flex-col justify-between bg-black p-5 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-white"
    >
      <div className="mx-auto w-full max-w-md space-y-5 text-center">
        <div className="mx-auto grid size-16 place-items-center rounded-full bg-accent/20 text-accent">
          <Trophy size={30} />
        </div>
        <div>
          <h2 className="text-2xl font-bold">Workout Complete!</h2>
          <p className="mt-1 text-sm text-zinc-400">{summary.name}</p>
        </div>
        <div className="card grid grid-cols-2 divide-x divide-y divide-line overflow-hidden !p-0 text-left">
          <div className="p-4">
            <p className="text-xs text-zinc-400">Duration</p>
            <p className="mt-1 text-lg font-bold tabular-nums">{formatWorkoutDuration(summary.durationSec)}</p>
          </div>
          <div className="p-4">
            <p className="text-xs text-zinc-400">Volume</p>
            <p className="mt-1 text-lg font-bold tabular-nums">{formatVolume(summary.totalVolumeKg, unit)}</p>
          </div>
          <div className="p-4">
            <p className="text-xs text-zinc-400">Completed Sets</p>
            <p className="mt-1 text-lg font-bold tabular-nums">{summary.completedSets}</p>
          </div>
          <div className="p-4">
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
        <button type="button" onClick={onDone} className="btn btn-primary w-full !min-h-12">
          Done
        </button>
      </div>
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
                  <span className="size-2.5 rounded-full bg-accent" /> Primary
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
                <div className="flex items-start justify-between gap-3 rounded-2xl border border-accent/40 bg-accent/14 p-3.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-accent">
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
                          {overWarn && <span className="ml-1.5 text-[10px] font-semibold text-rose-400">High wk load</span>}
                        </span>
                        <span className="text-zinc-400 tabular-nums">
                          {item.primarySets > 0 ? `${item.primarySets} primary` : `${item.secondarySets} secondary`}
                          {item.completedSets > 0 ? ` · ${item.completedSets} done` : ''}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-raised">
                        <div
                          className={`h-full rounded-full ${overWarn ? 'bg-rose-500' : item.primarySets > 0 ? 'bg-accent' : 'bg-info/60'}`}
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
                className="btn btn-ghost mt-2 w-full text-xs text-accent"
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
  return (
    <div className="fixed inset-0 z-60 flex items-end bg-black/75" onClick={onClose}>
      <div
        className="sheet-up glass-modal mx-auto w-full max-w-md space-y-4 rounded-t-3xl border-t border-line bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-white">Workout Settings</h3>
          <button type="button" onClick={onClose} aria-label="Close settings" className="grid size-9 place-items-center rounded-full text-zinc-400 hover:bg-raised">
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
                className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${unit === u ? 'bg-accent text-[#03150e]' : 'text-zinc-400'}`}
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
            onClick={onToggleAutoRest}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${autoRest ? 'bg-accent' : 'bg-line'}`}
          >
            <span className={`inline-block size-4 rounded-full bg-white transition-transform ${autoRest ? 'translate-x-6' : 'translate-x-1'}`} />
          </button>
        </div>
        <div className="flex items-center justify-between py-1">
          <div>
            <p className="text-sm text-zinc-200">Show RPE Column</p>
            <p className="text-[11px] text-zinc-500">Rate effort 5–10 for smarter overload cues</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={showRpe}
            onClick={onToggleShowRpe}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${showRpe ? 'bg-accent' : 'bg-line'}`}
          >
            <span className={`inline-block size-4 rounded-full bg-white transition-transform ${showRpe ? 'translate-x-6' : 'translate-x-1'}`} />
          </button>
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
                <span className="shrink-0 text-xs font-semibold text-accent">Swap</span>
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
  return (
    <div className="fixed inset-0 z-60 grid place-items-center bg-black/75 p-4" onClick={onKeep}>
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
