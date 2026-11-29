import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ArrowRightIcon, GuideIcon } from '@/components/ui/icons'
import { ChatBubble, ChatComposer, PromptChips } from '../ChatParts'
import { searchGuide, type GuideTopic } from './guideSearch'

/** Topics offered before the first question. */
const POPULAR = ['reminders', 'priority', 'intention', 'streak', 'offline', 'aiPlanner'] as const

/** Where a topic's "Go to" link leads; topics without a screen have none. */
const TOPIC_SCREENS: Partial<Record<string, { to: string; nav: string }>> = {
  addTodo: { to: '/today', nav: 'today' },
  checkOff: { to: '/today', nav: 'today' },
  intention: { to: '/today', nav: 'today' },
  nowNext: { to: '/today', nav: 'today' },
  week: { to: '/week', nav: 'week' },
  focus: { to: '/focus', nav: 'focus' },
  focusHistory: { to: '/focus', nav: 'focus' },
  insights: { to: '/insights', nav: 'insights' },
  notes: { to: '/notes', nav: 'notes' },
  settings: { to: '/profile', nav: 'profile' },
  install: { to: '/profile', nav: 'profile' },
  account: { to: '/profile', nav: 'profile' },
  feedback: { to: '/profile', nav: 'profile' },
}

type GuideMessage =
  | { id: number; from: 'user'; text: string }
  | { id: number; from: 'guide'; topic: GuideTopic | null; related: GuideTopic[] }

/** The built-in guide's topics, read from the translation file. */
function useGuideTopics(): GuideTopic[] {
  const { t, i18n } = useTranslation()
  return useMemo(() => {
    const topics = t('guide.topics', { returnObjects: true }) as Record<
      string,
      Omit<GuideTopic, 'id'>
    >
    return Object.entries(topics).map(([id, topic]) => ({ id, ...topic }))
    // The topics change only with the language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i18n.language])
}

/** App guide: answers questions about Loomora from text shipped with the app. No network. */
export function GuideChat({ onNavigate }: { onNavigate: () => void }) {
  const { t } = useTranslation()
  const topics = useGuideTopics()
  const [messages, setMessages] = useState<GuideMessage[]>([])
  const [draft, setDraft] = useState('')
  const nextId = useRef(0)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' })
  }, [messages.length])

  function reply(question: string, answer: Omit<GuideMessage & { from: 'guide' }, 'id' | 'from'>) {
    setMessages((current) => [
      ...current,
      { id: nextId.current++, from: 'user', text: question },
      { id: nextId.current++, from: 'guide', ...answer },
    ])
  }

  function ask(text: string) {
    const question = text.trim()
    if (!question) return
    const match = searchGuide(question, topics, t('guide.stopWords'))
    reply(question, match ?? { topic: null, related: [] })
    setDraft('')
  }

  function openTopic(id: string) {
    const topic = topics.find((item) => item.id === id)
    if (topic) reply(topic.title, { topic, related: [] })
  }

  const popular = POPULAR.flatMap((id) => {
    const topic = topics.find((item) => item.id === id)
    return topic ? [{ id, text: topic.title }] : []
  })

  return (
    <>
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-3">
        <ol aria-label={t('assistant.conversation')} className="flex flex-col gap-3">
          <ChatBubble fromUser={false} speaker={t('assistant.modes.guide')} Icon={GuideIcon}>
            <p>{t('guide.intro')}</p>
          </ChatBubble>
          {messages.map((message) =>
            message.from === 'user' ? (
              <ChatBubble key={message.id} fromUser speaker={t('assistant.you')} Icon={GuideIcon}>
                {message.text}
              </ChatBubble>
            ) : (
              <ChatBubble
                key={message.id}
                fromUser={false}
                speaker={t('assistant.modes.guide')}
                Icon={GuideIcon}
              >
                <GuideAnswer
                  topic={message.topic}
                  related={message.related}
                  onOpenTopic={openTopic}
                  onNavigate={onNavigate}
                />
              </ChatBubble>
            ),
          )}
        </ol>
        {messages.length === 0 && (
          <div className="mt-4 flex flex-col gap-2">
            <p className="text-sm font-semibold text-muted">{t('guide.topicsLabel')}</p>
            <PromptChips
              label={t('guide.topicsLabel')}
              prompts={popular}
              onPick={(id) => openTopic(id)}
            />
          </div>
        )}
        <div ref={endRef} />
      </div>
      <ChatComposer
        label={t('guide.inputLabel')}
        placeholder={t('guide.placeholder')}
        sendLabel={t('guide.send')}
        value={draft}
        onChange={setDraft}
        onSend={() => ask(draft)}
        canSend={draft.trim() !== ''}
        maxLength={300}
      />
    </>
  )
}

function GuideAnswer({
  topic,
  related,
  onOpenTopic,
  onNavigate,
}: {
  topic: GuideTopic | null
  related: GuideTopic[]
  onOpenTopic: (id: string) => void
  onNavigate: () => void
}) {
  const { t } = useTranslation()
  if (!topic) return <p>{t('guide.noMatch')}</p>

  const screen = TOPIC_SCREENS[topic.id]
  return (
    <>
      <p className="font-bold">{topic.title}</p>
      <ul className="flex list-disc flex-col gap-1.5 pl-5 marker:text-primary">
        {topic.answer.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {screen && (
        <Link
          to={screen.to}
          onClick={onNavigate}
          className="inline-flex min-h-touch items-center gap-1.5 self-start rounded-sm text-sm font-semibold text-primary underline-offset-2 hover:underline"
        >
          {t('guide.goTo', { screen: t(`nav.${screen.nav}` as 'nav.today') })}
          <ArrowRightIcon className="size-4" />
        </Link>
      )}
      {related.length > 0 && (
        <div className="flex flex-col gap-1.5 border-t-hairline border-border-control/30 pt-2.5">
          <p className="text-xs font-semibold text-muted">{t('guide.related')}</p>
          <PromptChips
            label={t('guide.related')}
            prompts={related.map(({ id, title }) => ({ id, text: title }))}
            onPick={(id) => onOpenTopic(id)}
          />
        </div>
      )}
    </>
  )
}
