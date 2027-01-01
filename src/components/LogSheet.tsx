import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Camera, ImageUp, LoaderCircle, Mic, ScanBarcode, ScanText, Search, Sparkles, Square, Trash2, X, Zap } from 'lucide-react'
import { MEALS, type Meal } from '../../shared/schema.ts'
import { parseFood, transcribe } from '../lib/ai.ts'
import { addEntries, db, saveFood, type AiSettings, type Food } from '../lib/db.ts'
import { compressImage, toDataUrl } from '../lib/image.ts'
import { estimateLocally } from '../lib/localFoods.ts'
import { fromItem, round, sum, totals, type Macros, type Portion } from '../lib/nutrition.ts'
import { applyPer100 } from '../lib/barcode.ts'
import { BarcodeScannerModal } from './BarcodeScannerModal.tsx'
import { mealName, mealShortName } from '../lib/prefs.ts'
import { MAX_DAY_KCAL, sanity } from '../lib/limits.ts'
import { FoodSearch } from './FoodSearch.tsx'
import { recordFoodPick } from '../lib/foodHabits.ts'
import { PortionCard } from './PortionCard.tsx'
import { Field, NumberInput, Sheet } from './ui.tsx'
import { MealTimeLockModal } from './MealTimeLockModal.tsx'
import type { Profile } from '../lib/goals.ts'
import {
  buildMealTimePrompt,
  getMealTimeStatus,
  getOpenMealNow,
  needsMealCheckIn,
  type MealTimePrompt,
} from '../lib/mealTime.ts'

type Tab = 'text' | 'photo' | 'manual'
type Draft = Portion & { key: number }

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1)
let nextKey = 0
const draft = (p: Portion): Draft => ({ ...p, key: nextKey++ })

