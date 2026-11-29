import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test.use({ timezoneId: 'Asia/Phnom_Penh', reducedMotion: 'reduce' })

test('guest intentions pin, edit, persist offline, cap at five and change local date on Today', async ({
  page,
  context,
}, info) => {
  test.skip(info.project.name !== 'phone-375', 'Mobile viewport scenario')
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.clock.install({ time: new Date('2026-11-19T16:55:00Z') })
  await page.goto('/today')
  const add = page.getByRole('textbox', { name: 'Add an intention' })
  const list = page.getByRole('list', { name: 'Your intentions for today' })
  const saved = page.getByText('Saved', { exact: true })
  await expect(add).toBeEnabled()

  await context.setOffline(true)
  for (const text of ['Drink water 3L', 'Finish my study notes']) {
    await add.fill(text)
    await add.press('Enter')
  }
  await page.clock.runFor(601)
  await expect(saved).toBeVisible()
  await expect(list.getByRole('listitem')).toHaveText(['Drink water 3L', 'Finish my study notes'])
  await context.setOffline(false)
  await page.reload()
  await expect(list.getByRole('listitem')).toHaveText(['Drink water 3L', 'Finish my study notes'])

  await page.getByRole('button', { name: 'Edit “Finish my study notes”' }).click()
  const edit = page.getByRole('textbox', { name: 'Edit “Finish my study notes”' })
  await edit.fill('Review my study notes')
  await edit.press('Enter')
  await expect(saved).toBeVisible()
  await page.reload()
  await expect(list.getByRole('listitem')).toHaveText(['Drink water 3L', 'Review my study notes'])

  for (const text of ['Three', 'Four', 'Five']) {
    await add.fill(text)
    await add.press('Enter')
  }
  await expect(add).toBeHidden()
  await expect(page.getByText(/That's 5/)).toBeVisible()

  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(violations).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)

  for (const text of ['Drink water 3L', 'Review my study notes', 'Three', 'Four', 'Five']) {
    await page.getByRole('button', { name: `Remove “${text}”` }).click()
  }
  await expect(list).toBeHidden()
  await expect(saved).toBeVisible()
  await page.reload()
  await expect(add).toBeEnabled()
  await expect(list).toBeHidden()

  await page.clock.pauseAt(new Date('2026-11-19T16:59:59.800Z'))
  await add.fill('Before midnight')
  await page.clock.runFor(200)
  await page.clock.resume()
  await expect(add).toBeEnabled()
  await expect(add).toHaveValue('')
  await page.clock.runFor(600)
  await add.fill('After midnight')
  await add.press('Enter')
  await expect(saved).toBeVisible()
  await page.clock.setSystemTime(new Date('2026-11-19T16:56:00Z'))
  await page.reload()
  await expect(list.getByRole('listitem')).toHaveText(['Before midnight'])
  expect(errors).toEqual([])
})
