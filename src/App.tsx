import { Flame, HeartPulse, Plus, Settings, TrendingUp } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { db, getPreferences } from "./db";
import InsightsScreen from "./components/InsightsScreen";
import NutritionSheet from "./components/NutritionSheet";
import Onboarding from "./components/Onboarding";
import SettingsScreen from "./components/SettingsScreen";
import TodayScreen from "./components/TodayScreen";
import { dayKey } from "./lib/nutrition";
import type { BodyWeightEntry, FoodEntry, FoodItem, MealType, Preferences, Profile, SavedFood, WaterLog } from "./types";

type Screen = "today" | "insights" | "settings";
const defaultPreferences: Preferences = { id: 1, provider: "gemini", model: "gemini-2.5-flash", useByok: false, waterGoalMl: 2500 };
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null; }
export default function App() {
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [preferences, setPreferences] = useState<Preferences>(defaultPreferences);
  const [entries, setEntries] = useState<FoodEntry[]>([]);
  const [waterLogs, setWaterLogs] = useState<WaterLog[]>([]);
  const [weights, setWeights] = useState<BodyWeightEntry[]>([]);
  const [savedFoods, setSavedFoods] = useState<SavedFood[]>([]);
  const [aiKey, setAiKey] = useState("");
  const [screen, setScreen] = useState<Screen>("today");
  const [activeDate, setActiveDate] = useState(new Date());
  const [sheetOpen, setSheetOpen] = useState(false);
  const [activeMeal, setActiveMeal] = useState<MealType>("Breakfast");
  const [editingEntry, setEditingEntry] = useState<FoodEntry | null>(null);
  const refreshAll = useCallback(async () => {
    const [storedProfile, storedPreferences, storedEntries, storedWater, storedWeights, storedFoods] = await Promise.all([
      db.profile.get(1), getPreferences(), db.entries.toArray(), db.water.toArray(), db.weights.toArray(), db.savedFoods.toArray(),
    ]);
    setProfile(storedProfile ?? null);
    setPreferences(storedPreferences);
    setEntries(storedEntries);
    setWaterLogs(storedWater);
    setWeights(storedWeights);
    setSavedFoods(storedFoods.sort((a, b) => a.name.localeCompare(b.name)));
  }, []);
  useEffect(() => { void refreshAll().finally(() => setReady(true)); }, [refreshAll]);
  const activeKey = dayKey(activeDate);
  const todaysEntries = useMemo(() => entries.filter((entry) => entry.date === activeKey), [entries, activeKey]);
  const waterMl = waterLogs.find((log) => log.date === activeKey)?.amountMl ?? 0;
  const completeOnboarding = async (newProfile: Profile) => {
    await db.profile.put(newProfile);
    await db.weights.put({ id: crypto.randomUUID(), date: dayKey(new Date()), weightKg: newProfile.weightKg });
    setProfile(newProfile);
    await refreshAll();
  };
  const handleWaterChange = async (delta: number) => {
    const amountMl = Math.max(0, waterMl + delta);
    await db.water.put({ date: activeKey, amountMl });
    setWaterLogs((current) => [...current.filter((log) => log.date !== activeKey), { date: activeKey, amountMl }]);
  };
  const openNewSheet = (meal: MealType) => { setEditingEntry(null); setActiveMeal(meal); setSheetOpen(true); };
  const openEditSheet = (entry: FoodEntry) => { setEditingEntry(entry); setActiveMeal(entry.mealType); setSheetOpen(true); };
  const closeSheet = useCallback(() => { setSheetOpen(false); setEditingEntry(null); }, []);
  const saveFoodItems = async (items: FoodItem[], meal: MealType, editingId?: string) => {
    if (editingId) {
      const existing = await db.entries.get(editingId);
      if (existing && items[0]) await db.entries.put({ ...items[0], id: editingId, date: activeKey, mealType: meal, createdAt: existing.createdAt });
    } else {
      const now = new Date().toISOString();
      await db.entries.bulkPut(items.map((item) => ({ ...item, date: activeKey, mealType: meal, createdAt: now })));
    }
    await refreshAll();
  };
  const deleteEntry = async (entry: FoodEntry) => {
    if (!window.confirm("Delete " + entry.name + " from this meal?")) return;
    await db.entries.delete(entry.id);
    setEntries((current) => current.filter((item) => item.id !== entry.id));
  };
  const saveFrequentFood = async (item: FoodItem) => {
    await db.savedFoods.put({ ...item, updatedAt: new Date().toISOString() });
    setSavedFoods((current) => [...current.filter((food) => food.id !== item.id), { ...item, updatedAt: new Date().toISOString() }].sort((a, b) => a.name.localeCompare(b.name)));
  };
  const addWeight = async (weightKg: number) => {
    const record: BodyWeightEntry = { id: crypto.randomUUID(), date: dayKey(new Date()), weightKg };
    await db.weights.put(record);
    setWeights((current) => [...current, record]);
  };
  const saveProfile = async (newProfile: Profile) => { await db.profile.put(newProfile); setProfile(newProfile); };
  const savePreferences = async (newPreferences: Preferences) => { await db.preferences.put(newPreferences); setPreferences(newPreferences); };
  const exportBackup = async () => {
    const backup = {
      app: "Dietro", version: 1, exportedAt: new Date().toISOString(),
      profile: await db.profile.get(1), preferences: await db.preferences.get(1),
      entries: await db.entries.toArray(), water: await db.water.toArray(), weights: await db.weights.toArray(), savedFoods: await db.savedFoods.toArray(),
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = "dietro-backup-" + dayKey(new Date()) + ".json"; anchor.click();
    URL.revokeObjectURL(url);
  };
  const importBackup = async (file: File) => {
    let parsed: unknown;
    try { parsed = JSON.parse(await file.text()) as unknown; } catch { throw new Error("This file is not valid JSON."); }
    if (!isRecord(parsed) || parsed.app !== "Dietro" || parsed.version !== 1 || !Array.isArray(parsed.entries) || !Array.isArray(parsed.water) || !Array.isArray(parsed.weights) || !Array.isArray(parsed.savedFoods)) throw new Error("This is not a supported Dietro backup.");
    const importedProfile = isRecord(parsed.profile) && parsed.profile.id === 1 ? parsed.profile as unknown as Profile : undefined;
    const importedPreferences = isRecord(parsed.preferences) && parsed.preferences.id === 1 ? parsed.preferences as unknown as Preferences : undefined;
    const importedEntries = parsed.entries as FoodEntry[];
    const importedWater = parsed.water as WaterLog[];
    const importedWeights = parsed.weights as BodyWeightEntry[];
    const importedFoods = parsed.savedFoods as SavedFood[];
    if (importedEntries.some((item) => !item.id || !item.date || !item.name || !Number.isFinite(item.calories)) || importedWater.some((item) => !item.date || !Number.isFinite(item.amountMl))) throw new Error("The backup contains invalid food or water records.");
    await db.transaction("rw", [db.entries, db.water, db.weights, db.savedFoods, db.profile, db.preferences], async () => {
      await db.entries.clear(); await db.water.clear(); await db.weights.clear(); await db.savedFoods.clear();
      await db.entries.bulkPut(importedEntries); await db.water.bulkPut(importedWater); await db.weights.bulkPut(importedWeights); await db.savedFoods.bulkPut(importedFoods);
      if (importedProfile) await db.profile.put(importedProfile);
      if (importedPreferences) await db.preferences.put({ ...importedPreferences, useByok: false });
    });
    setAiKey("");
    await refreshAll();
  };
  const testAiConnection = async (): Promise<string> => {
    if (!aiKey.trim()) throw new Error("Paste a key for this session first.");
    const response = await fetch("/api/ai-parse", {
      method: "POST", headers: { "Content-Type": "application/json", "X-User-AI-Key": aiKey.trim() },
      body: JSON.stringify({ mode: "text", input: "1 medium apple", mealType: "test", provider: preferences.provider, model: preferences.model }),
    });
    const result = await response.json() as { items?: unknown[]; error?: string };
    if (!response.ok) throw new Error(result.error || "Connection test failed. Check the key and provider.");
    return "Connected. " + (result.items?.length ?? 0) + " test item returned.";
  };
  if (!ready) return <main className="loading-shell"><div className="brand-symbol"><Flame size={22} /></div><span>Opening your food diary…</span></main>;
  if (!profile) return <Onboarding onComplete={(newProfile) => void completeOnboarding(newProfile)} />;
  return <div className="app-shell"><div className="app-brandbar"><div className="brand-mark compact-brand"><div className="brand-symbol"><Flame size={18} /></div><span>dietro</span></div><div className="local-status"><span /> LOCAL & PRIVATE</div></div>
    <main className="main-frame">
      {screen === "today" && <TodayScreen date={activeDate} entries={todaysEntries} waterMl={waterMl} waterGoalMl={preferences.waterGoalMl} targets={profile.targets} onDateChange={setActiveDate} onWaterChange={(amount) => void handleWaterChange(amount)} onAdd={openNewSheet} onEdit={openEditSheet} onDelete={(entry) => void deleteEntry(entry)} />}
      {screen === "insights" && <InsightsScreen entries={entries} weights={weights} targets={profile.targets} onAddWeight={(weight) => void addWeight(weight)} />}
      {screen === "settings" && <SettingsScreen profile={profile} preferences={preferences} aiKey={aiKey} onProfileSave={saveProfile} onPreferencesSave={savePreferences} onAiKeyChange={setAiKey} onExport={exportBackup} onImport={importBackup} onTestConnection={testAiConnection} />}
    </main>
    <nav className="bottom-nav" aria-label="Main navigation"><button className={screen === "today" ? "nav-item active" : "nav-item"} onClick={() => setScreen("today")}><Flame size={19} /><span>Today</span></button><button className={screen === "insights" ? "nav-item active" : "nav-item"} onClick={() => setScreen("insights")}><TrendingUp size={19} /><span>Insights</span></button><button className="nav-ai-button" onClick={() => openNewSheet("Breakfast")} aria-label="Log food with AI"><span><Plus size={24} /></span><small>Log food</small></button><button className="nav-item" onClick={() => setScreen("settings")}><Settings size={19} /><span>Settings</span></button><button className="nav-item nav-profile" onClick={() => setScreen("settings")}><HeartPulse size={19} /><span>Goals</span></button></nav>
    <NutritionSheet open={sheetOpen} meal={activeMeal} editingEntry={editingEntry} savedFoods={savedFoods} preferences={preferences} aiKey={aiKey} onSave={saveFoodItems} onSaveFrequent={saveFrequentFood} onClose={closeSheet} />
  </div>;
}
