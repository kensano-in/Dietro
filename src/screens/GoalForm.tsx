import { useState } from 'react'
import { ACTIVITY, ProfileSchema, TargetsSchema, bmi, computeTargets, tdee, type Profile, type Targets } from '../lib/goals.ts'
import { DobInput } from '../components/DobInput.tsx'
import { Choice } from '../components/Choice.tsx'
import { ageFrom, toKg, toUnit, weightUnit } from '../lib/units.ts'
import { Field, NumberInput, Segmented } from '../components/ui.tsx'

const START: Profile = { age: 25, sex: 'male', heightCm: 170, weightKg: 70, activity: 'light', goal: 'maintain' }

export function GoalForm({ initial, submitLabel, onSave }: {
  initial?: { profile: Profile; targets: Targets }; submitLabel: string
  onSave: (p: Profile, t: Targets) => void | Promise<void>
}) {
  const [profile, setProfile] = useState<Profile>(initial?.profile ?? START)
  const [manual, setManual] = useState<Targets | null>(() =>
    initial && JSON.stringify(computeTargets(initial.profile)) !== JSON.stringify(initial.targets) ? initial.targets : null)

  const [step, setStep] = useState(1)
  const hide = (n: number) => !initial && step !== n
  const [wu, setWu] = useState(weightUnit)
  const [hu, setHu] = useState(() => (localStorage.getItem('hUnit') === 'ft' ? 'ft' : 'cm'))
  const inches = Math.round(profile.heightCm / 2.54)
  const setFt = (ft: number, inch: number) => set('heightCm', Math.round((ft * 12 + inch) * 2.54))
  const valid = ProfileSchema.safeParse(profile)
  const targets = manual ?? (valid.success ? computeTargets(profile) : null)
  const targetsOk = targets !== null && TargetsSchema.safeParse(targets).success
  const underweight = valid.success && bmi(profile) < 18.5
  const macroKcal = targets ? targets.proteinG * 4 + targets.carbsG * 4 + targets.fatG * 9 : 0
  const gap = targets ? macroKcal - targets.calories : 0
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setProfile((p) => ({ ...p, [k]: v }))

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (valid.success && targetsOk) void onSave(profile, targets) }}>
      {!initial && (
        <div className="flex gap-1" aria-label={`Step ${step} of 3`}>
          {[1, 2, 3].map((n) => <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= step ? 'bg-[var(--color-cta-bg)]' : 'bg-raised'}`} />)}
        </div>
      )}
      <div className="space-y-4" hidden={hide(1)}>
      <h2 className="font-bold">1. Body</h2>
      <Field label="Your name (optional)">
        <input
          type="text"
          className="field"
          maxLength={40}
          placeholder="e.g. Arjun or Priya"
          value={profile.name ?? ''}
          onChange={(e) => set('name', e.target.value)}
        />
      </Field>
      <Segmented label="Sex" value={profile.sex} onChange={(v) => set('sex', v)}
        options={[{ id: 'male', label: 'Male' }, { id: 'female', label: 'Female' }]} />
      <div>
        <p className="mb-1 text-xs text-zinc-400">Date of birth (age {profile.age} yrs)</p>
        <DobInput value={profile.dob ?? ''} onChange={(dob) => setProfile((p) => ({ ...p, dob, age: ageFrom(dob) }))} />
      </div>
      <Segmented label="Height unit" value={hu} onChange={(v) => { localStorage.setItem('hUnit', v); setHu(v) }}
        options={[{ id: 'cm', label: 'cm' }, { id: 'ft', label: 'ft / in' }]} />
      {hu === 'cm'
        ? <Field label="Height (cm)"><NumberInput label="Height in cm" value={profile.heightCm} onChange={(v) => set('heightCm', v)} /></Field>
        : (
          <div className="grid grid-cols-2 gap-2">
            <Field label="Feet"><NumberInput label="Feet" value={Math.floor(inches / 12)} onChange={(v) => setFt(v, inches % 12)} /></Field>
            <Field label="Inches"><NumberInput label="Inches" value={inches % 12} onChange={(v) => setFt(Math.floor(inches / 12), Math.min(11, v))} /></Field>
          </div>
        )}
      <Segmented label="Weight unit" value={wu} onChange={(v) => { localStorage.setItem('wUnit', v); setWu(v) }}
        options={[{ id: 'kg', label: 'kg' }, { id: 'lbs', label: 'lbs' }]} />
      <Field label={`Weight (${wu})`}><NumberInput key={wu} label={`Weight in ${wu}`} value={toUnit(profile.weightKg, wu)} onChange={(v) => set('weightKg', toKg(v, wu))} /></Field>
      </div>
      <div className="space-y-4" hidden={hide(2)}>
      <h2 className="font-bold">2. Activity and goal</h2>
      <Choice label="Activity level" value={profile.activity} options={ACTIVITY} onChange={(v) => set('activity', v)} />
      <Choice label="Diet" value={profile.diet ?? 'nonveg'} onChange={(v) => { localStorage.setItem('veg', v === 'veg' || v === 'jain' ? '1' : '0'); set('diet', v) }}
        options={[{ id: 'nonveg', label: 'Non-veg' }, { id: 'egg', label: 'Eggetarian' }, { id: 'veg', label: 'Veg' }, { id: 'jain', label: 'Jain' }]} />
      <Segmented label="Goal" value={profile.goal} onChange={(v) => set('goal', v)}
        options={[{ id: 'lose', label: 'Lose' }, { id: 'maintain', label: 'Maintain' }, { id: 'gain', label: 'Gain' }]} />

      </div>

      {!valid.success && <p role="alert" className="text-sm text-carbs">Targets are for adults: age 18–100, height 120–230 cm (3′11″–7′6″), weight 35–300 kg (77–661 lbs).</p>}
      {underweight && profile.goal === 'lose' && (
        <p role="alert" className="text-sm text-carbs">Your BMI is under 18.5, so no calorie deficit is applied. A doctor or dietitian can advise you.</p>
      )}

      {targets && !hide(3) && (
        <div className="card space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="font-bold">3. Daily targets</h2>
            {valid.success && <span className="text-xs text-zinc-500 tabular-nums">TDEE ≈ {tdee(profile)} kcal</span>}
          </div>
          <div className="flex h-3 overflow-hidden rounded-full bg-raised" aria-label="Macro ratio: protein, carbs, fat">
            {([[targets.proteinG * 4, '#3987e5'], [targets.carbsG * 4, '#c98500'], [targets.fatG * 9, '#ec4899']] as const).map(([k, c]) => (
              <span key={c} style={{ background: c, width: `${(k / (macroKcal || 1)) * 100}%` }} />
            ))}
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm text-zinc-300">
            <input type="checkbox" className="size-5 accent-accent" checked={manual !== null}
              onChange={(e) => setManual(e.target.checked ? targets : null)} />
            Set targets manually
          </label>
          <div className="grid grid-cols-2 gap-2">
            {([['calories', 'Calories (kcal)'], ['proteinG', 'Protein (g)'], ['carbsG', 'Carbs (g)'], ['fatG', 'Fat (g)'], ['waterMl', 'Water (ml)']] as const).map(([k, label]) => (
              <Field key={k} label={label}>
                {manual
                  ? <NumberInput label={label} value={manual[k]} onChange={(v) => setManual((m) => m && { ...m, [k]: Math.round(v) })} />
                  : <output className="field flex items-center tabular-nums">{targets[k]}</output>}
              </Field>
            ))}
          </div>
          {manual && Math.abs(gap) > 50 && (
            <div role="status" className="space-y-2 rounded-xl border border-carbs/50 p-3 text-sm">
              <p>Your macros add up to {macroKcal} kcal, {Math.abs(gap)} {gap > 0 ? 'more' : 'less'} than your calorie target.</p>
              <button type="button" className="btn btn-ghost w-full"
                onClick={() => setManual({ ...manual, carbsG: Math.max(0, Math.round((manual.calories - manual.proteinG * 4 - manual.fatG * 9) / 4)) })}>
                Adjust carbs to match
              </button>
            </div>
          )}
          {!targetsOk && <p role="alert" className="text-sm text-carbs">Calories must be 1000–6000 and water 500–8000 ml.</p>}
          <p className="text-xs text-zinc-500">These are estimates, not medical advice.</p>
        </div>
      )}
      {!initial && step > 1 && <button type="button" className="btn btn-ghost w-full" onClick={() => setStep(step - 1)}>Back</button>}
      {!initial && step < 3
        ? <button key="next" type="button" className="btn btn-primary w-full !min-h-12" onClick={(e) => { e.preventDefault(); setStep(step + 1) }}>Next</button>
        : <button key="save" type="submit" className="btn btn-primary w-full !min-h-12" disabled={!valid.success || !targetsOk}>{submitLabel}</button>}
    </form>
  )
}
