import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { setTextScale } from './textScale'

// The day strip replaces the 7 columns below 768 px (tailwind md).
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 768

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']

// F-009 done-when: add an item for Mon to Fri, see it on each day (phone strip and desktop columns).
test('an item added for Monday to Friday shows on each of those days', async ({ page }) => {
  const problems: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') problems.push(msg.text())
  })
  page.on('pageerror', (err) => problems.push(err.message))

  await page.goto('/week')
  await expect(page.getByText('Build your week')).toBeVisible()
  await page.getByRole('button', { name: 'Add to my schedule' }).click()

  const sheet = page.getByRole('dialog', { name: 'Add to my schedule' })
  await sheet.getByLabel('Title').fill('Morning class')
  for (const name of WEEKDAYS) await sheet.getByRole('button', { name, exact: true }).click()
  await sheet.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(sheet).toBeHidden()

  const strip = page.getByRole('group', { name: 'Days of the week' })
  const phone = isPhone(page)
  for (const name of WEEKDAYS) {
    if (phone) await strip.getByRole('button', { name, exact: true }).click()
    const column = page.getByRole('region', { name, exact: true })
    await expect(column.getByText('Morning class')).toBeVisible()
  }

  // Weekend stays free.
  if (phone) await strip.getByRole('button', { name: 'Saturday' }).click()
  await expect(
    page.getByRole('region', { name: 'Saturday' }).getByText('Nothing planned.'),
  ).toBeVisible()

  // Survives a reload (guest storage).
  await page.reload()
  await page.locator('section[aria-label="Monday"]').waitFor({ state: 'attached' })
  if (phone) await strip.getByRole('button', { name: 'Friday' }).click()
  await expect(
    page.getByRole('region', { name: 'Friday' }).getByText('Morning class'),
  ).toBeVisible()

  expect(problems).toEqual([])
})

test('Copy day to... copies Monday onto Saturday', async ({ page }) => {
  await page.goto('/week')
  await page.getByRole('button', { name: 'Add to my schedule' }).click()
  const sheet = page.getByRole('dialog', { name: 'Add to my schedule' })
  await sheet.getByLabel('Title').fill('Study')
  await sheet.getByRole('button', { name: 'Monday', exact: true }).click()
  await sheet.getByRole('button', { name: 'Add', exact: true }).click()

  const strip = page.getByRole('group', { name: 'Days of the week' })
  const phone = isPhone(page)
  if (phone) await strip.getByRole('button', { name: 'Monday', exact: true }).click()
  await page.getByRole('button', { name: 'Copy Monday to…' }).click()
  const copy = page.getByRole('dialog', { name: 'Copy Monday to…' })
  await copy.getByRole('button', { name: 'Saturday', exact: true }).click()
  await copy.getByRole('button', { name: 'Copy', exact: true }).click()
  await expect(copy).toBeHidden()

  if (phone) await strip.getByRole('button', { name: 'Saturday' }).click()
  await expect(page.getByRole('region', { name: 'Saturday' }).getByText('Study')).toBeVisible()
})

test('no horizontal scroll and the schedule add button clears the bottom nav', async ({
  page,
}, testInfo) => {
  await page.goto('/week')
  await page.getByRole('button', { name: 'Add to my schedule' }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByLabel('Title').fill('Run')
  await sheet.getByRole('button', { name: 'Monday', exact: true }).click()
  await sheet.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(sheet).toBeHidden()

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
  const addButton = await page.getByRole('button', { name: 'Add to my schedule' }).boundingBox()
  if (!addButton) throw new Error('schedule add button not rendered')
  if (testInfo.project.name === 'phone-375') {
    const nav = await page.getByTestId('bottom-nav').boundingBox()
    if (!nav) throw new Error('bottom nav not rendered')
    expect(addButton.y + addButton.height).toBeLessThanOrEqual(nav.y)
  }
})

// UX-008: at 768 px the sidebar leaves too little room for 7 columns, so the columns keep a
// readable width and scroll inside their own box; at 1440 px all 7 fit without scrolling.
test('768 px shows a two-column overview; 1440 px shows the whole week as a time grid', async ({
  page,
}) => {
  const longTitle = 'Interdisciplinary neuroscience seminar and laboratory supervision'
  const everyDay = [...WEEKDAYS, 'Saturday', 'Sunday']
  await page.setViewportSize({ width: 768, height: 1024 })
  await page.goto('/week')
  await page.getByRole('button', { name: 'Add to my schedule' }).click()
  const sheet = page.getByRole('dialog', { name: 'Add to my schedule' })
  await sheet.getByLabel('Title').fill(longTitle)
  for (const name of everyDay) {
    await sheet.getByRole('button', { name, exact: true }).click()
  }
  await sheet.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(sheet).toBeHidden()

  const pageOverflow = () =>
    page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  await page.getByRole('button', { name: 'Week overview' }).click()
  expect(await pageOverflow()).toBeLessThanOrEqual(0)
  const [monday, tuesday] = await Promise.all(
    ['Monday', 'Tuesday'].map((name) =>
      page.getByRole('region', { name, exact: true }).boundingBox(),
    ),
  )
  if (!monday || !tuesday) throw new Error('Day cards not rendered')
  expect(tuesday.x).toBeGreaterThan(monday.x + monday.width)
  expect(tuesday.y).toBe(monday.y)
  const violations = (
    await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
  ).violations
  expect(violations.map((v) => v.id)).toEqual([])

  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(page.getByRole('region', { name: /^Week schedule/ })).toHaveCount(0)
  expect(await pageOverflow()).toBeLessThanOrEqual(0)
  for (const name of everyDay) {
    const day = page.getByRole('region', { name, exact: true })
    await expect(day).toBeVisible()
    await expect(day.getByRole('button', { name: /^Edit Interdisciplinary/ })).toBeVisible()
  }
})

test('a long title in a one-hour block still leaves its time visible in the desktop grid', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/week')
  await page.getByRole('button', { name: 'Add to my schedule' }).click()
  const sheet = page.getByRole('dialog', { name: 'Add to my schedule' })
  await sheet.getByLabel('Title').fill('Evening run with the neighbourhood running club')
  await sheet.getByRole('button', { name: 'Monday', exact: true }).click()
  await sheet.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(sheet).toBeHidden()

  const block = page
    .getByRole('region', { name: 'Monday', exact: true })
    .getByRole('button', { name: /^Edit Evening run/ })
  const time = block.getByText(/\d{2}:\d{2} to \d{2}:\d{2}/)
  const [blockBox, timeBox] = await Promise.all([block.boundingBox(), time.boundingBox()])
  if (!blockBox || !timeBox) throw new Error('block or time not rendered')
  expect(timeBox.y + timeBox.height).toBeLessThanOrEqual(blockBox.y + blockBox.height)
})

