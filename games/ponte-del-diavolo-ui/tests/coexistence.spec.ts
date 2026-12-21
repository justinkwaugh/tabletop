import { expect, test, type Page } from '@playwright/test'
import { expectNoErrors, openScenario, settle, watchErrors } from './harness.js'

// Overlaps between the pointer, the keyboard, toggles, view switches and a move playing.

declare global {
    interface Window {
        // A state kept to show again, as a switch of view would.
        firstState: unknown
    }
}

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

// A tile drawn as it rises or sinks, and the tile a hover previews.
const moving = '.ponte-board .tile .fall'
const ghost = '.ponte-board .tile.ghost'

// Starts placing a tile on an open square, without waiting for it to land.
async function startPlacing(page: Page) {
    await page.evaluate(
        () => void window.ponteSession.placeTile([...window.ponteSession.placeable][10])
    )
    await expect(page.locator(moving).first()).toBeAttached()
}

function tilesShown(page: Page) {
    return page.locator('.ponte-board g.tile').count()
}

function tilesHeld(page: Page) {
    return page.evaluate(() => window.ponteSession.gameState.board.tiles.length)
}

test('the pointer previews a tile on hover and drops it at the click', async ({ page }) => {
    await openScenario(page, 'Scoring chances')
    const target = page.getByRole('button', { name: 'place a tile on E2' })
    await target.hover()
    await expect(page.locator(ghost)).toHaveCount(1)
    await page.mouse.move(5, 5)
    await expect(page.locator(ghost)).toHaveCount(0)
    await target.hover()
    await page.mouse.down()
    await page.mouse.up()
    await expect(page.locator(ghost)).toHaveCount(0)
    await settle(page)
    expect(await tilesHeld(page)).toBe(await tilesShown(page))
})

test('keyboard focus and Enter place a tile', async ({ page }) => {
    await openScenario(page, 'Scoring chances')
    const held = await tilesHeld(page)
    await page.getByRole('button', { name: 'place a tile on E2' }).focus()
    await page.keyboard.press('Enter')
    await settle(page)
    expect(await tilesHeld(page)).toBe(held + 1)
    expect(await tilesShown(page)).toBe(held + 1)
    expect(await page.getByRole('button', { name: /^place a tile on / }).count()).toBeGreaterThan(0)
    await page.keyboard.press('Tab')
    const focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))
    expect(focused ?? '').toMatch(/^place a tile on |^$/)
})

for (const toggle of ['Top-down view', 'Turn clockwise']) {
    test(`${toggle} mid-move lands the move at once`, async ({ page }) => {
        await openScenario(page, 'Scoring chances')
        await startPlacing(page)
        await page.getByRole('button', { name: toggle }).click()
        await expect(page.locator(moving)).toHaveCount(0, { timeout: 100 })
        await settle(page)
        expect(await tilesShown(page)).toBe(await tilesHeld(page))
    })
}

test('Coordinates mid-move leaves the move playing', async ({ page }) => {
    await openScenario(page, 'Scoring chances')
    await startPlacing(page)
    await page.getByRole('button', { name: 'Coordinates' }).click()
    await settle(page)
    expect(await tilesShown(page)).toBe(await tilesHeld(page))
})

test('a switch of view mid-move stops it and shows the switched state', async ({ page }) => {
    await openScenario(page, 'Scoring chances')
    await startPlacing(page)
    // As a change of representation publishes: the same game, shown at once.
    await page.evaluate(() => {
        const session = window.ponteSession
        const context = Reflect.get(session, 'gameContext')
        Reflect.get(session, 'presenter').publishNow('view-switch', () =>
            context.restoreFrom(context.clone())
        )
    })
    await expect(page.locator(moving)).toHaveCount(0, { timeout: 100 })
    await settle(page)
    expect(await tilesShown(page)).toBe(await tilesHeld(page))
})

test('opening a game shows the board at rest', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Scenarios' }).click()
    await page.getByText('Large board end', { exact: true }).click()
    const board = page.locator('svg.ponte-board').first()
    await board.waitFor()
    await page.waitForTimeout(100)
    const early = await board.screenshot()
    await page.waitForTimeout(900)
    const late = await board.screenshot()
    expect(early.equals(late)).toBe(true)
})

// What the cards and the board's glow show.
function cardsAndGlow(page: Page) {
    return page.evaluate(() => ({
        cards: [...document.querySelectorAll('.tray')].map((tray) => {
            const playing = tray.querySelector('.playing') ? '*' : ''
            const band = tray.querySelector('.band')?.textContent ?? ''
            return `${playing}${band.replace(/\s+/g, ' ').trim()}`
        }),
        glow: [...document.querySelectorAll('svg.ponte-board image.glow')]
            .map((node) => `${node.getAttribute('x')},${node.getAttribute('y')}`)
            .sort()
    }))
}

async function placeAny(page: Page) {
    await page.evaluate(() => window.ponteSession.placeTile([...window.ponteSession.placeable][0]))
    await settle(page)
}

// Shows the state after the first move again, then presents the moves since as one update from
// the server, and switches the view `after` ms into its first step. What stays on screen is then
// compared with a plain publish of the same state.
async function switchMidUpdate(page: Page, after: number) {
    await page.evaluate(async (after) => {
        const session = window.ponteSession
        const presenter = Reflect.get(session, 'presenter')
        const context = Reflect.get(session, 'gameContext')
        const last = structuredClone(context.state)
        presenter.publishNow('view-switch', () => context.updateGameState(window.firstState))
        await new Promise((resolve) => setTimeout(resolve, 300))
        presenter.present({ kind: 'other-action' }, () => context.updateGameState(last))
        const start = performance.now()
        while (session.presentingState === undefined && performance.now() - start < 3000) {
            await new Promise((resolve) => setTimeout(resolve, 5))
        }
        await new Promise((resolve) => setTimeout(resolve, after))
        presenter.publishNow('view-switch', () => {})
    }, after)
    await settle(page)
    await page.waitForTimeout(1200)
    const kept = await cardsAndGlow(page)
    await page.evaluate(() =>
        Reflect.get(window.ponteSession, 'presenter').publishNow('view-switch', () => {})
    )
    await page.waitForTimeout(300)
    expect(kept).toEqual(await cardsAndGlow(page))
}

function keepFirstState(page: Page) {
    return page.evaluate(() => {
        window.firstState = structuredClone(Reflect.get(window.ponteSession, 'gameContext').state)
    })
}

test('a switch of view mid-step leaves the cards and glow on the switched state', async ({
    page
}) => {
    await openScenario(page, 'Scoring chances')
    await placeAny(page)
    await keepFirstState(page)
    // The turn's second tile, then the other side's two.
    for (let tile = 0; tile < 3; tile++) await placeAny(page)
    await switchMidUpdate(page, 150)
})

test('a switch of view as a pass is forced leaves no pass on the cards', async ({ page }) => {
    await openScenario(page, 'Forced pass')
    await placeAny(page)
    await keepFirstState(page)
    // The tile that forces white's pass, then red's last turn.
    for (let tile = 0; tile < 5; tile++) {
        if (await page.evaluate(() => window.ponteSession.placeable.size === 0)) break
        await placeAny(page)
    }
    await switchMidUpdate(page, 60)
})
