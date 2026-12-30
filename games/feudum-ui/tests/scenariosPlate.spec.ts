import { expect, type Locator } from '@playwright/test'
import { assertExists } from '@tabletop/common'
import { ActionType, Goods, VesselTypes } from '@tabletop/feudum'
import { fanWidths, fanWithWrits } from '../src/lib/utils/handLayout.js'
import { boxOf } from './helpers.js'
import { ZoomRow } from './locators.js'
import { restScaleIn } from './mapPlace.js'
import { EveryWidth, expectPlateTargets, expectPressable } from './pressable.js'
import { openFixture, scenario, type ScenarioTable } from './scenarioTable.js'

const ViewGap = 14
const TableHeight = 841
const TableWidth = 2388

/** A phone's table has the band under it upright. */
async function holdOf(table: ScenarioTable): Promise<'upright' | 'sideways' | null> {
    if ((await table.page.locator('[data-zoom-row-band]').count()) === 0) {
        return null
    }
    const { width, height } = table.page.viewportSize() ?? { width: 0, height: 0 }
    return width > height ? 'sideways' : 'upright'
}

const plate = (table: ScenarioTable) => table.page.locator('[data-own-plate]')
const cell = (table: ScenarioTable, key: string) =>
    plate(table).locator(`[data-plate-cell="${key}"]`)
const view = (table: ScenarioTable) => table.page.locator('[data-board-view]')
const surface = (table: ScenarioTable) => table.page.locator('[data-board-surface]')

/**
 * `held`: the tiles and vessels a row with no room for each draws as one picture, whose count is
 * theirs together.
 */
function cellsOf(table: ScenarioTable): Promise<{ key: string; count: number }[]> {
    return plate(table)
        .locator('[data-plate-cell]')
        .evaluateAll((all) =>
            all.map((one) => ({
                key: one.getAttribute('data-plate-cell') ?? '',
                count: Number(one.getAttribute('data-plate-count'))
            }))
        )
}

async function cellsExpected(table: ScenarioTable): Promise<{ key: string; count: number }[]> {
    const cells = await cellsOfState(table)
    if ((await cell(table, 'held').count()) === 0) {
        return cells
    }
    const isHeld = ({ key }: { key: string }) => /^(tile|vessel):/.test(key)
    const held = cells.filter(isHeld)
    await expect(cell(table, 'held')).toHaveAttribute(
        'data-plate-holds',
        held.map(({ key }) => key).join(' ')
    )
    const count = held.reduce((sum, one) => sum + one.count, 0)
    return [...cells.filter((one) => !isHeld(one)), { key: 'held', count }]
}

function cellsOfState(table: ScenarioTable): Promise<{ key: string; count: number }[]> {
    return table.page.evaluate(
        ({ goods, vessels }) => {
            const state = window.feudumSession.gameState
            const seat = window.feudumSession.myPlayerId
            if (seat === undefined) {
                throw new Error('A seat is viewed')
            }
            const player = state.getPlayerState(seat)
            return [
                ...goods.map((good) => ({ key: `good:${good}`, count: player.goods[good] })),
                { key: 'shillings', count: player.shillings },
                { key: 'markers', count: player.influenceSupply },
                { key: 'discs', count: state.freeDiscs(seat) },
                ...player.regionTiles.map((tileId) => ({ key: `tile:${tileId}`, count: 1 })),
                ...vessels
                    .filter((vessel) => player.vessels[vessel] > 0)
                    .map((vessel) => ({ key: `vessel:${vessel}`, count: player.vessels[vessel] }))
            ]
        },
        { goods: Goods, vessels: VesselTypes }
    )
}

/** The board's view ends 14 px above. */
async function faceTop(table: ScenarioTable): Promise<number | undefined> {
    return table.page.evaluate(() => {
        const faces = [...document.querySelectorAll('[data-hand-row] button.face')]
            .map((face) => face.getBoundingClientRect())
            .filter(({ width, right, left }) => width > 0 && right > 0 && left < innerWidth)
        return faces.length > 0 ? Math.min(...faces.map(({ top }) => top)) : undefined
    })
}

async function fanRise(table: ScenarioTable): Promise<number> {
    const row = table.page.locator('[data-hand-row]')
    const cards = await row.locator('[data-hand-card]').count()
    const writs = await row.locator('[data-mat-writ]').count()
    if (writs === 0 || (await row.locator('[data-focus]').count()) > 0) {
        return 0
    }
    const { width } = await boxOf(table.page.locator('.hand-row'))
    const places = fanWithWrits(cards, writs, fanWidths(cards, writs, width))
    return Math.max(...places.slice(0, cards).map(({ y }) => -y))
}

