import { useState } from 'react'
import { Check } from 'lucide-react'
import { Wheel, range } from '../components/Wheel.tsx'
import { ACTIVITY, computeTargets, type Profile, type Targets } from '../lib/goals.ts'
import { ageFrom } from '../lib/units.ts'
import { APP_NAME } from '../lib/app.ts'

const TITLES = ['What is your goal?', 'How active are you?', 'What do you eat?', 'Your sex, for the calorie formula', 'When were you born?', 'How tall are you?', 'How much do you weigh?', 'Your daily plan']

/** One question per screen. */
export function Onboarding({ onSave }: { onSave: (p: Profile, t: Targets) => void | Promise<void> }) {
  const [step, setStep] = useState(0)
  const [p, setP] = useState<Profile>({ age: 25, dob: `${new Date().getFullYear() - 25}-01-01`, sex: 'male', heightCm: 170, weightKg: 70, activity: 'light', goal: 'maintain', diet: 'nonveg' })
  const set = (next: Partial<Profile>) => setP((old) => ({ ...old, ...next }))
  const [y = 2000, m = 1, d = 1] = p.dob!.split('-').map(Number)
  const born = (yy: number, mm: number, dd: number) => setP((old) => {
    const [oy = yy, om = mm, od = dd] = old.dob!.split('-').map(Number)
    const year = yy || oy
    const month = mm || om
    const day = Math.min(dd || od, new Date(year, month, 0).getDate())
    const dob = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    return { ...old, dob, age: ageFrom(dob) }
  })
  const inches = Math.round(p.heightCm / 2.54)
  const height = (ft: number | null, inch: number | null) => setP((old) => {
    const now = Math.round(old.heightCm / 2.54)
    return { ...old, heightCm: Math.round(((ft ?? Math.floor(now / 12)) * 12 + (inch ?? now % 12)) * 2.54) }
  })
  const targets = computeTargets(p)
  const adult = p.age >= 18
  const year = new Date().getFullYear()

  const cards = <T extends string>(value: T, options: readonly { id: T; label: string; hint?: string }[], pick: (v: T) => void) => (
    <div className="space-y-3">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => { navigator.vibrate?.(8); pick(o.id) }}
          className={`flex min-h-16 w-full items-center gap-3 rounded-2xl border px-4 text-left ${value === o.id ? 'border-accent bg-accent/10' : 'border-line bg-card'}`}>
          <span className="flex-1 font-semibold">{o.label}{o.hint && <span className="block text-xs font-normal text-zinc-500">{o.hint}</span>}</span>
          <span aria-hidden="true" className={`grid size-6 place-content-center rounded-full border text-sm ${value === o.id ? 'border-accent bg-accent text-[#03150e]' : 'border-zinc-600'}`}>{value === o.id ? <Check size={14} strokeWidth={3} /> : null}</span>
        </button>
      ))}
    </div>
  )

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-6">
      <div className="flex gap-1" aria-label={`Step ${step + 1} of ${TITLES.length}`}>
        {TITLES.map((t, i) => <span key={t} className={`h-1.5 flex-1 rounded-full transition-colors ${i <= step ? 'bg-accent' : 'bg-raised'}`} />)}
      </div>
      <div key={step} className="step-in flex-1 py-8">
        <h1 className="mb-6 text-2xl font-bold">{TITLES[step]}</h1>
        {step === 0 && cards(p.goal, [{ id: 'lose', label: 'Lose weight' }, { id: 'maintain', label: 'Maintain weight' }, { id: 'gain', label: 'Gain weight' }], (goal) => set({ goal }))}
        {step === 1 && cards(p.activity, ACTIVITY, (activity) => set({ activity }))}
        {step === 2 && cards(p.diet ?? 'nonveg', [{ id: 'nonveg', label: 'Non-veg' }, { id: 'egg', label: 'Eggetarian' }, { id: 'veg', label: 'Vegetarian' }, { id: 'jain', label: 'Jain' }], (diet) => { localStorage.setItem('veg', diet === 'veg' || diet === 'jain' ? '1' : '0'); set({ diet }) })}
        {step === 3 && cards(p.sex, [{ id: 'male', label: 'Male' }, { id: 'female', label: 'Female' }], (sex) => set({ sex }))}
        {step === 4 && (
          <>
            <div className="flex gap-2">
              <Wheel label="Day" value={d} options={range(1, 31)} onChange={(v) => born(0, 0, v)} />
              <Wheel label="Month" value={m} options={range(1, 12)} onChange={(v) => born(0, v, 0)} />
              <Wheel label="Year" value={y} options={range(year - 100, year - 18)} onChange={(v) => born(v, 0, 0)} />
            </div>
            <p className={`mt-4 text-center ${adult ? 'text-zinc-400' : 'text-red-300'}`}>{adult ? `Age: ${p.age} years` : `${APP_NAME}’s targets are for ages 18 and up.`}</p>
          </>
        )}
        {step === 5 && (
          <div className="flex gap-3">
            <Wheel label="Feet" value={Math.floor(inches / 12)} options={range(4, 7)} onChange={(v) => height(v, null)} />
            <Wheel label="Inches" value={inches % 12} options={range(0, 11)} onChange={(v) => height(null, v)} />
          </div>
        )}
        {step === 6 && <div className="flex"><Wheel label="Kilograms" value={p.weightKg} options={range(35, 200)} onChange={(weightKg) => set({ weightKg })} /></div>}
        {step === 7 && (
          <div className="card text-center">
            <p className="text-6xl font-bold text-accent">{targets.calories}</p>
            <p className="text-zinc-400">kcal a day</p>
            <p className="mt-4">Protein {targets.proteinG}g · Carbs {targets.carbsG}g · Fat {targets.fatG}g</p>
            <p>Water {targets.waterMl} ml</p>
            <p className="mt-4 text-xs text-zinc-500">An estimate, not medical advice. You can change it in Settings.</p>
          </div>
        )}
      </div>
      <div className="flex gap-2">
        {step > 0 && <button type="button" className="btn btn-ghost !min-h-12 !rounded-full" aria-label="Back" onClick={() => setStep(step - 1)}>←</button>}
        <button type="button" className="btn btn-primary !min-h-12 flex-1 !rounded-full" disabled={step === 4 && !adult}
          onClick={() => (step < TITLES.length - 1 ? setStep(step + 1) : void onSave(p, targets))}>{step < TITLES.length - 1 ? 'Next' : 'Start tracking'}</button>
      </div>
    </main>
  )
}
