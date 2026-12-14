import { expect, test, type Page } from '@playwright/test'

/** How many to-dos are saved as done in the guest database. */
function countDoneTodos(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('loomora-guest')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const read = open.result.transaction('todos').objectStore('todos').getAll()
          read.onerror = () => reject(read.error)
          read.onsuccess = () => {
            open.result.close()
            resolve((read.result as { done_at: string | null }[]).filter((t) => t.done_at).length)
          }
        }
      }),
  )
}

// F-006 done-when: add a to-do, check it off, reload, it is still there (guest, IndexedDB).
test('guest adds a to-do, checks it off, and it survives a reload', async ({ page }) => {
  const problems: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') problems.push(msg.text())
  })
  page.on('pageerror', (err) => problems.push(err.message))

  // First visit: landing → "Try it now" → empty Today, no signup (US-1.1).
  await page.goto('/')
  await page.getByRole('link', { name: 'Try it now' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add to my schedule' })).toBeEnabled()

  // Add (US-2.1): sheet opens with the title focused.
  await page.getByRole('button', { name: 'Add a to-do' }).click()
  const sheet = page.getByRole('dialog', { name: 'Add a to-do' })
  const title = sheet.getByLabel('Title')
  await expect(title).toBeFocused()
  await title.fill('Read chapter 3')
  await sheet.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(sheet).toBeHidden()

  const checkbox = page.getByRole('checkbox', { name: 'Mark “Read chapter 3” done' })
  await expect(checkbox).not.toBeChecked()
  await expect(page.getByRole('progressbar', { name: '0 of 1 done' })).toBeVisible()

  // Check off (US-2.2): tap the row, stamp appears, ring updates.
  await page.getByText('Read chapter 3').click()
  await expect(checkbox).toBeChecked()
  await expect(page.getByText('Done!')).toBeVisible()
  await expect(page.getByRole('progressbar', { name: '1 of 1 done' })).toBeVisible()

  // Reload: still there and still done (US-1.1 data stays on the device).
  await expect.poll(() => countDoneTodos(page)).toBe(1)
  await page.reload()
  await expect(page.getByRole('checkbox', { name: 'Mark “Read chapter 3” done' })).toBeChecked()
  await expect(page.getByRole('progressbar', { name: '1 of 1 done' })).toBeVisible()

  // Un-check survives a reload too. The row updates at once, so wait until the change is
  // saved in IndexedDB before reloading.
  await page.getByText('Read chapter 3').click()
  await expect.poll(() => countDoneTodos(page)).toBe(0)
  await page.reload()
  await expect(page.getByRole('checkbox', { name: 'Mark “Read chapter 3” done' })).not.toBeChecked()

  expect(problems).toEqual([])
})

test('the floating + adds more to-dos and sits clear of the bottom nav', async ({
  page,
}, testInfo) => {
  await page.goto('/today')
  await page.getByRole('button', { name: 'Add a to-do' }).click()
  await page.getByRole('dialog').getByLabel('Title').fill('First')
  await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByText('First')).toBeVisible()

  const fab = page.getByRole('button', { name: 'Add a to-do' })
  await expect(fab).toBeVisible()
  const fabBox = await fab.boundingBox()
  if (!fabBox) throw new Error('floating + not rendered')
  expect(fabBox.width).toBeGreaterThanOrEqual(44)
  if (testInfo.project.name === 'phone-375') {
    const navBox = await page.getByTestId('bottom-nav').boundingBox()
    if (!navBox) throw new Error('bottom nav not rendered')
    expect(fabBox.y + fabBox.height).toBeLessThanOrEqual(navBox.y)
  }

  await fab.click()
  await page.getByRole('dialog').getByLabel('Title').fill('Second')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Second')).toBeVisible()
  await expect(page.getByRole('progressbar', { name: '0 of 2 done' })).toBeVisible()
})

test('the last row can scroll clear of the floating +', async ({ page }) => {
  await page.goto('/today')
  for (const title of ['One', 'Two', 'Three', 'Four', 'Five', 'Six']) {
    await page.getByRole('button', { name: 'Add a to-do' }).click()
    await page.getByRole('dialog').getByLabel('Title').fill(title)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog')).toBeHidden()
  }
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const lastRow = await page.getByTestId('todo-row').last().boundingBox()
  const fab = await page.getByRole('button', { name: 'Add a to-do' }).boundingBox()
  if (!lastRow || !fab) throw new Error('row or floating + not rendered')
  expect(lastRow.y + lastRow.height).toBeLessThanOrEqual(fab.y)
})

