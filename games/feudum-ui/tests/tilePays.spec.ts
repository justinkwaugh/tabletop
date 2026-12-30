import type { Locator, Page } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import { boxOf, reach, Target } from './helpers.js'
import { ZoomRow } from './locators.js'
import { mapPlace } from './mapPlace.js'
import { expectPressable, meets } from './pressable.js'
import { openFixture, scenario, ScenarioTable } from './scenarioTable.js'
import { discardTab, half, raisedWrit, raiseWrit } from './writSteps.js'

const Phones = [
    { width: 375, height: 812 },
    { width: 390, height: 844 },
    { width: 812, height: 375 },
    { width: 667, height: 375 }
] as const
const Desk = { width: 1440, height: 900 }

const Mandate5 = 'writ.mandate.5'
const HalfA = 'writ.mandate.5.alt.1'
const HalfB = 'writ.mandate.5.alt.2'

/** R-4.4-H1 */
const Short = {
    'short-with-tile': 1,
    'short-two-tiles': 2,
    'short-three-tiles': 3,
    'short-many-tiles': 6
} as const

/** On the plate on a desk, in the box on a phone. */
const paying = ({ page }: ScenarioTable) => page.locator('button[data-tile-pays]')
const paid = ({ page }: ScenarioTable) => page.locator('button[data-tile-brings]')
const payBox = ({ page }: ScenarioTable) => page.locator('[data-pay-box]')
const faces = (table: ScenarioTable) => table.popup().locator('[data-row] button')
const shortGood = ({ page }: ScenarioTable) => page.locator('[data-cost-short]')

const spacesLit = (table: ScenarioTable) =>
    table.lit().and(table.page.locator('[data-pick^="space:"]'))

async function firstSpace(table: ScenarioTable): Promise<string> {
    const target = await spacesLit(table).first().getAttribute('data-pick')
    if (!target) {
        throw new Error('A space is lit')
    }
    return target
}

async function openShort(table: ScenarioTable): Promise<string> {
    await table.playCard('Migrate')
    const space = await firstSpace(table)
    await table.pressPick(space)
    await expect(table.popup()).toHaveCount(1)
    return space
}

/**
 * As a popup opens the map slides, and the popup rides on it, past the box of tiles for a frame or
 * two.
 */
async function pressAtRest(table: ScenarioTable, tile: Locator): Promise<void> {
    await table.boardAtRest()
    await table.press(tile)
}

async function sentBy(table: ScenarioTable, act: () => Promise<void>) {
    const actions = () => table.page.evaluate(() => window.feudumFixture.host.actions)
    const before = (await actions()).length
    await act()
    return (await actions()).slice(before).filter(({ source }) => source === 'user')
}

const tileLifts = (page: Page) =>
    page.evaluate(
        () =>
            new Promise<boolean>((resolve) => {
                const until = performance.now() + 8000
                const look = () => {
                    const tile = document.querySelector<HTMLElement>(
                        '[data-pay-piece], [data-tile-brings] [data-plate-piece]'
                    )
                    const box = tile?.closest('[data-pay-box]')
                    const bare =
                        !box || getComputedStyle(box).backgroundColor === 'rgba(0, 0, 0, 0)'
                    if (tile?.style.visibility === 'hidden' || performance.now() > until) {
                        resolve(tile?.style.visibility === 'hidden' && bare)
                    } else {
                        requestAnimationFrame(look)
                    }
                }
                look()
            })
    )

const ringOf = (target: Locator) => target.locator(':scope > rect').first()

async function othersOf(table: ScenarioTable, space: string) {
    const { page } = table
    const named: [string, Locator][] = [
        ['Undo', table.undo()],
        ['the zoom row', page.locator(ZoomRow).first()],
        ['the popup', table.popup().locator('[data-popup-panel]')],
        ['the cost', table.popup().locator('[data-cost-tab]')],
        ['the space', ringOf(table.pick(space))],
        ['the played card', table.playedSlot().first()]
    ]
    return Promise.all(named.map(async ([name, part]) => ({ name, box: await boxOf(part) })))
}

