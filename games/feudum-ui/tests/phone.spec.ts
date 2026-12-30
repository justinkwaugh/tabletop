import type { Locator, Page } from '@playwright/test'
import { assertExists } from '@tabletop/common'
import { expect, test } from './errorWatch.js'
import { GuildIds } from '@tabletop/feudum'
import {
    boxOf,
    createGame as createHarnessGame,
    grown,
    openBenchTable,
    openFeast,
    playFromHand,
    playToCards,
    playToHands,
    reach,
    scoreSpacesCovered,
    settled,
    shot,
    Target,
    zoomToLowerLeft
} from './helpers.js'
import { sidewaysCardWidth } from '../src/lib/utils/handLayout.js'
import { SidewaysScale, unmarkedTargets } from './mapPlace.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'
import { panel, lit, undo, surface, seatLayer, ZoomRow } from './locators.js'

const problems = new WeakMap<Page, string[]>()

test.beforeEach(({ page }) => {
    const seen: string[] = []
    problems.set(page, seen)
    page.on('pageerror', (error) => seen.push(error.message))
    page.on('console', (message) => {
        if (/Error (applying|handling)/.test(message.text())) {
            seen.push(message.text())
        }
    })
})

test.afterEach(({ page }) => {
    expect(problems.get(page)).toEqual([])
})

const Upright = { width: 375, height: 812 }
const Sideways = { width: 812, height: 375 }
const TableWidth = 2388
const ScaledHeight = 841 + 128

/** The harness's toolbar runs past a phone's width; the browser would zoom out to show it. */
async function createGame(page: Page) {
    await createHarnessGame(page)
    await page
        .getByRole('button', { name: 'Options' })
        .evaluate((button) => button.parentElement?.style.setProperty('display', 'none'))
    await settled(page)
}

function zoomOf(node: Locator, includeOwnZoom = false): Promise<number> {
    return node.evaluate((element, includeOwnZoom) => {
        let zoom = 1
        for (let at = includeOwnZoom ? element : element.parentElement; at; at = at.parentElement) {
            zoom *= Number.parseFloat(getComputedStyle(at).zoom) || 1
        }
        return zoom
    }, includeOwnZoom)
}

const cap = (page: Page) => page.locator('[data-action-cap]')
const stack = (page: Page) => page.locator('.game-stack')
const boardView = (page: Page) => page.locator('[data-board-view]')
const ribbons = (page: Page) => page.locator('[data-seat-column] [data-open-seat-of]')
const ribbonOf = (page: Page, playerId: string) =>
    page.locator(`[data-seat-column] [data-open-seat-of="${playerId}"]`)
const handPlace = (page: Page) => page.locator('.hand-place')

async function boardScale(page: Page) {
    return (await boxOf(surface(page))).width / TableWidth
}

async function boardAtRest(page: Page) {
    let last = ''
    await expect
        .poll(
            async () => {
                const now = JSON.stringify(await boxOf(surface(page)))
                const still = now === last
                last = now
                return still
            },
            { timeout: 5000, intervals: [150] }
        )
        .toBe(true)
}

async function expectTarget(target: Locator) {
    const { across, down } = await reach(target)
    expect(across).toBeGreaterThanOrEqual(Target)
    expect(down).toBeGreaterThanOrEqual(Target)
}

async function expectNoSidewaysScroll(page: Page) {
    const sizes = await page.evaluate(() =>
        ['[data-action-cap]', '.game-stack', '.feudum-table']
            .flatMap((selector) => [...document.querySelectorAll(selector)])
            .map(({ scrollWidth, clientWidth }) => scrollWidth - clientWidth)
    )
    for (const over of sizes) {
        expect(over).toBeLessThanOrEqual(0)
    }
}

async function openFollowUp(page: Page, call: string) {
    await page.goto('/')
    await page.addScriptTag({
        type: 'module',
        content: `import * as tables from '/src/lib/testing/followUpTablePage.ts'
            await tables.${call}
            document.body.dataset.benchTable = ''`
    })
    await page.waitForSelector('body[data-bench-table]', { timeout: 45_000 })
    await settled(page)
}

async function pressGuildCard(page: Page) {
    await playFromHand(page, /^Guild/)
    await settled(page)
    await boardAtRest(page)
}

async function handPan(page: Page, dx: number, dy: number) {
    const view = await boxOf(boardView(page))
    const from = { x: view.x + view.width / 2, y: view.y + view.height / 2 }
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 4 })
    await page.mouse.move(from.x + dx, from.y + dy, { steps: 4 })
    await page.mouse.up()
    await boardAtRest(page)
}

