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
    return page.evaluate(() => window.amazonsSession.gameState.activePlayerIds[0])
}

test('a turn moves an amazon and shoots, and Undo takes it back a step at a time', async ({
    page
}) => {
    await createGame(page)
    const mover = await activePlayer(page)
    await press(page, 'amazon D1')
    await press(page, 'move to D7')
    await expect.poll(() => actionCount(page)).toBe(1)
    expect(await activePlayer(page)).toBe(mover)
    await press(page, 'shoot at G7')
    await expect.poll(() => actionCount(page)).toBe(2)
    expect(await activePlayer(page)).not.toBe(mover)

    await undoButton(page).click()
    await expect.poll(() => actionCount(page)).toBe(1)
    await expect(page.getByRole('button', { name: 'shoot at G7' })).toHaveCount(1)
    // Undoing the move sends the amazon home still chosen; the next Undo lets her go.
    await undoButton(page).click()
    await expect.poll(() => actionCount(page)).toBe(0)
    await expect(page.getByRole('button', { name: 'move to D7' })).toHaveCount(1)
    await undoButton(page).click()
    await expect(page.getByRole('button', { name: 'move to D7' })).toHaveCount(0)
})

test('a tap off the choices lets go of the chosen amazon', async ({ page }) => {
    await createGame(page)
    await press(page, 'amazon D1')
    await expect(page.getByRole('button', { name: 'move to D5' })).toHaveCount(1)
    const label = page.getByText('Choose an amazon to move')
    await expect(label).toHaveCount(0)
    await page.locator('svg.amazons-board').click({ position: { x: 5, y: 5 } })
    await expect(page.getByRole('button', { name: 'move to D5' })).toHaveCount(0)
    await expect(label).toHaveCount(1)
})

test("a tap on a square's centre reaches it, among pieces on every side", async ({ page }) => {
    await openScenario(page, 'Midgame')
    const amazon = page.getByRole('button', { name: /^amazon / }).first()
    const box = await amazon.boundingBox()
    expect(box).not.toBeNull()
    if (box === null) return
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    const target = page.getByRole('button', { name: /^move to / }).first()
    await expect(target).toHaveCount(1)
    const name = (await target.getAttribute('aria-label'))?.replace('move to ', '')
    const square = await target.boundingBox()
    expect(square).not.toBeNull()
    if (square === null || name === undefined) return
    await page.mouse.click(square.x + square.width / 2, square.y + square.height / 2)
    await settle(page)
    expect(await actionCount(page)).toBe(1)
})

test("Black may take over White's opening, and Undo offers the swap again", async ({ page }) => {
    await openScenario(page, 'Swap or move')
    const swapper = await activePlayer(page)
    await page.getByRole('button', { name: 'Swap', exact: true }).click()
    await settle(page)
    expect(await page.evaluate((id) => window.amazonsSession.colorOf(id), swapper)).toBe('white')
    expect(await activePlayer(page)).not.toBe(swapper)

    await undoButton(page).click()
    await settle(page)
    await expect(page.getByRole('button', { name: 'Swap', exact: true })).toBeVisible()
})

test('shutting the last amazon in ends the game', async ({ page }) => {
    await openScenario(page, 'One move left')
    await press(page, 'amazon G1')
    await press(page, 'move to G8')
    await settle(page)
    await press(page, 'shoot at E10')
    await settle(page)
    await expect(page.getByText('Alice wins')).toBeVisible()
    await expect(page.getByText('Bob cannot move')).toBeVisible()
})

test('sealing the board ends a game set to end when sealed off', async ({ page }) => {
    await openScenario(page, 'Seal to win')
    await press(page, 'amazon J4')
    await press(page, 'move to J5')
    await settle(page)
    await press(page, 'shoot at J6')
    await settle(page)
    await expect(page.getByText('Alice wins')).toBeVisible()
    await expect(page.getByText('sealed off, 46 to 36')).toBeVisible()
})

test('the view menu turns and flattens the board, hides territory and badges, and dusts the craters red', async ({
    page
}) => {
    await openScenario(page, 'Sealed regions')
    const board = page.locator('svg.amazons-board')
    const option = (name: string) => page.getByRole('menuitemcheckbox', { name })
    await expect(board.locator('.territory')).toHaveCount(2)
    await expect(board.locator('.badge')).toHaveCount(8)
    await page.getByRole('button', { name: 'View options' }).click()
    // The menu stays open while options are changed.
    await option('Territory').click()
    await option('Room badges').click()
    await expect(option('Territory')).toHaveAttribute('aria-checked', 'false')
    await expect(board.locator('.territory')).toHaveCount(0)
    await expect(board.locator('.badge')).toHaveCount(0)
    await expect(board.locator('image[href*="craters-red"]')).toHaveCount(0)
    await option('Red dust').click()
    await expect(board.locator('image[href*="craters-red"]').first()).toBeAttached()
    const viewBox = await board.getAttribute('viewBox')
    await option('Top-down view').click()
    await expect.poll(() => board.getAttribute('viewBox')).not.toBe(viewBox)
    const turns = () => page.evaluate(() => window.amazonsSession.quarterTurns)
    await page.getByRole('menuitem', { name: 'Turn board 90° clockwise' }).click()
    await expect.poll(turns).toBe(1)
    await page.getByRole('menuitem', { name: 'Turn board 90° anticlockwise' }).click()
    await page.getByRole('menuitem', { name: 'Turn board 90° anticlockwise' }).click()
    await expect.poll(turns).toBe(3)
    // Escape closes it.
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)
})

for (const [width, height] of [
    [568, 320],
    [600, 540]
] as const) {
    test.describe(`a narrow screen held sideways, ${width} × ${height}`, () => {
        test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })

        test('leaves the small player cards out, the board taking the height', async ({ page }) => {
            await openScenario(page, 'Midgame')
            await expect(page.locator('.strip')).toHaveCount(0)
        })
    })
}

test.describe('a phone held upright', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

    test("opens on the game, a player's small card turning to the players", async ({ page }) => {
        await openScenario(page, 'Midgame')
        const tablet = page.locator('.tablet').first()
        const left = async () => (await tablet.boundingBox())?.x ?? NaN
        expect(await left()).toBeLessThan(0)
        await page.getByRole('button', { name: /^Alice: .*Show the players$/ }).click()
        await expect.poll(left).toBeGreaterThanOrEqual(0)
        const box = await tablet.boundingBox()
        expect((box?.x ?? 0) + (box?.width ?? Infinity)).toBeLessThanOrEqual(390)
        await expect(page.getByRole('tab', { name: 'Players' })).toHaveAttribute(
            'aria-selected',
            'true'
        )
    })
})
