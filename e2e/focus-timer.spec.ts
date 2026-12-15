import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test'
import type { FocusSession, FocusSessionInput } from '../src/features/focus/types'
import { resizeViewport, setTextScale } from './textScale'

test.use({ reducedMotion: 'reduce', serviceWorkers: 'block' })

test('starts by keyboard, waits for the next phase, and resumes a paused break after reload', async ({
  page,
}) => {
  await page.clock.install()
  await page.goto('/focus')
  await page.getByRole('radio', { name: 'Custom' }).click()
  await page.getByRole('spinbutton', { name: 'Duration in minutes' }).fill('1')
  const start = page.getByRole('button', { name: 'Start', exact: true })
  await start.focus()
  await start.press('Enter')
  await expect(page.getByRole('button', { name: 'Pause' })).toBeFocused()
  await page.clock.fastForward(61_000)
  await expect(page.getByText('Ready for the next phase.', { exact: false })).toBeVisible()
  const next = page.getByRole('button', { name: 'Start short break' })
  await page.clock.fastForward(10 * 60_000)
  await expect(next).toBeVisible()
  await expect(page.getByRole('timer')).toHaveText('05:00')
  await next.click()
  await page.getByRole('button', { name: 'Pause' }).click()
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible()
  await page.reload()
  await expect(page.getByText('Session restored.')).toBeVisible()
  await page.getByRole('button', { name: 'Resume' }).click()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeFocused()
  await page.getByRole('button', { name: 'End early' }).click()
  await expect(start).toBeFocused()
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<FocusSession[]>((resolve, reject) => {
            const open = indexedDB.open('loomora-guest')
            open.onerror = () => reject(open.error)
            open.onsuccess = () => {
              const db = open.result
              const request = db
                .transaction('focus_sessions')
                .objectStore('focus_sessions')
                .getAll()
              request.onerror = () => reject(request.error)
              request.onsuccess = () => {
                db.close()
                resolve(request.result)
              }
            }
          }),
      ),
    )
    .toMatchObject([{ end_reason: 'ended_early', focus_ms: 60_000 }])
})

test('fits the Elemental layout at six widths with normal and doubled text', async ({ page }) => {
  await page.goto('/focus')
  const start = page.getByRole('button', { name: 'Start', exact: true })
  await expect(start).toBeVisible()
  const results = await new AxeBuilder({ page }).include('#main').analyze()
  expect(results.violations).toEqual([])
  await page.getByRole('radio', { name: 'Custom' }).click()

  async function checkWidths() {
    for (const scale of [1, 2] as const) {
      await setTextScale(page, scale)
      for (const width of [320, 375, 390, 768, 1024, 1440]) {
        await resizeViewport(page, width, 812)
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        )
        expect(overflow, `${width}px at ${scale * 100}% text size`).toBeLessThanOrEqual(0)
        const controls = page.locator('#main form :is(button, select, input)')
        const minimumSizes = await controls.evaluateAll((elements) =>
          elements.map((element) => {
            const box = element.getBoundingClientRect()
            return Math.min(box.width, box.height)
          }),
        )
        expect(
          Math.min(...minimumSizes),
          `Touch targets at ${width}px and ${scale * 100}%`,
        ).toBeGreaterThanOrEqual(44)
        if (width >= 768 || scale !== 2) continue
        const primary = page.locator('#main button[type="submit"]')
        const mobileNav = page.getByRole('navigation').filter({ visible: true })
        await primary.focus()
        await page.keyboard.press('Shift+Tab')
        await page.keyboard.press('Tab')
        await expect(primary).toBeFocused()
        await expect
          .poll(
            async () => {
              const box = await primary.boundingBox()
              const nav = await mobileNav.boundingBox()
              if (!box || !nav)
                throw new Error('The primary control and mobile navigation must be visible')
              return Math.min(box.y, nav.y - box.y - box.height)
            },
            { message: `Primary control at ${width}px and ${scale * 100}% text size` },
          )
          .toBeGreaterThanOrEqual(0)
        await primary.blur()
      }
    }
  }

  await checkWidths()
  await page.getByRole('button', { name: 'Stopwatch' }).click()
  await start.click()
  await page.getByRole('button', { name: 'Lap', exact: true }).click()
  await expect(page.getByText('Lap 1', { exact: true })).toBeVisible()
  await checkWidths()
})