const isWholeIn = (box: BoundingBox, view: BoundingBox) =>
    box.x >= view.x - 1 &&
    box.y >= view.y - 1 &&
    box.x + box.width <= view.x + view.width + 1 &&
    box.y + box.height <= view.y + view.height + 1

const Watchers = ['p2', 'spectator'] as const

async function expectClearOfWrit(table: ScenarioTable): Promise<void> {
    await table.boardAtRest()
    const { page } = table
    const tiles = await Promise.all((await paying(table).all()).map((one) => boxOf(one)))
    const box = (await payBox(table).count()) > 0 ? [await boxOf(payBox(table))] : []
    const parts = [
        raisedWrit(table).locator('[data-raised-card]'),
        ...(await raisedWrit(table).locator('[data-cost-tab]').all()),
        discardTab(table),
        table.undo(),
        page.locator(ZoomRow).first()
    ]
    const others = await Promise.all(parts.map((part) => boxOf(part)))
    expect(others.filter((other) => [...tiles, ...box].some((one) => meets(one, other)))).toEqual(
        []
    )
    const size = page.viewportSize() ?? { width: 0, height: 0 }
    expect([...tiles, ...box].every((one) => isWholeIn(one, { x: 0, y: 0, ...size }))).toBe(true)
}

async function expectApart(table: ScenarioTable, space: string): Promise<void> {
    await table.boardAtRest()
    const tiles = await Promise.all((await paying(table).all()).map((one) => boxOf(one)))
    const box = (await payBox(table).count()) > 0 ? [await boxOf(payBox(table))] : []
    const others = await othersOf(table, space)
    const wrong = others.flatMap(({ name, box: other }) =>
        [...tiles, ...box].some((one) => meets(one, other)) ? [name] : []
    )
    expect(wrong, 'under a paying tile').toEqual([])
    for (const [at, tile] of tiles.entries()) {
        expect(tiles.slice(at + 1).some((other) => meets(tile, other))).toBe(false)
    }
    const { view } = await mapPlace(table)
    const size = table.page.viewportSize() ?? { width: 0, height: 0 }
    const page = { x: 0, y: 0, ...size }
    expect([...tiles, ...box].every((one) => isWholeIn(one, page))).toBe(true)
    const named = Object.fromEntries(others.map(({ name, box: one }) => [name, one]))
    expect(isWholeIn(named['the space'], view), 'the space is whole').toBe(true)
    expect(isWholeIn(named['the popup'], page), 'the popup is whole').toBe(true)
    expect(meets(named['the popup'], named['the space'])).toBe(false)
}

/** docs/hidden-information.md: without the ids Svelte and the flights make anew. */
const tableSeen = ({ page }: ScenarioTable) =>
    page
        .locator('[data-board-content], [data-own-plate], [data-bottom-hand]')
        .evaluateAll((parts) =>
            parts.map((part) =>
                part.innerHTML.replace(/ (id|style|aria-labelledby)="[^"]*"|url\([^)]*\)/g, '')
            )
        )

scenario(
    'docs/hidden-information.md: until it is sent, no other seat, spectator or host sees which tile will pay, nor that one is owed',
    'short-two-tiles',
    async (table) => {
        const before: Record<string, readonly string[]> = {}
        for (const watcher of Watchers) {
            await table.showSeat(watcher)
            before[watcher] = await tableSeen(table)
        }
        await table.showSeat('p1')
        await openShort(table)
        const hidden = async () => {
            for (const watcher of Watchers) {
                await table.showSeat(watcher)
                await expect(paying(table)).toHaveCount(0)
                await expect(paid(table)).toHaveCount(0)
                await expect(payBox(table)).toHaveCount(0)
                await expect(shortGood(table)).toHaveCount(0)
                await expect(table.popup()).toHaveCount(0)
                await expect(table.lit()).toHaveCount(0)
                expect(await tableSeen(table)).toEqual(before[watcher])
            }
            await table.showSeat('p2')
            await table.page.evaluate(() => {
                Object.defineProperty(window.feudumSession, 'isViewingHost', {
                    get: () => true,
                    configurable: true
                })
            })
            await table.settled()
            await expect(paying(table)).toHaveCount(0)
            await expect(paid(table)).toHaveCount(0)
            await expect(shortGood(table)).toHaveCount(0)
            await table.page.evaluate(() =>
                Reflect.deleteProperty(window.feudumSession, 'isViewingHost')
            )
            await table.showSeat('p1')
        }
        await hidden()
        await expect(paying(table)).toHaveCount(2)
        await table.press(paying(table).first())
        await expect(paid(table)).toHaveCount(1)
        await hidden()
        await expect(paid(table)).toHaveCount(1)
    },
    ['desk', 'phone']
)

