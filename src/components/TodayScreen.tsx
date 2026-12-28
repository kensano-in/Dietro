import { ChevronLeft, ChevronRight, Coffee, Cookie, Droplets, Moon, Plus, Sun, Trash2 } from "lucide-react";
import type { FoodEntry, MacroTargets, MealType } from "../types";
import { MEALS } from "../types";
import { formatNumber, sumMacros } from "../lib/nutrition";

interface Props {
  date: Date; entries: FoodEntry[]; waterMl: number; waterGoalMl: number; targets: MacroTargets;
  onDateChange: (date: Date) => void; onWaterChange: (amount: number) => void;
  onAdd: (meal: MealType) => void; onEdit: (entry: FoodEntry) => void; onDelete: (entry: FoodEntry) => void;
}
const mealDescription: Record<MealType, string> = { Breakfast: "Start the day", Lunch: "Midday fuel", Dinner: "Wind down well", Snacks: "Little in-betweens" };
function MealIcon({ meal }: { meal: MealType }) {
  if (meal === "Breakfast") return <Coffee size={18} />;
  if (meal === "Lunch") return <Sun size={18} />;
  if (meal === "Dinner") return <Moon size={18} />;
  return <Cookie size={18} />;
}
function MacroBar({ label, value, target, color }: { label: string; value: number; target: number; color: string }) {
  const percent = target > 0 ? Math.min(100, (value / target) * 100) : 0;
  return <div className="macro-stat"><div className="macro-stat-top"><span>{label}</span><strong>{Math.round(value)}<small> / {Math.round(target)}g</small></strong></div><div className="progress-track"><div className="progress-fill" style={{ width: percent + "%", background: color }} /></div></div>;
}
function CalorieRing({ consumed, target }: { consumed: number; target: number }) {
  const radius = 68;
  const circumference = 2 * Math.PI * radius;
  const percent = target > 0 ? Math.min(100, consumed / target * 100) : 0;
  const remaining = Math.max(0, target - consumed);
  return <div className="calorie-ring-wrap"><svg viewBox="0 0 160 160" className="calorie-ring" role="img" aria-label={Math.round(consumed) + " of " + target + " calories"}><circle cx="80" cy="80" r={radius} fill="none" stroke="#25252b" strokeWidth="11" /><circle cx="80" cy="80" r={radius} fill="none" stroke="#34d399" strokeWidth="11" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - percent / 100)} transform="rotate(-90 80 80)" /></svg><div className="ring-copy"><strong>{formatNumber(remaining)}</strong><span>remaining</span></div></div>;
}
export default function TodayScreen({ date, entries, waterMl, waterGoalMl, targets, onDateChange, onWaterChange, onAdd, onEdit, onDelete }: Props) {
  const macros = sumMacros(entries);
  const dayIsToday = date.toDateString() === new Date().toDateString();
  const dateLabel = dayIsToday ? "Today" : date.toLocaleDateString("en-IN", { weekday: "short" });
  const dateText = date.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
  const waterPercent = Math.min(100, waterGoalMl > 0 ? waterMl / waterGoalMl * 100 : 0);
  const shiftDate = (days: number) => { const next = new Date(date); next.setDate(next.getDate() + days); onDateChange(next); };
  return <div className="screen-content today-screen">
    <header className="screen-header"><div><span className="eyebrow">YOUR DAILY OVERVIEW</span><h1>Good food. <span>Good energy.</span></h1></div><div className="date-nav"><button className="icon-button" aria-label="Previous day" onClick={() => shiftDate(-1)}><ChevronLeft size={18} /></button><button className="date-label" onClick={() => onDateChange(new Date())}><strong>{dateLabel}</strong><span>{dateText}</span></button><button className="icon-button" aria-label="Next day" onClick={() => shiftDate(1)}><ChevronRight size={18} /></button></div></header>
    <section className="card calorie-card"><div className="calorie-copy"><span className="eyebrow">CALORIES</span><div className="calorie-main"><strong>{formatNumber(macros.calories)}</strong><span>kcal eaten</span></div><div className="target-label">Daily target <b>{formatNumber(targets.calories)} kcal</b></div><div className="calorie-progress"><span style={{ width: Math.min(100, targets.calories > 0 ? macros.calories / targets.calories * 100 : 0) + "%" }} /></div><div className="calorie-caption">{macros.calories > targets.calories ? formatNumber(macros.calories - targets.calories) + " kcal over your target" : formatNumber(Math.max(0, targets.calories - macros.calories)) + " kcal left for today"}</div></div><CalorieRing consumed={macros.calories} target={targets.calories} /></section>
    <section className="macro-grid"><MacroBar label="Protein" value={macros.proteinG} target={targets.proteinG} color="#60a5fa" /><MacroBar label="Carbs" value={macros.carbsG} target={targets.carbsG} color="#a78bfa" /><MacroBar label="Fat" value={macros.fatG} target={targets.fatG} color="#fbbf24" /></section>
    <section className="card water-card"><div className="water-heading"><div className="water-icon"><Droplets size={19} /></div><div><h3>Water</h3><p>{(waterMl / 1000).toFixed(2)} L <span>/ {(waterGoalMl / 1000).toFixed(1)} L</span></p></div><strong>{Math.round(waterPercent)}%</strong></div><div className="water-track"><div className="water-fill" style={{ width: waterPercent + "%" }} /></div><div className="water-actions"><span>Stay hydrated</span><div><button onClick={() => onWaterChange(-250)} disabled={waterMl <= 0} aria-label="Remove 250 millilitres">−</button><button onClick={() => onWaterChange(250)}>+250 ml</button><button onClick={() => onWaterChange(500)}>+500 ml</button></div></div></section>
    <section className="meal-section"><div className="section-heading"><div><span className="eyebrow">YOUR FOOD DIARY</span><h2>Meals</h2></div><span className="muted-count">{entries.length} {entries.length === 1 ? "item" : "items"}</span></div>
      <div className="meal-list">{MEALS.map((meal) => {
        const items = entries.filter((entry) => entry.mealType === meal);
        const subtotal = sumMacros(items).calories;
        return <article className="meal-card" key={meal}><div className="meal-card-head"><div className="meal-symbol"><MealIcon meal={meal} /></div><div className="meal-title"><h3>{meal}</h3><p>{mealDescription[meal]}</p></div><div className="meal-total"><strong>{formatNumber(subtotal)}</strong><span>kcal</span></div><button className="add-meal-button" aria-label={"Add to " + meal} onClick={() => onAdd(meal)}><Plus size={19} /></button></div>
          {items.length > 0 ? <div className="meal-items">{items.map((entry) => <div className="meal-item" key={entry.id}><button className="meal-item-main" onClick={() => onEdit(entry)}><span className="food-dot" /><span className="food-name">{entry.name}<small>{entry.quantity} {entry.unit} · {Math.round(entry.gramsEstimate)}g</small></span><span className="food-calories">{Math.round(entry.calories)} kcal</span></button><button className="delete-food-button" aria-label={"Delete " + entry.name} onClick={() => onDelete(entry)}><Trash2 size={14} /></button></div>)}</div> : <button className="empty-meal" onClick={() => onAdd(meal)}><Plus size={15} /> Add food</button>}
        </article>;
      })}</div>
    </section>
    <div className="today-footnote">Small, consistent choices add up. Keep going.</div>
  </div>;
}