async function userSentBy(
    table: ScenarioTable,
    press: () => Promise<void>
): Promise<{ readonly type: string; readonly [field: string]: unknown }[]> {
    const sent = () => table.page.evaluate(() => window.feudumFixture.host.actions)
    const before = (await sent()).length
    await press()
    await table.settled()
    return (await sent()).slice(before).filter(({ source }) => source === 'user')
}

async function expectCentredOverTable(table: ScenarioTable, shown: Locator): Promise<void> {
    const box = await boxOf(shown)
    const under = await boxOf(view(table))
    expect(Math.abs(box.x + box.width / 2 - (under.x + under.width / 2))).toBeLessThan(2)
    expect(box.y + box.height).toBeLessThanOrEqual(under.y + 0.5)
}

scenario(
    'Contract, The own plate: centred over the table, each cell and count from State, the own panel unchanged, no Key or Supply',
    'writs-mat',
    async (table) => {
        await table.boardAtRest()
        await expect(plate(table)).toBeVisible()
        await expectCentredOverTable(table, plate(table))
        expect(await cellsOf(table)).toEqual(await cellsExpected(table))
        const dimmed = await plate(table)
            .locator('[data-plate-dim]')
            .evaluateAll((all) => all.map((one) => one.getAttribute('data-plate-cell')))
        expect(dimmed).toEqual(
            (await cellsOf(table)).filter(({ count }) => count === 0).map(({ key }) => key)
        )
        const presses = plate(table).locator('button[data-plate-cell]')
        await expect(presses).toHaveCount((await cell(table, 'held').count()) > 0 ? 1 : 3)
        await expectPressable(table, presses)
        await expectPlateTargets(table, presses)
        await expect(
            table.page.locator('[data-symbol-key-toggle], [data-supply-toggle]')
        ).toHaveCount(0)
        const seat = await table.page.evaluate(() => window.feudumFixture.seat)
        const own = await table.seatPanel(seat)
        const lines = await own
            .locator('[data-seat-line]')
            .evaluateAll((all) => all.map((one) => one.getAttribute('data-seat-line')))
        expect(lines).toEqual(['cards', 'supply', 'holdings'])
        await expect(own.locator('[data-barrel]')).toHaveCount(1)
        await table.closeSeatPanel()
    },
    EveryWidth
)

scenario(
    "Contract, The board's view: from under the turn band to 14 px above the hand's faces, fitted to its height, a drag pans it",
    'writs-mat',
    async (table) => {
        await table.boardAtRest()
        const band = await boxOf(table.page.locator('[data-turn-controls]'))
        const shown = await boxOf(view(table))
        expect(Math.abs(shown.y - (band.y + band.height))).toBeLessThan(1)
        const top = await faceTop(table)
        const sideways = (table.page.viewportSize()?.height ?? 0) < 400
        if (top !== undefined && !sideways) {
            const nearer = await fanRise(table)
            expect(Math.abs(shown.y + shown.height - (top + nearer - ViewGap))).toBeLessThan(1.5)
        }
        // A phone held sideways stands at its one size, on the seat's own pawns.
        const board = await boxOf(surface(table))
        const scale = board.height / TableHeight
        expect(scale).toBeCloseTo(restScaleIn(shown.width, shown.height, await holdOf(table)), 2)
        expect(board.width / TableWidth).toBeCloseTo(scale, 2)
        if (sideways) {
            expect(board.x).toBeLessThanOrEqual(shown.x + 1)
            expect(board.x + board.width).toBeGreaterThanOrEqual(shown.x + shown.width - 1)
            const before = board.y
            await table.touchPan(0, -30)
            expect((await boxOf(surface(table))).y).toBeLessThan(before - 10)
        } else {
            expect(Math.abs(board.x + board.width / 2 - (shown.x + shown.width / 2))).toBeLessThan(
                2
            )
        }
        if (board.width > shown.width) {
            const before = board.x
            await (table.phone ? table.touchPan(-120, 0) : table.dragView(-120, 0))
            expect((await boxOf(surface(table))).x).toBeLessThan(before - 40)
        }
        const zoom = await boxOf(table.page.locator(ZoomRow))
        expect(zoom.x).toBeLessThanOrEqual(shown.x + 1)
        expect(zoom.y + zoom.height).toBeLessThanOrEqual(shown.y + shown.height + 0.5)
        await expectPressable(table, table.page.locator(`${ZoomRow} > button`))
    },
    EveryWidth
)

