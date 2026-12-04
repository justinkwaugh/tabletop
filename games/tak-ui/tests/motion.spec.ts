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

for (const view of ['tilted', 'Flat view', 'Corner on'] as const) {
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
            const dashes = await page
                .locator('svg.tak-board .road .fill')
                .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('stroke-dasharray')))
            const visible = await page
                .locator('svg.tak-board .road .fill')
                .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('visibility')))
            if (dashes.length === 0) drawn.push(-1)
            else if (dashes[0] === null) drawn.push(Infinity)
            else drawn.push(visible[0] === 'hidden' ? 0 : Number(dashes[0].split(' ')[0]))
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

test('a lifted stack past the limit keeps its spacing, and the stones left settle to their own', async ({
    page
}) => {
    await openScenario(page, 'Tall stacks')
    await page.getByRole('button', { name: 'Stack limit' }).click()
    await settle(page)
    const steps = () => stackSteps(page, 'C3')
    const near = (a: number, b: number) => Math.abs(a - b) < 0.01
    // The step most stones rise by: the squeezed top stone is drawn lower.
    const usual = (gaps: number[]) =>
        gaps.toSorted(
            (a, b) =>
                gaps.filter((gap) => near(gap, b)).length -
                gaps.filter((gap) => near(gap, a)).length
        )[0]
    const whole = await steps()
    // Twelve stones drawn five high.
    expect(whole.length).toBe(11)
    const step = usual(whole)
    expect(whole.filter((gap) => near(gap, step)).length).toBeGreaterThanOrEqual(9)

    await press(page, 'lift the stack on C3')
    await settle(page)
    const lifted = await steps()
    // The hand's six and the six left keep the stack's step, each with its top stone squeezed,
    // the hand hovering over the rest.
    expect(lifted.length).toBe(11)
    expect(usual(lifted)).toBeCloseTo(step, 2)
    expect(lifted.filter((gap) => near(gap, step)).length).toBeGreaterThanOrEqual(6)
    expect(Math.max(...lifted)).toBeGreaterThan(step * 2)

    await press(page, 'drop one on each space up to C6')
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
    expect(await stackAt(page, 'C3')).toHaveLength(6)
    const left = await steps()
    expect(left.length).toBe(5)
    expect(usual(left)).toBeGreaterThan(step + 0.01)
})

// The rises between the stones drawn on a space, bottom up, the hand's among them. Seen from the
// near side, a column's pieces stand at its space's centre x, drawn far row first and each stack
// bottom up, the hand with the stack it was lifted from.
function stackSteps(page: Page, name: string): Promise<number[]> {
    return page.evaluate(
        ({ name, col, row }) => {
            const board = window.takSession.gameState.board
            const counts = Array.from(
                { length: board.size },
                (_, r) => board.stackAt({ col, row: r }).length
            )
            // The space's tap area spans its cell evenly about its centre.
            const target = [...document.querySelectorAll('svg.tak-board .target[aria-label]')].find(
                (node) => node.getAttribute('aria-label')?.endsWith(` ${name}`)
            )
            if (!(target instanceof SVGGraphicsElement)) throw Error(`${name} takes a tap`)
            const box = target.getBBox()
            const centre = box.x + box.width / 2
            const column = [...document.querySelectorAll('svg.tak-board g.piece:not(.ghost)')]
                .map((node) => {
                    const match = /translate\(([-\d.e]+) ([-\d.e]+)\)/.exec(
                        node.getAttribute('transform') ?? ''
                    )
                    if (match === null) throw Error('Each piece is placed by a translate()')
                    return { x: Number(match[1]), y: Number(match[2]) }
                })
                .filter((piece) => Math.abs(piece.x - centre) < 0.5)
            const farther = counts.slice(row + 1).reduce((sum, count) => sum + count, 0)
            const ys = column
                .slice(farther, farther + counts[row])
                .map((piece) => piece.y)
                .sort((a, b) => b - a)
            return ys.slice(1).map((y, index) => ys[index] - y)
        },
        { name, col: name.charCodeAt(0) - 65, row: Number(name.slice(1)) - 1 }
    )
}
