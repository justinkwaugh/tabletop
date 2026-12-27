import { expect, test } from '@playwright/test'
import {
    actionCount,
    createGame,
    expectNoErrors,
    openScenario,
    press,
    settle,
    undoButton,
    watchErrors
} from './harness.js'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

function activePlayer(page: import('@playwright/test').Page) {
    return page.evaluate(() => window.ySession.gameState.activePlayerIds[0])
}

test('placing a stone hands the turn on, and Undo takes it back', async ({ page }) => {
    await createGame(page)
    const mover = await activePlayer(page)
    await press(page, 'place on E5')
    await expect.poll(() => actionCount(page)).toBe(1)
    expect(await activePlayer(page)).not.toBe(mover)

    await undoButton(page).click()
    await expect.poll(() => actionCount(page)).toBe(0)
    await expect(page.getByRole('button', { name: 'place on E5' })).toHaveCount(1)
})

test("a tap on a point's centre places there, among stones on every side", async ({ page }) => {
    await openScenario(page, 'Crowded board')
    const target = page.getByRole('button', { name: /^place on / }).first()
    const name = (await target.getAttribute('aria-label'))?.replace('place on ', '')
    const box = await target.boundingBox()
    expect(box).not.toBeNull()
    if (box === null || name === undefined) return
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await settle(page)
    expect(
        await page.evaluate((point) => !!window.ySession.gameState.board.stoneAt(point), name)
    ).toBe(true)
})

test("White may take Black's first stone, and Undo offers the swap again", async ({ page }) => {
    await openScenario(page, 'Swap or place')
    const swapper = await activePlayer(page)
    await page.getByRole('button', { name: 'Swap', exact: true }).click()
    await settle(page)
    expect(await page.evaluate((id) => window.ySession.colorOf(id), swapper)).toBe('black')
    expect(await activePlayer(page)).not.toBe(swapper)

    await undoButton(page).click()
    await settle(page)
    await expect(page.getByRole('button', { name: 'Swap', exact: true })).toBeVisible()
})

test('completing a Y wins at once and rings the winning chain', async ({ page }) => {
    await openScenario(page, 'One from a y')
    await press(page, 'place on C1')
    await settle(page)
    expect(await page.evaluate(() => window.ySession.gameState.winningPlayerIds)).toHaveLength(1)
    expect(await page.locator('svg.y-board .mark.won').count()).toBeGreaterThan(3)
})

// The harness's own turn bar leaves when the game ends, moving the whole table, so the board is
// measured from the action card above it.
function cardAndBoard(page: import('@playwright/test').Page) {
    return page.evaluate(() => {
        const card = document.querySelector('.action-card')?.getBoundingClientRect()
        const board = document.querySelector('svg.y-board')?.getBoundingClientRect()
        if (!card || !board) throw Error('The table has an action card and a board')
        return { card: Math.round(card.height), gap: Math.round(board.top - card.bottom) }
    })
}

for (const [width, height] of [
    [1280, 900],
    [390, 844],
    [320, 568]
] as const) {
    test(`the board stays put when the game ends, ${width} wide`, async ({ page }) => {
        await page.setViewportSize({ width, height })
        await openScenario(page, 'One from a y')
        const before = await cardAndBoard(page)
        await press(page, 'place on C1')
        await settle(page)
        await expect(page.getByText(/^(You win|.+ wins)$/)).toBeVisible()
        expect(await cardAndBoard(page)).toEqual(before)
    })
}

test('a hex board is played in cells named as on a Hex board', async ({ page }) => {
    await createGame(page, { board: 'Hex (size 9)' })
    expect(await page.getByRole('button', { name: /^place on / }).count()).toBe(45)
    await expect(page.getByText('on any empty cell')).toBeVisible()

    // Drawn as lines, the cells are points again.
    await page.getByRole('button', { name: 'Hexagons' }).click()
    await expect(page.getByText('on any empty point')).toBeVisible()
    await page.getByRole('button', { name: 'Hexagons' }).click()

    await press(page, 'place on A9')
    await expect.poll(() => actionCount(page)).toBe(1)
})

