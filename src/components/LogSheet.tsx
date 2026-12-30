import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Camera, ImageUp, LoaderCircle, Mic, ScanBarcode, ScanText, Sparkles, Square, Trash2, Zap } from 'lucide-react'
import { MEALS, type Meal } from '../../shared/schema.ts'
import { parseFood, transcribe } from '../lib/ai.ts'
import { addEntries, db, saveFood, type AiSettings, type Food } from '../lib/db.ts'
import { compressImage, toDataUrl } from '../lib/image.ts'
import { estimateLocally } from '../lib/localFoods.ts'
import { fromItem, round, sum, totals, type Macros, type Portion } from '../lib/nutrition.ts'
import { applyPer100 } from '../lib/barcode.ts'
import { BarcodeScannerModal } from './BarcodeScannerModal.tsx'
import { mealName } from '../lib/prefs.ts'
import { MAX_DAY_KCAL, sanity } from '../lib/limits.ts'
import { FoodSearch } from './FoodSearch.tsx'
import { recordFoodPick } from '../lib/foodHabits.ts'
import { PortionCard } from './PortionCard.tsx'
import { Field, NumberInput, Segmented, Sheet } from './ui.tsx'
import { MealTimeLockModal } from './MealTimeLockModal.tsx'
import type { Profile } from '../lib/goals.ts'
import {
  buildMealTimePrompt,
  getMealTimeStatus,
  getOpenMealNow,
  isMealTimeLockEnabled,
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

  const recent = useLiveQuery(() => db.foods.orderBy('lastUsed').reverse().limit(8).toArray(), []) ?? []
  const local = text.trim() ? estimateLocally(text) : null

  function useInstant() {
    if (!local?.portions.length) return
    request.current?.abort()
    setBusy('')
    setDrafts(local.portions.map(draft))
    setNotes('Instant estimate from typical values, not AI. Adjust anything that looks off.')
    setError(local.missed.length ? `Not in the offline list: ${local.missed.join(', ')}. Add it in Manual, or retry AI.` : '')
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
            <p className="mb-2 flex justify-between text-sm tabular-nums">
              <span className="text-zinc-400">{drafts.length} item{drafts.length > 1 ? 's' : ''} · P {round(total.proteinG)}g · C {round(total.carbsG)}g · F {round(total.fatG)}g</span>
              <strong>{round(total.calories)} kcal</strong>
            </p>
          )}
          {warnings.map((w) => <p key={w.message} role="alert" className={`mb-2 text-xs ${w.block ? 'text-red-300' : 'text-carbs'}`}>{w.message}</p>)}
          <button type="button" className="btn btn-primary w-full !min-h-12" disabled={!drafts.length || saving || blocked || Boolean(busy)} onClick={() => void save()}>
            Save to {mealName(meal)}
          </button>
        </>
      }>
      <div className="space-y-3">
        <Segmented
          label="Meal"
          value={meal}
          onChange={(next) => {
            if (next === meal) return
            if (!isMealTimeLockEnabled() || unlockedMeals.includes(next)) {
              setMeal(next)
              return
            }
            const now = new Date()
            const status = getMealTimeStatus(next, date, today, now)
            if (status === 'open' || status === 'past_day') {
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
          }}
          options={MEALS.map((m) => ({ id: m, label: mealName(m) }))}
        />
        <Segmented label="Logging method" value={tab} onChange={(t) => { setTab(t); setError('') }}
          options={[{ id: 'text', label: 'AI Text' }, { id: 'photo', label: 'Photo / Label' }, { id: 'manual', label: 'Manual' }]} />

        {tab === 'text' && (
          <>
            {text && <button type="button" className="ml-auto block min-h-9 px-2 text-xs text-zinc-400 underline" onClick={() => setText('')}>Clear text</button>}
            <textarea className={`field resize-none ${drafts.length ? 'min-h-16' : 'min-h-24'}`} maxLength={2000} aria-label="Describe what you ate"
              placeholder="e.g. 2 boiled eggs, 2 roti, 1 bowl dal" value={text} onChange={(e) => setText(e.target.value)} />
            {!drafts.length && recent.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Saved foods">
                {recent.map(({ id, uses, lastUsed, ...p }) => (
                  <button key={id} type="button" className="btn btn-ghost shrink-0 text-sm" onClick={() => setDrafts((d) => [...d, draft(p)])}>+ {p.name}</button>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <button type="button" className={`btn btn-ghost ${recording ? '!border-red-500 !text-red-400' : ''}`}
                aria-label={recording ? 'Stop recording' : 'Speak your meal'} disabled={Boolean(busy)} onClick={() => void toggleVoice()}>
                {recording ? <Square size={18} /> : <Mic size={18} />}
              </button>
              <button type="button" className="btn btn-ghost" aria-label="Scan barcode" onClick={() => setScanning(true)}><ScanBarcode size={18} /></button>
              <button type="button" className="btn btn-ghost flex-1 !text-accent" disabled={!text.trim() || Boolean(busy) || recording}
                onClick={() => void analyse('text', text.trim())}>
                <Sparkles size={18} /> Analyse with AI
              </button>
            </div>
            {local && local.portions.length > 0 && !drafts.length && (
              <button type="button" className="btn btn-ghost w-full" onClick={useInstant}>
                <Zap size={18} className="text-carbs" /> Instant estimate
                <span className="font-normal text-zinc-500">
                  {local.missed.length ? `${local.portions.length} of ${local.portions.length + local.missed.length} foods` : 'offline'}
                </span>
              </button>
            )}
          </>
        )}

        {tab === 'photo' && (
          <>
            <button type="button" className="btn btn-ghost w-full" onClick={() => setScanning(true)}><ScanBarcode size={18} /> Scan barcode</button>
            {([['image', 'Snap meal plate', 'Whole plate, from above, good light'], ['label_ocr', 'Read nutrition label', 'Flat, sharp, per-100 g table visible']] as const).map(([mode, title, tip]) => (
              <div key={mode} className={`card space-y-2 !p-3 ${photoMode === mode && image ? 'ring-1 ring-accent' : ''}`}>
                <p className="font-semibold">{title}<span className="block text-xs font-normal text-zinc-500">{tip}</span></p>
                <div className="grid grid-cols-2 gap-2">
                  {([['Camera', Camera, 'environment'], ['Gallery', ImageUp, undefined]] as const).map(([label, Icon, captureMode]) => (
                    <label key={label} className="btn btn-ghost cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-accent">
                      <Icon size={18} /> {label}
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
                <button type="button" className="btn btn-ghost w-full !text-accent" disabled={Boolean(busy)} onClick={() => void analyse(photoMode, image)}>
                  <ScanText size={18} /> Analyse {photoMode === 'image' ? 'meal' : 'label'}
                </button>
              </>
            )}
            <p className="text-xs text-zinc-500">Shoot from above in good light; keep labels flat. The compressed photo is sent to the AI provider. It isn’t stored.</p>
          </>
        )}

        {tab === 'manual' && <ManualEntry onAdd={(p) => setDrafts((d) => [...d, draft(p)])} />}

        {scanning && (
          <BarcodeScannerModal onClose={() => setScanning(false)}
            onFound={(f) => { setDrafts((d) => [...d, draft(applyPer100(f.name, f.per100))]); setScanning(false) }} />
        )}

        {!text.trim() && !drafts.length && <FoodSearch meal={meal} onAdd={(p) => setDrafts((d) => [...d, draft(p)])} />}

        <div aria-live="polite">
          {busy && <Busy label={busy} onCancel={cancel} />}
          {error && <p role="alert" className="rounded-xl bg-red-950/60 p-3 text-sm break-words text-red-300">{error}</p>}
        </div>

        {drafts.length > 0 && (
          <section className="space-y-2">
            <h3 className="pt-1 text-sm font-bold text-zinc-300">Review & Adjust</h3>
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
    <div className="flex items-center gap-2 text-sm text-zinc-400">
      <LoaderCircle size={18} className="shrink-0 animate-spin" />
      <span className="min-w-0 flex-1">
        {label} <span className="tabular-nums" aria-hidden="true">{seconds}s</span>
        {seconds >= 8 && <span className="block text-xs text-zinc-500">Slow reply. Trying a backup if needed.</span>}
      </span>
      <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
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
          <ul className="space-y-1">
            {shown.map((f) => (
              <li key={f.id} className="flex items-center gap-1 rounded-2xl bg-card">
                <button type="button" className="min-h-12 min-w-0 flex-1 rounded-2xl px-3 py-1 text-left" onClick={() => pick(f)}>
                  <span className="block truncate text-sm font-semibold">{f.name}</span>
                  <span className="text-xs text-zinc-500 tabular-nums">{round(f.servings, 1)} {f.unit} · {round(totals(f).calories)} kcal</span>
                </button>
                <button type="button" className="icon-btn" aria-label={`Delete saved food ${f.name}`} onClick={() => void db.foods.delete(f.id)}><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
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
            <button key={u} type="button" aria-pressed={unit === u} className={`min-h-9 rounded-full px-3 text-xs ${unit === u ? 'bg-accent text-[#03150e]' : 'bg-raised'}`} onClick={() => setUnit(u)}>{u}</button>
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
        <label className="flex min-h-11 items-center gap-2 text-sm text-zinc-300">
          <input type="checkbox" className="size-5 accent-accent" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          Remember in saved foods
        </label>
        <button type="submit" className="btn btn-ghost w-full !text-accent" disabled={!valid}>Add to review</button>
      </form>
    </div>
  )
}
