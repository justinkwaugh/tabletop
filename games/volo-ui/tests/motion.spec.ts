import { expect, test, type Page } from '@playwright/test'
import {
    actionCount,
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
    // J6 is already up when the line is held; L6 rises from then.
    await expect.poll(async () => (await lifts(page))['let go of L6']).toBeGreaterThan(5)
    const held = await lifts(page)
    expect(held['let go of J6']).toBeGreaterThan(5)
    expect(held['hold D2']).toBe(0)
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
    await createGame(page, { clock: true })
    const before = await actionCount(page)
    // Partway through its drop the bird is still above its point: the move is made on a paused
    // clock, which then runs just into the drop.
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500))
    await page.evaluate(() => void window.voloSession.choosePoint(window.voloSession.placements[0]))
    await page.clock.runFor(60)
    expect(Math.max(...Object.values(await lifts(page)))).toBeGreaterThan(0)
    await page.clock.resume()
    await settle(page)
    expect(await actionCount(page)).toBe(before + 1)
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
        // A turning look's group is hidden at rest.
        [
            ...document.querySelectorAll(
                'svg.volo-board .bird g:not(.turning), svg.volo-board .piece-shadow g:not(.turning)'
            )
        ]
            .map(
                (node) =>
                    `${node.getAttribute('transform') ?? ''}${node.getAttribute('style') ?? ''}`
            )
            .filter((drawn) => drawn !== '')
    )
    expect(rest).toEqual([])
})

// The computed opacity of every choice mark on the board.
function markOpacities(page: Page) {
    return page.evaluate(() =>
        [...document.querySelectorAll('svg.volo-board .spot, svg.volo-board .ring')].map(
            (mark) => getComputedStyle(mark).opacity
        )
    )
}

// The birds the board draws, by the point in each one's label.
function drawnPoints(page: Page) {
    return page.evaluate(() =>
        [...document.querySelectorAll('svg.volo-board .bird')]
            .map((bird) => (bird.getAttribute('aria-label') ?? '').split(' ').pop())
            .sort()
    )
}

test('a view toggle keeps a held bird hovering, and it settles when let go', async ({ page }) => {
    await openScenario(page, 'Line of three')
    await press(page, 'hold J6')
    // Risen, it holds still at its hover height: nothing redraws while the player decides.
    const lift = async () => (await lifts(page))['let go of J6']
    await expect
        .poll(async () => {
            const first = await lift()
            await page.waitForTimeout(100)
            return first > 5 && (await lift()) === first
        })
        .toBe(true)
    const risen = await lift()
    await page.waitForTimeout(300)
    expect(await lift()).toBe(risen)
    await page.getByRole('button', { name: 'Far side', exact: true }).click()
    await expect.poll(async () => (await lifts(page))['let go of J6']).toBeGreaterThan(5)
    await press(page, 'let go of J6')
    await expect.poll(async () => (await lifts(page))['hold J6']).toBe(0)
})

test('a toggle mid-flight lands the move where it ends, in the new view', async ({ page }) => {
    await openScenario(page, 'Line of three')
    await press(page, 'hold J9')
    const [spot] = await page.evaluate(() =>
        window.voloSession.destinations.map(({ mark }) => window.voloSession.notation.name(mark))
    )
    await press(page, `fly to ${spot}`)
    await page.waitForTimeout(100)
    await page.getByRole('button', { name: 'Far side', exact: true }).click()
    const landed = await drawnPoints(page)
    // The old choices stay hidden until the new state is shown.
    expect(await markOpacities(page)).toEqual(expect.arrayContaining(['0']))
    expect((await markOpacities(page)).filter((opacity) => opacity !== '0')).toEqual([])
    await settle(page)
    expect(landed).toEqual(await drawnPoints(page))
    expect(landed).not.toContain('J9')
})

test('Undo while a flight plays leaves the flown line alone', async ({ page }) => {
    await openScenario(page, 'Line of three')
    await press(page, 'hold J6')
    await press(page, 'hold the line to L6')
    await press(page, 'fly to D3')
    await page.waitForTimeout(100)
    await page.evaluate(() => void window.voloSession.undo())
    expect(await page.evaluate(() => window.voloSession.heldLine.length)).toBe(3)
    expect((await markOpacities(page)).filter((opacity) => opacity === '1')).toEqual([])
    await settle(page)
    expect(await actionCount(page)).toBe(1)
})

