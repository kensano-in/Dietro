import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Minus,
  Plus,
  X,
} from 'lucide-react'
import type { Profile, Targets } from '../lib/goals.ts'
import {
  ACTIVITY_OPTIONS,
  DIET_CONDITION_OPTIONS,
  DISABILITY_OPTIONS,
  INJURY_GROUPS,
  INTOLERANCE_OPTIONS,
  buildDietSafetyPlan,
  buildWorkoutSafetyRules,
  loadHealthProfile,
  saveHealthProfile,
  type ActivityId,
  type DietConditionId,
  type DisabilityId,
  type HealthProfile,
  type InjuryId,
  type IntoleranceId,
} from '../lib/healthProfile.ts'
import { useBodyScrollLock, useEscapeKey } from './ui.tsx'

function toggleItem<T extends string>(list: T[], id: T): T[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id]
}

function CheckIndicator({ checked, tone = 'mono' }: { checked: boolean; tone?: 'mono' | 'caution' }) {
  const activeStyle =
    tone === 'caution'
      ? 'border-amber-400 bg-amber-400 text-[#09090b]'
      : 'border-[var(--color-cta-bg)] bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
  return (
    <span
      aria-hidden="true"
      className={`grid size-5 shrink-0 place-items-center rounded-full border transition-colors ${
        checked ? activeStyle : 'border-zinc-600/80 bg-transparent'
      }`}
    >
      {checked && <Check size={12} strokeWidth={3} />}
    </span>
  )
}

function SelectRow({
  label,
  hint,
  checked,
  badge,
  tone = 'mono',
  onToggle,
}: {
  label: string
  hint: string
  checked: boolean
  badge?: string
  tone?: 'mono' | 'caution'
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={onToggle}
      className={`flex min-h-[3.75rem] w-full items-center gap-3.5 px-4 py-3 text-left transition-colors ${
        checked ? 'bg-raised/70' : 'hover:bg-raised/40'
      }`}
    >
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className={`text-[14.5px] font-medium ${checked ? 'text-white' : 'text-zinc-100'}`}>
            {label}
          </span>
          {badge && (
            <span className="text-[11px] font-medium text-amber-400/90">
              {badge}
            </span>
          )}
        </span>
        <span className="mt-0.5 block text-[12.5px] leading-snug text-zinc-400">{hint}</span>
      </span>
      <CheckIndicator checked={checked} tone={tone} />
    </button>
  )
}

function BinaryChoice({
  value,
  noHint,
  yesHint,
  onChange,
}: {
  value: boolean
  noHint: string
  yesHint: string
  onChange: (next: boolean) => void
}) {
  const options = [
    { val: false, title: 'No', hint: noHint },
    { val: true, title: 'Yes', hint: yesHint },
  ] as const

  return (
    <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
      {options.map((opt) => {
        const active = value === opt.val
        return (
          <button
            key={String(opt.val)}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.val)}
            className={`flex min-h-[4.25rem] w-full items-center gap-4 px-4 py-3.5 text-left transition-colors ${
              active ? 'bg-raised/70' : 'hover:bg-raised/40'
            }`}
          >
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-white">{opt.title}</span>
              <span className="mt-0.5 block text-[13px] text-zinc-400">{opt.hint}</span>
            </span>
            <CheckIndicator checked={active} />
          </button>
        )
      })}
    </div>
  )
}

