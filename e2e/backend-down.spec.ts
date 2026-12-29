import { expect, test, type Page, type Route } from '@playwright/test'

// F-019: in account mode a dead API shows a banner; Retry brings the screens back.
const API = /\/api\//
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
}

const USER = {
  id: '9f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f',
  name: 'sokha',
  email: 'sokha@example.com',
  has_password: true,
  email_verified_at: null,
  timezone: 'Asia/Phnom_Penh',
  goal: null,
  heard_from: null,
  survey_done: true,
  current_streak: 0,
  longest_streak: 0,
  created_at: '2026-10-24T03:00:00Z',
}

async function signedInPage(page: Page) {
  await page.addInitScript((user) => {
    localStorage.setItem(
      'loomora.session',
      JSON.stringify({ token: '1|e2e', expiresAt: '2099-01-01T00:00:00Z', user }),
    )
  }, USER)
}

function answer(route: Route) {
  if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
  const isHealth = route.request().url().includes('/health')
  const body = isHealth
    ? { status: 'ok' }
    : {
        data: route.request().url().includes('/streak')
          ? { current_streak: 0, longest_streak: 0, today_counted: false }
          : route.request().url().endsWith('/intentions')
            ? { items: [] }
            : [],
      }
  return route.fulfill({ json: body, headers: CORS })
}

test.describe('backend down', () => {
  test('banner appears when the API is unreachable and goes after Retry', async ({ page }) => {
    await signedInPage(page)
    await page.route(API, (route) => route.abort())
    await page.goto('/today')

    const banner = page.getByText(/We cannot reach Loomora/)
    await expect(banner).toBeVisible()
    await expect(page.getByText(/sync/i)).toHaveCount(0)

    await page.unroute(API)
    await page.route(API, answer)
    await page.getByRole('button', { name: 'Retry', exact: true }).click()
    await expect(banner).toBeHidden()
  })

  test('an unknown URL shows the 404 page', async ({ page }) => {
    await page.goto('/no/such/page')
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
    await expect(page.getByRole('link', { name: /Today/ })).toBeVisible()
  })

  test('guests never call the API', async ({ page }) => {
    const calls: string[] = []
    page.on('request', (request) => {
      if (API.test(request.url())) calls.push(request.url())
    })
    await page.route(API, (route) => route.abort())
    await page.goto('/today')
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible()
    await expect(page.getByText(/We cannot reach Loomora/)).toHaveCount(0)
    expect(calls).toEqual([])
  })
})

test('signed-in landing wakes the database without sending a token', async ({ page }) => {
  await signedInPage(page)
  await page.route(API, answer)
  const warm = page.waitForRequest((req) => req.url().endsWith('/health?deep=1'))
  await page.goto('/')
  expect((await warm).headers().authorization).toBeUndefined()
})

test('signed-in Today starts one list request before the page module finishes', async ({
  page,
}) => {
  await signedInPage(page)
  let lists = 0
  await page.route(API, (route) => {
    const req = route.request()
    if (req.method() === 'GET' && req.url().includes('/todos?date=')) lists++
    return answer(route)
  })
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(/\/TodayPage[.-].*/, async (route) => {
    await gate
    await route.continue()
  })
  try {
    await page.goto('/today', { waitUntil: 'commit' })
    await expect.poll(() => lists).toBe(1)
  } finally {
    release()
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible()
  expect(lists).toBe(1)
})

test('Today explains a slow first load and renders the day once the API answers', async ({
  page,
}) => {
  await signedInPage(page)
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(API, async (route) => {
    if (route.request().method() !== 'OPTIONS' && route.request().url().includes('/schedule/day')) {
      await gate
    }
    await answer(route)
  })
  await page.goto('/today')
  const loading = page.getByRole('status').filter({ hasText: 'Loading your day…' })
  try {
    await expect(loading).toBeVisible()
    await expect(loading).toContainText(
      'Please wait. The first load can take about a minute if the server is waking up.',
    )
    await expect(page.getByText('No blocks scheduled today.')).toHaveCount(0)
  } finally {
    release()
  }
  await expect(loading).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Add a to-do' })).toBeVisible()
  await expect(page.getByText('No blocks scheduled today.')).toBeVisible()
})

test('a signed-in first visit recovers when the database wakes up', async ({ page }) => {
  await signedInPage(page)
  let ready = false
  await page.route(API, (route) => {
    if (route.request().method() === 'OPTIONS') return answer(route)
    return ready ? answer(route) : route.fulfill({ status: 503, headers: CORS })
  })
  await page.goto('/today')
  const banner = page.getByText(/We cannot reach Loomora/)
  await expect(banner).toBeVisible()
  const probe = page.waitForRequest((request) => request.url().endsWith('/health?deep=1'))
  ready = true
  expect((await probe).headers().authorization).toBeUndefined()
  await expect(banner).toBeHidden()
  await expect(page.getByRole('button', { name: 'Add a to-do' })).toBeVisible()
})

test('a fresh visitor can try the app while the backend is down', async ({ page }) => {
  await page.route(API, (route) => route.abort())
  await page.goto('/')
  await page.getByRole('link', { name: 'Try it now' }).click()
  await page.getByRole('button', { name: 'Add a to-do' }).click()
  const editor = page.getByRole('dialog')
  await editor.getByLabel('Title').fill('Try Loomora')
  await editor.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(editor).toBeHidden()
  await page.reload()
  await expect(page.getByText('Try Loomora', { exact: true })).toBeVisible()
  await expect(page.getByText(/We cannot reach Loomora/)).toHaveCount(0)
})
