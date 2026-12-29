import { useSyncExternalStore } from 'react'

interface InstallEvent extends Event { prompt: () => Promise<unknown> }
let pending: InstallEvent | null = null
const listeners = new Set<() => void>()
const set = (e: InstallEvent | null) => { pending = e; listeners.forEach((l) => l()) }

// Chrome fires this once, early, so it is captured at module load.
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); set(e as InstallEvent) })
window.addEventListener('appinstalled', () => set(null))

export function useInstall(): (() => Promise<void>) | null {
  const event = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => pending)
  return event ? async () => { await event.prompt(); set(null) } : null
}
