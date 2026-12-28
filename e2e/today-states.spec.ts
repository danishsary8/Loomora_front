import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test.use({ timezoneId: 'UTC' })

test('Today distinguishes an empty schedule, an upcoming block and a finished day', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-28T08:00:00Z'))
  await page.goto('/today')
  const agenda = page.getByRole('region', { name: 'Schedule', exact: true })
  await expect(agenda.getByText('No blocks scheduled today.')).toBeVisible()
  await page.getByRole('button', { name: 'Add to my schedule', exact: true }).click()
  const editor = page.getByRole('dialog')
  await editor.getByLabel('Title').fill('Finish homework')
  await editor.getByRole('button', { name: 'Monday', exact: true }).click()
  await editor.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(editor).toBeHidden()
  await expect(page.getByRole('link', { name: 'Start focus' })).toBeVisible()
  await expect(agenda.getByText('Finish homework')).toBeVisible()
  await page.clock.setFixedTime(new Date('2026-12-28T23:55:00Z'))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByText('Nothing more today', { exact: true })).toBeVisible()
})

test('Today updates the date after midnight without a reload', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-28T23:58:00Z'))
  await page.goto('/today')
  await expect(page.getByText('Monday, December 28', { exact: true })).toBeVisible()
  await page.clock.setFixedTime(new Date('2026-12-29T00:01:00Z'))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByText('Tuesday, December 29', { exact: true })).toBeVisible()
})

test('Midnight stays readable when Today is empty and after adding a task', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('loomora.theme', 'dark'))
  await page.goto('/today')
  const add = page.getByRole('button', { name: 'Add a to-do', exact: true })
  await expect(add).toBeVisible()
  await expect(page.getByTestId('todo-list-card')).toHaveCount(0)

  async function checkContrast() {
    const result = await new AxeBuilder({ page })
      .include('#main')
      .withRules(['color-contrast'])
      .analyze()
    expect(
      result.violations.map(({ id, nodes }) => ({
        id,
        targets: nodes.map(({ target }) => target),
      })),
    ).toEqual([])
  }

  await checkContrast()
  await add.click()
  const dialog = page.getByRole('dialog', { name: 'Add a to-do' })
  await dialog.getByLabel('Title').fill('Outline the report')
  await dialog.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByTestId('todo-list-card').getByText('Outline the report')).toBeVisible()
  await expect(
    page
      .getByRole('region', { name: 'Schedule', exact: true })
      .getByRole('button', { name: 'Add to my schedule' }),
  ).toBeVisible()
  await checkContrast()
})