async function pressMove(page: Page) {
    await playFromHand(page, 'Move')
    await boardAtRest(page)
}

const boardGuild = (page: Page, guild: string) => surface(page).locator(`[data-guild="${guild}"]`)

test.describe('held upright', () => {
    test.use({ viewport: Upright, hasTouch: true, isMobile: true })

    test('R-1.2.5 the zoom row covers no score-track space, at rest or zoomed to the corner', async ({
        page
    }) => {
        await createGame(page)
        await playToCards(page)
        await settled(page)
        await boardAtRest(page)
        expect(await scoreSpacesCovered(page)).toEqual([])
        await zoomToLowerLeft(page, 0)
        expect(await scoreSpacesCovered(page), 'at the corner').toEqual([])
        await zoomToLowerLeft(page, 2)
        expect(await scoreSpacesCovered(page), 'zoomed in 2').toEqual([])
        await shot(page, 'phone-zoom-row')
    })

    test('R-1.3 a read guild board stands upright, the view’s width less its margins', async ({
        page
    }) => {
        await createGame(page)
        await playToCards(page)
        await surface(page).locator('[data-guild-board="merchant"]').dispatchEvent('click')
        const read = page.locator('[data-guild-read="merchant"]')
        await grown(read)
        const box = await boxOf(read)
        const view = await boxOf(boardView(page))
        expect(box.width).toBeCloseTo(view.width - 16, 0)
        expect(box.height / box.width).toBeCloseTo(388 / 277, 1)
        await expectNoSidewaysScroll(page)
    })

    test('S67 R-1.2 the height budget, top to bottom, the table resting at its cover fit with no supply row or points ring', async ({
        page
    }) => {
        await createGame(page)
        await playToCards(page)
        await settled(page)
        await boardAtRest(page)

        const column = await boxOf(stack(page))
        const header = await boxOf(page.locator('[data-table-header]'))
        await expect(page.locator('[data-status-strip]')).toHaveCount(0)
        await expect(page.locator('[data-score-ring], [data-score-space]')).toHaveCount(0)
        const action = await boxOf(cap(page))
        const board = await boxOf(boardView(page))
        const hand = await boxOf(handPlace(page))

        expect(action.height).toBeLessThanOrEqual(0.36 * column.height + 1)
        expect(action.y).toBeGreaterThanOrEqual(header.y + header.height - 1)
        expect(board.y).toBeGreaterThanOrEqual(action.y + action.height - 1)
        expect(board.y).toBeCloseTo(action.y + action.height, 0)
        expect(hand.y).toBeCloseTo(board.y + board.height, 0)
        expect(hand.y + hand.height).toBeCloseTo(column.y + column.height, 0)
        expect(column.y + column.height).toBeLessThanOrEqual(Upright.height + 1)

        const drawn = await boxOf(surface(page))
        const band = await boxOf(page.locator('[data-zoom-row-band]'))
        // docs/game-ui-layout.md, coverBelowScale: the table and its band fill the view's height.
        expect(drawn.width).toBeGreaterThan(board.width)
        expect(band.y).toBeCloseTo(drawn.y + drawn.height, 0)
        expect(band.y + band.height).toBeCloseTo(board.y + board.height, 0)
        for (const guild of ['alchemist', 'merchant', 'farmer', 'knight', 'noble', 'monk']) {
            const area = await boxOf(surface(page).locator(`[data-guild-board="${guild}"]`))
            const out = area.x + area.width <= board.x + 1 || area.x >= board.x + board.width - 1
            expect(out).toBe(true)
        }
        expect(drawn.x + drawn.width / 2).toBeCloseTo(board.x + board.width / 2, -1)
        await shot(page, 'phone-budget')
    })

    test('S67 R-3.7 a Move pick shows its lit targets at the cover fit’s size, never zoomed; closing it gives the rest back', async ({
        page
    }) => {
        await createGame(page)
        await playToCards(page)
        await boardAtRest(page)
        const rest = await boardScale(page)

        await pressMove(page)
        await expect.poll(() => lit(page).count()).toBeGreaterThan(0)
        const framed = await boardScale(page)
        const view = await boxOf(boardView(page))
        const cover = Math.max(view.width / TableWidth, view.height / ScaledHeight)
        expect(framed).toBeCloseTo(Math.min(cover, 1), 3)
        expect(await unmarkedTargets(new ScenarioTable(page, true))).toEqual([])
        await expectTarget(undo(page))
        await shot(page, 'phone-move-framed')

        await undo(page).tap()
        await settled(page)
        await boardAtRest(page)
        await expect(lit(page)).toHaveCount(0)
        expect(await boardScale(page)).toBeCloseTo(rest, 3)
    })

    test('S67 R-3.7 a hand pan clears the framing: the pick closes and the view stays where the hand left it', async ({
        page
    }) => {
        await createGame(page)
        await playToCards(page)
        await boardAtRest(page)

        await pressMove(page)
        const framed = await boxOf(surface(page))
        await handPan(page, 60, 30)
        const panned = await boxOf(surface(page))
        expect(panned.x).not.toBe(framed.x)

        await undo(page).tap()
        await settled(page)
        await boardAtRest(page)
        const after = await boxOf(surface(page))
        expect(after.x).toBeCloseTo(panned.x, 0)
        expect(after.width).toBeCloseTo(panned.width, 0)
        const view = await boxOf(boardView(page))
        const whole = Math.min(view.width / TableWidth, view.height / ScaledHeight)
        expect(after.width / TableWidth).toBeGreaterThanOrEqual(whole - 0.001)
    })

    test('S67 R-3.7 a pick that framed the view gives the rest back when it closes, though the hand had panned before it', async ({
        page
    }) => {
        await createGame(page)
        await playToCards(page)
        await boardAtRest(page)
        const rest = await boxOf(surface(page))

        await handPan(page, 80, 0)
        const panned = await boxOf(surface(page))
        expect(panned.x).not.toBeCloseTo(rest.x, 0)
        await pressMove(page)
        await expect.poll(() => lit(page).count()).toBeGreaterThan(0)

        await undo(page).tap()
        await settled(page)
        await boardAtRest(page)
        await expect(lit(page)).toHaveCount(0)
        const after = await boxOf(surface(page))
        expect(after.x).toBeCloseTo(rest.x, 0)
        expect(after.y).toBeCloseTo(rest.y, 0)
        expect(after.width).toBeCloseTo(rest.width, 0)
    })

    test('S67 R-4.12 a table opened on an open pick shows it at the rest’s size', async ({
        page
    }) => {
        await openFollowUp(page, 'openDawnTable()')
        await boardAtRest(page)
        const view = await boxOf(boardView(page))
        await expect.poll(() => lit(page).count()).toBeGreaterThan(0)
        expect(await boardScale(page)).toBeCloseTo(view.height / ScaledHeight, 3)
        const drawn = await boxOf(surface(page))
        const zoomRow = await boxOf(page.locator(ZoomRow))
        expect(drawn.y).toBeLessThanOrEqual(view.y + 1)
        expect(drawn.y + drawn.height).toBeGreaterThan(zoomRow.y - 40)
    })

    test('S67 R-3.16 a guild pick keeps the table at its rest, with all six boards in view', async ({
        page
    }) => {
        await openBenchTable(page, 'guildPick')
        await pressGuildCard(page)
        await boardAtRest(page)
        const view = await boxOf(boardView(page))
        for (const guild of GuildIds) {
            const area = await boxOf(boardGuild(page, guild))
            expect(area.x, guild).toBeGreaterThanOrEqual(view.x - 1)
            expect(area.x + area.width, guild).toBeLessThanOrEqual(view.x + view.width + 1)
            expect(area.y, guild).toBeGreaterThanOrEqual(view.y - 1)
            expect(area.y + area.height, guild).toBeLessThanOrEqual(view.y + view.height + 1)
        }
        expect(await boardScale(page)).toBeCloseTo(view.height / ScaledHeight, 3)
        await shot(page, 'phone-guild-pick')
    })

    test('S68 R-4.6.5 a Feast’s Farmer push stands on its two boards in the view, with no sheet and no Done; the press of its count puts them away', async ({
        page
    }) => {
        await openFeast(page, 'feastFarmerPush', 'farmer', (target) => target.tap())
        const boards = page.locator('[data-guild-pair]')
        await expect(boards).toHaveCount(2)
        for (const board of await boards.all()) {
            await expect(board).toBeInViewport({ ratio: 1 })
        }
        // R-X.2
        await expect(page.locator('[data-primary]')).toHaveCount(0)
        for (const id of ['good:iron', 'good:iron', 'good:wood']) {
            await page.locator(`[data-pair-piece="${id}"][data-pair-role="lit"]`).first().tap()
            await settled(page)
        }
        await expect(page.locator('[data-played-done]')).toHaveCount(0)
        await expectTarget(page.locator('[data-played-forfeit]'))
        await expectNoSidewaysScroll(page)
        await page.locator('[data-pair-count="rows"]').tap()
        await settled(page)
        await expect(page.locator('[data-primary]')).toHaveCount(0)
        await expect(boards).toHaveCount(0)
        await shot(page, 'phone-feast')
    })

    test('S68 R-3.1 the hand drafts at the bottom of the screen, under the board, which keeps its cover fit', async ({
        page
    }) => {
        await createGame(page)
        await playToHands(page)
        await settled(page)
        await boardAtRest(page)
        const hand = page.locator('[data-bottom-hand]')
        await expect(hand).toHaveAttribute('data-bottom-hand', 'carousel')
        await expect(cap(page)).not.toHaveAttribute('data-hand-sheet')
        const column = await boxOf(stack(page))
        await expect(
            panel(page).locator(
                '[data-cards="draft"], [data-plan], [data-finalise-row], [data-primary]'
            )
        ).toHaveCount(0)
        const board = await boxOf(boardView(page))
        const bottom = await boxOf(hand)
        for (const card of await page.locator('[data-hand-card]').all()) {
            expect((await boxOf(card)).y).toBeGreaterThanOrEqual(board.y + board.height - 1)
        }
        expect(bottom.y + bottom.height).toBeCloseTo(column.y + column.height, 0)
        // docs/game-ui-layout.md, coverBelowScale
        const drawn = await boxOf(surface(page))
        const band = await boxOf(page.locator('[data-zoom-row-band]'))
        expect(drawn.width).toBeGreaterThanOrEqual(board.width - 1)
        expect(band.y + band.height).toBeCloseTo(board.y + board.height, 0)
        await expectNoSidewaysScroll(page)

        const middle = page.locator('[data-hand-card][data-focus]')
        await expect(middle).toHaveCount(1)
        await expectTarget(middle.locator('button.face'))
        await expectTarget(middle.locator('[data-enlarge]'))
        for (let picked = 0; picked < 4; picked += 1) {
            const face = page.locator('[data-hand-card][data-focus] button.face')
            await face.tap()
            await settled(page)
            await page.keyboard.press('ArrowRight')
            await settled(page)
        }
        await expect(page.locator('[data-hand-dots] [data-dot][data-picked]')).toHaveCount(4)
        const king = page.locator('[data-king]')
        await expect(king).toHaveAccessibleName("Long live the king · can't be undone")
        await expectTarget(king)
        await shot(page, 'phone-hand')
        await king.tap()
        await settled(page)
        await expect(page.locator('[data-hand-dots] [data-dot][data-picked]')).toHaveCount(0)
    })

    test('S68 R-3.1 the middle card takes a pick and a magnifier, each 44 px, and the magnifier reads it at the head of the map', async ({
        page
    }) => {
        await createGame(page)
        await playToHands(page)
        await settled(page)
        const middle = page.locator('[data-hand-card][data-focus]')
        const pick = middle.locator('button.face')
        const magnifier = middle.locator('[data-enlarge]')
        await expectTarget(pick)
        await expectTarget(magnifier)

        await magnifier.tap()
        await settled(page)
        await grown(page.locator('[data-enlarged]'))
        const enlarged = await boxOf(page.locator('[data-enlarged]'))
        const view = await boxOf(page.locator('[data-board-view]'))
        // In px: 8 clear of the page's foot, and 200 for its words. A card is 250 by 380 in shape.
        const room = Upright.height - 8 - 200 - 8 - (view.y + 8)
        expect(Math.abs(enlarged.width - Math.min(228, (room * 250) / 380))).toBeLessThan(0.5)
        expect(Math.abs(enlarged.y - view.y)).toBeLessThan(16)
        await expect(pick).toHaveAttribute('aria-pressed', 'false')
        await page.keyboard.press('Escape')
        await settled(page)

        await pick.tap()
        await settled(page)
        await expect(pick).toHaveAttribute('aria-pressed', 'true')
    })

    test('S68 the page narrowing to the screen raises no ResizeObserver loop', async ({ page }) => {
        await page.addInitScript(() => {
            window.addEventListener('error', (event) => {
                if (String(event.message).includes('ResizeObserver')) {
                    document.documentElement.dataset.resizeLoop = 'true'
                }
            })
        })
        // The harness's toolbar is wider than the phone; when it goes, the page narrows to the
        // screen.
        await createGame(page)
        await playToHands(page)
        await settled(page)
        await expect(page.locator('html[data-resize-loop]')).toHaveCount(0)
    })

    test('S69 R-3.1 a ribbon for each seat in the players list, its press 44 px, opens that seat as a sheet', async ({
        page
    }) => {
        await createGame(page)
        await playToCards(page)
        await settled(page)
        const seats = await page.evaluate(() =>
            window.feudumSession.gameState.players.map(({ playerId, handCount }) => ({
                playerId,
                handCount
            }))
        )
        await expect(ribbons(page)).toHaveCount(seats.length)
        for (const { playerId, handCount } of seats) {
            const ribbon = ribbonOf(page, playerId)
            await ribbon.scrollIntoViewIfNeeded()
            await settled(page)
            await expectTarget(ribbon)
            await expect(ribbon).toHaveAccessibleDescription(`${handCount} in hand`)
            await ribbon.tap()
            await settled(page)
            await expect(seatLayer(page).locator('[data-seat-panel]')).toHaveAttribute(
                'data-seat-panel',
                playerId
            )
            const sheet = await boxOf(seatLayer(page).locator('[data-sheet]'))
            expect(sheet.height).toBeLessThanOrEqual(0.85 * Upright.height + 1)
            expect(sheet.y + sheet.height).toBeCloseTo(Upright.height, 0)
            expect(sheet.width).toBe(Upright.width)
            await page.keyboard.press('Escape')
            await settled(page)
            await expect(seatLayer(page)).toHaveCount(0)
        }
    })

    test('S69 R-5.1 another seat shows only what its seat panel shows, and its backs are no press of their own', async ({
        page
    }) => {
        await createGame(page)
        await playToCards(page)
        await settled(page)
        const { me, other, hiddenCards, count } = await page.evaluate(() => {
            const session = window.feudumSession
            const seat = session.gameState.players.find(
                ({ playerId }) => playerId !== session.myPlayerId
            )
            return {
                me: session.myPlayerId,
                other: seat?.playerId,
                hiddenCards: seat?.hand,
                count: seat?.handCount
            }
        })
        assertExists(me, 'The hotseat session views a seat')
        assertExists(other, 'A hotseat table seats another player')
        assertExists(hiddenCards, "The hotseat session holds the other seat's hand")
        expect(hiddenCards.length).toBeGreaterThan(0)

        await ribbonOf(page, other).tap()
        await settled(page)
        const theirs = seatLayer(page).locator(`[data-seat-panel="${other}"]`)
        for (const face of [
            'data-seat-card',
            'data-set-aside',
            'data-writ-face',
            'data-deck-note'
        ]) {
            await expect(theirs.locator(`[${face}]`)).toHaveCount(0)
        }
        const theirHtml = await theirs.innerHTML()
        for (const name of [
            'Migrate',
            'Move',
            'Influence',
            'Improve',
            'Explore',
            'Harvest',
            'Tax'
        ]) {
            expect(theirHtml).not.toContain(name)
        }
        await expect(theirs.locator('[data-hand-backs]')).toHaveAccessibleName(`${count} in hand`)
        await expect(theirs.locator('[data-enlarge="card back"]')).toHaveCount(0)
        await shot(page, 'phone-seat-other')
        const theirText = await theirs.locator('.name').innerText()
        await page.keyboard.press('Escape')
        await settled(page)

        await ribbonOf(page, me).tap()
        await settled(page)
        const mine = seatLayer(page).locator(`[data-seat-panel="${me}"]`)
        await expect(mine.locator('[data-hand-backs]')).toHaveAccessibleName(/^\d+ in hand$/)
        await expect(mine.locator('[data-seat-card]')).toHaveCount(0)
        expect(await mine.locator('.name').innerText()).not.toBe(theirText)
        await page.keyboard.press('Escape')
        await settled(page)
    })

    test('S69 R-5.1 another seat reads the same on a phone as in the desk column', async ({
        page
    }) => {
        await createGame(page)
        await playToCards(page)
        await settled(page)
        const other = await page.evaluate(() => {
            const session = window.feudumSession
            return session.gameState.players.find(({ playerId }) => playerId !== session.myPlayerId)
                ?.playerId
        })
        assertExists(other, 'A hotseat table seats another player')
        await ribbonOf(page, other).tap()
        await settled(page)
        const onPhone = await seatLayer(page)
            .locator(`[data-seat-panel="${other}"]`)
            .evaluate((element) => element.textContent)
        await page.keyboard.press('Escape')

        await page.setViewportSize({ width: 1600, height: 1000 })
        await settled(page)
        const onDesk = await page
            .locator(`[data-seat-column] [data-seat-panel="${other}"]`)
            .evaluate((element) => element.textContent)
        const words = (text: string | null) => (text ?? '').replace(/\s+/g, ' ').trim()
        expect(words(onPhone)).toBe(words(onDesk))
    })

    test('R-3.2 no hover: a card has no preview path, its press lights the places', async ({
        page
    }) => {
        await createGame(page)
        await playToCards(page)
        await settled(page)
        const hand = page.locator('[data-bottom-hand="carousel"][data-hand-mode="playing"]')
        await expect(hand.locator('[data-preview]:visible')).toHaveCount(0)
        await expect(page.locator('[data-bright]')).toHaveCount(0)
        await playFromHand(page, 'Move')
        await expect.poll(() => lit(page).count()).toBeGreaterThan(0)
    })

    test('S10a R-3.2 a picked Move: the hand hides, the card stands in its place with Forfeit and its pips, and no tray', async ({
        page
    }) => {
        await createGame(page)
        await playToCards(page)
        await settled(page)
        await playFromHand(page, 'Move')
        await settled(page)
        await expect(panel(page).locator('[data-card-tray]')).toHaveCount(0)
        await expect(page.locator('[data-bottom-hand]')).toHaveCount(0)
        await expect(page.locator('[data-played-in-hand] [data-played-card]')).toBeVisible()
        await expect(page.locator('[data-played-in-hand] [data-steps-left]')).toBeVisible()
        await expectTarget(page.locator('[data-played-forfeit]'))
        await expectNoSidewaysScroll(page)
    })

    test('R-3.2 the hand in card play: the middle card and its magnifier are 44 px presses', async ({
        page
    }) => {
        await createGame(page)
        await playToCards(page)
        await settled(page)
        const middle = page.locator('[data-hand-mode="playing"] [data-hand-card][data-focus]')
        await expectTarget(middle.locator('[data-enlarge]'))
        const face = await boxOf(middle.locator('button.face'))
        expect(face.width).toBeGreaterThanOrEqual(Target)
        expect(face.height).toBeGreaterThanOrEqual(Target)
        await expectNoSidewaysScroll(page)
    })

    test('R-6.2 the game end stands one seat per row, every category still shown', async ({
        page
    }) => {
        await openFollowUp(page, 'openGameEndTable()')
        const seats = page.locator('[data-end-table] [data-end-row]')
        await expect(seats).toHaveCount(3)
        const boxes = await Promise.all((await seats.all()).map((seat) => boxOf(seat)))
        for (const [index, box] of boxes.entries()) {
            const before = boxes[index - 1]
            if (before) {
                expect(box.y).toBeGreaterThanOrEqual(before.y + before.height - 0.5)
                expect(box.x).toBe(before.x)
            }
        }
        for (const column of [
            'before-dawn',
            'dawn',
            'voyage',
            'empire',
            'shillings',
            'charters',
            'total'
        ]) {
            await expect(seats.first().locator(`[data-end-${column}]`)).toHaveCount(1)
        }
        await expectNoSidewaysScroll(page)
    })

    for (const [name, call, rule] of [
        ['the landscapes after a dawn', 'openDawnTable()', 'R-4.12'],
        ['a defend', "openDefendTable(true, 'asked')", 'R-3.14'],
        ['a starve', "openStarveTable(true, 'asked')", 'R-4.10'],
        ['the writ limit', 'openWritLimitTable()', 'R-4.4'],
        ['the at-will row', 'openAtWillTable()', 'R-4.4']
    ] as const) {
        test(`${rule} ${name} stays inside the cap with no sideways scroll`, async ({ page }) => {
            await openFollowUp(page, call)
            await expect(panel(page)).toBeVisible()
            const column = await boxOf(stack(page))
            const area = await boxOf(cap(page))
            expect(area.height).toBeLessThanOrEqual(0.36 * column.height + 1)
            await expectNoSidewaysScroll(page)
            await shot(page, `phone-${name.replace(/\W+/g, '-')}`)
        })
    }
})

