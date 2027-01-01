import type { Locator } from '@playwright/test'
import type { BoundingBox, Point } from '@tabletop/common'
import { GuildIds, type GuildId } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import { apart, boardPathsOf, middleOf } from './flightPaths.js'
import { boxOf } from './helpers.js'
import { ZoomRow } from './locators.js'
import { mapPlace } from './mapPlace.js'
import { expectPressable, meets } from './pressable.js'
import { boardsPrinted, NoPrint } from './printedBoards.js'
import { openFixture, scenario, ScenarioTable } from './scenarioTable.js'

const Upright = [
    { width: 375, height: 812 },
    { width: 390, height: 844 }
] as const
const Sideways = [
    { width: 812, height: 375 },
    { width: 667, height: 375 }
] as const

const Finger = { hasTouch: true, isMobile: true } as const

const smallBoard = (table: ScenarioTable, guild: GuildId): Locator =>
    table.page.locator(`[data-board-surface] [data-guild-board="${guild}"]`)
const grownBoard = (table: ScenarioTable): Locator => table.page.locator('[data-guild-grown]')
const starsChip = (table: ScenarioTable): Locator => table.page.locator('[data-guild-grown-chip]')
const starsOf = (table: ScenarioTable): Locator => starsChip(table).locator('[data-read-seat]')
const playedFace = (table: ScenarioTable): Locator =>
    table.page.locator('[data-pick-card] [data-played-place="guild"]')

const endOf = ({ x, width }: BoundingBox) => x + width
const footOf = ({ y, height }: BoundingBox) => y + height

const within = (point: Point | undefined, box: BoundingBox) =>
    point !== undefined &&
    point.x > box.x &&
    point.x < endOf(box) &&
    point.y > box.y &&
    point.y < footOf(box)

const Plays = {
    'guild-pick': (table: ScenarioTable) => table.playCard('Guild'),
    'guild-pick-repeat': async (table: ScenarioTable) => {
        await table.playCard('Repeat')
        await table.replay('Guild')
        await table.settled()
    }
} as const

function wrongIn(view: BoundingBox, boxes: readonly { name: string; box: BoundingBox }[]) {
    return boxes.flatMap(({ name, box }, index) => [
        ...(box.x >= view.x - 1 &&
        box.y >= view.y - 1 &&
        endOf(box) <= endOf(view) + 1 &&
        footOf(box) <= footOf(view) + 1
            ? []
            : [`${name} cut by the view`]),
        ...boxes
            .slice(index + 1)
            .filter((other) => meets(box, other.box))
            .map((other) => `${name} over ${other.name}`)
    ])
}

const sixBoards = (table: ScenarioTable) =>
    Promise.all(
        GuildIds.map(async (guild) => ({ name: guild, box: await boxOf(smallBoard(table, guild)) }))
    )

const expectSame = (after: BoundingBox, before: BoundingBox, name: string) => {
    for (const side of ['x', 'y', 'width', 'height'] as const) {
        expect(Math.abs(after[side] - before[side]), `${name} ${side}`).toBeLessThanOrEqual(1)
    }
}

for (const [fixture, plays] of Object.entries(Plays)) {
    for (const viewport of Upright) {
        test.describe(`${fixture} at ${viewport.width}x${viewport.height}`, () => {
            test.use({ viewport, ...Finger })

            test('R-3.16 Contract, Phone layout: six boards stand whole, map between and under them, over a map that keeps its size and place', async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                const before = await mapPlace(table)
                await plays(table)
                const { view, table: map } = await mapPlace(table)
                expectSame(view, before.view, 'view')
                expectSame(map, before.table, 'map')
                const boxes = await sixBoards(table)
                expect(wrongIn(view, boxes)).toEqual([])
                const west = Math.max(
                    ...boxes.filter(({ box }) => box.x < view.x + 9).map(({ box }) => endOf(box))
                )
                const east = Math.min(
                    ...boxes.filter(({ box }) => box.x >= view.x + 9).map(({ box }) => box.x)
                )
                expect(east - west).toBeGreaterThanOrEqual(7)
                expect(east - west).toBeLessThanOrEqual(9)
                const foot = Math.max(...boxes.map(({ box }) => footOf(box)))
                expect(footOf(map) - foot).toBeGreaterThanOrEqual(40)
            })
        })
    }

    for (const viewport of Sideways) {
        test.describe(`${fixture} at ${viewport.width}x${viewport.height}`, () => {
            test.use({ viewport, ...Finger })

            test('R-3.16 Contract, Phone layout: held sideways six boards stand whole over a map that keeps its size', async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                const before = await mapPlace(table)
                await plays(table)
                const { view, scale } = await mapPlace(table)
                expect(scale).toBeCloseTo(before.scale, 3)
                expect(wrongIn(view, await sixBoards(table))).toEqual([])
            })
        })
    }
}

