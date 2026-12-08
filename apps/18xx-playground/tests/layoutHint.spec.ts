import { expect, test, type Page } from '@playwright/test'
import { storedFamilyPreference } from './preferenceStorage.js'

const hint = (page: Page) => page.getByRole('region', { name: 'Arrange the table your way' })
const panel = (page: Page) => page.getByRole('dialog', { name: 'Display', exact: true })
const gear = (page: Page) => page.getByRole('button', { name: 'Display', exact: true })

async function expectSeenForGood(page: Page) {
    await expect(hint(page)).toHaveCount(0)
    await expect.poll(() => storedFamilyPreference(page, 'layoutHintSeen')).toBe(true)
    await page.reload()
    await expect(gear(page)).toBeVisible()
    await expect(hint(page)).toHaveCount(0)
}

test('points at the layouts until the player opens them from it', async ({ page }) => {
    await page.goto('/table')
    await expect(hint(page)).toBeVisible()
    await page.reload()
    await hint(page).getByRole('button', { name: 'See the layouts' }).click()
    await expect(panel(page).getByRole('tab', { name: 'Layout' })).toHaveAttribute(
        'aria-selected',
        'true'
    )
    await page.keyboard.press('Escape')
    await expect(panel(page)).toBeHidden()
    await expectSeenForGood(page)
})

test('goes when dismissed, leaving focus on the gear', async ({ page }) => {
    await page.goto('/table')
    await hint(page).getByRole('button', { name: 'Got it' }).press('Enter')
    await expect(gear(page)).toBeFocused()
    await expect(panel(page)).toBeHidden()
    await expectSeenForGood(page)
})

test('goes when the player finds the gear, and never shows on a narrow screen', async ({
    page
}) => {
    await page.setViewportSize({ width: 800, height: 960 })
    await page.goto('/table')
    await gear(page).click()
    await page.keyboard.press('Escape')
    await expect(hint(page)).toHaveCount(0)
    await page.setViewportSize({ width: 1280, height: 960 })
    await gear(page).click()
    await expect(panel(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expectSeenForGood(page)
})
