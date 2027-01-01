export const ACCENTS = ['#f4f4f5', '#7fa8d4', '#c8a97e', '#7fb09c', '#c98e86'] as const

export const ACCENT_META: Record<string, string> = {
  '#f4f4f5': 'Platinum',
  '#7fa8d4': 'Slate',
  '#c8a97e': 'Sandstone',
  '#7fb09c': 'Sage',
  '#c98e86': 'Clay',
}

export type ThemeId = 'oled' | 'grey' | 'glass' | 'light'

export const THEMES: { id: ThemeId; label: string; hint: string }[] = [
  { id: 'oled', label: 'Obsidian', hint: 'Matte black high contrast' },
  { id: 'grey', label: 'Graphite', hint: 'Soft architectural slate' },
  { id: 'glass', label: 'Smoked Glass', hint: 'Subtle mineral translucency' },
  { id: 'light', label: 'Daylight', hint: 'Crisp editorial off-white' },
]

function relativeLuminance(hex: string): number {
  const raw = hex.replace('#', '')
  if (raw.length !== 6) return 0.5
  const toLinear = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  const r = toLinear(parseInt(raw.slice(0, 2), 16))
  const g = toLinear(parseInt(raw.slice(2, 4), 16))
  const b = toLinear(parseInt(raw.slice(4, 6), 16))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function migrateLegacyThemeDefaults() {
  try {
    if (localStorage.getItem('theme_v2_migrated') === '1') return
    const savedAccent = localStorage.getItem('accent')
    if (!savedAccent || savedAccent.toLowerCase() === '#34d399') {
      localStorage.setItem('accent', ACCENTS[0])
    }
    const savedTheme = localStorage.getItem('theme')
    if (!savedTheme) {
      localStorage.setItem('theme', 'oled')
    }
    localStorage.setItem('theme_v2_migrated', '1')
  } catch {
    /* ignore storage errors */
  }
}

export function getTheme(): ThemeId {
  migrateLegacyThemeDefaults()
  try {
    const saved = localStorage.getItem('theme')
    if (saved === 'grey' || saved === 'glass' || saved === 'oled' || saved === 'light') return saved
  } catch {
    /* ignore storage errors */
  }
  return 'oled'
}

export function getAccent(): string {
  migrateLegacyThemeDefaults()
  try {
    const saved = localStorage.getItem('accent')
    if (saved && /^#[0-9a-f]{6}$/i.test(saved)) return saved
    return ACCENTS[0]
  } catch {
    return ACCENTS[0]
  }
}

export function resolveAccentForTheme(theme: ThemeId, accent: string): string {
  // Prevent white-on-white when Platinum monochrome accent is used in Daylight mode.
  if (theme === 'light' && accent.toLowerCase() === '#f4f4f5') {
    return '#18181b'
  }
  return accent
}

export function applyTheme(themeOverride?: ThemeId, accentOverride?: string) {
  const theme = themeOverride ?? getTheme()
  const rawAccent = accentOverride ?? getAccent()
  const effectiveAccent = resolveAccentForTheme(theme, rawAccent)
  const accentInk = relativeLuminance(effectiveAccent) > 0.42 ? '#09090b' : '#ffffff'
  const html = document.documentElement
  const root = html.style

  html.dataset.theme = theme
  root.setProperty('--color-accent', effectiveAccent)
  root.setProperty('--color-accent-ink', accentInk)
  root.colorScheme = theme === 'light' ? 'light' : 'dark'

  if (theme === 'light') {
    root.setProperty('--color-canvas', '#f5f5f7')
    root.setProperty('--color-card', '#ffffff')
    root.setProperty('--color-raised', '#ececef')
    root.setProperty('--color-line', 'rgba(9, 9, 11, 0.09)')
    root.setProperty('--color-cta-bg', '#09090b')
    root.setProperty('--color-cta-fg', '#ffffff')
    document.body.style.background = '#f5f5f7'
    document.body.style.color = '#09090b'
  } else if (theme === 'glass') {
    root.setProperty('--color-canvas', '#080b10')
    root.setProperty('--color-card', 'rgba(18, 21, 28, 0.78)')
    root.setProperty('--color-raised', 'rgba(255, 255, 255, 0.065)')
    root.setProperty('--color-line', 'rgba(255, 255, 255, 0.09)')
    root.setProperty('--color-cta-bg', '#f4f4f5')
    root.setProperty('--color-cta-fg', '#09090b')
    document.body.style.background = '#080b10'
    document.body.style.color = '#f4f4f5'
  } else if (theme === 'grey') {
    root.setProperty('--color-canvas', '#0e0f12')
    root.setProperty('--color-card', '#16171b')
    root.setProperty('--color-raised', '#1f2127')
    root.setProperty('--color-line', '#2a2d35')
    root.setProperty('--color-cta-bg', '#f4f4f5')
    root.setProperty('--color-cta-fg', '#09090b')
    document.body.style.background = '#0e0f12'
    document.body.style.color = '#f4f4f5'
  } else {
    root.setProperty('--color-canvas', '#08080a')
    root.setProperty('--color-card', '#111114')
    root.setProperty('--color-raised', '#19191d')
    root.setProperty('--color-line', '#25252b')
    root.setProperty('--color-cta-bg', '#f4f4f5')
    root.setProperty('--color-cta-fg', '#09090b')
    document.body.style.background = '#08080a'
    document.body.style.color = '#f4f4f5'
  }

  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute(
      'content',
      theme === 'light' ? '#f5f5f7' : theme === 'glass' ? '#080b10' : theme === 'grey' ? '#0e0f12' : '#08080a',
    )
  }
}
