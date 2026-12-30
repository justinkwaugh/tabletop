import type { BoundingBox, Point } from '@tabletop/common'
import { Charters, type Kingdom, type KingdomCharter } from '@tabletop/feudum'
import { describe, expect, it } from 'vitest'
import { RoundRingEdge, RoundRingReach, SpaceCentres, TableArea } from '$lib/utils/boardGeometry.js'
import { CornerRowBand, CornerRowHeight, CornerRowWidth } from './viewEdges.js'
import { zoomRowBandOf } from './restScale.js'
import {
    charterPlaceOf,
    ladderWidthOf,
    type CharterPlace,
    type CharterRoom
} from './charterPlace.js'
import { HeldScale } from './heldMap.js'
import type { PhoneHold } from './phoneLayout.svelte.js'
import { ArrowPair, ReadArrow } from './readPlace.js'

const box = (x: number, y: number, width: number, height: number): BoundingBox => ({
    x,
    y,
    width,
    height
})

const Kingdoms = Charters.filter((charter) => charter.kind === 'kingdom')

const ladderTall = (room: CharterRoom, { vpByLocationsRuled }: KingdomCharter) =>
    (ladderWidthOf(room) === 200 ? 115 : 145) + 29 * vpByLocationsRuled.length

/** In board units. */
const bandOf = (hold: PhoneHold | undefined, scale: number) =>
    hold === 'sideways' ? CornerRowBand / scale : hold ? zoomRowBandOf(hold) : 0

function roomOf(
    page: BoundingBox,
    view: BoundingBox,
    scale: number,
    {
        hold,
        strip = 0,
        still = false,
        shaded = hold === 'sideways'
    }: { hold?: PhoneHold; strip?: number; still?: boolean; shaded?: boolean } = {}
): CharterRoom {
    const least = { x: TableArea.x, y: TableArea.y }
    const most = {
        x: TableArea.x + Math.max(0, TableArea.width - view.width / scale),
        y: TableArea.y + Math.max(0, TableArea.height + bandOf(hold, scale) - view.height / scale)
    }
    const from = { x: (least.x + most.x) / 2, y: least.y }
    return {
        page,
        view,
        ...(hold ? { hold } : {}),
        map: {
            scale,
            from,
            ...(still ? { least: from, most: from } : { least, most }),
            zoomRow: { width: CornerRowWidth, height: CornerRowHeight },
            strip,
            shaded
        }
    }
}

const fitted = (view: BoundingBox) => view.height / TableArea.height
const Desk = box(336, 84, 1096, 653)
const Laptop = box(336, 84, 936, 553)
const Tablet = box(336, 126, 680, 328)
const Upright = box(37.5, 145, 329.5, 488)
const Larger = box(39, 145, 343, 517)
const Sideways = box(336, 56, 468, 210)
const Narrow = box(336, 85, 323, 181)
const WholeScreen = box(8, 56, 796, 311)

const Rooms = {
    '1440x900': roomOf(box(0, 0, 1440, 900), Desk, fitted(Desk)),
    '1280x800': roomOf(box(0, 0, 1280, 800), Laptop, fitted(Laptop)),
    '1024x768': roomOf(box(0, 0, 1024, 768), Tablet, fitted(Tablet)),
    '375x812': roomOf(box(0, 0, 375, 812), Upright, HeldScale, { hold: 'upright' }),
    '390x844': roomOf(box(0, 0, 390, 844), Larger, 517 / 969, { hold: 'upright' }),
    '812x375': roomOf(box(0, 0, 812, 375), Sideways, HeldScale, { hold: 'sideways' }),
    '667x375': roomOf(box(0, 0, 667, 375), Narrow, HeldScale, { hold: 'sideways' }),
    '812x375 in full screen': roomOf(box(0, 0, 812, 375), WholeScreen, HeldScale, {
        hold: 'sideways',
        shaded: false
    })
} as const satisfies Record<string, CharterRoom>
type Size = keyof typeof Rooms
const Sizes: readonly [string, CharterRoom][] = Object.entries(Rooms)

const Shown: Readonly<Record<Size, Readonly<Record<Kingdom, number>>>> = {
    '1440x900': { central: 8, southern: 9, western: 7, northern: 6, isolated: 3, eastern: 7 },
    '1280x800': { central: 7, southern: 7, western: 7, northern: 6, isolated: 3, eastern: 7 },
    '1024x768': { central: 8, southern: 8, western: 7, northern: 6, isolated: 3, eastern: 7 },
    '375x812': { central: 5, southern: 4, western: 6, northern: 4, isolated: 2, eastern: 6 },
    '390x844': { central: 5, southern: 4, western: 6, northern: 4, isolated: 2, eastern: 6 },
    '812x375': { central: 5, southern: 6, western: 5, northern: 4, isolated: 2, eastern: 6 },
    '667x375': { central: 3, southern: 3, western: 4, northern: 3, isolated: 2, eastern: 4 },
    '812x375 in full screen': {
        central: 7,
        southern: 7,
        western: 7,
        northern: 4,
        isolated: 3,
        eastern: 7
    }
}