scenario(
    'Contract, The own plate: a tile then a good sends one SpendRegionTile; Undo gives the count back',
    'writs-mat',
    async (table) => {
        await table.boardAtRest()
        const tile = (await cellsOfState(table)).find(({ key }) => key.startsWith('tile:'))?.key
        assertExists(tile, 'The seat holds a tile')
        const food = await cellsOf(table).then(
            (cells) => cells.find(({ key }) => key === 'good:food')?.count
        )
        const staged = await userSentBy(table, () => table.pressOwn(tile))
        expect(staged).toEqual([])
        await expect(table.ownCell(tile)).toHaveAttribute('data-plate-picked', '')
        const sent = await userSentBy(table, () => table.press(table.plateGood('food')))
        expect(
            sent.map(({ type, tileId, good: spent }) => ({ type, tileId, good: spent }))
        ).toEqual([
            {
                type: ActionType.SpendRegionTile,
                tileId: tile.slice('tile:'.length),
                good: 'food'
            }
        ])
        await expect(cell(table, 'good:food')).toHaveAttribute(
            'data-plate-count',
            String((food ?? 0) + 1)
        )
        await expect(table.ownCell(tile)).toHaveCount(0)
        await table.press(table.undo())
        await table.settled()
        await expect(cell(table, 'good:food')).toHaveAttribute('data-plate-count', String(food))
        await expect(table.ownCell(tile)).toHaveCount(1)
    },
    EveryWidth
)

scenario(
    "Contract, The own plate: a watcher has none; another seat's panel is its row in the plate's order, no barrel",
    'writs-mat',
    async (table) => {
        const other = await table.page.evaluate(() =>
            window.feudumFixture.host.state.players
                .map(({ playerId }) => playerId)
                .find((id) => id !== window.feudumFixture.seat)
        )
        expect(other).toBeDefined()
        const panel = await table.seatPanel(other ?? '')
        const row = panel.locator('[data-seat-line="row"]')
        await expect(row).toHaveCount(1)
        await expect(panel.locator('[data-seat-line="supply"], [data-barrel]')).toHaveCount(0)
        const order = await row
            .locator(
                '[data-supply-good], [data-supply-shillings], [data-supply-markers], [data-supply-discs], [data-supply-tile], [data-supply-vessel], [data-writ-count]'
            )
            .evaluateAll((all) =>
                all.map((one) =>
                    one.hasAttribute('data-supply-good')
                        ? `good:${one.getAttribute('data-supply-good')}`
                        : (one
                              .getAttributeNames()
                              .find((name) => name.startsWith('data-supply-')) ?? 'writs')
                )
            )
        expect(order.slice(0, 8)).toEqual([
            'good:saltpeter',
            'good:sulfur',
            'good:iron',
            'good:wood',
            'good:food',
            'data-supply-shillings',
            'data-supply-markers',
            'data-supply-discs'
        ])
        expect(order.at(-1)).toBe('writs')
        await expect(row.locator('button, [data-enlarge]')).toHaveCount(0)
        await table.closeSeatPanel()

        await table.showSeat('spectator')
        await expect(plate(table)).toHaveCount(0)
    },
    ['desk', 'phone']
)

scenario(
    'R-1.4 a stored game reopens with the plate from State and the table fitted to the height',
    'writs-mat',
    async (table) => {
        await table.boardAtRest()
        const tile = (await cellsOfState(table)).find(({ key }) => key.startsWith('tile:'))?.key
        assertExists(tile, 'The seat holds a tile')
        await table.pressOwn(tile)
        await expect(table.ownCell(tile)).toHaveAttribute('data-plate-picked', '')
        await openFixture(table.page, 'writs-mat')
        await table.boardAtRest()
        expect(await cellsOf(table)).toEqual(await cellsExpected(table))
        await expect(table.page.locator('[data-plate-picked]')).toHaveCount(0)
        const board = await boxOf(surface(table))
        const shown = await boxOf(view(table))
        expect(board.height / TableHeight).toBeCloseTo(
            restScaleIn(shown.width, shown.height, await holdOf(table)),
            2
        )
    },
    EveryWidth
)