/** R-4.6.2, R-4.6.3 */
const Trades = [
    ['merchant', 'guild-pick', 1],
    ['alchemist', 'guild-pick', 0],
    ['noble', 'guild-noble-trade', 0],
    ['knight', 'guild-knight-trade', 0],
    ['monk', 'guild-monk-trade', 2],
    ['farmer', 'guild-farmer-trade-push', 1]
] as const

async function pick(table: ScenarioTable, guild: GuildId): Promise<void> {
    await table.playCard('Guild')
    await table.pressPick(`guild:${guild}`)
    await table.boardAtRest(grownBoard(table))
}

/** R-4.5.1 The chip is then as wide as its board. */
const Crowds = [
    ['standings-five-seats', 4],
    ['standings-crowded', 5]
] as const

for (const viewport of [Upright[0], ...Sideways]) {
    test.describe(`the stars at a grown board’s foot at ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, ...Finger })

        const expectClearOfRow = async (table: ScenarioTable, seats: number) => {
            await expect(starsOf(table)).toHaveCount(seats)
            const chip = await boxOf(starsChip(table))
            const view = await boxOf(table.page.locator('[data-board-view]'))
            expect(meets(chip, await boxOf(table.page.locator(ZoomRow)))).toBe(false)
            expect(chip.x).toBeGreaterThanOrEqual(view.x)
            expect(endOf(chip)).toBeLessThanOrEqual(endOf(view))
            const own = await table.page.locator('[data-pick-card]').getByRole('button').all()
            for (const button of viewport.width > viewport.height ? own : []) {
                expect(meets(chip, await boxOf(button))).toBe(false)
            }
            const full = table.page.getByRole('button', { name: 'Enter full screen' })
            await full.click({ trial: true, timeout: 5000 })
        }

        for (const [fixture, seats] of Crowds) {
            test(`R-4.5.1 ${seats} seats’ stars hang clear of the zoom row, whose full screen button takes its press`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                await pick(table, 'merchant')
                await expectClearOfRow(table, seats)
            })
        }

        test('R-3.15 beside a Guild card replayed by Repeat they hang clear of it too', async ({
            page
        }) => {
            await openFixture(page, 'guild-pick-repeat')
            const table = new ScenarioTable(page, true)
            await Plays['guild-pick-repeat'](table)
            await table.pressPick('guild:merchant')
            await table.boardAtRest(grownBoard(table))
            await expectClearOfRow(table, 1)
        })
    })
}

for (const viewport of Sideways) {
    test.describe(`the played card in full screen at ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, ...Finger })

        test('R-3.15 a Guild card replayed by Repeat leaves the middle of each lit board its press', async ({
            page
        }) => {
            await openFixture(page, 'guild-pick-repeat')
            const table = new ScenarioTable(page, true)
            await table.press(page.getByRole('button', { name: 'Enter full screen' }))
            await table.boardAtRest()
            await Plays['guild-pick-repeat'](table)
            await table.pressPick('guild:merchant')
            await table.boardAtRest(grownBoard(table))
            for (const guild of ['knight', 'noble', 'monk'] as const) {
                const board = table.pick(`guild:${guild}`).locator('[role="button"]').first()
                await board.click({ trial: true, timeout: 5000 })
            }
        })
    })
}