test('the board turns top-down or tilted and the stones lie loose, mid-game', async ({ page }) => {
    await openScenario(page, 'Crowded board')
    const stones = await page.locator('svg.y-board g.stone').count()
    for (const toggle of ['Top-down view', 'Loose stones', 'Coordinates']) {
        await page.getByRole('button', { name: toggle }).click()
        await settle(page)
        await page.getByRole('button', { name: toggle }).click()
        await settle(page)
    }
    expect(await page.locator('svg.y-board g.stone').count()).toBe(stones)
})

test('the History panel replays a placement, and lists a swap without offering to replay it', async ({
    page
}) => {
    await openScenario(page, 'Swap or place')
    await page.getByRole('button', { name: 'Swap', exact: true }).click()
    await settle(page)
    // A press made just after the swap can go unheard, so it is made again until it lands.
    const swapped = await actionCount(page)
    await expect(async () => {
        await press(page, 'place on F5')
        await settle(page)
        expect(await actionCount(page)).toBe(swapped + 1)
    }).toPass()
    await page.getByRole('tab', { name: 'History' }).click()
    const history = page.locator('.history')
    const swap = history.getByText(/swapped/)
    await expect(swap).toBeVisible()
    await expect(history.getByRole('button').filter({ has: swap })).toHaveCount(0)
    const placement = history.getByRole('button', { name: / on F5$/ })
    await expect(placement).toHaveAttribute('title', 'Replay on the board')
    await placement.click()
    await expect(placement).toHaveClass(/replaying/)
    await expect(placement).not.toHaveClass(/replaying/)
})

test.describe('a short desktop window', () => {
    test.use({ viewport: { width: 1000, height: 300 } })

    test('the tatami follows the board as its column scrolls', async ({ page }) => {
        await createGame(page)
        // The board's top on screen, and the tatami's (the scroller's second background layer).
        const tops = () =>
            page.evaluate(() => {
                const scroller = document.querySelector<HTMLElement>('.table-scroller')
                const board = document.querySelector('svg.y-board')
                const layer = scroller ? getComputedStyle(scroller).backgroundPosition : ''
                return {
                    board: board?.getBoundingClientRect().top ?? NaN,
                    mat: parseFloat(layer.split(',')[1]?.trim().split(' ')[1] ?? 'NaN')
                }
            })
        const before = await tops()
        const scrolled = await page.evaluate(() => {
            const column = document.querySelector<HTMLElement>('.game-column')
            if (!column) return 0
            column.scrollTop = 30
            return column.scrollTop
        })
        expect(scrolled).toBeGreaterThan(0)
        await expect
            .poll(async () => {
                const after = await tops()
                return Math.round(after.mat - before.mat - (after.board - before.board))
            })
            .toBe(0)
        expect((await tops()).board).toBeLessThan(before.board)
    })
})

test.describe('a phone held sideways', () => {
    test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })

    test('folds the side column to a rail and gives the board the width', async ({ page }) => {
        await openScenario(page, 'Crowded board')
        const rail = page.locator('.y-rail')
        await expect(rail).toBeVisible()
        const board = await page.locator('svg.y-board').boundingBox()
        const railBox = await rail.boundingBox()
        expect(board).not.toBeNull()
        expect(railBox).not.toBeNull()
        if (board === null || railBox === null) return
        expect(board.x).toBeGreaterThanOrEqual(railBox.x + railBox.width - 1)
        // The prompt and the toggles beside the board, not over it.
        const prompt = await page.locator('.action-card').boundingBox()
        expect(prompt?.x ?? 0).toBeGreaterThanOrEqual(board.x + board.width - 1)
        const toggle = await page.getByRole('button', { name: 'Coordinates' }).boundingBox()
        expect(toggle?.x ?? 0).toBeGreaterThanOrEqual(board.x + board.width - 1)

        await rail.getByRole('button', { name: 'History', exact: true }).click()
        await expect(rail).toBeHidden()
        await expect(page.locator('.history')).toBeVisible()
    })
})

test.describe('a phone held upright', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

    test('has no rail', async ({ page }) => {
        await openScenario(page, 'Crowded board')
        await expect(page.locator('.y-rail')).toHaveCount(0)
    })
})
