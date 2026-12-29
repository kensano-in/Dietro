import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useRef } from 'react'
import { dateKey } from '../lib/date.ts'
import { fromItem } from '../lib/nutrition.ts'
import { sanity } from '../lib/limits.ts'
import { askCoach, parseFood } from '../lib/ai.ts'
import { addEntries, db, saveFood } from '../lib/db.ts'
import { estimateLocally } from '../lib/localFoods.ts'
import { round, scale, sum, totals, type Portion } from '../lib/nutrition.ts'
import { suggest } from '../lib/smart.ts'

const STAPLES = '100g paneer, 1 scoop whey, 1 katori dal, 1 katori curd, 2 boiled eggs, 100g chicken breast'

export function Coach({ kcalLeft, proteinLeft }: { kcalLeft: number; proteinLeft: number }) {
  const [veg, setVeg] = useState(() => localStorage.getItem('veg') === '1')
  const saved = useLiveQuery(() => db.foods.toArray(), []) ?? []
  const eaten = useLiveQuery(async () => (await db.entries.where('date').equals(dateKey()).toArray()).map((e) => e.name).join(', ').slice(0, 400), []) ?? ''
  if (proteinLeft < 5 || kcalLeft < 50) return null
  const own = suggest(saved, kcalLeft, veg)
  const picks = own.length ? own : suggest(estimateLocally(STAPLES).portions.map((p) => ({ ...p, per: scale(p.per, p.servings), unit: `${p.servings} ${p.unit}`, servings: 1 })), kcalLeft, veg)
  return (
    <section className="card !p-3 text-sm">
      <div className="flex items-center">
        <h2 className="flex-1 font-bold">Coach · {proteinLeft}g protein left</h2>
        <button type="button" aria-pressed={veg} className={`min-h-9 rounded-full px-3 text-xs ${veg ? 'bg-accent text-black' : 'bg-raised'}`}
          onClick={() => { localStorage.setItem('veg', veg ? '0' : '1'); setVeg(!veg) }}>Veg only</button>
      </div>
      <Ask context={`Calories left today: ${kcalLeft}. Protein left: ${proteinLeft} g. ${veg ? 'Vegetarian only.' : 'Eats chicken, eggs and fish; do not push vegetarian swaps.'} Already eaten today (suggest something different): ${eaten}. Saved foods: ${saved.slice(0, 15).map((f) => f.name).join(', ').slice(0, 500)}.`} />
      <p className="mt-2 text-xs font-semibold text-zinc-400">Quick protein boosters</p>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {picks.map((f) => (
          <button key={f.name} type="button" className="min-w-32 shrink-0 rounded-2xl bg-raised p-2 text-left text-xs"
            onClick={() => window.dispatchEvent(new CustomEvent('thali:log', { detail: `${/^\d/.test(f.unit) ? f.unit : `1 ${f.unit}`} ${f.name}` }))}>
            <span className="block truncate font-semibold">{f.name}</span>
            <span className="text-zinc-500">{round(f.per.proteinG)}g protein · {round(f.per.calories)} kcal</span>
          </button>
        ))}
      </div>
    </section>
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
        {done && <p role="status" className="text-xs text-accent">{done}</p>}
      </div>
    </details>
  )
}

