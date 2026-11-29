import { useId, useRef, type ComponentType, type KeyboardEvent, type SVGProps } from 'react'
import { useTranslation } from 'react-i18next'
import { Sheet } from '@/components/ui'
import { CloudSparkIcon, GuideIcon } from '@/components/ui/icons'
import { cn } from '@/lib/cn'
import { HelperAvatar } from './ChatParts'
import { GuideChat } from './guide/GuideChat'
import { PlannerChat } from './PlannerChat'
import { useAssistantChat } from './useAssistantChat'

export type HelperMode = 'guide' | 'planner'

const MODES: { id: HelperMode; Icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { id: 'guide', Icon: GuideIcon },
  { id: 'planner', Icon: CloudSparkIcon },
]

interface AssistantPanelProps {
  open: boolean
  mode: HelperMode
  onModeChange: (mode: HelperMode) => void
  onClose: () => void
  onOpenFeedback: () => void
  onCreateAccount: () => void
}

/**
 * S14 Ask Loomora: two helpers in one panel. The app guide answers from text in the app and
 * works offline; the AI planner sends messages to Gemini and needs a connection (DEC-005).
 */
export function AssistantPanel({
  open,
  mode,
  onModeChange,
  onClose,
  onOpenFeedback,
  onCreateAccount,
}: AssistantPanelProps) {
  const { t } = useTranslation()
  const chat = useAssistantChat()
  const panelId = useId()

  function close() {
    onClose()
    chat.reset()
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      title={t('assistant.title')}
      variant="panel"
      icon={<HelperAvatar Icon={GuideIcon} className="size-10 [&>svg]:size-[22px]" />}
    >
      <ModeTabs mode={mode} panelId={panelId} onChange={onModeChange} />
      <p className="mb-3 mt-2.5 text-sm leading-snug text-muted">
        {mode === 'guide' ? t('guide.about') : t('assistant.plannerAbout')}
      </p>
      <div
        id={`${panelId}-${mode}`}
        role="tabpanel"
        aria-labelledby={`${panelId}-${mode}-tab`}
        className="flex min-h-0 flex-1 flex-col"
      >
        {mode === 'guide' ? (
          <GuideChat onNavigate={close} />
        ) : (
          <PlannerChat
            chat={chat}
            onOpenFeedback={onOpenFeedback}
            onCreateAccount={onCreateAccount}
            onOpenGuide={() => onModeChange('guide')}
            onNavigate={close}
          />
        )}
      </div>
    </Sheet>
  )
}

function ModeTabs({
  mode,
  panelId,
  onChange,
}: {
  mode: HelperMode
  panelId: string
  onChange: (mode: HelperMode) => void
}) {
  const { t } = useTranslation()
  const tabs = useRef<(HTMLButtonElement | null)[]>([])

  function onKeyDown(event: KeyboardEvent, index: number) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const next = (index + (event.key === 'ArrowRight' ? 1 : -1) + MODES.length) % MODES.length
    const target = MODES[next]
    if (!target) return
    onChange(target.id)
    tabs.current[next]?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label={t('assistant.modes.label')}
      className="grid shrink-0 grid-cols-2 gap-1 rounded-[18px] bg-subtle p-1"
    >
      {MODES.map(({ id, Icon }, index) => {
        const selected = id === mode
        return (
          <button
            key={id}
            ref={(node) => {
              tabs.current[index] = node
            }}
            id={`${panelId}-${id}-tab`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`${panelId}-${id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              'flex min-h-[52px] min-w-0 items-center gap-2 rounded-[14px] px-2.5 py-1.5 text-left transition-[background-color,color,box-shadow] duration-fast ease-elemental',
              selected ? 'bg-paper text-ink shadow-soft-sm' : 'text-muted hover:text-ink',
            )}
          >
            <Icon className={cn('size-5 shrink-0', selected ? 'text-primary' : 'text-current')} />
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="text-sm font-bold">{t(`assistant.modes.${id}`)}</span>
              <span className="flex items-center gap-1 text-xs font-medium">
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-1.5 shrink-0 rounded-full',
                    id === 'guide' ? 'bg-success' : 'bg-accent',
                  )}
                />
                {t(id === 'guide' ? 'assistant.modes.guideBadge' : 'assistant.modes.plannerBadge')}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
