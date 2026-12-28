import type { ActivityLevel, Goal, MacroTargets, Profile } from "../types";
const ACTIVITY_FACTORS: Record<ActivityLevel, number> = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, athlete: 1.9 };
export function calculateTargets(input: { age: number; sex: "male" | "female"; heightCm: number; weightKg: number; activity: ActivityLevel; goal: Goal }): MacroTargets {
  const base = 10 * input.weightKg + 6.25 * input.heightCm - 5 * input.age;
  const bmr = base + (input.sex === "male" ? 5 : -161);
  const maintenance = bmr * ACTIVITY_FACTORS[input.activity];
  const calories = Math.round(maintenance + (input.goal === "lose" ? -400 : input.goal === "gain" ? 250 : 0));
  const proteinG = Math.round(input.weightKg * 1.8);
  const fatG = Math.round((calories * 0.27) / 9);
  const carbsG = Math.max(0, Math.round((calories - proteinG * 4 - fatG * 9) / 4));
  return { calories, proteinG, carbsG, fatG };
}
export function profileFromInput(input: Omit<Profile, "id" | "targets" | "updatedAt">): Profile {
  return { id: 1, ...input, targets: calculateTargets(input), updatedAt: new Date().toISOString() };
}
export function dayKey(date: Date): string {
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
}
export function sumMacros(items: Array<{ calories: number; proteinG: number; carbsG: number; fatG: number }>) {
  return items.reduce((sum, item) => ({ calories: sum.calories + item.calories, proteinG: sum.proteinG + item.proteinG, carbsG: sum.carbsG + item.carbsG, fatG: sum.fatG + item.fatG }), { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 });
}
export function formatNumber(value: number): string { return Math.round(value).toLocaleString("en-IN"); }
