import { phaseType, readTimer, type FocusTimerSnapshot, type TimerClock } from './focusTimerState'

/** `PUT /focus-alarm`: when the running countdown phase ends, or `remaining_ms: null` to clear it. */
export interface FocusAlarmUpdate {
  session_id: string
  revision: number
  remaining_ms: number | null
  phase: ReturnType<typeof phaseType> | null
}

function clearAlarm(session: string, revision: number): FocusAlarmUpdate {
  return { session_id: session, revision, remaining_ms: null, phase: null }
}

/** What the server should know after a timer change. Stopwatches never ring, so they send nothing. */
export function focusAlarmFor(
  timer: FocusTimerSnapshot | null,
  previous: FocusTimerSnapshot | null,
  clock: TimerClock,
): FocusAlarmUpdate | null {
  if (!timer) {
    // A finished session has no later revision of its own; one past its last clears it.
    return previous?.config.mode === 'countdown'
      ? clearAlarm(previous.id, previous.revision + 1)
      : null
  }
  if (timer.config.mode !== 'countdown') return null
  if (timer.phase.status === 'running') {
    const { remainingMs } = readTimer(timer, clock)
    if (remainingMs !== null && remainingMs > 0) {
      return {
        session_id: timer.id,
        revision: timer.revision,
        remaining_ms: Math.ceil(remainingMs),
        phase: phaseType(timer.phase.index),
      }
    }
  }
  return clearAlarm(timer.id, timer.revision)
}

/**
 * Sends alarm changes in order, once per session revision; a failed send is not retried.
 * Each call returns the queue, which settles once every send so far has finished.
 */
export function createFocusAlarmSync(
  send: (update: FocusAlarmUpdate) => Promise<unknown>,
  clock: () => TimerClock,
) {
  let lastKey: string | undefined
  let queue: Promise<unknown> = Promise.resolve()

  return (timer: FocusTimerSnapshot | null, previous: FocusTimerSnapshot | null) => {
    const update = focusAlarmFor(timer, previous, clock())
    if (!update) return queue
    const key = `${update.session_id}:${update.revision}:${update.remaining_ms === null}`
    if (key !== lastKey) {
      lastKey = key
      queue = queue.then(() => send(update)).catch(() => undefined)
    }
    return queue
  }
}