export function Templates({ date, meal, items }: { date: string; meal: Parameters<typeof addEntries>[1]; items: Portion[] }) {
  const [, redraw] = useState(0)
  const [list, setList] = [JSON.parse(localStorage.getItem('templates') ?? '[]') as { name: string; items: Portion[] }[],
    (t: unknown) => { localStorage.setItem('templates', JSON.stringify(t)); redraw((v) => v + 1) }]
  if (items.length) {
    return (
      <button type="button" className="min-h-10 text-xs text-zinc-400 underline" onClick={(e) => {
        const name = items.map((i) => i.name).join(', ').slice(0, 40)
        setList([{ name, items: items.map(({ name, unit, servings, gramsPerUnit, per, showGrams, confidence, custom }) => ({ name, unit, servings, gramsPerUnit, per, showGrams, confidence, custom })) }, ...list.filter((t) => t.name !== name)].slice(0, 20))
        e.currentTarget.textContent = 'Saved as template ✓'
      }}>Save as template</button>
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

function Ask({ context }: { context: string }) {
  const [q, setQ] = useState('')
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)
  const [meal, setMeal] = useState('')
  const [full, setFull] = useState(false)
  const [wanted, setWanted] = useState('')
  const [chat, setChat] = useState<{ q: string; a: string }[]>(() => { try { return JSON.parse(localStorage.getItem('coachChat') ?? '[]') as { q: string; a: string }[] } catch { return [] } })
  const [note, setNote] = useState('')
  const abort = useRef<AbortController | null>(null)
  async function logMeal() {
    setNote('Adding…')
    try {
      const ai = (await db.settings.get('main'))!.ai
      const h = new Date().getHours()
      const slot = h >= 4 && h < 11 ? 'breakfast' : h >= 11 && h < 16 ? 'lunch' : h >= 18 && h < 23 ? 'dinner' : 'snacks'
      const target = (wanted || slot) as typeof slot
      const items = (await parseFood({ mode: 'text', input: meal, mealType: slot, ai })).items.map(fromItem)
      if (!items.length || items.some((i) => sanity(i)?.block)) return setNote('Couldn’t add this safely. Log it from the + button.')
      await addEntries(dateKey(), target, items)
      setMeal(''); setNote(`Added to ${target}. Swipe left on an item to remove it.`)
    } catch {
      setNote('Couldn’t add it. Try again.')
    }
  }
  const [lang, setLang] = useState(() => localStorage.getItem('coachLang') ?? 'Auto')
  const chips = lang === 'Hinglish' ? ['Dinner mein kya khaun?', 'Sasta protein batao'] : lang === 'Hindi' ? ['रात के खाने में क्या खाऊँ?', 'सस्ता प्रोटीन बताओ'] : ['High-protein dinner?', 'Budget protein ideas']
  async function ask(question: string) {
    if (!question.trim() || busy) return
    setBusy(true); setAnswer(''); setMeal(''); setNote('')
    const control = new AbortController()
    abort.current = control
    try {
      const ai = (await db.settings.get('main'))!.ai
      const reply = await askCoach({ signal: control.signal, input: `${context}\n${lang === 'Auto' ? '' : `Reply in ${lang}. `}${wanted ? `Meal: ${wanted}. ` : ''}Question: ${question}`.slice(0, 2000), mealType: 'snacks', ai })
      setAnswer(reply.answer); setMeal(reply.meal ?? '')
      const next = [{ q: question, a: reply.answer }, ...chat].slice(0, 20)
      localStorage.setItem('coachChat', JSON.stringify(next)); setChat(next)
    } catch (e) {
      if (!control.signal.aborted) setAnswer(e instanceof Error ? e.message : 'Coach didn’t reply.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className={full ? 'fixed inset-0 z-[60] space-y-2 overflow-y-auto bg-black p-4 pb-10' : 'my-2 space-y-2'}>
      <button type="button" className="btn btn-ghost w-full" onClick={() => setFull(!full)}>{full ? '✕ Close chat' : '⤢ Expand to full chat'}</button>
      {full && <p className="text-xs text-zinc-500">{context.split(' Already')[0]}</p>}
      <div className="flex gap-1 overflow-x-auto">
        {['breakfast', 'lunch', 'dinner', 'snacks'].map((s) => (
          <button key={s} type="button" aria-pressed={wanted === s} className={`min-h-9 rounded-full px-3 text-xs ${wanted === s ? 'bg-accent text-black' : 'bg-raised'}`} onClick={() => setWanted(wanted === s ? '' : s)}>{s}</button>
        ))}
      </div>
      <div className="flex gap-1" aria-label="Coach language">
        {['Auto', 'English', 'Hinglish', 'Hindi'].map((l) => (
          <button key={l} type="button" aria-pressed={lang === l} className={`min-h-8 rounded-full px-2 text-xs ${lang === l ? 'text-accent ring-1 ring-accent' : 'text-zinc-500'}`} onClick={() => { localStorage.setItem('coachLang', l); setLang(l) }}>{l}</button>
        ))}
      </div>
      <div className="flex gap-2 overflow-x-auto">
        {chips.map((s) => (
          <button key={s} type="button" disabled={busy} className="min-h-9 shrink-0 rounded-full bg-raised px-3 text-xs" onClick={() => void ask(s)}>{s}</button>
        ))}
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void ask(q) }}>
        <input className="field" maxLength={300} aria-label="Ask the coach" placeholder={lang === 'Hinglish' ? 'Coach se poocho' : lang === 'Hindi' ? 'कोच से पूछें' : 'Ask your coach'} value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="submit" className="btn btn-primary" disabled={busy || !q.trim()}>{busy ? '…' : 'Ask'}</button>
      </form>
      {busy && <div className="h-16 animate-pulse rounded-2xl bg-raised motion-reduce:animate-none" />}
      {busy && <button type="button" className="btn btn-ghost w-full" onClick={() => abort.current?.abort()}>Cancel</button>}
      {answer && <p role="status" className="whitespace-pre-wrap rounded-2xl rounded-tl-sm bg-raised p-3">{answer}</p>}
      {meal && <button type="button" className="btn btn-primary w-full" disabled={note === 'Adding…'} onClick={() => void logMeal()}>+ Log this meal<span className="block text-xs font-normal">{meal}</span></button>}
      {meal && <button type="button" className="btn btn-ghost w-full" onClick={() => window.dispatchEvent(new CustomEvent('thali:log', { detail: meal }))}>Customize before logging</button>}
      {meal && <button type="button" className="btn btn-ghost w-full" disabled={busy} onClick={() => void ask(`Suggest a different option instead of: ${meal}`)}>Try another option</button>}
      <div className="flex gap-2 overflow-x-auto">
        {['Quick, under 10 min', 'Budget', 'Indian home food', 'High protein', 'Low carb'].map((c) => (
          <button key={c} type="button" disabled={busy} className="min-h-9 shrink-0 rounded-full border border-line px-3 text-xs" onClick={() => void ask(`Suggest a meal: ${c}.`)}>{c}</button>
        ))}
      </div>
      {note && <p role="status" className="text-xs text-zinc-400">{note}</p>}
      {chat.length > 0 && (
        <details>
          <summary className="min-h-9 text-xs text-zinc-500">Chat history ({chat.length})</summary>
          <div className="max-h-64 space-y-2 overflow-y-auto">
            {chat.map((c, n) => (
              <div key={n}><p className="ml-8 rounded-2xl bg-accent/15 p-2 text-right">{c.q}</p><p className="mr-4 mt-1 rounded-2xl bg-raised p-2">{c.a}</p></div>
            ))}
          </div>
          <button type="button" className="min-h-9 text-xs text-red-300" onClick={() => { localStorage.removeItem('coachChat'); setChat([]) }}>Clear history</button>
        </details>
      )}
    </div>
  )
}