test.describe('the ⌕ of a lit board on an upright phone', () => {
    test.use({ viewport: Upright[0], ...Finger })

    test('R-1.2.3 its disc is drawn smaller than its press, which is 44 px and inside its own board', async ({
        page
    }) => {
        await openFixture(page, 'guild-marks')
        const table = new ScenarioTable(page, true)
        await table.playCard('Guild')
        await table.boardAtRest()
        for (const guild of GuildIds) {
            const lens = page.locator(`[data-board-surface] [data-guild-lens="${guild}"]`)
            const press = await boxOf(lens.locator('rect'))
            const disc = await boxOf(lens.locator('circle').first())
            const board = await boxOf(smallBoard(table, guild))
            expect(Math.min(press.width, press.height)).toBeGreaterThanOrEqual(43.9)
            expect(wrongIn(board, [{ name: guild, box: press }])).toEqual([])
            expect(wrongIn(press, [{ name: `${guild} disc`, box: disc }])).toEqual([])
            expect(disc.width).toBeLessThanOrEqual(29)
        }
        await expectPressable(table, page.locator('[data-board-surface] [data-guild-lens]'))
    })
})

/** R-4.6.4 */
const smallGood = (table: ScenarioTable, guild: GuildId, world: string): Locator =>
    table.page
        .locator(
            `[data-board-surface] [data-guild="${guild}"] [data-world^="good:"][data-world*="${world}"]`
        )
        .first()

test.describe('goods between two boards drawn smaller than the map', () => {
    test.use({ viewport: Upright[0], ...Finger })

    test('R-4.6.4 a Merchant pull’s goods leave the small Farmer’s barn and land on the small Merchant’s shelves', async ({
        page
    }) => {
        await openFixture(page, 'guild-merchant-pull')
        const table = new ScenarioTable(page, true)
        await pick(table, 'merchant')
        await table.openOnGrown('pull')
        await table.grown(page.locator('[data-guild-grown]').first())
        await table.pressPair('good:iron', 'good:iron', 'good:wood')
        const wood = await middleOf(smallGood(table, 'farmer', ':wood:'))
        const shelves = await boxOf(smallBoard(table, 'merchant'))
        const barn = await boxOf(smallBoard(table, 'farmer'))
        const paths = await boardPathsOf(table, 'good', () =>
            table.press(page.locator('[data-played-done]'))
        )
        expect(paths).toHaveLength(3)
        for (const path of paths) {
            expect(within(path.at(0), barn)).toBe(true)
            expect(within(path.at(-1), shelves)).toBe(true)
        }
        expect(Math.min(...paths.map((path) => apart(path.at(0), wood)))).toBeLessThan(3)
    })
})

