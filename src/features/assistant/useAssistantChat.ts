import { useMutation } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { ApiError, assistantApi } from '@/lib/api'
import type { ChatMessage, ChatTurn } from './types'

/** The API takes at most 20 turns (docs/openapi.yaml `AssistantMessage`). */
export const MAX_TURNS = 20

/** Message length limit, shared with the API. */
export const MAX_MESSAGE_LENGTH = 2000

export type ChatFailure = 'rateLimited' | 'unavailable' | 'offline' | 'failed'

/** The latest turns the API accepts: at most 20, starting with the user. */
export function recentTurns(history: ChatMessage[]): ChatTurn[] {
  const recent = history.slice(-MAX_TURNS)
  const start = recent[0]?.role === 'assistant' ? 1 : 0
  return recent.slice(start).map(({ role, content }) => ({ role, content }))
}

export function chatFailure(error: unknown): ChatFailure {
  if (!(error instanceof ApiError)) return 'failed'
  if (error.isRateLimited) return 'rateLimited'
  if (error.status === 503) return 'unavailable'
  if (error.isNetwork) return 'offline'
  return 'failed'
}

/**
 * The conversation lives only here: closing the sheet clears it and the server keeps nothing.
 * A message that fails to send goes back into the input so the user can send it again.
 */
export function useAssistantChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const nextId = useRef(0)
  const send = useMutation({ mutationFn: (turns: ChatTurn[]) => assistantApi.send(turns) })

  function ask(text: string) {
    const content = text.trim()
    if (!content || send.isPending) return

    const question: ChatMessage = { id: nextId.current++, role: 'user', content, actions: [] }
    const history = [...messages, question]
    setMessages(history)
    setDraft('')
    send.mutate(recentTurns(history), {
      onSuccess: ({ reply, actions }) =>
        setMessages((current) => [
          ...current,
          { id: nextId.current++, role: 'assistant', content: reply, actions },
        ]),
      onError: () => {
        setMessages((current) => current.filter((message) => message.id !== question.id))
        setDraft(content)
      },
    })
  }

  function reset() {
    setMessages([])
    setDraft('')
    send.reset()
  }

  return {
    messages,
    draft,
    setDraft,
    ask,
    reset,
    isPending: send.isPending,
    failure: send.isError ? chatFailure(send.error) : undefined,
  }
}
