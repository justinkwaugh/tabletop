import { expect, test } from '@playwright/test'
import {
    actionCount,
    expectNoErrors,
    marked,
    openScenario,
    pressArea,
    settle,
    undoButton,
    watchErrors
} from './harness.js'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

test('buying land takes one press, and Undo takes it back', async ({ page }) => {
    await openScenario(page, 'Settlement second round')
    const before = await actionCount(page)
    const buyer = await page.evaluate(() => window.urSession.gameState.activePlayerIds[0])
    expect(await marked(page, 'buy').count()).toBeGreaterThan(0)
    const hexId = await marked(page, 'buy').first().getAttribute('aria-label')

    await pressArea(page, 'buy')
    await expect.poll(() => actionCount(page)).toBeGreaterThan(before)
    expect(
        await page.evaluate(
            ([playerId]) =>
                Object.values(window.urSession.gameState.land).filter(
                    (marker) => marker.playerId === playerId
                ).length,
            [buyer]
        )
    ).toBeGreaterThan(0)

    await undoButton(page).click()
    await settle(page)
    expect(await actionCount(page)).toBe(before)
    await expect(marked(page, 'buy').first()).toHaveAttribute('aria-label', hexId ?? '')
})

test('stepping back through history shows the earlier state with nothing to press', async ({
    page
}) => {
    await openScenario(page, 'State turn mid game')
    const end = await actionCount(page)
    await page.getByRole('tab', { name: 'History', exact: true }).click()
    await expect(page.locator('.phase').first()).toBeVisible()

    await page.getByRole('button', { name: 'step backwards' }).first().click()
    await settle(page)
    expect(await page.evaluate(() => window.urSession.isViewingHistory)).toBe(true)
    expect(await actionCount(page)).toBeLessThan(end)
    await expect(page.locator('polygon.target')).toHaveCount(0)

    await page.getByRole('button', { name: 'step forwards' }).first().click()
    await settle(page)
    await expect.poll(() => actionCount(page)).toBe(end)
})

test('a monarch short of money for a crew sees the ledger and sells only what is needed', async ({
    page
}) => {
    await openScenario(page, 'Raising money for a crew')
    await expect(page.getByText('Crew cost', { exact: true })).toBeVisible()
    await expect(page.getByText('To raise', { exact: true })).toBeVisible()
    const sellable = await marked(page, 'sell').count()
    expect(sellable).toBeGreaterThan(0)

    await pressArea(page, 'sell')
    await expect(page.locator('polygon.target[data-mark=forSale]')).toHaveCount(1)
    await expect(page.getByText('This sale', { exact: true })).toBeVisible()
})

test('dividing water sends nothing until it is all placed', async ({ page }) => {
    await openScenario(page, 'Water to distribute')
    const send = page.getByRole('button', { name: 'Send the water' })
    await expect(send).toBeDisabled()
    await expect(page.getByText('All the water that can be used must be used')).toBeVisible()
})

test('a player panel taller than the window scrolls by itself, not the whole table', async ({
    page
}) => {
    await page.setViewportSize({ width: 1440, height: 600 })
    await openScenario(page, 'Settlement second round')
    const overflow = (selector: string) =>
        page.locator(selector).evaluate((element) => element.scrollHeight - element.clientHeight)

    expect(await overflow('.side-column .overscroll-contain')).toBeGreaterThan(0)
    expect(await overflow('.table-scroller')).toBe(0)
})
