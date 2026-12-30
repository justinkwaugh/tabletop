// @vitest-environment node
import type { BoundingBox } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import type { PhoneHold } from './phoneLayout.svelte.js'
import type { ReadRoom } from './readPlace.js'
import type { TrayPiece } from './spaceGlass.js'
import { fanPlaceOf, fanTilesOf, glassPlaceOf } from './spacePlace.js'
import { footOf, rightOf } from './boxes.js'

const room = (width: number, height: number, view: BoundingBox, hold?: PhoneHold): ReadRoom => ({
    page: { x: 0, y: 0, width, height },
    view,
    ...(hold ? { hold } : {})
})

const Rooms: Readonly<Record<string, ReadRoom>> = {
    desk: room(1440, 900, { x: 330, y: 66, width: 1110, height: 652 }),
    laptop: room(1280, 800, { x: 330, y: 66, width: 950, height: 552 }),
    tablet: room(1024, 768, { x: 330, y: 66, width: 694, height: 520 }),
    phone: room(375, 812, { x: 38, y: 146, width: 337, height: 420 }, 'upright'),
    upright: room(390, 844, { x: 38, y: 146, width: 352, height: 420 }, 'upright'),
    sideways: room(812, 375, { x: 336, y: 56, width: 476, height: 220 }, 'sideways'),
    narrow: room(667, 375, { x: 336, y: 56, width: 331, height: 220 }, 'sideways')
}

const pawns = (count: number): TrayPiece[] =>
    Array.from({ length: count }, () => ({
        kind: 'pawn',
        playerId: 'p1',
        n: 1,
        character: 'monk',
        drunk: false
    }))

/** Past its edges the map runs on under them. */
const placesIn = ({ view }: ReadRoom) =>
    [-20, 0, view.width / 2, view.width, view.width + 20].flatMap((x) =>
        [-20, 0, view.height / 2, view.height, view.height + 20].map((y) => ({
            x: view.x + x,
            y: view.y + y
        }))
    )

const within = (inner: BoundingBox, outer: BoundingBox) =>
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    rightOf(inner) <= rightOf(outer) &&
    footOf(inner) <= footOf(outer)

describe('where the glass stands', () => {
    it.each(Object.entries(Rooms))(
        'at %s it and its tray are whole in the page, clear of the plate over the map and of the seats',
        (_size, at) => {
            const open = { ...at.page, x: at.view.x, y: at.view.y, width: at.view.width }
            const reach = { ...open, height: at.page.height - at.view.y }
            for (const from of placesIn(at)) {
                for (const count of [0, 1, 3, 9, 20]) {
                    const { piece, tray } = glassPlaceOf(at, from, pawns(count))
                    expect(within(piece, reach)).toBe(true)
                    expect(tray !== undefined).toBe(count > 0)
                    if (tray) {
                        expect(within(tray.box, reach)).toBe(true)
                        expect(tray.box.x + tray.box.width / 2).toBeCloseTo(
                            piece.x + piece.width / 2
                        )
                    }
                }
            }
        }
    )

    it('is 400 px across on a desk, 316 upright and 230 sideways, on the space it shows', () => {
        const across = (size: string) => {
            const at = Rooms[size]
            const from = { x: at.view.x + at.view.width / 2, y: at.view.y + 210 }
            return glassPlaceOf(at, from, []).piece
        }
        expect(across('desk').width).toBe(400)
        expect(across('laptop').width).toBe(400)
        expect(across('phone').width).toBe(316)
        expect(across('sideways').width).toBe(230)
        const { view } = Rooms.desk
        expect(across('desk')).toMatchObject({ x: view.x + view.width / 2 - 200, y: view.y + 10 })
    })

    it('a tray of a few pieces is drawn full size, and of many is made to fit', () => {
        const at = Rooms.phone
        const from = { x: 200, y: 300 }
        const few = glassPlaceOf(at, from, pawns(4)).tray
        const many = glassPlaceOf(at, from, pawns(20)).tray
        expect(few?.size).toBe(40)
        expect(many?.size).toBeLessThan(40)
        expect(glassPlaceOf(Rooms.desk, from, pawns(4)).tray?.size).toBe(44)
    })
})

describe('a stack’s fan', () => {
    const slot = { x: 700, y: 690, width: 56 }

    it('R-4.3.1 lies lowest epoch first, tiles of one epoch over each other, each still seen', () => {
        const tiles = fanTilesOf(
            [
                { epoch: 1, count: 1 },
                { epoch: 2, count: 3 }
            ],
            100
        )
        expect(tiles.map(({ epoch }) => epoch)).toEqual([1, 2, 2, 2])
        expect(tiles.map(({ x }) => x)).toEqual([0, 114, 144, 174])
    })

    it.each(Object.entries(Rooms))(
        'at %s it stands whole in the page over its stack, its point at the stack’s middle',
        (_size, at) => {
            const reach = { ...at.page, x: at.view.x, y: at.view.y, width: at.view.width }
            for (const across of [0.1, 0.5, 0.9]) {
                const from = {
                    x: at.view.x + at.view.width * across,
                    y: footOf(at.view) - 30,
                    width: 40
                }
                const four = ([1, 2, 3, 4] as const).map((epoch) => ({ epoch, count: 1 }))
                const { piece, point } = fanPlaceOf(at, from, four)
                expect(within(piece, { ...reach, height: at.page.height - at.view.y })).toBe(true)
                expect(footOf(piece)).toBeLessThan(from.y - from.width / 2)
                expect(piece.x + point.x).toBeCloseTo(from.x)
                expect(point.under).toBe(true)
            }
        }
    )

    it('its tiles are 92 px on a desk and 74 on a phone, and it is as wide as they are', () => {
        const one = [{ epoch: 2, count: 1 }] as const
        expect(fanPlaceOf(Rooms.desk, slot, one).tile).toBe(92)
        expect(fanPlaceOf(Rooms.phone, slot, one).tile).toBe(74)
        expect(fanPlaceOf(Rooms.desk, slot, one).piece).toMatchObject({ width: 112, height: 112 })
    })

    it('four epochs are drawn smaller where a small phone’s view is too narrow for them', () => {
        const four = ([1, 2, 3, 4] as const).map((epoch) => ({ epoch, count: 1 }))
        expect(fanPlaceOf(Rooms.sideways, slot, four).tile).toBe(74)
        const { tile, piece } = fanPlaceOf(Rooms.narrow, slot, four)
        expect(tile).toBeLessThan(74)
        expect(piece.width).toBeCloseTo(Rooms.narrow.view.width - 12)
    })

    it('is whole in the page over a stack that is past the page’s foot', () => {
        const one = [{ epoch: 2, count: 1 }] as const
        const { page } = Rooms.sideways
        const { piece, point } = fanPlaceOf(Rooms.sideways, { ...slot, y: page.height + 80 }, one)
        expect(footOf(piece)).toBeLessThanOrEqual(footOf(page))
        expect(point.under).toBe(true)
    })

    it('under its stack where the view has no room over it', () => {
        const { piece, point } = fanPlaceOf(Rooms.desk, { ...slot, y: 120 }, [
            { epoch: 2, count: 1 }
        ])
        expect(piece.y).toBeGreaterThan(120 + 28)
        expect(point.under).toBe(false)
    })
})
