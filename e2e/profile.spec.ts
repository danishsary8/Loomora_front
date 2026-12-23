import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { setTextScale } from './textScale'

test.use({ reducedMotion: 'reduce', serviceWorkers: 'block' })

const WIDTHS = [320, 375, 390, 768, 1024, 1440]
const notifications = [
  ['unsupported', 'This browser does not support push notifications.'],
  ['needs-install', 'Install Loomora on your Home Screen to get reminders.'],
  ['blocked', 'Notifications are blocked in your browser settings.'],
  ['off', 'Off on this device'],
  ['on', 'On for this device'],
] as const

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  return errors
}

/** Signs in a mocked account and records every write the screen sends. */
async function mockAccount(page: Page) {
  const writes: string[] = []
  await page.addInitScript(() => {
    localStorage.setItem(
      'loomora.session',
      JSON.stringify({
        token: '1|e2e',
        expiresAt: '2099-01-01T00:00:00Z',
        user: {
          id: 'e2e-profile',
          name: 'Sokha',
          email: 'sokha.with.a.rather.long.address@example.test',
          has_password: true,
          email_verified_at: null,
          timezone: 'Asia/Phnom_Penh',
          time_format: '24h',
          week_starts_on: 1,
          survey_done: true,
          goal: null,
          heard_from: null,
          current_streak: 4,
          longest_streak: 4,
          created_at: '2026-10-24T03:00:00Z',
        },
      }),
    )
  })
  await page.route(/\/api\//, async (route) => {
    const request = route.request()
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': '*',
    }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (request.method() !== 'GET') {
      writes.push(`${request.method()} ${new URL(request.url()).pathname}`)
      return route.fulfill({ status: 503, headers, json: { message: 'Not in this test' } })
    }
    const path = new URL(request.url()).pathname
    const data = path.endsWith('/streak')
      ? { current_streak: 4, longest_streak: 4, today_counted: true }
      : []
    return route.fulfill({ headers, json: { data } })
  })
  return writes
}

for (const [state, copy] of notifications) {
  test(`Profile notifications show the ${state} state`, async ({ page }, info) => {
    test.skip(info.project.name !== 'phone-375', 'Mobile viewport scenario')
    await mockAccount(page)
    await page.addInitScript((mode) => {
      const endpoint = 'https://fcm.googleapis.com/fcm/send/mock'
      const subscription = {
        endpoint,
        toJSON: () => ({ keys: { p256dh: 'public', auth: 'auth' } }),
        unsubscribe: async () => true,
      }
      const notification = {
        permission: mode === 'blocked' ? 'denied' : mode === 'on' ? 'granted' : 'default',
        requestPermission: async () => {
          sessionStorage.setItem('push-permission-requested', 'true')
          notification.permission = 'granted'
          return 'granted'
        },
      }
      Object.defineProperty(window, 'Notification', { value: notification, configurable: true })
      Object.defineProperty(window, 'PushManager', {
        configurable: true,
        value: mode === 'unsupported' ? undefined : { supportedContentEncodings: ['aes128gcm'] },
      })
      if (mode === 'needs-install') {
        Object.defineProperty(navigator, 'userAgent', { value: 'iPhone', configurable: true })
      }
      const saved =
        mode === 'on'
          ? caches.open('loomora-push').then((cache) =>
              cache.put(
                '/.loomora/push-device',
                Response.json({
                  endpoint,
                  accountId: 'e2e-profile',
                  expiresAt: '2099-01-01T00:00:00Z',
                }),
              ),
            )
          : Promise.resolve()
      Object.defineProperty(navigator, 'serviceWorker', {
        configurable: true,
        value: {
          getRegistration: async () => {
            await saved
            return {
              active: {},
              pushManager: {
                getSubscription: async () => (mode === 'on' ? subscription : null),
                subscribe: async () => subscription,
              },
            }
          },
          register: async () => Promise.reject(new Error('Worker registration mocked')),
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        },
      })
    }, state)
    await page.route('**/push/public-key', (route) =>
      route.fulfill({
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': '*',
        },
        json: { data: { key: 'AQID' } },
      }),
    )
    await page.route('**/push/subscriptions', (route) =>
      route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': '*',
          'access-control-allow-methods': '*',
        },
      }),
    )
    await page.goto('/profile')

    await expect(page.getByText(copy)).toBeVisible()
    expect(
      await page.evaluate(() => sessionStorage.getItem('push-permission-requested')),
    ).toBeNull()
    if (state === 'off') {
      await page.getByRole('switch', { name: 'Notifications', checked: false }).click()
      await expect(page.getByRole('switch', { name: 'Notifications', checked: true })).toBeVisible()
      expect(await page.evaluate(() => sessionStorage.getItem('push-permission-requested'))).toBe(
        'true',
      )
    }
  })
}

/** Page overflow and the smallest visible button in the main area, in CSS px. */
function measure(page: Page) {
  return page.evaluate(() => {
    const heights = Array.from(document.querySelectorAll('main button'))
      .map((button) => button.getBoundingClientRect())
      .filter((box) => box.width > 0 && box.height > 0)
      .map((box) => box.height)
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      smallestButton: Math.min(...heights),
    }
  })
}