const scheduleId = '2ff729f5-834e-41b5-917f-fbe9d825ddbe'
const ownerEmail = 'owner@example.test'
const otherEmail = 'other@example.test'
const historyDate = '2026-11-24'

async function mockFocusAccounts(
  page: Page,
  context: BrowserContext,
  save: (
    route: Route,
    payload: FocusSessionInput,
    headers: Record<string, string>,
    email: string,
  ) => Promise<void>,
  list?: (
    route: Route,
    date: string,
    headers: Record<string, string>,
    email: string,
  ) => Promise<void>,
) {
  const requests: FocusSessionInput[] = []
  const accountsByToken = new Map<string, string>()

  await context.route(/\/api\/v1\//, async (route) => {
    const request = route.request()
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': '*',
    }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    const path = new URL(request.url()).pathname
    if (path.endsWith('/auth/login')) {
      const { email } = request.postDataJSON() as { email: string }
      const owner = email.startsWith('owner@')
      const token = `${accountsByToken.size + 1}|focus-test`
      accountsByToken.set(`Bearer ${token}`, email)
      return route.fulfill({
        headers,
        json: {
          token,
          expires_at: '2099-01-01T00:00:00Z',
          user: {
            id: owner ? 'focus-owner' : 'focus-other',
            name: owner ? 'Focus owner' : 'Other account',
            email,
            has_password: true,
            email_verified_at: '2026-11-24T00:00:00Z',
            timezone: 'Asia/Phnom_Penh',
            time_format: '24h',
            week_starts_on: 1,
            survey_done: true,
            goal: null,
            heard_from: null,
            current_streak: 0,
            longest_streak: 0,
            created_at: '2026-11-24T00:00:00Z',
          },
        },
      })
    }
    if (path.endsWith('/auth/logout')) return route.fulfill({ status: 204, headers })
    if (path.endsWith('/health')) return route.fulfill({ headers, json: { status: 'ok' } })
    if (path.endsWith('/schedule/items')) {
      return route.fulfill({
        headers,
        json: {
          data: [
            {
              id: scheduleId,
              title: 'Deep work block',
              category: 'work',
              start_time: '09:00',
              end_time: '10:00',
              days: [0],
              starts_on: '2026-11-24',
              ends_on: null,
            },
          ],
        },
      })
    }
    if (path.endsWith('/focus-sessions')) {
      const email = accountsByToken.get(request.headers().authorization)
      if (!email) {
        return route.fulfill({ status: 401, headers, json: { message: 'Unauthenticated.' } })
      }
      if (request.method() === 'POST') {
        const payload = request.postDataJSON() as FocusSessionInput
        requests.push(payload)
        return save(route, payload, headers, email)
      }
      const date = new URL(request.url()).searchParams.get('date')
      if (list && date) return list(route, date, headers, email)
    }
    return route.fulfill({ headers, json: { data: [] } })
  })

  async function signIn(email: string) {
    await page.goto('/sign-in')
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill('correct-horse')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/\/today$/)
    await page.getByRole('link', { name: 'Focus', exact: true }).click()
  }

  async function signOut() {
    await page.getByRole('link', { name: 'Profile', exact: true }).click()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page.getByRole('link', { name: 'Try it now' })).toBeVisible()
    await page.goto('/focus')
  }

  return { requests, signIn, signOut }
}

