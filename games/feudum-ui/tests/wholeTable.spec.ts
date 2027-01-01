import type { Locator, Page } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { ActionType, GuildIds } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { ZoomRow } from './locators.js'
import { mapPlace, SidewaysScale, unmarkedTargets } from './mapPlace.js'
import { meets } from './pressable.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

const isWithin = (box: BoundingBox, view: BoundingBox) =>
    box.x >= view.x &&
    box.y >= view.y &&
    box.x + box.width <= view.x + view.width &&
    box.y + box.height <= view.y + view.height

const Phones = [
    { width: 812, height: 375 },
    { width: 667, height: 375 }
] as const

const zoom = (page: Page, name: 'Zoom in' | 'Zoom out'): Locator =>
    page.locator(`[data-board-view] button[aria-label="${name}"]`)

async function placeOf(table: ScenarioTable): Promise<BoundingBox> {
    const { view, table: map } = await mapPlace(table)
    return { ...map, x: map.x - view.x, y: map.y - view.y }
}

function expectSame(now: BoundingBox, before: BoundingBox): void {
    expect(Math.abs(now.x - before.x)).toBeLessThanOrEqual(1)
    expect(Math.abs(now.y - before.y)).toBeLessThanOrEqual(1)
    expect(Math.abs(now.width - before.width)).toBeLessThanOrEqual(1)
}

async function open(page: Page, fixture: string): Promise<ScenarioTable> {
    await openFixture(page, fixture)
    const table = new ScenarioTable(page, true)
    await table.boardAtRest()
    return table
}

async function expectWhole(table: ScenarioTable): Promise<void> {
    const { view, table: map } = await mapPlace(table)
    expect(Math.abs(map.width - view.width)).toBeLessThanOrEqual(1)
    expect(Math.abs(map.x - view.x)).toBeLessThanOrEqual(1)
    expect(Math.abs(map.y - view.y)).toBeLessThanOrEqual(1)
    expect(map.y + map.height).toBeLessThanOrEqual((await boxOf(table.page.locator(ZoomRow))).y + 1)
}

async function showWhole(table: ScenarioTable): Promise<void> {
    await zoom(table.page, 'Zoom out').tap()
    await expectWhole(table)
}

async function expectClose(table: ScenarioTable): Promise<void> {
    await table.boardAtRest(table.lit())
    expect((await mapPlace(table)).scale).toBeCloseTo(SidewaysScale, 3)
    expect(await unmarkedTargets(table)).toEqual([])
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const lit = await Promise.all((await table.lit().all()).map(boxOf))
    expect(lit.some((box) => meets(box, view))).toBe(true)
}

const sentActions = (page: Page) => page.evaluate(() => window.feudumFixture.host.state.actionCount)

