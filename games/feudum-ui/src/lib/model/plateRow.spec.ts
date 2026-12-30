import { giveTile, giveVessel } from '@tabletop/feudum/testing'
import { type HydratedFeudumGameState, VesselTypes } from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { seatedAtCards, type SeatTable } from '$lib/testing/followUpTable.js'
import { plateCellsOf, type PlateCell } from './ownPlate.js'
import {
    boxPiecesOf,
    heldKeysOf,
    leastPlateWidth,
    payPiecesOf,
    plateRowOf,
    type HeldCell,
    type PlateRow
} from './plateRow.js'
import { tilePaysOf } from './tileCover.js'
import { tileName } from './tileName.js'

let table: SeatTable | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    table?.host.close()
    table = undefined
    vi.restoreAllMocks()
})

async function cellsWith(arrange: (state: HydratedFeudumGameState, seat: string) => void) {
    let seat = ''
    table = await seatedAtCards(['tax', 'move', 'guild'], (state, seats) => {
        seat = seats.seat
        arrange(state, seat)
    })
    return plateCellsOf(table.session.gameState, seat)
}

const holding = (tiles: number, vessels: number) =>
    cellsWith((state, seat) => {
        for (let more = 0; more < tiles; more += 1) {
            giveTile(state, seat)
        }
        for (const vessel of VesselTypes.slice(0, vessels)) {
            giveVessel(state, seat, vessel)
        }
    })

const kinds = ({ items }: Pick<PlateRow, 'items'>) => items.map(({ kind }) => kind)

