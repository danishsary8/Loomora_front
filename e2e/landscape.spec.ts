import { expect, test } from '@playwright/test'

test('the landscape is keyboard accessible and persists on this device', async ({ page }) => {
  await page.goto('/profile')
  const auto = page.getByRole('radio', { name: 'Auto', exact: true })
  await expect(auto).toBeChecked()
  await auto.focus()
  await page.keyboard.press('ArrowRight')
  const dawn = page.getByRole('radio', { name: 'Dawn' })
  await expect(dawn).toBeChecked()
  await page.reload()
  await expect(dawn).toBeChecked()
  await dawn.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(auto).toBeChecked()
})
