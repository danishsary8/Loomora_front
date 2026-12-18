import { intentionItems } from '@/lib/intentionItems'
import type { FocusSession, FocusSessionInput } from '@/features/focus/types'
import { normalizeTags } from '@/features/notes/tags'
import type { ScheduleCheckin, ScheduleException, ScheduleItem } from '@/features/schedule/types'
import type { LocalDate, Todo } from '@/features/todos/types'
import { ApiError, type AccountDataApi, type ImportBody } from '@/lib/api'
import { isValidNoteImportResult } from '@/lib/api/account'
import type { DailyIntentionRecord } from '@/lib/api/types'
import type { StoredFocusSession, StoredNote } from './db'
import { GuestNoteImportConflict } from './errors'
import { canonicalFocusPayload } from './focusSessionPayload'
import type { GuestDailyIntentionRepository } from './GuestDailyIntentionRepository'
import type { GuestFocusSessionRepository } from './GuestFocusSessionRepository'
import { orderForImport } from './guestImportOrder'
import type { GuestNoteRepository } from './GuestNoteRepository'
import type { GuestScheduleRepository } from './GuestScheduleRepository'
import type { GuestTodoRepository } from './GuestTodoRepository'
import type { GuestTrackerRepository, GuestTrackerSnapshot } from './GuestTrackerRepository'

/** The guest repositories, whichever storage is active. */
export interface GuestStorage {
  todos: GuestTodoRepository
  schedule: GuestScheduleRepository
  intentions: GuestDailyIntentionRepository
  focusSessions: GuestFocusSessionRepository
  notes?: GuestNoteRepository
  trackers?: GuestTrackerRepository
}

/** Everything a guest has on this device. */
export interface GuestPlan {
  todos: Todo[]
  items: ScheduleItem[]
  exceptions: ScheduleException[]
  checkins: ScheduleCheckin[]
  intentions: DailyIntentionRecord[]
  focusSessions: FocusSession[]
  notes: StoredNote[]
  trackers: GuestTrackerSnapshot
}

const NO_TRACKERS: GuestTrackerSnapshot = { logs: [], habits: [], checks: [] }

export async function readGuestPlan(
  { todos, schedule, intentions, focusSessions, notes, trackers }: GuestStorage,
  activeTodos: Todo[] | Promise<Todo[]> = todos.listAll(),
  activeFocusSessions:
    StoredFocusSession[] | Promise<StoredFocusSession[]> = focusSessions.listAll(),
  activeNotes: StoredNote[] | Promise<StoredNote[]> = notes ? notes.listAll() : Promise.resolve([]),
): Promise<GuestPlan> {
  const [allTodos, items, exceptions, checkins, dailyIntentions, sessions, allNotes, tracked] =
    await Promise.all([
      activeTodos,
      schedule.listItems(),
      schedule.listExceptions(),
      schedule.listCheckins(),
      intentions.list(),
      activeFocusSessions,
      activeNotes,
      trackers ? trackers.exportAll() : NO_TRACKERS,
    ])
  return {
    todos: allTodos,
    items,
    exceptions,
    checkins,
    intentions: dailyIntentions,
    focusSessions: sessions,
    notes: allNotes,
    trackers: tracked,
  }
}

export function isEmptyPlan(plan: GuestPlan): boolean {
  return (
    plan.todos.length === 0 &&
    plan.items.length === 0 &&
    plan.intentions.length === 0 &&
    plan.focusSessions.length === 0 &&
    plan.notes.length === 0 &&
    plan.trackers.logs.length === 0 &&
    plan.trackers.habits.length === 0
  )
}

/** Things checked off so far (to-dos and schedule occurrences). */
export function checkOffCount(plan: GuestPlan): number {
  return plan.todos.filter((todo) => todo.done_at !== null).length + plan.checkins.length
}

/** A day before `today` with to-dos due, all of them done (the "first full day" of docs/04 Flow 3). */
export function hadFullDay(plan: GuestPlan, today: LocalDate): boolean {
  const days = new Map<LocalDate, boolean>()
  for (const { due_date, done_at } of plan.todos) {
    if (due_date === null || due_date >= today) continue
    days.set(due_date, (days.get(due_date) ?? true) && done_at !== null)
  }
  return [...days.values()].some(Boolean)
}

// Per-call caps of `POST /import` (docs/openapi.yaml). Schedule items are a total per user, so
// they all go in the first call.
const MAX_TODOS_PER_CALL = 500
const MAX_EXCEPTIONS_PER_CALL = 5000
const MAX_CHECKINS_PER_CALL = 10000
const MAX_FOCUS_SESSIONS_PER_CALL = 500
const MAX_NOTES_PER_CALL = 500
const MAX_INTENTIONS_PER_CALL = 1000
const MAX_DAY_LOGS_PER_CALL = 1000
const MAX_HABIT_CHECKS_PER_CALL = 10000

