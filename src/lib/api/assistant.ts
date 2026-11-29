import type { AssistantReply, ChatTurn } from '@/features/assistant/types'
import type { ApiClient } from './client'

export function createAssistantApi(client: ApiClient) {
  return {
    /** Ask Loomora. A 503 means only the assistant is unavailable, not the whole API. */
    send: (messages: ChatTurn[], signal?: AbortSignal) =>
      client
        .request<{ data: AssistantReply }>('POST', '/assistant/messages', {
          body: { messages },
          signal,
          optionalCapability: true,
        })
        .then((response) => response.data),
  }
}
