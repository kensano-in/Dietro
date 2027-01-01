import type { FoodCategory } from '../indianFoodsCatalog.ts'
import type { UnifiedCatalogFood, UnifiedFoodCategory } from '../groceryToFoodCatalog.ts'

/**
 * Compact tuple for fast bundling and instant startup expansion:
 * [name, brand, category, unifiedCategory, unit, grams, kcal, p, c, f, fiber, veg, aliases?, note?]
 * Macros are per 100 g or 100 ml.
 */
export type FoodTuple = readonly [
  name: string,
  brand: string,
  category: FoodCategory,
  unifiedCategory: UnifiedFoodCategory,
  unit: string,
  grams: number,
  kcal: number,
  p: number,
  c: number,
  f: number,
  fiber: number,
  veg: 0 | 1,
  aliases?: string,
  note?: string,
]

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 42)
}

export function expandFoodTuples(prefix: string, rows: readonly FoodTuple[], priority = 68): UnifiedCatalogFood[] {
  return rows.map((r, i) => {
    const [name, brand, category, unifiedCategory, unit, grams, kcal, p, c, f, fiber, veg, aliases, note] = r
    const aliasList = [
      name.toLowerCase(),
      brand ? brand.toLowerCase() : '',
      ...(aliases ? aliases.split('|').map((a) => a.trim().toLowerCase()) : []),
    ].filter(Boolean)
    return {
      id: `${prefix}_${i}_${slug(name)}`,
      name,
      brand: brand || undefined,
      category,
      unifiedCategory,
      aliases: aliasList,
      unit,
      grams,
      per: [kcal, p, c, f, fiber],
      veg: veg === 1,
      priority,
      note: note || undefined,
      estimated: false,
    }
  })
}

/** Generate multiple flavor/type variants of a protein or food product cleanly without repetition. */
export function expandVariants(
  baseName: string,
  brand: string,
  category: FoodCategory,
  unifiedCategory: UnifiedFoodCategory,
  unit: string,
  grams: number,
  per: readonly [number, number, number, number, number],
  veg: 0 | 1,
  variants: readonly string[],
  aliases: string,
  note?: string,
): FoodTuple[] {
  return variants.map((v) => [
    `${baseName} — ${v}`,
    brand,
    category,
    unifiedCategory,
    unit,
    grams,
    per[0],
    per[1],
    per[2],
    per[3],
    per[4],
    veg,
    `${aliases}|${v.toLowerCase()}`,
    note,
  ])
}
