import { lazy, Suspense, useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { BarChart3, Check, Dumbbell, HeartPulse, House, Sparkles } from 'lucide-react'
import type { Meal } from '../shared/schema.ts'
import { db, migrateLegacyStepLogs, replaceDaySteps, saveGoals, type Entry } from './lib/db.ts'
import { APP_NAME, formatCount } from './lib/app.ts'
import { APP_LOG_EVENT } from './lib/storageKeys.ts'
import { recordConnectedAppSync, SOURCE_META, type ConnectedAppId } from './lib/activity.ts'
import { parseSyncUrl, type SyncUrlPayload } from './lib/activityImport.ts'
import { useToday } from './lib/useToday.ts'
import { mealName } from './lib/prefs.ts'
import {
  buildMealTimePrompt,
  getMealTimeStatus,
  getOpenMealNow,
  isMealTimeLockEnabled,
  type MealTimePrompt,
} from './lib/mealTime.ts'
import { EditSheet } from './components/EditSheet.tsx'
import { MealTimeLockModal } from './components/MealTimeLockModal.tsx'
const loadLogSheet = () => import('./components/LogSheet.tsx').then(m => ({ default: m.LogSheet }))
const loadOnboarding = () => import('./screens/Onboarding.tsx').then(m => ({ default: m.Onboarding }))
const loadTrackers = () => import('./components/Trackers.tsx').then(m => ({ default: m.Trackers }))
const loadInsights = () => import('./screens/Insights.tsx').then(m => ({ default: m.Insights }))
const loadSettings = () => import('./screens/SettingsScreen.tsx').then(m => ({ default: m.SettingsScreen }))
const loadWorkout = () => import('./screens/Workout.tsx').then(m => ({ default: m.Workout }))

const LogSheet = lazy(loadLogSheet)
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
const Onboarding = lazy(loadOnboarding)
import type { HealthTab } from './components/Trackers.tsx'
const Trackers = lazy(loadTrackers)
const Insights = lazy(loadInsights)
const SettingsScreen = lazy(loadSettings)
const Workout = lazy(loadWorkout)
import { Today } from './screens/Today.tsx'

type Screen = 'today' | 'workout' | 'insights' | 'settings' | 'trackers'
type Overlay = { type: 'log'; meal: Meal; unlocked?: boolean } | { type: 'edit'; entry: Entry } | null

function mealForNow(): Meal {
  return getOpenMealNow() ?? 'dinner'
}

export function App() {
  const settings = useLiveQuery(async () => (await db.settings.get('main')) ?? null, [])
  const today = useToday()
  const [picked, setPicked] = useState<string | null>(null) // null follows "today"
  const [screen, setScreen] = useState<Screen>('today')
  const [healthTab, setHealthTab] = useState<HealthTab>('steps')
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [userKey, setUserKey] = useState('') // BYOK: React memory only
  const [text, setText] = useState('') // survives closing the sheet
  const [toast, setToast] = useState('')
  const [pendingLock, setPendingLock] = useState<{
    prompt: MealTimePrompt
    onAllow: () => void
  } | null>(null)
  const [pendingSync, setPendingSync] = useState<SyncUrlPayload | null>(() => parseSyncUrl(window.location.search))
  const date = picked ?? today

  useEffect(() => {
    void migrateLegacyStepLogs()
    if (
      window.location.search.includes('syncSteps=') ||
      window.location.search.includes('sync_source=') ||
      window.location.search.includes('steps=')
    ) {
      const clean = new URL(window.location.href)
      for (const k of ['syncSteps', 'sync_source', 'steps', 'date', 'source', 'distanceKm', 'calories']) clean.searchParams.delete(k)
      history.replaceState(history.state, '', clean.pathname + clean.search + clean.hash)
    }
    // Warm up lazy screen chunks when the browser is idle so tab switches feel instant.
    const preload = () => {
      void loadLogSheet()
      void loadWorkout()
      void loadInsights()
      void loadTrackers()
      void loadSettings()
    }
    const win = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }
    if (win.requestIdleCallback) {
      const id = win.requestIdleCallback(preload, { timeout: 1500 })
      return () => win.cancelIdleCallback?.(id)
    }
    const tid = window.setTimeout(preload, 700)
    return () => window.clearTimeout(tid)
  }, [])

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(''), 2500)
    return () => window.clearTimeout(id)
  }, [toast])

  // Detect sandboxed iframes where history.back() may be ignored or navigate the host frame.
  const isInIframe = (() => {
    try { return window.self !== window.top } catch { return true }
  })()

  // Sheets own one history entry in top-level browsing contexts, so hardware Back closes them.
  useEffect(() => {
    if (!isInIframe && history.state) history.replaceState(null, '')
    const onPop = () => {
      setOverlay(null)
      setScreen((history.state?.screen as Screen | undefined) ?? 'today')
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [isInIframe])
  const openRaw = (next: NonNullable<Overlay>) => {
    if (!isInIframe && !history.state?.sheet) {
      history.pushState({ ...history.state, sheet: true }, '')
    }
    setOverlay(next)
  }
  const open = (next: NonNullable<Overlay>) => {
    if (next.type === 'log' && settings?.profile) {
      const targetDate = screen === 'today' ? date : today
      if (isMealTimeLockEnabled()) {
        const now = new Date()
        const status = getMealTimeStatus(next.meal, targetDate, today, now)
        if (status !== 'open' && status !== 'past_day') {
          const suggested = getOpenMealNow(now)
          setPendingLock({
            prompt: buildMealTimePrompt(
              next.meal,
              status,
              mealName(next.meal),
              suggested ? mealName(suggested) : null,
              suggested,
              settings.profile,
              now,
            ),
            onAllow: () => openRaw({ type: 'log', meal: next.meal, unlocked: true }),
          })
          return
        }
      }
    }
    openRaw(next)
  }
  const requestMealAction = (meal: Meal, targetDate: string, action: () => void) => {
    if (!settings?.profile || !isMealTimeLockEnabled()) {
      action()
      return
    }
    const now = new Date()
    const status = getMealTimeStatus(meal, targetDate, today, now)
    if (status === 'open' || status === 'past_day') {
      action()
      return
    }
    const suggested = getOpenMealNow(now)
    setPendingLock({
      prompt: buildMealTimePrompt(
        meal,
        status,
        mealName(meal),
        suggested ? mealName(suggested) : null,
        suggested,
        settings.profile,
        now,
      ),
      onAllow: action,
    })
  }
  const close = () => {
    setOverlay(null)
    if (!isInIframe && history.state?.sheet) history.back()
  }
  const go = (s: Screen) => {
    window.scrollTo(0, 0)
    if (s === screen) return
    if (isInIframe) {
      setScreen(s)
      return
    }
    if (s === 'today') {
      if (history.state?.screen) history.back()
      else setScreen(s)
      return
    }
    if (history.state?.screen) history.replaceState({ screen: s }, '')
    else history.pushState({ screen: s }, '')
    setScreen(s)
  }
  const openHealth = (tab: HealthTab) => {
    setHealthTab(tab)
    go('trackers')
  }

  // "Customize" on a coach suggestion opens the log sheet with those foods typed in.
  useEffect(() => {
    const onLog = (e: Event) => {
      setText((e as CustomEvent<string>).detail)
      const meal = mealForNow()
      if (settings?.profile && isMealTimeLockEnabled()) {
        const now = new Date()
        const status = getMealTimeStatus(meal, today, today, now)
        if (status !== 'open' && status !== 'past_day') {
          const suggested = getOpenMealNow(now)
          setPendingLock({
            prompt: buildMealTimePrompt(
              meal,
              status,
              mealName(meal),
              suggested ? mealName(suggested) : null,
              suggested,
              settings.profile,
              now,
            ),
            onAllow: () => {
              if (!isInIframe && !history.state?.sheet) {
                history.pushState({ ...history.state, sheet: true }, '')
              }
              setOverlay({ type: 'log', meal, unlocked: true })
            },
          })
          return
        }
      }
      if (!isInIframe && !history.state?.sheet) {
        history.pushState({ ...history.state, sheet: true }, '')
      }
      setOverlay({ type: 'log', meal })
    }
    window.addEventListener(APP_LOG_EVENT, onLog)
    return () => window.removeEventListener(APP_LOG_EVENT, onLog)
  }, [isInIframe, settings, today])

  useEffect(() => {
    const id = window.setInterval(() => {
      if (!('Notification' in window) || Notification.permission !== 'granted') return
      const now = new Date().toTimeString().slice(0, 5)
      try {
        for (const [name, r] of Object.entries(JSON.parse(localStorage.getItem('reminders') ?? '{}') as Record<string, { time: string; on: boolean }>)) {
          if (r.on && r.time === now) void navigator.serviceWorker?.ready.then((sw) => sw.showNotification(APP_NAME, { body: name, tag: name }))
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

  const nav = (id: Screen, label: string, Icon: typeof House) => {
    const active = screen === id
    return (
      <button
        type="button"
        aria-current={active ? 'page' : undefined}
        onClick={() => go(id)}
        className={`icon-spring relative flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-semibold transition-colors ${
          active ? 'text-accent' : 'text-zinc-400 hover:text-zinc-200'
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute top-1 h-0.5 rounded-full bg-accent transition-[width,opacity] duration-200 ${
            active ? 'w-5 opacity-100' : 'w-0 opacity-0'
          }`}
        />
        <span
          className={`grid size-8 place-items-center rounded-xl transition-transform duration-150 ${
            active ? 'bg-accent/14 -translate-y-0.5 scale-105' : ''
          }`}
        >
          <Icon size={20} strokeWidth={active ? 2.25 : 1.75} />
        </span>
        <span className={`leading-none ${active ? 'font-semibold' : 'font-medium'}`}>{label}</span>
      </button>
    )
  }

  return (
    <>
      <div className="ambient-canvas" aria-hidden="true">
        <div className="ambient-orb ambient-orb-1" />
        <div className="ambient-orb ambient-orb-2" />
        <div className="ambient-orb ambient-orb-3" />
      </div>

      <Suspense fallback={<p className="py-10 text-center text-zinc-500">Loading…</p>}>
      <main inert={overlay !== null} className="mx-auto max-w-md px-4 pt-[max(0.6rem,env(safe-area-inset-top))] pb-[calc(8rem+env(safe-area-inset-bottom))]">
        <div key={screen} className="screen-enter">
        {screen === 'today' && (
          <Today date={date} today={today} targets={settings.targets} profile={settings.profile}
            onDate={(d) => setPicked(d >= today ? null : d)}
            onLog={(meal) => open({ type: 'log', meal })}
            onGuardMeal={(meal, action) => requestMealAction(meal, date, action)}
            onEdit={(entry) => open({ type: 'edit', entry })}
            onSettings={() => go('settings')}
            onActivity={(tab = 'steps') => openHealth(tab)} />
        )}
        {screen === 'workout' && <Workout profile={settings.profile} />}
        {screen === 'insights' && <Insights today={today} targets={settings.targets} profile={settings.profile} onDay={(d) => { setPicked(d >= today ? null : d); go('today') }} onSettings={() => go('settings')} />}
        {screen === 'trackers' && <Trackers key={healthTab} profile={settings.profile} initialTab={healthTab} />}
        {screen === 'settings' && <SettingsScreen settings={settings} userKey={userKey} onUserKey={setUserKey} onBack={() => go('today')} />}
        </div>
      </main>
      </Suspense>

      <nav aria-label="Main" hidden={screen === 'settings'} inert={overlay !== null}
        className="fixed inset-x-4 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-[calc(28rem-2rem)] rounded-[1.6rem] border border-line bg-card/90 shadow-[0_8px_26px_rgba(0,0,0,0.45)]">
        <div className="grid grid-cols-5 items-center px-1.5 py-1">
          {nav('today', 'Today', House)}
          {nav('workout', 'Workout', Dumbbell)}
          <div className="flex justify-center">
            <button type="button" aria-label="Log food with AI"
              className="fab-halo icon-spring -mt-6 grid size-13 place-items-center rounded-full bg-accent text-[#03150e] shadow-[0_8px_22px_color-mix(in_srgb,var(--color-accent)_34%,transparent)] ring-4 ring-card active:scale-90"
              onClick={() => open({ type: 'log', meal: mealForNow() })}>
              <Sparkles size={21} strokeWidth={2.2} />
            </button>
          </div>
          {nav('insights', 'Insights', BarChart3)}
          {nav('trackers', 'Health', HeartPulse)}
        </div>
      </nav>

      {pendingSync && (
        <div role="alertdialog" aria-label="Confirm step sync" className="fixed inset-x-3 bottom-24 z-50 mx-auto max-w-md space-y-2 rounded-2xl border border-accent bg-card p-4 shadow-2xl">
          <p className="text-sm font-bold">
            Sync {formatCount(pendingSync.steps)} steps?
          </p>
          <p className="text-xs text-zinc-400">
            Source: {SOURCE_META[pendingSync.source].label} · Date: {pendingSync.date}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => setPendingSync(null)}>Cancel</button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                const payload = pendingSync
                setPendingSync(null)
                void replaceDaySteps(payload.date, payload.steps, payload.source, {
                  distanceKm: payload.distanceKm,
                  calories: payload.calories,
                  note: `Synced via ${SOURCE_META[payload.source].label}`,
                }).then(() => {
                  const appId: ConnectedAppId = payload.source === 'apple_health' || payload.source === 'google_fit' || payload.source === 'health_connect'
                    ? payload.source
                    : 'csv'
                  recordConnectedAppSync(appId, { importedDays: 1, totalSteps: payload.steps, mode: 'shortcut' })
                  setToast(`Synced ${formatCount(payload.steps)} steps`)
                })
              }}
            >
              Save steps
            </button>
          </div>
        </div>
      )}

      {toast && (
        <p role="status" className="toast-in fixed inset-x-0 bottom-26 z-40 mx-auto flex w-fit items-center gap-1.5 rounded-full border border-line bg-zinc-100 px-4 py-2 text-sm font-semibold text-black shadow-xl">
          <Check size={15} strokeWidth={3} className="text-emerald-600" /> {toast}
        </p>
      )}

      <Suspense fallback={null}>
      <ErrorBoundary onClose={close}>
      {overlay?.type === 'log' && (
        <LogSheet
          date={screen === 'today' ? date : today}
          today={today}
          profile={settings.profile}
          initialMeal={overlay.meal}
          initiallyUnlocked={overlay.unlocked ? overlay.meal : undefined}
          ai={settings.ai}
          userKey={userKey}
          text={text}
          onText={setText}
          onClose={close}
          onSaved={(meal) => { setText(''); setToast(`Saved to ${meal}`) }}
        />
      )}
      {overlay?.type === 'edit' && <EditSheet entry={overlay.entry} onClose={close} />}
      </ErrorBoundary>
      </Suspense>

      {pendingLock && (
        <MealTimeLockModal
          prompt={pendingLock.prompt}
          onAllowOnce={() => {
            const allow = pendingLock.onAllow
            setPendingLock(null)
            allow()
          }}
          onSwitchMeal={(suggested) => {
            setPendingLock(null)
            if (suggested) openRaw({ type: 'log', meal: suggested })
          }}
          onClose={() => setPendingLock(null)}
        />
      )}
    </>
  )
}
