import type { Locator } from '@playwright/test'
import { assertExists, type BoundingBox } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import { boxOf, reach, Target } from './helpers.js'
import { ZoomRow } from './locators.js'
import { edgeGlow, edgePast, mapPlace } from './mapPlace.js'
import { expectPressable, meets } from './pressable.js'
import { openFixture, scenario, ScenarioTable } from './scenarioTable.js'

const Upright = [
    { width: 1440, height: 900 },
    { width: 1280, height: 800 },
    { width: 1024, height: 768 },
    { width: 375, height: 812 },
    { width: 390, height: 844 }
] as const
const Sideways = [
    { width: 812, height: 375 },
    { width: 667, height: 375 }
] as const

const Fixtures = [
    'writs-mat',
    'plate-most',
    'plate-held-by-two',
    'move-port-abandoned',
    'plate-tile-short',
    'plate-tiles-thirteen',
    'plate-tiles-nine',
    'plate-tiles-every'
] as const

/** Once the vessel has left it, the view takes the line's height. */
const LineGivenBack: Readonly<Record<number, readonly string[]>> = {
    1024: ['move-port-abandoned', 'plate-tile-short']
}

const Order = ['saltpeter', 'sulfur', 'barrel', 'iron', 'wood', 'food'] as const

const goods = (table: ScenarioTable) => table.page.locator('[data-own-plate] [data-plate-good]')
const goodsShown = (table: ScenarioTable) =>
    goods(table).evaluateAll((all) => all.map((one) => one.getAttribute('data-plate-good')))

async function heldOf(table: ScenarioTable) {
    const held = await table.page.evaluate(() => {
        const player = window.feudumFixture.host.state.players.find(
            ({ playerId }) => playerId === window.feudumFixture.seat
        )
        const vessel = (['ship', 'submersible', 'flying-machine'] as const).find(
            (kind) => (player?.vessels[kind] ?? 0) > 0
        )
        return { tile: player?.regionTiles.at(0), vessel }
    })
    return {
        tile: held.tile && `tile:${held.tile}`,
        vessel: held.vessel && `vessel:${held.vessel}`
    }
}

const isWholeIn = (box: BoundingBox, view: BoundingBox) =>
    box.x >= view.x - 1 &&
    box.y >= view.y - 1 &&
    box.x + box.width <= view.x + view.width + 1 &&
    box.y + box.height <= view.y + view.height + 1

async function sentBy(table: ScenarioTable, act: () => Promise<void>): Promise<string[]> {
    const actions = () =>
        table.page.evaluate(() =>
            window.feudumFixture.host.actions.map(({ type, source }) => ({ type, source }))
        )
    const before = (await actions()).length
    await act()
    return (await actions())
        .slice(before)
        .filter(({ source }) => source === 'user')
        .map(({ type }) => type)
}

const pawnsLit = (table: ScenarioTable) =>
    table.lit().and(table.page.locator('[data-pick^="pawn:"]'))

const ringOf = (pick: Locator) => pick.locator(':scope > rect').first()

const pawnsOnMap = ({ page }: ScenarioTable) =>
    page.locator('[data-board-surface] [data-motion^="pawn:p1:"]')

async function isPawnWhole(table: ScenarioTable): Promise<boolean> {
    const { view } = await mapPlace(table)
    const boxes = await Promise.all((await pawnsOnMap(table).all()).map((one) => boxOf(one)))
    return boxes.some((box) => isWholeIn(box, view))
}

/** A phone's view may rest with none of the seat's pawns in it. */
async function seeAPawn(table: ScenarioTable): Promise<void> {
    if (!(await isPawnWhole(table))) {
        await table.panTo(pawnsOnMap(table).first())
    }
}

async function expectGoodsClear(table: ScenarioTable): Promise<void> {
    const { page } = table
    const size = page.viewportSize()
    assertExists(size, 'The table has a size')
    await expectPressable(table, goods(table))
    const others: BoundingBox[] = [
        await boxOf(table.undo()),
        await boxOf(page.locator(ZoomRow).first())
    ]
    const box = page.locator('[data-plate-choices], [data-plate-goods-box]')
    const around = await boxOf(box)
    expect(others.some((other) => meets(around, other))).toBe(false)
    const { x, width } = await boxOf(page.locator('[data-table-header]'))
    expect(isWholeIn(around, { x, y: 0, width, height: size.height })).toBe(true)
    const presses = await goods(table).or(box.locator('button[data-plate-choice]')).all()
    const boxes = await Promise.all(presses.map((one) => boxOf(one)))
    for (const [at, box] of boxes.entries()) {
        expect([...others, ...boxes.slice(at + 1)].some((other) => meets(box, other))).toBe(false)
    }
    for (const press of presses) {
        const { across, down } = await reach(press)
        expect(Math.min(across, down)).toBeGreaterThanOrEqual(Target)
    }
}

