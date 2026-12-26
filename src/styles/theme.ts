export const themes = [
  'light',
  'dark',
  'system',
  'cycle',
  'spring',
  'summer',
  'autumn',
  'winter',
] as const
type Theme = (typeof themes)[number]
const key = 'loomora.theme'
export function readTheme(): Theme {
  try {
    return themes.find((t) => t === localStorage.getItem(key)) ?? 'light'
  } catch {
    return 'light'
  }
}
export function palette(theme: Theme, hour: number, dark: boolean) {
  if (theme === 'cycle') return hour < 7 || hour >= 19 ? 'dark' : 'light'
  return theme === 'system' ? (dark ? 'dark' : 'light') : theme
}
export function applyTheme(theme: Theme) {
  const root = document.documentElement
  root.dataset.theme = theme
  root.dataset.palette = palette(
    theme,
    new Date().getHours(),
    window.matchMedia('(prefers-color-scheme: dark)').matches,
  )
}
export function watchTheme() {
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  function refresh() {
    const current = themes.find((t) => t === document.documentElement.dataset.theme)
    applyTheme(current ?? readTheme())
  }
  refresh()
  media.addEventListener('change', refresh)
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) applyTheme(readTheme())
  })
  document.addEventListener('visibilitychange', refresh)
  window.setInterval(() => {
    if (document.documentElement.dataset.theme === 'cycle') refresh()
  }, 60000)
}