for (const size of [Desk, ...Phones]) {
    const touch = size.width < 1100
    test.describe(`${size.width} x ${size.height}`, () => {
        test.describe.configure({ mode: 'parallel' })
        test.use({ viewport: size, hasTouch: touch, isMobile: touch })

        for (const [fixture, tiles] of Object.entries(Short)) {
            test(`R-4.4-H1 ${fixture}: each tile that can pay takes a press and stands clear; paid, the good is on that tile, and a press takes it back`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, touch)
                await table.playCard('Migrate')
                const rest = await mapPlace(table)
                await expect(paying(table)).toHaveCount(0)
                const space = await firstSpace(table)
                await table.pressPick(space)

                // Past four, the tiles of one landscape stand as one.
                const presses = size.width === 667 && tiles === 6 ? 3 : tiles
                await expect(paying(table)).toHaveCount(presses)
                await expect(payBox(table)).toHaveCount(touch ? 1 : 0)
                if (touch) {
                    await expect(payBox(table)).toBeInViewport({ ratio: 1 })
                }
                await expect(shortGood(table)).toHaveCount(1)
                await expectApart(table, space)
                await expectPressable(table, paying(table))
                for (const tile of await paying(table).all()) {
                    const { across, down } = await reach(tile)
                    expect(Math.min(across, down)).toBeGreaterThanOrEqual(touch ? Target : 32)
                }
                const open = await mapPlace(table)
                expect(open.scale).toBeCloseTo(rest.scale, 4)

                await table.press(paying(table).last())
                await expect(paid(table)).toHaveCount(1)
                await expect(paid(table)).toHaveAttribute('data-tile-brings', 'food')
                await expect(paying(table)).toHaveCount(1)
                await expect(shortGood(table)).toHaveCount(0)
                await expectApart(table, space)
                const done = await mapPlace(table)
                expect(done.scale).toBeCloseTo(rest.scale, 4)
                expect(done.table.x, 'the table holds still').toBeCloseTo(open.table.x, 0)
                expect(done.table.y, 'the table holds still').toBeCloseTo(open.table.y, 0)

                await table.press(paid(table))
                await expect(paid(table)).toHaveCount(0)
                await expect(paying(table)).toHaveCount(presses)
                await expect(shortGood(table)).toHaveCount(1)
            })
        }

        test('S48 R-3.6, R-4.4-H1 the faces take no press until a tile pays; one tile and one face send one Migrate with its food', async ({
            page
        }) => {
            await openFixture(page, 'short-many-tiles')
            const table = new ScenarioTable(page, touch)
            const space = await openShort(table)
            await expect(faces(table)).toHaveCount(6)
            const early = await sentBy(table, async () => {
                for (const face of await faces(table).all()) {
                    await expect(face).toHaveAttribute('aria-disabled', 'true')
                }
                await faces(table).first().click({ force: true })
                await table.settled()
            })
            expect(early).toEqual([])
            await expect(table.popup()).toHaveCount(1)

            const third = paying(table).nth(2)
            const tileId = (await third.getAttribute('data-tile-pays')) ?? ''
            expect(await sentBy(table, () => table.press(third))).toEqual([])
            for (const face of await faces(table).all()) {
                await expect(face).not.toHaveAttribute('aria-disabled', 'true')
            }
            const lifted = tileLifts(page)
            const sent = await sentBy(table, () => table.press(table.popupRowStarting('Monk')))
            expect(await lifted, 'the tile goes with its food').toBe(true)
            expect(sent).toHaveLength(1)
            expect(sent[0]).toMatchObject({
                type: ActionType.Migrate,
                onto: { character: 'monk', spaceId: space.replace('space:', '') },
                wildTiles: [{ tileId, good: 'food' }]
            })
            await expect(paying(table)).toHaveCount(0)
            await expect(payBox(table)).toHaveCount(0)
        })

        test('R-4.4-H1 a mandate short of a wood: the tiles glow as it rises, stand clear of it, and one press sends the short half', async ({
            page
        }) => {
            await openFixture(page, 'writs-mat')
            const table = new ScenarioTable(page, touch)
            const rest = await mapPlace(table)
            await raiseWrit(table, Mandate5)
            await expect(paying(table)).toHaveCount(2)
            await expect(payBox(table)).toHaveCount(touch ? 1 : 0)
            await expectClearOfWrit(table)
            await expectPressable(table, paying(table))
            const open = await mapPlace(table)
            expect(open.scale).toBeCloseTo(rest.scale, 4)

            const tile = paying(table).last()
            const tileId = (await tile.getAttribute('data-tile-pays')) ?? ''
            const sent = await sentBy(table, () => table.press(tile))
            expect(sent).toHaveLength(1)
            expect(sent[0]).toMatchObject({
                type: ActionType.PlayMandate,
                writId: Mandate5,
                alternative: HalfB,
                wildTiles: [{ tileId, good: 'wood' }]
            })
            await expect(raisedWrit(table)).toHaveCount(0)
            await expect(payBox(table)).toHaveCount(0)
        })

        test('R-4.4-H1 the same with the Guild card played, its boards in: the tiles stand whole over the boards, clear of the writ, and one pays', async ({
            page
        }) => {
            await openFixture(page, 'writs-mat-guild')
            const table = new ScenarioTable(page, touch)
            await table.playCard('Guild')
            await table.settled()
            const boards = page.locator('[data-board-surface] [data-guild-board]')
            await expect(boards).toHaveCount(6)
            await raiseWrit(table, Mandate5)
            await table.boardAtRest()
            await expect(paying(table)).toHaveCount(2)
            await expect(payBox(table)).toHaveCount(touch ? 1 : 0)
            await expectClearOfWrit(table)
            await expectPressable(table, paying(table))
            const tile = paying(table).last()
            const tileId = (await tile.getAttribute('data-tile-pays')) ?? ''
            const sent = await sentBy(table, () => table.press(tile))
            expect(sent).toHaveLength(1)
            expect(sent[0]).toMatchObject({
                type: ActionType.PlayMandate,
                writId: Mandate5,
                alternative: HalfB,
                wildTiles: [{ tileId, good: 'wood' }]
            })
        })

        test('S50b R-4.4-H1 a mandate short both ways: nothing glows until a half is pressed; two tiles bring its two goods, and Undo takes each back', async ({
            page
        }) => {
            await openFixture(page, 'writs-mat-bare')
            const table = new ScenarioTable(page, touch)
            await raiseWrit(table, Mandate5)
            await expect(paying(table)).toHaveCount(0)
            await expect(payBox(table)).toHaveCount(0)
            await expect(half(table, HalfA)).toHaveCount(1)
            expect(await sentBy(table, () => table.press(half(table, HalfB)))).toEqual([])
            await expect(half(table, HalfB)).toHaveAttribute('aria-pressed', 'true')
            await expect(paying(table)).toHaveCount(2)
            await expectClearOfWrit(table)

            const first = paying(table).first()
            const tileId = (await first.getAttribute('data-tile-pays')) ?? ''
            expect(await sentBy(table, () => table.press(first))).toEqual([])
            await expect(paid(table)).toHaveAttribute('data-tile-brings', 'wood')
            // The second good is still owed, so the other tile waits beside the one that paid.
            await expect(
                page.locator('button[data-tile-pays]:not([data-tile-brings])')
            ).toHaveCount(1)
            await expect(half(table, HalfB).locator('[data-cost-short]')).toHaveCount(1)
            await expectClearOfWrit(table)

            await table.press(table.undo())
            await expect(paid(table)).toHaveCount(0)
            await expect(half(table, HalfB)).toHaveAttribute('aria-pressed', 'true')
            await table.press(paying(table).first())
            const sent = await sentBy(table, () =>
                table.press(page.locator('button[data-tile-pays]:not([data-tile-brings])'))
            )
            expect(sent).toHaveLength(1)
            expect(sent[0]).toMatchObject({
                type: ActionType.PlayMandate,
                alternative: HalfB,
                wildTiles: [{ tileId, good: 'wood' }, { good: 'food' }]
            })
        })
    })
}

