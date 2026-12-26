import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { themes, readTheme, applyTheme } from '@/styles/theme'
import { Card } from '@/components/ui'
export function ThemePicker() {
  const { t } = useTranslation()
  const [selected, setSelected] = useState(readTheme)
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
              <span className="flex min-h-touch cursor-pointer items-center justify-center rounded-md border border-border-control px-2 text-sm font-semibold peer-checked:bg-primary peer-checked:text-white peer-focus-visible:outline">
                {t(`themes.${theme}`)}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </Card>
  )
}
