import { expect, test, type Page } from '@playwright/test'
import {
    board,
    digFirstCanal,
    expectNoErrors,
    moveToFirstChoice,
    openScenario,
    pickTool,
    settle,
    watchErrors
} from './harness.js'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

// Where a square is drawn on the page.
function squareOf(page: Page) {
    return page.evaluate(() => {
        const box = document.querySelector('svg.mx-board .hit')?.getBoundingClientRect()
        return box && [box.x, box.y, box.width, box.height].map(Math.round)
    })
}

// Plays on until the game is over.
async function endGame(page: Page) {
    await page.evaluate(async () => {
        const session = window.mexicaSession
        while (session.gameState.result === undefined) {
            await session.endTurn()
            await session.waitForVisibleTransitionSettled()
        }
    })
    await settle(page)
}

test('a wide table holds the tools in the turn band, the board as printed', async ({ page }) => {
    await openScenario(page, 'Middle game')
    await expect(page.locator('.turn .tray')).toBeVisible()
    await expect(page.locator('.dock')).toHaveCount(0)
    expect(await page.evaluate(() => window.mexicaSession.quarterTurns)).toBe(0)
})

test.describe('on a phone held upright', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

    test('the board opens turned, over a dock of tools', async ({ page }) => {
        await openScenario(page, 'Middle game')
        expect(await page.evaluate(() => window.mexicaSession.quarterTurns)).toBe(1)
        const [dock, lake] = [
            await page.locator('.dock .tray').boundingBox(),
            await board(page).boundingBox()
        ]
        expect(dock?.width).toBe(390)
        expect((dock?.y ?? 0) + (dock?.height ?? 0)).toBeCloseTo(
            (lake?.y ?? 0) + (lake?.height ?? 0),
            0
        )
    })

    test('the board keeps its place when the turn passes', async ({ page }) => {
        await openScenario(page, 'Middle game')
        const before = await squareOf(page)
        await page.evaluate(() => window.mexicaSession.setViewingAsNonActivePlayer(true))
        await settle(page)
        await expect(page.locator('.dock .tray')).toHaveAttribute('inert', '')
        expect(await squareOf(page)).toEqual(before)
    })

    test('a long last turn is told in two lines, the board in its place', async ({ page }) => {
        await openScenario(page, 'Middle game')
        const before = await squareOf(page)
        await digFirstCanal(page)
        await pickTool(page, 'Take an action token (1 AP now, 1 AP later)')
        await settle(page)
        await digFirstCanal(page)
        await page.evaluate(() => window.mexicaSession.letGo())
        await moveToFirstChoice(page)
        await page.evaluate(() => window.mexicaSession.setViewingAsNonActivePlayer(true))
        await settle(page)
        await expect(page.locator('.band .last')).toHaveText(
            /^Carol … .*, then (moved|teleported) for/
        )
        expect(await squareOf(page)).toEqual(before)
    })

    // The harness's own history bar moves the whole table, so this looks at what the band and the
    // dock leave the board.
    test('a look back from the end of the game leaves the board its room', async ({ page }) => {
        const bandHeight = () =>
            page.locator('.band').evaluate((band) => band.getBoundingClientRect().height)
        await openScenario(page, 'Final scoring')
        await endGame(page)
        const end = await bandHeight()
        await expect(page.locator('.dock')).toHaveCount(0)
        for (let step = 0; step < 2; step++) {
            await page.evaluate(() => window.mexicaSession.history.goToPreviousAction())
            await settle(page)
            await expect(page.locator('.dock')).toHaveCount(0)
            expect(await bandHeight()).toBe(end)
        }
    })

    for (const width of [320, 360, 390]) {
        test(`the strip holds scores of three figures at ${width} px`, async ({ page }) => {
            await page.setViewportSize({ width, height: 844 })
            await openScenario(page, 'Middle game')
            const spare = await page.evaluate(() =>
                [...document.querySelectorAll('.strip button')].map((button) => {
                    const [plot, score, tokens] = ['.plot', '.score', '.tokens'].map((part) =>
                        button.querySelector(part)
                    )
                    if (!plot || !score || !tokens) return -1
                    score.textContent = '144'
                    const [edge, figures, masks] = [plot, score, tokens].map((part) =>
                        part.getBoundingClientRect()
                    )
                    return Math.min(masks.left - figures.right, edge.right - masks.right)
                })
            )
            expect(spare).toHaveLength(4)
            for (const room of spare) expect(room).toBeGreaterThanOrEqual(0)
        })
    }

    test('a plot in the strip opens the players column', async ({ page }) => {
        await openScenario(page, 'Middle game')
        await expect(page.locator('.side-column')).not.toBeInViewport({ ratio: 0.5 })
        await page.locator('.strip button').first().click()
        await expect(page.locator('.side-column')).toBeInViewport({ ratio: 0.9 })
    })
})
