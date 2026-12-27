import { expect, test, type Page } from '@playwright/test'
import {
    actionCount,
    activePlayer,
    closeViewMenu,
    createGame,
    expectNoErrors,
    isWallAt,
    openScenario,
    panel,
    piecesDrawn,
    piecesHeld,
    press,
    settle,
    stackAt,
    toggleView,
    undoButton,
    viewControl,
    watchErrors
} from './harness.js'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

function kind(page: Page, name: string) {
    return page.getByRole('radio', { name, exact: true })
}

test("each player's first stone is the other's colour, and Undo takes it back", async ({
    page
}) => {
    await createGame(page)
    const mover = await activePlayer(page)
    await expect(panel(page)).toContainText('Place one of')
    await press(page, 'place a flat on C3')
    await expect.poll(() => actionCount(page)).toBe(1)
    expect(await activePlayer(page)).not.toBe(mover)
    const owner = await page.evaluate(
        (player) => ({
            stone: window.takSession.gameState.board.ownerAt({ col: 2, row: 2 }),
            mover: window.takSession.color(player)
        }),
        mover
    )
    expect(owner.stone).not.toBe(owner.mover)

    await undoButton(page).click()
    await expect.poll(() => actionCount(page)).toBe(0)
    expect(await stackAt(page, 'C3')).toEqual([])
})

test('re-tapping a lifted stack carries one fewer, and Drop does the same', async ({ page }) => {
    await openScenario(page, 'Capstone and walls')
    await press(page, 'lift the stack on C3')
    await expect(panel(page)).toContainText('Carrying 3:')
    await panel(page).getByRole('button', { name: 'Drop' }).click()
    await expect(panel(page)).toContainText('Carrying 2:')
    await press(page, 'carry one fewer from C3')
    await expect(panel(page)).toContainText('Carrying 1:')
    await press(page, 'carry one fewer from C3')
    await expect(panel(page)).not.toContainText('Carrying')
    await expect(page.getByRole('button', { name: 'lift the stack on C3' })).toHaveCount(1)
    expect(await actionCount(page)).toBe(0)
})

test('a far tap drops one on each space up to it, and Undo brings the move back lifted', async ({
    page
}) => {
    await openScenario(page, 'Capstone and walls')
    await press(page, 'lift the stack on C3')
    await press(page, 'drop one on each space up to C1')
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
    expect(await stackAt(page, 'C3')).toHaveLength(0)
    expect(await stackAt(page, 'C2')).toHaveLength(2)
    expect(await stackAt(page, 'C1')).toHaveLength(2)
    expect(await piecesDrawn(page)).toBe(await piecesHeld(page))

    // One tap short: lifted again with the drops before the last made.
    await undoButton(page).click()
    await expect.poll(() => actionCount(page)).toBe(0)
    await settle(page)
    await expect(panel(page)).toContainText('Carrying')
    expect(await piecesDrawn(page)).toBe(await piecesHeld(page))
    await undoButton(page).click()
    await settle(page)
    await expect(panel(page)).toContainText('Carrying')
})

test('the hand drops all it holds where it can go no further', async ({ page }) => {
    await openScenario(page, 'Capstone and walls')
    await press(page, 'lift the stack on C3')
    await press(page, 'drop a piece on C2')
    await expect(panel(page)).toContainText('Carrying 2:')
    // At the edge: the two left in hand drop on C1 together.
    await press(page, 'drop a piece on C1')
    await expect.poll(() => actionCount(page)).toBe(1)
    expect(await stackAt(page, 'C1')).toHaveLength(2)
})

