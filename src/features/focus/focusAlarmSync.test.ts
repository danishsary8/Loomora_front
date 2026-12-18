import { afterEach, describe, expect, it } from 'vitest'
import { createFocusAlarmSync, type FocusAlarmUpdate } from './focusAlarmSync'
import { FocusRuntime } from './focusRuntime'
import type { FocusTimerSnapshot } from './focusTimerState'
import { GuestDatabase } from '@/lib/storage/db'
import { GuestFocusSessionRepository } from '@/lib/storage/GuestFocusSessionRepository'

const MINUTE = 60_000
const databases: GuestDatabase[] = []

afterEach(async () => {
  for (const db of databases.splice(0)) await db.delete()
})

function setup() {
  const db = new GuestDatabase(crypto.randomUUID())
  databases.push(db)
  let wall = Date.parse('2026-12-16T02:00:00.000Z')
  let mono = 0
  const clock = () => ({ wall, mono, source: 'tab' })
  const sent: FocusAlarmUpdate[] = []
  const sync = createFocusAlarmSync(async (update) => {
    sent.push(update)
  }, clock)
  const runtime = new FocusRuntime({
    db: async () => db,
    scope: 'account:a',
    login: 'login',
    isCurrent: () => true,
    repository: new GuestFocusSessionRepository({ db, timeZone: 'UTC' }),
    clock,
    lock: (_name, operation) => operation(),
    onTimerChanged: sync,
  })
  const command = (
    timer: FocusTimerSnapshot | null,
    name: Parameters<FocusRuntime['command']>[1],
  ) => {
    if (!timer) throw new Error('No timer')
    return runtime.command(timer, name)
  }
  const flush = () => new Promise((resolve) => setTimeout(resolve))
  return {
    runtime,
    command,
    sent,
    flush,
    elapse(ms: number) {
      wall += ms
      mono += ms
    },
  }
}

describe('Focus alarm sync', () => {
  it('tells the server when each running countdown phase ends and clears it otherwise', async () => {
    const { runtime, command, sent, flush, elapse } = setup()
    let timer: FocusTimerSnapshot | null = await runtime.start({ mode: 'countdown', minutes: 25 })
    const id = timer.id
    elapse(10 * MINUTE)
    timer = await command(timer, 'pause')
    await command(timer, 'resume')
    elapse(16 * MINUTE)
    timer = await runtime.reconcile()
    timer = await command(timer, 'next')
    await command(timer, 'endEarly')
    await flush()

    expect(sent).toEqual([
      { session_id: id, revision: 0, remaining_ms: 25 * MINUTE, phase: 'focus' },
      { session_id: id, revision: 1, remaining_ms: null, phase: null },
      { session_id: id, revision: 2, remaining_ms: 15 * MINUTE, phase: 'focus' },
      { session_id: id, revision: 3, remaining_ms: null, phase: null },
      { session_id: id, revision: 4, remaining_ms: 5 * MINUTE, phase: 'short_break' },
      { session_id: id, revision: 5, remaining_ms: null, phase: null },
    ])
  })

  it('sends nothing more while the phase only ticks', async () => {
    const { runtime, sent, flush, elapse } = setup()
    await runtime.start({ mode: 'countdown', minutes: 50 })
    elapse(15_000)
    await runtime.reconcile()
    elapse(15_000)
    await runtime.reconcile()
    await flush()

    expect(sent).toHaveLength(1)
  })

  it('sends nothing for a stopwatch', async () => {
    const { runtime, command, sent, flush, elapse } = setup()
    const timer = await runtime.start({ mode: 'stopwatch' })
    elapse(MINUTE)
    await command(timer, 'finish')
    await flush()

    expect(sent).toEqual([])
  })

  it('keeps sending after a request fails', async () => {
    const { runtime, command, flush } = setup()
    const sent: FocusAlarmUpdate[] = []
    let calls = 0
    const sync = createFocusAlarmSync(
      async (update) => {
        calls += 1
        if (calls === 1) throw new Error('offline')
        sent.push(update)
      },
      () => ({ wall: 0, mono: 0, source: 'tab' }),
    )
    const timer = await runtime.start({ mode: 'countdown', minutes: 25 })
    sync(timer, null)
    sync(await command(timer, 'pause'), timer)
    await flush()

    expect(sent).toEqual([{ session_id: timer.id, revision: 1, remaining_ms: null, phase: null }])
  })

  it('pauses a running countdown for sign-out and waits until the server has the clear', async () => {
    const db = new GuestDatabase(crypto.randomUUID())
    databases.push(db)
    const sent: FocusAlarmUpdate[] = []
    let release = () => {}
    const clock = () => ({ wall: 0, mono: 0, source: 'tab' })
    const runtime = new FocusRuntime({
      db: async () => db,
      scope: 'account:a',
      login: 'login',
      isCurrent: () => true,
      repository: new GuestFocusSessionRepository({ db, timeZone: 'UTC' }),
      clock,
      lock: (_name, operation) => operation(),
      onTimerChanged: createFocusAlarmSync(async (update) => {
        if (update.remaining_ms === null) await new Promise<void>((resolve) => (release = resolve))
        sent.push(update)
      }, clock),
    })
    const timer = await runtime.start({ mode: 'countdown', minutes: 25 })
    let settled = false
    const paused = runtime.pauseForSignOut().then(() => (settled = true))
    await new Promise((resolve) => setTimeout(resolve, 20))

    expect(settled).toBe(false)
    release()
    await paused
    expect(await runtime.read()).toMatchObject({ phase: { status: 'paused' } })
    expect(sent.at(-1)).toEqual({
      session_id: timer.id,
      revision: 1,
      remaining_ms: null,
      phase: null,
    })
  })
})