for (const viewport of Phones) {
    test.describe(`Contract, Phone layout: the whole table, held sideways at ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, hasTouch: true, isMobile: true })

        test('one press of the minus shows all of it, six boards in it, and the plus puts the map back', async ({
            page
        }) => {
            const table = await open(page, 'cards-influence-two')
            const before = await placeOf(table)
            await showWhole(table)
            const row = await boxOf(page.locator(ZoomRow))
            const view = await boxOf(page.locator('[data-board-view]'))
            for (const guild of GuildIds) {
                const board = await boxOf(page.locator(`[data-guild-board="${guild}"]`))
                expect(board.x).toBeGreaterThanOrEqual(view.x)
                expect(board.y).toBeGreaterThanOrEqual(view.y)
                expect(board.x + board.width).toBeLessThanOrEqual(view.x + view.width)
                expect(meets(board, row), guild).toBe(false)
            }
            await expect(page.locator('[data-more-map]')).toHaveCount(0)
            await zoom(page, 'Zoom out').tap()
            await expectWhole(table)
            await zoom(page, 'Zoom in').tap()
            expectSame(await placeOf(table), before)
        })

        test('the plus puts it back where a hand had left it, and zooms in by steps from there', async ({
            page
        }) => {
            const table = await open(page, 'cards-influence-two')
            const rest = await placeOf(table)
            await table.touchPan(rest.x < -400 ? 130 : -130, 0)
            const left = await placeOf(table)
            expect(Math.abs(left.x - rest.x)).toBeGreaterThan(60)
            await showWhole(table)
            await zoom(page, 'Zoom in').tap()
            expectSame(await placeOf(table), left)
            await zoom(page, 'Zoom in').tap()
            expect((await mapPlace(table)).scale).toBeGreaterThan(SidewaysScale + 0.01)
        })

        for (const { step, fixture, card, first, then } of [
            { step: 'a card pressed', fixture: 'cards-influence-two', card: 'Influence' },
            { step: 'a Move pressed', fixture: 'move-ways-crowded', card: 'Move' },
            {
                step: 'a piece picked',
                fixture: 'move-ways-crowded',
                card: 'Move',
                first: 'Move',
                then: 'pawn:p1:1'
            },
            {
                step: 'a popup opened',
                fixture: 'cards-migrate',
                card: 'Migrate',
                first: 'Migrate',
                then: 'space:'
            }
        ] as const satisfies readonly {
            step: string
            fixture: string
            card: string
            first?: string
            then?: string
        }[]) {
            test(`${step} puts the map back at its one size, what is lit in view or marked`, async ({
                page
            }) => {
                const table = await open(page, fixture)
                if (first) {
                    await table.playCard(first)
                    await table.boardAtRest()
                }
                await showWhole(table)
                await (then
                    ? table
                          .lit()
                          .and(page.locator(`[data-pick^="${then}"]`))
                          .first()
                          .locator('[role="button"]')
                          .first()
                          .tap()
                    : table.playCard(card))
                await table.settled()
                await expectClose(table)
                if (step === 'a popup opened') {
                    await expect(page.locator('[data-popup-panel]')).toHaveCount(1)
                }
            })
        }

        test('the Guild card brings its boards in over the map at its one size', async ({
            page
        }) => {
            const table = await open(page, 'guild-pick')
            // The boards standing in widen the drawn table: the map's own ground is what stays.
            const ground = page.locator('[data-board-surface] [data-map-box]')
            const before = await boxOf(ground)
            await showWhole(table)
            await table.playCard('Guild')
            await table.boardAtRest()
            expectSame(await boxOf(ground), before)
            const view = await boxOf(page.locator('[data-board-view]'))
            for (const guild of GuildIds) {
                const board = await boxOf(page.locator(`[data-guild-board="${guild}"]`))
                expect(meets(board, view)).toBe(true)
            }
        })

        test('being asked puts the map back, the asked piece in view', async ({ page }) => {
            const table = await open(page, 'conquer-asks')
            await table.showSeat('p1')
            await table.boardAtRest()
            await showWhole(table)
            await table.another('p2', {
                type: ActionType.Conquer,
                spaceId: 'space.forest.2',
                target: { kind: 'pawn', playerId: 'p1', n: 1 },
                revealsInfo: true
            })
            expect((await mapPlace(table)).scale).toBeCloseTo(SidewaysScale, 3)
            const asked = await boxOf(page.locator('[data-open-site="space.forest.2"]').first())
            const view = await boxOf(page.locator('[data-board-view]'))
            expect(isWithin(asked, view)).toBe(true)
        })

        test('the seat’s own turn beginning puts the map back, on its pawn', async ({ page }) => {
            const table = await open(page, 'cards-influence-two')
            const next = await page.evaluate(() => {
                const { host, seat } = window.feudumFixture
                const at = host.order.indexOf(seat)
                return host.order[(at + 1) % host.order.length]
            })
            const seat = await page.evaluate(() => window.feudumFixture.seat)
            await table.showSeat(next)
            await table.boardAtRest()
            await showWhole(table)
            await table.another(seat, { type: ActionType.Influence })
            expect((await mapPlace(table)).scale).toBeCloseTo(SidewaysScale, 3)
            const pawns = page.locator(`[data-board-surface] [data-world^="pawn:${next}:"]`)
            const view = await boxOf(page.locator('[data-board-view]'))
            const boxes = await Promise.all((await pawns.all()).map(boxOf))
            expect(boxes.length).toBeGreaterThan(0)
            expect(boxes.filter((pawn) => !isWithin(pawn, view))).toEqual([])
        })

        test('another seat’s action, or a card brought to the middle, leaves it', async ({
            page
        }) => {
            const table = await open(page, 'conquer-asks')
            await table.showSeat('p3')
            await table.boardAtRest()
            await showWhole(table)
            await table.another('p2', {
                type: ActionType.Conquer,
                spaceId: 'space.forest.2',
                target: { kind: 'pawn', playerId: 'p1', n: 1 },
                revealsInfo: true
            })
            await expectWhole(table)
            const own = await open(page, 'cards-influence-two')
            await showWhole(own)
            const side = page.locator('[data-hand-card]:not([data-focus])').first()
            await own.pressSideCard((await side.getAttribute('data-hand-card')) ?? '')
            await expectWhole(own)
        })

        test('all that is lit can be pressed on it', async ({ page }) => {
            const table = await open(page, 'cards-influence-two')
            await table.playCard('Influence')
            await table.boardAtRest()
            const names = await table
                .lit()
                .evaluateAll((all) => all.map((one) => one.getAttribute('data-pick') ?? ''))
            expect(names.length).toBeGreaterThan(1)
            const before = await sentActions(page)
            await showWhole(table)
            for (const name of names) {
                await table.pick(name).locator('[role="button"]').first().click({ trial: true })
            }
            await table.pick(names[1]).locator('[role="button"]').first().tap()
            await table.settled()
            expect(await sentActions(page)).toBeGreaterThan(before)
        })

        test('Reading a guild: a press on its board there reads it, and the table stays whole', async ({
            page
        }) => {
            const table = await open(page, 'cards-influence-two')
            const before = await sentActions(page)
            await showWhole(table)
            for (const guild of ['alchemist', 'monk'] as const) {
                const board = await boxOf(page.locator(`[data-guild-board="${guild}"]`))
                // The lowest boards take a press under their foot too, for a finger's height.
                const below = guild === 'monk' ? Math.max(0, 44 - board.height) - 2 : -4
                await page.touchscreen.tap(
                    board.x + board.width / 2,
                    board.y + board.height + below
                )
                const read = page.locator(`[data-guild-read="${guild}"]`)
                await expect(read).toBeVisible()
                await table.grown(read)
                await page.keyboard.press('Escape')
                await expect(read).toHaveCount(0)
                await expectWhole(table)
            }
            expect(await sentActions(page)).toBe(before)
        })

        test('Reading a guild: a swipe from the map’s middle reaches a side’s boards, and a press reads one', async ({
            page
        }) => {
            const table = await open(page, 'cards-influence-two')
            const before = await sentActions(page)
            const { view, table: map } = await mapPlace(table)
            await table.touchPan(view.x + view.width / 2 - (map.x + map.width / 2), 0)
            await table.touchPan(-(view.width - 20), 0)
            const shown = await Promise.all(
                (['knight', 'noble', 'monk'] as const).map(async (guild) => ({
                    guild,
                    box: await boxOf(page.locator(`[data-guild-board="${guild}"]`))
                }))
            )
            const now = await boxOf(page.locator('[data-board-view]'))
            const inView = shown.filter(({ box }) => meets(box, now))
            expect(inView.length).toBeGreaterThan(0)
            await table.readGuild(inView[0].guild)
            await page.keyboard.press('Escape')
            expect((await mapPlace(table)).scale).toBeCloseTo(SidewaysScale, 3)
            expect(await sentActions(page)).toBe(before)
        })
    })
}