test('only a capstone alone may go onto a wall, and it flattens it', async ({ page }) => {
    await openScenario(page, 'Capstone and walls')
    await press(page, 'lift the stack on C3')
    for (const wall of ['B3', 'D3']) {
        await expect(page.getByRole('button', { name: `drop a piece on ${wall}` })).toHaveCount(0)
    }
    await press(page, 'carry one fewer from C3')
    await press(page, 'carry one fewer from C3')
    await expect(panel(page)).toContainText('Carrying 1:')
    for (const wall of ['B3', 'D3']) {
        await expect(page.getByRole('button', { name: `drop a piece on ${wall}` })).toHaveCount(1)
    }
    await press(page, 'drop a piece on D3')
    await expect.poll(() => actionCount(page)).toBe(1)
    expect(await isWallAt(page, 'D3')).toBe(false)
    expect(await stackAt(page, 'D3')).toHaveLength(2)
})

test('a wall goes back to a flat stone once placed, and Undo chooses the wall again', async ({
    page
}) => {
    await openScenario(page, 'Capstone and walls')
    await kind(page, 'wall').click()
    await press(page, 'place a wall on E1')
    await expect.poll(() => actionCount(page)).toBe(1)
    expect(await isWallAt(page, 'E1')).toBe(true)
    await undoButton(page).click()
    await expect.poll(() => actionCount(page)).toBe(0)
    await settle(page)
    await expect(kind(page, 'wall')).toHaveAttribute('aria-checked', 'true')
    await press(page, 'place a wall on E1')
    await expect.poll(() => actionCount(page)).toBe(1)
    await undoButton(page).click()
    await settle(page)
    await kind(page, 'flat stone').click()
    await press(page, 'place a flat on E1')
    await expect.poll(() => actionCount(page)).toBe(1)
    expect(await isWallAt(page, 'E1')).toBe(false)
})

test('Undo takes back a chosen wall before any move, and the wall an Undo chooses again', async ({
    page
}) => {
    await openScenario(page, 'Capstone and walls')
    await press(page, 'place a flat on E1')
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
    await undoButton(page).click()
    await expect.poll(() => actionCount(page)).toBe(0)
    await settle(page)

    // Choosing a wall is a step of its own: Undo goes back to a flat stone and keeps the board.
    await kind(page, 'wall').click()
    await expect(kind(page, 'wall')).toHaveAttribute('aria-checked', 'true')
    await expect(undoButton(page)).toBeEnabled()
    await undoButton(page).click()
    await expect(kind(page, 'flat stone')).toHaveAttribute('aria-checked', 'true')
    expect(await actionCount(page)).toBe(0)

    // Your own wall taken back is chosen again, a step the next Undo takes back in turn.
    await kind(page, 'wall').click()
    await press(page, 'place a wall on E1')
    await expect.poll(() => actionCount(page)).toBe(1)
    await undoButton(page).click()
    await expect.poll(() => actionCount(page)).toBe(0)
    await settle(page)
    await expect(kind(page, 'wall')).toHaveAttribute('aria-checked', 'true')
    await undoButton(page).click()
    await expect(kind(page, 'flat stone')).toHaveAttribute('aria-checked', 'true')
    expect(await actionCount(page)).toBe(0)
})

test('a wall clears the Tak warning, and a new threat calls Tak! on the board', async ({
    page
}) => {
    await openScenario(page, 'Tak warning')
    await expect(panel(page).getByRole('img', { name: 'Tak!' })).toBeVisible()
    await kind(page, 'wall').click()
    await press(page, 'place a wall on F3')
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
    await expect(panel(page).getByRole('img', { name: 'Tak!' })).toHaveCount(0)
    await expect(page.locator('svg.tak-board .tak-callout')).toHaveCount(0)

    await press(page, 'place a flat on E4')
    await expect.poll(() => actionCount(page)).toBe(2)
    await settle(page)
    await expect(panel(page).getByRole('img', { name: 'Tak!' })).toBeVisible()
    await expect(page.locator('svg.tak-board .tak-callout')).toHaveCount(1)
    // Its pop, played from the move's step, ends with the lettering whole and still.
    const lettering = page.locator('svg.tak-board .tak-callout > g')
    await expect(lettering).not.toHaveAttribute('transform')
    await expect(lettering).toHaveCSS('opacity', '1')
    await expect(panel(page).getByRole('img', { name: 'Tak!' })).toHaveCSS('opacity', '1')

    // Undo, a step without an action, takes it away at once.
    await undoButton(page).click()
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
    await expect(panel(page).getByRole('img', { name: 'Tak!' })).toHaveCount(0)
    await expect(page.locator('svg.tak-board .tak-callout')).toHaveCount(0)
})

