import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowUp,
  Bot,
  Check,
  ChevronRight,
  Leaf,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  X,
  Zap,
} from 'lucide-react'
import type { Meal } from '../../shared/schema.ts'
import { askCoach, parseFood } from '../lib/ai.ts'
import { APP_LOG_EVENT } from '../lib/storageKeys.ts'
import {
  buildCoachCacheKey,
  buildCompactCoachPrompt,
  consumeCoachQuota,
  getCachedCoachReply,
  getCoachQuotaState,
  setCachedCoachReply,
  tryLocalCoachReply,
  type CoachLang,
  type CoachSource,
} from '../lib/coachEngine.ts'
import { dateKey } from '../lib/date.ts'
import { addEntries, db, saveFood } from '../lib/db.ts'
import { getTopFrequentNames, recordFoodPick } from '../lib/foodHabits.ts'
import { getFoodCautions, loadHealthProfile, type DietHealthScreening } from '../lib/healthProfile.ts'
import { catalogFoodToPortion, INDIAN_FOODS_CATALOG } from '../lib/indianFoodsCatalog.ts'
import { sanity } from '../lib/limits.ts'
import { estimateLocally } from '../lib/localFoods.ts'
import { fromItem, round, scale, sum, totals, type Portion } from '../lib/nutrition.ts'
import { suggest } from '../lib/smart.ts'
import { getOpenMealNow } from '../lib/mealTime.ts'
import { useBodyScrollLock, useEscapeKey } from './ui.tsx'

interface ChatMessage {
  q: string
  a: string
  meal?: string
  source: CoachSource
  ts: number
}

const DEFAULT_BOOST_IDS = [
  'paneer_amul_hp',
  'curd_epigamia_turbo',
  'whey_on_gold',
  'soya_nutrela_dry',
  'curd_milky_mist_skyr',
  'oats_yogabar_hp',
  'chicken_breast',
  'egg_boiled',
  'egg_white',
]

function detectCurrentSlot(): Meal {
  return getOpenMealNow() ?? 'dinner'
}

const SOURCE_META: Record<CoachSource, { label: string; className: string }> = {
  smart: { label: 'Smart · 0 tok', className: 'text-zinc-200 bg-raised border-line' },
  cache: { label: 'Cached · 0 tok', className: 'text-sky-300 bg-sky-500/15 border-sky-400/25' },
  ai: { label: 'AI', className: 'text-white bg-white/10 border-white/25' },
}

const SLOT_LABELS: { id: Meal; short: string; label: string }[] = [
  { id: 'breakfast', short: 'B', label: 'Breakfast' },
  { id: 'lunch', short: 'L', label: 'Lunch' },
  { id: 'dinner', short: 'D', label: 'Dinner' },
  { id: 'snacks', short: 'S', label: 'Snacks' },
  { id: 'late_night', short: 'LN', label: 'Late night' },
]

function loadChatHistory(): ChatMessage[] {
  try {
    const raw = JSON.parse(localStorage.getItem('coachChat') ?? '[]') as Partial<ChatMessage>[]
    if (!Array.isArray(raw)) return []
    return raw
      .filter((x) => typeof x?.q === 'string' && typeof x?.a === 'string')
      .map((x): ChatMessage => {
        const source: CoachSource = x.source === 'ai' || x.source === 'cache' ? x.source : 'smart'
        return {
          q: x.q!,
          a: x.a!,
          meal: typeof x.meal === 'string' ? x.meal : '',
          source,
          ts: typeof x.ts === 'number' ? x.ts : Date.now(),
        }
      })
      .slice(0, 24)
  } catch {
    return []
  }
}

