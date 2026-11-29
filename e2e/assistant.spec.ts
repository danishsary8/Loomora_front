import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { LOCAL_API_ORIGIN } from './local-api'

test.use({ timezoneId: 'UTC', reducedMotion: 'reduce' })

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const now = '2026-11-19T03:00:00.000Z'
const user = {
  id: 'assistant-account',
  name: 'Dara',
  email: 'dara@example.test',
  has_password: true,
  email_verified_at: now,
  timezone: 'Asia/Phnom_Penh',
  survey_done: true,
}
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
}

test('Ask Loomora answers and saves a suggestion only after Add', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone-375', 'Mobile viewport scenario')
  await page.clock.setFixedTime(new Date(now))
  await page.addInitScript((account) => {
    localStorage.setItem(
      'loomora.session',
      JSON.stringify({ token: '1|assistant', expiresAt: '2099-01-01T00:00:00Z', user: account }),
    )
  }, user)

  const asked: unknown[] = []
  const created: unknown[] = []
  await page.route(`${LOCAL_API_ORIGIN}/api/v1/**`, async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/api/v1', '')
    const respond = (data: unknown, status = 200) =>
      route.fulfill({ json: { data }, status, headers: cors })
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    if (path === '/health') return route.fulfill({ json: { status: 'ok' }, headers: cors })

    switch (`${request.method()} ${path}`) {
      case 'GET /me':
        return respond(user)
      case 'GET /streak':
        return respond({ current_streak: 3, longest_streak: 5, today_counted: true })
      case 'POST /assistant/messages':
        asked.push(request.postDataJSON())
        return respond({
          reply: 'You have nothing left today. Want to add your evening run? Tap Add to save it.',
          actions: [
            {
              type: 'create_todo',
              todo: { title: 'Evening run', due_date: '2026-11-19', category: 'health' },
            },
          ],
        })
      case 'POST /todos': {
        const body = request.postDataJSON() as Record<string, unknown>
        created.push(body)
        return respond(
          {
            id: 'run',
            priority: 'normal',
            notes: null,
            parent_id: null,
            repeat_rule: null,
            next_todo_id: null,
            remind_at: null,
            done_at: null,
            overdue: false,
            old: false,
            created_at: now,
            subtasks: [],
            ...body,
          },
          201,
        )
      }
      default:
        return respond(path.startsWith('/days/') ? { text: null } : [])
    }
  })

  await page.goto('/today')
  await page.getByRole('button', { name: /Open Ask Loomora/ }).click()
  const sheet = page.getByRole('dialog', { name: 'Ask Loomora' })
  await expect(sheet).toBeVisible()

  // The offline app guide opens first and answers without the network.
  await sheet.getByLabel('Ask about the app').fill('How do streaks work?')
  await page.keyboard.press('Enter')
  await expect(sheet.getByText(/counts for your streak when you check off/)).toBeVisible()
  expect(asked).toEqual([])

  await sheet.getByRole('tab', { name: /AI planner/ }).click()
  await page.screenshot({ path: info.outputPath('assistant-empty.png') })

  await sheet.getByRole('button', { name: "What's left today?" }).click()
  await expect(sheet.getByText(/You have nothing left today/)).toBeVisible()
  expect(asked).toEqual([{ messages: [{ role: 'user', content: "What's left today?" }] }])
  expect(created).toEqual([])
  await page.screenshot({ path: info.outputPath('assistant-reply.png') })

  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()
  expect(violations).toEqual([])
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBe(0)

  await sheet.getByRole('button', { name: 'Add' }).click()
  await expect(sheet.getByRole('status').filter({ hasText: 'Added' })).toBeVisible()
  expect(created).toEqual([{ title: 'Evening run', due_date: '2026-11-19', category: 'health' }])
})