test("replaying an earlier move on the board leaves the cards on the game's own counts", async ({
    page
}) => {
    await createGame(page)
    for (const [count, name] of ['C3', 'D3', 'E3'].entries()) {
        await press(page, `place a flat on ${name}`)
        await expect.poll(() => actionCount(page)).toBe(count + 1)
        await settle(page)
    }
    // The second placement left White one flat; the game now has two.
    await page.evaluate(() => window.takSession.history.replayRange(1, 1, { holdMs: 0 }))
    await settle(page)
    // Past the flats' roll and flash, which a step plays on after it lands.
    await page.waitForTimeout(1200)
    const shown = await page.locator('.tray .flats .roll > strong:not(.next)').allTextContents()
    const counts = await page.evaluate(() => {
        const state = window.takSession.gameState
        return state.players.map(({ playerId }) =>
            String(state.board.flatCount(state.colorOf(playerId)))
        )
    })
    expect(shown).toEqual(counts)
})

test('a spread that makes a road wins and traces it', async ({ page }) => {
    await openScenario(page, 'Spread to win')
    await press(page, 'lift the stack on A3')
    await press(page, 'carry one fewer from A3')
    await expect(panel(page)).toContainText('Carrying 4:')
    await press(page, 'drop one on each space up to E3')
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
    expect(await page.evaluate(() => window.takSession.gameState.result)).toBeDefined()
    await expect(page.locator('svg.tak-board .road')).toHaveCount(1)
    await expect(panel(page)).toContainText('Alice wins')
})

test('Undo of a winning placement takes the road away', async ({ page }) => {
    await openScenario(page, 'Winding road')
    await press(page, 'place a flat on E3')
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
    await expect(page.locator('svg.tak-board .road')).toHaveCount(1)
    await undoButton(page).click()
    await settle(page)
    await expect(page.locator('svg.tak-board .road')).toHaveCount(0)
    expect(await page.evaluate(() => window.takSession.gameState.result)).toBeUndefined()
})

test("the last stone in reserve ends the game on flats, and the card's count reaches 0", async ({
    page
}) => {
    await openScenario(page, 'Last piece')
    await press(page, 'place a flat on D5')
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
    expect(await page.evaluate(() => window.takSession.gameState.result)).toBeDefined()
    await expect(panel(page)).toContainText('komi')
    const counts = await page
        .locator('.tray .count strong:not(.next)')
        .evaluateAll((nodes) => nodes.map((node) => node.textContent?.trim()))
    expect(counts).toContain('0')
})

// The harness's own turn bar leaves when the game ends, moving the whole table, so the board is
// measured from the panel above it.
function panelAndBoard(page: Page) {
    return page.evaluate(() => {
        const card = document.querySelector('.panel')?.getBoundingClientRect()
        const board = document.querySelector('svg.tak-board')?.getBoundingClientRect()
        if (!card || !board) throw Error('The table has a panel and a board')
        return { panel: Math.round(card.height), gap: Math.round(board.top - card.bottom) }
    })
}

for (const [width, height] of [
    [1280, 900],
    [390, 844],
    [320, 568]
] as const) {
    test(`the board stays put when the game ends, ${width} wide`, async ({ page }) => {
        await page.setViewportSize({ width, height })
        await openScenario(page, 'Last piece')
        const before = await panelAndBoard(page)
        await press(page, 'place a flat on D5')
        await settle(page)
        expect(await page.evaluate(() => window.takSession.gameState.result)).toBeDefined()
        expect(await panelAndBoard(page)).toEqual(before)
    })
}

const TOGGLES = ['Coordinates', 'Shaped pieces', 'On the points', 'Top-down view', 'Corner on']