for (const [hold, sizes, fixtures] of [
    ['upright', Upright, Fixtures],
    // The most that stand one by one in two rows, a vessel among them.
    ['held sideways', Sideways, [...Fixtures, 'plate-tiles-eleven']]
] as const) {
    test.describe(hold, () => {
        test.describe.configure({ mode: 'parallel' })

        for (const size of sizes) {
            const touch = size.width < 1100
            const onItsLine = LineGivenBack[size.width] ?? []
            for (const fixture of fixtures) {
                test.describe(`${size.width} x ${size.height}`, () => {
                    test.use({ viewport: size, hasTouch: touch, isMobile: touch })

                    test(`Contract, The own plate: ${fixture}, the map keeps its place and size while a tile or a vessel is used`, async ({
                        page
                    }) => {
                        await openFixture(page, fixture)
                        const table = new ScenarioTable(page, touch)
                        const { tile, vessel } = await heldOf(table)
                        expect(vessel === undefined).toBe(fixture === 'plate-tiles-thirteen')
                        await seeAPawn(table)
                        const rest = await mapPlace(table)
                        const expectAsAtRest = async (when: string) => {
                            const now = await mapPlace(table)
                            expect(now.view, `${when}: the view`).toEqual(rest.view)
                            expect(now.scale, `${when}: the size`).toBeCloseTo(rest.scale, 4)
                            expect(now.table.x, `${when}: the place`).toBeCloseTo(rest.table.x, 0)
                            expect(now.table.y, `${when}: the place`).toBeCloseTo(rest.table.y, 0)
                        }
                        await expect(
                            page.locator('[data-own-plate] [data-plate-picked]')
                        ).toHaveCount(0)
                        if (tile) {
                            await table.pressOwn(tile)
                            await expectAsAtRest('a tile pressed')
                            await expect(table.ownCell(tile)).toHaveAttribute(
                                'data-plate-picked',
                                ''
                            )
                            await expectGoodsClear(table)
                            await table.press(table.undo())
                            await expect(goods(table)).toHaveCount(0)
                            await expect(table.ownCell(tile)).not.toHaveAttribute(
                                'data-plate-picked',
                                ''
                            )
                        }
                        if (vessel) {
                            await table.pressOwn(vessel)
                            await expectAsAtRest('a vessel pressed')
                            await expect(goods(table)).toHaveCount(0)
                            await expect(table.ownCell(vessel)).toHaveAttribute(
                                'data-plate-picked',
                                ''
                            )
                            await table.press(table.undo())
                            await expect(table.lit()).toHaveCount(0)
                        }
                        if (tile) {
                            await table.pressOwn(tile)
                            await table.press(goods(table).last())
                            await expectAsAtRest('a tile spent')
                        }
                        if (vessel) {
                            await table.pressOwn(vessel)
                            const pawn = pawnsLit(table).first().locator('[role="button"]').first()
                            expect(await sentBy(table, () => table.press(pawn))).toEqual([
                                ActionType.PlaceVessel
                            ])
                            if (onItsLine.includes(fixture)) {
                                const now = await mapPlace(table)
                                const footOf = ({ y, height }: BoundingBox) => y + height
                                expect(now.view.height).toBeGreaterThan(rest.view.height)
                                expect(now.view.x).toBeCloseTo(rest.view.x, 1)
                                expect(now.view.width).toBeCloseTo(rest.view.width, 1)
                                expect(footOf(now.view)).toBeCloseTo(footOf(rest.view), 1)
                                expect(now.scale - now.rest).toBeCloseTo(rest.scale - rest.rest, 4)
                            } else {
                                await expectAsAtRest('a vessel placed')
                            }
                        }
                    })
                })
            }
        }
    })
}

scenario(
    'R-4.3.3 a tile’s goods in the plate’s order, their counts spoken alone; one press on a good sends one SpendRegionTile',
    'writs-mat',
    async (table) => {
        const { tile } = await heldOf(table)
        assertExists(tile, 'The seat holds a tile')
        await table.pressOwn(tile)
        expect(await goodsShown(table)).toEqual([...Order])
        const haversack = await table.page.evaluate(
            () => window.feudumFixture.host.state.supply.haversack
        )
        for (const good of ['saltpeter', 'sulfur', 'iron', 'wood', 'food'] as const) {
            await expect(table.plateGood(good)).toHaveAccessibleName(`${good} ${haversack[good]}`)
        }
        await expect(table.plateGood('barrel')).toHaveAccessibleName('Into the barrel')
        for (const good of await goods(table).all()) {
            expect(await good.innerText()).toBe('')
        }
        await expect(table.panel().locator('[data-rows="goods"]')).toHaveCount(0)
        expect(await sentBy(table, () => table.press(table.plateGood('iron')))).toEqual([
            ActionType.SpendRegionTile
        ])
        await expect(goods(table)).toHaveCount(0)
    },
    ['desk', 'phone']
)

