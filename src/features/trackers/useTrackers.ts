import {
  type QueryClient,
  type QueryKey,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import type { LocalDate } from '@/features/todos/types'
import { useSession } from '@/lib/api'
import { GuestTrackerRepository } from '@/lib/storage/GuestTrackerRepository'
import { useTrackerRepository } from '@/lib/storage/trackerContext'
import { type DayLog, EMPTY_DAY_LOG, type Habit, type HabitInput } from './types'

/** A guest's trackers live on the device, so they load and save offline too. */
function useTrackerStorage() {
  const repo = useTrackerRepository()
  const networkMode = repo instanceof GuestTrackerRepository ? 'always' : 'online'
  return { repo, networkMode } as const
}

function useKeys(date: LocalDate) {
  const generation = useSession((state) => state.generation)
  return {
    log: ['day-log', generation, date] as const,
    habits: ['habits', generation, date] as const,
    allHabits: ['habits', generation] as const,
  }
}

/** Insights reads these numbers; any tracker save makes them old. */
function useRefreshStats() {
  const client = useQueryClient()
  const generation = useSession((state) => state.generation)
  return () => client.invalidateQueries({ queryKey: ['tracker-stats', generation] })
}

/**
 * Builds the next value from the latest cached one (not a stale render), shows it at once,
 * saves it, and puts the old value back if the save fails. Run inside a scoped mutation so
 * saves take turns and none drops another.
 */
async function saveFromLatest<T, R>(
  client: QueryClient,
  key: QueryKey,
  next: (current: T | undefined) => T,
  save: (value: T) => Promise<R>,
): Promise<R> {
  await client.cancelQueries({ queryKey: key })
  const current = client.getQueryData<T>(key)
  const value = next(current)
  client.setQueryData<T>(key, value)
  try {
    return await save(value)
  } catch (error) {
    client.setQueryData(key, current)
    throw error
  }
}

export function useDayLog(date: LocalDate) {
  const { repo, networkMode } = useTrackerStorage()
  const keys = useKeys(date)
  return useQuery({
    networkMode,
    queryKey: keys.log,
    queryFn: ({ signal }) => repo.getLog(date, signal),
  })
}

/** Saves one change on top of the latest log. */
export function useSaveDayLog(date: LocalDate) {
  const { repo, networkMode } = useTrackerStorage()
  const keys = useKeys(date)
  const client = useQueryClient()
  const refreshStats = useRefreshStats()
  return useMutation({
    networkMode,
    scope: { id: keys.log.join(':') },
    onSettled: refreshStats,
    mutationFn: (change: (log: DayLog) => Partial<DayLog>) =>
      saveFromLatest<DayLog, DayLog>(
        client,
        keys.log,
        (current = EMPTY_DAY_LOG) => ({ ...current, ...change(current) }),
        (log) => repo.saveLog(date, log),
      ),
  })
}

/** Trackers for `[from, to]` on Insights. Always refetched on visit, since Today edits them. */
export function useTrackerStats(from: LocalDate, to: LocalDate) {
  const { repo, networkMode } = useTrackerStorage()
  const generation = useSession((state) => state.generation)
  return useQuery({
    networkMode,
    queryKey: ['tracker-stats', generation, from, to],
    staleTime: 0,
    queryFn: ({ signal }) => repo.getStats(from, to, signal),
  })
}

export function useHabits(date: LocalDate) {
  const { repo, networkMode } = useTrackerStorage()
  const keys = useKeys(date)
  return useQuery({
    networkMode,
    queryKey: keys.habits,
    queryFn: ({ signal }) => repo.listHabits(date, signal),
  })
}

/** Ticks or unticks one habit. Ticks and list saves take turns, so the last tap always wins. */
export function useSetHabitDone(date: LocalDate) {
  const { repo, networkMode } = useTrackerStorage()
  const keys = useKeys(date)
  const client = useQueryClient()
  const refreshStats = useRefreshStats()
  const show = async ({ id, done }: HabitTick) => {
    await client.cancelQueries({ queryKey: keys.habits })
    client.setQueryData<Habit[]>(keys.habits, (habits) =>
      habits?.map((habit) => (habit.id === id ? { ...habit, done } : habit)),
    )
  }
  return useMutation({
    networkMode,
    scope: { id: keys.allHabits.join(':') },
    onMutate: show,
    mutationFn: async (tick: HabitTick) => {
      // The list may have been read again while this tick waited for its turn.
      await show(tick)
      await repo.setHabitDone(tick.id, date, tick.done)
    },
    onError: async (_error, { id, done }) => {
      await show({ id, done: !done })
      // An earlier tap may have failed too, so read what is really saved before the next tick.
      await client.invalidateQueries({ queryKey: keys.habits })
    },
    onSettled: refreshStats,
  })
}

interface HabitTick {
  id: string
  done: boolean
}

type HabitListUpdate = (items: HabitInput[]) => HabitInput[]

/**
 * Saves the whole list. Each save reads the latest list when its turn comes, so two quick
 * edits never drop each other. Other days' cached lists refresh.
 */
export function useSaveHabits(date: LocalDate) {
  const { repo, networkMode } = useTrackerStorage()
  const keys = useKeys(date)
  const client = useQueryClient()
  const refreshStats = useRefreshStats()
  return useMutation({
    networkMode,
    scope: { id: keys.allHabits.join(':') },
    onSettled: refreshStats,
    mutationFn: (update: HabitListUpdate) =>
      saveFromLatest<Habit[], Habit[]>(
        client,
        keys.habits,
        (current = []) =>
          withDoneFrom(current, update(current.map(({ id, title }) => ({ id, title })))),
        (habits) =>
          repo.saveHabits(
            habits.map(({ id, title }) => ({ id, title })),
            date,
          ),
      ),
    onSuccess: (saved) => {
      // A habit may have been ticked while the list was saving; that tick is saved next.
      client.setQueryData<Habit[]>(keys.habits, (latest) => withDoneFrom(latest ?? saved, saved))
      void client.invalidateQueries({
        queryKey: keys.allHabits,
        predicate: (query) => query.queryKey[2] !== date,
      })
    },
  })
}

function withDoneFrom(current: Habit[], items: HabitInput[]): Habit[] {
  return items.map((item) => ({
    ...item,
    done: current.find((habit) => habit.id === item.id)?.done ?? false,
  }))
}