test("the last move's space is shaded, in the squares and on the points", async ({ page }) => {
    await openScenario(page, 'Midgame')
    await press(page, 'place a flat on A2')
    await settle(page)
    const shading = page.locator('.last-move path')
    await expect(shading).toHaveCount(1)
    await expect(shading).toHaveAttribute('fill-opacity', '0.8')

    await toggleView(page, 'On the points')
    await expect(page.locator('.last-move path.strip')).toHaveCount(1)
})

test('every toggle and both turns redraw the board whole, mid-game', async ({ page }) => {
    await openScenario(page, 'Midgame')
    const held = await piecesHeld(page)
    for (const toggle of TOGGLES) {
        await toggleView(page, toggle)
        await settle(page)
        expect(await piecesDrawn(page), toggle).toBe(held)
        await toggleView(page, toggle)
        await settle(page)
    }
    for (const turn of ['Turn clockwise', 'Turn anticlockwise']) {
        await page.getByRole('button', { name: turn }).click()
        await settle(page)
        expect(await piecesDrawn(page), turn).toBe(held)
    }
    expect(await page.evaluate(() => window.takSession.turns)).toBe(0)
})

for (const view of ['tilted', 'Top-down view', 'Corner on', 'On the points'] as const) {
    test(`a tap on a space's centre acts there, among stacks, ${view}`, async ({ page }) => {
        await openScenario(page, 'Midgame')
        if (view !== 'tilted') {
            await toggleView(page, view)
            await settle(page)
        }
        // Lift a stack, then tap it again under the hand to carry one fewer.
        for (const name of ['lift the stack on C3', 'carry one fewer from C3']) {
            const target = page.getByRole('button', { name, exact: true })
            // The space's centre: the middle of its cell, below whatever stands on it.
            const centre = await target.evaluate((node) => {
                const path = node as SVGPathElement
                const box = path.getBBox()
                const matrix = path.getScreenCTM()
                if (matrix === null) throw Error('The target is drawn')
                const point = new DOMPoint(
                    box.x + box.width / 2,
                    box.y + box.height - box.width / 4
                )
                const screen = point.matrixTransform(matrix)
                return { x: screen.x, y: screen.y }
            })
            await page.mouse.click(centre.x, centre.y)
            await settle(page)
        }
        await expect(panel(page)).toContainText('Carrying 3:')
    })
}

// Where the corner would put them over the labels, the toggles run along the bottom of a board
// seen from the side on the points and up the right of one in the squares seen from above.
test.describe('the view toggles in a short, wide window', () => {
    test.use({ viewport: { width: 1000, height: 800 } })

    for (const view of ['tilted', 'Corner on', 'Top-down view'] as const) {
        test(`keep clear of the coordinates, ${view}`, async ({ page }) => {
            await openScenario(page, 'Midgame')
            const toggles = {
                tilted: ['On the points'],
                'Corner on': ['On the points', view],
                'Top-down view': [view]
            }[view]
            for (const toggle of toggles) {
                const control = await viewControl(page, toggle)
                await control.click()
                // The view changes once its images have loaded.
                await expect(control).toHaveAttribute(
                    toggle === 'On the points' ? 'aria-checked' : 'aria-pressed',
                    'true'
                )
                await closeViewMenu(page)
                await settle(page)
            }
            const boxes = await page.evaluate(() => {
                const rect = (node: Element) => node.getBoundingClientRect().toJSON() as DOMRect
                const toggle = document.querySelector('button[aria-label="Corner on"]')
                const block = toggle?.closest('.grid')
                if (!block) throw Error('The toggles are drawn')
                return {
                    toggles: [...block.querySelectorAll('button')].map(rect),
                    labels: [...document.querySelectorAll('.coordinate-label')].map(rect)
                }
            })
            expect(boxes.labels.length).toBeGreaterThan(0)
            for (const toggle of boxes.toggles) {
                for (const label of boxes.labels) {
                    const apart =
                        toggle.right <= label.left ||
                        label.right <= toggle.left ||
                        toggle.bottom <= label.top ||
                        label.bottom <= toggle.top
                    expect(apart).toBe(true)
                }
            }
            const rows = new Set(boxes.toggles.map((toggle) => Math.round(toggle.top)))
            expect(rows.size).toBe({ tilted: 1, 'Corner on': 1, 'Top-down view': 3 }[view])
        })
    }
})

