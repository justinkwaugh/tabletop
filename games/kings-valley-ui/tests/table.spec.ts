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
    return page.evaluate(() => window.kingsValleySession.gameState.activePlayerIds[0])
}

test('a move slides a soldier as far as it goes, and Undo takes it back a step at a time', async ({
    page
}) => {
    await createGame(page)
    const mover = await activePlayer(page)
    for (const soldier of [1, 2, 3, 4]) {
        await expect(page.locator(`[data-look="soldier-${soldier}-light-90"]`)).toHaveCount(1)
        await expect(page.locator(`[data-look="soldier-${soldier}-dark-270"]`)).toHaveCount(1)
    }
    await expect(page.getByRole('button', { name: 'king C1' })).toHaveCount(0)
    await press(page, 'soldier B1')
    await expect(page.getByRole('button', { name: 'slide to B3' })).toHaveCount(0)
    await press(page, 'slide to B4')
    await expect.poll(() => actionCount(page)).toBe(1)
    expect(await activePlayer(page)).not.toBe(mover)

    await undoButton(page).click()
    await expect.poll(() => actionCount(page)).toBe(0)
    await expect(page.getByRole('button', { name: 'slide to B4' })).toHaveCount(1)
    await undoButton(page).click()
    await expect(page.getByRole('button', { name: 'slide to B4' })).toHaveCount(0)
})

test('Redo beside Undo plays the undone move again, both keeping their places', async ({
    page
}) => {
    await createGame(page)
    const redo = page.getByRole('button', { name: 'Redo', exact: true })
    await expect(redo).toHaveCount(0)
    await press(page, 'soldier B1')
    await expect(redo).toBeDisabled()
    await press(page, 'slide to B4')
    await expect.poll(() => actionCount(page)).toBe(1)
    await undoButton(page).click()
    await expect.poll(() => actionCount(page)).toBe(0)
    await undoButton(page).click()
    await expect(page.getByRole('button', { name: 'slide to B4' })).toHaveCount(0)
    await expect(undoButton(page)).toBeDisabled()
    await expect(redo).toBeEnabled()
    await settle(page)
    await redo.click()
    await expect.poll(() => actionCount(page)).toBe(1)
    await expect(redo).toBeDisabled()
    // The same move: undone again, it chooses B1 again with B4 on offer.
    await undoButton(page).click()
    await expect.poll(() => actionCount(page)).toBe(0)
    await expect(page.getByRole('button', { name: 'slide to B4' })).toHaveCount(1)
})

test('a tap off the choices lets go of the chosen piece', async ({ page }) => {
    await createGame(page)
    await press(page, 'soldier B1')
    await expect(page.getByRole('button', { name: 'slide to B4' })).toHaveCount(1)
    await page.locator('svg.kv-board').click({ position: { x: 5, y: 5 } })
    await expect(page.getByRole('button', { name: 'slide to B4' })).toHaveCount(0)
})

test("a tap on a cell's centre reaches it, among pieces on every side", async ({ page }) => {
    await openScenario(page, 'Midgame')
    const piece = page.getByRole('button', { name: /^(soldier|king) / }).first()
    const box = await piece.boundingBox()
    expect(box).not.toBeNull()
    if (box === null) return
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    const target = page.getByRole('button', { name: /^slide to / }).first()
    await expect(target).toHaveCount(1)
    const cell = await target.boundingBox()
    expect(cell).not.toBeNull()
    if (cell === null) return
    await page.mouse.click(cell.x + cell.width / 2, cell.y + cell.height / 2)
    await settle(page)
    expect(await actionCount(page)).toBe(1)
})

test('a king come to rest in the valley wins', async ({ page }) => {
    await openScenario(page, 'Into the valley')
    await press(page, 'king C1')
    await press(page, 'slide to C3')
    await settle(page)
    await expect(page.getByText('Alice wins')).toBeVisible()
    await expect(page.getByText('The Stag rests in the valley')).toBeVisible()
})

test('shutting in the other king wins', async ({ page }) => {
    await openScenario(page, 'Trap the king')
    await press(page, 'soldier E5')
    await press(page, 'slide to B5')
    await settle(page)
    await expect(page.getByText('Alice wins')).toBeVisible()
    await expect(page.getByText("Bob's king is trapped")).toBeVisible()
})