function historySession(input: FocusSessionInput): FocusSession {
  // Both mock accounts use Asia/Phnom_Penh (UTC+07:00).
  const localStart = new Date(Date.parse(input.started_at) + 7 * 60 * 60 * 1000)
  let focusMs = 0
  let breakMs = 0
  for (const segment of input.segments) {
    if (segment.type === 'focus') focusMs += segment.active_ms
    else breakMs += segment.active_ms
  }
  return {
    ...input,
    planned_focus_ms: input.planned_focus_ms ?? null,
    todo_id: input.todo_id ?? null,
    schedule_item_id: input.schedule_item_id ?? null,
    label: input.label ?? null,
    laps: input.laps ?? null,
    local_date: localStart.toISOString().slice(0, 10),
    focus_ms: focusMs,
    break_ms: breakMs,
    paused_ms: Date.parse(input.ended_at) - Date.parse(input.started_at) - focusMs - breakMs,
    created_at: input.ended_at,
  }
}

function earlierStopwatch(id: string, label: string): FocusSession {
  const started_at = '2026-11-24T08:00:00.000Z'
  const ended_at = '2026-11-24T08:00:10.000Z'
  return historySession({
    id,
    label,
    mode: 'stopwatch',
    end_reason: 'completed',
    started_at,
    ended_at,
    segments: [{ type: 'focus', started_at, ended_at, active_ms: 10_000 }],
  })
}

