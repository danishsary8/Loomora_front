import type { CreateScheduleItemInput } from '@/features/schedule/types'
import type { CreateTodoInput } from '@/features/todos/types'

/** One turn of the conversation, as `POST /assistant/messages` takes it. */
export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

/** A suggestion from Ask Loomora. Nothing is saved until the user taps Add (DEC-005). */
export type AssistantAction =
  | {
      type: 'create_todo'
      todo: Pick<CreateTodoInput, 'title' | 'category' | 'due_date' | 'priority' | 'repeat_rule'>
    }
  | { type: 'add_subtasks'; parent_id: string; titles: string[] }
  | {
      type: 'create_schedule_item'
      item: Pick<CreateScheduleItemInput, 'title' | 'category' | 'start_time' | 'end_time' | 'days'>
    }
  | { type: 'open_feedback' }

export interface AssistantReply {
  reply: string
  actions: AssistantAction[]
}

/** A turn shown in the sheet; assistant turns carry their suggestions. */
export interface ChatMessage extends ChatTurn {
  id: number
  actions: AssistantAction[]
}