export function LogSheet({ date, today, profile, initialMeal, initiallyUnlocked, ai, userKey, text, onText: setText, onClose, onSaved }: {
  date: string; today: string; profile: Profile; initialMeal: Meal; initiallyUnlocked?: Meal; ai: AiSettings; userKey: string; onClose: () => void
  text: string; onText: (update: string | ((t: string) => string)) => void; onSaved: (meal: string) => void
}) {
  const [meal, setMeal] = useState<Meal>(initialMeal)
  const [unlockedMeals, setUnlockedMeals] = useState<Meal[]>(() => (initiallyUnlocked ? [initiallyUnlocked] : []))
  const [lockPrompt, setLockPrompt] = useState<{ meal: Meal; prompt: MealTimePrompt } | null>(null)
  const [tab, setTab] = useState<Tab>('text')
  const [photoMode, setPhotoMode] = useState<'image' | 'label_ocr'>('image')
  const [image, setImage] = useState('')
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [savedKeys, setSavedKeys] = useState<number[]>([])
  const [scanning, setScanning] = useState(false)
  const [recording, setRecording] = useState(false)
  const recorder = useRef<MediaRecorder | null>(null)
  const request = useRef<AbortController | null>(null)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      request.current?.abort()
      if (recorder.current?.state === 'recording') recorder.current.stop()
    }
  }, [])

  async function run(label: string, job: (signal: AbortSignal) => Promise<void>) {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setBusy(label); setError('')
    try {
      await job(controller.signal)
    } catch (e) {
      if (!controller.signal.aborted) {
        setError(e instanceof Error && e.name !== 'ZodError' ? e.message : 'The reply was not in the expected format.')
      }
    } finally {
      if (request.current === controller) setBusy('')
    }
  }

  const analyse = (mode: 'text' | 'image' | 'label_ocr', input: string) =>
    run('Estimating nutrition…', async (signal) => {
      const reply = await parseFood({ mode, input, mealType: meal, ai, userKey: userKey || undefined, signal })
      if (signal.aborted) return
      setDrafts(reply.items.map((i) => draft(fromItem({ ...i, name: cap(i.name) }))))
      setNotes([reply.notes, `Estimated by ${reply.providerLabel}`].filter(Boolean).join(' · '))
      if (!reply.items.length) setError(reply.notes ?? 'No food found. Try describing it differently.')
    })

  const onFile = (file: File | undefined) => {
    if (!file) return
    void run('Compressing photo…', async (signal) => {
      const url = await compressImage(file)
      if (!signal.aborted) { setImage(url); setDrafts([]); setNotes('') }
    })
  }

  async function toggleVoice() {
    if (recording) { recorder.current?.stop(); return }
    setError('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!alive.current) { stream.getTracks().forEach((t) => t.stop()); return }
      const rec = new MediaRecorder(stream)
      const chunks: Blob[] = []
      const limit = window.setTimeout(() => rec.state === 'recording' && rec.stop(), 45_000)
      rec.ondataavailable = (e) => chunks.push(e.data)
      rec.onstop = () => {
        window.clearTimeout(limit)
        stream.getTracks().forEach((t) => t.stop())
        if (!alive.current) return
        setRecording(false)
        void run('Transcribing…', async (signal) => {
          const audio = await toDataUrl(new Blob(chunks, { type: rec.mimeType.split(';')[0] }))
          const words = await transcribe({ input: audio, mealType: meal, ai, userKey: userKey || undefined, signal })
          setText((t) => `${t} ${words}`.trim())
        })
      }
      recorder.current = rec
      rec.start()
      setRecording(true)
    } catch {
      setError('Microphone access was blocked or isn’t available.')
    }
  }

  async function save() {
    request.current?.abort()
    setSaving(true)
    try {
      const items = drafts.map(({ key, ...p }) => p)
      await addEntries(date, meal, items)
      for (const item of items) recordFoodPick(item, meal)
      onSaved(mealName(meal))
      onClose()
    } catch {
      setError('Could not save. Check that the device has free storage.')
      setSaving(false)
    }
  }

  const local = useMemo(() => (text.trim() ? estimateLocally(text) : null), [text])
  const showMultiInstant = Boolean(local && local.portions.length > 1 && !drafts.length)

  function useInstant() {
    if (!local?.portions.length) return
    request.current?.abort()
    setBusy('')
    setDrafts(local.portions.map(draft))
    setNotes('Instant estimate from typical values. Adjust anything that looks off.')
    setError(local.missed.length ? `Not in the offline list: ${local.missed.join(', ')}. Add it in Manual, or retry AI.` : '')
  }

  function handleSelectMeal(next: Meal) {
    if (next === meal) return
    if (unlockedMeals.includes(next)) {
      setMeal(next)
      return
    }
    const now = new Date()
    if (!needsMealCheckIn(next, date, today, now)) {
      setMeal(next)
      return
    }
    const status = getMealTimeStatus(next, date, today, now)
    if (status === 'past_day') {
      setMeal(next)
      return
    }
    const suggested = getOpenMealNow(now)
    setLockPrompt({
      meal: next,
      prompt: buildMealTimePrompt(
        next,
        status,
        mealName(next),
        suggested ? mealName(suggested) : null,
        suggested,
        profile,
        now,
      ),
    })
  }

  function cancel() {
    request.current?.abort()
    setBusy('')
  }

  const total = sum(drafts.map(totals))
  const logged = useLiveQuery(() => db.entries.where('date').equals(date).toArray(), [date]) ?? []
  const warnings = drafts.flatMap((d) => { const w = sanity(d); return w ? [w] : [] })
  if (drafts.length && total.calories + sum(logged.map(totals)).calories > MAX_DAY_KCAL) warnings.push({ block: true, message: 'This would take the day past 10,000 kcal. Check the quantities.' })
  const blocked = warnings.some((w) => w.block)

  return (
    <Sheet title="Log food" onClose={onClose}
      footer={
        <>
          {drafts.length > 0 && (
            <p className="mb-2 flex justify-between text-xs tabular-nums">
              <span className="text-zinc-400">
                {drafts.length} item{drafts.length > 1 ? 's' : ''} · P {round(total.proteinG)}g · C {round(total.carbsG)}g · F {round(total.fatG)}g
              </span>
              <strong className="text-sm text-zinc-100">{round(total.calories)} kcal</strong>
            </p>
          )}
          {warnings.map((w) => <p key={w.message} role="alert" className={`mb-2 text-xs ${w.block ? 'text-red-300' : 'text-carbs'}`}>{w.message}</p>)}
          <button type="button" className="btn btn-primary w-full !min-h-11" disabled={!drafts.length || saving || blocked || Boolean(busy)} onClick={() => void save()}>
            Save to {mealName(meal)}
          </button>
        </>
      }>
      <div className="space-y-3">
        {/* Slim horizontal meal selector */}
        <div className="flex gap-1 overflow-x-auto pb-0.5" role="radiogroup" aria-label="Meal">
          {MEALS.map((m) => {
            const active = meal === m
            return (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => handleSelectMeal(m)}
                className={`min-h-8 shrink-0 rounded-full px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
                    : 'bg-card text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {mealShortName(m)}
              </button>
            )
          })}
        </div>

        {/* Clean thin underline mode tabs */}
        <div className="flex border-b border-line" role="tablist" aria-label="Logging method">
          {([
            { id: 'text' as const, label: 'Quick Log' },
            { id: 'photo' as const, label: 'Photo' },
            { id: 'manual' as const, label: 'Manual' },
          ]).map((item) => {
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => { setTab(item.id); setError('') }}
                className={`relative flex-1 pb-2.5 text-xs font-semibold transition-colors ${
                  active ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {item.label}
                {active && <span className="absolute right-4 bottom-0 left-4 h-0.5 rounded-full bg-[var(--color-cta-bg)]" />}
              </button>
            )
          })}
        </div>

        {tab === 'text' && (
          <div className="space-y-2.5">
            {/* Single unified smart search / meal input bar */}
            <div className="rounded-2xl border border-line bg-card p-1.5 transition-colors focus-within:border-zinc-500">
              <div className="flex items-center gap-2 px-2">
                <Search size={16} className="shrink-0 text-zinc-500" />
                <input
                  className="min-h-10 min-w-0 flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                  maxLength={2000}
                  aria-label="Search food or describe what you ate"
                  placeholder="45gm nakpro, 200ml amul taaza, dal…"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && text.trim() && !busy && !recording) {
                      e.preventDefault()
                      void analyse('text', text.trim())
                    }
                  }}
                />
                {text && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setText('')}
                    className="grid size-7 shrink-0 place-items-center rounded-full text-zinc-400 hover:bg-raised hover:text-white"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
              <div className="mt-1 flex items-center gap-1.5 border-t border-line/60 px-1 pt-1.5">
                <button
                  type="button"
                  className={`inline-flex min-h-8 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition-colors ${
                    recording ? 'bg-red-950/70 text-red-300' : 'text-zinc-400 hover:bg-raised hover:text-zinc-100'
                  }`}
                  aria-label={recording ? 'Stop recording' : 'Speak your meal'}
                  disabled={Boolean(busy)}
                  onClick={() => void toggleVoice()}
                >
                  {recording ? <Square size={13} /> : <Mic size={14} />}
                  <span>{recording ? 'Stop' : 'Voice'}</span>
                </button>
                <button
                  type="button"
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-zinc-400 transition-colors hover:bg-raised hover:text-zinc-100"
                  aria-label="Scan barcode"
                  onClick={() => setScanning(true)}
                >
                  <ScanBarcode size={14} />
                  <span>Scan</span>
                </button>
                <button
                  type="button"
                  className="ml-auto inline-flex min-h-8 items-center gap-1.5 rounded-xl bg-raised px-3 text-xs font-semibold text-zinc-100 transition-colors hover:bg-zinc-700 disabled:opacity-40"
                  disabled={!text.trim() || Boolean(busy) || recording}
                  onClick={() => void analyse('text', text.trim())}
                >
                  <Sparkles size={13} />
                  <span>Analyse with AI</span>
                </button>
              </div>
            </div>

            {showMultiInstant && local && (
              <button
                type="button"
                className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-line bg-raised/60 px-3 text-xs font-semibold text-zinc-100 transition-colors hover:bg-raised"
                onClick={useInstant}
              >
                <Zap size={14} className="text-carbs" />
                <span>Add {local.portions.length} items instantly (offline)</span>
              </button>
            )}

            <div aria-live="polite">
              {busy && <Busy label={busy} onCancel={cancel} />}
              {error && <p role="alert" className="rounded-xl bg-red-950/60 p-3 text-xs break-words text-red-300">{error}</p>}
            </div>

            {/* Selected foods ready to save */}
            {drafts.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between px-0.5">
                  <h3 className="text-xs font-semibold tracking-[0.04em] text-zinc-400 uppercase">Review & Adjust</h3>
                  {notes && <span className="truncate pl-2 text-[11px] text-zinc-500">{notes}</span>}
                </div>
                {drafts.map((d) => (
                  <PortionCard key={d.key} portion={d} saved={savedKeys.includes(d.key)}
                    onChange={(p) => setDrafts((list) => list.map((x) => (x.key === d.key ? { ...p, key: d.key } : x)))}
                    onRemove={() => setDrafts((list) => list.filter((x) => x.key !== d.key))}
                    onSaveFood={savedKeys.includes(d.key) ? undefined : () => {
                      const { key, ...p } = d
                      void saveFood(p).then(() => setSavedKeys((k) => [...k, key]))
                    }} />
                ))}
              </section>
            )}

            {/* Unified live search & browsable 2,500+ food catalog */}
            {(!drafts.length || text.trim().length > 0) && (
              <FoodSearch
                meal={meal}
                query={text}
                showUsualsBar={!drafts.length}
                onAdd={(p, meta) => {
                  setDrafts((d) => [...d, draft(p)])
                  if (meta?.scaled) {
                    setNotes('Auto-scaled from serving label.')
                  } else if (meta?.estimated) {
                    setNotes((prev) => prev || 'Estimated from offline Indian library.')
                  }
                  setText('')
                  setError('')
                }}
              />
            )}
          </div>
        )}

        {tab === 'photo' && (
          <div className="space-y-2.5">
            <button type="button" className="btn btn-ghost w-full" onClick={() => setScanning(true)}>
              <ScanBarcode size={18} /> Scan barcode
            </button>
            {([['image', 'Snap meal plate', 'Whole plate, from above, good light'], ['label_ocr', 'Read nutrition label', 'Flat, sharp, per-100 g table visible']] as const).map(([mode, title, tip]) => (
              <div key={mode} className={`card space-y-2 !p-3 ${photoMode === mode && image ? 'ring-1 ring-[var(--color-cta-bg)]' : ''}`}>
                <p className="text-sm font-semibold">{title}<span className="block text-xs font-normal text-zinc-500">{tip}</span></p>
                <div className="grid grid-cols-2 gap-2">
                  {([['Camera', Camera, 'environment'], ['Gallery', ImageUp, undefined]] as const).map(([label, Icon, captureMode]) => (
                    <label key={label} className="btn btn-ghost cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-[var(--color-cta-bg)]">
                      <Icon size={16} /> {label}
                      <input type="file" accept="image/*" capture={captureMode} className="sr-only"
                        onChange={(e) => { setPhotoMode(mode); onFile(e.target.files?.[0]); e.target.value = '' }} />
                    </label>
                  ))}
                </div>
              </div>
            ))}
            {image && (
              <>
                <img src={image} alt="Selected food or label" className="max-h-56 w-full rounded-2xl bg-card object-contain" />
                <button type="button" className="btn btn-ghost w-full !text-white" disabled={Boolean(busy)} onClick={() => void analyse(photoMode, image)}>
                  <ScanText size={16} /> Analyse {photoMode === 'image' ? 'meal' : 'label'}
                </button>
              </>
            )}
            <div aria-live="polite">
              {busy && <Busy label={busy} onCancel={cancel} />}
              {error && <p role="alert" className="rounded-xl bg-red-950/60 p-3 text-xs break-words text-red-300">{error}</p>}
            </div>
            {drafts.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-xs font-semibold tracking-[0.04em] text-zinc-400 uppercase">Review & Adjust</h3>
                {drafts.map((d) => (
                  <PortionCard key={d.key} portion={d} saved={savedKeys.includes(d.key)}
                    onChange={(p) => setDrafts((list) => list.map((x) => (x.key === d.key ? { ...p, key: d.key } : x)))}
                    onRemove={() => setDrafts((list) => list.filter((x) => x.key !== d.key))}
                    onSaveFood={savedKeys.includes(d.key) ? undefined : () => {
                      const { key, ...p } = d
                      void saveFood(p).then(() => setSavedKeys((k) => [...k, key]))
                    }} />
                ))}
                {notes && <p className="text-xs text-zinc-500">{notes}</p>}
              </section>
            )}
            <p className="text-xs text-zinc-500">Compressed photos are sent only for analysis and are not stored.</p>
          </div>
        )}

        {tab === 'manual' && (
          <div className="space-y-2.5">
            <ManualEntry onAdd={(p) => setDrafts((d) => [...d, draft(p)])} />
            {drafts.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-xs font-semibold tracking-[0.04em] text-zinc-400 uppercase">Review & Adjust</h3>
                {drafts.map((d) => (
                  <PortionCard key={d.key} portion={d} saved={savedKeys.includes(d.key)}
                    onChange={(p) => setDrafts((list) => list.map((x) => (x.key === d.key ? { ...p, key: d.key } : x)))}
                    onRemove={() => setDrafts((list) => list.filter((x) => x.key !== d.key))}
                    onSaveFood={savedKeys.includes(d.key) ? undefined : () => {
                      const { key, ...p } = d
                      void saveFood(p).then(() => setSavedKeys((k) => [...k, key]))
                    }} />
                ))}
              </section>
            )}
          </div>
        )}

        {scanning && (
          <BarcodeScannerModal onClose={() => setScanning(false)}
            onFound={(f) => { setDrafts((d) => [...d, draft(applyPer100(f.name, f.per100))]); setScanning(false) }} />
        )}
      </div>
      {lockPrompt && (
        <MealTimeLockModal
          prompt={lockPrompt.prompt}
          onAllowOnce={() => {
            const target = lockPrompt.meal
            setUnlockedMeals((prev) => (prev.includes(target) ? prev : [...prev, target]))
            setMeal(target)
            setLockPrompt(null)
          }}
          onSwitchMeal={(suggested) => {
            setLockPrompt(null)
            if (suggested) setMeal(suggested)
          }}
          onClose={() => setLockPrompt(null)}
        />
      )}
    </Sheet>
  )
}

