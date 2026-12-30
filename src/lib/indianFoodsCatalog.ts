import { fromItem, type Portion } from './nutrition.ts'

export type FoodCategory =
  | 'milk'
  | 'paneer'
  | 'curd'
  | 'protein'
  | 'oats'
  | 'bread'
  | 'soya'
  | 'pb_honey'
  | 'staples'

export type MilkRegion = 'national' | 'd2c' | 'east' | 'south' | 'north_west'

export interface CatalogFood {
  id: string
  name: string
  brand?: string
  region?: MilkRegion
  category: FoodCategory
  variant?: string
  groupKey?: string
  aliases: string[]
  unit: string
  grams: number
  /** Per 100 g or 100 ml: [kcal, proteinG, carbsG, fatG, fiberG] */
  per: [number, number, number, number, number]
  veg: boolean
  /** Higher value boosts default ranking (e.g. Atta Bread over White Bread). */
  priority?: number
  note?: string
}

export const FOOD_CATEGORY_META: { id: FoodCategory; label: string }[] = [
  { id: 'milk', label: 'Milk' },
  { id: 'paneer', label: 'Paneer' },
  { id: 'curd', label: 'Curd & Skyr' },
  { id: 'protein', label: 'Whey' },
  { id: 'oats', label: 'Oats' },
  { id: 'bread', label: 'Atta Bread' },
  { id: 'soya', label: 'Soya' },
  { id: 'pb_honey', label: 'PB & Honey' },
  { id: 'staples', label: 'Staples' },
]

export const REGION_LABELS: Record<MilkRegion, string> = {
  national: 'National',
  d2c: 'Farm-Fresh D2C',
  east: 'East India',
  south: 'South India',
  north_west: 'North & West',
}

/** Standard FSSAI/manufacturer dairy profiles per 100 ml. */
const MILK_PROFILES = {
  full_cream: [87, 3.3, 5.0, 6.0, 0] as [number, number, number, number, number],
  buffalo: [97, 3.7, 5.1, 6.8, 0] as [number, number, number, number, number],
  standardized: [72, 3.1, 4.9, 4.5, 0] as [number, number, number, number, number],
  cow: [65, 3.2, 4.8, 3.7, 0] as [number, number, number, number, number],
  toned: [58, 3.1, 4.7, 3.0, 0] as [number, number, number, number, number],
  double_toned: [47, 3.2, 4.9, 1.5, 0] as [number, number, number, number, number],
  skimmed: [35, 3.5, 5.0, 0.2, 0] as [number, number, number, number, number],
  lactose_free: [60, 3.0, 4.8, 3.1, 0] as [number, number, number, number, number],
}

type MilkVariantSpec = {
  key: keyof typeof MILK_PROFILES
  label: string
  extraAliases?: string[]
  perOverride?: [number, number, number, number, number]
}

interface MilkBrandSpec {
  id: string
  brand: string
  region: MilkRegion
  aliases?: string[]
  variants: MilkVariantSpec[]
  priority?: number
}

