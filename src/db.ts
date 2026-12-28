import Dexie, { type Table } from "dexie";
import type { BodyWeightEntry, FoodEntry, Preferences, Profile, SavedFood, WaterLog } from "./types";
export class DietroDatabase extends Dexie {
  entries!: Table<FoodEntry, string>;
  water!: Table<WaterLog, string>;
  profile!: Table<Profile, number>;
  preferences!: Table<Preferences, number>;
  weights!: Table<BodyWeightEntry, string>;
  savedFoods!: Table<SavedFood, string>;
  constructor() { super("dietro-local"); this.version(1).stores({ entries: "id, date, mealType, name", water: "date", profile: "id", preferences: "id", weights: "id, date", savedFoods: "id, name" }); }
}
export const db = new DietroDatabase();
export async function getPreferences(): Promise<Preferences> {
  const current = await db.preferences.get(1);
  if (current) return current;
  const defaults: Preferences = { id: 1, provider: "gemini", model: "gemini-2.5-flash", useByok: false, waterGoalMl: 2500 };
  await db.preferences.put(defaults);
  return defaults;
}