function Busy({ label, onCancel }: { label: string; onCancel: () => void }) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => window.clearInterval(id)
  }, [])
  return (
    <div className="flex items-center gap-2 text-xs text-zinc-400">
      <LoaderCircle size={15} className="shrink-0 animate-spin" />
      <span className="min-w-0 flex-1">
        {label} <span className="tabular-nums" aria-hidden="true">{seconds}s</span>
        {seconds >= 8 && <span className="block text-[11px] text-zinc-500">Slow reply. Trying a backup if needed.</span>}
      </span>
      <button type="button" className="btn btn-ghost !min-h-8 !px-2.5 text-xs" onClick={onCancel}>Cancel</button>
    </div>
  )
}

const UNITS = ['serving', 'piece', 'g', 'ml', 'katori', 'bowl', 'plate', 'roti', 'paratha', 'scoop', 'cup', 'glass'] as const
const emptyMacros: Macros = { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 }

function ManualEntry({ onAdd }: { onAdd: (p: Portion) => void }) {
  const foods = useLiveQuery(() => db.foods.orderBy('lastUsed').reverse().toArray(), [])
  const [search, setSearch] = useState('')
  const [name, setName] = useState('')
  const [unit, setUnit] = useState<string>('serving')
  const [qty, setQty] = useState(1)
  const [grams, setGrams] = useState(0)
  const [macros, setMacros] = useState<Macros>(emptyMacros)
  const [remember, setRemember] = useState(true)
  const [form, setForm] = useState(0)
  const [undoFood, setUndoFood] = useState<Food | null>(null)
  const valid = name.trim() !== '' && qty > 0 && macros.calories >= 0

  function add() {
    const portion = fromItem({ name: name.trim(), unit, quantity: qty, gramsEstimate: grams, ...macros, confidence: 'high' })
    onAdd(portion)
    if (remember) void saveFood(portion)
    setName(''); setQty(1); setGrams(0); setMacros(emptyMacros); setForm((n) => n + 1)
  }

  const pick = ({ id, uses, lastUsed, ...portion }: Food) => {
    onAdd(portion)
    void saveFood(portion)
  }
  const shown = (foods ?? []).filter((f) => f.name.toLowerCase().includes(search.toLowerCase())).slice(0, 8)

  return (
    <div className="space-y-3">
      {(foods?.length ?? 0) > 0 && (
        <div className="space-y-2">
          <input className="field" placeholder="Search saved foods" aria-label="Search saved foods" value={search} onChange={(e) => setSearch(e.target.value)} />
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
            {shown.map((f) => (
              <li key={f.id} className="flex items-center gap-1 pr-1">
                <button type="button" className="min-h-11 min-w-0 flex-1 px-3 py-1.5 text-left hover:bg-raised/40" onClick={() => pick(f)}>
                  <span className="block truncate text-sm font-medium">{f.name}</span>
                  <span className="text-xs text-zinc-500 tabular-nums">{round(f.servings, 1)} {f.unit} · {round(totals(f).calories)} kcal</span>
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Delete saved food ${f.name}`}
                  onClick={() => {
                    setUndoFood(f)
                    void db.foods.delete(f.id)
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
          {undoFood && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-raised px-3.5 py-2 text-xs text-zinc-200">
              <span className="truncate">Removed {undoFood.name}</span>
              <div className="flex shrink-0 items-center gap-2.5">
                <button
                  type="button"
                  className="font-bold text-white underline underline-offset-2"
                  onClick={() => {
                    void db.foods.put(undoFood)
                    setUndoFood(null)
                  }}
                >
                  Undo
                </button>
                <button
                  type="button"
                  className="text-zinc-500 hover:text-zinc-300"
                  onClick={() => setUndoFood(null)}
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      <form key={form} className="card space-y-3" onSubmit={(e) => { e.preventDefault(); if (valid) add() }}>
        <Field label="Food name">
          <input className="field" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="grid grid-cols-3 gap-2">
          <Field label="Quantity"><NumberInput label="Quantity" value={qty} onChange={setQty} /></Field>
          <Field label="Unit">
            <select className="field !px-1.5" value={unit} onChange={(e) => setUnit(e.target.value)}>
              {UNITS.map((u) => <option key={u}>{u}</option>)}
            </select>
          </Field>
          <Field label="Total grams"><NumberInput label="Total grams (optional)" value={grams} onChange={setGrams} /></Field>
        </div>
        <div className="flex flex-wrap gap-1">
          {(['g', 'ml', 'piece', 'katori', 'roti', 'bowl', 'scoop'] as const).map((u) => (
            <button key={u} type="button" aria-pressed={unit === u} className={`min-h-8 rounded-full px-2.5 text-xs ${unit === u ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'bg-raised text-zinc-300'}`} onClick={() => setUnit(u)}>{u}</button>
          ))}
        </div>
        <p className="text-xs text-zinc-500">Macro check (4P + 4C + 9F): {Math.round(4 * macros.proteinG + 4 * macros.carbsG + 9 * macros.fatG)} kcal</p>
        <div className="grid grid-cols-3 gap-2">
          {([['calories', 'Calories'], ['proteinG', 'Protein g'], ['carbsG', 'Carbs g'], ['fatG', 'Fat g'], ['fiberG', 'Fiber g']] as const).map(([k, label]) => (
            <Field key={k} label={label}>
              <NumberInput label={label} value={macros[k]} onChange={(n) => setMacros((m) => ({ ...m, [k]: Math.min(10_000, Math.max(0, n)) }))} />
            </Field>
          ))}
        </div>
        <label className="flex min-h-10 items-center gap-2 text-sm text-zinc-300">
          <input type="checkbox" className="size-4 accent-zinc-200" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          Remember in saved foods
        </label>
        <button type="submit" className="btn btn-ghost w-full !text-white" disabled={!valid}>Add to review</button>
      </form>
    </div>
  )
}
