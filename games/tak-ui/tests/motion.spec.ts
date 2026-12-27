import { expect, test, type Page } from '@playwright/test'
import {
    actionCount,
    expectNoErrors,
    openScenario,
    press,
    settle,
    stackAt,
    wallsDrawn,
    watchErrors
} from './harness.js'

// Firefox 140 leaves the offset of an SVG matrix() transform out of a CSS zoom, and the board is
// drawn under one at view scale, so nothing on the board may move by a matrix() with an offset.
// Each step is sampled frame by frame on a paused clock.

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

function offsetMatrices(page: Page) {
    return page.evaluate(() =>
        [...document.querySelectorAll('svg.tak-board *')]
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

// Plays `step` on a paused clock, calling `sample` at each 20 ms frame till it has settled.
async function frameByFrame(page: Page, step: () => Promise<unknown>, sample: () => Promise<void>) {
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500))
    await page.clock.runFor(20)
    await step()
    for (let i = 0; i <= 75; i++) {
        await sample()
        await page.clock.runFor(20)
    }
    await page.clock.resume()
    await settle(page)
    await sample()
}

async function expectNoOffsetMatrix(page: Page, step: () => Promise<unknown>) {
    const drawn: string[] = []
    await frameByFrame(page, step, async () => {
        drawn.push(...(await offsetMatrices(page)))
    })
    expect(drawn).toEqual([])
}

const undo = (page: Page) => () => page.evaluate(() => void window.takSession.undo())
const history = (page: Page, step: 'goToPreviousAction' | 'goToBeginning' | 'goToEnd') => () =>
    page.evaluate((name) => void window.takSession.history[name](), step)

for (const view of ['tilted', 'Top-down view', 'Corner on'] as const) {
    test(`placements, moves, a flattening, Undo and history move without an offset matrix(), ${view}`, async ({
        page
    }) => {
        await openScenario(page, 'Capstone and walls', { clock: true })
        if (view !== 'tilted') {
            await page.getByRole('button', { name: view }).click()
            await settle(page)
        }
        await expectNoOffsetMatrix(page, () => press(page, 'place a flat on E1'))
        await expectNoOffsetMatrix(page, () => press(page, 'lift the stack on C4'))
        await expectNoOffsetMatrix(page, () => press(page, 'drop a piece on C5'))
        await press(page, 'lift the stack on C3')
        await press(page, 'carry one fewer from C3')
        await press(page, 'carry one fewer from C3')
        await expectNoOffsetMatrix(page, () => press(page, 'drop a piece on D3'))
        expect(await actionCount(page)).toBe(3)
        await expectNoOffsetMatrix(page, history(page, 'goToPreviousAction'))
        await expectNoOffsetMatrix(page, history(page, 'goToEnd'))
        await expectNoOffsetMatrix(page, undo(page))
    })
}

test('a flattened wall stands till the capstone meets it, and stands again on Undo', async ({
    page
}) => {
    await openScenario(page, 'Capstone and walls', { clock: true })
    await press(page, 'lift the stack on C3')
    await press(page, 'carry one fewer from C3')
    await press(page, 'carry one fewer from C3')
    await settle(page)
    const walls: number[] = []
    await frameByFrame(
        page,
        () => press(page, 'drop a piece on D3'),
        async () => {
            walls.push(await wallsDrawn(page))
        }
    )
    expect(await actionCount(page)).toBe(1)
    // B3's and D3's walls while the capstone travels; B3's alone once it has come down on D3.
    const flattened = walls.indexOf(1)
    expect(walls[0]).toBe(2)
    expect(flattened).toBeGreaterThan(5)
    expect(walls.slice(flattened).every((count) => count === 1)).toBe(true)

    // Undo lifts the capstone and stands the wall again.
    await undoOnClock(page)
    expect(await wallsDrawn(page)).toBe(2)
})

test('an undone placement lifts off behind the stacks in front of it', async ({ page }) => {
    await openScenario(page, 'Tall stacks', { clock: true })
    const before = await drawnPieces(page)
    // C5 stands behind C4's stone and the stack of 12 on C3.
    await press(page, 'place a flat on C5')
    await settle(page)
    const placed = await drawnPieces(page)
    const added = placed.filter((piece) => !before.includes(piece))
    expect(added).toHaveLength(1)
    // Pieces in front of it are drawn after it.
    expect(placed.at(-1)).not.toBe(added[0])

    // It keeps its place in the drawing order all the way up.
    const orders: string[][] = []
    await frameByFrame(page, undo(page), async () => {
        const drawn = await drawnPieces(page)
        if (drawn.includes(added[0])) orders.push(drawn)
    })
    expect(orders.length).toBeGreaterThan(2)
    for (const order of orders) expect(order).toEqual(placed)
})

