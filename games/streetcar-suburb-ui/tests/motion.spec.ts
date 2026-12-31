import { expect, test, type Page } from '@playwright/test'
import { expectNoErrors, openScenario, press, settle, watchErrors } from './harness.js'

// Firefox 140 leaves the offset of an SVG matrix() transform out of a CSS zoom, and the board is
// drawn under one at view scale, so nothing on the board may move by a matrix() with an offset.
// Each step is sampled frame by frame on a paused clock.

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

function offsetMatrices(page: Page) {
    return page.evaluate(() =>
        [...document.querySelectorAll('svg.board *')]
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

// Once a step lands, nothing on the board is left moved, stretched or faded. The board's plane
// is squashed by the tilt for good.
function restless(page: Page) {
    return page.evaluate(
        () =>
            [...document.querySelectorAll('svg.board g:not(.plane)')].filter(
                (node) =>
                    (getComputedStyle(node).opacity !== '1' && !node.classList.contains('ghost')) ||
                    /scale|translate\((?!-?[\d.]+ -?[\d.]+\)$)/.test(
                        node.getAttribute('transform') ?? ''
                    )
            ).length
    )
}

async function expectNoOffsetMatrix(page: Page, step: () => Promise<unknown>) {
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 5000))
    await page.clock.runFor(20)
    await step()
    const drawn: string[] = []
    for (let i = 0; i <= 50; i++) {
        drawn.push(...(await offsetMatrices(page)))
        await page.clock.runFor(20)
    }
    await page.clock.resume()
    await settle(page)
    drawn.push(...(await offsetMatrices(page)))
    expect(drawn).toEqual([])
    expect(await restless(page)).toBe(0)
}

for (const [pieces, style, pyramids] of [
    ['the town', 'town', false],
    ['cubes', 'abstract', false],
    ['cubes in pyramids', 'abstract', true]
] as const) {
    for (const topDown of [false, true]) {
        test(`lines, houses, buildings, Undo and history move without an offset matrix(), ${pieces}${topDown ? ', top-down' : ''}`, async ({
            page
        }) => {
            await openScenario(page, 'Building boom', { clock: true })
            await page.evaluate(
                ({ style, topDown, pyramids }) => {
                    const session = window.streetcarSession
                    session.setBoardStyle(style)
                    if (session.topDownView !== topDown) session.toggleTopDownView()
                    if (session.pyramids !== pyramids) session.togglePyramids()
                },
                { style, topDown, pyramids }
            )
            await settle(page)
            const line = page.getByRole('button', { name: /^Lay a line along / }).first()
            await expectNoOffsetMatrix(page, () => line.press('Enter'))
            await expectNoOffsetMatrix(page, () => press(page, 'Take the house on F5'))
            const history = (step: 'goToPreviousAction' | 'goToBeginning' | 'goToEnd') => () =>
                page.evaluate((name) => void window.streetcarSession.history[name](), step)
            await expectNoOffsetMatrix(page, history('goToPreviousAction'))
            await expectNoOffsetMatrix(page, history('goToBeginning'))
            await expectNoOffsetMatrix(page, history('goToEnd'))
            await expectNoOffsetMatrix(page, () =>
                page.evaluate(() => void window.streetcarSession.undo())
            )
            await expectNoOffsetMatrix(page, () =>
                page.evaluate(() => void window.streetcarSession.undo())
            )
        })
    }
}

// Safari repaints a moving group a hair short of its edge, so what rides a new stretch keeps room
// round it, or a sliver of it stays where it stopped.
for (const [scenario, rider] of [
    ['Building boom', 'streetcar'],
    ['Tall blocks', 'cyclist']
] as const) {
    test(`the ${rider} riding a new line has room round it`, async ({ page }) => {
        await openScenario(page, scenario, { clock: true })
        await page.evaluate(() => window.streetcarSession.setBoardStyle('town'))
        await expect(page.locator('svg.board [data-look^="house-"]').first()).toBeAttached()
        await settle(page)
        await page.clock.pauseAt(await page.evaluate(() => Date.now() + 5000))
        await page
            .getByRole('button', { name: /^Lay a line along / })
            .first()
            .press('Enter')
        await page.clock.runFor(200)
        const riding = page.locator('.rider').last()
        await expect(riding.locator(`[data-look^="${rider}-"]`).first()).toBeAttached()
        const room = await riding.evaluate((moving) => {
            const around = moving.querySelector('rect')!.getBBox()
            // Each look's own window on its sheet, which getBBox leaves unclipped.
            const drawn = [...moving.querySelectorAll<SVGSVGElement>('svg[data-look]')].map(
                (look) => ({
                    x: look.x.baseVal.value,
                    y: look.y.baseVal.value,
                    width: look.width.baseVal.value,
                    height: look.height.baseVal.value
                })
            )
            return Math.min(
                ...drawn.flatMap((box) => [
                    box.x - around.x,
                    box.y - around.y,
                    around.x + around.width - box.x - box.width,
                    around.y + around.height - box.y - box.height
                ])
            )
        })
        expect(room).toBeGreaterThan(1.5)
    })
}

// Before the pieces' pictures are decoded none is drawn, so a step of the history has none to move.
test('history steps back quietly while the pieces’ pictures are on their way', async ({ page }) => {
    let release = () => {}
    const released = new Promise<void>((resolve) => (release = resolve))
    await page.route('**/images/looks/**', async (route) => {
        // The dev server also serves each picture's address as a module.
        if (route.request().resourceType() === 'image') await released
        await route.continue()
    })
    await openScenario(page, 'Midgame')
    const pieces = page.locator('svg.board .piece')
    // Three turns back.
    for (let step = 1; step <= 9; step++) {
        await page.evaluate(() => window.streetcarSession.history.goToPreviousAction())
        await settle(page)
    }
    await expect(pieces).toHaveCount(0)
    release()
    await expect(pieces).not.toHaveCount(0)
})

test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' })

    test('a house taken shows the buildings standing at once', async ({ page }) => {
        await openScenario(page, 'Building boom')
        const shown = await page.evaluate(async () => {
            const session = window.streetcarSession
            const cell = [...session.removableCells].find(
                (candidate) => session.previewRemoval(candidate)?.built.length === 3
            )
            if (cell === undefined) throw Error('Building boom has its house')
            await session.removeHouse(cell)
            return { taken: session.gameState.actionCount, playing: session.updatingVisibleState }
        })
        expect(shown).toEqual({ taken: 1, playing: false })
    })
})
