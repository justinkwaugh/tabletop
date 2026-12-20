import { expect, test, type Page } from '@playwright/test'
import { expectNoErrors, openScenario, press, settle, watchErrors } from './harness.js'

// The board follows each step of a presentation of several actions, as the published state
// stays as it was until the last has played.

declare global {
    interface Window {
        glows: string[]
    }
}

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

// Where the board's glows stand, as one line per change.
async function recordGlows(page: Page) {
    await page.evaluate(() => {
        const board = document.querySelector('svg.ponte-board')
        if (!board) throw Error('The board is drawn')
        const snapshot = () =>
            [...board.querySelectorAll('image.glow')]
                .map((glow) => `${glow.getAttribute('x')},${glow.getAttribute('y')}`)
                .sort()
                .join(' ')
        window.glows = [snapshot()]
        new MutationObserver(() => {
            const now = snapshot()
            if (window.glows.at(-1) !== now) window.glows.push(now)
        }).observe(board, {
            subtree: true,
            childList: true,
            attributes: true,
            attributeFilter: ['x', 'y']
        })
    })
}

test("a replay of a turn and the next tile keeps the turn's glow through the tile", async ({
    page
}) => {
    await openScenario(page, 'Swap')
    await page.evaluate(() => void window.ponteSession.swapColors())
    await settle(page)
    for (const square of ['C3', 'A3', 'H8']) {
        await press(page, `place a tile on ${square}`)
        await settle(page)
    }
    await recordGlows(page)
    await page.evaluate(async () => {
        const indices = window.ponteSession.actions.slice(-3).map(({ index }) => index ?? -1)
        await window.ponteSession.history.replayRange(indices[0], indices[2])
    })
    await settle(page)
    const glows = await page.evaluate(() => window.glows)
    // C3 and A3 glow from the move that ends their turn on, through H8.
    const turn = glows[0]
    expect(turn).not.toBe('')
    const back = glows.indexOf(turn, 1)
    expect(back, glows.join('\n')).toBeGreaterThan(0)
    for (const line of glows.slice(back)) expect(line, glows.join('\n')).toBe(turn)
})

test('replaying the ending move from an earlier position goes back to it without the points', async ({
    page
}) => {
    const points = page.getByRole('button', { name: /network of/ })
    await openScenario(page, 'Scoring end')
    await page.evaluate(() => window.ponteSession.pass())
    await settle(page)
    for (const square of ['C4', 'A8']) {
        await press(page, `place a tile on ${square}`)
        await settle(page)
    }
    await expect(points.first()).toBeVisible()
    // Back to before A8, then replay A8, which ends the game.
    await page.evaluate(() => window.ponteSession.history.goToPreviousAction())
    await settle(page)
    await expect(points).toHaveCount(0)
    await page.evaluate(() => window.ponteSession.history.replayRange(2, 2))
    await settle(page)
    await expect(points).toHaveCount(0)
})
