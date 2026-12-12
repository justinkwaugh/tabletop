import { expect, test, type Page } from '@playwright/test'
import { expectNoErrors, openScenario, press, settle, watchErrors } from './harness.js'

// Firefox 140 leaves the offset of an SVG matrix() transform out of a CSS zoom, and the board is
// drawn under one at view scale, so nothing on the board may move by a matrix() with an offset.
// Each step is sampled frame by frame on a paused clock.

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

function offsetMatrices(page: Page) {
    return page.evaluate(() =>
        [...document.querySelectorAll('svg.kv-board *')]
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

// Every node a step moved or faded is back at rest once it lands.
function restless(page: Page) {
    return page.evaluate(
        () =>
            [...document.querySelectorAll('svg.kv-board g')].filter(
                (node) =>
                    (node.getAttribute('opacity') !== '0' &&
                        getComputedStyle(node).opacity !== '1') ||
                    (node.getAttribute('transform') ?? '').includes('rotate') ||
                    (node.closest('.piece') !== null &&
                        node.parentElement?.closest('.piece') !== null &&
                        node.getAttribute('transform') !== null)
            ).length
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
    expect(await restless(page)).toBe(0)
}

for (const flat of [true, false]) {
    test(`slides, Undo and history steps move without an offset matrix(), ${flat ? 'flat' : 'tilted'}`, async ({
        page
    }) => {
        await openScenario(page, 'Into the valley', { clock: true })
        await page.evaluate((want) => {
            if (window.kingsValleySession.flatBoard !== want)
                window.kingsValleySession.toggleFlatBoard()
        }, flat)
        await press(page, 'soldier A1')
        await expectNoOffsetMatrix(page, () => press(page, 'slide to A4'))
        await settle(page)
        await press(page, 'soldier E5')
        await expectNoOffsetMatrix(page, () => press(page, 'slide to E1'))
        const history = (step: 'goToPreviousAction' | 'goToBeginning' | 'goToEnd') => () =>
            page.evaluate((name) => void window.kingsValleySession.history[name](), step)
        await expectNoOffsetMatrix(page, history('goToPreviousAction'))
        await expectNoOffsetMatrix(page, history('goToBeginning'))
        await expectNoOffsetMatrix(page, history('goToEnd'))
        await expectNoOffsetMatrix(page, () =>
            page.evaluate(() => void window.kingsValleySession.undo())
        )
    })
}

test('a move into the valley and a push land without an offset matrix()', async ({ page }) => {
    await openScenario(page, 'Into the valley', { clock: true })
    await press(page, 'king C1')
    await expectNoOffsetMatrix(page, () => press(page, 'slide to C3'))
    await openScenario(page, 'Moon push', { clock: true })
    await press(page, 'pillar C6')
    await expectNoOffsetMatrix(page, () => press(page, 'push to D6'))
})

test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' })

    test('a slide shows the piece at rest at once', async ({ page }) => {
        await openScenario(page, 'Into the valley')
        await press(page, 'soldier A1')
        const shown = await page.evaluate(async () => {
            const session = window.kingsValleySession
            // A4: up the A file from A1.
            await session.chooseCell(15)
            return { moved: session.gameState.actionCount, playing: session.updatingVisibleState }
        })
        expect(shown).toEqual({ moved: 1, playing: false })
    })
})