// Phones with large text (Android text scaling, browser zoom) reach 200% root text.
test('a day with a block has no sideways scroll at 320 px and 200% text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/week')
  await page.getByRole('button', { name: 'Add to my schedule' }).click()
  const sheet = page.getByRole('dialog', { name: 'Add to my schedule' })
  await sheet.getByLabel('Title').fill('Morning class')
  await sheet.getByRole('button', { name: 'Monday', exact: true }).click()
  await sheet.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(sheet).toBeHidden()
  await page
    .getByRole('group', { name: 'Days of the week' })
    .getByRole('button', { name: 'Monday', exact: true })
    .click()
  await expect(
    page.getByRole('region', { name: 'Monday' }).getByText('Morning class'),
  ).toBeVisible()

  await setTextScale(page, 2)
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow, 'overflow at 320px 200% text').toBe(0)
})

test('block titles keep room to read in the 768 px week overview', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 })
  await page.goto('/week')
  await page.getByRole('button', { name: 'Add to my schedule' }).click()
  const sheet = page.getByRole('dialog', { name: 'Add to my schedule' })
  await sheet.getByLabel('Title').fill('Math class')
  await sheet.getByRole('button', { name: 'Monday', exact: true }).click()
  await sheet.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(sheet).toBeHidden()
  await page.getByRole('button', { name: 'Week overview' }).click()

  const title = page.getByRole('region', { name: 'Monday' }).getByText('Math class')
  await expect(title).toBeVisible()
  // One line: the title column is not squeezed down to a letter or two.
  const box = await title.boundingBox()
  if (!box) throw new Error('block title not rendered')
  const lineHeight = await title.evaluate((element) =>
    parseFloat(getComputedStyle(element).lineHeight),
  )
  expect(box.height, 'Math class fits on one line').toBeLessThan(lineHeight * 1.5)
})

test('a block title grows with the reader’s text size', async ({ page }) => {
  await page.goto('/week')
  await page.getByRole('button', { name: 'Add to my schedule' }).click()
  const sheet = page.getByRole('dialog', { name: 'Add to my schedule' })
  await sheet.getByLabel('Title').fill('Morning class')
  await sheet.getByRole('button', { name: 'Monday', exact: true }).click()
  await sheet.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(sheet).toBeHidden()
  if (isPhone(page)) {
    await page
      .getByRole('group', { name: 'Days of the week' })
      .getByRole('button', { name: 'Monday', exact: true })
      .click()
  }
  const title = page.getByRole('region', { name: 'Monday' }).getByText('Morning class')
  const titleSize = () =>
    title.evaluate((element) => parseFloat(getComputedStyle(element).fontSize))

  const normal = await titleSize()
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%'
  })
  await expect.poll(titleSize).toBe(normal * 2)
})

test('overlapping blocks never stack their titles letter by letter in the desktop grid', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/today')
  for (const line of [
    'Mathematics 9am-10am mon',
    'Physics lab 9am-10am mon',
    'Chemistry 9:30am-10:30am mon',
    'Biology review 9am-11am mon',
  ]) {
    await page.getByLabel('Quick add').fill(line)
    await page.getByLabel('Quick add').press('Enter')
    const sheet = page.getByRole('dialog', { name: 'Add to my schedule' })
    await sheet.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(sheet).toBeHidden()
  }
  await page.goto('/week')
  const monday = page.getByRole('region', { name: 'Monday', exact: true })
  const cards = monday.getByRole('button', { name: /^Edit / })
  await expect(cards).toHaveCount(4)

  // Each title keeps to one line: a narrow lane cuts it short instead of breaking every letter.
  const titleLines = await cards.evaluateAll((buttons) =>
    buttons.map((button) => {
      const title = button.querySelector('span span span')
      if (!(title instanceof HTMLElement)) return -1
      return Math.round(title.offsetHeight / parseFloat(getComputedStyle(title).lineHeight))
    }),
  )
  expect(titleLines).toEqual([1, 1, 1, 1])

  // Pointing at a narrow block widens it so the whole title can be read.
  const biology = monday.getByRole('button', { name: /^Edit Biology review/ })
  await biology.hover()
  await expect
    .poll(async () => (await biology.boundingBox())?.width ?? 0)
    .toBeGreaterThanOrEqual(112)
})