test('a moon pushes a pillar a step, and the push can win', async ({ page }) => {
    await openScenario(page, 'Moon push')
    await press(page, 'pillar C6')
    await expect(page.getByRole('button', { name: 'push to B6' })).toHaveCount(1)
    await press(page, 'push to B6')
    await settle(page)
    await expect(page.getByText('Alice wins')).toBeVisible()
})

test('the hex board slides six ways', async ({ page }) => {
    await openScenario(page, 'Hex valley')
    await expect(
        page.locator(
            '[data-look^="king-"][data-look$="-150"], [data-look^="king-"][data-look$="-330"]'
        )
    ).toHaveCount(2)
    await press(page, 'king C1')
    await expect(page.getByRole('button', { name: /^slide to / })).toHaveCount(2)
    await press(page, 'slide to C3')
    await settle(page)
    await expect(page.getByText('Alice wins')).toBeVisible()
})

test('lined up in the hex corners, each side faces the other along the long line', async ({
    page
}) => {
    await openScenario(page, 'Hex corners')
    await expect(page.locator('[data-look$="-light-90"]')).toHaveCount(5)
    await expect(page.locator('[data-look$="-dark-270"]')).toHaveCount(5)
    await press(page, 'king A1')
    await press(page, 'slide to C3')
    await settle(page)
    await expect(page.getByText('Alice wins')).toBeVisible()
})

async function view(page: Page, name: string) {
    const opener = page.getByRole('button', { name: 'View options' })
    if ((await opener.getAttribute('aria-expanded')) !== 'true') await opener.click()
    const menu = page.getByRole('menu')
    await menu
        .getByRole('menuitemcheckbox', { name, exact: true })
        .or(menu.getByRole('menuitem', { name, exact: true }))
        .click()
}

test('the hex board lies across, and stands up as a narrower diamond', async ({ page }) => {
    await openScenario(page, 'Hex valley')
    await expect(page.locator('[data-look^="king-light-"][data-look$="-150"]')).toHaveCount(1)
    const board = page.locator('svg.kv-board')
    const across = Number((await board.getAttribute('width')) ?? 0)
    await view(page, 'Stand board up')
    await expect
        .poll(async () => Number((await board.getAttribute('width')) ?? 0))
        .toBeLessThan(across * 0.75)
    await expect(page.locator('[data-look^="king-light-"][data-look$="-60"]')).toHaveCount(1)
})

test('turning or standing the board up never leaves it blank for a frame', async ({ page }) => {
    await openScenario(page, 'Hex valley')
    // Drawn first: the page itself shows the board only once its pictures are ready.
    await expect(page.locator('svg.kv-board image[href*="board-top-"]')).toHaveCount(1)
    await page.evaluate(() => {
        const blank: string[] = []
        Reflect.set(window, 'kvBlankFrames', blank)
        const watch = () => {
            const top = document.querySelector('svg.kv-board image[href*="board-top-"]')
            const box = top?.getBoundingClientRect()
            if (box === undefined || box.width === 0)
                blank.push(`${Math.round(performance.now())} ${Reflect.get(window, 'kvStep')}`)
            requestAnimationFrame(watch)
        }
        requestAnimationFrame(watch)
    })
    for (const name of ['Turn board', 'Stand board up', 'Top-down view', 'Throne room']) {
        await page.evaluate((step) => Reflect.set(window, 'kvStep', step), name)
        await view(page, name)
        await page.keyboard.press('Escape')
        await expect
            .poll(() =>
                page.evaluate(
                    () => window.kingsValleySession.view === window.kingsValleySession.wantedView
                )
            )
            .toBe(true)
        await page.waitForTimeout(200)
    }
    expect(await page.evaluate(() => Reflect.get(window, 'kvBlankFrames'))).toEqual([])
})

test('the view menu turns and flattens the board', async ({ page }) => {
    await openScenario(page, 'Midgame')
    const board = page.locator('svg.kv-board')
    const viewBox = await board.getAttribute('viewBox')
    await view(page, 'Top-down view')
    await expect.poll(() => board.getAttribute('viewBox')).not.toBe(viewBox)
    await view(page, 'Turn board')
    await expect.poll(() => page.evaluate(() => window.kingsValleySession.turned)).toBe(true)
    await expect(page.getByRole('menuitemcheckbox', { name: 'Stand board up' })).toHaveCount(0)
})