describe('the own plate in one row (contract: The own plate)', () => {
    it('R-4.6.3 a staged count that gains a digit has its room in the row', async () => {
        const cells = await holding(0, 0)
        const staged = cells.map((cell) =>
            cell.kind === 'markers' ? { ...cell, shown: '10', stagedAs: '10' } : cell
        )
        for (const phone of [false, true]) {
            const width = (row: readonly PlateCell[]) => plateRowOf(row, phone, Infinity).width
            expect(width(staged)).toBeGreaterThan(width(cells))
        }
    })

    it('a desk’s row stands open while it has the room, closes up where it has not, and only then draws its tiles and vessels as one picture', async () => {
        const cells = await holding(3, 2)
        const open = plateRowOf(cells, false, Infinity)
        expect(open.items).toEqual(cells)
        expect(plateRowOf(cells, false, open.width)).toEqual(open)

        const close = plateRowOf(cells, false, open.width - 1)
        expect(close.items).toEqual(cells)
        expect(close.sizes.gap).toBe(open.sizes.gap)
        expect(close.width).toBeLessThan(open.width)
        expect(plateRowOf(cells, false, close.width)).toEqual(close)

        const grouped = plateRowOf(cells, false, close.width - 1)
        expect(kinds(grouped)).toEqual([...kinds({ items: cells.slice(0, 8) }), 'held'])
        expect(grouped.sizes).toEqual(open.sizes)
        const least = leastPlateWidth(cells, false)
        expect(plateRowOf(cells, false, least).sizes).toEqual(close.sizes)
        expect(plateRowOf(cells, false, least).width).toBe(least)
    })

    it('a table too narrow for that draws the row slim: every count at two digits stands whole in a small tablet’s 392 px', async () => {
        const cells = (await holding(3, 2)).map((cell) =>
            cell.kind === 'good' || cell.kind === 'shillings' || cell.kind === 'markers'
                ? { ...cell, count: 24, shown: '24', stands: '24' }
                : cell
        )
        const usual = plateRowOf(cells, false, leastPlateWidth(cells, false))
        expect(usual.width).toBeGreaterThan(392)
        const slim = plateRowOf(cells, false, 392)
        expect(kinds(slim).at(-1)).toBe('held')
        expect(slim.width).toBeLessThanOrEqual(392)
        expect(slim.sizes.picture).toBeLessThan(usual.sizes.picture)
        expect(slim.sizes.cell).toBeGreaterThanOrEqual(32)
    })

    it('slim, a tile stands on its own where the row has the room', async () => {
        const cells = await holding(1, 0)
        expect(leastPlateWidth(cells, false)).toBeGreaterThan(392)
        expect(plateRowOf(cells, false, 392).items).toEqual(cells)
    })

    it('R-4.3.1 a tile on its way makes no picture smaller', async () => {
        const held = await holding(1, 0)
        const joined = held.map((cell, index) =>
            index === held.length - 1 ? { ...cell, joins: 'coming' as const } : cell
        )
        const stands = held.slice(0, -1)
        const room = leastPlateWidth(stands, false)
        expect(room).toBeLessThan(leastPlateWidth(held, false))
        expect(plateRowOf(joined, false, room, stands).sizes).toEqual(
            plateRowOf(stands, false, room).sizes
        )
    })

    it('R-4.6.3 a staged count that gains a digit makes no picture smaller, and a slim row has its room', async () => {
        const held = await holding(1, 0)
        const staged = held.map((cell) =>
            cell.key === 'good:iron' ? { ...cell, shown: '10', stagedAs: '10' } : cell
        )
        const room = leastPlateWidth(held, false)
        expect(plateRowOf(staged, false, room, held).sizes).toEqual(
            plateRowOf(held, false, room).sizes
        )
        const slim = plateRowOf(staged, false, 392)
        expect(slim.sizes).toEqual(plateRowOf(held, false, 392).sizes)
        expect(slim.width).toBeLessThanOrEqual(392)
    })

    it('an open row’s pictures stand 60 px apart past one digit, and 66 past two', async () => {
        const cells = await holding(0, 0)
        const widthOf = (shown: string) =>
            plateRowOf(
                cells.map((cell) => ({ ...cell, shown, stands: shown })),
                false,
                Infinity
            ).width
        const step = (shown: string) => (widthOf(shown) - 24 + 8) / cells.length
        expect(step('7')).toBe(60)
        expect(step('12')).toBe(66)
    })

    it('the one picture counts every tile and vessel, names each, and holds each to be pressed', async () => {
        const cells = await holding(3, 2)
        const held = plateRowOf(cells, true, Infinity).items.at(-1)
        expect(held).toMatchObject({
            kind: 'held',
            count: 5,
            shown: '5',
            label: 'Your tiles and vessels: 3 tiles, 1 ship, 1 submersible'
        })
        const pieces = held?.kind === 'held' ? held.pieces : []
        expect(pieces).toEqual(cells.slice(8))
        expect(heldKeysOf(pieces)).toBe(
            cells
                .slice(8)
                .map(({ key }) => key)
                .join(' ')
        )
    })

    it('a phone draws two at most by themselves, whose presses reach 44 px away from each other', async () => {
        const two = await holding(1, 1)
        expect(plateRowOf(two, true, Infinity).items).toEqual(two)
        table?.host.close()
        const three = await holding(2, 1)
        expect(kinds(plateRowOf(three, true, Infinity)).at(-1)).toBe('held')
    })

    it('one tile alone is never drawn as a group, whatever the room', async () => {
        const cells = await holding(1, 0)
        expect(plateRowOf(cells, true, 0).items).toEqual(cells)
        expect(leastPlateWidth(cells, true)).toBe(plateRowOf(cells, true, Infinity).width)
    })

    it('the row keeps the room of the number the State holds, so a landing piece never closes it up', async () => {
        const cells = await holding(1, 1)
        const landing = cells.map((cell) =>
            cell.key === 'shillings' ? { ...cell, count: 100, shown: '100' } : cell
        )
        expect(plateRowOf(landing, true, Infinity).width).toBe(
            plateRowOf(cells, true, Infinity).width
        )
    })

    it('R-4.3.1 a tile on its way has its room, and is counted in the one picture once it lands', async () => {
        const state = await holding(2, 0)
        const joining = (joins: 'coming' | 'landed') =>
            state.map((cell, index) => (index === state.length - 1 ? { ...cell, joins } : cell))
        const narrow = plateRowOf(joining('coming'), false, 0)
        expect(narrow.items.at(-1)).toMatchObject({ kind: 'held', count: 1, shown: '1' })
        const landed = plateRowOf(joining('landed'), false, 0)
        expect(landed.items.at(-1)).toMatchObject({ kind: 'held', count: 2, shown: '2' })
        expect(landed.width).toBe(narrow.width)
        const open = plateRowOf(joining('coming'), false, Infinity)
        expect(open.width).toBe(plateRowOf(state, false, Infinity).width)
    })
})

/** R-4.4-H1 A cost short of one food. */
const foodOwed = { needs: ['food'], cover: [], stage: () => undefined } as const

