import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui'
import { CloudSparkIcon, GuideIcon } from '@/components/ui/icons'
import { useSession } from '@/lib/api'
import { useOnlineStatus } from '@/lib/useOnlineStatus'
import { ChatBubble, ChatComposer, HelperAvatar, PromptChips } from './ChatParts'
import { SuggestionCard } from './SuggestionCard'
import { MAX_MESSAGE_LENGTH, useAssistantChat } from './useAssistantChat'

const STARTERS = ['leftToday', 'planEvening', 'planTomorrow'] as const

interface PlannerChatProps {
  chat: ReturnType<typeof useAssistantChat>
  onOpenFeedback: () => void
  onCreateAccount: () => void
  onOpenGuide: () => void
  onNavigate: () => void
}

/** AI planner: Gemini with a summary of the user's plan. Needs an account and a connection. */
export function PlannerChat({
  chat,
  onOpenFeedback,
  onCreateAccount,
  onOpenGuide,
  onNavigate,
}: PlannerChatProps) {
  const isGuest = useSession((state) => state.token === null)
  const online = useOnlineStatus()

  if (isGuest) return <GuestNotice onCreateAccount={onCreateAccount} onNavigate={onNavigate} />
  return (
    <Conversation
      chat={chat}
      online={online}
      onOpenFeedback={onOpenFeedback}
      onOpenGuide={onOpenGuide}
    />
  )
}

function GuestNotice({
  onCreateAccount,
  onNavigate,
}: {
  onCreateAccount: () => void
  onNavigate: () => void
}) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-2 pb-6 text-center">
      <HelperAvatar Icon={CloudSparkIcon} className="size-14 [&>svg]:size-7" />
      <p className="max-w-sm leading-relaxed text-ink">{t('assistant.guestBody')}</p>
      <Button size="lg" fullWidth onClick={onCreateAccount} className="max-w-sm">
        {t('profile.guestCard.create')}
      </Button>
      <Link
        to="/sign-in"
        onClick={onNavigate}
        className="rounded-sm text-sm font-semibold text-primary underline underline-offset-2"
      >
        {t('profile.guestCard.signIn')}
      </Link>
    </div>
  )
}

function Conversation({
  chat,
  online,
  onOpenFeedback,
  onOpenGuide,
}: {
  chat: ReturnType<typeof useAssistantChat>
  online: boolean
  onOpenFeedback: () => void
  onOpenGuide: () => void
}) {
  const { t } = useTranslation()
  const endRef = useRef<HTMLDivElement>(null)
  const { messages, draft, isPending, failure } = chat

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' })
  }, [messages.length, isPending])

  const canSend = online && !isPending && draft.trim() !== ''

  return (
    <>
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-3">
        <ol aria-label={t('assistant.conversation')} className="flex flex-col gap-3">
          <ChatBubble fromUser={false} speaker={t('assistant.modes.planner')} Icon={CloudSparkIcon}>
            <p>{t('assistant.intro')}</p>
          </ChatBubble>
          {messages.map((message) => (
            <ChatBubble
              key={message.id}
              fromUser={message.role === 'user'}
              speaker={t(message.role === 'user' ? 'assistant.you' : 'assistant.modes.planner')}
              Icon={CloudSparkIcon}
            >
              {message.role === 'user' ? (
                message.content
              ) : (
                <>
                  <p className="whitespace-pre-line">{message.content}</p>
                  {message.actions.map((action, index) => (
                    <SuggestionCard key={index} action={action} onOpenFeedback={onOpenFeedback} />
                  ))}
                </>
              )}
            </ChatBubble>
          ))}
        </ol>

        {messages.length === 0 && (
          <div className="mt-4">
            <PromptChips
              label={t('assistant.startersLabel')}
              prompts={STARTERS.map((id) => ({ id, text: t(`assistant.starters.${id}`) }))}
              onPick={(_id, text) => chat.ask(text)}
              disabled={!online || isPending}
            />
          </div>
        )}

        <div aria-live="polite" className="empty:hidden">
          {isPending && (
            <p className="mt-3 flex items-center gap-2 text-sm text-muted">
              <HelperAvatar
                Icon={CloudSparkIcon}
                className="animate-pulse motion-reduce:animate-none"
              />
              {t('assistant.thinking')}
            </p>
          )}
        </div>
        {failure && (
          <p role="alert" className="mt-3 text-sm font-semibold text-danger">
            {t(`assistant.errors.${failure}`)}
          </p>
        )}
        <div ref={endRef} />
      </div>

      {!online && (
        <div
          role="status"
          className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md border-hairline border-warning/35 bg-warning-surface px-3 py-2 text-sm text-ink"
        >
          <span>{t('assistant.offline')}</span>
          <button
            type="button"
            onClick={onOpenGuide}
            className="inline-flex min-h-touch items-center gap-1.5 font-semibold text-primary underline underline-offset-2"
          >
            <GuideIcon className="size-4" />
            {t('assistant.openGuide')}
          </button>
        </div>
      )}
      <ChatComposer
        label={t('assistant.messageLabel')}
        placeholder={t('assistant.placeholder')}
        sendLabel={t('assistant.send')}
        value={draft}
        onChange={chat.setDraft}
        onSend={() => chat.ask(draft)}
        canSend={canSend}
        maxLength={MAX_MESSAGE_LENGTH}
      />
      <p className="mt-2 text-center text-xs leading-snug text-muted">
        {t('assistant.disclaimer')}
      </p>
    </>
  )
}
