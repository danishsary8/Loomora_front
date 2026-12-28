import { TodayAgenda } from './TodayAgenda'
import { PlanPrompt } from '../planner/PlanPrompt'
import { m, useReducedMotion } from 'framer-motion'
import { Suspense, useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { ErrorState, LoadingState } from '@/components/states'
import { ArrowRightIcon, PlusIcon } from '@/components/ui/icons'
import { SavePlanPrompt } from '@/features/auth/SavePlanPrompt'
import { PushReminderAction } from '@/features/reminders/PushReminderAction'
import { StreakBadge, useStreak } from '@/features/streak'
import { nowAndNext, useScheduleDay } from '@/features/schedule'
import type { ScheduleTarget } from '@/features/schedule/ScheduleItemSheet'
import { UndoDeleteToast as ScheduleUndoToast } from '@/features/schedule/UndoDeleteToast'
import { useUndoableDelete as useScheduleDelete } from '@/features/schedule/useUndoableDelete'
import { UndoDeleteToast } from '@/features/todos/UndoDeleteToast'
import { useUndoableDelete } from '@/features/todos/useUndoableDelete'
import { HabitsCard } from '@/features/trackers/HabitsCard'
import { useTodoSaveError } from '@/features/todos/optimisticTodo'
import { useSetTodoDone, useTodayTodos } from '@/features/todos/useTodos'
import { toLocalDate } from '@/lib/date'
import { lazyWithPreload, runWhenIdle } from '@/lib/lazyWithPreload'
import { useSession } from '@/lib/api'
import { formatInstantTime } from '@/lib/time/time'
import { listStaggerContainer } from '@/styles/motion'
import type { TodoSheetTarget } from './AddTodoSheet'
import { DailyIntention } from './DailyIntention'
import { NowNextStrip } from './NowNextStrip'
import { TodayEmpty } from './TodayEmpty'
import { QuickAdd } from './QuickAdd'
import { type SavedForLater, SavedForLaterToast } from './SavedForLaterToast'
import { GuestSaveBanner } from '@/features/auth/GuestSaveBanner'
import type { QuickAddDraft } from './quickAdd'
import { TodayProgressCard } from './TodayProgressCard'
import { TodoRow } from './TodoRow'
import { useNow } from '@/lib/useNow'

const Planner = lazyWithPreload(() => import('../planner/Planner'))
const AddTodoSheet = lazyWithPreload(() =>
  import('./AddTodoSheet').then((m) => ({ default: m.AddTodoSheet })),
)
const DaySheet = lazyWithPreload(() => import('./DaySheet').then((m) => ({ default: m.DaySheet })))
const ScheduleItemSheet = lazyWithPreload(() =>
  import('@/features/schedule/ScheduleItemSheet').then((m) => ({ default: m.ScheduleItemSheet })),
)

function preloadSheets() {
  void Promise.all([AddTodoSheet.preload(), DaySheet.preload(), ScheduleItemSheet.preload()])
}

type SchedulePanel = { type: 'day' } | { type: 'editor'; target: ScheduleTarget }

/** S2/S3 Today, v1: guest to-dos only (F-006). */
export function TodayPage() {
  const { t, i18n } = useTranslation()
  const reduceMotion = useReducedMotion()
  const now = useNow()
  const [openedAt] = useState(() => now)
  const zone = useSession((state) => (state.token ? state.user?.timezone : undefined))
  const generation = useSession((state) => state.generation)
  const today = toLocalDate(openedAt, zone)
  // Intentions and trackers belong to the day on the clock, even on a page left open overnight.
  const currentDate = toLocalDate(now, zone)
  const [sheet, setSheet] = useState<{
    open: boolean
    target: TodoSheetTarget
    instance: number
    generation: number
  }>({ open: false, target: { type: 'create' }, instance: 0, generation })
  const [quickText, setQuickText] = useState('')
  const [panel, setPanel] = useState<(SchedulePanel & { generation: number }) | null>(null)
  const schedulePanel = panel?.generation === generation ? panel : null
  useEffect(() => runWhenIdle(preloadSheets), [])
  const streak = useStreak(today).data
  const scheduleDelete = useScheduleDelete()
  const [params, setParams] = useSearchParams()
  const scheduleQuery = useScheduleDay(today)
  const schedule = (scheduleQuery.data ?? []).filter(
    (occurrence) => !scheduleDelete.isDeleting(occurrence.schedule_item_id, occurrence.date),
  )
  const { now: nowItem, next: nextItem } = nowAndNext(
    schedule,
    formatInstantTime(now, '24h', 'en-GB', zone),
  )
  const todos = useTodayTodos(today)
  const setDone = useSetTodoDone(today)
  const saveFailed = useTodoSaveError((state) => state.failed)
  const del = useUndoableDelete({ date: today })
  const [savedForLater, setSavedForLater] = useState<SavedForLater | null>(null)
  const clearSavedForLater = useCallback(() => setSavedForLater(null), [setSavedForLater])

  const formatDate = useCallback(
    (date: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
      new Intl.DateTimeFormat(i18n.language, options).format(new Date(`${date}T00:00:00`)),
    [i18n.language],
  )

  const list = todos.data ?? []
  const doneCount = list.filter((todo) => todo.done_at !== null).length
  function openSheet(target: TodoSheetTarget) {
    setSheet(({ instance }) => ({ open: true, target, instance: instance + 1, generation }))
  }
  const addTodo = () => openSheet({ type: 'create' })
  const openSchedule = (next: SchedulePanel) => setPanel({ ...next, generation })
  const clearQuickText = () => setQuickText('')
  function openDraft(draft: QuickAddDraft) {
    if (draft.kind === 'todo') {
      openSheet({
        type: 'create',
        draft: { title: draft.title, due_date: draft.due_date, repeat: draft.repeat },
      })
      return
    }
    const { title, start_time, end_time, days } = draft
    openSchedule({
      type: 'editor',
      target: { type: 'create', draft: { title, start_time, end_time, days, category: null } },
    })
  }
  const closeSchedule = () => setPanel((current) => (current === panel ? null : current))

  // The first-action card leads an empty day, so both buttons are on screen on small phones.
  const loaded = !todos.isPending && !todos.isLoadingError
  const isEmpty = loaded && list.length === 0
  const hasTodos = loaded && list.length > 0

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <PushReminderAction key={generation} today={today} />
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-4">
        <div className="min-w-0">
          <h1 className="font-serif text-[2.6rem] font-bold leading-none tracking-tight text-ink [overflow-wrap:anywhere] lg:text-[3.6rem]">
            {t('pages.today.title')}
          </h1>
          <p className="text-sm font-medium text-muted">
            {formatDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
        </div>
        {hasTodos ? (
          <button
            type="button"
            onClick={addTodo}
            onPointerDown={preloadSheets}
            aria-label={t('today.addTodo')}
            className="inline-flex min-h-touch items-center gap-2 rounded-md bg-primary px-3 text-sm font-semibold text-white hover:bg-primary-pressed"
          >
            <PlusIcon className="size-4 shrink-0" />
            {t('today.addTodo')}
          </button>
        ) : null}
      </header>
      {schedule.length > 0 && (
        <NowNextStrip now={nowItem} next={nextItem} onOpen={() => openSchedule({ type: 'day' })} />
      )}

      {isEmpty && schedule.length === 0 && (
        <TodayEmpty
          showLandscape
          onAddTodo={addTodo}
          onAddSchedule={() => openSchedule({ type: 'editor', target: { type: 'create' } })}
        />
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          {params.get('plan') === '1' && loaded && scheduleQuery.data && today === currentDate && (
            <Suspense fallback={<LoadingState />}>
              <Planner
                short={params.get('length') === '15'}
                key={generation}
                tasks={list}
                day={today}
                schedule={schedule}
                zone={zone}
                now={formatInstantTime(now, '24h', 'en-GB', zone)}
                onClose={() => setParams({}, { replace: true })}
              />
            </Suspense>
          )}
          {isEmpty && schedule.length > 0 && (
            <TodayEmpty
              showLandscape={false}
              onAddTodo={addTodo}
              onAddSchedule={() => openSchedule({ type: 'editor', target: { type: 'create' } })}
            />
          )}
          {todos.isPending && (
            <div className="min-h-[22.5rem] lg:min-h-0">
              <LoadingState />
            </div>
          )}
          {todos.isLoadingError ? (
            <ErrorState onRetry={() => void todos.refetch()} />
          ) : !hasTodos ? null : (
            <section
              aria-labelledby="todo-list-heading"
              className="flex min-w-0 flex-col gap-3 rounded-lg border border-border-subtle bg-paper p-[min(1rem,4vw)]"
            >
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="todo-list-heading"
                  className="mr-auto font-serif text-2xl font-bold tracking-tight text-ink"
                >
                  {t('today.list')}
                </h2>
                <TodayProgressCard done={doneCount} total={list.length} />
                <Link
                  to="/insights"
                  className="inline-flex min-h-touch items-center gap-1 rounded-md px-2 text-sm font-semibold text-primary transition-colors duration-fast ease-elemental hover:bg-primary-soft"
                >
                  <span>{t('today.seeAll')}</span>
                  <ArrowRightIcon className="h-icon-sm w-icon-sm" />
                </Link>
              </div>
              <m.ul
                data-testid="todo-list-card"
                variants={listStaggerContainer(Boolean(reduceMotion))}
                initial={false}
                animate="visible"
                className="divide-y divide-border-subtle border-y border-border-subtle"
              >
                {list.map((todo) => (
                  <TodoRow
                    key={todo.id}
                    todo={todo}
                    formatDate={formatDate}
                    onToggle={(id, done) => setDone.mutate({ id, done })}
                    onEdit={(target) => openSheet({ type: 'edit', todo: target })}
                    onAddSubtask={(parent) => openSheet({ type: 'subtask', parent })}
                    onDelete={(target) => void del.deleteTodo(target)}
                  />
                ))}
              </m.ul>
              {(setDone.isError || saveFailed) && (
                <p
                  role="alert"
                  className="rounded-md border-hairline border-danger/30 bg-paper px-3.5 py-2.5 text-sm font-medium text-danger"
                >
                  {t('today.saveError')}
                </p>
              )}
            </section>
          )}
          <QuickAdd
            today={today}
            text={quickText}
            onTextChange={setQuickText}
            onDraft={openDraft}
          />
          {hasTodos && doneCount < list.length && (
            <PlanPrompt
              tasks={list}
              schedule={schedule}
              day={today}
              now={formatInstantTime(now, '24h', 'en-GB', zone)}
              disabled={!scheduleQuery.data || today !== currentDate}
              open={(length) =>
                setParams(length ? { plan: '1', length: String(length) } : { plan: '1' })
              }
            />
          )}
        </div>
        <div className="min-w-0">
          <TodayAgenda
            schedule={schedule}
            highlighted={nowItem ?? nextItem}
            onOpen={() => openSchedule({ type: 'day' })}
          />
        </div>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <DailyIntention
          date={currentDate}
          {...(currentDate !== today && {
            dateHint: formatDate(currentDate, { dateStyle: 'full' }),
          })}
        />

        {streak && <StreakBadge {...streak} />}
        <HabitsCard date={currentDate} />
      </div>

      {/* After the plan: the reminder to sign up never pushes the day's own to-dos off screen. */}
      <GuestSaveBanner today={today} />

      {schedulePanel?.type === 'day' && (
        <Suspense fallback={null}>
          <DaySheet
            key={`day-${generation}`}
            open
            onClose={closeSchedule}
            date={today}
            occurrences={schedule}
            onEdit={(item, occurrence) =>
              openSchedule({ type: 'editor', target: { type: 'occurrence', item, occurrence } })
            }
          />
        </Suspense>
      )}
      {schedulePanel?.type === 'editor' && (
        <Suspense fallback={null}>
          <ScheduleItemSheet
            key={`schedule-${generation}`}
            open
            onClose={closeSchedule}
            onSaved={fromQuickAdd(schedulePanel.target) ? clearQuickText : undefined}
            target={schedulePanel.target}
            onDelete={scheduleDelete.request}
          />
        </Suspense>
      )}
      <SavePlanPrompt today={today} />
      {sheet.generation === generation && sheet.instance > 0 && (
        <Suspense fallback={null}>
          <AddTodoSheet
            key={sheet.instance}
            open={sheet.open}
            onClose={() =>
              setSheet((current) =>
                current.instance === sheet.instance ? { ...current, open: false } : current,
              )
            }
            onSaved={fromQuickAdd(sheet.target) ? clearQuickText : undefined}
            today={today}
            target={sheet.target}
            onCreated={({ title, due_date }) =>
              setSavedForLater(due_date && due_date > today ? { title, date: due_date } : null)
            }
          />
        </Suspense>
      )}
      <SavedForLaterToast saved={savedForLater} onDone={clearSavedForLater} />
      <UndoDeleteToast pending={del.pending} onUndo={() => void del.undo()} error={del.error} />
      <ScheduleUndoToast
        pending={scheduleDelete.pending}
        onUndo={scheduleDelete.undo}
        error={scheduleDelete.error}
        aboveTodoToast={Boolean(del.pending || del.error)}
      />
    </div>
  )
}

/** On Today, only Quick add opens a sheet with a draft. */
function fromQuickAdd(target: TodoSheetTarget | ScheduleTarget): boolean {
  return target.type === 'create' && target.draft !== undefined
}