const MILK_BRANDS: MilkBrandSpec[] = [
  // National Brands
  {
    id: 'amul',
    brand: 'Amul',
    region: 'national',
    priority: 100,
    variants: [
      { key: 'full_cream', label: 'Full Cream (Gold)', extraAliases: ['amul gold', 'gold'] },
      { key: 'toned', label: 'Toned (Taaza)', extraAliases: ['amul taaza', 'taaza', 'taza'] },
      { key: 'double_toned', label: 'Low Fat (Slim n Trim)', extraAliases: ['amul slim', 'slim n trim', 'double toned'] },
      { key: 'skimmed', label: 'Skimmed (UHT)', extraAliases: ['amul slim uht', 'zero fat', 'skimmed'] },
      { key: 'lactose_free', label: 'Lactose Free', extraAliases: ['amul lactose free', 'lactose free'] },
      { key: 'cow', label: 'Cow Milk (A2)', extraAliases: ['amul cow', 'amul a2'] },
      { key: 'buffalo', label: 'Buffalo A2', extraAliases: ['amul buffalo'], perOverride: [88, 3.5, 5.0, 6.0, 0] },
    ],
  },
  {
    id: 'mother_dairy',
    brand: 'Mother Dairy',
    region: 'national',
    aliases: ['motherdairy', 'md'],
    priority: 94,
    variants: [
      { key: 'full_cream', label: 'Full Cream' },
      { key: 'toned', label: 'Toned' },
      { key: 'double_toned', label: 'Double Toned (Low Fat)' },
      { key: 'cow', label: 'Cow Milk' },
      { key: 'skimmed', label: 'Skimmed' },
    ],
  },
  {
    id: 'nestle_a_plus',
    brand: 'Nestlé a+',
    region: 'national',
    aliases: ['nestle', 'nestle a+', 'nestle a plus', 'a+ milk'],
    priority: 82,
    variants: [
      { key: 'toned', label: 'Toned' },
      { key: 'skimmed', label: 'Slim (Skimmed)', extraAliases: ['nestle slim'] },
      { key: 'lactose_free', label: 'Lactose Free' },
    ],
  },
  {
    id: 'britannia_milk',
    brand: 'Britannia',
    region: 'national',
    aliases: ['britannia milk', 'britannia winkin'],
    priority: 76,
    variants: [
      { key: 'toned', label: 'Toned' },
      { key: 'full_cream', label: 'Full Cream' },
      { key: 'double_toned', label: 'Low Fat' },
    ],
  },
  {
    id: 'dabur_milk',
    brand: 'Dabur',
    region: 'national',
    aliases: ['dabur homemade', 'dabur real activ'],
    priority: 62,
    variants: [{ key: 'toned', label: 'Real Activ Toned' }],
  },
  {
    id: 'goodlife_nandini',
    brand: 'Goodlife (Nandini UHT)',
    region: 'national',
    aliases: ['goodlife', 'nandini goodlife', 'uht milk'],
    priority: 80,
    variants: [
      { key: 'toned', label: 'Toned UHT' },
      { key: 'double_toned', label: 'Slim UHT' },
    ],
  },

  // Farm-Fresh & D2C Brands
  {
    id: 'country_delight',
    brand: 'Country Delight',
    region: 'd2c',
    aliases: ['countrydelight', 'cd milk'],
    priority: 96,
    variants: [
      { key: 'cow', label: 'Fresh Cow Milk' },
      { key: 'buffalo', label: 'Fresh Buffalo Milk' },
      { key: 'double_toned', label: 'Low Fat Cow' },
      { key: 'toned', label: 'Toned' },
    ],
  },
  {
    id: 'akshayakalpa',
    brand: 'Akshayakalpa Organic',
    region: 'd2c',
    aliases: ['akshayakalpa', 'organic milk'],
    priority: 82,
    variants: [
      { key: 'cow', label: 'Organic Cow' },
      { key: 'skimmed', label: 'Slim / Low Fat' },
      { key: 'toned', label: 'Toned' },
    ],
  },
  {
    id: 'pride_of_cows',
    brand: 'Pride of Cows',
    region: 'd2c',
    aliases: ['prideofcows'],
    priority: 74,
    variants: [
      { key: 'cow', label: 'Farm Fresh A2' },
      { key: 'double_toned', label: 'Low Fat' },
    ],
  },
  {
    id: 'provilac',
    brand: 'Provilac',
    region: 'd2c',
    aliases: ['provilac a2', 'provilac high protein'],
    priority: 76,
    variants: [
      { key: 'cow', label: 'A2 Cow' },
      { key: 'lactose_free', label: 'Lactose Free' },
      { key: 'skimmed', label: 'High Protein Skim', perOverride: [54, 6.2, 5.2, 0.4, 0] },
    ],
  },
  {
    id: 'humpy_farms',
    brand: 'Humpy Farms',
    region: 'd2c',
    aliases: ['humpy', 'humpy a2'],
    priority: 68,
    variants: [{ key: 'cow', label: 'A2 Gir Cow' }],
  },
  {
    id: 'sids_farm',
    brand: "Sid's Farm",
    region: 'd2c',
    aliases: ['sids farm', 'sid farm'],
    priority: 72,
    variants: [
      { key: 'cow', label: 'A2 Cow' },
      { key: 'buffalo', label: 'Buffalo' },
      { key: 'skimmed', label: 'Skim Milk' },
    ],
  },
  {
    id: 'mr_milk',
    brand: 'Mr. Milk',
    region: 'd2c',
    aliases: ['mr milk', 'mrmilk'],
    priority: 64,
    variants: [{ key: 'cow', label: 'A2 Desi Cow' }],
  },
  {
    id: 'whyte_farms',
    brand: 'Whyte Farms',
    region: 'd2c',
    aliases: ['whytefarms'],
    priority: 64,
    variants: [
      { key: 'cow', label: 'Cow Milk' },
      { key: 'buffalo', label: 'Buffalo Milk' },
    ],
  },

  // East India (West Bengal, Bihar, Odisha, Northeast)
  {
    id: 'metro_dairy',
    brand: 'Metro Dairy',
    region: 'east',
    aliases: ['metro'],
    priority: 74,
    variants: [
      { key: 'full_cream', label: 'Full Cream' },
      { key: 'toned', label: 'Toned' },
      { key: 'double_toned', label: 'Double Toned' },
    ],
  },
  {
    id: 'banglar_dairy',
    brand: 'Banglar Dairy (Benmilk)',
    region: 'east',
    aliases: ['banglar dairy', 'benmilk', 'mother dairy calcutta'],
    priority: 72,
    variants: [
      { key: 'toned', label: 'Toned' },
      { key: 'standardized', label: 'Standardized' },
      { key: 'double_toned', label: 'Double Toned' },
    ],
  },
  {
    id: 'red_cow',
    brand: 'Red Cow Dairy',
    region: 'east',
    aliases: ['red cow', 'redcow', 'recow', 'red cow milk'],
    priority: 84,
    variants: [
      { key: 'full_cream', label: 'Full Cream' },
      { key: 'toned', label: 'Toned' },
      { key: 'double_toned', label: 'Double Toned (Low Fat)' },
      { key: 'cow', label: 'Cow Milk' },
    ],
  },
  {
    id: 'thacker_dairy',
    brand: 'Thacker Dairy',
    region: 'east',
    aliases: ['thacker'],
    priority: 66,
    variants: [
      { key: 'full_cream', label: 'Full Cream' },
      { key: 'toned', label: 'Toned' },
    ],
  },
  {
    id: 'sudha_comfed',
    brand: 'Sudha (COMFED)',
    region: 'east',
    aliases: ['sudha', 'comfed', 'sudha gold', 'sudha shakti'],
    priority: 78,
    variants: [
      { key: 'full_cream', label: 'Gold (Full Cream)' },
      { key: 'standardized', label: 'Shakti (Standard)' },
      { key: 'toned', label: 'Healthy (Toned)' },
      { key: 'cow', label: 'Cow Milk' },
    ],
  },
  {
    id: 'omfed',
    brand: 'Omfed',
    region: 'east',
    priority: 70,
    variants: [
      { key: 'full_cream', label: 'Gold (Full Cream)' },
      { key: 'toned', label: 'Toned' },
      { key: 'double_toned', label: 'Double Toned' },
    ],
  },
  {
    id: 'purabi',
    brand: 'Purabi',
    region: 'east',
    aliases: ['purabi dairy', 'wamul'],
    priority: 64,
    variants: [
      { key: 'toned', label: 'Smart (Toned)' },
      { key: 'full_cream', label: 'Full Cream' },
    ],
  },
  {
    id: 'medha',
    brand: 'Medha',
    region: 'east',
    aliases: ['medha dairy', 'jharkhand milk'],
    priority: 64,
    variants: [
      { key: 'toned', label: 'Toned' },
      { key: 'full_cream', label: 'Full Cream' },
    ],
  },

  // South India
  {
    id: 'nandini',
    brand: 'Nandini',
    region: 'south',
    aliases: ['kmf', 'nandini blue', 'nandini orange', 'nandini green'],
    priority: 92,
    variants: [
      { key: 'toned', label: 'Toned (Blue)' },
      { key: 'full_cream', label: 'Shubham (Full Cream)' },
      { key: 'standardized', label: 'Special (Green)' },
      { key: 'double_toned', label: 'Double Toned' },
      { key: 'cow', label: 'Samruddhi / Cow' },
    ],
  },
  {
    id: 'aavin',
    brand: 'Aavin',
    region: 'south',
    aliases: ['aavin blue', 'aavin green', 'aavin orange'],
    priority: 82,
    variants: [
      { key: 'toned', label: 'Nice (Toned / Blue)' },
      { key: 'standardized', label: 'Green Magic' },
      { key: 'full_cream', label: 'Full Cream (Orange)' },
      { key: 'double_toned', label: 'Diet (Low Fat)' },
    ],
  },
  {
    id: 'milma',
    brand: 'Milma',
    region: 'south',
    priority: 78,
    variants: [
      { key: 'toned', label: 'Toned (Blue)' },
      { key: 'full_cream', label: 'Rich (Full Cream)' },
      { key: 'double_toned', label: 'Smart (Low Fat)' },
    ],
  },
  {
    id: 'arokya',
    brand: 'Arokya (Hatsun)',
    region: 'south',
    aliases: ['arokya', 'hatsun'],
    priority: 80,
    variants: [
      { key: 'full_cream', label: 'Full Cream' },
      { key: 'toned', label: 'Toned' },
      { key: 'standardized', label: 'Standardized' },
    ],
  },
  {
    id: 'dodla',
    brand: 'Dodla Dairy',
    region: 'south',
    aliases: ['dodla'],
    priority: 74,
    variants: [
      { key: 'full_cream', label: 'Full Cream' },
      { key: 'toned', label: 'Toned' },
      { key: 'double_toned', label: 'Double Toned' },
    ],
  },
  {
    id: 'heritage',
    brand: 'Heritage Foods',
    region: 'south',
    aliases: ['heritage'],
    priority: 76,
    variants: [
      { key: 'full_cream', label: 'Full Cream' },
      { key: 'toned', label: 'Toned' },
      { key: 'double_toned', label: 'Slim (Double Toned)' },
    ],
  },
  {
    id: 'tirumala',
    brand: 'Tirumala',
    region: 'south',
    priority: 70,
    variants: [
      { key: 'full_cream', label: 'Full Cream' },
      { key: 'toned', label: 'Toned' },
    ],
  },
  {
    id: 'jersey',
    brand: 'Jersey (Creamline Dairy)',
    region: 'south',
    aliases: ['jersey', 'creamline'],
    priority: 72,
    variants: [
      { key: 'full_cream', label: 'Full Cream' },
      { key: 'toned', label: 'Toned' },
      { key: 'double_toned', label: 'Double Toned' },
    ],
  },
  {
    id: 'milky_mist',
    brand: 'Milky Mist',
    region: 'south',
    aliases: ['milkymist'],
    priority: 80,
    variants: [
      { key: 'toned', label: 'Toned' },
      { key: 'full_cream', label: 'Full Cream' },
    ],
  },
  {
    id: 'vijaya',
    brand: 'Vijaya',
    region: 'south',
    priority: 68,
    variants: [
      { key: 'toned', label: 'Toned' },
      { key: 'full_cream', label: 'Full Cream' },
    ],
  },

  // North & West India
  {
    id: 'verka',
    brand: 'Verka',
    region: 'north_west',
    priority: 84,
    variants: [
      { key: 'full_cream', label: 'Full Cream' },
      { key: 'standardized', label: 'Shakti (Standard)' },
      { key: 'toned', label: 'Toned' },
      { key: 'double_toned', label: 'Slim (Double Toned)' },
    ],
  },
  {
    id: 'vita',
    brand: 'Vita',
    region: 'north_west',
    priority: 66,
    variants: [
      { key: 'full_cream', label: 'Full Cream' },
      { key: 'toned', label: 'Toned' },
    ],
  },
  {
    id: 'saras',
    brand: 'Saras',
    region: 'north_west',
    priority: 72,
    variants: [
      { key: 'full_cream', label: 'Gold (Full Cream)' },
      { key: 'toned', label: 'Taaza (Toned)' },
    ],
  },
  {
    id: 'parag',
    brand: 'Parag',
    region: 'north_west',
    priority: 68,
    variants: [
      { key: 'full_cream', label: 'Gold (Full Cream)' },
      { key: 'toned', label: 'Toned' },
    ],
  },
  {
    id: 'gokul',
    brand: 'Gokul',
    region: 'north_west',
    priority: 78,
    variants: [
      { key: 'buffalo', label: 'Full Cream Buffalo' },
      { key: 'cow', label: 'Cow Milk' },
      { key: 'toned', label: 'Toned' },
    ],
  },
  {
    id: 'gowardhan',
    brand: 'Gowardhan',
    region: 'north_west',
    priority: 78,
    variants: [
      { key: 'cow', label: 'Fresh Cow' },
      { key: 'full_cream', label: 'Gold (Full Cream)' },
    ],
  },
  {
    id: 'chitale',
    brand: 'Chitale Bandhu',
    region: 'north_west',
    aliases: ['chitale'],
    priority: 76,
    variants: [
      { key: 'buffalo', label: 'Full Cream Buffalo' },
      { key: 'cow', label: 'Cow Milk' },
      { key: 'toned', label: 'Toned' },
    ],
  },
  {
    id: 'paras',
    brand: 'Paras',
    region: 'north_west',
    priority: 68,
    variants: [
      { key: 'full_cream', label: 'Full Cream' },
      { key: 'toned', label: 'Toned' },
    ],
  },
  {
    id: 'ananda',
    brand: 'Ananda',
    region: 'north_west',
    priority: 70,
    variants: [
      { key: 'full_cream', label: 'Full Cream' },
      { key: 'toned', label: 'Toned' },
      { key: 'cow', label: 'Cow Milk' },
    ],
  },
  {
    id: 'madhusudan',
    brand: 'Madhusudan',
    region: 'north_west',
    priority: 66,
    variants: [
      { key: 'full_cream', label: 'Full Cream' },
      { key: 'toned', label: 'Toned' },
    ],
  },
  {
    id: 'gyan',
    brand: 'Gyan',
    region: 'north_west',
    priority: 66,
    variants: [
      { key: 'full_cream', label: 'Full Cream' },
      { key: 'toned', label: 'Toned' },
    ],
  },
  {
    id: 'sanchi',
    brand: 'Sanchi',
    region: 'north_west',
    priority: 66,
    variants: [
      { key: 'full_cream', label: 'Gold (Full Cream)' },
      { key: 'toned', label: 'Toned' },
    ],
  },
  {
    id: 'sumul',
    brand: 'Sumul',
    region: 'north_west',
    priority: 72,
    variants: [
      { key: 'full_cream', label: 'Gold (Full Cream)' },
      { key: 'toned', label: 'Taaza (Toned)' },
      { key: 'double_toned', label: 'Slim (Double Toned)' },
    ],
  },
  {
    id: 'dudhsagar',
    brand: 'Dudhsagar',
    region: 'north_west',
    priority: 66,
    variants: [
      { key: 'full_cream', label: 'Full Cream' },
      { key: 'toned', label: 'Toned' },
    ],
  },
  {
    id: 'mahanand',
    brand: 'Mahanand',
    region: 'north_west',
    priority: 64,
    variants: [
      { key: 'full_cream', label: 'Full Cream' },
      { key: 'toned', label: 'Toned' },
    ],
  },
  {
    id: 'warana',
    brand: 'Warana',
    region: 'north_west',
    priority: 64,
    variants: [
      { key: 'full_cream', label: 'Full Cream' },
      { key: 'toned', label: 'Toned' },
    ],
  },
  {
    id: 'katraj',
    brand: 'Katraj',
    region: 'north_west',
    priority: 64,
    variants: [
      { key: 'full_cream', label: 'Full Cream' },
      { key: 'toned', label: 'Toned' },
    ],
  },
]