export function Coach({
  kcalLeft,
  proteinLeft,
  recoveryNote,
  diet: dietProp,
}: {
  kcalLeft: number
  proteinLeft: number
  recoveryNote?: string
  diet?: DietHealthScreening
}) {
  const [veg, setVeg] = useState(() => localStorage.getItem('veg') === '1')
  const [fullOpen, setFullOpen] = useState(false)
  const diet = useMemo(() => dietProp ?? loadHealthProfile().diet, [dietProp])
  const saved = useLiveQuery(() => db.foods.orderBy('lastUsed').reverse().limit(40).toArray(), [])
  const entriesToday = useLiveQuery(() => db.entries.where('date').equals(dateKey()).toArray(), [])
  const allEntries = useLiveQuery(() => db.entries.orderBy('date').reverse().limit(250).toArray(), [])

  const entryCounts = useMemo(() => {
    const map = new Map<string, number>()
    for (const e of allEntries ?? []) {
      const key = e.name.trim().toLowerCase()
      map.set(key, (map.get(key) ?? 0) + 1)
    }
    return map
  }, [allEntries])

  const usuals = useMemo(() => getTopFrequentNames(5, detectCurrentSlot(), entryCounts), [entryCounts])

  const boosters = useMemo(() => {
    const own = suggest(saved ?? [], kcalLeft, veg)
    const fromCatalog = DEFAULT_BOOST_IDS
      .map((id) => INDIAN_FOODS_CATALOG.find((c) => c.id === id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c && (!veg || c.veg)))
      .map((c) => ({
        name: c.name,
        brand: c.brand,
        portion: catalogFoodToPortion(c),
        logText: `${c.unit === 'g' || c.unit === 'ml' ? c.grams : 1} ${c.unit} ${c.name}`,
      }))

    const merged: { name: string; brand?: string; protein: number; kcal: number; logText: string }[] = []
    const seen = new Set<string>()

    // Prioritize user's frequently picked catalog foods first
    for (const uName of usuals) {
      const hit = INDIAN_FOODS_CATALOG.find((c) => c.name.toLowerCase() === uName && (!veg || c.veg))
      if (hit && !seen.has(hit.name.toLowerCase())) {
        const p = catalogFoodToPortion(hit)
        const t = totals(p)
        if (t.calories <= kcalLeft + 40 && t.proteinG >= 6) {
          seen.add(hit.name.toLowerCase())
          merged.push({
            name: hit.name,
            brand: hit.brand,
            protein: round(t.proteinG),
            kcal: round(t.calories),
            logText: `${hit.unit === 'g' || hit.unit === 'ml' ? hit.grams : 1} ${hit.unit} ${hit.name}`,
          })
        }
      }
    }

    for (const f of own) {
      const k = f.name.toLowerCase()
      if (seen.has(k)) continue
      seen.add(k)
      const u = /^\d/.test(f.unit) ? f.unit : `1 ${f.unit}`
      merged.push({
        name: f.name,
        protein: round(f.per.proteinG),
        kcal: round(f.per.calories),
        logText: `${u} ${f.name}`,
      })
    }

    for (const c of fromCatalog) {
      const k = c.name.toLowerCase()
      if (seen.has(k)) continue
      const t = totals(c.portion)
      if (t.calories > kcalLeft + 80) continue
      seen.add(k)
      merged.push({
        name: c.name,
        brand: c.brand,
        protein: round(t.proteinG),
        kcal: round(t.calories),
        logText: c.logText,
      })
    }

    return merged.filter((m) => !getFoodCautions(m.name, diet)).slice(0, 8)
  }, [saved, kcalLeft, veg, usuals, diet])

  if (proteinLeft < 5 || kcalLeft < 50) return null

  const eatenShort = (entriesToday ?? []).map((e) => e.name).slice(0, 8).join(', ')
  const sharedProps = {
    kcalLeft,
    proteinLeft,
    vegOnly: veg,
    usuals,
    eatenShort,
    recoveryNote,
    diet,
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setFullOpen(true)}
        className="card icon-spring flex w-full items-center gap-3 !p-3 text-left hover:border-zinc-500"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-raised text-zinc-200">
          <Bot size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-white">Ask Coach</span>
          <span className="block truncate text-xs text-zinc-400 tabular-nums">
            {round(proteinLeft)}g protein · {round(kcalLeft)} kcal left
          </span>
        </span>
        <ChevronRight size={17} className="shrink-0 text-zinc-400" />
      </button>

      {fullOpen && (
        <CoachDialog
          proteinLeft={proteinLeft}
          kcalLeft={kcalLeft}
          veg={veg}
          onToggleVeg={() => {
            localStorage.setItem('veg', veg ? '0' : '1')
            setVeg(!veg)
          }}
          onClose={() => setFullOpen(false)}
          sharedProps={sharedProps}
          boosters={boosters}
        />
      )}
    </>
  )
}

