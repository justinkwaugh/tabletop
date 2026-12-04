import { expect, test, type Page } from '@playwright/test'
import { actionCount, expectNoErrors, openScenario, press, settle, watchErrors } from './harness.js'

// Firefox 140 leaves the offset of an SVG matrix() transform out of a CSS zoom, and the board is
// drawn under one at view scale, so nothing on the board may move by a matrix() with an offset.
// Each step is sampled frame by frame on a paused clock. The board's own pictures (water, walls,
// coping) stand still, placed by a matrix() each, and Firefox 157 draws them in place.

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

function offsetMatrices(page: Page) {
    return page.evaluate(() =>
        [...document.querySelectorAll('svg.ponte-board *:not(.board-look)')]
            .flatMap(
                (node) =>
                    `${node.getAttribute('transform') ?? ''} ${node.getAttribute('style') ?? ''}`.match(
                        /matrix\([^)]*\)/g
                    ) ?? []
            )
            .filter((matrix) => {
                const values = matrix.slice(7, -1).split(/[ ,]+/).map(Number)
                return values[4] !== 0 || values[5] !== 0
            })
    )
}

async function expectNoOffsetMatrix(page: Page, step: () => Promise<unknown>) {
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500))
    await page.clock.runFor(20)
    await step()
    const drawn: string[] = []
    for (let i = 0; i <= 45; i++) {
        drawn.push(...(await offsetMatrices(page)))
        await page.clock.runFor(20)
    }
    await page.clock.resume()
    await settle(page)
    drawn.push(...(await offsetMatrices(page)))
    expect(drawn).toEqual([])
}

for (const flat of [false, true]) {
    test(`tiles, a swap, Undo and history steps move without an offset matrix(), ${flat ? 'flat' : 'tilted'}`, async ({
        page
    }) => {
        await openScenario(page, 'Swap', { clock: true })
        await page.evaluate((want) => {
            if (window.ponteSession.flat !== want) window.ponteSession.toggleFlat()
        }, flat)
        await expectNoOffsetMatrix(page, () =>
            page.evaluate(() => void window.ponteSession.swapColors())
        )
        // A turn's first tile, its second at an edge, then the next player's first.
        await expectNoOffsetMatrix(page, () => press(page, 'place a tile on C3'))
        await expectNoOffsetMatrix(page, () => press(page, 'place a tile on A3'))
        await expectNoOffsetMatrix(page, () => press(page, 'place a tile on H8'))
        const history = (step: 'goToPreviousAction' | 'goToBeginning' | 'goToEnd') => () =>
            page.evaluate((name) => void window.ponteSession.history[name](), step)
        await expectNoOffsetMatrix(page, history('goToPreviousAction'))
        await expectNoOffsetMatrix(page, history('goToEnd'))
        await expectNoOffsetMatrix(page, () => page.evaluate(() => void window.ponteSession.undo()))
        // The swap and two tiles stand; Undo took the third.
        expect(await actionCount(page)).toBe(3)
    })
}

test('a bridge, its points and Undo move without an offset matrix()', async ({ page }) => {
    await openScenario(page, 'Scoring chances', { clock: true })
    await press(page, 'build a bridge from B4')
    await expectNoOffsetMatrix(page, () => press(page, 'bridge to D4'))
    expect(await actionCount(page)).toBe(1)
    await expectNoOffsetMatrix(page, () => page.evaluate(() => void window.ponteSession.undo()))
})
