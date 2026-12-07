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
    return page.evaluate(() => window.hexSession.gameState.activePlayerIds[0])
}

test('filling a cell hands the turn on, and Undo takes it back', async ({ page }) => {
    await createGame(page)
    const mover = await activePlayer(page)
    await press(page, 'place on F6')
    await expect.poll(() => actionCount(page)).toBe(1)
    expect(await activePlayer(page)).not.toBe(mover)

    await undoButton(page).click()
    await expect.poll(() => actionCount(page)).toBe(0)
    await expect(page.getByRole('button', { name: 'place on F6' })).toHaveCount(1)
})

for (const upright of [false, true]) {
    test(`a tap on a cell's centre fills it, among filled cells, ${upright ? 'upright' : 'across'}`, async ({
        page
    }) => {
        await openScenario(page, 'Middle game')
        if (upright) {
            await page.getByRole('button', { name: 'Upright board' }).click()
            await settle(page)
        }
        const target = page.getByRole('button', { name: /^place on / }).nth(20)
        const name = (await target.getAttribute('aria-label'))?.replace('place on ', '')
        const box = await target.boundingBox()
        expect(box).not.toBeNull()
        if (box === null || name === undefined) return
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
        await settle(page)
        expect(
            await page.evaluate((cell) => !!window.hexSession.gameState.board.stoneAt(cell), name)
        ).toBe(true)
    })
}

test("Blue may take Red's first stone, and Undo offers the swap again", async ({ page }) => {
    await openScenario(page, 'Swap or place')
    const swapper = await activePlayer(page)
    await page.getByRole('button', { name: 'Swap', exact: true }).click()
    await settle(page)
    expect(await page.evaluate((id) => window.hexSession.colorOf(id), swapper)).toBe('red')
    expect(await activePlayer(page)).not.toBe(swapper)

    await undoButton(page).click()
    await settle(page)
    await expect(page.getByRole('button', { name: 'Swap', exact: true })).toBeVisible()
})

test('joining your edges wins at once and draws a line along the winning chain', async ({
    page
}) => {
    await openScenario(page, 'Red one from a win')
    await press(page, 'place on D6')
    await settle(page)
    expect(await page.evaluate(() => window.hexSession.gameState.winningPlayerIds)).toHaveLength(1)
    await expect(page.locator('svg.hex-board .win-line .over')).toHaveCount(1)
    await expect(page.locator('svg.hex-board .mark.last')).toHaveCount(0)
    await expect(page.getByText(/^(You win|.+ wins)$/)).toBeVisible()
})

// The harness's own turn bar leaves when the game ends, moving the whole table, so the board is
// measured from the action card above it.
function cardAndBoard(page: import('@playwright/test').Page) {
    return page.evaluate(() => {
        const card = document.querySelector('.action-card')?.getBoundingClientRect()
        const board = document.querySelector('svg.hex-board')?.getBoundingClientRect()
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
        await openScenario(page, 'Red one from a win')
        const before = await cardAndBoard(page)
        await press(page, 'place on D6')
        await settle(page)
        await expect(page.getByText(/^(You win|.+ wins)$/)).toBeVisible()
        expect(await cardAndBoard(page)).toEqual(before)
    })
}

for (const [board, cells] of [
    ['9 × 9', 81],
    ['19 × 19', 361]
] as const) {
    test(`the ${board} board offers all its cells`, async ({ page }) => {
        await createGame(page, { board })
        expect(await page.getByRole('button', { name: /^place on / }).count()).toBe(cells)
        await press(page, 'place on A1')
        await expect.poll(() => actionCount(page)).toBe(1)
    })
}

test('the board turns upright and back, and labels hide, mid-game', async ({ page }) => {
    await openScenario(page, 'Middle game')
    const cells = await page.locator('svg.hex-board g.stone').count()
    for (const toggle of ['Upright board', 'Coordinates']) {
        await page.getByRole('button', { name: toggle }).click()
        await settle(page)
        await page.getByRole('button', { name: toggle }).click()
        await settle(page)
    }
    expect(await page.locator('svg.hex-board g.stone').count()).toBe(cells)
})

test('black and white recolours the stones, edges and cards, and names the colours so', async ({
    page
}) => {
    await openScenario(page, 'Middle game')
    const fills = () =>
        page.evaluate(() => {
            const fill = (selector: string) =>
                getComputedStyle(document.querySelector(selector) as Element).fill
            const stroke = (selector: string) =>
                getComputedStyle(document.querySelector(selector) as Element).stroke
            return {
                red: fill('svg.hex-board .fill.red'),
                blue: fill('svg.hex-board .fill.blue'),
                band: fill('svg.hex-board .band.red'),
                card: stroke('.tray .pipe.red')
            }
        })
    const prompt = page.getByText(/^Fill any empty cell with /)
    expect(await fills()).toEqual({
        red: 'rgb(208, 65, 58)',
        blue: 'rgb(47, 107, 191)',
        band: 'rgb(208, 65, 58)',
        card: 'rgb(208, 65, 58)'
    })
    await expect(prompt).toHaveText('Fill any empty cell with red')

    await page.getByRole('button', { name: 'Black and white' }).click()
    expect(await fills()).toEqual({
        red: 'rgb(31, 29, 27)',
        blue: 'rgb(251, 251, 249)',
        band: 'rgb(31, 29, 27)',
        card: 'rgb(31, 29, 27)'
    })
    await expect(prompt).toHaveText('Fill any empty cell with black')
    await expect(page.locator('.tray .spoken').first()).toHaveText(/^(black|white)/)

    await page.getByRole('button', { name: 'Black and white' }).click()
    await expect(prompt).toHaveText('Fill any empty cell with red')
})
