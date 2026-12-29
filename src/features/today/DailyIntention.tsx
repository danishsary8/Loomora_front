import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useUnsavedDraft } from '@/app/pwaUpdate'
import { Skeleton } from '@/components/states'
import { Button, Input } from '@/components/ui'
import {
  CheckIcon,
  CloseIcon,
  FocusIcon,
  PencilIcon,
  PlusIcon,
  SproutIcon,
} from '@/components/ui/icons'
import { guestPlanKey } from '@/features/auth/useGuestPlan'
import type { LocalDate } from '@/features/todos/types'
import { accountDataApi, ApiError, useSession } from '@/lib/api'
import { intentionItems, MAX_INTENTIONS_PER_DAY, normalizeIntentions } from '@/lib/intentionItems'
import { useGuestStorage } from '@/lib/storage'

const MAX_LENGTH = 200
const SAVE_DELAY = 600

// A failed save can outlive its editor. Keep drafts in memory by owner and date.
const failedDrafts = new WeakMap<
  QueryClient,
  Map<string, Map<LocalDate, { generation: number; text: string }>>
>()

interface DailyIntentionProps {
  date: LocalDate
  dateHint?: string
}

export function DailyIntention(props: DailyIntentionProps) {
  const generation = useSession((state) => state.generation)
  const guest = useSession((state) => state.token === null)
  const accountId = useSession((state) => state.user?.id)
  return (
    <IntentionSession
      key={generation}
      {...props}
      generation={generation}
      guest={guest}
      owner={guest ? 'guest' : accountId ? `account:${accountId}` : null}
    />
  )
}

type SessionProps = DailyIntentionProps & {
  generation: number
  guest: boolean
  owner: string | null
}

function IntentionSession({ date, dateHint, ...session }: SessionProps) {
  const queryClient = useQueryClient()
  const { i18n } = useTranslation()
  const [pendingDates, setPendingDates] = useState<LocalDate[]>(() =>
    session.owner ? [...(failedDrafts.get(queryClient)?.get(session.owner)?.keys() ?? [])] : [],
  )

  function trackPending(day: LocalDate, pending: boolean) {
    setPendingDates((dates) => {
      if (pending === dates.includes(day)) return dates
      return pending ? [...dates, day] : dates.filter((savedDate) => savedDate !== day)
    })
  }

  // Keep the editor and its debounce alive across midnight while it has an unsaved draft.
  return [date, ...pendingDates.filter((day) => day !== date)].map((day) => (
    <ScopedIntention
      key={day}
      {...session}
      date={day}
      dateHint={day === date ? dateHint : undefined}
      previousDateLabel={
        day === date
          ? undefined
          : new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long' }).format(
              new Date(`${day}T00:00:00`),
            )
      }
      onPendingChange={(pending) => trackPending(day, pending)}
    />
  ))
}

