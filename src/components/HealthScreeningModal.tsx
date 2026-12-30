import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  HeartPulse,
  Minus,
  Plus,
  ShieldCheck,
  UtensilsCrossed,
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

function toggleItem<T extends string>(list: T[], id: T): T[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id]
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

  const updateW = (patch: Partial<HealthProfile['workout']>) =>
    setHp((prev) => ({ ...prev, workout: { ...prev.workout, ...patch } }))
  const updateD = (patch: Partial<HealthProfile['diet']>) =>
    setHp((prev) => ({ ...prev, diet: { ...prev.diet, ...patch } }))

  const titles = mode === 'workout'
    ? [
        'Any physical disability?',
        'Any injuries or health issues?',
        'Other sports & activities',
        'Your safe workout plan',
      ]
    : [
        'Food intolerances & allergies',
        'Health & clinical needs',
        'Your safe nutrition plan',
      ]

  const Icon = mode === 'workout' ? HeartPulse : UtensilsCrossed

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'workout' ? 'Workout health screening' : 'Diet health screening'}
      className="fixed inset-0 z-50 flex flex-col bg-black/95 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto flex h-full w-full max-w-md flex-col px-4">
        {/* Top bar */}
        <header className="flex items-center gap-2 pb-3">
          {step > 0 ? (
            <button
              type="button"
              className="icon-btn"
              aria-label="Back"
              onClick={() => setStep((s) => s - 1)}
            >
              <ArrowLeft size={20} />
            </button>
          ) : (
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent/14 text-accent">
              <Icon size={20} />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-zinc-400">
              {mode === 'workout' ? 'Workout safety check' : 'Diet & allergy check'} · {step + 1}/{totalSteps}
            </p>
            <h2 className="truncate text-lg font-bold text-white">{titles[step]}</h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close"
            onClick={skipForNow}
          >
            <X size={20} />
          </button>
        </header>

        {/* Progress line */}
        <div className="mb-4 flex gap-1.5" aria-hidden="true">
          {Array.from({ length: totalSteps }).map((_, i) => (
            <span
              key={i}
              className={`h-1 flex-1 rounded-full transition-colors ${i <= step ? 'bg-accent' : 'bg-raised'}`}
            />
          ))}
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-4 overflow-y-auto pb-6">
          {/* ── WORKOUT STEP 0: Physical Disability ── */}
          {mode === 'workout' && step === 0 && (
            <>
              <p className="text-sm leading-relaxed text-zinc-400">
                Do you have any physical disability or mobility limitation? This helps us pick safe, accessible exercises automatically.
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {([
                  { val: false, label: 'No', hint: 'Standard full-range exercises' },
                  { val: true, label: 'Yes', hint: 'Show mobility options' },
                ] as const).map((opt) => {
                  const active = w.hasDisability === opt.val
                  return (
                    <button
                      key={String(opt.val)}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateW({ hasDisability: opt.val })}
                      className={`card flex min-h-20 flex-col items-start justify-center gap-0.5 text-left !p-3.5 ${
                        active ? '!border-accent bg-accent/10' : ''
                      }`}
                    >
                      <span className="flex w-full items-center justify-between text-base font-bold text-white">
                        {opt.label}
                        {active && <Check size={16} strokeWidth={3} className="text-accent" />}
                      </span>
                      <span className="text-xs text-zinc-400">{opt.hint}</span>
                    </button>
                  )
                })}
              </div>

              {w.hasDisability && (
                <div className="space-y-2 pt-1">
                  <p className="text-xs font-medium text-zinc-400">Select all that apply</p>
                  {DISABILITY_OPTIONS.map((item) => {
                    const checked = w.disabilities.includes(item.id)
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={checked}
                        onClick={() => updateW({ disabilities: toggleItem<DisabilityId>(w.disabilities, item.id) })}
                        className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors ${
                          checked ? 'border-accent bg-accent/10' : 'border-line bg-card'
                        }`}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-white">{item.label}</span>
                          <span className="block text-xs text-zinc-400">{item.hint}</span>
                        </span>
                        <span className={`grid size-6 shrink-0 place-items-center rounded-full border ${checked ? 'border-accent bg-accent text-[#03150e]' : 'border-zinc-600'}`}>
                          {checked && <Check size={13} strokeWidth={3} />}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </>
          )}

          {/* ── WORKOUT STEP 1: Injuries & Health Issues (Lower -> Core -> Upper -> Systemic) ── */}
          {mode === 'workout' && step === 1 && (
            <>
              <p className="text-sm leading-relaxed text-zinc-400">
                Any physical problem, joint injury, or health condition (heart, blood pressure, ACL, back, shoulder, etc.)?
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {([
                  { val: false, label: 'No', hint: 'No current injuries or conditions' },
                  { val: true, label: 'Yes', hint: 'Choose from lower to upper body' },
                ] as const).map((opt) => {
                  const active = w.hasHealthIssue === opt.val
                  return (
                    <button
                      key={String(opt.val)}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateW({ hasHealthIssue: opt.val })}
                      className={`card flex min-h-20 flex-col items-start justify-center gap-0.5 text-left !p-3.5 ${
                        active ? '!border-accent bg-accent/10' : ''
                      }`}
                    >
                      <span className="flex w-full items-center justify-between text-base font-bold text-white">
                        {opt.label}
                        {active && <Check size={16} strokeWidth={3} className="text-accent" />}
                      </span>
                      <span className="text-xs text-zinc-400">{opt.hint}</span>
                    </button>
                  )
                })}
              </div>

              {w.hasHealthIssue && (
                <div className="space-y-4 pt-1">
                  {INJURY_GROUPS.map((grp) => (
                    <div key={grp.group} className="space-y-2">
                      <h3 className="px-0.5 text-xs font-semibold text-zinc-400">{grp.group}</h3>
                      {grp.items.map((item) => {
                        const checked = w.injuries.includes(item.id)
                        return (
                          <button
                            key={item.id}
                            type="button"
                            aria-pressed={checked}
                            onClick={() => updateW({ injuries: toggleItem<InjuryId>(w.injuries, item.id) })}
                            className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors ${
                              checked
                                ? item.highRisk
                                  ? 'border-amber-400/70 bg-amber-500/12'
                                  : 'border-accent bg-accent/10'
                                : 'border-line bg-card'
                            }`}
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-semibold text-white">{item.label}</span>
                              <span className="block text-xs text-zinc-400">{item.hint}</span>
                            </span>
                            <span className={`grid size-6 shrink-0 place-items-center rounded-full border ${
                              checked
                                ? item.highRisk
                                  ? 'border-amber-400 bg-amber-400 text-[#03150e]'
                                  : 'border-accent bg-accent text-[#03150e]'
                                : 'border-zinc-600'
                            }`}>
                              {checked && <Check size={13} strokeWidth={3} />}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  ))}
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-zinc-400">Any other injury or note (optional)</span>
                    <input
                      className="field"
                      maxLength={200}
                      placeholder="e.g. Left meniscus surgery 6 months ago"
                      value={w.otherNotes}
                      onChange={(e) => updateW({ otherNotes: e.target.value })}
                    />
                  </label>
                </div>
              )}
            </>
          )}

          {/* ── WORKOUT STEP 2: Sports & Activities ── */}
          {mode === 'workout' && step === 2 && (
            <>
              <p className="text-sm leading-relaxed text-zinc-400">
                Do you play sports or do other activities outside lifting? We trim overlapping volume so you stay fresh and avoid overtraining.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {ACTIVITY_OPTIONS.map((act) => {
                  const checked = w.activities.includes(act.id)
                  return (
                    <button
                      key={act.id}
                      type="button"
                      aria-pressed={checked}
                      onClick={() => updateW({ activities: toggleItem<ActivityId>(w.activities, act.id) })}
                      className={`flex min-h-12 items-center justify-between gap-2 rounded-2xl border px-3.5 text-sm font-medium transition-colors ${
                        checked ? 'border-accent bg-accent/12 text-white' : 'border-line bg-card text-zinc-300'
                      }`}
                    >
                      <span className="truncate">{act.label}</span>
                      {checked && <Check size={15} strokeWidth={3} className="shrink-0 text-accent" />}
                    </button>
                  )
                })}
              </div>

              {w.activities.length > 0 && (
                <div className="card flex items-center justify-between gap-3 !p-3.5">
                  <div>
                    <p className="text-sm font-semibold text-white">Weekly sport / cardio time</p>
                    <p className="text-xs text-zinc-400">Helps balance leg-day &amp; recovery volume</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="icon-btn !size-10 rounded-xl bg-raised"
                      aria-label="Decrease hours"
                      onClick={() => updateW({ activityHoursPerWeek: Math.max(0, w.activityHoursPerWeek - 1) })}
                    >
                      <Minus size={16} />
                    </button>
                    <span className="w-12 text-center text-sm font-bold text-white tabular-nums">
                      {w.activityHoursPerWeek}h
                    </span>
                    <button
                      type="button"
                      className="icon-btn !size-10 rounded-xl bg-raised"
                      aria-label="Increase hours"
                      onClick={() => updateW({ activityHoursPerWeek: Math.min(25, w.activityHoursPerWeek + 1) })}
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {/* ── WORKOUT STEP 3: Summary & Medical Notice ── */}
          {mode === 'workout' && step === 3 && (
            <>
              {workoutRules.medicalClearanceRequired && (
                <div role="alert" className="card flex items-start gap-2.5 !border-amber-400/50 bg-amber-500/10 !p-3.5">
                  <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-400" />
                  <p className="text-xs leading-relaxed text-zinc-200">
                    Because you selected a heart, blood pressure, spinal, joint, or balance condition, please get clearance from a doctor, cardiologist, or physiotherapist before starting new training. Stop immediately for chest pain, dizziness, or sharp joint pain.
                  </p>
                </div>
              )}

              <section className="card space-y-2.5 !p-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck size={18} className="text-accent" />
                  <h3 className="text-sm font-bold text-white">How your plan will adapt</h3>
                </div>
                <ul className="space-y-2 text-xs leading-relaxed text-zinc-300">
                  {workoutRules.scienceNotes.map((n, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <Check size={14} className="mt-0.5 shrink-0 text-accent" />
                      <span>{n}</span>
                    </li>
                  ))}
                </ul>
                <div className="border-t border-line pt-2.5 text-xs text-zinc-400 tabular-nums">
                  Intensity cap: <strong className="text-white">{workoutRules.intensityCap}</strong> · Min rest: <strong className="text-white">{workoutRules.minRestSec}s</strong> · Volume: <strong className="text-white">{Math.round(workoutRules.volumeMultiplier * 100)}%</strong>
                </div>
              </section>

              <button
                type="button"
                aria-pressed={rebuild}
                onClick={() => setRebuild((v) => !v)}
                className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-colors ${
                  rebuild ? 'border-accent bg-accent/10' : 'border-line bg-card'
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-white">Apply safety swaps to my program</span>
                  <span className="block text-xs text-zinc-400">Rebuilds generated program routines with safe alternatives</span>
                </span>
                <span className={`grid size-6 shrink-0 place-items-center rounded-full border ${rebuild ? 'border-accent bg-accent text-[#03150e]' : 'border-zinc-600'}`}>
                  {rebuild && <Check size={13} strokeWidth={3} />}
                </span>
              </button>

              <p className="text-[11px] leading-relaxed text-zinc-500">
                Educational guidance inspired by ACSM &amp; PAR-Q+ screening principles — not medical advice or diagnosis. Saved privately on this device.
              </p>
            </>
          )}

          {/* ── DIET STEP 0: Intolerances & Allergies ── */}
          {mode === 'diet' && step === 0 && (
            <>
              <p className="text-sm leading-relaxed text-zinc-400">
                Select any food intolerances or allergies. Smart Coach swaps suggestions automatically and Food Search warns you before logging.
              </p>
              <div className="space-y-2">
                {INTOLERANCE_OPTIONS.map((item) => {
                  const checked = d.intolerances.includes(item.id)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={checked}
                      onClick={() => updateD({ intolerances: toggleItem<IntoleranceId>(d.intolerances, item.id) })}
                      className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors ${
                        checked ? 'border-accent bg-accent/10' : 'border-line bg-card'
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-white">{item.label}</span>
                        <span className="block text-xs text-zinc-400">{item.hint}</span>
                      </span>
                      <span className={`grid size-6 shrink-0 place-items-center rounded-full border ${checked ? 'border-accent bg-accent text-[#03150e]' : 'border-zinc-600'}`}>
                        {checked && <Check size={13} strokeWidth={3} />}
                      </span>
                    </button>
                  )
                })}
              </div>
            </>
          )}

          {/* ── DIET STEP 1: Clinical & Metabolic Conditions ── */}
          {mode === 'diet' && step === 1 && (
            <>
              <p className="text-sm leading-relaxed text-zinc-400">
                Any health factors we should factor into your calories, fiber, and food suggestions?
              </p>
              <div className="space-y-2">
                {DIET_CONDITION_OPTIONS.map((item) => {
                  const checked = d.conditions.includes(item.id)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={checked}
                      onClick={() => updateD({ conditions: toggleItem<DietConditionId>(d.conditions, item.id) })}
                      className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors ${
                        checked ? 'border-amber-400/70 bg-amber-500/10' : 'border-line bg-card'
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-white">{item.label}</span>
                        <span className="block text-xs text-zinc-400">{item.hint}</span>
                      </span>
                      <span className={`grid size-6 shrink-0 place-items-center rounded-full border ${checked ? 'border-amber-400 bg-amber-400 text-[#03150e]' : 'border-zinc-600'}`}>
                        {checked && <Check size={13} strokeWidth={3} />}
                      </span>
                    </button>
                  )
                })}
              </div>
            </>
          )}

          {/* ── DIET STEP 2: Summary ── */}
          {mode === 'diet' && step === 2 && dietPlan && (
            <>
              {dietPlan.medicalNote && (
                <div role="alert" className="card flex items-start gap-2.5 !border-amber-400/50 bg-amber-500/10 !p-3.5">
                  <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-400" />
                  <p className="text-xs leading-relaxed text-zinc-200">{dietPlan.medicalNote}</p>
                </div>
              )}

              <section className="card space-y-2.5 !p-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck size={18} className="text-accent" />
                  <h3 className="text-sm font-bold text-white">Your nutrition guardrails</h3>
                </div>
                {dietPlan.rules.length > 0 ? (
                  <ul className="space-y-2 text-xs leading-relaxed text-zinc-300">
                    {dietPlan.rules.map((r, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <Check size={14} className="mt-0.5 shrink-0 text-accent" />
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-zinc-400">No restrictions selected — balanced evidence-based macros and 30g/day fiber target apply.</p>
                )}
              </section>

              {targets && (dietPlan.rules.length > 0) && (
                <button
                  type="button"
                  aria-pressed={applyDietTargets}
                  onClick={() => setApplyDietTargets((v) => !v)}
                  className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-colors ${
                    applyDietTargets ? 'border-accent bg-accent/10' : 'border-line bg-card'
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-white">Update daily fiber &amp; macro targets</span>
                    <span className="block text-xs text-zinc-400 tabular-nums">
                      P {dietPlan.adjustedTargets.proteinG}g · C {dietPlan.adjustedTargets.carbsG}g · F {dietPlan.adjustedTargets.fatG}g · Fiber {dietPlan.fiberGoalG}g · Water {dietPlan.adjustedTargets.waterMl}ml
                    </span>
                  </span>
                  <span className={`grid size-6 shrink-0 place-items-center rounded-full border ${applyDietTargets ? 'border-accent bg-accent text-[#03150e]' : 'border-zinc-600'}`}>
                    {applyDietTargets && <Check size={13} strokeWidth={3} />}
                  </span>
                </button>
              )}

              <p className="text-[11px] leading-relaxed text-zinc-500">
                Educational nutrition guidance (AHA / ADA / DASH aligned) — not medical treatment. Saved privately on this device.
              </p>
            </>
          )}
        </div>

        {/* Sticky footer */}
        <footer className="flex gap-2 border-t border-line pt-3">
          <button type="button" className="btn btn-ghost flex-1" onClick={skipForNow}>
            Skip
          </button>
          {step < totalSteps - 1 ? (
            <button type="button" className="btn btn-primary flex-[1.6]" onClick={() => setStep((s) => s + 1)}>
              Continue
            </button>
          ) : (
            <button type="button" className="btn btn-primary flex-[1.6]" onClick={finish}>
              Save &amp; Apply
            </button>
          )}
        </footer>
      </div>
    </div>
  )
}