test.describe('a short desktop window', () => {
    test.use({ viewport: { width: 1000, height: 300 } })

    test('the table follows the board as its column scrolls', async ({ page }) => {
        await createGame(page)
        // The board's top on screen, and the table's (the scroller's second background layer).
        const tops = () =>
            page.evaluate(() => {
                const scroller = document.querySelector<HTMLElement>('.table-scroller')
                const board = document.querySelector('svg.tak-board')
                const layer = scroller ? getComputedStyle(scroller).backgroundPosition : ''
                return {
                    board: board?.getBoundingClientRect().top ?? NaN,
                    table: parseFloat(layer.split(',')[1]?.trim().split(' ')[1] ?? 'NaN')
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
                return Math.round(after.table - before.table - (after.board - before.board))
            })
            .toBe(0)
        expect((await tops()).board).toBeLessThan(before.board)
    })
})

test.describe('a phone held sideways', () => {
    test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })

    test('folds the side column to a rail and gives the board the width', async ({ page }) => {
        await openScenario(page, 'Midgame')
        const rail = page.locator('.tak-rail')
        await expect(rail).toBeVisible()
        await expect(rail.getByRole('button', { name: 'History', exact: true })).toBeVisible()
        const board = await page.locator('svg.tak-board').boundingBox()
        const railBox = await rail.boundingBox()
        expect(board).not.toBeNull()
        expect(railBox).not.toBeNull()
        if (board === null || railBox === null) return
        expect(board.x).toBeGreaterThanOrEqual(railBox.x + railBox.width - 1)
        // Most of the height, under the harness's own bar.
        expect(board.height).toBeGreaterThan(390 * 0.6)
        // The prompt and the toggles beside the board, not over it.
        const prompt = await panel(page).boundingBox()
        expect(prompt?.x ?? 0).toBeGreaterThan(board.x + board.width / 2)

        await rail.getByRole('button', { name: 'History', exact: true }).click()
        await expect(rail).toBeHidden()
    })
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

test.describe('a narrow phone held upright', () => {
    test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true })

    test('stands View options over the other four, the cells beside it left to the board', async ({
        page
    }) => {
        await openScenario(page, 'Midgame')
        const menu = await page.getByRole('button', { name: 'View options' }).boundingBox()
        const turn = await page.getByRole('button', { name: 'Top-down view' }).boundingBox()
        if (menu === null || turn === null) throw Error('The toggles are drawn')
        expect(menu.y + menu.height).toBeLessThanOrEqual(turn.y)
        // Where the first empty cell lies, left of the menu.
        const caught = await page.evaluate(
            ({ x, y }) => document.elementFromPoint(x, y)?.closest('.offset') !== null,
            { x: turn.x + turn.width / 2, y: menu.y + menu.height / 2 }
        )
        expect(caught).toBe(false)
    })
})

test.describe('a phone held upright', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

    test('has no rail', async ({ page }) => {
        await openScenario(page, 'Midgame')
        await expect(page.locator('.tak-rail')).toHaveCount(0)
    })

    test("opens on the game, a player's small card turning to the players", async ({ page }) => {
        await openScenario(page, 'Midgame')
        const card = page.locator('.tray').first()
        const left = async () => (await card.boundingBox())?.x ?? NaN
        expect(await left()).toBeLessThan(0)
        await page.getByRole('button', { name: /^Alice: .*Show the players$/ }).click()
        await expect.poll(left).toBeGreaterThanOrEqual(0)
        const box = await card.boundingBox()
        expect((box?.x ?? 0) + (box?.width ?? Infinity)).toBeLessThanOrEqual(390)
        await expect(page.getByRole('tab', { name: 'Players' })).toHaveAttribute(
            'aria-selected',
            'true'
        )
    })
})