function ScopedIntention({
  date,
  dateHint,
  generation,
  guest,
  owner,
  previousDateLabel,
  onPendingChange,
}: SessionProps & {
  previousDateLabel?: string
  onPendingChange: (pending: boolean) => void
}) {
  const { t } = useTranslation()
  const { intentions } = useGuestStorage()
  const queryClient = useQueryClient()
  const queryKey = ['daily-intention', generation, date] as const
  const recovered = owner ? failedDrafts.get(queryClient)?.get(owner)?.get(date) : undefined
  function updateRecovery(text: string | null) {
    if (!owner) return
    const owners = failedDrafts.get(queryClient) ?? new Map()
    const drafts = owners.get(owner) ?? new Map()
    const previous = drafts.get(date)
    if (previous && previous.generation > generation) return
    if (text === null) {
      drafts.delete(date)
      if (drafts.size === 0) owners.delete(owner)
    } else {
      drafts.set(date, { generation, text })
      owners.set(owner, drafts)
      failedDrafts.set(queryClient, owners)
    }
  }
  const sessionMatches = () => useSession.getState().generation === generation

  const intention = useQuery({
    queryKey,
    networkMode: 'always',
    retry: false,
    queryFn: async ({ signal }) => {
      if (!sessionMatches()) throw new Error('Session changed')
      return guest ? intentions.get(date) : await accountDataApi.getDailyIntentions(date, signal)
    },
  })
  const save = useMutation({
    scope: { id: queryKey.join(':') },
    networkMode: 'always',
    mutationFn: async (text: string | null) => {
      if (!sessionMatches()) throw new Error('Session changed')
      const saved = guest
        ? await intentions.save(date, text)
        : await accountDataApi.putDailyIntentions(date, text)
      // A refresh started before the save can carry the previous value.
      await queryClient.cancelQueries({ queryKey, exact: true })
      if (sessionMatches()) {
        queryClient.setQueryData(queryKey, saved)
        if (guest) {
          void queryClient.invalidateQueries({ queryKey: guestPlanKey })
        }
      }
      return saved
    },
  })

  if (intention.data === undefined) {
    if (previousDateLabel && !intention.isError) return null
    return (
      <div className="today-intention flex flex-col gap-1.5 rounded-lg p-4 sm:p-5">
        {!previousDateLabel && (
          <Input label={t('intention.label')} placeholder={t('intention.placeholder')} disabled />
        )}
        {intention.isError ? (
          <>
            <p role="alert" className="text-sm font-semibold text-danger">
              {t('intention.loadError')}
            </p>
            <Button variant="ghost" className="self-start" onClick={() => void intention.refetch()}>
              {previousDateLabel
                ? t('intention.retryLoadForDate', { date: previousDateLabel })
                : t('intention.retryLoad')}
            </Button>
          </>
        ) : (
          <div role="status" aria-busy="true" className="py-1">
            <span className="sr-only">{t('common.loading')}</span>
            <Skeleton className="h-3.5 w-28 rounded-sm" />
          </div>
        )}
      </div>
    )
  }

  return (
    <IntentionEditor
      stored={intention.data}
      readStored={() => queryClient.getQueryData<string | null>(queryKey) ?? null}
      recoveredDraft={recovered?.text ?? null}
      updateRecovery={updateRecovery}
      save={save.mutateAsync}
      canSave={sessionMatches}
      dateHint={dateHint}
      previousDateLabel={previousDateLabel}
      onPendingChange={onPendingChange}
    />
  )
}

interface IntentionEditorProps {
  stored: string | null
  readStored: () => string | null
  recoveredDraft: string | null
  updateRecovery: (text: string | null) => void
  save: (text: string | null) => Promise<string | null>
  canSave: () => boolean
  dateHint?: string | undefined
  previousDateLabel?: string | undefined
  onPendingChange: (pending: boolean) => void
}

