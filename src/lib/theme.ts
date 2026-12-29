export const ACCENTS = ['#34d399', '#38bdf8', '#a78bfa', '#fb923c', '#f472b6']
export function applyTheme() {
  const root = document.documentElement.style
  root.setProperty('--color-accent', localStorage.getItem('accent') ?? ACCENTS[0]!)
  const grey = localStorage.getItem('theme') === 'grey'
  root.setProperty('--color-card', grey ? '#1c1c21' : '#111114')
  root.setProperty('--color-raised', grey ? '#292930' : '#1a1a1f')
  document.body.style.background = grey ? '#101013' : '#000'
}
