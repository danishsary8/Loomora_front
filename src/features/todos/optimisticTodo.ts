import { create } from 'zustand'
import type { CreateTodoInput, LocalDate, TodayTodo } from './types'
import { DEFAULT_CATEGORY, DEFAULT_PRIORITY } from './types'

const PENDING_PREFIX = 'pending:'

/** A row shown before the server confirms it. It cannot be checked off or edited yet. */
export function isPendingTodo(id: string): boolean {
  return id.startsWith(PENDING_PREFIX)
}

/** The row the server would most likely return, for the list on `date`; null if it will not show there. */
export function pendingTodayTodo(input: CreateTodoInput, date: LocalDate): TodayTodo | null {
  const due = input.due_date ?? null
  if (!input.parent_id && due !== null && due > date) return null
  const now = new Date().toISOString()
  return {
    id: `${PENDING_PREFIX}${crypto.randomUUID()}`,
    title: input.title,
    category: input.category ?? DEFAULT_CATEGORY,
    priority: input.priority ?? DEFAULT_PRIORITY,
    notes: input.notes ?? null,
    parent_id: input.parent_id ?? null,
    repeat_rule: input.repeat_rule ?? null,
    next_todo_id: null,
    remind_at: input.remind_at ?? null,
    due_date: due,
    done_at: null,
    created_at: now,
    updated_at: now,
    overdue: due !== null && due < date,
    old: false,
    subtasks: [],
  }
}

/** Set when an add or edit that already closed its sheet fails to save on the server. */
export const useTodoSaveError = create<{ failed: boolean }>(() => ({ failed: false }))