scenario(
    'docs/hidden-information.md: a raised writ, its half and the tile that would pay show on no other page',
    'writs-mat-bare',
    async (table) => {
        const before: Record<string, readonly string[]> = {}
        for (const watcher of Watchers) {
            await table.showSeat(watcher)
            before[watcher] = await tableSeen(table)
        }
        await table.showSeat('p1')
        await raiseWrit(table, Mandate5)
        await table.press(half(table, HalfB))
        await table.press(paying(table).first())
        await expect(paid(table)).toHaveCount(1)
        for (const watcher of Watchers) {
            await table.showSeat(watcher)
            await expect(paying(table)).toHaveCount(0)
            await expect(payBox(table)).toHaveCount(0)
            await expect(raisedWrit(table)).toHaveCount(0)
            await expect(table.page.locator(`[data-writ-face="${Mandate5}"]`)).toHaveCount(0)
            expect(await tableSeen(table)).toEqual(before[watcher])
        }
    },
    ['desk', 'phone']
)

scenario(
    'S50b R-4.4-H1 a half no tile can pay stays dark and takes no press; the other glows its tile at once',
    'writs-mat-one-tile',
    async (table) => {
        await raiseWrit(table, Mandate5)
        await expect(half(table, HalfA)).toHaveCount(1)
        await expect(half(table, HalfB)).toHaveCount(0)
        await expect(table.page.locator(`[data-mat-half-short="${HalfB}"]`)).toHaveCount(1)
        await expect(paying(table)).toHaveCount(1)
    },
    ['desk', 'phone', 'sideways']
)

