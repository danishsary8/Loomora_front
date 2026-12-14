import { m, useReducedMotion } from 'framer-motion'
import { Suspense, useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { AppPageHeader } from '@/components/page'
import { ErrorState, LoadingState } from '@/components/states'
import { FloatingAddButton } from '@/components/ui'
import { ArrowRightIcon } from '@/components/ui/icons'
import { SavePlanPrompt } from '@/features/auth/SavePlanPrompt'
import { PushReminderAction } from '@/features/reminders/PushReminderAction'
import { StreakBadge, useStreak } from '@/features/streak'
import { nowAndNext, useScheduleDay } from '@/features/schedule'
import type { ScheduleTarget } from '@/features/schedule/ScheduleItemSheet'
import { UndoDeleteToast as ScheduleUndoToast } from '@/features/schedule/UndoDeleteToast'
import { useUndoableDelete as useScheduleDelete } from '@/features/schedule/useUndoableDelete'
import { UndoDeleteToast } from '@/features/todos/UndoDeleteToast'
import { useUndoableDelete } from '@/features/todos/useUndoableDelete'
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
import { GuestSaveBanner } from '@/features/auth/GuestSaveBanner'
import type { QuickAddDraft } from './quickAdd'
import { TodayProgressCard } from './TodayProgressCard'
import { TodoRow } from './TodoRow'
import { useNow } from '@/lib/useNow'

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
  const intentionDate = toLocalDate(now, zone)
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
  const schedule = (useScheduleDay(today).data ?? []).filter(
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

  return (
    <div className="flex flex-col gap-5">
      <PushReminderAction key={generation} today={today} />
      <AppPageHeader
        title={t('pages.today.title')}
        headline={
          <>
            {t('pages.today.headlinePrefix')}{' '}
            <span className="text-primary">{t('pages.today.headlineAccent')}</span>
          </>
        }
        subtitle={formatDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}
        aside={streak && <StreakBadge {...streak} />}
      />
      <GuestSaveBanner today={today} />

      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start lg:gap-x-8 lg:gap-y-5">
        {!todos.isPending && !todos.isError && list.length > 0 && (
          <div className="lg:col-start-1 lg:row-start-1">
            <TodayProgressCard done={doneCount} total={list.length} />
          </div>
        )}

        <div className="flex flex-col gap-5 lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <DailyIntention
            date={intentionDate}
            {...(intentionDate !== today && {
              dateHint: formatDate(intentionDate, { dateStyle: 'full' }),
            })}
          />

          {schedule.length > 0 && (
            <NowNextStrip
              now={nowItem}
              next={nextItem}
              onOpen={() => openSchedule({ type: 'day' })}
            />
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-5 lg:col-start-1 lg:row-start-2">
          <QuickAdd
            today={today}
            text={quickText}
            onTextChange={setQuickText}
            onDraft={openDraft}
          />
          {todos.isPending ? (
            <LoadingState />
          ) : todos.isError ? (
            <ErrorState onRetry={() => void todos.refetch()} />
          ) : list.length === 0 ? (
            <TodayEmpty
              onAddTodo={addTodo}
              onAddSchedule={() => openSchedule({ type: 'editor', target: { type: 'create' } })}
            />
          ) : (
            <>
              {/* pb-20: room to scroll the last row clear of the floating + */}
              <section aria-labelledby="todo-list-heading" className="flex flex-col gap-3 pb-20">
                <div className="flex items-center justify-between gap-2">
                  <h2 id="todo-list-heading" className="text-base font-bold text-ink">
                    {t('today.list')}
                  </h2>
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
                  className="divide-y divide-border-subtle overflow-hidden rounded-lg border-hairline border-border-subtle bg-paper shadow-soft-sm"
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
              <FloatingAddButton
                onClick={addTodo}
                onPointerDown={preloadSheets}
                label={t('today.addTodo')}
              />
            </>
          )}
        </div>
      </div>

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
          />
        </Suspense>
      )}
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