test.describe('account Focus history', () => {
  test.use({ timezoneId: 'Asia/Phnom_Penh' })

  test('shows a saved account session in dated history after reload and account switches', async ({
    context,
    page,
  }) => {
    const earlier = earlierStopwatch('9c28aec6-2d8d-47d3-ba28-6db88cf439cc', 'Account reading')
    const other = earlierStopwatch('7db58c49-1f2e-4188-b35a-b7e54ca49c59', 'Other account reading')
    const byAccount = new Map([
      [ownerEmail, [earlier]],
      [otherEmail, [other]],
    ])
    const { requests, signIn, signOut } = await mockFocusAccounts(
      page,
      context,
      async (route, payload, headers, email) => {
        const data = historySession(payload)
        byAccount.get(email)?.push(data)
        await route.fulfill({ status: 201, headers, json: { data } })
      },
      (route, date, headers, email) =>
        route.fulfill({
          headers,
          json: { data: byAccount.get(email)?.filter((row) => row.local_date === date) ?? [] },
        }),
    )
    const history = page.getByRole('region', { name: 'Focus history' })
    const date = history.getByLabel('Session date')
    const rows = history.getByRole('listitem')
    const total = history.locator('dd')
    const empty = history.getByText('No saved Focus sessions for this date.')
    const start = page.getByRole('button', { name: 'Start', exact: true })
    const pause = page.getByRole('button', { name: 'Pause', exact: true })

    async function expectOwnerHistory() {
      await expect(rows.locator('time')).toHaveText(['15:00', '23:59'])
      await expect(rows.nth(0)).toContainText('Account reading')
      await expect(rows.nth(0).getByText('10 sec', { exact: true })).toBeVisible()
      await expect(rows.nth(1)).toContainText('Completed')
      await expect(rows.nth(1)).toContainText('Linked to Deep work block')
      await expect(rows.nth(1).getByText('22.5 sec', { exact: true })).toBeVisible()
      await expect(total).toHaveText('32.5 sec')
    }

    await page.clock.install({ time: new Date('2026-11-24T16:50:00Z') })
    await page.goto('/focus')
    await expect(empty).toBeVisible()
    await page.getByRole('button', { name: 'Stopwatch' }).click()
    await page.clock.pauseAt(new Date('2026-11-24T16:55:00Z'))
    await start.click()
    await expect(pause).toHaveAttribute('aria-disabled', 'false')
    await page.clock.fastForward(3_000)
    await page.getByRole('button', { name: 'End early', exact: true }).click()
    await expect(start).toBeVisible()
    // The committed timer is gone. Resume the clock for History query notifications.
    await page.clock.resume()
    await expect(rows).toContainText('Ended early')
    await expect(total).toHaveText('3 sec')
    expect(requests).toHaveLength(0)

    await signIn(ownerEmail)
    await expect(date).toHaveValue(historyDate)
    await expect(rows).toHaveCount(1)
    await expect(rows).toContainText('Account reading')
    await expect(total).toHaveText('10 sec')
    await page.getByRole('button', { name: 'Stopwatch' }).click()
    await page.getByLabel('Link to your plan (optional)').selectOption({ label: 'Deep work block' })
    await page.clock.pauseAt(new Date('2026-11-24T16:59:50Z'))
    await start.click()
    await expect(pause).toHaveAttribute('aria-disabled', 'false')
    await page.clock.fastForward(22_500)
    await page.getByRole('button', { name: 'Finish', exact: true }).click()
    await expect(start).toBeVisible()
    await page.clock.resume()
    await expectOwnerHistory()

    expect(requests).toHaveLength(1)
    const [saved] = requests
    expect(saved).toMatchObject({
      id: expect.stringMatching(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/),
      mode: 'stopwatch',
      started_at: '2026-11-24T16:59:50.000Z',
      ended_at: '2026-11-24T17:00:12.500Z',
      end_reason: 'completed',
      schedule_item_id: scheduleId,
      segments: [{ type: 'focus', active_ms: 22_500 }],
    })
    expect(saved.id).not.toBe(earlier.id)
    await page.reload()
    await expect(date).toHaveValue('2026-11-25')
    await expect(empty).toBeVisible()
    const historyRead = page.waitForResponse((response) => {
      const url = new URL(response.url())
      return (
        response.request().method() === 'GET' &&
        url.pathname.endsWith('/focus-sessions') &&
        url.searchParams.get('date') === historyDate &&
        response.ok()
      )
    })
    await date.fill(historyDate)
    await expectOwnerHistory()
    const response = await historyRead
    const { data } = (await response.json()) as { data: FocusSession[] }
    expect(data.map((row) => row.id)).toEqual([earlier.id, saved.id])

    const search = history.getByRole('searchbox', { name: 'Search sessions' })
    const modes = history.getByRole('group', { name: 'Timer mode' })
    await search.fill('dEEP WORK')
    await modes.getByRole('radio', { name: 'Stopwatch' }).click()
    await expect(rows).toHaveCount(1)
    await expect(rows).toContainText('Linked to Deep work block')
    await expect(total).toHaveText('32.5 sec')

    await signOut()
    await date.fill(historyDate)
    await expect(search).toHaveValue('')
    await expect(modes.getByRole('radio', { name: 'All' })).toBeChecked()
    await expect(rows).toContainText('Ended early')
    await expect(total).toHaveText('3 sec')
    await search.fill('guest-only search')
    await signIn(otherEmail)
    await date.fill(historyDate)
    await expect(search).toHaveValue('')
    await expect(rows).toContainText('Other account reading')
    await expect(total).toHaveText('10 sec')
    await signOut()
    await signIn(ownerEmail)
    await date.fill(historyDate)
    await expectOwnerHistory()
    expect(requests).toEqual([saved])
  })

  test('shows loading and an empty date, then recovers from a history error on retry', async ({
    context,
    page,
  }) => {
    const entry = earlierStopwatch('0969386b-7770-4757-92fa-16eeb1efed30', 'Recovered reading')
    let releaseInitialRead!: () => void
    const initialRead = new Promise<void>((resolve) => {
      releaseInitialRead = resolve
    })
    let failRead = true
    const { signIn } = await mockFocusAccounts(
      page,
      context,
      (route) => route.abort(),
      async (route, date, headers) => {
        if (date !== historyDate) {
          await initialRead
          return route.fulfill({ headers, json: { data: [] } })
        }
        if (failRead) {
          return route.fulfill({ status: 500, headers, json: { message: 'Server error.' } })
        }
        return route.fulfill({ headers, json: { data: [entry] } })
      },
    )
    await page.clock.install({ time: new Date('2026-11-25T08:00:00Z') })
    await signIn(ownerEmail)
    const history = page.getByRole('region', { name: 'Focus history' })
    const date = history.getByLabel('Session date')
    try {
      await expect(date).toHaveValue('2026-11-25')
      await expect(history.getByRole('status')).toHaveText('Loading Focus history…')
    } finally {
      releaseInitialRead()
    }
    await expect(history.getByText('No saved Focus sessions for this date.')).toBeVisible()
    await expect(history.locator('dd')).toHaveCount(0)
    await date.fill(historyDate)
    await expect(history.getByRole('alert')).toHaveText('Could not load Focus history.')
    await expect(history.getByRole('listitem')).toHaveCount(0)

    failRead = false
    await history.getByRole('button', { name: 'Try again' }).press('Enter')
    await expect(date).toBeFocused()
    await expect(date).toHaveValue(historyDate)
    await expect(history.getByRole('alert')).toHaveCount(0)
    await expect(history.getByRole('listitem')).toContainText('Recovered reading')
    await expect(history.locator('dd')).toHaveText('10 sec')
  })
})