async function sweep(page: Page) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 })
    const { overflow, smallestButton } = await measure(page)
    expect(overflow, `overflow at ${width} px`).toBe(0)
    expect(smallestButton, `smallest button at ${width} px`).toBeGreaterThanOrEqual(44)
  }
  await page.setViewportSize({ width: 375, height: 812 })
  await setTextScale(page, 2)
  expect((await measure(page)).overflow, 'overflow at 200% text').toBe(0)
  await setTextScale(page, 1)
}

test('guest Profile keeps the device notice, settings and feedback across widths', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'phone-375', 'Mobile viewport scenario')
  const errors = watchErrors(page)
  await page.goto('/profile')

  await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible()
  await expect(
    page.getByText('Create an account to get reminders when Loomora is closed.'),
  ).toBeVisible()
  await expect(page.getByText('You are using Loomora as a guest on this device.')).toBeVisible()
  const notice = page.getByRole('region', { name: 'Keep your plan safe' })
  await expect(notice.getByRole('button', { name: 'Create a free account' })).toBeVisible()
  await expect(notice.getByRole('link', { name: 'Already have an account? Sign in' })).toBeVisible()
  await expect(page.getByText('0 days')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save settings' })).toBeDisabled()
  await expect(page.getByRole('region', { name: 'Account actions' })).toHaveCount(0)

  const feedback = page.getByRole('region', { name: 'Help' }).getByRole('button', {
    name: 'Send feedback',
  })
  await feedback.press('Enter')
  const sheet = page.getByRole('dialog', { name: 'Send feedback' })
  await expect(sheet.getByRole('button', { name: 'Send' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(sheet).toBeHidden()
  await expect(feedback).toBeFocused()

  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(violations).toEqual([])
  await sweep(page)
  expect(errors).toEqual([])
})

test('a guest downloads everything on the device as a file, even offline', async ({
  page,
  context,
}, info) => {
  test.skip(info.project.name !== 'phone-375', 'Mobile viewport scenario')
  const errors = watchErrors(page)
  await page.goto('/profile')
  await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible()
  // Going offline while the other screens still load in the background logs console errors.
  await page.waitForLoadState('networkidle')
  await context.setOffline(true)

  const row = page
    .getByRole('region', { name: 'Data export' })
    .getByRole('button', { name: 'Download my data' })
  await expect(row).toHaveAccessibleDescription('One file with everything on this device.')
  const box = await row.boundingBox()
  expect(box?.height).toBeGreaterThanOrEqual(44)

  const [download] = await Promise.all([page.waitForEvent('download'), row.click()])
  await expect(
    page.getByRole('status').filter({ hasText: 'Your file is downloading.' }),
  ).toBeVisible()
  expect(download.suggestedFilename()).toMatch(/^loomora-data-\d{4}-\d{2}-\d{2}\.json$/)
  const file = JSON.parse(await readDownload(await download.createReadStream()))
  expect(file).toMatchObject({ app: 'Loomora', format_version: 1, account: null, feedback: [] })
  expect(Object.keys(file)).toHaveLength(15)

  await context.setOffline(false)
  expect(errors).toEqual([])
})

async function readDownload(stream: NodeJS.ReadableStream): Promise<string> {
  let text = ''
  for await (const chunk of stream) text += chunk.toString()
  return text
}

test('account Profile keeps editing and guarded account actions without writing', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'phone-375', 'Mobile viewport scenario')
  const errors = watchErrors(page)
  const writes = await mockAccount(page)
  await page.goto('/profile')

  await expect(page.getByText('Your streak, settings and account.')).toBeVisible()
  await expect(page.getByText('4 days')).toBeVisible()
  await expect(page.getByText('Your email is not confirmed yet.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Keep your plan safe' })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Your data' })).toHaveCount(0)

  const name = page.getByLabel('Name')
  await expect(name).toHaveValue('Sokha')
  const save = page.getByRole('button', { name: 'Save changes' })
  await expect(save).toBeDisabled()
  await name.fill('Sokha Chan')
  await expect(save).toBeEnabled()
  await name.fill('Sokha')
  await expect(save).toBeDisabled()
  await expect(page.getByRole('group', { name: 'Display settings' })).toBeVisible()

  const actions = page.getByRole('region', { name: 'Account actions' })
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
  const remove = actions.getByRole('button', { name: 'Delete my account' })
  await remove.press('Enter')
  const sheet = page.getByRole('dialog', { name: 'Delete your account' })
  await expect(sheet.getByText(/This deletes your account/)).toBeVisible()
  await sheet.getByRole('button', { name: 'Delete everything' }).click()
  await expect(sheet.getByText('Enter your password.')).toBeVisible()
  await sheet.getByRole('button', { name: 'Cancel' }).click()
  await expect(sheet).toBeHidden()
  await expect(remove).toBeFocused()

  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(violations).toEqual([])
  await sweep(page)
  expect(writes).toEqual([])
  expect(errors).toEqual([])
})
