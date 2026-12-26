import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { pressSmAny } from '@/components/ui'
import { GuideIcon } from '@/components/ui/icons'
import { SavePlanSheet } from '@/features/auth/SavePlanSheet'
import { FeedbackSheet } from '@/features/profile/FeedbackSheet'
import { SettingsRow } from '@/features/profile/SettingsList'
import { cn } from '@/lib/cn'
import type { HelperMode } from './AssistantPanel'

const AssistantPanel = lazy(() =>
  import('./AssistantPanel').then((m) => ({ default: m.AssistantPanel })),
)
type Panel = 'assistant' | 'feedback' | 'savePlan' | null

interface AskLoomoraProps {
  /** `button` in the top bar, `row` in a Profile settings list. */
  variant: 'button' | 'row'
}

/** Opens Ask Loomora, and from it the feedback form or the guest sign-up flow. */
export function AskLoomora({ variant }: AskLoomoraProps) {
  const { t } = useTranslation()
  const [panel, setPanel] = useState<Panel>(null)
  // Mount the panels on first use, not on every screen load.
  const [used, setUsed] = useState(false)
  // The guide opens first: it always works, even offline or as a guest.
  const [mode, setMode] = useState<HelperMode>('guide')
  const open = () => {
    setUsed(true)
    setPanel('assistant')
  }
  const close = () => setPanel(null)

  return (
    <>
      {variant === 'row' ? (
        <SettingsRow
          Icon={GuideIcon}
          label={t('assistant.title')}
          description={t('assistant.rowHint')}
          onClick={open}
        />
      ) : (
        <button
          type="button"
          aria-label={t('assistant.open')}
          aria-haspopup="dialog"
          onClick={open}
          className={cn(
            'flex size-11 shrink-0 items-center justify-center gap-2 rounded-full border-control border-primary/25 bg-primary-soft text-primary hover:border-primary/50 sm:w-auto sm:pl-3 sm:pr-4',
            pressSmAny,
          )}
        >
          <GuideIcon className="size-[22px]" />
          <span aria-hidden="true" className="hidden text-sm font-bold sm:inline">
            {t('assistant.launcher')}
          </span>
        </button>
      )}
      {used && (
        <Suspense fallback={null}>
          <AssistantPanel
            open={panel === 'assistant'}
            mode={mode}
            onModeChange={setMode}
            onClose={close}
            onOpenFeedback={() => setPanel('feedback')}
            onCreateAccount={() => setPanel('savePlan')}
          />
          <FeedbackSheet open={panel === 'feedback'} onClose={close} />
          <SavePlanSheet open={panel === 'savePlan'} onClose={close} />
        </Suspense>
      )}
    </>
  )
}
