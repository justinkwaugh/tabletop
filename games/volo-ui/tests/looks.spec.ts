import { expect, test } from '@playwright/test'
import { expectNoErrors, openScenario, watchErrors } from './harness.js'

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

test('pieces join the board only once the looks sheet is ready', async ({ page }) => {
    // Hosted, the looks' sheet crosses the network: hold it until the board has been checked
    // without it, however long the board takes to open.
    let asked = 0
    let requested: () => void = () => {}
    const sheetRequested = new Promise<void>((resolve) => (requested = resolve))
    let release: () => void = () => {}
    const released = new Promise<void>((resolve) => (release = resolve))
    await page.route(/sheet\.webp/, async (route) => {
        // The dev server also serves the sheet's import as a module.
        if (route.request().resourceType() !== 'image') return route.continue()
        asked++
        requested()
        await released
        await route.continue()
    })
    await openScenario(page, 'Line of three')
    await sheetRequested
    const birds = await page.evaluate(() => window.voloSession.gameState.board.birds.length)
    const board = page.getByRole('group', { name: 'Volo board' })
    await expect(board.locator('.bird')).toHaveCount(birds)
    expect(await board.locator('svg.rest').count()).toBe(0)

    release()
    // Each bird's body and its shadow.
    await expect(board.locator('svg.rest')).toHaveCount(birds * 2)
    expect(asked).toBe(1)
})