for (const viewport of Sideways) {
    test.describe(`one grown board at ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, ...Finger })

        for (const [guild, fixture, seats] of Trades) {
            test(`R-3.16 the ${guild}’s stands whole as tall as the view, clear of the played card, each lit thing pressed at its middle`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                const before = await mapPlace(table)
                await pick(table, guild)
                const { view, scale } = await mapPlace(table)
                expect(scale).toBeCloseTo(before.scale, 3)
                const board = await boxOf(grownBoard(table))
                expect(wrongIn(view, [{ name: guild, box: board }])).toEqual([])
                // A narrower table wraps its plate, so its view and the board are shorter.
                expect(board.width).toBeGreaterThanOrEqual(viewport.width >= 800 ? 180 : 165)
                expect(
                    Math.abs(board.x + board.width / 2 - view.x - view.width / 2)
                ).toBeLessThanOrEqual(1)
                await expect(starsOf(table)).toHaveCount(seats)
                const row = await boxOf(page.locator(ZoomRow))
                if (seats > 0) {
                    const stars = await boxOf(starsChip(table))
                    expect(footOf(stars)).toBeLessThanOrEqual(footOf(view) + 1)
                    expect(meets(stars, row)).toBe(false)
                }
                expect(meets(board, row)).toBe(false)
                const face = await boxOf(playedFace(table))
                expect(endOf(face)).toBeLessThanOrEqual(endOf(view))
                expect(endOf(face)).toBeGreaterThan(endOf(view) - 20)
                expect(meets(board, face)).toBe(false)
                for (const chip of await page
                    .locator('[data-pick-card]')
                    .locator('[data-played-forfeit], [data-played-done], .markers')
                    .all()) {
                    const box = await boxOf(chip)
                    expect(meets(board, box)).toBe(false)
                    expect(box.x).toBeGreaterThanOrEqual(face.x - 1)
                    expect(endOf(box)).toBeLessThanOrEqual(endOf(face) + 1)
                    expect(footOf(box)).toBeGreaterThan(view.y)
                }
                const forfeit = await boxOf(page.locator('[data-played-forfeit]'))
                expect(forfeit.y).toBeLessThan(footOf(face))
                expect(footOf(forfeit)).toBeGreaterThan(footOf(face))
                await expectPressable(
                    table,
                    grownBoard(table).locator('[data-trade-role="lit"], [data-guild-open]')
                )
                await expectPressable(table, page.locator('[data-played-forfeit]'))
            })
        }

        test('R-4.6.2 on the Merchant’s shelves no price stands over a good, lit or not, each right of its own', async ({
            page
        }) => {
            test.skip(!boardsPrinted(), NoPrint)
            await openFixture(page, 'guild-pick')
            const table = new ScenarioTable(page, true)
            await pick(table, 'merchant')
            const boxesOf = async (all: Locator) => Promise.all((await all.all()).map(boxOf))
            const goods = await boxesOf(
                grownBoard(table).locator('[data-guild-grown-surface] [data-motion^="good:"]')
            )
            expect(goods.length).toBeGreaterThan(5)
            const prices = grownBoard(table).locator('[data-trade-tab]')
            const tabs = await boxesOf(prices)
            expect(tabs.length).toBeGreaterThan(3)
            for (const tab of tabs) {
                expect(goods.filter((good) => meets(tab, good))).toEqual([])
            }
            const sides = await prices.evaluateAll((all) =>
                all.map((one) => one.getAttribute('data-trade-tab-side'))
            )
            expect(new Set(sides)).toEqual(new Set(['right']))
            const pieces = await grownBoard(table).locator('[data-trade-role="lit"]').all()
            for (const piece of pieces) {
                const own = await boxOf(piece)
                const tab = await boxOf(piece.locator('[data-trade-tab]'))
                expect(tab.x).toBeGreaterThanOrEqual(endOf(own) - 1)
            }
        })
    })
}

const Lines = [
    ['guild-pick', 'merchant'],
    ['guild-pick-west', 'merchant'],
    ['guild-noble-trade', 'noble'],
    ['guild-knight-trade', 'knight'],
    ['guild-monk-trade', 'monk'],
    ['guild-farmer-trade', undefined],
    ['guild-farmer-trade-push', 'farmer'],
    ['guild-farmer-push', 'farmer'],
    ['guild-feast', undefined]
] as const

for (const [fixture, guild] of Lines) {
    scenario(
        `R-3.16 Contract, Guild and Feast: no line names the guild in sight, in ${fixture}`,
        fixture,
        async (table) => {
            const stack = table.page.locator('[data-game-stack]')
            await table.playCard('Guild')
            await expect(table.flowLine()).toHaveCount(0)
            expect(await stack.innerText()).not.toContain('Guild:')
            if (guild) {
                await table.pressPick(`guild:${guild}`)
                await table.settled()
                await expect(table.flowLine()).toHaveCount(0)
                expect(await stack.innerText()).not.toContain('Guild:')
            }
        },
        ['desktop', 'phone', 'sideways']
    )
}

scenario(
    'R-4.6.3 the Farmer’s trade on the map is named to a screen reader alone',
    'guild-farmer-trade-push',
    async (table) => {
        await table.playCard('Guild')
        await table.pressPick('guild:farmer')
        await table.press(grownBoard(table).locator('[data-guild-open="trade"]'))
        await table.settled()
        await expect(table.spokenLine()).toContainText('Farmer')
        await expect(table.flowLine()).toHaveCount(0)
        await expect(table.page.locator('[data-tray-line]')).toHaveCount(0)
    },
    ['desktop', 'phone', 'sideways']
)