scenario(
    'S48 Contract, Shared visual state: Undo takes back the tile, then the space, then the card',
    'short-two-tiles',
    async (table) => {
        await openShort(table)
        await table.press(paying(table).first())
        await table.press(table.undo())
        await expect(paid(table)).toHaveCount(0)
        await expect(paying(table)).toHaveCount(2)
        await expect(table.popup()).toHaveCount(1)
        await table.press(table.undo())
        await expect(table.popup()).toHaveCount(0)
        await expect(paying(table)).toHaveCount(0)
        await expect(spacesLit(table)).not.toHaveCount(0)
        await table.press(table.undo())
        await expect(table.lit()).toHaveCount(0)
        await expect(table.playedSlot()).toHaveCount(0)
    },
    ['desk', 'phone', 'sideways']
)

scenario(
    'Contract, The own plate: a tile that pays asks with no row and no words, and a vessel never pays',
    'short-many-tiles',
    async (table) => {
        await openShort(table)
        await expect(table.panel().locator('[data-row]')).toHaveCount(0)
        await expect(table.flowLine()).toHaveCount(0)
        await expect(table.cardSend()).toHaveCount(0)
        for (const tile of await paying(table).all()) {
            await expect(tile).toHaveAccessibleName(/^[A-Z][a-z]+ I{1,3}V? tile pays 1 food$/)
            await expect(tile).toHaveAttribute('data-tile-pays', /^tile\./)
        }
    },
    ['desk', 'phone', 'sideways']
)

scenario(
    'S48 R-3.6, R-4.4-H1 with nothing to pay with no space lights and nothing is said; the seat’s own pawns stay lit',
    'short-no-tile',
    async (table) => {
        await table.playCard('Migrate')
        await expect(spacesLit(table)).toHaveCount(0)
        await expect(table.lit()).not.toHaveCount(0)
        await expect(table.flowLine()).toHaveCount(0)
        await expect(paying(table)).toHaveCount(0)
    },
    ['desk', 'phone', 'sideways']
)

scenario(
    'Contract, The own plate: with the good in hand no tile is asked for',
    'plate-most',
    async (table) => {
        await openShort(table)
        await expect(shortGood(table)).toHaveCount(0)
        await expect(paying(table)).toHaveCount(0)
        await expect(payBox(table)).toHaveCount(0)
    },
    ['desk', 'phone']
)

