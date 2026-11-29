import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { iconActionClass } from '@/components/ui'
import { SparkleIcon } from '@/components/ui/icons'
import { SavePlanSheet } from '@/features/auth/SavePlanSheet'
import { FeedbackSheet } from '@/features/profile/FeedbackSheet'
import { SettingsRow } from '@/features/profile/SettingsList'
import { AssistantSheet } from './AssistantSheet'

type Panel = 'assistant' | 'feedback' | 'savePlan' | null

interface AskLoomoraProps {
  /** `icon` in a page header, `row` in a Profile settings list. */
  variant: 'icon' | 'row'
}

/** Opens Ask Loomora, and from it the feedback form or the guest sign-up flow. */
export function AskLoomora({ variant }: AskLoomoraProps) {
  const { t } = useTranslation()
  const [panel, setPanel] = useState<Panel>(null)
  const open = () => setPanel('assistant')
  const close = () => setPanel(null)

  return (
    <>
      {variant === 'row' ? (
        <SettingsRow
          Icon={SparkleIcon}
          label={t('assistant.title')}
          description={t('assistant.rowHint')}
          onClick={open}
        />
      ) : (
        <button
          type="button"
          aria-label={t('assistant.open')}
          onClick={open}
          className={`${iconActionClass} bg-primary-soft text-primary hover:text-primary`}
        >
          <SparkleIcon className="h-icon-md w-icon-md" />
        </button>
      )}
      <AssistantSheet
        open={panel === 'assistant'}
        onClose={close}
        onOpenFeedback={() => setPanel('feedback')}
        onCreateAccount={() => setPanel('savePlan')}
      />
      <FeedbackSheet open={panel === 'feedback'} onClose={close} />
      <SavePlanSheet open={panel === 'savePlan'} onClose={close} />
    </>
  )
}
