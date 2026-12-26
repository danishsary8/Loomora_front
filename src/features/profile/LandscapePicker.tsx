import { useTranslation } from 'react-i18next'
import { chooseScene, scenes, useScene } from '@/components/ui/landscape'
import { Card } from '@/components/ui'
import { Hills } from '@/components/ui/Hills'

export function LandscapePicker() {
  const { t } = useTranslation()
  const selected = useScene()
  return (
    <Card>
      <fieldset className="min-w-0">
        <legend className="text-lg font-semibold tracking-tight">{t('landscape.title')}</legend>
        <p className="mb-3 mt-1 text-sm text-muted">{t('landscape.hint')}</p>
        <div className="flex flex-wrap gap-2">
          {scenes.map((scene) => (
            <label key={scene} className="relative flex-1 basis-14 cursor-pointer">
              <input
                type="radio"
                name="landscape"
                value={scene}
                checked={selected === scene}
                onChange={() => chooseScene(scene)}
                className="peer sr-only"
              />
              <span className="flex min-h-touch flex-col items-center overflow-hidden rounded-md border border-border-control bg-paper pb-2 text-xs font-semibold peer-checked:border-primary peer-checked:bg-primary peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary">
                <Hills scene={scene} className="mb-1 h-9 bg-primary-soft" />
                {t(`landscape.${scene}`)}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </Card>
  )
}
