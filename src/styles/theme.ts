export const themes = ['light', 'dark', 'system', 'autumn'] as const
type Theme = (typeof themes)[number]
export function readTheme(): Theme {
  try {
    return themes.find((t) => t === localStorage.getItem('loomora.theme')) ?? 'light'
  } catch {
    return 'light'
  }
}
export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document.documentElement.dataset.palette =
    theme === 'system'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : theme
}
