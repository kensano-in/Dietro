export const ACCENTS = ['#34d399', '#38bdf8', '#a78bfa', '#fb923c', '#f472b6'] as const

export type ThemeId = 'oled' | 'grey' | 'glass' | 'light'

export const THEMES: { id: ThemeId; label: string; hint: string }[] = [
  { id: 'oled', label: 'OLED Black', hint: 'Pure pitch black contrast' },
  { id: 'grey', label: 'Dark Grey', hint: 'Soft matte slate surfaces' },
  { id: 'glass', label: 'Liquid Glass', hint: 'Frosted translucent aurora' },
  { id: 'light', label: 'Light', hint: 'Crisp high-contrast daylight' },
]

export function getTheme(): ThemeId {
  try {
    const saved = localStorage.getItem('theme')
    if (saved === 'grey' || saved === 'glass' || saved === 'oled' || saved === 'light') return saved
  } catch {
    /* ignore storage errors */
  }
  return 'glass'
}

export function getAccent(): string {
  try {
    return localStorage.getItem('accent') ?? ACCENTS[0]
  } catch {
    return ACCENTS[0]
  }
}

export function applyTheme(themeOverride?: ThemeId, accentOverride?: string) {
  const theme = themeOverride ?? getTheme()
  const accent = accentOverride ?? getAccent()
  const html = document.documentElement
  const root = html.style

  html.dataset.theme = theme
  root.setProperty('--color-accent', accent)
  root.colorScheme = theme === 'light' ? 'light' : 'dark'

  if (theme === 'light') {
    root.setProperty('--color-card', '#ffffff')
    root.setProperty('--color-raised', '#eef2f7')
    root.setProperty('--color-line', '#dce3ed')
    document.body.style.background = '#f4f6fa'
    document.body.style.color = '#0f172a'
  } else if (theme === 'glass') {
    root.setProperty('--color-card', 'rgba(20, 26, 40, 0.56)')
    root.setProperty('--color-raised', 'rgba(255, 255, 255, 0.08)')
    root.setProperty('--color-line', 'rgba(255, 255, 255, 0.12)')
    document.body.style.background = '#050811'
    document.body.style.color = '#f4f4f5'
  } else if (theme === 'grey') {
    root.setProperty('--color-card', '#18191f')
    root.setProperty('--color-raised', '#23252d')
    root.setProperty('--color-line', '#2f323d')
    document.body.style.background = '#0f1014'
    document.body.style.color = '#f4f4f5'
  } else {
    root.setProperty('--color-card', '#111114')
    root.setProperty('--color-raised', '#1a1a1f')
    root.setProperty('--color-line', '#26262d')
    document.body.style.background = '#000'
    document.body.style.color = '#f4f4f5'
  }

  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute(
      'content',
      theme === 'light' ? '#f4f6fa' : theme === 'glass' ? '#050811' : theme === 'grey' ? '#0f1014' : '#000000',
    )
  }
}
