import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { themes, readTheme, applyTheme } from '@/styles/theme'
import { Card } from '@/components/ui'
export function ThemePicker() {
  const { t } = useTranslation()
  const [selected, setSelected] = useState(
    () => themes.find((t) => t === document.documentElement.dataset.theme) ?? readTheme(),
  )
  useEffect(() => {
    function sync() {
      setSelected(readTheme())
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  return (
    <Card>
      <fieldset>
        <legend className="mb-3 text-lg font-semibold">{t('themes.title')}</legend>
        <div className="grid grid-cols-2 gap-2">
          {themes.map((theme) => (
            <label key={theme}>
              <input
                type="radio"
                className="peer sr-only"
                checked={theme === selected}
                name="theme"
                onChange={() => {
                  setSelected(theme)
                  applyTheme(theme)
                  try {
                    localStorage.setItem('loomora.theme', theme)
                  } catch {
                    /* Session-only theme when storage is blocked. */
                  }
                }}
              />
              <span className="flex min-h-touch cursor-pointer gap-2 items-center justify-center rounded-md border border-border-control px-2 text-sm font-semibold peer-checked:bg-primary peer-checked:text-white peer-focus-visible:outline">
                <span
                  aria-hidden
                  className={`size-3 shrink-0 rounded-full border border-border-control ${{ light: 'bg-[#f7f5ef]', dark: 'bg-[#101c19]', spring: 'bg-[#afd69e]', summer: 'bg-[#8ddbd7]', autumn: 'bg-[#e99a63]', winter: 'bg-[#a7c5e4]', cycle: 'bg-gradient-to-r from-accent to-primary', system: 'bg-gradient-to-r from-paper to-ink' }[theme]}`}
                />
                {t(`themes.${theme}`)}
              </span>
            </label>
          ))}
        </div>
        {selected === 'cycle' && <p className="mt-3 text-sm text-muted">{t('themes.timing')}</p>}
      </fieldset>
    </Card>
  )
}