const MILK_ITEMS: CatalogFood[] = MILK_BRANDS.flatMap((spec) =>
  spec.variants.map((v) => ({
    id: `milk_${spec.id}_${v.key}`,
    name: `${spec.brand} ${v.label} Milk`,
    brand: spec.brand,
    region: spec.region,
    category: 'milk' as const,
    variant: v.label,
    groupKey: `milk_${spec.id}`,
    aliases: [
      spec.brand.toLowerCase(),
      v.label.toLowerCase(),
      `${spec.brand.toLowerCase()} milk`,
      `${v.key.replace('_', ' ')} milk`,
      'milk',
      'doodh',
      ...(spec.aliases ?? []),
      ...(v.extraAliases ?? []),
    ],
    unit: 'ml',
    grams: 250,
    per: v.perOverride ?? MILK_PROFILES[v.key],
    veg: true,
    priority: (spec.priority ?? 65) + (v.key === 'toned' ? 2 : v.key === 'lactose_free' ? 1 : 0),
  })),
)

const BRANDED_AND_PANTRY_ITEMS: CatalogFood[] = [
  // Paneer
  { id: 'paneer_amul_hp', name: 'Amul High Protein Paneer', brand: 'Amul', category: 'paneer', variant: 'High Protein', groupKey: 'paneer_amul', aliases: ['amul', 'paneer', 'high protein paneer', 'low fat paneer'], unit: 'g', grams: 100, per: [179, 25, 2.5, 7.5, 0], veg: true, priority: 102, note: '25g protein · low fat' },
  { id: 'paneer_amul_malai', name: 'Amul Malai Paneer', brand: 'Amul', category: 'paneer', variant: 'Malai', groupKey: 'paneer_amul', aliases: ['amul', 'amul paneer', 'malai paneer', 'paneer'], unit: 'g', grams: 100, per: [296, 18, 4, 23, 0], veg: true, priority: 95 },
  { id: 'paneer_mother_dairy', name: 'Mother Dairy Paneer', brand: 'Mother Dairy', category: 'paneer', variant: 'Fresh', aliases: ['mother dairy', 'paneer'], unit: 'g', grams: 100, per: [290, 18, 3.8, 22, 0], veg: true, priority: 86 },
  { id: 'paneer_country_delight', name: 'Country Delight Low Fat Paneer', brand: 'Country Delight', category: 'paneer', variant: 'Low Fat', groupKey: 'paneer_cd', aliases: ['country delight', 'low fat paneer', 'paneer'], unit: 'g', grams: 100, per: [195, 22, 3, 10, 0], veg: true, priority: 90 },
  { id: 'paneer_country_delight_reg', name: 'Country Delight Malai Paneer', brand: 'Country Delight', category: 'paneer', variant: 'Malai', groupKey: 'paneer_cd', aliases: ['country delight', 'paneer'], unit: 'g', grams: 100, per: [292, 18, 3.5, 22.5, 0], veg: true, priority: 82 },
  { id: 'paneer_milky_mist', name: 'Milky Mist Paneer', brand: 'Milky Mist', category: 'paneer', variant: 'Classic', aliases: ['milky mist', 'paneer'], unit: 'g', grams: 100, per: [288, 18, 4, 22, 0], veg: true, priority: 80 },
  { id: 'paneer_gowardhan', name: 'Gowardhan Fresh Paneer', brand: 'Gowardhan', category: 'paneer', variant: 'Cow Milk', aliases: ['gowardhan', 'paneer'], unit: 'g', grams: 100, per: [275, 19, 3.5, 20, 0], veg: true, priority: 78 },
  { id: 'paneer_nandini', name: 'Nandini Paneer', brand: 'Nandini', category: 'paneer', variant: 'Fresh', aliases: ['nandini', 'paneer'], unit: 'g', grams: 100, per: [290, 18, 4, 22, 0], veg: true, priority: 80 },
  { id: 'paneer_verka', name: 'Verka Paneer', brand: 'Verka', category: 'paneer', variant: 'Fresh', aliases: ['verka', 'paneer'], unit: 'g', grams: 100, per: [288, 18, 4, 22, 0], veg: true, priority: 74 },
  { id: 'paneer_akshayakalpa', name: 'Akshayakalpa Organic Paneer', brand: 'Akshayakalpa', category: 'paneer', variant: 'Organic', aliases: ['akshayakalpa', 'organic paneer', 'paneer'], unit: 'g', grams: 100, per: [280, 19, 3, 21, 0], veg: true, priority: 76 },
  { id: 'paneer_homemade_lowfat', name: 'Homemade Low-Fat Paneer (Toned)', category: 'paneer', variant: 'Low Fat', aliases: ['homemade paneer', 'low fat paneer', 'toned milk paneer', 'paneer'], unit: 'g', grams: 100, per: [185, 21, 3.5, 9.5, 0], veg: true, priority: 88 },

  // Curd, Dahi, Greek Yogurt & Skyr
  { id: 'curd_epigamia_turbo', name: 'Epigamia Turbo Protein Yogurt', brand: 'Epigamia', category: 'curd', variant: 'Natural', groupKey: 'epigamia', aliases: ['epigamia', 'turbo', 'protein yogurt', 'greek yogurt', 'curd', 'dahi'], unit: 'g', grams: 150, per: [65, 12, 4, 0.1, 0], veg: true, priority: 98, note: '12g protein · 0g added sugar' },
  { id: 'curd_epigamia_greek', name: 'Epigamia Greek Yogurt (Natural)', brand: 'Epigamia', category: 'curd', variant: 'Greek', groupKey: 'epigamia', aliases: ['epigamia', 'greek yogurt', 'curd', 'dahi'], unit: 'g', grams: 90, per: [82, 7.6, 4.5, 3.5, 0], veg: true, priority: 90 },
  { id: 'curd_milky_mist_skyr', name: 'Milky Mist Skyr (Plain)', brand: 'Milky Mist', category: 'curd', variant: 'Skyr', groupKey: 'milky_mist_curd', aliases: ['milky mist', 'skyr', 'protein curd', 'greek yogurt', 'curd'], unit: 'g', grams: 100, per: [96, 11, 9.5, 1.5, 0], veg: true, priority: 96, note: '11g protein · high calcium' },
  { id: 'curd_amul_masti', name: 'Amul Masti Dahi', brand: 'Amul', category: 'curd', variant: 'Set Curd', aliases: ['amul', 'amul dahi', 'amul masti', 'curd', 'dahi'], unit: 'g', grams: 150, per: [61, 3.5, 4.8, 3.1, 0], veg: true, priority: 94 },
  { id: 'curd_mother_dairy', name: 'Mother Dairy Classic Dahi', brand: 'Mother Dairy', category: 'curd', variant: 'Set Curd', aliases: ['mother dairy', 'dahi', 'curd'], unit: 'g', grams: 150, per: [62, 3.5, 4.7, 3.2, 0], veg: true, priority: 86 },
  { id: 'curd_country_delight', name: 'Country Delight Dahi', brand: 'Country Delight', category: 'curd', variant: 'Cow/Low Fat', aliases: ['country delight', 'dahi', 'curd'], unit: 'g', grams: 150, per: [64, 3.8, 4.5, 3.5, 0], veg: true, priority: 88 },
  { id: 'curd_nandini', name: 'Nandini Curd', brand: 'Nandini', category: 'curd', variant: 'Set Curd', aliases: ['nandini', 'curd', 'dahi'], unit: 'g', grams: 150, per: [62, 3.4, 4.8, 3.2, 0], veg: true, priority: 82 },
  { id: 'curd_arokya', name: 'Arokya Curd', brand: 'Arokya', category: 'curd', variant: 'Set Curd', aliases: ['arokya', 'hatsun', 'curd', 'dahi'], unit: 'g', grams: 150, per: [66, 3.3, 4.9, 3.8, 0], veg: true, priority: 76 },
  { id: 'curd_heritage', name: 'Heritage Curd', brand: 'Heritage', category: 'curd', variant: 'Set Curd', aliases: ['heritage', 'curd', 'dahi'], unit: 'g', grams: 150, per: [62, 3.4, 4.7, 3.2, 0], veg: true, priority: 76 },
  { id: 'curd_verka', name: 'Verka Dahi', brand: 'Verka', category: 'curd', variant: 'Set Curd', aliases: ['verka', 'dahi', 'curd'], unit: 'g', grams: 150, per: [63, 3.4, 4.8, 3.3, 0], veg: true, priority: 76 },
  { id: 'curd_homemade_lf', name: 'Homemade Low-Fat Curd', category: 'curd', variant: 'Toned', aliases: ['homemade curd', 'low fat curd', 'ghar ka dahi', 'curd', 'dahi'], unit: 'katori', grams: 150, per: [49, 3.6, 4.9, 1.5, 0], veg: true, priority: 84 },
  { id: 'amul_chaas', name: 'Amul Masti Spiced Buttermilk (Chaas)', brand: 'Amul', category: 'curd', variant: 'Drink', aliases: ['chaas', 'buttermilk', 'amul chaas', 'chhach'], unit: 'ml', grams: 200, per: [34, 1.7, 2.7, 1.8, 0], veg: true, priority: 82 },

  // Protein Powders
  { id: 'whey_on_gold', name: 'ON Gold Standard 100% Whey', brand: 'Optimum Nutrition', category: 'protein', variant: 'Blend', aliases: ['on whey', 'gold standard', 'optimum nutrition', 'whey', 'protein powder'], unit: 'scoop', grams: 31, per: [387, 77.4, 9.7, 4.8, 0], veg: true, priority: 100, note: '24g protein / scoop' },
  { id: 'whey_mb_biozyme', name: 'MuscleBlaze Biozyme Performance Whey', brand: 'MuscleBlaze', category: 'protein', variant: 'EAF Blend', groupKey: 'whey_mb', aliases: ['muscleblaze', 'mb', 'biozyme', 'whey', 'protein powder'], unit: 'scoop', grams: 33, per: [376, 75.8, 12.1, 3.9, 0], veg: true, priority: 98, note: '25g protein / scoop' },
  { id: 'whey_mb_gold_iso', name: 'MuscleBlaze Whey Gold Isolate', brand: 'MuscleBlaze', category: 'protein', variant: 'Isolate', groupKey: 'whey_mb', aliases: ['muscleblaze', 'whey gold', 'isolate', 'protein powder'], unit: 'scoop', grams: 30, per: [373, 83.3, 6.7, 2.0, 0], veg: true, priority: 90, note: '25g protein · isolate' },
  { id: 'whey_avvatar', name: 'Avvatar Whey Protein', brand: 'Avvatar', category: 'protein', variant: '100% Whey', aliases: ['avvatar', 'avatar', 'whey', 'protein powder'], unit: 'scoop', grams: 35, per: [391, 77.1, 8.6, 5.1, 0], veg: true, priority: 92, note: '27g protein / scoop' },
  { id: 'whey_naturaltein', name: 'Naturaltein Whey Protein', brand: 'Naturaltein', category: 'protein', variant: 'Stevia', aliases: ['naturaltein', 'whey', 'protein powder'], unit: 'scoop', grams: 30, per: [380, 76.7, 8.0, 4.5, 0], veg: true, priority: 86, note: '23g protein / scoop' },
  { id: 'whey_isopure', name: 'Isopure Zero Carb Isolate', brand: 'Isopure', category: 'protein', variant: 'Zero Carb', aliases: ['isopure', 'isolate', 'zero carb', 'protein powder'], unit: 'scoop', grams: 31, per: [355, 80.6, 0, 0.5, 0], veg: true, priority: 88, note: '25g protein · 0g carb' },
  { id: 'whey_nakpro_perform', name: 'Nakpro Perform Whey', brand: 'Nakpro', category: 'protein', variant: 'Concentrate', groupKey: 'whey_nakpro', aliases: ['nakpro', 'nakpro perform', 'budget whey', 'protein powder'], unit: 'scoop', grams: 33, per: [388, 72.7, 13.6, 4.5, 0], veg: true, priority: 94, note: '24g protein · budget pick' },
  { id: 'whey_nakpro_impact', name: 'Nakpro Impact Whey', brand: 'Nakpro', category: 'protein', variant: 'Budget Blend', groupKey: 'whey_nakpro', aliases: ['nakpro', 'nakpro impact', 'protein powder'], unit: 'scoop', grams: 45, per: [375, 53.3, 28.0, 5.0, 0], veg: true, priority: 80, note: '24g protein / 45g scoop' },
  { id: 'whey_asitis_atom', name: 'As-It-Is ATOM Whey', brand: 'As-It-Is', category: 'protein', variant: 'Unflavoured/Blend', aliases: ['asitis', 'as it is', 'atom whey', 'protein powder'], unit: 'scoop', grams: 36, per: [380, 75.0, 10.0, 4.2, 0], veg: true, priority: 88, note: '27g protein / scoop' },
  { id: 'protein_plant_pea', name: 'Plant Protein (Pea & Brown Rice)', category: 'protein', variant: 'Vegan', aliases: ['plant protein', 'vegan protein', 'pea protein', 'protein powder'], unit: 'scoop', grams: 35, per: [370, 71.4, 12.0, 4.0, 3.0], veg: true, priority: 78, note: '25g protein · dairy free' },
  { id: 'protein_casein', name: 'Micellar Casein Protein', category: 'protein', variant: 'Slow Release', aliases: ['casein', 'night protein', 'protein powder'], unit: 'scoop', grams: 34, per: [353, 70.6, 11.8, 2.9, 1.0], veg: true, priority: 74 },

  // Oats & High-Protein Oats
  { id: 'oats_yogabar_hp', name: 'Yogabar High Protein Oats', brand: 'Yogabar', category: 'oats', variant: 'High Protein', aliases: ['yogabar', 'protein oats', 'high protein oats', 'oats', 'dark chocolate oats'], unit: 'g', grams: 50, per: [375, 26, 55.2, 7.8, 9.8], veg: true, priority: 100, note: '26g protein / 100g' },
  { id: 'oats_pintola_hp', name: 'Pintola High Protein Oats', brand: 'Pintola', category: 'oats', variant: 'High Protein', aliases: ['pintola', 'pintola oats', 'protein oats', 'high protein oats', 'oats'], unit: 'g', grams: 50, per: [392, 26, 54.6, 7.8, 9.6], veg: true, priority: 98, note: '26g protein / 100g' },
  { id: 'oats_mb_hp', name: 'MuscleBlaze High Protein Oats', brand: 'MuscleBlaze', category: 'oats', variant: 'High Protein', aliases: ['muscleblaze', 'mb oats', 'protein oats', 'high protein oats', 'oats'], unit: 'g', grams: 50, per: [378, 22, 60, 8.3, 12.5], veg: true, priority: 95, note: '22g protein / 100g' },
  { id: 'oats_quaker', name: 'Quaker Rolled Oats', brand: 'Quaker', category: 'oats', variant: 'Rolled', aliases: ['quaker', 'rolled oats', 'oats'], unit: 'g', grams: 40, per: [389, 13.5, 67, 7.5, 10], veg: true, priority: 88 },
  { id: 'oats_saffola', name: 'Saffola Rolled Oats', brand: 'Saffola', category: 'oats', variant: 'Plain', aliases: ['saffola', 'saffola oats', 'oats'], unit: 'g', grams: 40, per: [385, 13.2, 66.5, 7.2, 10.5], veg: true, priority: 85 },
  { id: 'oats_bagrrys', name: "Bagrry's White Oats", brand: "Bagrry's", category: 'oats', variant: 'White Oats', aliases: ['bagrrys', 'bagrry', 'oats'], unit: 'g', grams: 40, per: [380, 14, 65, 7, 10.8], veg: true, priority: 80 },
  { id: 'oats_steel_cut', name: 'Steel-Cut Oats (Dry)', category: 'oats', variant: 'Whole Grain', aliases: ['steel cut', 'steel-cut oats', 'oats'], unit: 'g', grams: 40, per: [379, 13.5, 67.5, 6.5, 10.2], veg: true, priority: 76 },

  // Bread (ALWAYS prioritize 100% Atta / Zero Maida Bread!)
  { id: 'bread_harvest_atta', name: 'Harvest Gold 100% Atta Bread', brand: 'Harvest Gold', category: 'bread', variant: '100% Atta', aliases: ['bread', 'atta bread', 'harvest gold', 'whole wheat bread', 'toast', 'slice'], unit: 'slice', grams: 30, per: [248, 10.1, 46.5, 2.1, 6.4], veg: true, priority: 105, note: 'Recommended · 100% whole wheat' },
  { id: 'bread_thf_zero_maida', name: 'The Health Factory Zero Maida Atta Bread', brand: 'The Health Factory', category: 'bread', variant: 'Zero Maida', aliases: ['bread', 'atta bread', 'zero maida', 'health factory', 'whole wheat bread'], unit: 'slice', grams: 30, per: [252, 10.5, 45.0, 2.5, 7.2], veg: true, priority: 104, note: 'Recommended · 0% maida' },
  { id: 'bread_britannia_atta', name: 'Britannia 100% Whole Wheat Atta Bread', brand: 'Britannia', category: 'bread', variant: '100% Atta', aliases: ['bread', 'atta bread', 'britannia', 'whole wheat bread'], unit: 'slice', grams: 30, per: [250, 9.8, 47.0, 2.2, 6.0], veg: true, priority: 102, note: 'Recommended · whole wheat' },
  { id: 'bread_english_oven_atta', name: 'English Oven 100% Atta Bread', brand: 'English Oven', category: 'bread', variant: '100% Atta', aliases: ['bread', 'atta bread', 'english oven', 'whole wheat bread'], unit: 'slice', grams: 30, per: [249, 9.6, 46.8, 2.3, 5.8], veg: true, priority: 98, note: 'Recommended · whole wheat' },
  { id: 'bread_modern_atta', name: 'Modern Whole Wheat Atta Bread', brand: 'Modern', category: 'bread', variant: 'Atta', aliases: ['bread', 'atta bread', 'modern bread', 'whole wheat'], unit: 'slice', grams: 30, per: [251, 9.5, 47.2, 2.2, 5.5], veg: true, priority: 95 },
  { id: 'bread_multigrain', name: 'Multigrain Bread (Whole Wheat)', category: 'bread', variant: 'Multigrain', aliases: ['bread', 'multigrain bread', 'multigrain'], unit: 'slice', grams: 32, per: [265, 10.2, 46.0, 4.0, 6.5], veg: true, priority: 84 },
  { id: 'bread_brown', name: 'Brown Bread', category: 'bread', variant: 'Brown', aliases: ['bread', 'brown bread'], unit: 'slice', grams: 30, per: [258, 9.0, 49.0, 2.8, 3.8], veg: true, priority: 66 },
  { id: 'bread_sourdough', name: 'Sourdough Bread', category: 'bread', variant: 'Artisan', aliases: ['bread', 'sourdough'], unit: 'slice', grams: 40, per: [272, 10.0, 52.0, 1.8, 3.0], veg: true, priority: 64 },
  { id: 'bread_white', name: 'White Bread (Maida)', category: 'bread', variant: 'White', aliases: ['white bread', 'maida bread', 'bread'], unit: 'slice', grams: 28, per: [266, 7.6, 51.0, 3.0, 2.2], veg: true, priority: 40, note: 'Prefer 100% Atta bread for fiber' },

  // Soya Chunks & Granules
  { id: 'soya_nutrela_dry', name: 'Nutrela Soya Chunks (Dry)', brand: 'Nutrela', category: 'soya', variant: 'Dry', groupKey: 'soya_nutrela', aliases: ['nutrela', 'soya', 'soya chunks', 'soy chunks', 'meal maker'], unit: 'g', grams: 50, per: [345, 52, 33, 0.5, 13], veg: true, priority: 100, note: '52g protein / 100g dry' },
  { id: 'soya_nutrela_boiled', name: 'Nutrela Soya Chunks (Boiled)', brand: 'Nutrela', category: 'soya', variant: 'Boiled', groupKey: 'soya_nutrela', aliases: ['soya', 'soya chunks boiled', 'boiled soya', 'meal maker'], unit: 'g', grams: 150, per: [115, 17.3, 11, 0.2, 4.3], veg: true, priority: 95 },
  { id: 'soya_fortune_dry', name: 'Fortune Soya Chunks (Dry)', brand: 'Fortune', category: 'soya', variant: 'Dry', aliases: ['fortune soya', 'soya chunks', 'soya'], unit: 'g', grams: 50, per: [345, 52, 33, 0.5, 13], veg: true, priority: 86 },
  { id: 'soya_saffola_dry', name: 'Saffola Soya Chunks (Dry)', brand: 'Saffola', category: 'soya', variant: 'Dry', aliases: ['saffola soya', 'soya chunks', 'soya'], unit: 'g', grams: 50, per: [344, 52, 32, 0.6, 13], veg: true, priority: 84 },
  { id: 'soya_granules_dry', name: 'Nutrela Soya Granules (Dry)', brand: 'Nutrela', category: 'soya', variant: 'Granules', aliases: ['soya granules', 'soya keema', 'nutrela', 'soya'], unit: 'g', grams: 50, per: [345, 52, 33, 0.5, 13], veg: true, priority: 88 },
  { id: 'tofu_firm', name: 'Firm Tofu', category: 'soya', variant: 'Tofu', aliases: ['tofu', 'soy paneer', 'soya paneer'], unit: 'g', grams: 100, per: [144, 15.8, 3.0, 8.7, 2.3], veg: true, priority: 86 },

  // Peanut Butter & Honey
  { id: 'pb_pintola_unsweet', name: 'Pintola All-Natural Unsweetened PB', brand: 'Pintola', category: 'pb_honey', variant: 'Unsweetened', groupKey: 'pb_pintola', aliases: ['pintola', 'peanut butter', 'pb', 'unsweetened pb'], unit: 'tbsp', grams: 16, per: [625, 30, 17, 50, 8.5], veg: true, priority: 100, note: '30g protein · 0 added sugar' },
  { id: 'pb_pintola_hp', name: 'Pintola High Protein Peanut Butter', brand: 'Pintola', category: 'pb_honey', variant: 'High Protein', groupKey: 'pb_pintola', aliases: ['pintola', 'high protein pb', 'peanut butter', 'pb'], unit: 'tbsp', grams: 16, per: [580, 37, 18, 40, 7], veg: true, priority: 98, note: '37g protein / 100g' },
  { id: 'pb_myfitness_choc', name: 'MyFitness Chocolate Peanut Butter', brand: 'MyFitness', category: 'pb_honey', variant: 'Chocolate', groupKey: 'pb_myfitness', aliases: ['myfitness', 'chocolate pb', 'peanut butter', 'pb'], unit: 'tbsp', grams: 16, per: [615, 22, 26, 48, 6], veg: true, priority: 92 },
  { id: 'pb_myfitness_nat', name: 'MyFitness Natural Unsweetened PB', brand: 'MyFitness', category: 'pb_honey', variant: 'Natural', groupKey: 'pb_myfitness', aliases: ['myfitness', 'natural pb', 'peanut butter', 'pb'], unit: 'tbsp', grams: 16, per: [620, 30, 16, 49, 8], veg: true, priority: 94 },
  { id: 'pb_alpino_hp', name: 'Alpino High Protein Peanut Butter', brand: 'Alpino', category: 'pb_honey', variant: 'High Protein', aliases: ['alpino', 'peanut butter', 'pb'], unit: 'tbsp', grams: 16, per: [590, 34, 19, 43, 7], veg: true, priority: 86 },
  { id: 'pb_sundrop', name: 'Sundrop Creamy Peanut Butter', brand: 'Sundrop', category: 'pb_honey', variant: 'Creamy', aliases: ['sundrop', 'peanut butter', 'pb'], unit: 'tbsp', grams: 16, per: [610, 26, 22, 47, 6], veg: true, priority: 78 },
  { id: 'pb_disano', name: 'DiSano All Natural Peanut Butter', brand: 'DiSano', category: 'pb_honey', variant: 'Natural', aliases: ['disano', 'peanut butter', 'pb'], unit: 'tbsp', grams: 16, per: [622, 30, 17, 50, 8], veg: true, priority: 80 },
  { id: 'honey_dabur', name: 'Dabur Honey', brand: 'Dabur', category: 'pb_honey', variant: 'Pure', aliases: ['dabur honey', 'honey', 'shahad'], unit: 'tbsp', grams: 20, per: [320, 0, 80, 0, 0], veg: true, priority: 96 },
  { id: 'honey_saffola', name: 'Saffola Honey', brand: 'Saffola', category: 'pb_honey', variant: 'Pure', aliases: ['saffola honey', 'honey', 'shahad'], unit: 'tbsp', grams: 20, per: [318, 0, 79.5, 0, 0], veg: true, priority: 90 },
  { id: 'honey_patanjali', name: 'Patanjali Honey', brand: 'Patanjali', category: 'pb_honey', variant: 'Pure', aliases: ['patanjali honey', 'honey', 'shahad'], unit: 'tbsp', grams: 20, per: [315, 0, 79, 0, 0], veg: true, priority: 86 },
  { id: 'honey_apis', name: 'Apis Himalaya Honey', brand: 'Apis', category: 'pb_honey', variant: 'Himalaya', aliases: ['apis honey', 'honey', 'shahad'], unit: 'tbsp', grams: 20, per: [320, 0, 80, 0, 0], veg: true, priority: 78 },
  { id: 'honey_zandu', name: 'Zandu Pure Honey', brand: 'Zandu', category: 'pb_honey', variant: 'Pure', aliases: ['zandu honey', 'honey', 'shahad'], unit: 'tbsp', grams: 20, per: [320, 0, 80, 0, 0], veg: true, priority: 78 },

  // Everyday High-Value Indian Staples
  { id: 'egg_boiled', name: 'Boiled egg', category: 'staples', aliases: ['egg', 'anda', 'boiled egg', 'boiled anda'], unit: 'piece', grams: 50, per: [155, 12.6, 1.1, 10.6, 0], veg: false, priority: 96 },
  { id: 'egg_white', name: 'Boiled Egg Whites', category: 'staples', aliases: ['egg white', 'egg whites', 'safedi'], unit: 'piece', grams: 33, per: [52, 10.9, 0.7, 0.2, 0], veg: false, priority: 94, note: 'Pure lean protein' },
  { id: 'chicken_breast', name: 'Chicken breast (cooked)', category: 'staples', aliases: ['chicken', 'chicken breast', 'grilled chicken', 'boiled chicken'], unit: 'g', grams: 100, per: [165, 31, 0, 3.6, 0], veg: false, priority: 98 },
  { id: 'fish_rohu', name: 'Rohu / Fish Curry (lean)', category: 'staples', aliases: ['fish', 'rohu', 'katla', 'machli'], unit: 'g', grams: 120, per: [132, 20, 2, 4.8, 0], veg: false, priority: 84 },
  { id: 'sattu', name: 'Roasted Chana Sattu', category: 'staples', aliases: ['sattu', 'chana sattu', 'sattu drink'], unit: 'g', grams: 40, per: [375, 22.5, 58, 5.5, 10], veg: true, priority: 92, note: 'Classic Indian budget protein' },
  { id: 'besan_chilla', name: 'Besan Chilla', category: 'staples', aliases: ['besan chilla', 'chilla', 'gram flour pancake'], unit: 'piece', grams: 80, per: [185, 9.5, 25, 5.2, 4.5], veg: true, priority: 88 },
  { id: 'moong_chilla', name: 'Moong Dal Chilla', category: 'staples', aliases: ['moong chilla', 'moong dal chilla', 'pesarattu'], unit: 'piece', grams: 85, per: [162, 10.5, 23, 3.0, 4.8], veg: true, priority: 90 },
  { id: 'sprouts_moong', name: 'Moong Sprouts (Mixed)', category: 'staples', aliases: ['sprouts', 'moong sprouts', 'ankurit moong'], unit: 'katori', grams: 100, per: [82, 7.2, 13.5, 0.5, 3.8], veg: true, priority: 86 },
  { id: 'roasted_chana', name: 'Roasted Chana (Bhuna Chana)', category: 'staples', aliases: ['chana', 'roasted chana', 'bhuna chana'], unit: 'g', grams: 40, per: [369, 20, 58, 5.8, 12], veg: true, priority: 90 },
  { id: 'makhana', name: 'Roasted Makhana (Fox Nuts)', category: 'staples', aliases: ['makhana', 'fox nuts', 'lotus seeds'], unit: 'g', grams: 30, per: [347, 9.7, 76.9, 0.1, 14.5], veg: true, priority: 84 },
  { id: 'dal_moong_cooked', name: 'Dal (Moong / Toor, cooked)', category: 'staples', aliases: ['dal', 'toor dal', 'moong dal', 'yellow dal'], unit: 'katori', grams: 150, per: [105, 5.5, 13, 3.5, 3], veg: true, priority: 88 },
  { id: 'rajma_cooked', name: 'Rajma (cooked)', category: 'staples', aliases: ['rajma', 'kidney beans'], unit: 'katori', grams: 150, per: [125, 6, 17, 4, 5], veg: true, priority: 86 },
  { id: 'chole_cooked', name: 'Chole (cooked)', category: 'staples', aliases: ['chole', 'chana masala', 'chickpeas'], unit: 'katori', grams: 150, per: [150, 6.5, 19, 6, 5], veg: true, priority: 84 },
  { id: 'roti', name: 'Atta Roti / Phulka', category: 'staples', aliases: ['roti', 'chapati', 'phulka', 'atta roti'], unit: 'roti', grams: 40, per: [265, 8.5, 50, 3.5, 6], veg: true, priority: 92 },
  { id: 'cooked_rice', name: 'Cooked Rice (Steamed)', category: 'staples', aliases: ['rice', 'chawal', 'cooked rice'], unit: 'katori', grams: 150, per: [130, 2.7, 28, 0.3, 0.4], veg: true, priority: 86 },
  { id: 'poha', name: 'Poha', category: 'staples', aliases: ['poha', 'flattened rice'], unit: 'plate', grams: 200, per: [150, 3, 25, 4.5, 1.5], veg: true, priority: 82 },
  { id: 'idli', name: 'Idli', category: 'staples', aliases: ['idli'], unit: 'piece', grams: 40, per: [140, 4.5, 29, 0.5, 1.5], veg: true, priority: 82 },
  { id: 'amul_cheese_slice', name: 'Amul Cheese Slice', brand: 'Amul', category: 'staples', aliases: ['amul cheese', 'cheese slice', 'cheese'], unit: 'slice', grams: 20, per: [311, 20, 1.5, 25, 0], veg: true, priority: 78 },
  { id: 'amul_butter', name: 'Amul Salted Butter', brand: 'Amul', category: 'staples', aliases: ['amul butter', 'butter', 'makhan'], unit: 'tbsp', grams: 10, per: [722, 0.5, 0, 80, 0], veg: true, priority: 76 },
  { id: 'ghee_cow', name: 'Pure Cow Ghee', category: 'staples', aliases: ['ghee', 'cow ghee', 'amul ghee', 'gowardhan ghee'], unit: 'tsp', grams: 5, per: [900, 0, 0, 100, 0], veg: true, priority: 78 },
  { id: 'almonds', name: 'Almonds (Badam)', category: 'staples', aliases: ['almonds', 'almond', 'badam'], unit: 'g', grams: 15, per: [580, 21, 22, 50, 12], veg: true, priority: 82 },
  { id: 'chia_seeds', name: 'Chia Seeds', category: 'staples', aliases: ['chia', 'chia seeds', 'seeds'], unit: 'tbsp', grams: 12, per: [486, 16.5, 42, 31, 34], veg: true, priority: 78 },
  { id: 'flax_seeds', name: 'Flax Seeds (Alsi)', category: 'staples', aliases: ['flax', 'flax seeds', 'alsi'], unit: 'tbsp', grams: 10, per: [534, 18.3, 29, 42, 27], veg: true, priority: 76 },
  { id: 'banana', name: 'Banana (Kela)', category: 'staples', aliases: ['banana', 'kela'], unit: 'piece', grams: 110, per: [89, 1.1, 23, 0.3, 2.6], veg: true, priority: 88 },
  { id: 'apple', name: 'Apple (Seb)', category: 'staples', aliases: ['apple', 'seb'], unit: 'piece', grams: 180, per: [52, 0.3, 14, 0.2, 2.4], veg: true, priority: 80 },
  { id: 'dates', name: 'Dates (Khajoor)', category: 'staples', aliases: ['dates', 'khajoor'], unit: 'piece', grams: 8, per: [277, 1.8, 75, 0.2, 6.7], veg: true, priority: 76 },
  { id: 'sweet_potato', name: 'Sweet Potato (Shakarkandi)', category: 'staples', aliases: ['sweet potato', 'shakarkandi'], unit: 'g', grams: 150, per: [86, 1.6, 20, 0.1, 3], veg: true, priority: 76 },
  { id: 'protein_bar_yogabar', name: 'Yogabar Protein Bar (20g)', brand: 'Yogabar', category: 'staples', aliases: ['protein bar', 'yogabar', 'bar'], unit: 'piece', grams: 60, per: [390, 33.3, 35, 13.3, 11.7], veg: true, priority: 84, note: '20g protein / bar' },
  { id: 'protein_bar_max', name: 'RiteBite Max Protein Bar (20g)', brand: 'RiteBite', category: 'staples', aliases: ['max protein', 'ritebite', 'protein bar'], unit: 'piece', grams: 70, per: [380, 28.6, 40, 11.4, 8.6], veg: true, priority: 82, note: '20g protein / bar' },
]