scenario(
    'R-4.3.3, R-4.10-H1 a good the haversack has none of is not drawn, nor the barrel while it is full',
    'plate-tile-short',
    async (table) => {
        const { tile } = await heldOf(table)
        assertExists(tile, 'The seat holds a tile')
        await table.pressOwn(tile)
        expect(await goodsShown(table)).toEqual(['saltpeter', 'sulfur', 'wood', 'food'])
    },
    ['desk', 'phone']
)

scenario(
    'Contract, The own plate: a tile or a vessel pressed again, or an Undo, sends nothing and puts it away',
    'writs-mat',
    async (table) => {
        const { tile, vessel } = await heldOf(table)
        assertExists(tile, 'The seat holds a tile')
        assertExists(vessel, 'The seat holds a vessel')
        const again = {
            [tile]: () => table.press(table.ownCell(tile)),
            [vessel]: () => table.pressOwn(vessel)
        }
        for (const key of [tile, vessel]) {
            for (const away of [again[key], () => table.press(table.undo())]) {
                const sent = await sentBy(table, async () => {
                    await table.pressOwn(key)
                    await expect(table.ownCell(key)).toHaveAttribute('data-plate-picked', '')
                    await away()
                })
                expect(sent).toEqual([])
                await expect(table.ownCell(key)).not.toHaveAttribute('data-plate-picked', '')
                await expect(goods(table)).toHaveCount(0)
                await expect(table.lit()).toHaveCount(0)
            }
        }
    },
    ['desk', 'phone']
)

scenario(
    'R-4.2.2 a vessel lights the seat’s pawns and dims the rest, and the map does not move while one of them is whole in view; a pawn’s press sends one PlaceVessel',
    'move-port-abandoned',
    async (table) => {
        const pawn = table.page.locator('[data-board-surface] [data-motion^="pawn:p1:"]').first()
        await table.boardAtRest()
        await table.panTo(pawn)
        const before = await mapPlace(table)
        await table.pressOwn('vessel:ship')
        const now = await mapPlace(table)
        expect(now.scale).toBeCloseTo(before.scale, 4)
        expect(now.table.x).toBeCloseTo(before.table.x, 0)
        expect(now.table.y).toBeCloseTo(before.table.y, 0)
        await expect(pawnsLit(table)).not.toHaveCount(0)
        const target = pawnsLit(table).first().locator('[role="button"]').first()
        expect(await sentBy(table, () => table.press(target))).toEqual([ActionType.PlaceVessel])
        const after = await mapPlace(table)
        expect(after.scale - after.rest).toBeCloseTo(before.scale - before.rest, 4)
        // R-4.2-H4
        await expect(
            table.page.locator('[data-world="vessel:space.desert.1:submersible"]')
        ).toHaveCount(1)
    },
    ['desk', 'laptop', 'tablet', 'phone']
)

test.describe('a mouse in a window as narrow as a phone', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('R-4.2.2 the pointer over a vessel brightens the pawns it would place on, and off it they are as they were', async ({
        page
    }) => {
        await openFixture(page, 'plate-pawns-apart')
        const table = new ScenarioTable(page, false)
        await table.boardAtRest()
        const bright = page.locator('[data-board-surface] [data-bright]')
        const ship = page.locator(
            '[data-own-plate] :is([data-plate-cell="vessel:ship"], [data-plate-choice~="vessel:ship"])'
        )
        await ship.hover()
        await expect(bright).toHaveCount(2)
        await page.mouse.move(2, 840)
        await expect(bright).toHaveCount(0)
    })
})

const LeastSlideEdge = 24