// Each piece drawn, in drawing order, by where it is placed.
function drawnPieces(page: Page): Promise<string[]> {
    return page
        .locator('svg.tak-board g.piece:not(.ghost)')
        .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('transform') ?? ''))
}

async function undoOnClock(page: Page) {
    await page.evaluate(() => void window.takSession.undo())
    await page.clock.runFor(400)
    await settle(page)
}

test('the winning road grows from its start edge once the last stone is down', async ({ page }) => {
    await openScenario(page, 'Winding road', { clock: true })
    const drawn: number[] = []
    await frameByFrame(
        page,
        () => press(page, 'place a flat on E3'),
        async () => {
            // Flat and corner on, the road is stroked and grown by its dashes; seen from the
            // near side it is filled strips, grown by reshaping them, so its outline lengthens.
            drawn.push(
                await page.evaluate(() => {
                    const node = document.querySelector<SVGPathElement>('svg.tak-board .road .fill')
                    if (!node) return -1
                    const visibility = node.getAttribute('visibility')
                    if (visibility === null) return Infinity
                    if (visibility === 'hidden') return 0
                    const dashes = node.getAttribute('stroke-dasharray')
                    return dashes ? Number(dashes.split(' ')[0]) : node.getTotalLength()
                })
            )
        }
    )
    // Hidden while the stone falls, then longer frame by frame, then drawn whole.
    expect(drawn[0]).toBe(0)
    const growing = drawn.filter((length) => length > 0 && length < Infinity)
    expect(growing.length).toBeGreaterThan(10)
    for (let i = 1; i < growing.length; i++)
        expect(growing[i]).toBeGreaterThanOrEqual(growing[i - 1])
    expect(drawn.at(-1)).toBe(Infinity)
})

test('a lifted tall stack keeps its spacing, in the hand and in the stones left', async ({
    page
}) => {
    await openScenario(page, 'Tall stacks')
    const steps = () => stackSteps(page, 'C3')
    const near = (a: number, b: number) => Math.abs(a - b) < 0.01
    const whole = await steps()
    // Twelve stones, each a step above the one under it.
    expect(whole.length).toBe(11)
    const step = whole[0]
    expect(whole.every((gap) => near(gap, step))).toBe(true)

    await press(page, 'lift the stack on C3')
    await settle(page)
    const lifted = await steps()
    // The hand's six and the six left keep the stack's step, the hand hovering over the rest.
    expect(lifted.length).toBe(11)
    expect(lifted.filter((gap) => near(gap, step)).length).toBe(10)
    expect(Math.max(...lifted)).toBeGreaterThan(step * 2)

    await press(page, 'drop one on each space up to C6')
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
    expect(await stackAt(page, 'C3')).toHaveLength(6)
    const left = await steps()
    expect(left.length).toBe(5)
    expect(left.every((gap) => near(gap, step))).toBe(true)
})

// The rises between the stones drawn on a space, bottom up, the hand's among them. A space's
// pieces, and the hand lifted from it, stand at its centre x. In perspective the spaces of a
// column sit a little apart in x, a row nearer or farther, so the pieces at the x nearest the
// space's centre are its own.
function stackSteps(page: Page, name: string): Promise<number[]> {
    return page.evaluate((name) => {
        // The space's tap area spans its cell evenly about its centre.
        const target = [...document.querySelectorAll('svg.tak-board .target[aria-label]')].find(
            (node) => node.getAttribute('aria-label')?.endsWith(` ${name}`)
        )
        if (!(target instanceof SVGGraphicsElement)) throw Error(`${name} takes a tap`)
        const box = target.getBBox()
        const centre = box.x + box.width / 2
        const pieces = [...document.querySelectorAll('svg.tak-board g.piece:not(.ghost)')].map(
            (node) => {
                const match = /translate\(([-\d.e]+) ([-\d.e]+)\)/.exec(
                    node.getAttribute('transform') ?? ''
                )
                if (match === null) throw Error('Each piece is placed by a translate()')
                return { x: Number(match[1]), y: Number(match[2]) }
            }
        )
        const nearest = pieces.reduce((best, piece) =>
            Math.abs(piece.x - centre) < Math.abs(best.x - centre) ? piece : best
        ).x
        const ys = pieces
            .filter((piece) => Math.abs(piece.x - nearest) < 0.01)
            .map((piece) => piece.y)
            .sort((a, b) => b - a)
        return ys.slice(1).map((y, index) => ys[index] - y)
    }, name)
}