test('each kind of board keeps its own ground and table, named by the one it would switch to', async ({
    page
}) => {
    const top = (style: string) => page.locator(`svg.kv-board image[href*="board-top-${style}-"]`)
    const table = page.locator('.kv-table')
    const tableTile = () =>
        table.evaluate((node) => getComputedStyle(node).backgroundImage.match(/table-[\w-]+/)?.[0])
    await openScenario(page, 'Midgame')
    await expect(top('trident')).toHaveCount(1)
    await expect.poll(tableTile).toBe('table-river-canvas')
    await view(page, 'Throne room')
    await expect(top('throne')).toHaveCount(1)
    await expect.poll(tableTile).toBe('table-red-stone')
    await expect(page.getByRole('menuitem', { name: 'Trident' })).toHaveCount(1)
    await openScenario(page, 'Hex valley')
    await expect(top('trident')).toHaveCount(1)
    await openScenario(page, 'Midgame')
    await expect(top('throne')).toHaveCount(1)
})

test('the Labyrinths share a ground of their own, with boulders for pillars at the Trident', async ({
    page
}) => {
    const top = (style: string) =>
        page.locator(`svg.kv-board image[href*="board-top-${style}-square-7"]`)
    await openScenario(page, 'Labyrinth midgame')
    await expect(top('throne')).toHaveCount(1)
    await expect(page.locator('[data-look="thicket"]')).toHaveCount(4)
    await view(page, 'Trident')
    await expect(top('trident')).toHaveCount(1)
    for (const place of [1, 2, 3, 4]) {
        await expect(page.locator(`[data-look="boulder-${place}"]`)).toHaveCount(1)
    }
    await openScenario(page, 'Midgame')
    await expect(
        page.locator('svg.kv-board image[href*="board-top-trident-square-5"]')
    ).toHaveCount(1)
    await view(page, 'Throne room')
    await openScenario(page, 'Moon push')
    await expect(top('trident')).toHaveCount(1)
    await expect(page.locator('[data-look^="boulder-"]')).toHaveCount(4)
})

test.describe('on a phone held sideways', () => {
    test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })

    test('the rules reference scrolls without closing, and a scroll elsewhere closes it', async ({
        page
    }) => {
        await openScenario(page, 'Moon push')
        await page.getByRole('button', { name: 'Rules reference' }).click()
        const panel = page.locator('.legend')
        await expect(panel).toBeVisible()
        expect(await panel.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true)
        await panel.evaluate((node) => node.scrollBy(0, 80))
        await expect.poll(() => panel.evaluate((node) => node.scrollTop)).toBeGreaterThan(0)
        await page.waitForTimeout(100)
        await expect(panel).toBeVisible()
        await page.evaluate(() =>
            document.querySelector('.table-scroller')?.dispatchEvent(new Event('scroll'))
        )
        await expect(panel).toHaveCount(0)
    })

    test('the view menu shows every option within the side panel', async ({ page }) => {
        await openScenario(page, 'Hex valley')
        await page.getByRole('button', { name: 'View options' }).click()
        const items = page
            .getByRole('menu')
            .getByRole('menuitemcheckbox')
            .or(page.getByRole('menuitem'))
        await expect(items).toHaveCount(5)
        const reached = await items.evaluateAll((nodes) =>
            nodes.map((node) => {
                const r = node.getBoundingClientRect()
                const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
                return hit !== null && node.contains(hit)
            })
        )
        expect(reached).toEqual([true, true, true, true, true])
    })
})

test.describe('on a phone held upright', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

    test('small player cards stand above the board, centred, and open the players', async ({
        page
    }) => {
        await openScenario(page, 'Hex valley')
        const cards = page.getByRole('button', { name: /Show the players$/ })
        await expect(cards).toHaveCount(2)
        await expect(cards.first()).toHaveAccessibleName(/^Alice, Stag, playing/)
        // No column peeks in at the edge: the board sits in the middle of the screen.
        const board = await page.locator('svg.kv-board').boundingBox()
        if (board === null) throw Error('The board is on screen')
        expect(Math.abs(board.x + board.width / 2 - 390 / 2)).toBeLessThan(2)
        await cards.nth(1).click()
        await expect(page.locator('.banner.dragon')).toBeInViewport({ ratio: 1 })
        await expect(page.locator('svg.kv-board')).not.toBeInViewport({ ratio: 0.5 })
    })
})