scenario(
    'R-4.2.2 with no pawn of the seat’s in view, a vessel slides the map at its own size, only as far as shows the nearest; an edge glows for the other',
    'plate-pawns-apart',
    async (table) => {
        await table.boardAtRest()
        // Between the two, nearer the west one. A desk's view at rest is too wide to leave both
        // out.
        const between = table.page.locator(
            '[data-board-surface] [data-world="disc:space.desert.3"]'
        )
        await table.panTo(between)
        for (let press = 0; press < 4 && (await isPawnWhole(table)); press += 1) {
            await table.page.getByRole('button', { name: 'Zoom in' }).click()
            await table.boardAtRest()
            await table.panTo(between)
        }
        expect(await isPawnWhole(table), 'no pawn is whole in view').toBe(false)
        const before = await mapPlace(table)
        await table.pressOwn('vessel:ship')
        const now = await mapPlace(table)
        expect(now.scale).toBeCloseTo(before.scale, 4)
        const rings = await Promise.all(
            (await pawnsLit(table).all()).map((one) => boxOf(ringOf(one)))
        )
        expect(rings).toHaveLength(2)
        const [west, east] = rings.toSorted((one, other) => one.x - other.x)
        expect(isWholeIn(west, now.view)).toBe(true)
        expect(west.x - now.view.x).toBeLessThan(LeastSlideEdge)
        expect(edgePast(east, now.view)).toBe('right')
        await expect(edgeGlow(table, 'right')).toHaveCount(1)
        await expect(edgeGlow(table)).toHaveCount(1)
    },
    ['desk', 'laptop', 'tablet', 'phone', 'sideways']
)

scenario(
    'R-4.3.3 of many tiles held sideways, one spent takes one off its landscape’s number',
    'plate-tiles-every',
    async (table) => {
        const { tile } = await heldOf(table)
        assertExists(tile, 'The seat holds a tile')
        const cell = table.page.locator(`[data-plate-choice~="${tile}"]`)
        await table.press(table.ownCell(tile))
        const [first, ...others] = (await cell.getAttribute('data-plate-choice'))?.split(' ') ?? []
        expect(first).toBe(tile)
        await expect(cell.locator('.count')).toHaveText(String(others.length + 1))
        await expect(cell).toHaveAccessibleName(new RegExp(`${others.length + 1} held$`))
        await table.press(cell)
        expect(await sentBy(table, () => table.press(table.plateGood('food')))).toEqual([
            ActionType.SpendRegionTile
        ])
        await table.press(table.ownCell(others[0]))
        const rest = table.page.locator(`[data-plate-choice~="${others[0]}"]`)
        await expect(rest).toHaveAttribute('data-plate-choice', others.join(' '))
        await expect(rest.locator('.count')).toHaveText(String(others.length))
    },
    ['sideways']
)

async function expectBoxInTable(table: ScenarioTable): Promise<void> {
    await table.boardAtRest()
    await expect(table.headerWaiting()).toBeVisible()
    await table.press(table.page.locator('[data-plate-cell="held"]'))
    const box = await boxOf(table.page.locator('[data-plate-choices]'))
    const column = await boxOf(table.page.locator('[data-table-header]'))
    const plate = await boxOf(table.page.locator('[data-own-plate]'))
    expect(plate.x + plate.width / 2).toBeGreaterThan(column.x + column.width / 2 + 8)
    expect(box.x).toBeGreaterThanOrEqual(column.x)
    expect(box.x + box.width).toBeLessThanOrEqual(column.x + column.width)
}

scenario(
    'Contract, Watching: with the hand set and the plate at the band’s right end, the open box is whole in the table',
    'hands-tiles',
    async (table) => {
        await table.another('p1', {
            type: ActionType.FinaliseHand,
            revealsInfo: true,
            cards: ['tax', 'guild', 'harvest', 'migrate']
        })
        await expectBoxInTable(table)
    },
    ['sideways']
)

scenario(
    'R-4.12.3 Contract, Watching: with the serfs asked at a dawn and the plate at the band’s right end, the open box is whole in the table',
    'dawn-serfs-vessels',
    expectBoxInTable,
    ['sideways']
)

scenario(
    'docs/hidden-information.md: until it is sent, another seat sees no ring, no goods and no lit pawn',
    'plate-held-by-two',
    async (table) => {
        const { tile, vessel } = await heldOf(table)
        assertExists(tile, 'The seat holds a tile')
        assertExists(vessel, 'The seat holds a vessel')
        for (const key of [tile, vessel]) {
            await table.pressOwn(key)
            for (const watcher of ['p2', 'spectator']) {
                await table.showSeat(watcher)
                await expect(table.page.locator('[data-plate-picked]')).toHaveCount(0)
                await expect(goods(table)).toHaveCount(0)
                await expect(table.lit()).toHaveCount(0)
            }
            await table.showSeat('p1')
            await table.press(table.undo())
            await expect(table.page.locator('[data-plate-picked]')).toHaveCount(0)
        }
    },
    ['desk', 'phone']
)
