import { z } from "zod";
import type { AiMode, FoodItem, ProviderName, ReviewItem } from "../types";
export const foodParseSchema = z.object({ items: z.array(z.object({ name: z.string().trim().min(1).max(120), quantity: z.number().positive().max(1000), unit: z.string().trim().min(1).max(32), gramsEstimate: z.number().nonnegative().max(100000), calories: z.number().nonnegative().max(100000), proteinG: z.number().nonnegative().max(10000), carbsG: z.number().nonnegative().max(10000), fatG: z.number().nonnegative().max(10000), fiberG: z.number().nonnegative().max(10000), confidence: z.enum(["high", "medium", "estimated"]) }).strict()).max(30), notes: z.string().max(1000).optional() }).strict();
export type ParsedFood = z.infer<typeof foodParseSchema>;
export interface ParseRequest { mode: AiMode; input: string; mealType: string; provider?: ProviderName; model?: string; }
export function toReviewItems(parsed: ParsedFood): ReviewItem[] { return parsed.items.map((item) => ({ ...item, id: crypto.randomUUID(), baseQuantity: item.quantity })); }
export function scaleReviewItem(item: ReviewItem, nextQuantity: number): ReviewItem {
  const factor = item.baseQuantity > 0 ? nextQuantity / item.baseQuantity : 1;
  return { ...item, quantity: nextQuantity, gramsEstimate: item.gramsEstimate * factor, calories: item.calories * factor, proteinG: item.proteinG * factor, carbsG: item.carbsG * factor, fatG: item.fatG * factor, fiberG: item.fiberG * factor };
}
export function toFoodItem(item: ReviewItem): FoodItem { const { baseQuantity: _baseQuantity, ...food } = item; return food; }