test('a hover while a move plays previews nothing', async ({ page }) => {
    await createGame(page)
    const [first, second] = await page.evaluate(() =>
        window.voloSession.placements.map((coords) => window.voloSession.notation.name(coords))
    )
    await press(page, `add a bird at ${first}`)
    await page.getByRole('button', { name: `add a bird at ${second}` }).hover({ force: true })
    await expect(page.locator('svg.volo-board .preview')).toHaveCount(0)
    await settle(page)
})

// A switch of view, as a change of representation publishes it: at once, with no step.
function switchView(page: Page) {
    return page.evaluate(() => {
        const presenter = Reflect.get(window.voloSession, 'presenter')
        presenter.publishNow('view-switch', () => {})
    })
}

// How many frames of a step, sampled on a paused clock, draw any bird away from its rest.
async function framesMoving(page: Page, step: () => Promise<unknown>) {
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500))
    await page.clock.runFor(20)
    await step()
    let moving = 0
    for (let i = 0; i <= 40; i++) {
        const moved = await page.evaluate(() =>
            [...document.querySelectorAll('svg.volo-board .bird g')].some(
                (node) => node.getAttribute('transform') !== null
            )
        )
        if (moved) moving++
        await page.clock.runFor(20)
    }
    await page.clock.resume()
    await settle(page)
    return moving
}

test('a bird resting face up the screen flies on a history step', async ({ page }) => {
    await openScenario(page, 'Cutting off', { clock: true })
    // D10 rests facing straight up the screen, the way it flies to E11.
    await press(page, 'hold D10')
    await press(page, 'fly to E11')
    await settle(page)
    await page.evaluate(() => void window.voloSession.history.goToPreviousAction())
    await settle(page)
    const forward = () => page.evaluate(() => void window.voloSession.history.goToNextAction())
    expect(await framesMoving(page, forward)).toBeGreaterThan(4)
    const replay = () => page.evaluate(() => void window.voloSession.history.goToNextAction(true))
    await page.evaluate(() => void window.voloSession.history.goToPreviousAction())
    await settle(page)
    expect(await framesMoving(page, replay)).toBeGreaterThan(10)
})

test('a new state puts the held birds down with its step, or at once', async ({ page }) => {
    await openScenario(page, 'Line of three')
    await press(page, 'hold J6')
    await press(page, 'hold the line to L6')
    await press(page, 'fly to D3')
    await settle(page)
    // Blue holds a bird, then steps back through history: the step brings it down.
    const blue = () =>
        page.evaluate(() => window.voloSession.notation.name(window.voloSession.flyable[0]))
    const first = await blue()
    await press(page, `hold ${first}`)
    await expect.poll(async () => (await lifts(page))[`let go of ${first}`]).toBeGreaterThan(5)
    await page.evaluate(() => void window.voloSession.history.goToPreviousAction())
    await settle(page)
    expect(Math.max(...Object.values(await lifts(page)))).toBe(0)
    await page.evaluate(() => void window.voloSession.history.goToEnd())
    await settle(page)
    // A switch of view puts it down on the next frame.
    const again = await blue()
    await press(page, `hold ${again}`)
    await expect.poll(async () => (await lifts(page))[`let go of ${again}`]).toBeGreaterThan(5)
    await switchView(page)
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)))
    expect(Math.max(...Object.values(await lifts(page)))).toBe(0)
})

test('a switch of view mid-flight shows its choices only once taps work', async ({ page }) => {
    await openScenario(page, 'Line of three')
    await press(page, 'hold J6')
    await press(page, 'hold the line to L6')
    await press(page, 'fly to D3')
    await page.waitForTimeout(100)
    await switchView(page)
    await page.waitForTimeout(40)
    expect(await page.evaluate(() => window.voloSession.moving)).toBe(true)
    expect((await markOpacities(page)).filter((opacity) => opacity !== '0')).toEqual([])
    await settle(page)
    expect((await markOpacities(page)).filter((opacity) => opacity === '1').length).toBeGreaterThan(
        0
    )
})