export const INDIAN_FOODS_CATALOG: CatalogFood[] = [...MILK_ITEMS, ...BRANDED_AND_PANTRY_ITEMS]

export const MILK_BRAND_LIST = MILK_BRANDS.map((m) => m.brand)

export function catalogFoodToPortion(food: CatalogFood, amount?: number): Portion {
  const qty = amount ?? (food.unit === 'g' || food.unit === 'ml' ? food.grams : 1)
  const grams = food.unit === 'g' || food.unit === 'ml' ? qty : food.grams * qty
  const k = grams / 100
  const [kcal, p, c, fat, fiber] = food.per
  return fromItem({
    name: food.name,
    quantity: qty,
    unit: food.unit,
    gramsEstimate: grams,
    calories: kcal * k,
    proteinG: p * k,
    carbsG: c * k,
    fatG: fat * k,
    fiberG: fiber * k,
    confidence: 'high',
  })
}

export function getVariantsForGroup(groupKey: string): CatalogFood[] {
  return INDIAN_FOODS_CATALOG.filter((f) => f.groupKey === groupKey)
}

const SEARCH_INDEX = new Map<string, string>(
  INDIAN_FOODS_CATALOG.map((food) => [
    food.id,
    [
      food.name,
      food.brand ?? '',
      food.variant ?? '',
      food.region ? REGION_LABELS[food.region] : '',
      ...food.aliases,
    ].join(' ').toLowerCase(),
  ]),
)

