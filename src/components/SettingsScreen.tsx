import { Check, Download, KeyRound, RefreshCw, ShieldCheck, Upload } from "lucide-react";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import type { ActivityLevel, Goal, Preferences, Profile, ProviderName, Sex } from "../types";
import { calculateTargets } from "../lib/nutrition";

interface Props {
  profile: Profile; preferences: Preferences; aiKey: string;
  onProfileSave: (profile: Profile) => Promise<void>; onPreferencesSave: (preferences: Preferences) => Promise<void>;
  onAiKeyChange: (key: string) => void; onExport: () => Promise<void>; onImport: (file: File) => Promise<void>;
  onTestConnection: () => Promise<string>;
}
const modelOptions: Record<ProviderName, Array<{ value: string; label: string }>> = {
  gemini: [{ value: "gemini-2.5-flash", label: "Gemini 2.5 Flash" }, { value: "gemini-3.5-flash", label: "Gemini 3.5 Flash" }],
  nvidia: [{ value: "nvidia/nemotron-3.5-bolt-e4b", label: "Nemotron 3.5 Bolt E4B" }, { value: "nvidia/nemotron-3.5-super-vl-120b-a12b", label: "Nemotron 3.5 Super VL" }],
  groq: [{ value: "llama-3.3-70b-versatile", label: "Llama 3.3 70B" }],
  openrouter: [{ value: "meta-llama/llama-3.3-70b-instruct:free", label: "Llama 3.3 70B · Free" }, { value: "google/gemma-3-12b-it:free", label: "Gemma 3 12B · Free" }],
};
export default function SettingsScreen({ profile, preferences, aiKey, onProfileSave, onPreferencesSave, onAiKeyChange, onExport, onImport, onTestConnection }: Props) {
  const [draft, setDraft] = useState(profile);
  const [prefs, setPrefs] = useState(preferences);
  const [testing, setTesting] = useState(false);
  const [testMessage, setTestMessage] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [importMessage, setImportMessage] = useState("");
  useEffect(() => setDraft(profile), [profile]);
  useEffect(() => setPrefs(preferences), [preferences]);
  const setDraftField = <K extends keyof Profile>(key: K, value: Profile[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const setTarget = (key: "calories" | "proteinG" | "carbsG" | "fatG", value: number) => setDraft((current) => ({ ...current, targets: { ...current.targets, [key]: value } }));
  const recalculateTargets = () => setDraft((current) => ({ ...current, targets: calculateTargets({ age: current.age, sex: current.sex, heightCm: current.heightCm, weightKg: current.weightKg, activity: current.activity, goal: current.goal }) }));
  const saveProfile = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); await onProfileSave({ ...draft, updatedAt: new Date().toISOString() }); setSaveMessage("Targets saved to this device."); window.setTimeout(() => setSaveMessage(""), 2500); };
  const updateProvider = (provider: ProviderName) => setPrefs((current) => ({ ...current, provider, model: modelOptions[provider][0].value }));
  const testKey = async () => { setTesting(true); setTestMessage(""); try { setTestMessage(await onTestConnection()); } catch (error) { setTestMessage(error instanceof Error ? error.message : "Connection test failed."); } finally { setTesting(false); } };
  const importFile = async (event: ChangeEvent<HTMLInputElement>) => { const file = event.target.files?.[0]; if (!file) return; try { await onImport(file); setImportMessage("Backup imported successfully."); } catch (error) { setImportMessage(error instanceof Error ? error.message : "Could not import this backup."); } event.target.value = ""; };
  return <div className="screen-content settings-screen">
    <header className="screen-header"><div><span className="eyebrow">MAKE IT YOURS</span><h1>Settings & <span>preferences.</span></h1></div><div className="header-icon"><RefreshCw size={20} /></div></header>
    <form className="card settings-card" onSubmit={saveProfile}><div className="section-heading"><div><span className="eyebrow">YOUR DAILY BASELINE</span><h2>Goals & body details</h2></div></div>
      <div className="field-grid two"><label className="field"><span>Age</span><input type="number" min="13" max="100" value={draft.age} onChange={(event) => setDraftField("age", Number(event.target.value))} required /></label><label className="field"><span>Sex</span><select value={draft.sex} onChange={(event) => setDraftField("sex", event.target.value as Sex)}><option value="male">Male</option><option value="female">Female</option></select></label></div>
      <div className="field-grid two"><label className="field"><span>Height <small>cm</small></span><input type="number" min="100" max="240" value={draft.heightCm} onChange={(event) => setDraftField("heightCm", Number(event.target.value))} required /></label><label className="field"><span>Weight <small>kg</small></span><input type="number" min="25" max="350" step="0.1" value={draft.weightKg} onChange={(event) => setDraftField("weightKg", Number(event.target.value))} required /></label></div>
      <label className="field"><span>Activity</span><select value={draft.activity} onChange={(event) => setDraftField("activity", event.target.value as ActivityLevel)}><option value="sedentary">Sedentary</option><option value="light">Light</option><option value="moderate">Moderate</option><option value="active">Active</option><option value="athlete">Athlete</option></select></label>
      <label className="field"><span>Goal</span><select value={draft.goal} onChange={(event) => setDraftField("goal", event.target.value as Goal)}><option value="lose">Lose weight</option><option value="maintain">Maintain</option><option value="gain">Gain weight</option></select></label>
      <button type="button" className="text-button recalculate-button" onClick={recalculateTargets}>Recalculate recommended targets</button><div className="settings-divider" /><div className="section-heading compact"><div><span className="eyebrow">MACRO TARGETS</span><h3>Manual override</h3></div><span className="small-note">Daily values</span></div>
      <div className="field-grid two"><label className="field"><span>Calories <small>kcal</small></span><input type="number" min="800" max="8000" value={draft.targets.calories} onChange={(event) => setTarget("calories", Number(event.target.value))} /></label><label className="field"><span>Protein <small>g</small></span><input type="number" min="0" max="500" value={draft.targets.proteinG} onChange={(event) => setTarget("proteinG", Number(event.target.value))} /></label><label className="field"><span>Carbs <small>g</small></span><input type="number" min="0" max="1000" value={draft.targets.carbsG} onChange={(event) => setTarget("carbsG", Number(event.target.value))} /></label><label className="field"><span>Fat <small>g</small></span><input type="number" min="0" max="500" value={draft.targets.fatG} onChange={(event) => setTarget("fatG", Number(event.target.value))} /></label></div>
      <label className="field"><span>Daily water goal <small>ml</small></span><input type="number" min="250" max="10000" step="250" value={prefs.waterGoalMl} onChange={(event) => setPrefs((current) => ({ ...current, waterGoalMl: Number(event.target.value) }))} /></label>
      <button type="submit" className="primary-button full"><Check size={17} /> Save goals & targets</button>{saveMessage && <p className="success-message">{saveMessage}</p>}
    </form>
    <section className="card settings-card"><div className="section-heading"><div><span className="eyebrow">OPTIONAL AI ASSISTANT</span><h2>AI provider</h2></div><div className="ai-badge">AI</div></div><p className="settings-description">Meal text and photos are sent to the selected provider through your server-side proxy. Manual logging always works offline.</p>
      <label className="field"><span>Provider</span><select value={prefs.provider} onChange={(event) => updateProvider(event.target.value as ProviderName)}><option value="gemini">Google Gemini</option><option value="nvidia">NVIDIA NIM</option><option value="groq">Groq</option><option value="openrouter">OpenRouter · Free models</option></select></label>
      <label className="field"><span>Text model</span><select value={prefs.model} onChange={(event) => setPrefs((current) => ({ ...current, model: event.target.value }))}>{modelOptions[prefs.provider].map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}</select></label>
      <div className="settings-divider" /><div className="byok-heading"><div className="key-icon"><KeyRound size={17} /></div><div><strong>Bring your own API key</strong><small>Only sent in the request header. Never saved.</small></div><label className="switch"><input type="checkbox" checked={prefs.useByok} onChange={(event) => setPrefs((current) => ({ ...current, useByok: event.target.checked }))} /><span /></label></div>
      {prefs.useByok && <div className="byok-panel"><label className="field"><span>Session API key</span><input type="password" autoComplete="off" value={aiKey} onChange={(event) => onAiKeyChange(event.target.value)} placeholder="Paste a provider key for this session" /></label><div className="byok-actions"><button type="button" className="secondary-button" onClick={testKey} disabled={testing || !aiKey.trim()}>{testing ? "Testing…" : "Test key"}</button><span><ShieldCheck size={13} /> Memory only</span></div>{testMessage && <p className={testMessage.startsWith("Connected") ? "success-message" : "form-error"}>{testMessage}</p>}</div>}
      <button type="button" className="secondary-button full settings-save" onClick={() => onPreferencesSave(prefs)}>Save AI preferences</button>
    </section>
    <section className="card settings-card"><div className="section-heading"><div><span className="eyebrow">YOUR DATA, YOUR CALL</span><h2>Backup & privacy</h2></div><ShieldCheck size={19} className="muted-icon" /></div><p className="settings-description">Everything you log lives in this browser’s IndexedDB. Export a backup before switching devices or clearing site data.</p><div className="backup-actions"><button className="secondary-button" type="button" onClick={() => void onExport()}><Download size={16} /> Export JSON</button><label className="secondary-button upload-button"><Upload size={16} /> Import JSON<input type="file" accept="application/json,.json" onChange={(event) => void importFile(event)} /></label></div>{importMessage && <p className="success-message">{importMessage}</p>}<div className="privacy-foot"><ShieldCheck size={15} /><span>No account required. Provider keys are never included in backups.</span></div></section>
    <p className="version-note">DIETRO · LOCAL-FIRST NUTRITION · V1.0</p>
  </div>;
}