const right = ({ x, width }: BoundingBox) => x + width
const foot = ({ y, height }: BoundingBox) => y + height
const within = (inner: BoundingBox, outer: BoundingBox) =>
    inner.x >= outer.x - 0.01 &&
    inner.y >= outer.y - 0.01 &&
    right(inner) <= right(outer) + 0.01 &&
    foot(inner) <= foot(outer) + 0.01
const apart = (a: BoundingBox, b: BoundingBox) =>
    right(a) <= b.x + 0.01 ||
    right(b) <= a.x + 0.01 ||
    foot(a) <= b.y + 0.01 ||
    foot(b) <= a.y + 0.01

const partsOf = (place: CharterPlace, ladder: number): BoundingBox[] => [
    place.piece,
    { ...place.ladder, height: ladder },
    ...(place.arrows ? [{ ...place.arrows[0], width: ArrowPair, height: ReadArrow }] : [])
]

function ringOn(
    { view, map: { scale } }: CharterRoom,
    corner: Point,
    at: Point,
    reach: number = RoundRingReach
): BoundingBox {
    const across = 2 * reach * scale
    return {
        x: view.x + (at.x - reach - corner.x) * scale,
        y: view.y + (at.y - reach - corner.y) * scale,
        width: across,
        height: across
    }
}

const placed = (room: CharterRoom, charter: KingdomCharter, steps = true) =>
    charterPlaceOf(room, { spaces: charter.spaces, ladder: ladderTall(room, charter), steps })

const shownOf = (room: CharterRoom, charter: KingdomCharter, place: CharterPlace) =>
    ringsShown(room, charter, place).length

function ringsShown(
    room: CharterRoom,
    charter: KingdomCharter,
    place: CharterPlace,
    reach?: number
): readonly BoundingBox[] {
    const { view, map } = room
    const covers = [
        ...partsOf(place, ladderTall(room, charter)),
        box(view.x, foot(view) - map.zoomRow.height, map.zoomRow.width, map.zoomRow.height),
        ...(map.strip > 0 ? [box(view.x, foot(view) - map.strip, view.width, map.strip)] : [])
    ]
    return charter.spaces
        .map((space) => ringOn(room, place.corner, SpaceCentres[space], reach))
        .filter((ring) => within(ring, view) && covers.every((cover) => apart(ring, cover)))
}

/** The shade is 34 px deep at the sides, 24 at the head and foot. */
function outOfShade(
    room: CharterRoom,
    charter: KingdomCharter,
    place: CharterPlace,
    reach?: number
): number {
    const { view, map } = room
    const { x, y } = place.corner
    const width = view.width / map.scale
    const height = view.height / map.scale
    const left = x - TableArea.x > 8 ? 34 : 0
    const top = y - TableArea.y > 8 ? 24 : 0
    const over = TableArea.x + TableArea.width - (x + width) > 8 ? 34 : 0
    const under = TableArea.y + TableArea.height - (y + height) > 8 ? 24 : 0
    const lit = box(
        view.x + left,
        view.y + top,
        view.width - left - over,
        view.height - top - under
    )
    return ringsShown(room, charter, place, reach).filter((ring) => within(ring, lit)).length
}