export function searchCatalog(
  query: string,
  options?: { category?: FoodCategory | 'all'; vegOnly?: boolean; limit?: number },
): CatalogFood[] {
  const q = query.trim().toLowerCase()
  const tokens = q.split(/\s+/).filter(Boolean)
  const vegOnly = options?.vegOnly ?? false
  const cat = options?.category ?? 'all'

  return INDIAN_FOODS_CATALOG.filter((food) => {
    if (vegOnly && !food.veg) return false
    if (cat !== 'all' && food.category !== cat) return false
    if (!tokens.length) return true
    const haystack = SEARCH_INDEX.get(food.id) ?? ''
    return tokens.every((tok) => haystack.includes(tok))
  }).sort((a, b) => {
    // Always float Atta bread ahead when query mentions "bread"
    if (q.includes('bread')) {
      const aAtta = a.category === 'bread' && a.name.toLowerCase().includes('atta') ? 1 : 0
      const bAtta = b.category === 'bread' && b.name.toLowerCase().includes('atta') ? 1 : 0
      if (aAtta !== bAtta) return bAtta - aAtta
    }
    const aExact = q && a.name.toLowerCase().startsWith(q) ? 25 : 0
    const bExact = q && b.name.toLowerCase().startsWith(q) ? 25 : 0
    return (bExact + (b.priority ?? 50)) - (aExact + (a.priority ?? 50))
  }).slice(0, options?.limit ?? 60)
}
