import { expect, test, type Page } from '@playwright/test'
import { createGame, expectNoErrors, press, undoButton, watchErrors } from './harness.js'

// Each piece picked for the homeworld being built flies from the Bank to its home, and back as
// Undo takes it back. Sampled frame by frame on a paused clock: some piece is part way, its body
// moved off its spot, while the pick plays, and every piece is on its spot once it has.

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

// The pieces whose bodies stand off their spots.
function offSpot(page: Page) {
    return page.evaluate(
        () =>
            [...document.querySelectorAll('svg.hw-board g:has(> g.pyramid)')].filter((body) => {
                const at = body.getAttribute('transform')?.match(/translate\(([^)]*)\)/)
                return at?.[1]?.split(/[ ,]+/).some((value) => Math.abs(Number(value)) > 0.5)
            }).length
    )
}

async function expectFlight(page: Page, pick: () => Promise<unknown>) {
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500))
    await page.clock.runFor(20)
    await pick()
    let flying = 0
    for (let i = 0; i < 40; i++) {
        await page.clock.runFor(40)
        flying = Math.max(flying, await offSpot(page))
    }
    await page.clock.resume()
    expect(flying).toBeGreaterThan(0)
    expect(await offSpot(page)).toBe(0)
}

test('the pieces picked for a homeworld fly from the Bank, and back on Undo', async ({ page }) => {
    await page.clock.install()
    await createGame(page)
    await expectFlight(page, () => press(page, 'Bank Large red'))
    await expectFlight(page, () => press(page, 'Bank Small blue'))
    await expectFlight(page, () => press(page, 'Bank Large yellow'))
    await expectFlight(page, () => undoButton(page).click())
    await page.clock.resume()
    await press(page, 'Bank Large green')
    await page.getByRole('button', { name: 'Build homeworld', exact: true }).click()
    await expect.poll(() => page.evaluate(() => window.hwSession.gameState.actionCount)).toBe(1)
})
