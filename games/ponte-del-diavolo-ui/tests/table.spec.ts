import { expect, test, type Page } from '@playwright/test'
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

function activePlayer(page: Page) {
    return page.evaluate(() => window.ponteSession.gameState.activePlayerIds[0])
}

function tileCount(page: Page) {
    return page.locator('svg.ponte-board g.tile').count()
}

test("a turn's two tiles hand it on, and Undo takes the second back", async ({ page }) => {
    await createGame(page)
    const mover = await activePlayer(page)
    await press(page, 'place a tile on E5')
    await expect.poll(() => actionCount(page)).toBe(1)
    expect(await activePlayer(page)).toBe(mover)
    await press(page, 'place a tile on B2')
    await expect.poll(() => actionCount(page)).toBe(2)
    expect(await activePlayer(page)).not.toBe(mover)

    await undoButton(page).click()
    await expect.poll(() => actionCount(page)).toBe(1)
    expect(await activePlayer(page)).toBe(mover)
    await expect(page.getByRole('button', { name: 'place a tile on B2' })).toHaveCount(1)
})

for (const flat of [false, true]) {
    test(`a tap on a square's centre places a tile there, among tiles and bridges, ${flat ? 'flat' : 'tilted'}`, async ({
        page
    }) => {
        await openScenario(page, 'Bridge directions')
        if (flat) {
            await page.getByRole('button', { name: 'Top-down view' }).click()
            await settle(page)
        }
        const target = page.getByRole('button', { name: /^place a tile on / }).nth(20)
        const square = (await target.getAttribute('aria-label'))?.replace('place a tile on ', '')
        const box = await target.boundingBox()
        expect(box).not.toBeNull()
        if (box === null || square === undefined) return
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
        await settle(page)
        expect(
            await page.evaluate(
                (name) => !!window.ponteSession.gameState.board.tileAt(name),
                square
            )
        ).toBe(true)
    })
}

test('Bob may swap and take white, and Undo offers the swap again', async ({ page }) => {
    await openScenario(page, 'Swap')
    const swapper = await activePlayer(page)
    await page.getByRole('button', { name: 'Swap', exact: true }).click()
    await settle(page)
    expect(await page.evaluate((id) => window.ponteSession.colorOf(id), swapper)).toBe('white')
    expect(await activePlayer(page)).not.toBe(swapper)

    await undoButton(page).click()
    await settle(page)
    await expect(page.getByRole('button', { name: 'Swap', exact: true })).toBeVisible()
})

test('a bridge is built from a tile to one it may reach, beside a bridge but never across', async ({
    page
}) => {
    await openScenario(page, 'Parallel bridges')
    await press(page, 'build a bridge from E3')
    await expect(page.getByRole('button', { name: 'bridge to F5' })).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'bridge to D5' })).toHaveCount(0)
    await press(page, 'bridge to F5')
    await settle(page)
    expect(await page.evaluate(() => window.ponteSession.gameState.board.bridges.length)).toBe(2)
    await expect(page.locator('svg.ponte-board g.bridge')).toHaveCount(2)
})

// Last turns: Alice passes, then Bob's two tiles end the game.
async function playToTheEnd(page: Page) {
    await page.getByRole('button', { name: 'Pass', exact: true }).click()
    await settle(page)
    for (let tile = 0; tile < 2; tile++) {
        const name = await page
            .getByRole('button', { name: /^place a tile on / })
            .first()
            .getAttribute('aria-label')
        await press(page, name ?? '')
        await settle(page)
    }
}

test("the end names the winner and stands each scoring network's points on the board", async ({
    page
}) => {
    await openScenario(page, 'Last turns')
    await playToTheEnd(page)
    expect(await page.evaluate(() => window.ponteSession.gameState.result)).toBeDefined()
    await expect(page.getByText(/^(You win|.+ wins|Draw)$/)).toBeVisible()
    await expect(page.locator('svg.ponte-board .network-label').first()).toBeVisible()

    // A number lights its network and fades the rest; a second tap lets go.
    const label = page.locator('svg.ponte-board .network-label').first()
    await label.dispatchEvent('click')
    expect(await page.locator('svg.ponte-board .veil').count()).toBeGreaterThan(0)
    await label.dispatchEvent('click')
    await expect(page.locator('svg.ponte-board .veil')).toHaveCount(0)
})

// The harness's own turn bar leaves when the game ends, moving the whole table, so the board is
// measured from the action card above it.
function cardAndBoard(page: Page) {
    return page.evaluate(() => {
        const card = document.querySelector('.action-card')?.getBoundingClientRect()
        const board = document.querySelector('svg.ponte-board')?.getBoundingClientRect()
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
        await openScenario(page, 'Last turns')
        const before = await cardAndBoard(page)
        await playToTheEnd(page)
        await expect(page.getByText(/^(You win|.+ wins|Draw)$/)).toBeVisible()
        expect(await cardAndBoard(page)).toEqual(before)
    })
}

for (const [board, squares] of [
    ['8 × 8', 64],
    ['12 × 12', 144]
] as const) {
    test(`the ${board} board offers all its squares`, async ({ page }) => {
        await createGame(page, { board })
        expect(await page.getByRole('button', { name: /^place a tile on / }).count()).toBe(squares)
        await press(page, 'place a tile on A1')
        await expect.poll(() => actionCount(page)).toBe(1)
    })
}

test('the board shows top-down and back, turns both ways, and labels hide, mid-game', async ({
    page
}) => {
    await openScenario(page, 'Bridge directions')
    const tiles = await tileCount(page)
    for (const toggle of ['Top-down view', 'Coordinates']) {
        await page.getByRole('button', { name: toggle }).click()
        await settle(page)
        await page.getByRole('button', { name: toggle }).click()
        await settle(page)
    }
    for (const turn of ['Turn clockwise', 'Turn anticlockwise']) {
        await page.getByRole('button', { name: turn }).click()
        await settle(page)
    }
    expect(await tileCount(page)).toBe(tiles)
    expect(await page.evaluate(() => window.ponteSession.turns)).toBe(0)
})
