import { expect, test, type Locator, type Page } from '@playwright/test'
import { storedFamilyPreference } from './preferenceStorage.js'

// A player who has arranged nothing starts in Big Board, which has two strips.
async function openTable(page: Page) {
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto('/table')
    await page.getByLabel('Position', { exact: true }).selectOption('trading')
    await expect(strip(page, 'Operating Order')).toBeVisible()
}
const strip = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const menu = (page: Page) => page.locator('.widget-menu:popover-open')
async function openMenuOver(page: Page, content: Locator) {
    const box = await content.boundingBox()
    if (!box) throw new Error('The pane is not shown')
    await page.mouse.click(box.x + box.width + 20, box.y + box.height / 2)
    await expect(menu(page)).toBeVisible()
}
async function height(locator: Locator) {
    return Math.round((await locator.boundingBox())?.height ?? 0)
}

test('a strip becomes a pane and a strip again, and is saved as each', async ({ page }) => {
    await openTable(page)
    await openMenuOver(page, strip(page, 'Operating Order'))
    await menu(page).getByRole('button', { name: 'Show as pane' }).click()
    const tab = page.getByRole('tab', { name: 'Operating Order', exact: true })
    await expect(tab).toBeVisible()
    // The trading position is a stock round, so the order shown is the one to come.
    await expect(
        page.getByRole('region', { name: 'Company order', exact: true }).getByRole('listitem')
    ).toHaveCount(2)
    await expect
        .poll(() => storedFamilyPreference(page, 'paneLayout'), { timeout: 10000 })
        .toMatchObject({ strips: ['Players'] })
    await page
        .locator('header')
        .filter({ has: tab })
        .getByRole('button', { name: /^Pane options for / })
        .click()
    await menu(page).getByRole('button', { name: 'Show as strip' }).click()
    await expect(tab).toHaveCount(0)
    await expect
        .poll(() => storedFamilyPreference(page, 'paneLayout'), { timeout: 10000 })
        .toMatchObject({ strips: ['Players', 'Operating Order'] })
})

test('a pane inserted along a strip leaves the strip its height', async ({ page }) => {
    await openTable(page)
    const order = strip(page, 'Operating Order')
    const before = await height(order)
    const edge = page.getByRole('separator', { name: 'Edge of horizontal split' }).last()
    // The controls that show lie over its middle.
    await edge.hover({ position: { x: 40, y: 4 } })
    await page.getByRole('button', { name: 'Insert a pane along horizontal split' }).last().click()
    await expect(page.getByText('Drag a tab here')).toBeVisible()
    expect(await height(order)).toBe(before)
})

test('a deleted pane’s tabs go past the strips', async ({ page }) => {
    await openTable(page)
    for (const tab of ['Actions', 'History']) {
        await page
            .locator('header')
            .filter({ has: page.getByRole('tab', { name: tab, exact: true }) })
            .getByRole('button', { name: /^Pane options for / })
            .click()
        await menu(page)
            .getByRole('button', { name: /^Delete pane/ })
            .click()
    }
    await expect(strip(page, 'Players')).toBeVisible()
    await expect(strip(page, 'Operating Order')).toBeVisible()
    await expect(
        page
            .getByRole('tablist')
            .filter({ has: page.getByRole('tab', { name: 'Board', exact: true }) })
            .getByRole('tab', { name: 'Actions', exact: true })
    ).toBeVisible()
})

test('the order strip opens a card whole under its last chip, and Escape returns to the chip', async ({
    page
}) => {
    await openTable(page)
    const chip = strip(page, 'Operating Order').locator('li button').last()
    await chip.click()
    const card = strip(page, 'Operating Order').getByRole('article')
    await expect(card).toBeVisible()
    const box = await card.boundingBox()
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(1440)
    await card.getByRole('button').first().focus()
    await page.keyboard.press('Escape')
    await expect(card).toHaveCount(0)
    await expect(chip).toBeFocused()
})
