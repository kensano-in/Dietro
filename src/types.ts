export type MealType = "Breakfast" | "Lunch" | "Dinner" | "Snacks";
export type Goal = "lose" | "maintain" | "gain";
export type Sex = "male" | "female";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "active" | "athlete";
export type Confidence = "high" | "medium" | "estimated";
export type ProviderName = "gemini" | "nvidia" | "groq" | "openrouter";
export type AiMode = "text" | "image" | "label_ocr";
export interface MacroTargets { calories: number; proteinG: number; carbsG: number; fatG: number; }
export interface Profile { id: 1; age: number; sex: Sex; heightCm: number; weightKg: number; activity: ActivityLevel; goal: Goal; targets: MacroTargets; updatedAt: string; }
export interface FoodItem { id: string; name: string; quantity: number; unit: string; gramsEstimate: number; calories: number; proteinG: number; carbsG: number; fatG: number; fiberG: number; confidence: Confidence; }
export interface FoodEntry extends FoodItem { date: string; mealType: MealType; createdAt: string; }
export interface WaterLog { date: string; amountMl: number; }
export interface BodyWeightEntry { id: string; date: string; weightKg: number; }
export interface SavedFood extends FoodItem { updatedAt: string; }
export interface Preferences { id: 1; provider: ProviderName; model: string; useByok: boolean; waterGoalMl: number; }
export interface ReviewItem extends FoodItem { baseQuantity: number; }
export const MEALS: MealType[] = ["Breakfast", "Lunch", "Dinner", "Snacks"];
export const DEFAULT_TARGETS: MacroTargets = { calories: 2200, proteinG: 120, carbsG: 260, fatG: 70 };
