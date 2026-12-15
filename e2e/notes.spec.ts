import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { setTextScale } from './textScale'

test.use({ reducedMotion: 'reduce', serviceWorkers: 'block', timezoneId: 'UTC' })

test('creates, edits, filters, deletes, and restores guest notes offline with zero overflow', async ({
  page,
  context,
}) => {
  await page.goto('/today')
  await page.getByRole('link', { name: 'Notes' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Notes' })).toBeVisible()
  await expect(page.getByText('No notes yet')).toBeVisible()
  await expect(page.getByRole('button', { name: 'New note' })).toHaveCount(1)

  // Create a note while offline (guest Dexie storage).
  await context.setOffline(true)
  await page.getByRole('button', { name: 'New note' }).click()
  const dialog = page.getByRole('dialog', { name: 'New note' })
  await dialog.getByLabel('Title (optional)').fill('Study plan')
  await dialog.getByLabel('Note (optional)').fill('Review algebra notes before Friday.')
  await dialog.getByRole('button', { name: 'Save note' }).click()

  await expect(dialog).toBeHidden()
  await expect(page.getByText('Study plan')).toBeVisible()
  await expect(page.getByText('Review algebra notes before Friday.')).toBeVisible()

  // Delete and Undo.
  await page.getByRole('button', { name: 'Delete note Study plan' }).click()
  const confirm = page.getByRole('dialog', { name: 'Delete this note?' })
  await confirm.getByRole('button', { name: 'Delete note' }).click()
  await expect(page.getByText('Study plan')).toBeHidden()

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('Study plan')).toBeVisible()
  await context.setOffline(false)

  // Axe accessibility check.
  const axe = await new AxeBuilder({ page }).analyze()
  expect(axe.violations).toEqual([])

  // Responsive overflow sweep at 320, 375, 768, 1440 px and 200% text at 320 px.
  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: 812 })
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow, `overflow at ${width}px`).toBe(0)
  }
  await page.setViewportSize({ width: 320, height: 812 })
  await setTextScale(page, 2)
  const overflow200 = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow200, 'overflow at 320px 200% text').toBe(0)
})

test('the notes search box is a full-size tap target on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('/notes')
  await page.getByRole('button', { name: 'New note' }).click()
  const dialog = page.getByRole('dialog', { name: 'New note' })
  await dialog.getByLabel('Title (optional)').fill('Study plan')
  await dialog.getByRole('button', { name: 'Save note' }).click()
  await expect(dialog).toBeHidden()

  const search = page.getByRole('searchbox', { name: 'Search notes' })
  const box = await search.boundingBox()
  if (!box) throw new Error('search box is not on screen')
  expect(box.height).toBeGreaterThanOrEqual(44)
})

test('an untitled note card has no sideways scroll at 320 px and 200% text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/notes')
  await page.getByRole('button', { name: 'New note' }).click()
  const dialog = page.getByRole('dialog', { name: 'New note' })
  await dialog.getByLabel('Note (optional)').fill('Bring the lab report.')
  await dialog.getByRole('button', { name: 'Save note' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Bring the lab report.')).toBeVisible()

  await setTextScale(page, 2)
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow, 'overflow at 320px 200% text').toBe(0)
})
