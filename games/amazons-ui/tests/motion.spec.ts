import { expect, test, type Page } from '@playwright/test'
import {
    actionCount,
    expectNoErrors,
    expectOnlyErrors,
    openScenario,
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
        [...document.querySelectorAll('svg.amazons-board *')]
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

// Every node a step moved or faded is back at rest once it lands. The laurels of the amazons
// not chosen rest faded by design: an Undo of a move chooses its amazon again.
function restless(page: Page) {
    return page.evaluate(
        () =>
            [...document.querySelectorAll('svg.amazons-board g:not(.unchosen)')].filter(
                (node) =>
                    node.getAttribute('opacity') !== '0' && getComputedStyle(node).opacity !== '1'
            ).length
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
    expect(await restless(page)).toBe(0)
}

for (const flat of [true, false]) {
    test(`moves, shots, Undo and history steps move without an offset matrix(), ${flat ? 'flat' : 'tilted'}`, async ({
        page
    }) => {
        await openScenario(page, 'Swap or move', { clock: true })
        await page.evaluate((want) => {
            if (window.amazonsSession.flatBoard !== want) window.amazonsSession.toggleFlatBoard()
        }, flat)
        await press(page, 'amazon D10')
        await expectNoOffsetMatrix(page, () => press(page, 'move to D8'))
        await settle(page)
        await expectNoOffsetMatrix(page, () => press(page, 'shoot at B6'))
        const history = (step: 'goToPreviousAction' | 'goToBeginning' | 'goToEnd') => () =>
            page.evaluate((name) => void window.amazonsSession.history[name](), step)
        await expectNoOffsetMatrix(page, history('goToPreviousAction'))
        await expectNoOffsetMatrix(page, history('goToBeginning'))
        await expectNoOffsetMatrix(page, history('goToEnd'))
        await expectNoOffsetMatrix(page, () =>
            page.evaluate(() => void window.amazonsSession.undo())
        )
        await expectNoOffsetMatrix(page, () =>
            page.evaluate(() => void window.amazonsSession.undo())
        )
    })
}

test('a move that ends the game lands without an offset matrix()', async ({ page }) => {
    await openScenario(page, 'One move left', { clock: true })
    await press(page, 'amazon G1')
    await expectNoOffsetMatrix(page, () => press(page, 'move to G8'))
    await settle(page)
    await expectNoOffsetMatrix(page, () => press(page, 'shoot at E10'))
})

test('a step that fails to play leaves the next choices on show', async ({ page }) => {
    await openScenario(page, 'Swap or move')
    await press(page, 'amazon D10')
    await press(page, 'move to D8')
    await settle(page)
    await page.evaluate(() => {
        const animator = window.amazonsSession.moveInterrupter
        if (animator === undefined) throw Error('The board animates')
        const shoot = () => {
            Reflect.deleteProperty(animator, 'shoot')
            throw Error('A failure to play the shot')
        }
        Object.assign(animator, { shoot })
    })
    const before = await actionCount(page)
    await press(page, 'shoot at B6')
    await settle(page)
    expect(await actionCount(page)).toBe(before + 1)
    await press(page, 'amazon G1')
    const marks = page.locator('svg.amazons-board .mark')
    expect(await marks.count()).toBeGreaterThan(1)
    // The laurels not chosen rest faded, by a transition of their own.
    await expect
        .poll(() =>
            marks.evaluateAll((nodes) => nodes.map((node) => node.style.opacity).filter(Boolean))
        )
        .toEqual([])
    expectOnlyErrors(page, 'A failure to play the shot')
})

test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' })

    test('a shot shows its arrow at rest at once', async ({ page }) => {
        await openScenario(page, 'Swap or move')
        await press(page, 'amazon D10')
        await press(page, 'move to D8')
        await settle(page)
        const shown = await page.evaluate(async () => {
            const session = window.amazonsSession
            const before = session.gameState.board.arrows.length
            // B6, a diagonal from D8.
            await session.chooseSquare(55)
            return {
                added: session.gameState.board.arrows.length - before,
                playing: session.updatingVisibleState
            }
        })
        expect(shown).toEqual({ added: 1, playing: false })
    })
})
