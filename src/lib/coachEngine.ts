import { MILK_BRAND_LIST } from './indianFoodsCatalog.ts'
import { getPreferredMilkBrand } from './foodHabits.ts'
import { dietFlagsShort, type DietHealthScreening } from './healthProfile.ts'

export type CoachLang = 'Auto' | 'English' | 'Hinglish' | 'Hindi'
export type CoachSource = 'smart' | 'cache' | 'ai'

export interface CoachReply {
  answer: string
  meal: string
  source: CoachSource
  tokensSaved?: number
}

export interface CoachContext {
  question: string
  kcalLeft: number
  proteinLeft: number
  vegOnly: boolean
  lang: CoachLang
  mealSlot: string
  usuals: string[]
  eatenShort: string
  recoveryNote?: string
  diet?: DietHealthScreening
  excludeMeals?: string[]
  variantSeed?: number
}

const CACHE_KEY = 'dietro_coach_cache'
const QUOTA_KEY = 'dietro_coach_quota'
const CACHE_TTL_MS = 24 * 60 * 60 * 1000
const MAX_CACHE_ENTRIES = 40
export const DAILY_AI_COACH_LIMIT = 25

interface CacheEntry {
  key: string
  ts: number
  answer: string
  meal: string
}

interface QuotaState {
  day: string
  used: number
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

function todayStamp(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function getCoachQuotaState(): { used: number; limit: number; remaining: number } {
  const storage = safeStorage()
  const day = todayStamp()
  let used = 0
  if (storage) {
    try {
      const parsed = JSON.parse(storage.getItem(QUOTA_KEY) ?? 'null') as QuotaState | null
      if (parsed && parsed.day === day && typeof parsed.used === 'number') used = Math.max(0, parsed.used)
    } catch {
      used = 0
    }
  }
  return { used, limit: DAILY_AI_COACH_LIMIT, remaining: Math.max(0, DAILY_AI_COACH_LIMIT - used) }
}

export function consumeCoachQuota(): { used: number; limit: number; remaining: number } {
  const storage = safeStorage()
  const current = getCoachQuotaState()
  const next = current.used + 1
  if (storage) {
    try {
      storage.setItem(QUOTA_KEY, JSON.stringify({ day: todayStamp(), used: next }))
    } catch {
      // Ignore quota write failures.
    }
  }
  return { used: next, limit: DAILY_AI_COACH_LIMIT, remaining: Math.max(0, DAILY_AI_COACH_LIMIT - next) }
}

export function buildCoachCacheKey(ctx: CoachContext): string {
  const kBucket = Math.round(ctx.kcalLeft / 100) * 100
  const pBucket = Math.round(ctx.proteinLeft / 10) * 10
  const qNorm = ctx.question.trim().toLowerCase().replace(/\s+/g, ' ')
  const dFlags = ctx.diet ? dietFlagsShort(ctx.diet) : ''
  return `${ctx.lang}|${ctx.vegOnly ? 'v' : 'n'}|${dFlags}|${ctx.mealSlot}|${kBucket}|${pBucket}|${qNorm}`
}

export function getCachedCoachReply(key: string): CoachReply | null {
  const storage = safeStorage()
  if (!storage) return null
  try {
    const raw = JSON.parse(storage.getItem(CACHE_KEY) ?? '[]') as CacheEntry[]
    const now = Date.now()
    const hit = raw.find((e) => e.key === key && now - e.ts < CACHE_TTL_MS)
    if (!hit) return null
    return { answer: hit.answer, meal: hit.meal, source: 'cache', tokensSaved: 320 }
  } catch {
    return null
  }
}

export function setCachedCoachReply(key: string, reply: { answer: string; meal: string }): void {
  const storage = safeStorage()
  if (!storage) return
  try {
    const now = Date.now()
    const prev = (JSON.parse(storage.getItem(CACHE_KEY) ?? '[]') as CacheEntry[])
      .filter((e) => e.key !== key && now - e.ts < CACHE_TTL_MS)
    const next = [{ key, ts: now, answer: reply.answer, meal: reply.meal }, ...prev].slice(0, MAX_CACHE_ENTRIES)
    storage.setItem(CACHE_KEY, JSON.stringify(next))
  } catch {
    // Ignore cache write errors.
  }
}

/**
 * Ultra-compact prompt (~60-90 tokens) so live AI Coach calls preserve full accuracy
 * while dramatically reducing token spend.
 */
export function buildCompactCoachPrompt(ctx: CoachContext): string {
  const parts = [
    `Left:${Math.max(0, Math.round(ctx.kcalLeft))}kcal/${Math.max(0, Math.round(ctx.proteinLeft))}gP`,
    ctx.vegOnly ? 'Diet:veg' : 'Diet:non-veg',
  ]
  if (ctx.mealSlot) parts.push(`Meal:${ctx.mealSlot}`)
  if (ctx.diet) {
    const flags = dietFlagsShort(ctx.diet)
    if (flags) parts.push(flags.slice(0, 120))
  }
  if (ctx.lang !== 'Auto') parts.push(`Lang:${ctx.lang}`)
  if (ctx.usuals.length) parts.push(`Usual:${ctx.usuals.slice(0, 4).join(',')}`)
  if (ctx.recoveryNote) parts.push(`Trained:${ctx.recoveryNote.slice(0, 60)}`)
  if (ctx.eatenShort) parts.push(`Done:${ctx.eatenShort.slice(0, 100)}`)
  return `${parts.join(' | ')}\nQ:${ctx.question.trim().slice(0, 260)}`
}

function resolveLang(question: string, preferred: CoachLang): 'English' | 'Hinglish' | 'Hindi' {
  if (preferred === 'Hindi') return 'Hindi'
  if (preferred === 'Hinglish') return 'Hinglish'
  if (preferred === 'English') return 'English'
  if (/[\u0900-\u097F]/.test(question)) return 'Hindi'
  if (/\b(kya|batao|khaun|khana|sasta|doodh|mera|kaise|subah|raat|chahiye|nahi|hai|mein|aur)\b/i.test(question)) {
    return 'Hinglish'
  }
  return 'English'
}

const fmtLeft = (left: number, g: number, lang: 'English' | 'Hinglish' | 'Hindi') => {
  const rem = Math.max(0, Math.round(left - g))
  if (lang === 'Hindi') return `इसके बाद लगभग ${rem}g प्रोटीन बाकी रहेगा।`
  if (lang === 'Hinglish') return `Iske baad lagbhag ${rem}g protein baki rahega.`
  return `Leaves ~${rem}g protein left today.`
}

/**
 * Deterministic zero-token Smart Coach engine for everyday Indian nutrition questions.
 * Returns null for open-ended/unique queries so only genuinely novel prompts call the LLM.
 */
export function tryLocalCoachReply(ctx: CoachContext): CoachReply | null {
  const q = ctx.question.trim().toLowerCase()
  if (!q) return null

  const altMatch = ctx.question.trim().match(/^suggest a different option instead of:\s*(.+)$/i)
  const rejectedMeal = altMatch?.[1]?.trim() ?? ''
  const excludedSet = new Set(
    [...(ctx.excludeMeals ?? []), ...(rejectedMeal ? [rejectedMeal] : [])]
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  )

  const lang = resolveLang(ctx.question, ctx.lang)
  const { kcalLeft, proteinLeft, vegOnly, recoveryNote, diet } = ctx
  const milkBrand = getPreferredMilkBrand(MILK_BRAND_LIST) ?? 'Amul'
  const recSuffix = recoveryNote ? `\nPost-workout: ${recoveryNote}` : ''

  const intolerances = new Set(diet?.intolerances ?? [])
  const conditions = new Set(diet?.conditions ?? [])
  const noDairy = intolerances.has('casein_dairy')
  const noLactose = intolerances.has('lactose') || noDairy
  const noGluten = intolerances.has('gluten')
  const noNut = intolerances.has('peanut_tree_nut')
  const noSoy = intolerances.has('soy')
  const noEgg = intolerances.has('egg')
  const lowChol = conditions.has('high_cholesterol')
  const isDiabetic = conditions.has('diabetes_insulin')
  const isHTN = conditions.has('hypertension')
  const isGoutKidney = conditions.has('gout_kidney')

  const safeMilk = noDairy
    ? (noSoy ? 'Unsweetened Oat Milk' : 'Unsweetened Soy Milk')
    : noLactose
      ? 'Amul Lactose-Free Milk'
      : lowChol
        ? `${milkBrand} Double Toned / Slim Milk`
        : `${milkBrand} Toned Milk`
  const safeProteinTop = vegOnly
    ? (noDairy
        ? (noSoy ? '1 katori roasted chana + 1 katori dal' : '150g tofu / 50g soya chunks')
        : noLactose
          ? (noSoy ? '1 scoop Whey Isolate (water)' : '150g tofu / 50g Nutrela Soya Chunks')
          : '100g Amul High Protein Paneer')
    : '150g cooked chicken breast'
  const safeCarbLabel = noGluten ? '1 katori cooked rice / 2 moong dal chilla' : '2 slices 100% Atta Bread'
  const safeCarbShort = noGluten ? 'moong dal chilla / rice' : '2 roti'
  const safeEggOrAlt = noEgg || vegOnly ? safeProteinTop : '3 boiled eggs'
  const safeConditionNote = [
    lowChol ? 'Heart-friendly: choose low-fat/toned, skip ghee & full-cream.' : '',
    isDiabetic ? 'Glucose-steady: eat fiber/protein before carbs, skip added sugar.' : '',
    isHTN ? 'Low-sodium: skip pickle, papad & salty seasonings.' : '',
    isGoutKidney ? 'Kidney/uric-acid caution: keep portions moderate and hydrate well.' : '',
  ].filter(Boolean).join(' ')
  const condSuffix = safeConditionNote ? `\n${safeConditionNote}` : ''

  // Bread / Toast — ALWAYS recommend 100% Atta / Zero Maida bread unless gluten-free
  if (/\b(bread|toast|sandwich)\b/.test(q)) {
    if (noGluten) {
      const meal = vegOnly
        ? `100g ${noSoy ? 'besan chilla' : 'moong dal chilla'}, ${safeProteinTop}`
        : `2 moong dal chilla, ${noEgg ? '120g chicken breast' : '3 boiled eggs'}`
      const answer = `Since you avoid gluten, skip wheat/atta bread and use naturally gluten-free bases:\n• 2 moong dal / besan chilla (high fiber & protein)\n• ${vegOnly ? safeProteinTop : (noEgg ? '120g chicken breast' : '3 boiled eggs')}${condSuffix}`
      return { answer, meal, source: 'smart', tokensSaved: 340 }
    }
    const meal = vegOnly
      ? `2 slice Harvest Gold 100% Atta Bread, ${safeProteinTop}`
      : `2 slice Harvest Gold 100% Atta Bread, ${noEgg ? '120g chicken breast' : '3 boiled eggs'}`
    const stats = vegOnly ? { p: 31, kcal: 328 } : { p: 25, kcal: 381 }
    const answer = lang === 'Hindi'
      ? `हमेशा 100% आटा / जीरो मैदा ब्रेड चुनें (मैदा वाइट ब्रेड से ज़्यादा फाइबर)।\n• 2 स्लाइस आटा ब्रेड (6g P · 149 kcal)\n• ${vegOnly ? safeProteinTop : (noEgg ? '120g चिकन ब्रेस्ट' : '3 उबले अंडे')}\n${fmtLeft(proteinLeft, stats.p, lang)}${condSuffix}`
      : lang === 'Hinglish'
        ? `Hamesha 100% Atta / Zero Maida bread lo (white maida bread se better fiber).\n• 2 slice Harvest Gold 100% Atta Bread (6g P · 149 kcal)\n• ${vegOnly ? safeProteinTop : (noEgg ? '120g chicken breast' : '3 boiled eggs')}\n${fmtLeft(proteinLeft, stats.p, lang)}${condSuffix}`
        : `Always pick 100% Atta / Zero Maida bread (better fiber than white bread).\n• 2 slices 100% Atta Bread (6g P · 149 kcal)\n• ${vegOnly ? safeProteinTop : (noEgg ? '120g chicken breast' : '3 boiled eggs')}\n${fmtLeft(proteinLeft, stats.p, lang)}${condSuffix}`
    return { answer, meal, source: 'smart', tokensSaved: 340 }
  }

  // Milk / Doodh comparison using user's preferred brand & safety profile
  if (/\b(milk|doodh|dudh|lactose|toned|full cream)\b/.test(q) || /दूध/.test(q)) {
    if (noDairy) {
      const alt = noSoy ? 'Unsweetened Oat Milk (or Pea/Hemp Milk)' : 'Unsweetened Soy Milk (~8g P / 250ml)'
      return {
        answer: `Dairy-free options (skipping cow/buffalo milk):\n• Best protein match: ${alt}\n• Pair with dal, chana, roasted sattu, or plant protein for daily protein goals.${condSuffix}`,
        meal: `250ml ${noSoy ? 'Oat Milk' : 'Unsweetened Soy Milk'}`,
        source: 'smart',
        tokensSaved: 350,
      }
    }
    if (noLactose) {
      return {
        answer: `Lactose-free picks (250ml):\n• Amul / Provilac Lactose-Free Milk: ~150 kcal · 7.5g P\n• Unsweetened Soy Milk (higher protein): ~100 kcal · 8g P${noSoy ? ' (skip if soy allergy)' : ''}\n${fmtLeft(proteinLeft, 8, lang)}${condSuffix}`,
        meal: '250ml Amul Lactose-Free Milk',
        source: 'smart',
        tokensSaved: 350,
      }
    }
    const meal = `250ml ${safeMilk}`
    const answer = lang === 'Hindi'
      ? `${milkBrand} दूध (250ml) की तुलना:\n${lowChol ? '• ' : '• फुल क्रीम: 218 kcal · 8.3g P · 15g फैट\n• '}टोंड (रोज़ के लिए बेस्ट): 145 kcal · 7.8g P · 7.5g फैट\n• डबल टोंड / स्लिम: 88–118 kcal · 8–8.8g P\n• लैक्टोज़-फ्री (Amul/Provilac): 150 kcal · 7.5g P\n${fmtLeft(proteinLeft, 8, lang)}${condSuffix}`
      : lang === 'Hinglish'
        ? `${milkBrand} milk (250ml) options:\n${lowChol ? '' : '• Full Cream: 218 kcal · 8.3g P · 15g fat\n'}• Toned (best daily): 145 kcal · 7.8g P · 7.5g fat\n• Slim / Low Fat: 88–118 kcal · 8–8.8g P\n• Lactose-Free: 150 kcal · 7.5g P\n${fmtLeft(proteinLeft, 8, lang)}${condSuffix}`
        : `${milkBrand} milk comparison (per 250ml glass):\n${lowChol ? '' : '• Full Cream: 218 kcal · 8.3g P · 15g fat\n'}• Toned (balanced daily): 145 kcal · 7.8g P · 7.5g fat\n• Double Toned / Skimmed: 88–118 kcal · 8–8.8g P\n• Lactose-Free: 150 kcal · 7.5g P\n${fmtLeft(proteinLeft, 8, lang)}${condSuffix}`
    return { answer, meal, source: 'smart', tokensSaved: 350 }
  }

  // Oats / Protein Oats
  if (/\b(oats|protein oats|oatmeal|overnight)\b/.test(q)) {
    const meal = `50g Rolled Oats, 200ml ${safeMilk}`
    const oatsPick = noLactose ? '50g Rolled Oats (or Pea-protein Oats)' : '50g Yogabar / Pintola HP Oats (13g P · 188 kcal)'
    const answer = lang === 'Hinglish'
      ? `High-protein oats bowl:\n• ${oatsPick}\n• 200ml ${safeMilk}\n${noDairy ? 'Add 1 scoop plant protein for extra protein.' : noLactose ? 'Add 1 scoop whey isolate or plant protein if needed.' : 'Total: ~19g P · 304 kcal (+1 scoop whey = 43g P).'}${condSuffix}`
      : lang === 'Hindi'
        ? `हाई-प्रोटीन ओट्स बाउल:\n• ${oatsPick}\n• 200ml ${safeMilk}\n${fmtLeft(proteinLeft, 19, lang)}${condSuffix}`
        : `High-protein oats bowl:\n• ${oatsPick}\n• 200ml ${safeMilk}\n${noDairy ? 'Boost with 1 scoop plant protein.' : 'Add 1 scoop whey isolate/protein for +24g P.'}${condSuffix}`
    return { answer, meal, source: 'smart', tokensSaved: 330 }
  }

  // Curd / Greek Yogurt / Skyr
  if (/\b(curd|dahi|yogurt|yoghurt|skyr|epigamia)\b/.test(q) || /दही/.test(q)) {
    if (noDairy) {
      return {
        answer: `Skipping dairy curd due to your dairy allergy:\n• Swap with ${noSoy ? 'coconut/oat probiotic yogurt or roasted chana' : 'unsweetened soy yogurt or silken tofu'}.${condSuffix}`,
        meal: noSoy ? '30g roasted chana' : '150g tofu',
        source: 'smart',
        tokensSaved: 320,
      }
    }
    const meal = noLactose ? '150g lactose-free curd' : '150g Epigamia Turbo Protein Yogurt'
    const answer = noLactose
      ? `Because you're lactose sensitive, choose lactose-free curd or well-strained Greek yogurt in small amounts to test tolerance.\n${fmtLeft(proteinLeft, 8, lang)}${condSuffix}`
      : lang === 'Hinglish'
        ? `Best protein dahi picks:\n• Epigamia Turbo (150g): 18g P · 98 kcal\n• Milky Mist Skyr (100g): 11g P · 96 kcal\n• Amul Masti Dahi (150g): 5.3g P · 92 kcal\n${fmtLeft(proteinLeft, 18, lang)}${condSuffix}`
        : `Top high-protein curd options:\n• Epigamia Turbo (150g): 18g P · 98 kcal\n• Milky Mist Skyr (100g): 11g P · 96 kcal\n• Amul Masti / Homemade Dahi (150g): 5.3g P · 92 kcal\n${fmtLeft(proteinLeft, 18, lang)}${condSuffix}`
    return { answer, meal, source: 'smart', tokensSaved: 320 }
  }

  // Peanut butter / Honey
  if (/\b(peanut butter|pb|honey|shahad)\b/.test(q)) {
    if (noNut) {
      return {
        answer: `Skipping peanut butter & nuts due to your allergy profile.\n• Safer healthy-fat swaps: 1 tbsp roasted flaxseeds, chia seeds, or pumpkin seeds.\n• Spread option: ${noSoy ? 'roasted chana hummus' : 'roasted sunflower/pumpkin seed butter'}.${condSuffix}`,
        meal: '1 tbsp chia seeds',
        source: 'smart',
        tokensSaved: 320,
      }
    }
    const meal = `${noGluten ? '1 banana' : '2 slice Harvest Gold 100% Atta Bread'}, 2 tbsp Pintola All-Natural Unsweetened PB`
    const honeyTip = isDiabetic
      ? 'Avoid honey with blood sugar sensitivity — use cinnamon or berries instead.'
      : 'Use honey sparingly pre-workout (1 tsp = 21 kcal, 0g P).'
    const answer = lang === 'Hinglish'
      ? `Unsweetened PB (zero added sugar) best hai:\n• 2 tbsp Pintola Unsweetened PB: 9.6g P · 200 kcal\n• ${safeCarbLabel}\n${honeyTip}\n${fmtLeft(proteinLeft, 14, lang)}${condSuffix}`
      : `Choose unsweetened peanut butter for cleaner macros:\n• 2 tbsp Pintola All-Natural PB: 9.6g P · 200 kcal\n• Pair with ${safeCarbLabel}\n${honeyTip}\n${fmtLeft(proteinLeft, 14, lang)}${condSuffix}`
    return { answer, meal, source: 'smart', tokensSaved: 320 }
  }

  // Whey / Protein Powder
  if (/\b(whey|protein powder|supplement|isolate|nakpro|muscleblaze|avvatar|on whey)\b/.test(q)) {
    if (noDairy) {
      return {
        answer: `Dairy-free protein powder picks (per scoop):\n• Pea + Brown Rice Isolate blend: 24–25g P · ~120 kcal\n• Zero lactose, zero casein — mix with water or ${safeMilk}.${condSuffix}`,
        meal: '1 scoop plant protein',
        source: 'smart',
        tokensSaved: 320,
      }
    }
    if (noLactose) {
      return {
        answer: `Best lactose-friendly protein powders:\n• Whey Protein Isolate (low/zero lactose): 25–27g P · ~110 kcal\n• Pea + Brown Rice Plant Protein: 24g P · ~120 kcal\nSkip regular whey concentrate if it bloats you.${condSuffix}`,
        meal: '1 scoop whey isolate',
        source: 'smart',
        tokensSaved: 320,
      }
    }
    const meal = '1 scoop ON Gold Standard Whey'
    const answer = lang === 'Hinglish'
      ? `Reliable whey picks (per scoop):\n• ON Gold Standard: 24g P · 120 kcal\n• MB Biozyme: 25g P · 124 kcal\n• Avvatar / As-It-Is ATOM: 27g P · 137 kcal\n• Budget — Nakpro Perform: 24g P · 128 kcal\n${fmtLeft(proteinLeft, 24, lang)}${condSuffix}`
      : `Trusted Indian whey picks (per scoop):\n• ON Gold Standard: 24g P · 120 kcal\n• MuscleBlaze Biozyme: 25g P · 124 kcal\n• Avvatar / As-It-Is ATOM: 27g P · 137 kcal\n• Value — Nakpro Perform: 24g P · 128 kcal\n${fmtLeft(proteinLeft, 24, lang)}${condSuffix}`
    return { answer, meal, source: 'smart', tokensSaved: 320 }
  }

  // Budget / Sasta protein
  if (/\b(budget|cheap|sasta|affordable|low cost|pocket)\b/.test(q) || /सस्ता|बजट/.test(q)) {
    const budgetVeg = noSoy
      ? `40g roasted chana sattu (9g P) + ${noDairy ? '1 katori dal (8g P)' : noLactose ? '1 katori dal (8g P)' : '150g curd (5g P)'}`
      : `50g Nutrela Soya Chunks (26g P · 173 kcal) + 40g roasted chana sattu (9g P)`
    const meal = vegOnly
      ? (noSoy ? '40g chana sattu, 1 katori dal' : '50g Nutrela Soya Chunks (Dry), 40g chana sattu')
      : (noEgg ? (noSoy ? '150g chicken breast, 1 katori dal' : '120g chicken breast, 50g Nutrela Soya Chunks (Dry)') : `4 boiled eggs${noSoy ? '' : ', 50g Nutrela Soya Chunks (Dry)'}`)
    const answer = lang === 'Hindi'
      ? `सस्ते हाई-प्रोटीन विकल्प:\n• ${vegOnly ? budgetVeg : `${noEgg ? '150g चिकन ब्रेस्ट' : '4 उबले अंडे'}${noSoy ? '' : ' + 50g सोया चंक्स'}`}\n• ${noDairy ? 'प्लांट प्रोटीन (24g P)' : noLactose ? 'व्हे आइसोलेट / प्लांट प्रोटीन' : 'नक्प्रो परफॉर्म व्हे (24g P · 128 kcal)'}${condSuffix}`
      : lang === 'Hinglish'
        ? `Sabse saste high-protein options:\n• ${vegOnly ? budgetVeg : `${noEgg ? '150g chicken breast' : '4 boiled eggs'}${noSoy ? '' : ' + 50g Nutrela Soya Chunks'}`}\n• ${noDairy ? 'Plant protein powder (24g P)' : noLactose ? 'Whey Isolate / Plant protein' : 'Nakpro Perform Whey (24g P · 128 kcal)'}${condSuffix}`
        : `Best budget high-protein picks:\n• ${vegOnly ? budgetVeg : `${noEgg ? '150g chicken breast' : '4 boiled eggs'}${noSoy ? '' : ' + 50g Nutrela Soya Chunks'}`}\n• ${noDairy ? 'Plant protein blend (24g P)' : noLactose ? 'Whey Isolate / Plant protein' : 'Nakpro Perform Whey (24g P · 128 kcal)'}${condSuffix}`
    return { answer, meal, source: 'smart', tokensSaved: 340 }
  }

  // Quick under 10 min
  if (/\b(quick|fast|10 min|5 min|instant|busy|jaldi)\b/.test(q)) {
    const quickDrink = noDairy ? '1 scoop plant protein' : noLactose ? '1 scoop whey isolate' : '1 scoop whey protein'
    const meal = vegOnly
      ? `${quickDrink}, 50g rolled oats`
      : `${safeEggOrAlt}, ${safeCarbLabel}`
    const answer = lang === 'Hinglish'
      ? `10 minute ke andar ready:\n• ${vegOnly ? `${quickDrink} + 50g oats` : `${safeEggOrAlt} + ${safeCarbLabel}`}${condSuffix}`
      : `Ready in under 10 min:\n• ${vegOnly ? `${quickDrink} + 50g oats` : `${safeEggOrAlt} + ${safeCarbLabel}`}${condSuffix}`
    return { answer, meal, source: 'smart', tokensSaved: 320 }
  }

  // Low carb
  if (/\b(low carb|keto|no carb|cut|lean)\b/.test(q)) {
    const meal = vegOnly
      ? `${safeProteinTop}${noDairy || noLactose ? '' : ', 150g Epigamia Turbo Protein Yogurt'}`
      : `150g chicken breast${noEgg ? '' : ', 2 boiled egg whites'}`
    const answer = lang === 'Hinglish'
      ? `Low-carb lean protein combo:\n• ${meal}${condSuffix}`
      : `Low-carb lean protein option:\n• ${meal}${condSuffix}`
    return { answer, meal, source: 'smart', tokensSaved: 320 }
  }

  // Indian home food / ghar ka khana
  if (/\b(indian home|home food|ghar ka|desi|simple meal)\b/.test(q) || /घर का/.test(q)) {
    const meal = `${safeCarbShort}, 1 katori dal, ${safeProteinTop}`
    const answer = lang === 'Hinglish'
      ? `Balanced ghar ka khana:\n• ${safeCarbShort} + 1 katori dal\n• ${safeProteinTop}${condSuffix}`
      : `Balanced Indian home meal:\n• ${safeCarbShort} + 1 katori dal\n• ${safeProteinTop}${condSuffix}`
    return { answer, meal, source: 'smart', tokensSaved: 330 }
  }

  // Meal slot intents (breakfast, lunch, dinner, snacks, high protein, or "Try another")
  const isBreakfast = /\b(breakfast|nashta|morning)\b/.test(q) || /नाश्ता/.test(q)
  const isLunch = /\b(lunch|dopahar)\b/.test(q) || /दोपहर/.test(q)
  const isDinner = /\b(dinner|raat|night)\b/.test(q) || /रात/.test(q)
  const isSnack = /\b(snack|evening|shaam)\b/.test(q) || /शाम/.test(q)
  const isHighProtein = /\b(high protein|protein idea|protein meal|hit protein|complete protein)\b/.test(q)

  if (altMatch || isBreakfast || isLunch || isDinner || isSnack || isHighProtein) {
    const targetSlot = isBreakfast ? 'breakfast' : isLunch ? 'lunch' : isDinner ? 'dinner' : isSnack ? 'snacks' : (ctx.mealSlot || 'dinner')
    const wantLite = kcalLeft < 420

    interface MealOption {
      meal: string
      lines: string[]
      p: number
      ok: boolean
    }

    const buildPool = (slot: string): MealOption[] => {
      if (slot === 'breakfast') {
        const vegPool: MealOption[] = [
          {
            meal: `50g rolled oats, 200ml ${safeMilk}, ${isDiabetic ? '1 tbsp chia seeds' : '1 banana'}`,
            lines: ['50g rolled oats', `200ml ${safeMilk}`, isDiabetic ? '1 tbsp chia seeds (lower GI)' : '1 banana'],
            p: 16,
            ok: true,
          },
          {
            meal: `2 moong dal chilla, ${noDairy ? '100g tofu bhurji' : noLactose ? '100g tofu bhurji' : '100g paneer bhurji'}`,
            lines: ['2 moong dal chilla (12g P · 210 kcal)', noDairy || noLactose ? '100g tofu bhurji (11g P · 120 kcal)' : '100g low-fat paneer bhurji (18g P · 160 kcal)'],
            p: noDairy || noLactose ? 23 : 30,
            ok: !noSoy || (!noDairy && !noLactose),
          },
          {
            meal: `50g Pintola High Protein Oats, 150g Epigamia Turbo Protein Yogurt`,
            lines: ['50g Pintola HP Oats (13g P · 196 kcal)', '150g Epigamia Turbo (12g P · 65 kcal)'],
            p: 25,
            ok: !noDairy && !noLactose,
          },
          {
            meal: `2 besan chilla, ${noDairy ? '1 katori sprout chaat' : '150g curd'}`,
            lines: ['2 besan chilla (11g P · 220 kcal)', noDairy ? '1 katori sprout chaat (8g P · 110 kcal)' : '150g curd (5g P · 92 kcal)'],
            p: noDairy ? 19 : 16,
            ok: true,
          },
          {
            meal: `40g roasted chana sattu, ${noGluten ? '1 banana' : '2 slice Harvest Gold 100% Atta Bread'}`,
            lines: ['40g roasted chana sattu shake (9g P · 155 kcal)', noGluten ? '1 banana' : '2 slices 100% Atta Bread (6g P · 149 kcal)'],
            p: 15,
            ok: true,
          },
        ]
        if (vegOnly || noEgg) return vegPool.filter((o) => o.ok)
        return [
          {
            meal: `3 boiled eggs, ${safeCarbLabel}`,
            lines: ['3 boiled eggs (19g P · 232 kcal)', safeCarbLabel],
            p: 25,
            ok: true,
          },
          {
            meal: `2 egg omelette, 1 moong dal chilla, 1 banana`,
            lines: ['2 egg omelette (13g P · 180 kcal)', '1 moong dal chilla (6g P · 105 kcal)', isDiabetic ? '1 guava (lower GI)' : '1 banana'],
            p: 19,
            ok: true,
          },
          {
            meal: `2 besan chilla, 3 boiled egg whites`,
            lines: ['2 besan chilla (11g P · 220 kcal)', '3 boiled egg whites (11g P · 51 kcal)'],
            p: 22,
            ok: true,
          },
          {
            meal: `2 boiled eggs, 50g rolled oats, 200ml ${safeMilk}`,
            lines: ['2 boiled eggs (13g P · 155 kcal)', '50g rolled oats', `200ml ${safeMilk}`],
            p: 25,
            ok: true,
          },
          ...vegPool.filter((o) => o.ok).slice(0, 2),
        ]
      }

      if (slot === 'snacks') {
        const snackBase = noDairy || noLactose ? '30g roasted chana' : '150g Epigamia Turbo Protein Yogurt'
        const vegPool: MealOption[] = [
          {
            meal: `${snackBase}, 1 apple`,
            lines: [snackBase, '1 apple / guava'],
            p: noDairy || noLactose ? 8 : 18,
            ok: true,
          },
          {
            meal: `30g roasted chana, ${noDairy || noLactose ? '1 katori sprout chaat' : '150g Milky Mist Skyr (Plain)'}`,
            lines: ['30g roasted chana (6g P · 110 kcal)', noDairy || noLactose ? '1 katori sprout chaat (8g P · 110 kcal)' : '150g Milky Mist Skyr (16g P · 144 kcal)'],
            p: noDairy || noLactose ? 14 : 22,
            ok: true,
          },
          {
            meal: `${noDairy ? '1 scoop plant protein' : noLactose ? '1 scoop whey isolate' : '1 scoop whey protein'}, 1 apple`,
            lines: [noDairy ? '1 scoop plant protein (24g P · 120 kcal)' : '1 scoop whey protein (24g P · 120 kcal)', '1 apple'],
            p: 24,
            ok: true,
          },
          {
            meal: `30g roasted makhana, ${noDairy || noLactose ? '100g tofu cubes' : '100g Amul High Protein Paneer'}`,
            lines: ['30g roasted makhana (3g P · 105 kcal)', noDairy || noLactose ? '100g spiced tofu (10g P · 110 kcal)' : '100g high-protein paneer (25g P · 179 kcal)'],
            p: noDairy || noLactose ? 13 : 28,
            ok: !noSoy || (!noDairy && !noLactose),
          },
          {
            meal: `40g roasted chana sattu, 1 guava`,
            lines: ['40g roasted chana sattu drink (9g P · 155 kcal)', '1 guava (fiber-rich)'],
            p: 9,
            ok: true,
          },
          {
            meal: `200ml ${safeMilk}, ${noNut ? '1 tbsp chia seeds' : '15g roasted almonds'}`,
            lines: [`200ml ${safeMilk}`, noNut ? '1 tbsp chia seeds' : '15g roasted almonds (3g P · 87 kcal)'],
            p: 10,
            ok: true,
          },
        ]
        if (vegOnly || noEgg) return vegPool.filter((o) => o.ok)
        return [
          {
            meal: `2 boiled eggs, ${snackBase}`,
            lines: ['2 boiled eggs (13g P · 155 kcal)', snackBase],
            p: noDairy || noLactose ? 19 : 31,
            ok: true,
          },
          {
            meal: `100g grilled chicken tikka, 1 katori cucumber salad`,
            lines: ['100g chicken tikka (24g P · 150 kcal)', '1 katori cucumber salad'],
            p: 24,
            ok: true,
          },
          {
            meal: `3 boiled egg whites, 1 katori sprout chaat`,
            lines: ['3 boiled egg whites (11g P · 51 kcal)', '1 katori sprout chaat (8g P · 110 kcal)'],
            p: 19,
            ok: true,
          },
          ...vegPool.filter((o) => o.ok).slice(0, 3),
        ]
      }

      // Lunch / Dinner
      const mainVegPool: MealOption[] = [
        {
          meal: wantLite ? `${safeProteinTop}, 1 katori dal` : `${safeProteinTop}, 1 katori dal, ${safeCarbShort}`,
          lines: wantLite
            ? [safeProteinTop, '1 katori dal (8g P · 158 kcal)']
            : [safeProteinTop, '1 katori dal (8g P · 158 kcal)', safeCarbShort],
          p: wantLite ? 33 : 42,
          ok: true,
        },
        {
          meal: `50g Nutrela Soya Chunks, 1 katori rice${noDairy || noLactose ? '' : ', 150g curd'}`,
          lines: ['50g Nutrela Soya Chunks (26g P · 173 kcal)', '1 katori cooked rice (160 kcal)', ...(noDairy || noLactose ? [] : ['150g curd (5g P · 92 kcal)'])],
          p: noDairy || noLactose ? 29 : 34,
          ok: !noSoy,
        },
        {
          meal: `1 katori rajma, ${noDairy || noLactose ? '150g tofu bhurji' : '100g low-fat paneer bhurji'}, 1 katori salad`,
          lines: ['1 katori rajma (9g P · 190 kcal)', noDairy || noLactose ? '150g tofu bhurji (16g P · 160 kcal)' : '100g low-fat paneer bhurji (18g P · 160 kcal)', '1 katori salad'],
          p: noDairy || noLactose ? 25 : 27,
          ok: !noSoy || (!noDairy && !noLactose),
        },
        {
          meal: `2 moong dal chilla, ${noDairy || noLactose ? '1 katori chole' : '150g Epigamia Turbo Protein Yogurt'}`,
          lines: ['2 moong dal chilla (12g P · 210 kcal)', noDairy || noLactose ? '1 katori chole (9g P · 180 kcal)' : '150g Epigamia Turbo (12g P · 65 kcal)'],
          p: noDairy || noLactose ? 21 : 24,
          ok: true,
        },
        {
          meal: `1 katori chole, 150g tofu stir-fry, 1 katori rice`,
          lines: ['1 katori chole (9g P · 180 kcal)', '150g tofu stir-fry (16g P · 170 kcal)', '1 katori rice (160 kcal)'],
          p: 25,
          ok: !noSoy,
        },
        {
          meal: `${noGluten ? '1 katori rice' : '2 roti'}, 1 katori dal tadka, 100g roasted chana chaat`,
          lines: [noGluten ? '1 katori rice' : '2 roti (6g P · 200 kcal)', '1 katori dal tadka (8g P · 160 kcal)', '50g roasted chana chaat (10g P · 180 kcal)'],
          p: 24,
          ok: true,
        },
      ]

      if (vegOnly) return mainVegPool.filter((o) => o.ok)
      return [
        {
          meal: wantLite ? `${safeProteinTop}, 1 katori dal` : `${safeProteinTop}, 1 katori dal, ${safeCarbShort}`,
          lines: wantLite
            ? [safeProteinTop, '1 katori dal (8g P · 158 kcal)']
            : [safeProteinTop, '1 katori dal (8g P · 158 kcal)', safeCarbShort],
          p: wantLite ? 33 : 42,
          ok: true,
        },
        {
          meal: `150g grilled fish tikka, ${noDairy || noLactose ? '1 katori salad' : '150g curd'}, ${noGluten ? '1 katori rice' : '2 roti'}`,
          lines: ['150g grilled fish tikka (32g P · 195 kcal)', noDairy || noLactose ? '1 katori fresh salad' : '150g curd (5g P · 92 kcal)', noGluten ? '1 katori rice' : '2 roti'],
          p: noDairy || noLactose ? 32 : 37,
          ok: true,
        },
        {
          meal: `1 katori rajma, ${noEgg ? '120g chicken tikka' : '3 boiled eggs, 2 egg whites'}, 1 katori rice`,
          lines: ['1 katori rajma (9g P · 190 kcal)', noEgg ? '120g chicken tikka (28g P · 180 kcal)' : '3 boiled eggs + 2 egg whites (26g P · 266 kcal)', '1 katori cooked rice'],
          p: noEgg ? 37 : 35,
          ok: true,
        },
        {
          meal: `120g chicken tikka, 1 katori chole, 1 katori salad`,
          lines: ['120g chicken tikka (28g P · 180 kcal)', '1 katori chole (9g P · 180 kcal)', '1 katori cucumber-tomato salad'],
          p: 37,
          ok: true,
        },
        {
          meal: `40g Nutrela Soya Chunks, ${noEgg ? '100g chicken breast' : '2 boiled eggs'}, 1 katori rice`,
          lines: ['40g Nutrela Soya Chunks (21g P · 138 kcal)', noEgg ? '100g chicken breast (25g P · 155 kcal)' : '2 boiled eggs (13g P · 155 kcal)', '1 katori rice'],
          p: noEgg ? 46 : 34,
          ok: !noSoy,
        },
        {
          meal: `120g chicken bhurji, ${noGluten ? '2 moong dal chilla' : '2 slice Harvest Gold 100% Atta Bread'}${noDairy || noLactose ? '' : ', 150g curd'}`,
          lines: ['120g chicken bhurji (29g P · 205 kcal)', noGluten ? '2 moong dal chilla' : '2 slices 100% Atta Bread (6g P · 149 kcal)', ...(noDairy || noLactose ? [] : ['150g curd (5g P · 92 kcal)'])],
          p: noDairy || noLactose ? 35 : 40,
          ok: true,
        },
      ]
    }

    const pool = buildPool(targetSlot)
    const fresh = pool.filter((o) => !excludedSet.has(o.meal.trim().toLowerCase()))
    const candidates = fresh.length > 0 ? fresh : pool
    const idx = Math.abs(ctx.variantSeed ?? 0) % candidates.length
    const pick = candidates[idx]!

    const slotLabel = targetSlot[0]!.toUpperCase() + targetSlot.slice(1)
    const intro = altMatch
      ? lang === 'Hindi'
        ? `${slotLabel} के लिए एक अलग ऑप्शन:`
        : lang === 'Hinglish'
          ? `Ye try karo — ${slotLabel} ke liye fresh option:`
          : `Fresh ${targetSlot} swap:`
      : lang === 'Hindi'
        ? `${slotLabel} के लिए स्मार्ट ऑप्शन:`
        : lang === 'Hinglish'
          ? `${slotLabel} ke liye best high-protein option:`
          : `High-protein ${targetSlot} pick:`
    const answer = `${intro}\n• ${pick.lines.join('\n• ')}\n${fmtLeft(proteinLeft, pick.p, lang)}${condSuffix}${recSuffix}`
    return { answer, meal: pick.meal, source: 'smart', tokensSaved: 340 }
  }

  return null
}
