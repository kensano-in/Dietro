import { lazy, Suspense, useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { BarChart3, HeartPulse, House, Sparkles } from 'lucide-react'
import type { Meal } from '../shared/schema.ts'
import { db, saveGoals, type Entry } from './lib/db.ts'
import { useToday } from './lib/useToday.ts'
import { EditSheet } from './components/EditSheet.tsx'
const LogSheet = lazy(() => import('./components/LogSheet.tsx').then(m => ({ default: m.LogSheet })))
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
const Onboarding = lazy(() => import('./screens/Onboarding.tsx').then(m => ({ default: m.Onboarding })))
const Trackers = lazy(() => import('./components/Trackers.tsx').then(m => ({ default: m.Trackers })))
const Insights = lazy(() => import('./screens/Insights.tsx').then(m => ({ default: m.Insights })))
const SettingsScreen = lazy(() => import('./screens/SettingsScreen.tsx').then(m => ({ default: m.SettingsScreen })))
import { Today } from './screens/Today.tsx'

type Screen = 'today' | 'insights' | 'settings' | 'trackers'
type Overlay = { type: 'log'; meal: Meal } | { type: 'edit'; entry: Entry } | null

function mealForNow(): Meal {
  const h = new Date().getHours()
  if (h >= 4 && h < 11) return 'breakfast'
  if (h >= 11 && h < 16) return 'lunch'
  if (h >= 18 && h < 23) return 'dinner'
  return 'snacks'
}

export function App() {
  const settings = useLiveQuery(async () => (await db.settings.get('main')) ?? null, [])
  const today = useToday()
  const [picked, setPicked] = useState<string | null>(null) // null follows "today"
  const [screen, setScreen] = useState<Screen>('today')
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [userKey, setUserKey] = useState('') // BYOK: React memory only
  const [text, setText] = useState('') // survives closing the sheet
  const [toast, setToast] = useState('')
  const date = picked ?? today

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(''), 2500)
    return () => window.clearTimeout(id)
  }, [toast])

  // Sheets own one history entry, so the hardware Back button closes them.
  useEffect(() => {
    if (history.state) history.replaceState(null, '')
    const onPop = () => {
      setOverlay(null)
      setScreen((history.state?.screen as Screen | undefined) ?? 'today')
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  const open = (next: NonNullable<Overlay>) => {
    history.pushState({ ...history.state, sheet: true }, '')
    setOverlay(next)
  }
  const close = () => { if (history.state?.sheet) history.back(); else setOverlay(null) }
  const go = (s: Screen) => {
    window.scrollTo(0, 0)
    if (s === screen) return
    if (s === 'today') {
      if (history.state?.screen) history.back()
      else setScreen(s)
      return
    }
    if (history.state?.screen) history.replaceState({ screen: s }, '')
    else history.pushState({ screen: s }, '')
    setScreen(s)
  }

  // "Customize" on a coach suggestion opens the log sheet with those foods typed in.
  useEffect(() => {
    const onLog = (e: Event) => { setText((e as CustomEvent<string>).detail); history.pushState({ ...history.state, sheet: true }, ''); setOverlay({ type: 'log', meal: mealForNow() }) }
    window.addEventListener('thali:log', onLog)
    return () => window.removeEventListener('thali:log', onLog)
  }, [])

  useEffect(() => {
    const id = window.setInterval(() => {
      if (!('Notification' in window) || Notification.permission !== 'granted') return
      const now = new Date().toTimeString().slice(0, 5)
      try {
        for (const [name, r] of Object.entries(JSON.parse(localStorage.getItem('reminders') ?? '{}') as Record<string, { time: string; on: boolean }>)) {
          if (r.on && r.time === now) void navigator.serviceWorker?.ready.then((sw) => sw.showNotification('Thali', { body: name, tag: name }))
        }
      } catch { /* unreadable saved reminders */ }
    }, 60_000)
    return () => window.clearInterval(id)
  }, [])

  if (settings === undefined) return <p className="grid h-dvh place-content-center text-zinc-500">Loading…</p>

  if (settings === null) {
    return <Suspense fallback={<p className="grid h-dvh place-content-center text-zinc-500">Loading…</p>}><Onboarding onSave={async (p, t) => {
      await saveGoals(p, t)
      void navigator.storage?.persist?.()
    }} /></Suspense>
  }

  const nav = (id: Screen, label: string, Icon: typeof House) => (
    <button type="button" aria-current={screen === id ? 'page' : undefined} onClick={() => go(id)}
      className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-medium ${screen === id ? 'text-accent' : 'text-zinc-500'}`}>
      <Icon size={22} />{label}
    </button>
  )

  return (
    <>
      <Suspense fallback={<p className="py-10 text-center text-zinc-500">Loading…</p>}>
      <main inert={overlay !== null} className="mx-auto max-w-md px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-28">
        {screen === 'today' && (
          <Today date={date} today={today} targets={settings.targets}
            onDate={(d) => setPicked(d >= today ? null : d)}
            onLog={(meal) => open({ type: 'log', meal })}
            onEdit={(entry) => open({ type: 'edit', entry })}
            onSettings={() => go('settings')} />
        )}
        {screen === 'insights' && <Insights today={today} targets={settings.targets} profile={settings.profile} onDay={(d) => { setPicked(d >= today ? null : d); go('today') }} onSettings={() => go('settings')} />}
        {screen === 'trackers' && <Trackers />}
        {screen === 'settings' && <SettingsScreen settings={settings} userKey={userKey} onUserKey={setUserKey} onBack={() => go('today')} />}
      </main>
      </Suspense>

      <nav aria-label="Main" hidden={screen === 'settings'} inert={overlay !== null}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-black pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-md grid-cols-4 items-center px-2 py-1">
          {nav('today', 'Today', House)}
          <button type="button" aria-label="Log food with AI"
            className="mx-auto -mt-6 grid size-16 place-items-center rounded-full bg-accent text-black shadow-lg ring-4 shadow-accent/20 ring-black active:scale-95"
            onClick={() => open({ type: 'log', meal: mealForNow() })}>
            <Sparkles size={28} />
          </button>
          {nav('insights', 'Insights', BarChart3)}
          {nav('trackers', 'Health', HeartPulse)}
        </div>
      </nav>

      {toast && (
        <p role="status" className="fixed inset-x-0 bottom-24 z-40 mx-auto w-fit rounded-full bg-zinc-100 px-4 py-2 text-sm font-semibold text-black">
          ✓ {toast}
        </p>
      )}

      <Suspense fallback={null}>
      <ErrorBoundary onClose={close}>
      {overlay?.type === 'log' && (
        <LogSheet date={screen === 'today' ? date : today} initialMeal={overlay.meal} ai={settings.ai} userKey={userKey}
          text={text} onText={setText} onClose={close}
          onSaved={(meal) => { setText(''); setToast(`Saved to ${meal}`) }} />
      )}
      {overlay?.type === 'edit' && <EditSheet entry={overlay.entry} onClose={close} />}
      </ErrorBoundary>
      </Suspense>
    </>
  )
}