test('keeps an offline account save with its owner and retries the original linked session', async ({
  page,
  context,
}, testInfo) => {
  let failSaves = true
  let rejectFirstSave!: () => void
  const firstSave = new Promise<void>((resolve) => {
    rejectFirstSave = resolve
  })
  const { requests, signIn, signOut } = await mockFocusAccounts(
    page,
    context,
    async (route, payload, headers) => {
      await firstSave
      if (failSaves) return route.abort('internetdisconnected')
      return route.fulfill({ status: 201, headers, json: { data: payload } })
    },
  )

  await page.goto('/today')
  await page.getByRole('button', { name: 'Add a to-do' }).click()
  const sheet = page.getByRole('dialog', { name: 'Add a to-do' })
  await sheet.getByLabel('Title').fill('Guest reading')
  await sheet.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByText('Guest reading')).toBeVisible()
  await page.goto('/focus')
  const link = page.getByLabel('Link to your plan (optional)')
  await link.selectOption({ label: 'Guest reading' })
  const start = page.getByRole('button', { name: 'Start', exact: true })
  if (testInfo.project.use.hasTouch) await start.tap()
  else await start.click()
  await expect(page.getByText('Linked to Guest reading')).toBeVisible()
  await page.getByRole('button', { name: 'Expand timer' }).click()
  const expanded = page.getByRole('dialog', { name: 'Focus timer' })
  await expect(expanded.getByText('Linked to Guest reading')).toBeVisible()

  await signIn('owner@example.test')
  await expect(expanded).toHaveCount(0)
  await expect(start).toBeVisible()
  await expect(page.getByRole('option', { name: 'Guest reading' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Stopwatch' }).click()
  await link.selectOption({ label: 'Deep work block' })
  await start.click()
  await expect(page.getByText('Linked to Deep work block')).toBeVisible()
  await page.getByRole('button', { name: 'Expand timer' }).click()
  await expect(expanded.getByText('Linked to Deep work block')).toBeVisible()
  const lap = expanded.getByRole('button', { name: 'Lap', exact: true })
  if (testInfo.project.use.hasTouch) await lap.tap()
  else await lap.click()
  await expect(page.getByText('Lap 1', { exact: true })).toBeVisible()

  const finish = expanded.getByRole('button', { name: 'Finish', exact: true })
  await expect(finish).toHaveAttribute('aria-disabled', 'false')
  await finish.click()
  await expect(expanded).toHaveCount(0)
  await expect(page.getByText('Saving your session…')).toBeVisible()
  rejectFirstSave()
  const retry = page.getByRole('button', { name: 'Retry save' })
  await expect(retry).toBeEnabled()
  await expect(
    page.getByRole('alert').filter({ hasText: 'kept on this device for retry' }),
  ).toBeVisible()
  expect(requests[0]).toMatchObject({
    mode: 'stopwatch',
    end_reason: 'completed',
    schedule_item_id: scheduleId,
    laps: [expect.any(Number)],
  })
  await signOut()
  await expect(page.getByText('Linked to Guest reading')).toBeVisible()
  await expect(retry).toHaveCount(0)

  await signIn('other@example.test')
  await expect(start).toBeVisible()
  await expect(retry).toHaveCount(0)
  expect(requests).toHaveLength(1)

  await signOut()
  await signIn('owner@example.test')
  await expect(retry).toBeEnabled()
  await expect.poll(() => requests.length).toBe(2)
  failSaves = false
  await retry.click()
  await expect(retry).toHaveCount(0)
  await expect(start).toBeFocused()
  expect(requests).toEqual([requests[0], requests[0], requests[0]])
})

async function finishWithSchedule(page: Page) {
  await page.getByRole('button', { name: 'Stopwatch' }).click()
  await page.getByLabel('Link to your plan (optional)').selectOption({ label: 'Deep work block' })
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.getByText('Linked to Deep work block')).toBeVisible()
  await page.getByRole('button', { name: 'Finish', exact: true }).click()
}

test('confirms recovery for a deleted schedule link and retries the amendment after reload', async ({
  page,
  context,
}) => {
  let failAmendment = true
  const { requests, signIn, signOut } = await mockFocusAccounts(
    page,
    context,
    (route, payload, headers) => {
      if (payload.schedule_item_id) {
        return route.fulfill({
          status: 422,
          headers,
          json: { errors: { schedule_item_id: ['The selected item was not found.'] } },
        })
      }
      if (failAmendment) return route.abort('internetdisconnected')
      return route.fulfill({ status: 201, headers, json: { data: payload } })
    },
  )

  const actionName = 'Save without schedule link'
  const recovery = page.getByRole('button', { name: actionName, exact: true })
  const dialog = page.getByRole('dialog', { name: actionName })
  const start = page.getByRole('button', { name: 'Start', exact: true })

  await signIn('owner@example.test')
  await finishWithSchedule(page)
  await expect(page.getByText('The linked schedule item no longer exists.')).toBeVisible()
  await recovery.click()
  await expect(dialog.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused()
  expect(requests).toHaveLength(1)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(recovery).toBeFocused()
  expect(requests).toHaveLength(1)

  await signOut()
  await expect(start).toBeVisible()
  await expect(recovery).toHaveCount(0)
  await signIn('other@example.test')
  await expect(start).toBeVisible()
  await expect(recovery).toHaveCount(0)
  expect(requests).toHaveLength(1)
  await signOut()
  await signIn('owner@example.test')

  await recovery.click()
  await dialog.getByRole('button', { name: actionName, exact: true }).click()
  const retry = page.getByRole('button', { name: 'Retry save', exact: true })
  await expect(retry).toBeEnabled()
  await expect(recovery).toHaveCount(0)
  const original = requests[0]
  const amended = { ...original, schedule_item_id: null }
  expect(requests).toEqual([original, amended])

  failAmendment = false
  await page.reload()
  await expect.poll(() => requests.length).toBe(3)
  await expect(start).toBeEnabled()
  await expect(retry).toHaveCount(0)
  expect(requests).toEqual([original, amended, amended])
})

for (const status of [409, 422]) {
  test(
    'does not offer schedule recovery for an unrelated ' + status + ' rejection',
    async ({ page, context }) => {
      const { requests, signIn } = await mockFocusAccounts(
        page,
        context,
        (route, _payload, headers) =>
          route.fulfill({
            status,
            headers,
            json: {
              errors: {
                schedule_item_id: ['The selected item was not found.'],
                label: ['Invalid label.'],
              },
            },
          }),
      )
      await signIn('owner@example.test')
      await finishWithSchedule(page)
      await expect(
        page.getByText('The session was rejected and is still kept on this device.'),
      ).toBeVisible()
      await expect(page.getByRole('button', { name: 'Save without schedule link' })).toHaveCount(0)
      expect(requests).toHaveLength(1)
    },
  )
}

test('plays a countdown chime once, honors keyboard mute, and stays silent after reload', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const audio = { contexts: 0, tones: 0 }
    Object.assign(window, { focusAudio: audio })
    const BrowserAudioContext = window.AudioContext
    window.AudioContext = class extends BrowserAudioContext {
      constructor() {
        super()
        audio.contexts++
      }

      override createOscillator() {
        const tone = super.createOscillator()
        tone.addEventListener('ended', () => audio.tones++, { once: true })
        return tone
      }
    }
  })
  const audio = () =>
    page.evaluate(
      () => (window as Window & { focusAudio?: { contexts: number; tones: number } }).focusAudio,
    )
  await page.clock.install()
  await page.goto('/focus')
  const mute = page.getByRole('button', { name: 'Mute timer sound' })
  await expect(mute).toHaveAttribute('aria-pressed', 'false')
  expect(await audio()).toEqual({ contexts: 0, tones: 0 })
  expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(
    true,
  )

  await page.getByRole('radio', { name: 'Custom' }).click()
  await page.getByRole('spinbutton', { name: 'Duration in minutes' }).fill('1')
  await page.getByRole('button', { name: 'Start', exact: true }).press('Enter')
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  await page.reload()
  await expect(page.getByText('Session restored.')).toBeVisible()
  expect(await audio()).toEqual({ contexts: 0, tones: 0 })
  await page.getByRole('button', { name: 'Expand timer' }).click()
  await expect(page.getByRole('dialog', { name: 'Focus timer' })).toBeVisible()
  await expect.poll(audio).toEqual({ contexts: 1, tones: 0 })
  await page.clock.fastForward(61_000)
  const next = page.getByRole('button', { name: 'Start short break' })
  await expect(next).toBeVisible()
  await expect.poll(audio).toEqual({ contexts: 1, tones: 1 })

  await page.reload()
  await expect(next).toBeVisible()
  expect(await audio()).toEqual({ contexts: 0, tones: 0 })
  await mute.press('Space')
  await expect(mute).toBeFocused()
  await expect(mute).toHaveAttribute('aria-pressed', 'true')

  await next.click()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  await page.clock.fastForward(301_000)
  await expect(page.getByRole('button', { name: 'Start focus', exact: true })).toBeVisible()
  expect(await audio()).toEqual({ contexts: 0, tones: 0 })
  await mute.press('Enter')
  await expect(mute).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'End early' }).click()
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
  expect(await audio()).toEqual({ contexts: 1, tones: 0 })
})