test('guest deletes a to-do, undo restores it, and delete without undo keeps it deleted (F-022)', async ({
  page,
}) => {
  await page.goto('/today')
  await page.getByRole('button', { name: 'Add a to-do' }).click()
  await page.getByRole('dialog').getByLabel('Title').fill('Task to delete')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeHidden()
  const checkbox = page.getByRole('checkbox', { name: 'Mark “Task to delete” done' })
  await expect(checkbox).toBeVisible()

  // Click delete button
  await page.getByRole('button', { name: 'Delete “Task to delete”' }).click()

  // To-do is removed from view and undo toast is shown
  await expect(checkbox).toBeHidden()
  await expect(page.getByText('Deleted “Task to delete”')).toBeVisible()
  const undoButton = page.getByRole('button', { name: 'Undo' })
  await expect(undoButton).toBeVisible()

  // Click Undo: to-do returns to the list
  await undoButton.click()
  await expect(checkbox).toBeVisible()
  await expect(page.getByText('Deleted “Task to delete”')).toBeHidden()

  // Delete again without clicking Undo
  await page.getByRole('button', { name: 'Delete “Task to delete”' }).click()
  await expect(checkbox).toBeHidden()

  // Reload page: to-do remains deleted
  await page.reload()
  await expect(checkbox).toBeHidden()
})

/** True when the element is fully on screen above the phone bottom nav. */
async function isInReach(page: Page, name: string, role: 'button' | 'checkbox'): Promise<boolean> {
  const box = await page.getByRole(role, { name }).first().boundingBox()
  const nav = await page.getByTestId('bottom-nav').boundingBox()
  if (!box || !nav) throw new Error(`${name} or the bottom nav is not rendered`)
  return box.y >= 0 && box.y + box.height <= nav.y
}

test('a first-time guest on a small phone sees both first actions without scrolling', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('/today')
  await expect(page.getByRole('button', { name: 'Add to my schedule' })).toBeVisible()

  expect(await isInReach(page, 'Add a to-do', 'button')).toBe(true)
  expect(await isInReach(page, 'Add to my schedule', 'button')).toBe(true)
})

test('a guest with to-dos sees the first one without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/today')
  await page.getByRole('button', { name: 'Add a to-do' }).click()
  await page.getByRole('dialog').getByLabel('Title').fill('Buy rice')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.evaluate(() => window.scrollTo(0, 0))

  expect(await isInReach(page, 'Buy rice', 'checkbox')).toBe(true)
})

test('the end of the page scrolls clear of the floating +', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('/today')
  await page.getByRole('button', { name: 'Add a to-do' }).click()
  await page.getByRole('dialog').getByLabel('Title').fill('Buy rice')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))

  const signIn = await page.getByRole('link', { name: 'Sign in' }).boundingBox()
  const fab = await page.getByRole('button', { name: 'Add a to-do' }).boundingBox()
  if (!signIn || !fab) throw new Error('Sign in or floating + not rendered')
  expect(signIn.y + signIn.height).toBeLessThanOrEqual(fab.y)
})

// A to-do title stays readable in the narrow Today column of a landscape tablet.
for (const viewport of [
  { width: 1024, height: 768 },
  { width: 1024, height: 1366 },
  { width: 360, height: 640 },
]) {
  test(`to-do titles keep room to read at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await page.goto('/today')
    await page.getByRole('button', { name: 'Add a to-do' }).first().click()
    const sheet = page.getByRole('dialog', { name: 'Add a to-do' })
    await sheet.getByLabel('Title').fill('Read chapter 4 of Biology')
    await sheet.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(sheet).toBeHidden()

    // The column the title wraps in, not the wrapped text itself.
    const column = await page
      .getByText('Read chapter 4 of Biology')
      .locator('xpath=..')
      .boundingBox()
    if (!column) throw new Error('to-do title is not on screen')
    expect(column.width).toBeGreaterThanOrEqual(100)
  })
}
