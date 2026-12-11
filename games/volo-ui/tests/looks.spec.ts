import { expect, test } from '@playwright/test'
import { expectNoErrors, openScenario, watchErrors } from './harness.js'

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

// Hosted, the looks' sheet crosses the network.
const LATE = 2000

test('pieces join the board only once the looks sheet is ready', async ({ page }) => {
    let asked = 0
    await page.route(/sheet\.webp/, async (route) => {
        // The dev server also serves the sheet's import as a module.
        if (route.request().resourceType() !== 'image') return route.continue()
        asked++
        await new Promise((resolve) => setTimeout(resolve, LATE))
        await route.continue()
    })
    await openScenario(page, 'Line of three')
    const birds = await page.evaluate(() => window.voloSession.gameState.board.birds.length)
    const board = page.getByRole('group', { name: 'Volo board' })
    await expect(board.locator('.bird')).toHaveCount(birds)
    expect(await board.locator('svg.rest').count()).toBe(0)

    // Each bird's body and its shadow.
    await expect(board.locator('svg.rest')).toHaveCount(birds * 2, { timeout: LATE * 3 })
    expect(asked).toBe(1)
})