for (const viewport of [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 1024, height: 768 },
  { width: 1366, height: 1024 },
]) {
  test(`Start is in reach without scrolling at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await page.goto('/focus')
    const start = await page.getByRole('button', { name: 'Start', exact: true }).boundingBox()
    if (!start) throw new Error('Start button is not on screen')
    // Phones have a bottom nav to clear; wider screens put the nav in a sidebar.
    const bottomNav = page.getByRole('navigation', { name: 'Main' }).last()
    const nav = await bottomNav.boundingBox()
    const reach = nav && nav.y > viewport.height / 2 ? nav.y : viewport.height

    expect(start.y).toBeGreaterThanOrEqual(0)
    expect(start.y + start.height).toBeLessThanOrEqual(reach)
  })
}

test('Focus choices keep whole words at 320 px and 200% text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 812 })
  await page.goto('/focus')
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
  await setTextScale(page, 2)

  const lineCount = (name: string) =>
    page.evaluate((label) => {
      const main = document.querySelector('#main')
      if (!main) return -1
      const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        const node = walker.currentNode
        if (node.textContent?.trim() !== label) continue
        const range = document.createRange()
        range.selectNodeContents(node)
        return new Set(Array.from(range.getClientRects()).map((rect) => Math.round(rect.top))).size
      }
      return -1
    }, name)

  for (const label of ['Countdown', 'Stopwatch', 'Custom']) {
    expect(await lineCount(label), `${label} on one line`).toBe(1)
  }
})