describe('the plate’s open box (contract: The own plate)', () => {
    const heldIn = (cells: Awaited<ReturnType<typeof cellsWith>>) =>
        cells.filter((cell): cell is HeldCell => cell.kind === 'tile' || cell.kind === 'vessel')
    const keysOf = (pieces: readonly { key: string }[]) => pieces.map(({ key }) => key)
    const choosing = (cell: HeldCell, picked = false) => ({
        ...cell,
        choice: { label: `Spend ${cell.key}`, picked, press: () => undefined }
    })

    it.each([
        [12, 0],
        [11, 1],
        [9, 2],
        [8, 3]
    ])(
        'held sideways %i tiles and %i vessels stand one by one in two rows',
        async (tiles, kinds) => {
            const held = heldIn(await holding(tiles, kinds))
            expect(keysOf(boxPiecesOf(held, true))).toEqual(keysOf(held))
        }
    )

    it.each([
        [13, 0],
        [12, 1],
        [10, 2],
        [9, 3],
        [24, 3]
    ])(
        'R-4.3.4 held sideways %i tiles and %i vessels would need a third row: the tiles stand by landscape, each with its number, then the vessels',
        async (tiles, kinds) => {
            const held = heldIn(await holding(tiles, kinds))
            const box = boxPiecesOf(held, true)
            expect(box.length).toBeLessThanOrEqual(4 + kinds)
            const landscapes = box.filter(({ kind }) => kind === 'tile')
            expect(landscapes.reduce((sum, { count }) => sum + count, 0)).toBe(tiles)
            expect(landscapes.every(({ count, shown }) => shown === String(count))).toBe(true)
            expect(box.flatMap(({ holds }) => keysOf(holds)).toSorted()).toEqual(
                keysOf(held).toSorted()
            )
            for (const { holds } of landscapes) {
                const kindsHeld = holds.map((one) => one.kind === 'tile' && one.art.landscape)
                expect(new Set(kindsHeld).size).toBe(1)
            }
            expect(keysOf(box.slice(landscapes.length))).toEqual(keysOf(held.slice(tiles)))
        }
    )

    it('everywhere else each tile stands by itself, however many', async () => {
        const held = heldIn(await holding(24, 3))
        expect(keysOf(boxPiecesOf(held, false))).toEqual(keysOf(held))
    })

    it('R-4.3.3 a landscape’s press is its first tile’s, or the staged one’s, and its name says the number', async () => {
        const held = heldIn(await holding(24, 3))
        const orchards = held.filter(
            (one) => one.kind === 'tile' && one.art.landscape === 'orchard'
        )
        expect(orchards).toHaveLength(6)
        const [orchard] = boxPiecesOf(
            held.map((cell) => choosing(cell)),
            true
        )
        expect(orchard).toMatchObject({
            key: orchards[0].key,
            label: '6 orchard tiles',
            choice: { label: 'Spend orchard tile, 6 held', picked: false }
        })
        const [staged] = boxPiecesOf(
            held.map((cell) => choosing(cell, cell.key === orchards[2].key)),
            true
        )
        expect(staged).toMatchObject({ key: orchards[2].key, choice: { picked: true } })
    })

    it('a tile whose landscape is not known stands by itself after the landscapes', async () => {
        const held = heldIn(await holding(13, 0))
        const [first, ...others] = held
        const blank =
            first.kind === 'tile'
                ? { ...first, art: { ...first.art, landscape: undefined } }
                : first
        const box = boxPiecesOf([blank, ...others], true)
        expect(box.at(-1)).toMatchObject({ key: first.key, shown: '', holds: [blank] })
        expect(box.flatMap(({ holds }) => holds)).toHaveLength(13)
    })

    it('R-4.3.1 a tile on its way is not in its landscape’s number', async () => {
        const held = heldIn(await holding(24, 0))
        const [orchard] = boxPiecesOf(held, true)
        const [coming] = orchard.holds
        const joining = held.map((cell) =>
            cell.key === coming.key ? { ...cell, joins: 'coming' as const } : cell
        )
        expect(boxPiecesOf(joining, true)[0].shown).toBe('5')
    })

    it('R-4.4-H1 a phone’s press for the tiles of one landscape names it with its number, a tile alone by its own name', async () => {
        const paying = async (tiles: number) =>
            (await holding(tiles, 0)).map((cell) => {
                const pays = cell.kind === 'tile' ? tilePaysOf(foodOwed, cell.tileId) : undefined
                return pays ? { ...cell, pays } : cell
            })
        const box = payPiecesOf(await paying(24), 3)
        expect(box[0]).toMatchObject({
            held: 6,
            pays: { label: 'orchard tile pays 1 food, 6 held' }
        })
        expect(box).toHaveLength(4)
        const [alone] = payPiecesOf(await paying(2), 3)
        expect(alone.pays.label).toBe(`${tileName(alone.tileId)} tile pays 1 food`)
    })
})
