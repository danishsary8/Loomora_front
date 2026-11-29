import { useEffect, useRef, type FormEvent, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Button, Sheet, Textarea } from '@/components/ui'
import { SparkleIcon } from '@/components/ui/icons'
import { useSession } from '@/lib/api'
import { cn } from '@/lib/cn'
import { useOnlineStatus } from '@/lib/useOnlineStatus'
import { SuggestionCard } from './SuggestionCard'
import type { ChatMessage } from './types'
import { MAX_MESSAGE_LENGTH, useAssistantChat } from './useAssistantChat'

const STARTERS = ['leftToday', 'planEvening', 'streaks'] as const

interface AssistantSheetProps {
  open: boolean
  onClose: () => void
  onOpenFeedback: () => void
  onCreateAccount: () => void
}

/** S14 Ask Loomora: help with the plan and with using the app (DEC-005). */
export function AssistantSheet({
  open,
  onClose,
  onOpenFeedback,
  onCreateAccount,
}: AssistantSheetProps) {
  const { t } = useTranslation()
  const isGuest = useSession((state) => state.token === null)
  const chat = useAssistantChat()

  function close() {
    onClose()
    chat.reset()
  }

  return (
    <Sheet open={open} onClose={close} title={t('assistant.title')}>
      {isGuest ? (
        <GuestNotice onCreateAccount={onCreateAccount} onNavigate={close} />
      ) : (
        <Conversation chat={chat} onOpenFeedback={onOpenFeedback} />
      )}
    </Sheet>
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
    <div className="flex flex-col gap-4">
      <p className="leading-relaxed text-ink">{t('assistant.guestBody')}</p>
      <Button size="lg" fullWidth onClick={onCreateAccount}>
        {t('profile.guestCard.create')}
      </Button>
      <Link
        to="/sign-in"
        onClick={onNavigate}
        className="self-center rounded-sm text-sm font-semibold text-primary underline underline-offset-2"
      >
        {t('profile.guestCard.signIn')}
      </Link>
    </div>
  )
}

function Conversation({
  chat,
  onOpenFeedback,
}: {
  chat: ReturnType<typeof useAssistantChat>
  onOpenFeedback: () => void
}) {
  const { t } = useTranslation()
  const online = useOnlineStatus()
  const endRef = useRef<HTMLDivElement>(null)
  const { messages, draft, isPending, failure } = chat

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' })
  }, [messages.length, isPending])

  function submit(event: FormEvent) {
    event.preventDefault()
    chat.ask(draft)
  }

  /** Enter sends; Shift+Enter adds a line. */
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      chat.ask(draft)
    }
  }

  const canSend = online && !isPending && draft.trim() !== ''

  return (
    <div className="flex flex-col gap-4">
      {messages.length === 0 ? (
        <div className="flex flex-col gap-3">
          <p className="flex items-start gap-2 leading-relaxed text-ink">
            <SparkleIcon className="mt-0.5 h-icon-md w-icon-md shrink-0 text-primary" />
            {t('assistant.intro')}
          </p>
          <div className="flex flex-wrap gap-2">
            {STARTERS.map((starter) => (
              <Button
                key={starter}
                variant="secondary"
                className="min-h-touch rounded-full px-4 text-sm"
                disabled={!online || isPending}
                onClick={() => chat.ask(t(`assistant.starters.${starter}`))}
              >
                {t(`assistant.starters.${starter}`)}
              </Button>
            ))}
          </div>
        </div>
      ) : (
        <ol aria-label={t('assistant.conversation')} className="flex flex-col gap-3">
          {messages.map((message) => (
            <MessageItem key={message.id} message={message} onOpenFeedback={onOpenFeedback} />
          ))}
        </ol>
      )}

      <div aria-live="polite" className="empty:hidden">
        {isPending && <p className="text-sm text-muted">{t('assistant.thinking')}</p>}
      </div>
      {failure && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {t(`assistant.errors.${failure}`)}
        </p>
      )}
      {!online && (
        <p role="status" className="text-sm text-muted">
          {t('assistant.offline')}
        </p>
      )}
      <div ref={endRef} />

      <form onSubmit={submit} className="flex flex-col gap-2">
        <Textarea
          label={t('assistant.messageLabel')}
          placeholder={t('assistant.placeholder')}
          rows={2}
          maxLength={MAX_MESSAGE_LENGTH}
          value={draft}
          onChange={(event) => chat.setDraft(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <Button type="submit" size="lg" fullWidth disabled={!canSend}>
          {t(isPending ? 'assistant.sending' : 'assistant.send')}
        </Button>
        <p className="text-xs leading-relaxed text-muted">{t('assistant.disclaimer')}</p>
      </form>
    </div>
  )
}

function MessageItem({
  message,
  onOpenFeedback,
}: {
  message: ChatMessage
  onOpenFeedback: () => void
}) {
  const { t } = useTranslation()
  const fromUser = message.role === 'user'
  return (
    <li className={cn('flex flex-col gap-2', fromUser ? 'items-end' : 'items-start')}>
      <p className="sr-only">{t(fromUser ? 'assistant.you' : 'assistant.title')}</p>
      <p
        className={cn(
          'max-w-[85%] whitespace-pre-line rounded-lg px-3.5 py-2.5 leading-relaxed [overflow-wrap:anywhere]',
          fromUser ? 'rounded-br-sm bg-primary text-white' : 'rounded-bl-sm bg-subtle text-ink',
        )}
      >
        {message.content}
      </p>
      {message.actions.length > 0 && (
        <div className="flex w-full flex-col gap-2">
          {message.actions.map((action, index) => (
            <SuggestionCard key={index} action={action} onOpenFeedback={onOpenFeedback} />
          ))}
        </div>
      )}
    </li>
  )
}