export function HealthScreeningModal({
  mode,
  profile,
  targets,
  onClose,
  onSaved,
  onApplyTargets,
}: {
  mode: 'workout' | 'diet'
  profile: Profile
  targets?: Targets
  onClose: () => void
  onSaved: (saved: HealthProfile, rebuildRoutines?: boolean) => void
  onApplyTargets?: (nextTargets: Targets, fiberGoalG: number) => void
}) {
  useBodyScrollLock()

  const [hp, setHp] = useState<HealthProfile>(() => loadHealthProfile())
  const [step, setStep] = useState(0)
  const [rebuild, setRebuild] = useState(true)
  const [applyDietTargets, setApplyDietTargets] = useState(true)

  const totalSteps = mode === 'workout' ? 4 : 3
  const w = hp.workout
  const d = hp.diet

  const workoutRules = useMemo(() => buildWorkoutSafetyRules(w), [w])
  const dietPlan = useMemo(
    () => (targets ? buildDietSafetyPlan(d, targets, profile.weightKg) : null),
    [d, targets, profile.weightKg],
  )

  function finish() {
    const now = Date.now()
    const next: HealthProfile = mode === 'workout'
      ? {
          ...hp,
          workout: {
            ...w,
            disabilities: w.hasDisability ? w.disabilities : [],
            injuries: w.hasHealthIssue ? w.injuries : [],
            completedAt: now,
          },
        }
      : {
          ...hp,
          diet: {
            ...d,
            completedAt: now,
          },
        }
    saveHealthProfile(next)
    if (mode === 'diet' && applyDietTargets && dietPlan && onApplyTargets) {
      onApplyTargets(dietPlan.adjustedTargets, dietPlan.fiberGoalG)
    }
    onSaved(next, mode === 'workout' && rebuild)
    onClose()
  }

  function skipForNow() {
    const now = Date.now()
    const next: HealthProfile = mode === 'workout'
      ? { ...hp, workout: { ...w, completedAt: w.completedAt ?? now } }
      : { ...hp, diet: { ...d, completedAt: d.completedAt ?? now } }
    saveHealthProfile(next)
    onSaved(next, false)
    onClose()
  }

  useEscapeKey(skipForNow)

  const updateW = (patch: Partial<HealthProfile['workout']>) =>
    setHp((prev) => ({ ...prev, workout: { ...prev.workout, ...patch } }))
  const updateD = (patch: Partial<HealthProfile['diet']>) =>
    setHp((prev) => ({ ...prev, diet: { ...prev.diet, ...patch } }))

  const meta = mode === 'workout'
    ? [
        {
          kicker: 'Mobility',
          title: 'Physical disability or limitation',
          subtitle: 'Used to filter out inaccessible movements and select stable alternatives automatically.',
        },
        {
          kicker: 'Medical & joints',
          title: 'Injuries or health conditions',
          subtitle: 'Covers joints, spine, heart, and blood pressure so loading and intensity stay within safe ranges.',
        },
        {
          kicker: 'Concurrent load',
          title: 'Sports & outside training',
          subtitle: 'We trim overlapping leg and recovery volume so lifting supports your sport rather than competing with it.',
        },
        {
          kicker: 'Review',
          title: 'Your workout safety plan',
          subtitle: 'Private to this device — update anytime inside Settings.',
        },
      ]
    : [
        {
          kicker: 'Allergies',
          title: 'Food intolerances & allergies',
          subtitle: 'Smart Coach substitutes automatically and food search warns before you log a flagged item.',
        },
        {
          kicker: 'Clinical factors',
          title: 'Health & metabolic needs',
          subtitle: 'Shapes fiber targets, sodium reminders, and smarter meal recommendations around your needs.',
        },
        {
          kicker: 'Review',
          title: 'Your nutrition safety plan',
          subtitle: 'Private to this device — update anytime inside Settings.',
        },
      ]

  const current = meta[step]!

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'workout' ? 'Workout health screening' : 'Diet health screening'}
      className="opaque-screen fade-in fixed inset-0 z-[90] flex flex-col pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto flex h-full w-full max-w-md flex-col px-5">
        {/* Minimal editorial top bar */}
        <header className="flex shrink-0 items-center gap-3 pb-3">
          {step > 0 ? (
            <button
              type="button"
              className="icon-btn -ml-2 !size-10"
              aria-label="Back"
              onClick={() => setStep((s) => s - 1)}
            >
              <ArrowLeft size={20} />
            </button>
          ) : (
            <span className="w-8 shrink-0" aria-hidden="true" />
          )}

          <div className="flex flex-1 flex-col items-center gap-1.5">
            <span className="text-[11px] font-medium tracking-wide text-zinc-400 uppercase tabular-nums">
              {mode === 'workout' ? 'Workout safety' : 'Nutrition safety'} · {step + 1} of {totalSteps}
            </span>
            <div className="flex w-36 gap-1" aria-hidden="true">
              {Array.from({ length: totalSteps }).map((_, i) => (
                <span
                  key={i}
                  className={`h-[3px] flex-1 rounded-full transition-colors duration-200 ${
                    i <= step ? 'bg-[var(--color-cta-bg)]' : 'bg-line'
                  }`}
                />
              ))}
            </div>
          </div>

          <button
            type="button"
            className="icon-btn -mr-2 !size-10"
            aria-label="Close"
            onClick={skipForNow}
          >
            <X size={20} />
          </button>
        </header>

        {/* Scrollable body */}
        <div key={`${mode}-${step}`} className="step-in flex-1 touch-pan-y space-y-6 overflow-y-auto overscroll-contain pt-3 pb-8">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold tracking-[0.06em] text-zinc-500 uppercase">
              {current.kicker}
            </p>
            <h2 className="text-[1.6rem] leading-[1.15] font-semibold tracking-[-0.03em] text-white">
              {current.title}
            </h2>
            <p className="text-[13.5px] leading-relaxed text-zinc-400">
              {current.subtitle}
            </p>
          </div>

          {/* ── WORKOUT STEP 0: Physical Disability ── */}
          {mode === 'workout' && step === 0 && (
            <div className="space-y-6">
              <BinaryChoice
                value={w.hasDisability}
                noHint="Standard full-range exercises"
                yesHint="Select mobility or accessibility options"
                onChange={(val) => updateW({ hasDisability: val })}
              />

              {w.hasDisability && (
                <section className="space-y-2.5" aria-label="Mobility options">
                  <div className="flex items-center justify-between px-0.5">
                    <h3 className="text-[11px] font-semibold tracking-[0.06em] text-zinc-500 uppercase">
                      Select all that apply
                    </h3>
                    <span className="text-xs text-zinc-400 tabular-nums">
                      {w.disabilities.length} selected
                    </span>
                  </div>
                  <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
                    {DISABILITY_OPTIONS.map((item) => (
                      <SelectRow
                        key={item.id}
                        label={item.label}
                        hint={item.hint}
                        checked={w.disabilities.includes(item.id)}
                        onToggle={() => updateW({ disabilities: toggleItem<DisabilityId>(w.disabilities, item.id) })}
                      />
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* ── WORKOUT STEP 1: Injuries & Health Issues ── */}
          {mode === 'workout' && step === 1 && (
            <div className="space-y-6">
              <BinaryChoice
                value={w.hasHealthIssue}
                noHint="No current injuries or medical restrictions"
                yesHint="Choose affected joints, spine, or conditions"
                onChange={(val) => updateW({ hasHealthIssue: val })}
              />

              {w.hasHealthIssue && (
                <div className="space-y-6">
                  {INJURY_GROUPS.map((grp) => (
                    <section key={grp.group} className="space-y-2">
                      <h3 className="px-0.5 text-[11px] font-semibold tracking-[0.06em] text-zinc-500 uppercase">
                        {grp.group}
                      </h3>
                      <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
                        {grp.items.map((item) => (
                          <SelectRow
                            key={item.id}
                            label={item.label}
                            hint={item.hint}
                            checked={w.injuries.includes(item.id)}
                            badge={item.highRisk ? 'Clearance advised' : undefined}
                            tone={item.highRisk ? 'caution' : 'mono'}
                            onToggle={() => updateW({ injuries: toggleItem<InjuryId>(w.injuries, item.id) })}
                          />
                        ))}
                      </div>
                    </section>
                  ))}

                  <label className="block space-y-2">
                    <span className="text-[11px] font-semibold tracking-[0.06em] text-zinc-500 uppercase">
                      Additional note (optional)
                    </span>
                    <input
                      className="field !min-h-12"
                      maxLength={200}
                      placeholder="e.g. Left meniscus surgery 6 months ago"
                      value={w.otherNotes}
                      onChange={(e) => updateW({ otherNotes: e.target.value })}
                    />
                  </label>
                </div>
              )}
            </div>
          )}

          {/* ── WORKOUT STEP 2: Sports & Activities ── */}
          {mode === 'workout' && step === 2 && (
            <div className="space-y-5">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[11px] font-semibold tracking-[0.06em] text-zinc-500 uppercase">
                    Activities
                  </span>
                  <span className="text-xs text-zinc-400 tabular-nums">
                    {w.activities.length > 0 ? `${w.activities.length} selected` : 'None selected'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {ACTIVITY_OPTIONS.map((act) => {
                    const checked = w.activities.includes(act.id)
                    return (
                      <button
                        key={act.id}
                        type="button"
                        aria-pressed={checked}
                        onClick={() => updateW({ activities: toggleItem<ActivityId>(w.activities, act.id) })}
                        className={`flex min-h-12 items-center justify-between gap-2 rounded-xl border px-3.5 text-[13.5px] font-medium transition-colors ${
                          checked
                            ? 'border-[var(--color-cta-bg)] bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
                            : 'border-line bg-card text-zinc-200 hover:bg-white/[0.03]'
                        }`}
                      >
                        <span className="truncate">{act.label}</span>
                        {checked && <Check size={14} strokeWidth={3} className="shrink-0" />}
                      </button>
                    )
                  })}
                </div>
              </div>

              {w.activities.length > 0 && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">Weekly volume</p>
                    <p className="mt-0.5 text-xs text-zinc-400">Balances leg day &amp; recovery load</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      className="icon-btn !size-9 rounded-lg border border-line bg-raised"
                      aria-label="Decrease hours"
                      onClick={() => updateW({ activityHoursPerWeek: Math.max(0, w.activityHoursPerWeek - 1) })}
                    >
                      <Minus size={15} />
                    </button>
                    <span className="w-11 text-center text-sm font-semibold text-white tabular-nums">
                      {w.activityHoursPerWeek}h
                    </span>
                    <button
                      type="button"
                      className="icon-btn !size-9 rounded-lg border border-line bg-raised"
                      aria-label="Increase hours"
                      onClick={() => updateW({ activityHoursPerWeek: Math.min(25, w.activityHoursPerWeek + 1) })}
                    >
                      <Plus size={15} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── WORKOUT STEP 3: Summary & Medical Notice ── */}
          {mode === 'workout' && step === 3 && (
            <div className="space-y-5">
              {workoutRules.medicalClearanceRequired && (
                <div role="alert" className="flex items-start gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] px-4 py-3.5">
                  <AlertTriangle size={17} className="mt-0.5 shrink-0 text-amber-400" />
                  <p className="text-[12.5px] leading-relaxed text-zinc-200">
                    Because you flagged a heart, blood pressure, spinal, joint, or balance condition, confirm clearance with a doctor or physiotherapist before starting new training.
                  </p>
                </div>
              )}

              {/* Specification sheet metrics */}
              <div className="grid grid-cols-3 divide-x divide-line overflow-hidden rounded-2xl border border-line bg-card tabular-nums">
                <div className="px-3 py-3.5 text-center">
                  <p className="text-[11px] font-medium text-zinc-500 uppercase">Intensity</p>
                  <p className="mt-1 text-sm font-semibold text-white capitalize">{workoutRules.intensityCap}</p>
                </div>
                <div className="px-3 py-3.5 text-center">
                  <p className="text-[11px] font-medium text-zinc-500 uppercase">Min rest</p>
                  <p className="mt-1 text-sm font-semibold text-white">{workoutRules.minRestSec}s</p>
                </div>
                <div className="px-3 py-3.5 text-center">
                  <p className="text-[11px] font-medium text-zinc-500 uppercase">Volume</p>
                  <p className="mt-1 text-sm font-semibold text-white">{Math.round(workoutRules.volumeMultiplier * 100)}%</p>
                </div>
              </div>

              <section className="overflow-hidden rounded-2xl border border-line bg-card">
                <div className="border-b border-line px-4 py-2.5">
                  <h3 className="text-[11px] font-semibold tracking-[0.06em] text-zinc-500 uppercase">
                    Plan adaptations
                  </h3>
                </div>
                <ul className="divide-y divide-line">
                  {workoutRules.scienceNotes.map((n, i) => (
                    <li key={i} className="flex items-start gap-3 px-4 py-3 text-[13px] leading-relaxed text-zinc-300">
                      <Check size={14} strokeWidth={2.5} className="mt-1 shrink-0 text-zinc-400" />
                      <span>{n}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <div className="overflow-hidden rounded-2xl border border-line bg-card">
                <SelectRow
                  label="Apply safety swaps to my program"
                  hint="Rebuilds generated routines with safe alternatives"
                  checked={rebuild}
                  onToggle={() => setRebuild((v) => !v)}
                />
              </div>

              <p className="text-[11.5px] leading-relaxed text-zinc-500">
                Educational guidance aligned with ACSM &amp; PAR-Q+ screening principles — not medical advice or diagnosis.
              </p>
            </div>
          )}

          {/* ── DIET STEP 0: Intolerances & Allergies ── */}
          {mode === 'diet' && step === 0 && (
            <section className="space-y-2.5" aria-label="Food intolerances and allergies">
              <div className="flex items-center justify-between px-0.5">
                <h3 className="text-[11px] font-semibold tracking-[0.06em] text-zinc-500 uppercase">
                  Common triggers
                </h3>
                <span className="text-xs text-zinc-400 tabular-nums">
                  {d.intolerances.length > 0 ? `${d.intolerances.length} selected` : 'None selected'}
                </span>
              </div>
              <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
                {INTOLERANCE_OPTIONS.map((item) => (
                  <SelectRow
                    key={item.id}
                    label={item.label}
                    hint={item.hint}
                    checked={d.intolerances.includes(item.id)}
                    onToggle={() => updateD({ intolerances: toggleItem<IntoleranceId>(d.intolerances, item.id) })}
                  />
                ))}
              </div>
            </section>
          )}

          {/* ── DIET STEP 1: Clinical & Metabolic Conditions ── */}
          {mode === 'diet' && step === 1 && (
            <section className="space-y-2.5" aria-label="Health and clinical needs">
              <div className="flex items-center justify-between px-0.5">
                <h3 className="text-[11px] font-semibold tracking-[0.06em] text-zinc-500 uppercase">
                  Health factors
                </h3>
                <span className="text-xs text-zinc-400 tabular-nums">
                  {d.conditions.length > 0 ? `${d.conditions.length} selected` : 'None selected'}
                </span>
              </div>
              <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
                {DIET_CONDITION_OPTIONS.map((item) => (
                  <SelectRow
                    key={item.id}
                    label={item.label}
                    hint={item.hint}
                    checked={d.conditions.includes(item.id)}
                    tone="caution"
                    onToggle={() => updateD({ conditions: toggleItem<DietConditionId>(d.conditions, item.id) })}
                  />
                ))}
              </div>
            </section>
          )}

          {/* ── DIET STEP 2: Summary ── */}
          {mode === 'diet' && step === 2 && dietPlan && (
            <div className="space-y-5">
              {dietPlan.medicalNote && (
                <div role="alert" className="flex items-start gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] px-4 py-3.5">
                  <AlertTriangle size={17} className="mt-0.5 shrink-0 text-amber-400" />
                  <p className="text-[12.5px] leading-relaxed text-zinc-200">{dietPlan.medicalNote}</p>
                </div>
              )}

              <section className="overflow-hidden rounded-2xl border border-line bg-card">
                <div className="border-b border-line px-4 py-2.5">
                  <h3 className="text-[11px] font-semibold tracking-[0.06em] text-zinc-500 uppercase">
                    Active guardrails
                  </h3>
                </div>
                {dietPlan.rules.length > 0 ? (
                  <ul className="divide-y divide-line">
                    {dietPlan.rules.map((r, i) => (
                      <li key={i} className="flex items-start gap-3 px-4 py-3 text-[13px] leading-relaxed text-zinc-300">
                        <Check size={14} strokeWidth={2.5} className="mt-1 shrink-0 text-zinc-400" />
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="px-4 py-4 text-[13px] leading-relaxed text-zinc-400">
                    No restrictions selected — balanced macros and a 30g/day fiber baseline apply.
                  </p>
                )}
              </section>

              {targets && dietPlan.rules.length > 0 && (
                <div className="overflow-hidden rounded-2xl border border-line bg-card">
                  <SelectRow
                    label="Update daily fiber & macro targets"
                    hint={`P ${dietPlan.adjustedTargets.proteinG}g · C ${dietPlan.adjustedTargets.carbsG}g · F ${dietPlan.adjustedTargets.fatG}g · Fiber ${dietPlan.fiberGoalG}g · Water ${dietPlan.adjustedTargets.waterMl}ml`}
                    checked={applyDietTargets}
                    onToggle={() => setApplyDietTargets((v) => !v)}
                  />
                </div>
              )}

              <p className="text-[11.5px] leading-relaxed text-zinc-500">
                Educational nutrition guidance (AHA / ADA / DASH aligned) — not medical treatment.
              </p>
            </div>
          )}
        </div>

        {/* Clean opaque bottom action bar */}
        <footer className="flex shrink-0 gap-2.5 border-t border-line pt-3.5">
          <button type="button" className="btn btn-ghost flex-1 !min-h-[3.1rem]" onClick={skipForNow}>
            Skip
          </button>
          {step < totalSteps - 1 ? (
            <button type="button" className="btn btn-primary flex-[1.7] !min-h-[3.1rem]" onClick={() => setStep((s) => s + 1)}>
              <span>Continue</span>
              <ArrowRight size={16} />
            </button>
          ) : (
            <button type="button" className="btn btn-primary flex-[1.7] !min-h-[3.1rem]" onClick={finish}>
              <span>Save &amp; Apply</span>
              <Check size={16} strokeWidth={2.5} />
            </button>
          )}
        </footer>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal
}
