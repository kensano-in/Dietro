import { db, type BarcodeFood } from './db.ts'
import { scale, zeroMacros, type Portion } from './nutrition.ts'

/** Saved packets first (works offline), then Open Food Facts. null = not found. */
export async function lookupBarcode(code: string): Promise<BarcodeFood | null> {
  const cached = await db.barcodes.get(code)
  if (cached) return cached
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands,nutriments`, { signal: AbortSignal.timeout(8000) })
    const { product } = (await res.json()) as { product?: { product_name?: string; brands?: string; nutriments?: Record<string, unknown> } }
    const n = product?.nutriments
    const get = (k: string) => Math.max(0, Number(n?.[`${k}_100g`]) || 0)
    if (!n || n['energy-kcal_100g'] === undefined) return null
    const food: BarcodeFood = {
      code,
      name: [product.brands?.split(',')[0], product.product_name].filter(Boolean).join(' ').slice(0, 120) || `Product ${code}`,
      per100: { calories: get('energy-kcal'), proteinG: get('proteins'), carbsG: get('carbohydrates'), fatG: get('fat'), fiberG: get('fiber') },
    }
    await db.barcodes.put(food)
    return food
  } catch {
    return null
  }
}

/** Puts per-100 values on a portion, keeping its quantity when the weight is known. */
export function applyPer100(name: string, per100: BarcodeFood['per100'], current?: Portion): Portion {
  const known = current && current.gramsPerUnit > 0
  const base = known ? current : { unit: 'g', servings: 100, gramsPerUnit: 1, showGrams: false }
  return { ...base, name, per: scale({ ...zeroMacros(), ...per100 }, base.gramsPerUnit / 100), confidence: 'high' }
}