/** Rows keep their client UUIDs, so sending the same plan again creates no duplicates. */
function toImportBody(plan: GuestPlan): ImportBody {
  const todoIds = new Set(plan.todos.map(({ id }) => id))
  const scheduleItemIds = new Set(plan.items.map(({ id }) => id))
  const notes = plan.notes.map(
    ({
      id,
      title,
      body,
      schedule_item_id,
      local_date,
      pinned,
      color,
      tags,
      created_at,
      updated_at,
    }) => {
      const validBlock =
        schedule_item_id && scheduleItemIds.has(schedule_item_id) ? schedule_item_id : null
      return {
        id,
        title,
        body,
        schedule_item_id: validBlock,
        local_date: validBlock ? local_date : null,
        pinned: pinned ?? false,
        color: color ?? null,
        tags: normalizeTags(tags),
        created_at,
        updated_at,
      }
    },
  )
  return {
    todos: orderForImport(
      plan.todos.map(
        ({
          id,
          title,
          category,
          due_date,
          done_at,
          created_at,
          priority,
          notes: todoNotes,
          parent_id,
          repeat_rule,
          next_todo_id,
          remind_at,
          remind_dismissed_at,
        }) => ({
          id,
          title,
          category,
          due_date,
          done_at,
          created_at,
          priority,
          notes: todoNotes,
          parent_id,
          repeat_rule,
          remind_at: parent_id ? null : (remind_at ?? null),
          remind_dismissed_at: !parent_id && remind_at ? (remind_dismissed_at ?? null) : null,
          // Soft-deleted occurrences are excluded from import and cannot be referenced.
          next_todo_id: next_todo_id && todoIds.has(next_todo_id) ? next_todo_id : null,
        }),
      ),
    ),
    schedule_items: plan.items.map(
      ({ id, title, category, start_time, end_time, days, starts_on, ends_on, created_at }) => ({
        id,
        title,
        category,
        start_time,
        end_time,
        days,
        starts_on,
        ends_on,
        created_at,
      }),
    ),
    exceptions: plan.exceptions,
    checkins: plan.checkins,
    focus_sessions: plan.focusSessions.map((session) => {
      const payload = canonicalFocusPayload(session)
      return {
        ...payload,
        // Deleted guest planner items are excluded from import and cannot be referenced.
        todo_id: payload.todo_id && todoIds.has(payload.todo_id) ? payload.todo_id : null,
        schedule_item_id:
          payload.schedule_item_id && scheduleItemIds.has(payload.schedule_item_id)
            ? payload.schedule_item_id
            : null,
      }
    }),
    ...(notes.length > 0 ? { notes } : {}),
    // Guest storage keeps a day's intentions as lines of one text; the API takes one row each.
    daily_intentions: plan.intentions.flatMap(({ date, text }) =>
      intentionItems(text).map((item) => ({ date, text: item })),
    ),
    ...trackerLists(plan.trackers),
  }
}

/** The guest's data as the lists of the "Download my data" file (`GET /me/export`), every list present. */
export function guestExportLists(plan: GuestPlan): Required<ImportBody> {
  const body = toImportBody(plan)
  // In the order of the account file, so the two read the same.
  return {
    todos: body.todos,
    schedule_items: body.schedule_items,
    exceptions: body.exceptions,
    checkins: body.checkins,
    focus_sessions: body.focus_sessions,
    notes: body.notes ?? [],
    daily_intentions: body.daily_intentions,
    day_logs: body.day_logs ?? [],
    habits: body.habits ?? [],
    habit_checks: body.habit_checks ?? [],
  }
}

/** Only the lists that have rows, so an import without trackers looks as it did before. */
function trackerLists({ logs, habits, checks }: GuestTrackerSnapshot): Partial<ImportBody> {
  return {
    ...(logs.length > 0 && { day_logs: logs }),
    ...(habits.length > 0 && { habits }),
    ...(checks.length > 0 && {
      habit_checks: checks.map(({ habitId, date }) => ({ habit_id: habitId, date })),
    }),
  }
}

/**
 * Place every Focus session in the same or a later call than its linked to-do or schedule item,
 * staying within `MAX_FOCUS_SESSIONS_PER_CALL` per call.
 */
function bucketFocusSessions(
  sessions: FocusSessionInput[],
  todos: ImportBody['todos'],
): FocusSessionInput[][] {
  if (sessions.length === 0) return []
  const todoChunkById = new Map<string, number>()
  todos.forEach(({ id }, index) => {
    todoChunkById.set(id.toLowerCase(), Math.floor(index / MAX_TODOS_PER_CALL))
  })
  const buckets: FocusSessionInput[][] = []
  for (const session of sessions) {
    // Schedule items are always sent in chunk 0.
    let target = session.todo_id ? (todoChunkById.get(session.todo_id.toLowerCase()) ?? 0) : 0
    while ((buckets[target]?.length ?? 0) >= MAX_FOCUS_SESSIONS_PER_CALL) {
      target += 1
    }
    const bucket = buckets[target]
    if (bucket) bucket.push(session)
    else buckets[target] = [session]
  }
  return buckets
}