describe('where a kingdom’s charter is read (contract: Card preview)', () => {
    it.each(Object.entries(Shown))(
        'at %s this many of each charter’s spaces show whole',
        (size, shown) => {
            const [, room] = Sizes.find(([name]) => name === size) ?? []
            expect(room).toBeDefined()
            const seen = Kingdoms.map((charter) => [
                charter.kingdom,
                room && shownOf(room, charter, placed(room, charter))
            ])
            expect(Object.fromEntries(seen)).toEqual(shown)
        }
    )

    it.each(Sizes)(
        'at %s the charter, its ladder and its arrows stand whole on the page, none over another',
        (_size, room) => {
            for (const charter of Kingdoms) {
                for (const steps of [true, false]) {
                    const place = placed(room, charter, steps)
                    const parts = partsOf(place, ladderTall(room, charter))
                    expect(parts).toHaveLength(steps ? 3 : 2)
                    for (const [at, part] of parts.entries()) {
                        expect(within(part, room.page)).toBe(true)
                        expect(parts.slice(at + 1).every((other) => apart(part, other))).toBe(true)
                    }
                    expect(place.piece.height / place.piece.width).toBeCloseTo(380 / 250)
                }
            }
        }
    )

    it('each of them with its dark edge, but where so fewer would show', () => {
        const cut = Sizes.flatMap(([size, room]) =>
            Kingdoms.flatMap((charter) => {
                const place = placed(room, charter)
                const whole = ringsShown(room, charter, place, RoundRingEdge).length
                return whole < shownOf(room, charter, place) ? [`${size} ${charter.kingdom}`] : []
            })
        )
        expect(cut).toEqual(['375x812 central', '812x375 in full screen southern'])
    })

    it.each(Sizes)('at %s the map stays on its board', (_size, room) => {
        const { least, most } = room.map
        for (const charter of Kingdoms) {
            const { corner } = placed(room, charter)
            expect(corner.x).toBeGreaterThanOrEqual(least.x)
            expect(corner.x).toBeLessThanOrEqual(most.x)
            expect(corner.y).toBeGreaterThanOrEqual(least.y)
            expect(corner.y).toBeLessThanOrEqual(most.y)
        }
    })

    it('a desk’s charter is 470 px tall, and shorter only where that shows more, never under 400', () => {
        const tall = (room: CharterRoom, kingdom: Kingdom) =>
            Kingdoms.filter((charter) => charter.kingdom === kingdom).map(
                (charter) => placed(room, charter).piece.height
            )
        for (const kingdom of ['central', 'western', 'northern', 'isolated', 'eastern'] as const) {
            expect(tall(Rooms['1440x900'], kingdom)).toEqual([470])
        }
        for (const height of tall(Rooms['1440x900'], 'southern')) {
            expect(height).toBeLessThan(470)
            expect(height).toBeGreaterThanOrEqual(400)
        }
    })

    it('held sideways it stands over the seats’ list, off the map; in full screen at a side of it', () => {
        for (const size of ['812x375', '667x375'] as const) {
            const room = Rooms[size]
            for (const charter of Kingdoms) {
                expect(right(placed(room, charter).piece)).toBeLessThanOrEqual(room.view.x)
            }
        }
        const full = Rooms['812x375 in full screen']
        for (const charter of Kingdoms) {
            const { piece } = placed(full, charter)
            expect(Math.min(piece.x - full.view.x, right(full.view) - right(piece))).toBeCloseTo(8)
        }
    })

    it('held sideways, of as many, the most stand out of the shade at the view’s edges', () => {
        const clear = Kingdoms.map((charter) => {
            const room = Rooms['812x375']
            return [charter.kingdom, outOfShade(room, charter, placed(room, charter))]
        })
        expect(Object.fromEntries(clear)).toEqual({
            central: 5,
            southern: 4,
            western: 4,
            northern: 4,
            isolated: 2,
            eastern: 4
        })
    })

    it('no slide that shows as many, as clear of the shade, is shorter', () => {
        const step = 9
        const better: string[] = []
        for (const [size, room] of Sizes) {
            const { from, least, most } = room.map
            const far = ({ x, y }: Point) => Math.hypot(x - from.x, y - from.y)
            for (const charter of Kingdoms) {
                const place = placed(room, charter)
                const shown = shownOf(room, charter, place)
                const edged = ringsShown(room, charter, place, RoundRingEdge).length === shown
                const reach = edged ? RoundRingEdge : RoundRingReach
                const { shaded } = room.map
                const clear = shaded ? outOfShade(room, charter, place, reach) : 0
                for (let x = least.x; x <= most.x; x += step) {
                    for (let y = least.y; y <= most.y; y += step) {
                        const other = { ...place, corner: { x, y } }
                        if (shownOf(room, charter, other) > shown) {
                            better.push(`${size} ${charter.kingdom} shows more`)
                        }
                        if (ringsShown(room, charter, other, reach).length < shown) {
                            continue
                        }
                        const out = shaded ? outOfShade(room, charter, other, reach) : 0
                        if (out > clear) {
                            better.push(`${size} ${charter.kingdom} stands clearer`)
                        } else if (out === clear && far({ x, y }) < far(place.corner) - 0.01) {
                            better.push(`${size} ${charter.kingdom} slides less`)
                        }
                    }
                }
            }
        }
        expect(better).toEqual([])
    })

    it('a map that holds still slides nowhere, and the charter stands where it hides fewer', () => {
        const still = roomOf(box(0, 0, 1440, 900), Desk, fitted(Desk), { still: true })
        for (const charter of Kingdoms) {
            const place = placed(still, charter)
            expect(place.corner).toEqual(still.map.from)
            const other = { ...place, ...mirrored(place, still, ladderTall(still, charter)) }
            expect(shownOf(still, charter, place)).toBeGreaterThanOrEqual(
                shownOf(still, charter, other)
            )
        }
    })

    it('a hand over the view’s foot counts as cover', () => {
        const page = box(0, 0, 812, 375)
        const bare = roomOf(page, WholeScreen, HeldScale, { hold: 'sideways' })
        const handed = roomOf(page, WholeScreen, HeldScale, { hold: 'sideways', strip: 120 })
        for (const charter of Kingdoms) {
            const place = placed(handed, charter)
            expect(shownOf(handed, charter, place)).toBeGreaterThanOrEqual(
                shownOf(handed, charter, placed(bare, charter))
            )
        }
    })
})

function mirrored(
    { piece, ladder, arrows }: CharterPlace,
    { view }: CharterRoom,
    tall: number
): Pick<CharterPlace, 'piece' | 'ladder' | 'arrows'> {
    const over = (one: BoundingBox) => view.x + right(view) - right(one)
    const x = over({ ...ladder, height: tall })
    return {
        piece: { ...piece, x: over(piece) },
        ladder: { ...ladder, x },
        ...(arrows
            ? {
                  arrows: [
                      { x, y: arrows[0].y },
                      { x: x + arrows[1].x - arrows[0].x, y: arrows[1].y }
                  ]
              }
            : {})
    }
}
