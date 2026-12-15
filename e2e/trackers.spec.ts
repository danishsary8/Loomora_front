import { expect, test } from '@playwright/test'

// Life dashboard trackers (2026-12-15): a guest logs the day and ticks a habit; both survive a reload.
test('guest logs water, mood, energy and a habit, and they survive a reload', async ({ page }) => {
  const problems: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.push(msg.text())
  })
  page.on('pageerror', (err) => problems.push(err.message))

  await page.goto('/today')
  const trackers = page.getByRole('region', { name: 'Trackers' })
  await trackers.getByRole('button', { name: 'Add a glass of water' }).click()
  await trackers.getByRole('button', { name: 'Add a glass of water' }).click()
  await trackers.getByRole('button', { name: 'Bright' }).click()
  await trackers.getByRole('button', { name: '3' }).click()

  const habits = page.getByRole('region', { name: 'Habits' })
  const newHabit = habits.getByRole('textbox', { name: 'New habit' })
  await newHabit.fill('Walk 10 minutes')
  await newHabit.press('Enter')
  await expect(habits.getByText('Walk 10 minutes')).toBeVisible()
  await habits.getByRole('button', { name: 'Done editing habits' }).click()
  await habits.getByText('Walk 10 minutes').click()
  await expect(habits.getByRole('checkbox', { name: 'Walk 10 minutes' })).toBeChecked()

  await page.reload()
  await expect(trackers.getByText('2 of 8 glasses')).toBeVisible()
  await expect(trackers.getByRole('button', { name: 'Bright' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(trackers.getByRole('button', { name: '3' })).toHaveAttribute('aria-pressed', 'true')
  await expect(habits.getByRole('checkbox', { name: 'Walk 10 minutes' })).toBeChecked()
  expect(problems).toEqual([])
})
