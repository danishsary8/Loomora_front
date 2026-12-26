import { expect, test } from '@playwright/test'

test('Today hides wellness trackers and still saves habits', async ({ page }) => {
  const problems: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.push(msg.text())
  })
  page.on('pageerror', (err) => problems.push(err.message))

  await page.goto('/today')
  await expect(page.getByRole('region', { name: 'Trackers' })).toHaveCount(0)

  const habits = page.getByRole('region', { name: 'Habits' })
  const newHabit = habits.getByRole('textbox', { name: 'New habit' })
  await newHabit.fill('Walk 10 minutes')
  await newHabit.press('Enter')
  await expect(habits.getByText('Walk 10 minutes')).toBeVisible()
  await habits.getByRole('button', { name: 'Done editing habits' }).click()
  await habits.getByText('Walk 10 minutes').click()
  await expect(habits.getByRole('checkbox', { name: 'Walk 10 minutes' })).toBeChecked()

  await page.reload()
  await expect(habits.getByRole('checkbox', { name: 'Walk 10 minutes' })).toBeChecked()
  expect(problems).toEqual([])
})
