import { ArrowRight, Flame, Leaf, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { ActivityLevel, Goal, Profile, Sex } from "../types";
import { calculateTargets, profileFromInput } from "../lib/nutrition";

interface Props { onComplete: (profile: Profile) => void; }
export default function Onboarding({ onComplete }: Props) {
  const [age, setAge] = useState("24");
  const [sex, setSex] = useState<Sex>("male");
  const [heightCm, setHeightCm] = useState("170");
  const [weightKg, setWeightKg] = useState("65");
  const [activity, setActivity] = useState<ActivityLevel>("moderate");
  const [goal, setGoal] = useState<Goal>("maintain");
  const [error, setError] = useState("");
  const preview = calculateTargets({ age: Number(age) || 24, sex, heightCm: Number(heightCm) || 170, weightKg: Number(weightKg) || 65, activity, goal });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = { age: Number(age), sex, heightCm: Number(heightCm), weightKg: Number(weightKg), activity, goal };
    if (values.age < 13 || values.age > 100 || values.heightCm < 100 || values.heightCm > 240 || values.weightKg < 25 || values.weightKg > 350) { setError("Check your age, height and weight values."); return; }
    onComplete(profileFromInput(values));
  };
  return <main className="onboarding-shell">
    <div className="brand-mark"><div className="brand-symbol"><Flame size={22} /></div><span>dietro</span></div>
    <div className="onboarding-intro"><span className="eyebrow">YOUR NUTRITION, IN FOCUS</span><h1>Build a better<br /><span>relationship with food.</span></h1><p>A calm, private space to understand what you eat and move toward your goal.</p></div>
    <div className="privacy-note"><ShieldCheck size={17} /><span>Your meals stay on this device. AI logging is optional.</span></div>
    <form className="onboarding-card" onSubmit={submit}>
      <div className="section-heading"><div><span className="eyebrow">STEP 01 / YOUR BASELINE</span><h2>Let’s set your target</h2></div><Leaf size={20} className="muted-icon" /></div>
      <div className="field-grid two"><label className="field"><span>Age</span><input type="number" min="13" max="100" value={age} onChange={(e) => setAge(e.target.value)} required /></label><label className="field"><span>Sex</span><select value={sex} onChange={(e) => setSex(e.target.value as Sex)}><option value="male">Male</option><option value="female">Female</option></select></label></div>
      <div className="field-grid two"><label className="field"><span>Height <small>cm</small></span><input type="number" min="100" max="240" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} required /></label><label className="field"><span>Weight <small>kg</small></span><input type="number" min="25" max="350" step="0.1" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} required /></label></div>
      <label className="field"><span>Activity level</span><select value={activity} onChange={(e) => setActivity(e.target.value as ActivityLevel)}><option value="sedentary">Sedentary · mostly sitting</option><option value="light">Light · 1–3 active days</option><option value="moderate">Moderate · 3–5 active days</option><option value="active">Active · 6–7 active days</option><option value="athlete">Athlete · intense daily training</option></select></label>
      <div className="field"><span>Your current goal</span><div className="goal-options">{([{value:"lose",label:"Lose",sub:"A gentle deficit"},{value:"maintain",label:"Maintain",sub:"Stay consistent"},{value:"gain",label:"Gain",sub:"Build gradually"}] as const).map((option) => <button type="button" key={option.value} className={"goal-option " + (goal === option.value ? "selected" : "")} onClick={() => setGoal(option.value)}><span>{option.label}</span><small>{option.sub}</small></button>)}</div></div>
      <div className="target-preview"><div><span>ESTIMATED DAILY TARGET</span><strong>{preview.calories.toLocaleString("en-IN")} kcal</strong></div><div><span>Protein</span><b>{preview.proteinG}g</b></div><div><span>Carbs</span><b>{preview.carbsG}g</b></div><div><span>Fat</span><b>{preview.fatG}g</b></div></div>{error && <p className="form-error">{error}</p>}
      <button className="primary-button full" type="submit">Calculate my targets <ArrowRight size={18} /></button>
    </form>
    <p className="onboarding-foot"><ShieldCheck size={14} /> Estimates are a starting point, not a medical prescription.</p>
  </main>;
}
