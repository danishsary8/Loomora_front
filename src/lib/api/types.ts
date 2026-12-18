import type { FocusSessionInput } from '@/features/focus/types'
import type { NoteImportInput } from '@/features/notes/types'
import type { DayLog, HabitInput } from '@/features/trackers/types'
import type { Priority, RepeatRule } from '@/features/todos/types'

import type { TimePreferences } from '@/lib/time/time'

// Shapes from docs/openapi.yaml (snake_case, as the API sends them).

export type Goal = 'be_consistent' | 'manage_time' | 'finish_tasks' | 'other'

export interface User extends TimePreferences {
  id: string
  name: string
  email: string
  has_password: boolean
  email_verified_at: string | null
  timezone: string
  goal: Goal | null
  heard_from: string | null
  survey_done: boolean
  current_streak: number
  longest_streak: number
  created_at: string
}

export interface TokenResponse {
  token: string
  expires_at: string
  user: User
}

export interface RegisterInput {
  name: string
  email: string
  password: string
  timezone: string
}

export interface LoginInput {
  email: string
  password: string
}

export interface VerifyEmailInput {
  id: string
  expires: number
  signature: string
}

export interface ResetPasswordInput {
  token: string
  email: string
  password: string
}

export interface SurveyInput {
  goal?: Goal | null
  heard_from?: string | null
}

export interface UpdateMeInput extends Partial<TimePreferences> {
  name?: string
  timezone?: string
}

// Data endpoints (docs/openapi.yaml: To-dos, Schedule, Streak, Import).

export type Category = 'study' | 'work' | 'health' | 'life' | 'rest' | 'other'

export interface ApiTodo {
  id: string
  title: string
  category: Category
  priority: Priority
  notes: string | null
  parent_id: string | null
  repeat_rule: RepeatRule | null
  next_todo_id: string | null
  remind_at: string | null
  subtasks: ApiTodo[]
  due_date: string | null
  done_at: string | null
  overdue: boolean
  old: boolean
  created_at: string
}

export interface TodoBody {
  title?: string
  category?: Category
  due_date?: string | null
  priority?: Priority
  notes?: string | null
  repeat_rule?: RepeatRule | null
  remind_at?: string | null
}

export interface ApiScheduleItem {
  id: string
  title: string
  category: Category
  start_time: string
  end_time: string
  days: number[]
  starts_on: string
  ends_on: string | null
  created_at: string
}

export interface ScheduleItemBody {
  title?: string
  category?: Category
  start_time?: string
  end_time?: string
  days?: number[]
  starts_on?: string
  ends_on?: string | null
}

export interface ApiOccurrence {
  item_id: string
  date: string
  title: string
  category: Category
  start_time: string
  end_time: string
  done: boolean
  overridden: boolean
}

export interface ExceptionBody {
  type: 'skip' | 'override'
  title?: string | null
  start_time?: string | null
  end_time?: string | null
}

export interface ApiException {
  item_id: string
  date: string
  type: 'skip' | 'override'
  title?: string | null
  start_time?: string | null
  end_time?: string | null
}

export interface ApiStreak {
  current_streak: number
  longest_streak: number
  today_counted: boolean
}

export interface DailyIntentionRecord {
  date: string
  text: string
}

export interface ApiDailyIntentions {
  date: string
  /** In display order; at most 5. */
  items: string[]
}

export interface StatsMetrics {
  focus_ms: number
  break_ms: number
  sessions: number
  todos_done: number
  todos_due: number
  planned_block_minutes: number
  blocks_checked: number
  focus_ms_linked: number
  focus_ms_unplanned: number
}

export interface StatsDayRow extends StatsMetrics {
  local_date: string
  streak: number
  streak_may_be_longer: boolean
}

export interface StatsByMode {
  countdown: number
  stopwatch: number
}

export interface StatsSummary {
  opening_streak: number
  opening_streak_may_be_longer: boolean
  days: StatsDayRow[]
  totals: StatsMetrics
  by_mode: StatsByMode
}

export interface ImportBody {
  todos: Array<{
    id: string
    title: string
    category: Category
    due_date: string | null
    priority: Priority
    notes: string | null
    parent_id: string | null
    repeat_rule: RepeatRule | null
    next_todo_id: string | null
    remind_at: string | null
    remind_dismissed_at: string | null
    done_at: string | null
    created_at: string
  }>
  schedule_items: Array<Omit<ApiScheduleItem, 'created_at'> & { created_at: string }>
  exceptions: Array<{
    id: string
    schedule_item_id: string
    date: string
    type: 'skip' | 'override'
    title: string | null
    start_time: string | null
    end_time: string | null
  }>
  checkins: Array<{ id: string; schedule_item_id: string; date: string; done_at: string }>
  focus_sessions: FocusSessionInput[]
  notes?: NoteImportInput[]
  daily_intentions: DailyIntentionRecord[]
  /** Sent only when the guest has trackers (B-063). */
  day_logs?: Array<DayLog & { date: string }>
  habits?: HabitInput[]
  habit_checks?: Array<{ habit_id: string; date: string }>
}

/** The "Download my data" file (`GET /me/export`); a guest file has no account and no feedback. */
export interface DataExport extends Required<ImportBody> {
  app: 'Loomora'
  format_version: 1
  exported_at: string
  account: User | null
  feedback: Array<{ message: string; created_at: string | null }>
}

/** The import lists that are sent, and counted in the reply, only when there are rows. */
export const OPTIONAL_IMPORT_LISTS = ['day_logs', 'habits', 'habit_checks'] as const

interface ImportCount {
  created: number
  skipped: number
}

export type NoteImportSkippedStatus = 'identical' | 'different' | 'deleted'

export interface NoteImportSkippedDetail {
  id: string
  status: NoteImportSkippedStatus
}

export interface NoteImportResult extends ImportCount {
  skipped_details: NoteImportSkippedDetail[]
}

export interface ImportResult {
  todos: ImportCount
  schedule_items: ImportCount
  exceptions: ImportCount
  checkins: ImportCount
  focus_sessions?: ImportCount
  notes?: NoteImportResult
  daily_intentions: ImportCount
  day_logs?: ImportCount
  habits?: ImportCount
  habit_checks?: ImportCount
}
