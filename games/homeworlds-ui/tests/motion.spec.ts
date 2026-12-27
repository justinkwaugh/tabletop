import { expect, test, type Page } from '@playwright/test'
import {
    createGame,
    expectNoErrors,
    openScenario,
    power,
    press,
    settle,
    watchErrors
} from './harness.js'

// Firefox 140 leaves the offset of an SVG matrix() transform out of a CSS zoom, and the board is
// drawn under one at view scale, so nothing on the board may move by a matrix() with an offset.
// Each step is sampled frame by frame on a paused clock.

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

function offsetMatrices(page: Page) {
    return page.evaluate(() =>
        [...document.querySelectorAll('svg.hw-board *')]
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

// Samples every 40 ms over 2.4 s, longer than the longest action at the table's tempo.
// `transition` is false for a tap that only changes a choice, which shows no new state.
async function expectNoOffsetMatrix(
    page: Page,
    step: () => Promise<unknown>,
    { transition = true } = {}
) {
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500))
    await page.clock.runFor(20)
    await step()
    const drawn: string[] = []
    let moving = 0
    for (let i = 0; i <= 60; i++) {
        drawn.push(...(await offsetMatrices(page)))
        if (await page.evaluate(() => window.hwSession.updatingVisibleState)) moving += 1
        await page.clock.runFor(40)
    }
    await page.clock.resume()
    await settle(page)
    drawn.push(...(await offsetMatrices(page)))
    expect(drawn).toEqual([])
    // The step was sampled as it played, not only once it had landed.
    if (transition) expect(moving).toBeGreaterThan(0)
}

// Each choice before the tap that commits is made with the clock running.
async function choose(page: Page, ship: string, choice?: string) {
    await page.clock.resume()
    await press(page, ship)
    if (choice) await power(page, choice)
}

const undo = (page: Page) => () => page.evaluate(() => void window.hwSession.undo())

test('every power, its Undo and history steps move without an offset matrix()', async ({
    page
}) => {
    await openScenario(page, 'Every power', { clock: true })
    await choose(page, 'Ship Large green', 'Move')
    await expectNoOffsetMatrix(page, () => press(page, /^Bank Large /))
    await expectNoOffsetMatrix(page, undo(page))

    await choose(page, 'Ship Large green', 'Capture')
    await expectNoOffsetMatrix(page, () => press(page, /^Capture /))
    await expectNoOffsetMatrix(page, undo(page))

    await choose(page, 'Ship Large green', 'Trade')
    await expectNoOffsetMatrix(page, () => press(page, 'Bank Large red'))
    await expectNoOffsetMatrix(page, undo(page))

    await choose(page, 'Ship Large green')
    await expectNoOffsetMatrix(page, () => power(page, 'Sacrifice'))
    await expectNoOffsetMatrix(page, undo(page))

    await choose(page, 'Ship Large green')
    await expectNoOffsetMatrix(page, () => power(page, 'Build'))
    const history = (step: 'goToPreviousAction' | 'goToBeginning' | 'goToEnd') => () =>
        page.evaluate((name) => void window.hwSession.history[name](), step)
    await expectNoOffsetMatrix(page, history('goToPreviousAction'))
    await expectNoOffsetMatrix(page, history('goToEnd'))
    await expectNoOffsetMatrix(page, history('goToBeginning'))
    await expectNoOffsetMatrix(page, history('goToEnd'))
})

test('a move along a lane, in every board view, moves without an offset matrix()', async ({
    page
}) => {
    await openScenario(page, 'Middle game', { clock: true })
    await page.evaluate(() => {
        const session = window.hwSession
        session.toggleTopDownView()
        session.toggleWideMap()
        session.toggleTurned()
    })
    await settle(page)
    await choose(page, 'Ship Large blue', 'Move')
    await expectNoOffsetMatrix(page, () => press(page, /^Move to system /))
    await expectNoOffsetMatrix(page, undo(page))
})

test('a catastrophe moves without an offset matrix()', async ({ page }) => {
    await openScenario(page, 'Catastrophe', { clock: true })
    await expectNoOffsetMatrix(page, () => press(page, /^Blow up green in system /))
    await expectNoOffsetMatrix(page, undo(page))
})

test('a homeworld built from the Bank shows without an offset matrix()', async ({ page }) => {
    await page.clock.install()
    await createGame(page)
    for (const tower of ['Bank Large red', 'Bank Small blue', 'Bank Large green']) {
        await expectNoOffsetMatrix(page, () => press(page, tower), { transition: false })
    }
    await expectNoOffsetMatrix(page, () =>
        page.getByRole('button', { name: 'Build homeworld', exact: true }).click()
    )
})