test.describe('a 390 px phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

    test('phone rendering: the board is drawn at the scale it shows, and the played slot is not zoomed', async ({
        page
    }) => {
        await createGame(page)
        await playToCards(page)
        await settled(page)
        await expect.poll(() => zoomOf(surface(page)), { timeout: 5_000 }).toBeLessThan(0.5)
        const zoom = await zoomOf(surface(page))
        const shown = (await boxOf(surface(page))).width
        expect(zoom).toBeCloseTo(shown / TableWidth, 2)

        // HTML laid out under that zoom would move and hit Safari's text floor: the slot takes it
        // off.
        await pressMove(page)
        const slot = page.locator('[data-played-slot]')
        await expect(slot).toBeVisible()
        expect(await zoomOf(slot, true)).toBeCloseTo(1, 5)
    })

    test('Contract, Phone layout: no seat strip, and no Key, Supply, Guilds or Tracks button; every track is on the table', async ({
        page
    }) => {
        await openFixture(page, 'cards-tile-gone-epoch-1')
        await expect(page.locator('[data-margin-layer]')).toHaveCount(0)
        await expect(
            page.locator(
                '[data-symbol-key-toggle], [data-supply-toggle], [data-tracks-toggle], [data-guilds-chip]'
            )
        ).toHaveCount(0)
        await expect(page.getByRole('button', { name: /^(Tracks|Guilds)$/ })).toHaveCount(0)
        await expect(page.locator('[data-seat-strip]')).toHaveCount(0)
        for (const guild of ['farmer', 'merchant', 'alchemist', 'knight', 'noble', 'monk']) {
            await expect(boardGuild(page, guild).first()).toBeAttached()
        }
    })

    test('S10a R-3.15 a picked Repeat opens no tray: the round’s cards stand in sight in the hand’s place', async ({
        page
    }) => {
        await openFixture(page, 'cards-repeat')
        await playFromHand(page, 'Repeat')
        await expect(panel(page).locator('[data-card-tray="Repeat"]')).toHaveCount(0)
        await expect(panel(page).locator('[data-rows="replays"]')).toHaveCount(0)

        // No hover on a phone: a press on a card or a mode is itself the preview.
        await expect(page.locator('[data-preview]:visible')).toHaveCount(0)

        const round = page.locator('[data-hand-mode="replaying"]')
        await expect(round).toBeInViewport()
        await expect(page.locator('[data-played-place="repeat"]')).toBeInViewport()
        await expect(panel(page).getByRole('button', { name: 'Forfeit', exact: true })).toHaveCount(
            0
        )
        const box = await boxOf(round)
        expect(box.y + box.height).toBeLessThanOrEqual(844)
        expect(
            await page.locator('[data-action-cap]').evaluate((element) => element.scrollTop)
        ).toBe(0)
    })

    test('R-1.4.8 the starting-goods card shows all five goods, in sight', async ({ page }) => {
        await openFixture(page, 'setup-goods')
        const card = page.locator('[data-goods-card]')
        const rows = card.locator('[data-goods-choice]')
        await expect(rows).toHaveCount(5)
        const view = page.viewportSize()!
        const area = await boxOf(card)
        for (const row of await rows.all()) {
            await expect(row).toBeVisible()
            const box = await boxOf(row)
            expect(box.x).toBeGreaterThanOrEqual(Math.max(0, area.x) - 0.5)
            expect(box.x + box.width).toBeLessThanOrEqual(
                Math.min(view.width, area.x + area.width) + 0.5
            )
            expect(box.y).toBeGreaterThanOrEqual(Math.max(0, area.y) - 0.5)
            expect(box.y + box.height).toBeLessThanOrEqual(view.height)
        }
    })

    test('R-3.14.1 the defender’s answers stand on the board and in the hand, in sight together', async ({
        page
    }) => {
        await openFixture(page, 'conquer-asked-defend')
        await settled(page)
        const chip = page.locator('[data-board-surface] [data-answer] [data-answer-chip]')
        const cross = page.locator('[data-board-surface] [data-answer] [data-decline]')
        const card = page.locator('[data-hand-mode="answering"] [data-hand-card][data-picked]')
        for (const part of [chip, cross, card]) {
            await expect(part).toBeInViewport()
        }
        await expectTarget(card.locator('button.face'))
        await expect(panel(page).getByRole('button', { name: /can't be undone$/ })).toHaveCount(0)
        await expectNoSidewaysScroll(page)
    })

    test('R-6.2 the game end shows every seat whole in the hand’s place, and its own charter is read', async ({
        page
    }) => {
        await openFixture(page, 'game-end')
        await settled(page)
        const place = await boxOf(page.locator('[data-dawn-place]'))
        const seats = page.locator('[data-end-table] [data-end-row]')
        await expect(seats).toHaveCount(3)
        for (const seat of await seats.all()) {
            const box = await boxOf(seat)
            expect(box.x).toBeGreaterThanOrEqual(place.x)
            expect(box.x + box.width).toBeLessThanOrEqual(place.x + place.width)
            expect(box.y).toBeGreaterThanOrEqual(place.y)
            expect(box.y + box.height).toBeLessThanOrEqual(place.y + place.height)
        }
        await expect(
            page.locator('[data-end-row="Ana"] [data-end-charters] [data-end-shown]')
        ).toHaveText('+5')
        await ribbonOf(page, 'p1').tap()
        await settled(page)
        const charter = seatLayer(page).locator('[data-enlarge$=", sealed"]')
        await charter.tap()
        await expect(page.locator('[data-enlarged]')).toBeVisible()
        await expectNoSidewaysScroll(page)
    })
})

test.describe('held sideways', () => {
    test.use({ viewport: Sideways, hasTouch: true, isMobile: true })

    test('S67 R-3.1 sideways the hand stays at the bottom, smaller, under a board that still fits', async ({
        page
    }) => {
        await createGame(page)
        await playToHands(page)
        await settled(page)
        await boardAtRest(page)
        await expect(page.locator('.feudum-table')).toHaveAttribute('data-phone', 'sideways')
        await expect(cap(page)).not.toHaveAttribute('data-hand-sheet')
        const hand = page.locator('[data-bottom-hand]')
        await expect(hand).toHaveAttribute('data-bottom-hand', 'carousel')
        const board = await boxOf(boardView(page))
        const place = await boxOf(handPlace(page))
        expect(place.y).toBeCloseTo(board.y + board.height, 0)
        expect(place.y + place.height).toBeLessThanOrEqual(Sideways.height + 1)
        const column = await page.locator('.game-stack').evaluate((stack) => stack.clientHeight)
        const middle = await boxOf(page.locator('[data-hand-card][data-focus]'))
        expect(Math.round(middle.width)).toBe(sidewaysCardWidth(column))
        expect(await boardScale(page)).toBeCloseTo(SidewaysScale, 3)
        await expectNoSidewaysScroll(page)
        await shot(page, 'phone-sideways-hand')
    })

    test('S67 R-3.7 the table rests at its one size, which a Move pick keeps, its reach in view or marked', async ({
        page
    }) => {
        await createGame(page)
        await playToCards(page)
        await settled(page)
        await boardAtRest(page)
        const view = await boxOf(boardView(page))
        await expect(page.locator('[data-focus-chip]')).toHaveCount(0)
        expect(await boardScale(page)).toBeCloseTo(SidewaysScale, 3)
        await shot(page, 'phone-sideways-board')

        await pressMove(page)
        await expect.poll(() => lit(page).count()).toBeGreaterThan(0)
        const framed = await boxOf(boardView(page))
        expect(Math.abs(framed.height - view.height)).toBeLessThanOrEqual(1)
        await boardAtRest(page)
        expect(await boardScale(page)).toBeCloseTo(SidewaysScale, 3)
        expect(await unmarkedTargets(new ScenarioTable(page, true))).toEqual([])
    })
})

test.describe('a touch tablet', () => {
    test.use({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true })

    test('S68 R-3.1 off the phone layout, a card magnifier under a finger is still 44 px', async ({
        page
    }) => {
        await createGame(page)
        await playToHands(page)
        await settled(page)
        await expect(page.locator('[data-phone]')).toHaveCount(0)
        await expect(page.locator('[data-bottom-hand]')).toHaveAttribute(
            'data-bottom-hand',
            'carousel'
        )
        const first = page.locator('[data-hand-card][data-focus]')
        const pick = first.locator('button.face')
        const magnifier = first.locator('[data-enlarge]')
        await expectTarget(magnifier)

        await magnifier.tap()
        await settled(page)
        await expect(page.locator('[data-enlarged]')).toBeVisible()
        await expect(pick).toHaveAttribute('aria-pressed', 'false')
    })
})