interface PanelFrame {
    readonly food: number
    readonly wood: number
    readonly shillings: number
    readonly goods: readonly string[]
}

async function panelFrames(
    { page }: ScenarioTable,
    during: () => Promise<void>
): Promise<readonly PanelFrame[]> {
    await page.evaluate(() => {
        const watch: { frames: PanelFrame[]; running: boolean } = { frames: [], running: true }
        Object.assign(window, { feudumPaid: watch })
        const panel = document.querySelector('[data-seat-column] [data-seat-panel="p1"]')
        const count = (part: string) =>
            Number(panel?.querySelector(part)?.textContent?.replace(/\D/g, ''))
        // Its coin has its own number printed on it.
        const shillings = () =>
            Number(
                panel
                    ?.querySelector('[data-supply-shillings]')
                    ?.getAttribute('data-supply-shillings')
            )
        const look = () => {
            if (!watch.running) {
                return
            }
            watch.frames.push({
                food: count('[data-supply-good="food"]'),
                wood: count('[data-supply-good="wood"]'),
                shillings: shillings(),
                goods: [...document.querySelectorAll<HTMLElement>('[data-flight-row="goods"]')].map(
                    ({ dataset }) => dataset.flight ?? ''
                )
            })
            requestAnimationFrame(look)
        }
        look()
    })
    await during()
    return page.evaluate(() => {
        const watch: { frames: PanelFrame[]; running: boolean } = Reflect.get(window, 'feudumPaid')
        watch.running = false
        return watch.frames
    })
}

scenario(
    'Contract, Watching: another seat’s tile pays a wood; one wood and one food fly, and its panel counts each change once',
    'writs-mat',
    async (table) => {
        await table.showSeat('p2')
        await table.boardAtRest()
        const tileId = await table.page.evaluate(
            () =>
                window.feudumFixture.host.state.players.find(({ playerId }) => playerId === 'p1')
                    ?.regionTiles[0]
        )
        const frames = await panelFrames(table, () =>
            table.another('p1', {
                type: ActionType.PlayMandate,
                writId: Mandate5,
                alternative: HalfB,
                wildTiles: [{ tileId, good: 'wood' }]
            })
        )
        expect(new Set(frames.flatMap(({ goods }) => goods)).size).toBe(2)
        const stands = ({ food, wood, shillings }: PanelFrame) => `${food} ${wood} ${shillings}`
        const seen = frames.map(stands).filter((one, at, all) => one !== all[at - 1])
        expect(seen).toEqual(['1 0 7', '0 0 7', '0 0 14'])
    },
    ['desk', 'phone']
)

scenario(
    'R-3.3, R-4.4-H1 as the second of two cards the face waits on its send: the tile keeps its good and its press, clear of the space, and the send spends it',
    'short-two-cards',
    async (table) => {
        const { page } = table
        await table.playTwoCards('tax', 'migrate')
        const space = await firstSpace(table)
        await table.pressPick(space)
        await pressAtRest(table, paying(table).last())
        await table.press(table.popupRowStarting('Monk'))
        await expect(table.popup()).toHaveCount(0)
        await table.boardAtRest()
        await expect(paid(table)).toHaveCount(1)
        await expect(payBox(table)).toHaveCount(table.phone ? 1 : 0)
        expect(meets(await boxOf(paid(table)), await boxOf(ringOf(table.pick(space))))).toBe(false)

        await table.press(paid(table))
        await expect(paid(table)).toHaveCount(0)
        await expect(paying(table)).toHaveCount(2)
        await pressAtRest(table, paying(table).last())
        await table.press(table.popupRowStarting('Monk'))
        const lifts = tileLifts(page)
        const sent = await sentBy(table, async () => {
            await table.press(table.cardSend())
            await table.settled()
        })
        expect(sent).toMatchObject([{ type: ActionType.Migrate, wildTiles: [{ good: 'food' }] }])
        expect(await lifts, 'the tile keeps its good until it flies').toBe(true)
        await expect(paying(table)).toHaveCount(0)
    },
    ['desk', 'phone', 'sideways']
)