function CoachDialog({
  proteinLeft,
  kcalLeft,
  veg,
  onToggleVeg,
  onClose,
  sharedProps,
  boosters,
}: {
  proteinLeft: number
  kcalLeft: number
  veg: boolean
  onToggleVeg: () => void
  onClose: () => void
  sharedProps: {
    kcalLeft: number
    proteinLeft: number
    vegOnly: boolean
    usuals: string[]
    eatenShort: string
    recoveryNote?: string
    diet?: DietHealthScreening
  }
  boosters: { name: string; brand?: string; protein: number; kcal: number; logText: string }[]
}) {
  useBodyScrollLock()
  useEscapeKey(onClose)

  const [inputFocused, setInputFocused] = useState(false)
  const [vp, setVp] = useState<{ height: number; top: number; tight: boolean } | null>(null)

  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => {
      const keyboardLikely = window.innerHeight - vv.height > 110
      setVp({
        height: Math.round(vv.height),
        top: Math.round(vv.offsetTop),
        tight: keyboardLikely || vv.height < 560,
      })
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])

  const hideBoosters = inputFocused || Boolean(vp?.tight)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Nutrition Coach chat"
      className="opaque-sheet fixed inset-x-0 top-0 z-[60] flex h-dvh flex-col overflow-hidden text-white"
      style={vp ? { top: `${vp.top}px`, height: `${vp.height}px` } : undefined}
    >
      <header className="flex shrink-0 items-center gap-2.5 border-b border-line px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-raised text-white ring-1 ring-white/15">
          <Sparkles size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base leading-tight font-bold">Nutrition Coach</h2>
          <p className="text-xs text-zinc-400 tabular-nums">
            {round(proteinLeft)}g P left · {round(kcalLeft)} kcal
          </p>
        </div>
        <button
          type="button"
          aria-pressed={veg}
          className={`icon-spring flex min-h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-medium ${
            veg ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'bg-raised text-zinc-400'
          }`}
          onClick={onToggleVeg}
        >
          <Leaf size={13} /> Veg
        </button>
        <button
          type="button"
          aria-label="Close Coach chat"
          className="icon-spring flex size-9 shrink-0 items-center justify-center rounded-full bg-raised text-zinc-200"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <CoachBody
          {...sharedProps}
          compactComposer={hideBoosters}
          onInputFocusChange={setInputFocused}
        />
        {!hideBoosters && boosters.length > 0 && (
          <div className="shrink-0 space-y-1.5 border-t border-line pt-2.5">
            <p className="text-xs font-medium text-zinc-400">Quick protein boosters</p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {boosters.map((b) => (
                <button
                  key={b.name}
                  type="button"
                  className="surface-raised icon-spring flex min-w-36 shrink-0 flex-col rounded-xl p-2.5 text-left"
                  onClick={() => {
                    recordFoodPick({ name: b.name }, detectCurrentSlot(), b.brand)
                    onClose()
                    window.dispatchEvent(new CustomEvent(APP_LOG_EVENT, { detail: b.logText }))
                  }}
                >
                  <span className="flex items-center gap-1">
                    <span className="min-w-0 flex-1 truncate text-xs font-semibold text-zinc-100">{b.name}</span>
                    <Plus size={12} className="shrink-0 text-zinc-200" />
                  </span>
                  <span className="mt-0.5 text-[11px] text-zinc-400 tabular-nums">
                    {b.protein}g P · {b.kcal} kcal
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function CoachBody({
  kcalLeft,
  proteinLeft,
  vegOnly,
  usuals,
  eatenShort,
  recoveryNote,
  diet,
  compact = false,
  compactComposer = false,
  onInputFocusChange,
  onExpand,
}: {
  kcalLeft: number
  proteinLeft: number
  vegOnly: boolean
  usuals: string[]
  eatenShort: string
  recoveryNote?: string
  diet?: DietHealthScreening
  compact?: boolean
  compactComposer?: boolean
  onInputFocusChange?: (focused: boolean) => void
  onExpand?: () => void
}) {
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [wanted, setWanted] = useState<Meal | ''>('')
  const [lang, setLang] = useState<CoachLang>(() => {
    const saved = localStorage.getItem('coachLang')
    return saved === 'English' || saved === 'Hinglish' || saved === 'Hindi' ? saved : 'Auto'
  })
  const [latest, setLatest] = useState<{ answer: string; meal: string; source: CoachSource } | null>(null)
  const [chat, setChat] = useState<ChatMessage[]>(loadChatHistory)
  const [quota, setQuota] = useState(() => getCoachQuotaState())
  const [note, setNote] = useState('')
  const [logging, setLogging] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const endRef = useRef<HTMLDivElement | null>(null)
  const variantRef = useRef(0)

  useEffect(() => {
    if (!compact) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [chat.length, busy, compact])

  const smartChips = useMemo(() => {
    if (lang === 'Hinglish') {
      return ['Dinner mein kya khaun?', 'Sasta protein batao', 'Atta bread ya oats?', 'Milk options?']
    }
    if (lang === 'Hindi') {
      return ['रात के खाने में क्या खाऊँ?', 'सस्ता प्रोटीन बताओ', 'आटा ब्रेड आइडिया', 'दूध की तुलना']
    }
    const slot = wanted || detectCurrentSlot()
    return [
      `High-protein ${slot}?`,
      'Budget protein ideas',
      'Quick, under 10 min',
      'Milk options?',
    ]
  }, [lang, wanted])

  async function ask(question: string) {
    const trimmed = question.trim()
    if (!trimmed || busy) return
    setQ('')
    setNote('')
    setBusy(true)

    const recentMeals = chat.slice(0, 6).map((m) => m.meal ?? '').filter(Boolean)
    const nextSeed = variantRef.current
    variantRef.current += 1

    const ctx = {
      question: trimmed,
      kcalLeft,
      proteinLeft,
      vegOnly,
      lang,
      mealSlot: wanted || detectCurrentSlot(),
      usuals,
      eatenShort,
      recoveryNote,
      diet,
      excludeMeals: recentMeals,
      variantSeed: nextSeed,
    }

    const saveMsg = (res: { answer: string; meal: string; source: CoachSource }) => {
      setLatest(res)
      const next: ChatMessage[] = [{ q: trimmed, a: res.answer, meal: res.meal, source: res.source, ts: Date.now() }, ...chat].slice(0, 24)
      localStorage.setItem('coachChat', JSON.stringify(next))
      setChat(next)
    }

    // 1. Instant zero-token local Smart Coach
    const localHit = tryLocalCoachReply(ctx)
    if (localHit) {
      saveMsg({ answer: localHit.answer, meal: localHit.meal, source: 'smart' })
      setBusy(false)
      return
    }

    // 2. 24-hour local response cache (0 tokens)
    const cacheKey = buildCoachCacheKey(ctx)
    const cached = getCachedCoachReply(cacheKey)
    if (cached) {
      saveMsg({ answer: cached.answer, meal: cached.meal, source: 'cache' })
      setBusy(false)
      return
    }

    // 3. Soft daily AI limit protection
    const qState = getCoachQuotaState()
    if (qState.remaining <= 0) {
      const fallback = tryLocalCoachReply({ ...ctx, question: `${ctx.mealSlot} high protein meal` })
      if (fallback) {
        saveMsg({
          answer: `Daily AI limit reached (${qState.limit}/${qState.limit}). Here's a smart offline pick:\n${fallback.answer}`,
          meal: fallback.meal,
          source: 'smart',
        })
      } else {
        setNote(`Daily AI limit (${qState.limit}) reached. Quick smart ideas stay free.`)
      }
      setBusy(false)
      return
    }

    // 4. Compact AI call (~60-90 input tokens, max_tokens: 320)
    const control = new AbortController()
    abort.current = control
    try {
      const ai = (await db.settings.get('main'))!.ai
      const compactPrompt = buildCompactCoachPrompt(ctx)
      const reply = await askCoach({
        signal: control.signal,
        input: compactPrompt,
        mealType: (wanted || detectCurrentSlot()) as Meal,
        ai,
      })
      const cleanMeal = reply.meal ?? ''
      setCachedCoachReply(cacheKey, { answer: reply.answer, meal: cleanMeal })
      setQuota(consumeCoachQuota())
      saveMsg({ answer: reply.answer, meal: cleanMeal, source: 'ai' })
    } catch (e) {
      if (!control.signal.aborted) {
        const offline = tryLocalCoachReply({ ...ctx, question: `${ctx.mealSlot} high protein meal` })
        if (offline) {
          saveMsg({ answer: offline.answer, meal: offline.meal, source: 'smart' })
          setNote('AI unavailable — showing a fresh smart suggestion instead.')
        } else {
          setNote(e instanceof Error ? e.message : 'Coach didn’t reply.')
        }
      }
    } finally {
      setBusy(false)
    }
  }

  async function logSuggestedMeal(mealText: string) {
    if (!mealText.trim() || logging) return
    setLogging(true)
    setNote('Logging…')
    const target = (wanted || detectCurrentSlot()) as Meal
    try {
      // Try fast offline estimate first to save even more tokens!
      const local = estimateLocally(mealText)
      let items: Portion[] = []
      if (local.portions.length > 0 && local.missed.length === 0) {
        items = local.portions
      } else {
        const ai = (await db.settings.get('main'))!.ai
        items = (await parseFood({ mode: 'text', input: mealText, mealType: target, ai })).items.map(fromItem)
      }
      if (!items.length || items.some((i) => sanity(i)?.block)) {
        setNote('Tap Customize to adjust quantities before logging.')
        return
      }
      await addEntries(dateKey(), target, items)
      for (const item of items) recordFoodPick(item, target)
      setNote(`Added to ${target}.`)
      setLatest((prev) => (prev ? { ...prev, meal: '' } : null))
    } catch {
      setNote('Couldn’t add automatically. Tap Customize instead.')
    } finally {
      setLogging(false)
    }
  }

  function clearHistory() {
    localStorage.removeItem('coachChat')
    setChat([])
    setLatest(null)
    setNote('')
  }

  if (compact) {
    return (
      <div className="space-y-2.5">
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void ask(q)
          }}
        >
          <input
            className="field min-w-0 flex-1 !rounded-full !py-2 !text-sm"
            maxLength={280}
            aria-label="Ask your coach"
            placeholder={lang === 'Hinglish' ? 'Coach se poocho…' : lang === 'Hindi' ? 'कोच से पूछें…' : 'Ask meal, milk, bread, oats…'}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {busy ? (
            <button
              type="button"
              aria-label="Stop"
              className="btn btn-ghost !min-h-10 !w-10 !rounded-full !p-0"
              onClick={() => abort.current?.abort()}
            >
              <Square size={15} />
            </button>
          ) : (
            <button
              type="submit"
              aria-label="Ask Coach"
              disabled={!q.trim()}
              className="btn btn-primary icon-spring !min-h-10 !w-10 !rounded-full !p-0"
            >
              <ArrowUp size={17} />
            </button>
          )}
        </form>

        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {smartChips.slice(0, 3).map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={busy}
              className="surface-raised icon-spring flex min-h-8 shrink-0 items-center gap-1 rounded-full px-3 text-xs text-zinc-200 transition hover:ring-1 hover:ring-zinc-500"
              onClick={() => void ask(chip)}
            >
              <Zap size={11} className="text-zinc-300" />
              {chip}
            </button>
          ))}
        </div>

        {busy && <div className="h-14 animate-pulse rounded-2xl bg-raised/70 motion-reduce:animate-none" />}

        {latest && (
          <div className="surface-raised space-y-2 rounded-2xl p-3">
            <div className="flex items-center justify-between gap-2">
              <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${SOURCE_META[latest.source].className}`}>
                {latest.source === 'smart' ? <Zap size={10} /> : <Sparkles size={10} />}
                {SOURCE_META[latest.source].label}
              </span>
              {onExpand && (
                <button type="button" className="inline-flex items-center gap-0.5 text-[11px] text-zinc-400 hover:text-white" onClick={onExpand}>
                  Full chat <ChevronRight size={12} />
                </button>
              )}
            </div>
            <p className="whitespace-pre-wrap text-xs leading-relaxed text-zinc-100">{latest.answer}</p>
            {latest.meal && (
              <div className="flex gap-1.5 pt-1">
                <button
                  type="button"
                  disabled={logging}
                  className="btn btn-primary !min-h-9 flex-1 !px-3 text-xs"
                  onClick={() => void logSuggestedMeal(latest.meal)}
                >
                  + Log to {wanted || detectCurrentSlot()}
                </button>
                <button
                  type="button"
                  aria-label="Customize meal"
                  className="btn btn-ghost !min-h-9 !px-2.5 text-xs"
                  onClick={() => window.dispatchEvent(new CustomEvent(APP_LOG_EVENT, { detail: latest.meal }))}
                >
                  <SlidersHorizontal size={14} />
                </button>
              </div>
            )}
          </div>
        )}

        {note && <p role="status" className="text-xs text-zinc-400">{note}</p>}
      </div>
    )
  }

  // Full-screen Liquid Glass Chat View
  const chronological = [...chat].reverse()

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden">
      {/* Subtle token-saver bar */}
      <div className="flex shrink-0 items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5 text-zinc-400">
          <Zap size={12} className="text-zinc-300" />
          <span>Smart answers use <strong className="text-white">0 tokens</strong></span>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-raised px-2 py-0.5 text-zinc-300 tabular-nums ring-1 ring-white/10">
            {quota.used}/{quota.limit} AI today
          </span>
          {chat.length > 0 && (
            <button
              type="button"
              aria-label="Clear chat history"
              className="flex size-7 items-center justify-center rounded-full bg-raised text-zinc-400 hover:text-red-300"
              onClick={clearHistory}
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable conversation thread */}
      <div className="min-h-0 flex-1 touch-pan-y space-y-3 overflow-y-auto overscroll-contain pr-0.5">
        {chronological.length === 0 && !busy && (
          <div className="surface-raised space-y-3 rounded-2xl p-4 text-center">
            <span className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-raised text-white ring-1 ring-white/15">
              <Sparkles size={20} />
            </span>
            <div className="space-y-1">
              <p className="text-sm font-semibold">Your Smart Nutrition Coach</p>
              <p className="text-xs text-zinc-400">
                Ask about meals, milk pack comparisons, protein oats, whey, budget swaps, or 100% atta bread combos.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-1.5 pt-1">
              {['High-protein dinner?', 'Budget protein ideas', 'Milk options?', 'Bread or toast?'].map((s) => (
                <button
                  key={s}
                  type="button"
                  className="rounded-full bg-white/5 px-3 py-1.5 text-xs text-zinc-200 ring-1 ring-white/10 hover:bg-white/12 hover:text-white"
                  onClick={() => void ask(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {chronological.map((m, idx) => {
          const isLatest = idx === chronological.length - 1
          return (
            <div key={`${m.ts}-${idx}`} className="space-y-2">
              <div className="ml-10 flex justify-end">
                <p className="rounded-2xl rounded-tr-sm bg-raised px-3.5 py-2 text-sm text-zinc-100 ring-1 ring-white/15">
                  {m.q}
                </p>
              </div>
              <div className="surface-raised mr-4 space-y-2 rounded-2xl rounded-tl-sm p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${SOURCE_META[m.source].className}`}>
                    {m.source === 'smart' ? <Zap size={10} /> : <Sparkles size={10} />}
                    {SOURCE_META[m.source].label}
                  </span>
                </div>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-100">{m.a}</p>
                {m.meal && (
                  <div className="surface space-y-2 rounded-xl p-2.5">
                    <p className="text-xs font-medium text-zinc-300">{m.meal}</p>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={logging}
                        className="btn btn-primary !min-h-8 !px-3 text-xs"
                        onClick={() => void logSuggestedMeal(m.meal!)}
                      >
                        <Plus size={13} /> Log to {wanted || detectCurrentSlot()}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost !min-h-8 !px-2.5 text-xs"
                        onClick={() => window.dispatchEvent(new CustomEvent(APP_LOG_EVENT, { detail: m.meal }))}
                      >
                        <SlidersHorizontal size={12} /> Customize
                      </button>
                      {isLatest && (
                        <button
                          type="button"
                          disabled={busy}
                          className="btn btn-ghost !min-h-8 !px-2.5 text-xs"
                          onClick={() => void ask(`Suggest a different option instead of: ${m.meal}`)}
                        >
                          <RefreshCw size={12} /> Try another
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )
        })}

        {busy && (
          <div className="surface-raised mr-8 space-y-2 rounded-2xl rounded-tl-sm p-3.5">
            <div className="h-3 w-20 animate-pulse rounded-full bg-white/10" />
            <div className="h-3 w-5/6 animate-pulse rounded-full bg-white/10" />
            <div className="h-3 w-2/3 animate-pulse rounded-full bg-white/10" />
          </div>
        )}
        <div ref={endRef} />
      </div>

      {note && <p role="status" className="shrink-0 text-xs text-zinc-400">{note}</p>}

      {/* Compact bottom composer */}
      <div className="surface shrink-0 space-y-2 rounded-2xl p-2.5">
        {!compactComposer && (
          <div className="flex items-center justify-between gap-2 overflow-x-auto">
            <div className="flex gap-1" role="group" aria-label="Target meal">
              {SLOT_LABELS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={wanted === s.id}
                  className={`min-h-7 rounded-full px-2.5 text-[11px] font-medium transition ${
                    wanted === s.id ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'bg-white/5 text-zinc-400 hover:text-zinc-200'
                  }`}
                  onClick={() => setWanted(wanted === s.id ? '' : s.id)}
                >
                  {s.short}
                </button>
              ))}
            </div>
            <div className="flex gap-1" role="group" aria-label="Coach language">
              {(['Auto', 'English', 'Hinglish', 'Hindi'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  aria-pressed={lang === l}
                  className={`min-h-7 rounded-full px-2 text-[11px] transition ${
                    lang === l ? 'text-white ring-1 ring-white/50' : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                  onClick={() => {
                    localStorage.setItem('coachLang', l)
                    setLang(l)
                  }}
                >
                  {l === 'English' ? 'EN' : l}
                </button>
              ))}
            </div>
          </div>
        )}

        {!compactComposer && (
          <div className="flex gap-1.5 overflow-x-auto">
            {smartChips.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={busy}
                className="shrink-0 rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-zinc-300 ring-1 ring-white/10 hover:text-white"
                onClick={() => void ask(chip)}
              >
                {chip}
              </button>
            ))}
          </div>
        )}

        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void ask(q)
          }}
        >
          <input
            className="field min-w-0 flex-1 !rounded-full !py-2.5 !text-sm"
            maxLength={300}
            aria-label="Ask the coach"
            placeholder={lang === 'Hinglish' ? 'Coach se poocho…' : lang === 'Hindi' ? 'कोच से पूछें…' : 'Ask your coach…'}
            value={q}
            onFocus={() => onInputFocusChange?.(true)}
            onBlur={() => onInputFocusChange?.(false)}
            onChange={(e) => setQ(e.target.value)}
          />
          {busy ? (
            <button
              type="button"
              aria-label="Cancel"
              className="btn btn-ghost !min-h-10 !w-10 !rounded-full !p-0"
              onClick={() => abort.current?.abort()}
            >
              <Square size={15} />
            </button>
          ) : (
            <button
              type="submit"
              aria-label="Send question"
              disabled={!q.trim()}
              className="btn btn-primary icon-spring !min-h-10 !w-10 !rounded-full !p-0"
            >
              <ArrowUp size={17} />
            </button>
          )}
        </form>
      </div>
    </div>
  )
}

export function Recipe() {
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const [bowls, setBowls] = useState('4')
  const [done, setDone] = useState('')
  const r = estimateLocally(text)
  const n = Number(bowls)
  const total = sum(r.portions.map(totals))
  const ok = name.trim() && n > 0 && r.portions.length > 0 && r.missed.length === 0
  function save() {
    const grams = r.portions.reduce((s, p) => s + p.servings * p.gramsPerUnit, 0)
    const food: Portion = { name: name.trim(), unit: 'katori', servings: 1, gramsPerUnit: grams / n, per: scale(total, 1 / n), showGrams: false, confidence: 'estimated' }
    void saveFood(food).then(() => { setDone(`${food.name} saved to My foods.`); setName(''); setText('') })
  }
  return (
    <details className="card">
      <summary className="min-h-10 font-bold">Recipe builder</summary>
      <div className="space-y-2">
        <input className="field" placeholder="Recipe name" aria-label="Recipe name" value={name} onChange={(e) => setName(e.target.value)} />
        <textarea className="field min-h-24" aria-label="Ingredients" placeholder="200g paneer, 2 tsp ghee" value={text} onChange={(e) => setText(e.target.value)} />
        <label className="block text-xs text-zinc-400">Makes how many katori?
          <input className="field" type="number" min={1} value={bowls} onChange={(e) => setBowls(e.target.value)} />
        </label>
        {r.missed.length > 0 && <p className="text-xs text-carbs">Not in offline list: {r.missed.join(', ')}</p>}
        {ok ? <p className="text-xs text-zinc-400">Estimate per katori: {round(total.calories / n)} kcal · {round(total.proteinG / n)}g protein</p> : null}
        <button type="button" className="btn btn-primary w-full" disabled={!ok} onClick={save}>Save recipe</button>
        {done && <p role="status" className="text-xs text-zinc-200">{done}</p>}
      </div>
    </details>
  )
}

export function Templates({ date, meal, items }: { date: string; meal: Parameters<typeof addEntries>[1]; items: Portion[] }) {
  const [, redraw] = useState(0)
  const [saved, setSaved] = useState(false)
  const [list, setList] = [JSON.parse(localStorage.getItem('templates') ?? '[]') as { name: string; items: Portion[] }[],
    (t: unknown) => { localStorage.setItem('templates', JSON.stringify(t)); redraw((v) => v + 1) }]
  if (items.length) {
    return (
      <button type="button" className="inline-flex min-h-10 items-center gap-1 text-xs text-zinc-400 underline" onClick={() => {
        const name = items.map((i) => i.name).join(', ').slice(0, 40)
        setList([{ name, items: items.map(({ name, unit, servings, gramsPerUnit, per, showGrams, confidence, custom }) => ({ name, unit, servings, gramsPerUnit, per, showGrams, confidence, custom })) }, ...list.filter((t) => t.name !== name)].slice(0, 20))
        setSaved(true)
        window.setTimeout(() => setSaved(false), 1800)
      }}>
        {saved ? <><Check size={13} className="text-white" /> Saved as template</> : 'Save as template'}
      </button>
    )
  }
  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {list.map((t) => (
        <span key={t.name} className="flex shrink-0 rounded-full bg-raised text-xs">
          <button type="button" className="min-h-10 max-w-44 truncate pl-3" onClick={() => void addEntries(date, meal, t.items)}>+ {t.name}</button>
          <button type="button" className="min-h-10 px-3 text-zinc-500" aria-label={`Delete template ${t.name}`} onClick={() => setList(list.filter((x) => x !== t && x.name !== t.name))}>×</button>
        </span>
      ))}
    </div>
  )
}