function IntentionEditor({
  stored,
  readStored,
  recoveredDraft,
  updateRecovery,
  save,
  canSave,
  dateHint,
  previousDateLabel,
  onPendingChange,
}: IntentionEditorProps) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState(recoveredDraft)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>(
    recoveredDraft === null ? 'idle' : 'error',
  )
  useUnsavedDraft(
    `intention:${previousDateLabel ?? 'current'}`,
    draft !== null || status === 'saving' || status === 'error',
  )
  // The line being typed in the add field. It autosaves as the last intention until Enter pins it.
  const [composing, setComposing] = useState('')
  const [editing, setEditing] = useState<{ index: number; text: string } | null>(null)
  const headingId = useId()
  const addId = useId()
  const latest = useRef(recoveredDraft)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const active = useRef(false)
  // Undefined means idle. Null is an in-flight clear.
  const inFlight = useRef<string | null>()
  const queued = useRef(false)

  useLayoutEffect(() => {
    active.current = true
    return () => {
      active.current = false
      clearTimeout(timer.current)
    }
  }, [])

  async function flush() {
    clearTimeout(timer.current)
    if (!active.current || !canSave()) return
    const sentDraft = latest.current
    if (sentDraft === null) return
    const text = normalizeIntentions(sentDraft)
    if (inFlight.current !== undefined) {
      queued.current = text !== inFlight.current
      return
    }
    if (text === readStored()) {
      updateRecovery(null)
      setStatus((current) => (current === 'error' ? 'idle' : current))
      onPendingChange(false)
      return
    }

    inFlight.current = text
    setStatus('saving')
    try {
      const result = await save(text)
      updateRecovery(null)
      if (!active.current || !canSave()) return
      const unchanged = latest.current === sentDraft
      if (unchanged) {
        latest.current = null
        setDraft(null)
      }
      const settled = unchanged || normalizeIntentions(latest.current ?? '') === result
      setStatus(settled ? 'saved' : 'idle')
      if (settled) onPendingChange(false)
    } catch (error) {
      const unsaved = normalizeIntentions(latest.current ?? '') !== readStored()
      if (error instanceof ApiError && error.status === 401) updateRecovery(latest.current)
      else if (canSave()) updateRecovery(unsaved ? latest.current : null)
      if (active.current && canSave()) {
        setStatus(unsaved ? 'error' : 'idle')
        if (!unsaved) onPendingChange(false)
      }
    } finally {
      inFlight.current = undefined
      if (queued.current) {
        queued.current = false
        void flush()
      }
    }
  }

  function change(value: string) {
    clearTimeout(timer.current)
    queued.current = false
    latest.current = intentionItems(value).map(limitLength).join('\n')
    setDraft(latest.current)
    if (inFlight.current === undefined) setStatus('idle')
    const pending =
      inFlight.current !== undefined || normalizeIntentions(latest.current) !== readStored()
    onPendingChange(pending)
    if (!pending) updateRecovery(null)
    timer.current = setTimeout(() => void flush(), SAVE_DELAY)
  }

  if (previousDateLabel && status !== 'error') return null

  const lines = intentionItems(draft ?? stored)
  // The last line is the one being typed while it matches the add field.
  const typingShown = composing.trim() !== '' && lines.at(-1)?.trim() === composing.trim()
  const pinned = (typingShown ? lines.slice(0, -1) : lines).filter((line) => line.trim() !== '')
  const canAdd = pinned.length < MAX_INTENTIONS_PER_DAY

  function saveNow(items: readonly string[], typing = composing) {
    change([...items, ...(typing === '' ? [] : [typing])].join('\n'))
    void flush()
  }

  function compose(value: string) {
    const line = limitLength(value)
    setComposing(line)
    change([...pinned, ...(line === '' ? [] : [line])].join('\n'))
  }

  function pinComposing() {
    if (composing.trim() === '') return
    setComposing('')
    void flush()
  }

  function commitEdit() {
    if (!editing) return
    const text = limitLength(editing.text).trim()
    const items = pinned.flatMap((item, index) =>
      index !== editing.index ? [item] : text === '' ? [] : [text],
    )
    setEditing(null)
    saveNow(items)
  }

  function remove(index: number) {
    saveNow(pinned.filter((_, position) => position !== index))
  }

  return (
    <section
      aria-labelledby={headingId}
      className="today-intention flex min-w-0 flex-col gap-3 rounded-lg p-4 text-ink sm:p-5"
    >
      {!previousDateLabel && (
        <>
          <header className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex min-w-0 flex-col">
              <h2
                id={headingId}
                className="flex items-center gap-2 text-lg font-bold leading-tight tracking-tight [overflow-wrap:anywhere]"
              >
                <FocusIcon aria-hidden className="size-5 shrink-0" />
                {t('intention.title')}
              </h2>
              {dateHint && (
                <p className="text-xs text-muted">{t('intention.dateHint', { date: dateHint })}</p>
              )}
            </div>
            <p className="shrink-0 text-xs font-semibold tabular-nums text-muted">
              {t('intention.count', { count: pinned.length, max: MAX_INTENTIONS_PER_DAY })}
            </p>
          </header>

          {pinned.length > 0 && (
            <ul aria-label={t('intention.listLabel')} className="flex flex-col">
              {pinned.map((item, index) => (
                <li
                  key={`${index}-${item}`}
                  className="group flex min-h-touch flex-wrap items-start gap-2.5 border-t-hairline border-border-subtle py-1.5 first:border-t-0"
                >
                  <SproutIcon aria-hidden="true" className="mt-2.5 size-5 shrink-0 text-primary" />
                  {editing?.index === index ? (
                    <input
                      autoFocus
                      aria-label={t('intention.editLabel', { text: item })}
                      value={editing.text}
                      enterKeyHint="done"
                      onChange={(event) =>
                        setEditing({ index, text: limitLength(event.currentTarget.value) })
                      }
                      onBlur={commitEdit}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') setEditing(null)
                        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                          event.preventDefault()
                          commitEdit()
                        }
                      }}
                      className={intentionFieldClass}
                    />
                  ) : (
                    <p className="min-w-0 flex-1 py-2 text-[1.0625rem] font-semibold leading-snug [overflow-wrap:anywhere]">
                      {item}
                    </p>
                  )}
                  {editing?.index !== index && (
                    <span className="-mr-2 flex max-w-full flex-wrap items-center">
                      <IntentionAction
                        label={t('intention.edit', { text: item })}
                        onClick={() => setEditing({ index, text: item })}
                      >
                        <PencilIcon className="size-[18px]" />
                      </IntentionAction>
                      <IntentionAction
                        label={t('intention.remove', { text: item })}
                        onClick={() => remove(index)}
                      >
                        <CloseIcon className="size-[18px]" />
                      </IntentionAction>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}

          {canAdd ? (
            <form
              onSubmit={(event) => {
                event.preventDefault()
                pinComposing()
              }}
              className="flex items-center gap-2"
            >
              <label htmlFor={addId} className="sr-only">
                {t('intention.label')}
              </label>
              <input
                id={addId}
                type="text"
                enterKeyHint="done"
                autoComplete="off"
                placeholder={t(pinned.length === 0 ? 'intention.placeholder' : 'intention.addMore')}
                value={composing}
                onChange={(event) => compose(event.currentTarget.value)}
                onBlur={() => void flush()}
                className={intentionFieldClass}
              />
              <button
                type="submit"
                aria-label={t('intention.add')}
                disabled={composing.trim() === ''}
                className="grid size-11 shrink-0 place-items-center rounded-full bg-[#e6d1ef] text-ink transition-[filter,transform] duration-fast ease-elemental enabled:hover:brightness-95 enabled:active:scale-95 disabled:bg-[#e6d1ef] disabled:text-muted motion-reduce:enabled:active:scale-100"
              >
                <PlusIcon className="size-5" />
              </button>
            </form>
          ) : (
            <p className="text-sm text-muted">
              {t('intention.full', { max: MAX_INTENTIONS_PER_DAY })}
            </p>
          )}

          <p
            role="status"
            className="flex min-h-5 items-center gap-1 text-sm text-muted empty:-mt-3 empty:min-h-0"
          >
            {status === 'saving' && t('intention.saving')}
            {status === 'saved' && (
              <>
                <CheckIcon aria-hidden="true" className="size-4" />
                {t('intention.saved')}
              </>
            )}
            {status === 'idle' && composing.trim() !== '' && t('intention.enterHint')}
          </p>
        </>
      )}
      {status === 'error' && (
        <div className="flex flex-wrap items-center gap-x-2 rounded-md bg-paper px-3 py-1">
          <p role="alert" className="text-sm font-semibold text-danger">
            {previousDateLabel
              ? t('intention.saveErrorForDate', { date: previousDateLabel })
              : t('intention.saveError')}
          </p>
          <Button variant="ghost" onClick={() => void flush()}>
            {previousDateLabel
              ? t('intention.retrySaveForDate', { date: previousDateLabel })
              : t('intention.retrySave')}
          </Button>
        </div>
      )}
    </section>
  )
}

/** Each intention is one line of up to 200 characters after trimming (OpenAPI counts code points). */
function limitLength(line: string): string {
  const characters = Array.from(line.trim())
  return characters.length > MAX_LENGTH ? characters.slice(0, MAX_LENGTH).join('') : line
}

const intentionFieldClass =
  'min-h-touch w-full min-w-0 flex-1 rounded-md border-control border-border-control bg-paper px-3 text-base text-ink placeholder:text-muted transition-colors duration-fast ease-elemental focus-visible:border-primary focus-visible:outline-primary'

function IntentionAction({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid size-11 place-items-center rounded-full text-muted transition-colors duration-fast hover:bg-primary-soft hover:text-primary focus-visible:outline-primary"
    >
      {children}
    </button>
  )
}