/** Splits rows into chunks of at most `size` without splitting one day across two calls. */
function chunkByDay<T extends { date: string }>(rows: T[], size: number): T[][] {
  const chunks: T[][] = []
  let current: T[] = []
  rows.forEach((row, index) => {
    const startsDay = index === 0 || rows[index - 1]?.date !== row.date
    const dayLength = startsDay ? rows.slice(index).findIndex((next) => next.date !== row.date) : 0
    const rowsInDay = dayLength < 0 ? rows.length - index : dayLength
    if (startsDay && current.length > 0 && current.length + rowsInDay > size) {
      chunks.push(current)
      current = []
    }
    current.push(row)
  })
  if (current.length > 0) chunks.push(current)
  return chunks
}

/**
 * The first call carries schedule items; to-dos keep their import order across calls, Focus
 * sessions follow their linked planner items, notes follow schedule items in 500-note chunks,
 * and every call stays under the API caps.
 */
function chunkImportBody(body: ImportBody): ImportBody[] {
  const focusBuckets = bucketFocusSessions(body.focus_sessions, body.todos)
  const notes = body.notes ?? []
  const intentionChunks = chunkByDay(body.daily_intentions, MAX_INTENTIONS_PER_CALL)
  const count = Math.max(
    1,
    Math.ceil(body.todos.length / MAX_TODOS_PER_CALL),
    Math.ceil(body.exceptions.length / MAX_EXCEPTIONS_PER_CALL),
    Math.ceil(body.checkins.length / MAX_CHECKINS_PER_CALL),
    focusBuckets.length,
    Math.ceil(notes.length / MAX_NOTES_PER_CALL),
    intentionChunks.length,
    Math.ceil((body.day_logs?.length ?? 0) / MAX_DAY_LOGS_PER_CALL),
    Math.ceil((body.habit_checks?.length ?? 0) / MAX_HABIT_CHECKS_PER_CALL),
  )
  const part = <T>(rows: T[], size: number, index: number) =>
    rows.slice(index * size, (index + 1) * size)
  return Array.from({ length: count }, (_, index) => {
    const noteChunk = part(notes, MAX_NOTES_PER_CALL, index)
    return {
      todos: part(body.todos, MAX_TODOS_PER_CALL, index),
      schedule_items: index === 0 ? body.schedule_items : [],
      exceptions: part(body.exceptions, MAX_EXCEPTIONS_PER_CALL, index),
      checkins: part(body.checkins, MAX_CHECKINS_PER_CALL, index),
      focus_sessions: focusBuckets[index] ?? [],
      ...(notes.length > 0 ? { notes: noteChunk } : {}),
      daily_intentions: intentionChunks[index] ?? [],
      // Habits (at most 10) go first, so every later tick points at one the account has.
      ...(body.habits && index === 0 && { habits: body.habits }),
      ...(body.day_logs && { day_logs: part(body.day_logs, MAX_DAY_LOGS_PER_CALL, index) }),
      ...(body.habit_checks && {
        habit_checks: part(body.habit_checks, MAX_HABIT_CHECKS_PER_CALL, index),
      }),
    }
  })
}

/**
 * Import a snapshot in one or more calls (docs/08 rule 9). After every call succeeds, clear
 * the imported data that still matches the snapshot. If a call fails, retain the plan for an
 * idempotent retry. Resolves to `false` when there was nothing to move.
 */
export async function saveGuestPlan(
  guest: GuestStorage,
  api: Pick<AccountDataApi, 'importGuestData'>,
  assertSession = () => {},
): Promise<boolean> {
  const [todoSnapshot, focusSnapshot, noteSnapshot] = await Promise.all([
    guest.todos.listAll({ includeDeleted: true }),
    guest.focusSessions.listAll({ includeDeleted: true }),
    guest.notes ? guest.notes.listAll({ includeDeleted: true }) : Promise.resolve([]),
  ])
  const plan = await readGuestPlan(
    guest,
    todoSnapshot.filter((todo) => !todo.deleted_at),
    focusSnapshot.filter((session) => !session.deleted_at),
    noteSnapshot.filter((note) => !note.deleted_at),
  )
  if (isEmptyPlan(plan)) return false
  let hasNoteConflict = false
  for (const chunk of chunkImportBody(toImportBody(plan))) {
    assertSession()
    const result = await api.importGuestData(chunk)
    if (chunk.notes !== undefined || result.notes !== undefined) {
      if (!isValidNoteImportResult(result.notes, chunk.notes)) {
        throw new ApiError(502, { message: 'Invalid guest import acknowledgment.' })
      }
      if (result.notes.skipped_details.some(({ status }) => status !== 'identical')) {
        hasNoteConflict = true
      }
    }
  }
  if (hasNoteConflict) throw new GuestNoteImportConflict()
  assertSession()
  await Promise.all([
    guest.todos.clearImported(todoSnapshot),
    guest.schedule.clearImported(plan),
    guest.intentions.clearImported(plan.intentions),
    guest.focusSessions.clearImported(focusSnapshot),
    ...(guest.notes ? [guest.notes.clearImported(noteSnapshot)] : []),
    ...(guest.trackers ? [guest.trackers.clearImported(plan.trackers)] : []),
  ])
  return true
}
