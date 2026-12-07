import { expect, test, type Page } from '@playwright/test'
import {
    createGame,
    cutOff,
    expectNoErrors,
    openScenario,
    press,
    settle,
    watchErrors
} from './harness.js'

// Firefox 140 leaves the offset of an SVG matrix() transform out of a CSS zoom, and the board is
// drawn under one at view scale, so nothing on the board may move by a matrix() with an offset;
// a turning pebble's matrix(a b c d 0 0) between translates is fine. Each step is sampled frame
// by frame on a paused clock.

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

function offsetMatrices(page: Page) {
    return page.evaluate(() =>
        [...document.querySelectorAll('svg.volo-board *')]
            .map(
                (node) =>
                    `${node.getAttribute('transform') ?? ''} ${node.getAttribute('style') ?? ''}`
            )
            .filter((drawn) =>
                [...drawn.matchAll(/matrix\(([^)]*)\)/g)].some((match) => {
                    const [, , , , e, f] = match[1].split(/[\s,]+/).map(Number)
                    return Math.abs(e) > 1e-6 || Math.abs(f) > 1e-6
                })
            )
    )
}

// How high each bird's body is drawn above its point, in screen units.
function lifts(page: Page) {
    return page.evaluate(() =>
        Object.fromEntries(
            [...document.querySelectorAll('svg.volo-board .bird')].map((bird) => {
                const body = bird.querySelector(':scope > g > g')
                const match = /translate\(0 (-?[\d.]+)\)/.exec(
                    body?.getAttribute('transform') ?? ''
                )
                return [bird.getAttribute('aria-label') ?? '', match ? -Number(match[1]) : 0]
            })
        )
    )
}

async function expectNoOffsetMatrix(page: Page, step: () => Promise<unknown>) {
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500))
    await page.clock.runFor(20)
    await step()
    const drawn: string[] = []
    for (let i = 0; i <= 60; i++) {
        drawn.push(...(await offsetMatrices(page)))
        await page.clock.runFor(20)
    }
    await page.clock.resume()
    await settle(page)
    drawn.push(...(await offsetMatrices(page)))
    expect(drawn).toEqual([])
}

test('a held line hovers, and settles back when let go', async ({ page }) => {
    await openScenario(page, 'Line of three')
    await press(page, 'hold J6')
    await press(page, 'hold the line to L6')
    await expect.poll(async () => (await lifts(page))['let go of J6']).toBeGreaterThan(5)
    const held = await lifts(page)
    expect(held['let go of L6']).toBeGreaterThan(5)
    expect(held['yellow bird on D2']).toBe(0)
    await press(page, 'let go of J6')
    await expect.poll(async () => (await lifts(page))['hold J6']).toBe(0)
})

test('a flight, Undo and history steps move without an offset matrix()', async ({ page }) => {
    await openScenario(page, 'Line of three', { clock: true })
    await press(page, 'hold J6')
    await press(page, 'hold the line to L6')
    await expectNoOffsetMatrix(page, () => press(page, 'fly to D3'))
    await expectNoOffsetMatrix(page, () => page.evaluate(() => void window.voloSession.undo()))
    // Undo holds the line up again: it is still hovering.
    expect((await lifts(page))['let go of J6']).toBeGreaterThan(5)
    await expectNoOffsetMatrix(page, () => press(page, 'fly to B1'))
    const history = (step: 'goToPreviousAction' | 'goToBeginning' | 'goToEnd') => () =>
        page.evaluate((name) => void window.voloSession.history[name](), step)
    await expectNoOffsetMatrix(page, history('goToPreviousAction'))
    await expectNoOffsetMatrix(page, history('goToEnd'))
})

test('a cleared bird flies off, and comes back on Undo', async ({ page }) => {
    await openScenario(page, 'Cutting off', { clock: true })
    await press(page, 'hold D10')
    await expectNoOffsetMatrix(page, () => press(page, 'fly to E11'))
    await expectNoOffsetMatrix(page, () => press(page, 'keep the region with J2'))
    await expect(page.getByRole('button', { name: /on G11$/ })).toHaveCount(0)
    await expectNoOffsetMatrix(page, () => page.evaluate(() => void window.voloSession.undo()))
    await expect(page.getByRole('button', { name: 'keep the region with G11' })).toHaveCount(1)
})

test('an added bird drops in, and lifts off on Undo', async ({ page }) => {
    await createGame(page)
    const [first] = await page.evaluate(() =>
        window.voloSession.placements.map((coords) => window.voloSession.notation.name(coords))
    )
    await press(page, `add a bird at ${first}`)
    await page.waitForTimeout(80)
    // Partway through its drop the bird is still above its point.
    expect(Math.max(...Object.values(await lifts(page)))).toBeGreaterThan(0)
    await settle(page)
    expect(Math.max(...Object.values(await lifts(page)))).toBe(0)
    await page.evaluate(() => void window.voloSession.undo())
    await settle(page)
    expect(await page.evaluate(() => window.voloSession.gameState.board.birds.length)).toBe(6)
})

test('after each step every bird not held stands at rest', async ({ page }) => {
    await openScenario(page, 'Cutting off')
    await cutOff(page)
    await page.evaluate(() => void window.voloSession.history.goToBeginning())
    await settle(page)
    await page.evaluate(() => void window.voloSession.history.goToEnd())
    await settle(page)
    const rest = await page.evaluate(() =>
        [...document.querySelectorAll('svg.volo-board .bird g, svg.volo-board .piece-shadow g')]
            .map(
                (node) =>
                    `${node.getAttribute('transform') ?? ''}${node.getAttribute('style') ?? ''}`
            )
            .filter((drawn) => drawn !== '')
    )
    expect(rest).toEqual([])
})
