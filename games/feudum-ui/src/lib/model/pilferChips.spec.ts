import { assertExists, type BoundingBox } from '@tabletop/common'
import {
    Goods,
    HydratedFeudumGameState,
    returnGoodToHaversack,
    Routes,
    Spaces,
    type Good,
    type RouteMedium,
    type SpaceId
} from '@tabletop/feudum'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { FeudumHost } from '$lib/testing/sessionHarness.js'
import {
    DieCentre,
    DieSize,
    MapArea,
    plateBox,
    RoutePaths,
    routeOfStep,
    routePointAt,
    spaceGeometry,
    stackBox,
    StackCentres,
    TableArea
} from '$lib/utils/boardGeometry.js'
import { sizedOffer } from './boardChrome.js'
import { CornerRowHeight, CornerRowWidth, FramePadding } from './viewEdges.js'
import {
    pilferTarget,
    type BoardChip,
    type BoardOffer,
    type BoardTarget,
    type BoardTargetOffer,
    type TrailStep
} from './boardOffer.js'
import { grownBy, holds, meets, squareAround } from './boxes.js'
import { chipSizesAt, PhoneAcross, type ChipSizes } from './chipSize.js'
import { gapOf, unionOfBoxes, type ViewRoom } from './packedChips.js'
import {
    chipsClear,
    mapChips,
    packedOffer,
    placedBoxes,
    standingRings,
    type PlacedChip
} from './spaceChips.js'

const Three = ['iron', 'wood', 'food'] as const
type Taken = Good | 'targets'

const chipFor = (taken: Taken): BoardChip => ({
    kind: 'gain',
    label: `Pilfer ${taken}`,
    tone: 'amber',
    art: [
        taken === 'targets' ? { kind: 'marker' } : { kind: 'good', good: taken },
        { kind: 'word', word: 'Pilfer' }
    ]
})

const pilfersOf = (...pilfers: readonly (readonly [SpaceId, Taken])[]): BoardOffer => ({
    targets: new Map(
        pilfers.map(([id, taken]): [BoardTarget, BoardTargetOffer] => [
            pilferTarget(id, taken === 'targets' ? 'landscape' : 'space', taken),
            { role: 'lit', declines: true, chip: chipFor(taken) }
        ])
    ),
    dimsRest: true
})
const allAt = (id: SpaceId, takes: readonly Taken[]) =>
    pilfersOf(...takes.map((taken) => [id, taken] as const))
const threeAt = (id: SpaceId) => allAt(id, Three)
const Tall = [
    ['four goods', ['saltpeter', ...Three]],
    ['three goods and the tile', [...Three, 'targets']],
    ['five goods', [...Goods]],
    ['four goods and the tile', ['saltpeter', ...Three, 'targets']],
    ['five goods and the tile', [...Goods, 'targets']]
] satisfies [string, Taken[]][]

const stepOf = (n: number, from: SpaceId, to: SpaceId, medium: RouteMedium): TrailStep => ({
    n,
    piece: { kind: 'pawn', playerId: 'p1', n: 1 },
    from,
    to,
    medium
})
const pathOf = ({ from, to, medium }: TrailStep) => {
    const route = routeOfStep({ from, to, medium })
    const path = route && RoutePaths.get(route)
    assertExists(path, 'R-1.2.2 A step goes by a route')
    return path
}
const numberOf = (step: TrailStep): BoundingBox => squareAround(routePointAt(pathOf(step), 0.5), 22)
const EveryWay = Routes.flatMap(({ a, b, medium }) => [
    [a, b, medium] as const,
    [b, a, medium] as const
])

/** In board units. */
const Off = 10
const PhoneScale = 0.5036
const Sizes = {
    desk: chipSizesAt(0.98, false),
    'a phone held upright': chipSizesAt(PhoneScale, true)
} satisfies Record<string, ChipSizes>
/** In px. */
const Sideways = [
    ['812 x 375', { width: 468, height: 210 }, 3],
    ['667 x 375', { width: 323, height: 181 }, 2]
] as const
const roomsOf = (view: { width: number; height: number }): ViewRoom[] => {
    const width = view.width - 2 * FramePadding.x
    const height = view.height - 2 * FramePadding.y
    return [
        { width, height: height - CornerRowHeight },
        { width: width - CornerRowWidth, height },
        { width, height, corner: { width: CornerRowWidth, height: CornerRowHeight } }
    ]
}

const blockOf = (state: HydratedFeudumGameState, offer: BoardOffer, id: SpaceId): BoundingBox => {
    const rings = standingRings(state, offer, id)
    return unionOfBoxes(
        [...offer.targets.keys()].flatMap((target) => {
            const ring = target.startsWith(`pilfer:${id}:`) ? rings.get(target) : undefined
            return ring ? [ring] : []
        })
    )
}
const columnAt = (state: HydratedFeudumGameState, offer: BoardOffer, id: SpaceId): PlacedChip[] =>
    (mapChips(state, offer).get(id) ?? []).toSorted((a, b) => a.at.y - b.at.y)
const rowsOf = (state: HydratedFeudumGameState, offer: BoardOffer, id: SpaceId): BoundingBox[] =>
    columnAt(state, offer, id).map((placed) => unionOfBoxes(placedBoxes(offer, [placed])))

/** In board units. */
const zoomRowIn = ({ x, y, height }: BoundingBox): BoundingBox => ({
    x,
    y: y + height - (CornerRowHeight - 4) / PhoneScale,
    width: (CornerRowWidth - 4) / PhoneScale,
    height: (CornerRowHeight - 4) / PhoneScale
})
const slidesTo = (box: BoundingBox, view: { width: number; height: number }): boolean => {
    const [width, height] = [view.width / PhoneScale, view.height / PhoneScale]
    const kept = (at: number, least: number, room: number) =>
        Math.min(Math.max(at, least), least + room)
    return [box.x, box.x + box.width - width].some((left) =>
        [box.y, box.y + box.height - height].some((top) => {
            const seen = {
                x: kept(left, TableArea.x, TableArea.width - width),
                y: kept(top, TableArea.y, TableArea.height - height),
                width,
                height
            }
            return holds(grownBy(seen, 0.01), box) && !meets(box, zoomRowIn(seen))
        })
    )
}
const wholeOnTheMap = (box: BoundingBox) =>
    holds(MapArea, box) &&
    ![...Object.values(StackCentres).map(stackBox), squareAround(DieCentre, DieSize)].some((over) =>
        meets(box, over)
    )

describe('Contract, Move, Pilfer: the chips stand by the goods they take', () => {
    let host: FeudumHost
    let state: HydratedFeudumGameState
    let full: HydratedFeudumGameState

    beforeAll(async () => {
        vi.spyOn(console, 'log').mockImplementation(() => undefined)
        host = new FeudumHost(3)
        await host.playStartingGoods()
        await host.playStartingPawns()
        host.edit((edited) => {
            for (const { id } of Spaces) {
                const { goods } = edited.spaces[id]
                for (const good of Goods) {
                    returnGoodToHaversack(edited, good, goods[good])
                    goods[good] = 0
                }
            }
        })
        state = new HydratedFeudumGameState(structuredClone(host.state))
        full = new HydratedFeudumGameState(structuredClone(host.state))
        for (const { id } of Spaces) {
            for (const good of Three) {
                state.spaces[id].goods[good] = 1
            }
            for (const good of Goods) {
                full.spaces[id].goods[good] = 1
            }
        }
    })

    afterAll(() => {
        host.close()
        vi.restoreAllMocks()
    })

    it('each good’s ring is its own place on the plate, and a tile’s the tile', () => {
        const id = 'space.desert.1'
        const { plate, landscape } = spaceGeometry(id)
        const rings = standingRings(
            state,
            pilfersOf([id, 'targets'], [id, 'iron'], [id, 'food']),
            id
        )
        const ringOf = (taken: Taken) =>
            rings.get(pilferTarget(id, taken === 'targets' ? 'landscape' : 'space', taken))
        const [iron, food, tile] = [ringOf('iron'), ringOf('food'), ringOf('targets')]
        expect(iron && holds(plateBox(plate, 3), iron)).toBe(true)
        expect(food && holds(plateBox(plate, 3), food)).toBe(true)
        expect(iron && food && gapOf(iron, food)).toBeGreaterThan(0)
        expect(tile).toEqual(squareAround(landscape, 52))
    })

    describe.each(Object.entries(Sizes))('on %s', (_name, sizes) => {
        it('three goods on any space: one column in their order, 10 units off the plate, over nothing lit, on the map', () => {
            for (const { id } of Spaces) {
                const offer = sizedOffer(threeAt(id), sizes)
                const placed = columnAt(state, offer, id)
                const rings = standingRings(state, offer, id)
                const across = placed.map(({ target }) => rings.get(target)?.x ?? NaN)
                expect(across, id).toHaveLength(3)
                expect(across, id).toEqual(across.toSorted((a, b) => a - b))
                expect(new Set(placed.map(({ at }) => Math.round(at.x))).size, id).toBe(1)
                const down = placed.map(({ at }) => at.y)
                expect(down, id).toEqual(down.toSorted((a, b) => a - b))

                const boxes = placedBoxes(offer, placed)
                expect(boxes.every(wholeOnTheMap), id).toBe(true)
                expect(gapOf(unionOfBoxes(boxes), blockOf(state, offer, id)), id).toBeCloseTo(Off)
                expect(chipsClear(state, offer), id).toBe(true)
            }
        })
    })

    it.each([
        ['three goods of five on Badlands 5', () => full, threeAt('space.badlands.5')],
        [
            'Islands 3 and 4, which have no room for both columns, once a chip is turned down',
            () => state,
            pilfersOf(
                ...[...Three, 'targets' as const].map(
                    (taken) => ['space.island.3', taken] as const
                ),
                ...(['wood', 'food', 'targets'] as const).map(
                    (taken) => ['space.island.4', taken] as const
                )
            )
        ]
    ])(
        'on a phone held upright no chip stands under the tile stacks or the die: %s',
        (_name, stateOf, pilfers) => {
            const offer = sizedOffer(pilfers, Sizes['a phone held upright'])
            const placed = [...mapChips(stateOf(), offer).values()].flat()
            expect(placed).toHaveLength(pilfers.targets.size)
            for (const chip of placed) {
                expect(placedBoxes(offer, [chip]).every(wholeOnTheMap), chip.target).toBe(true)
            }
        }
    )

    it('right of the plate where that covers nothing', () => {
        const bare = new HydratedFeudumGameState(structuredClone(host.state))
        const id = 'space.desert.1'
        bare.spaces[id].goods.iron = 1
        const offer = sizedOffer(pilfersOf([id, 'iron']), Sizes.desk)
        const [chip] = placedBoxes(offer, mapChips(bare, offer).get(id) ?? [])
        const { x, width } = blockOf(bare, offer, id)
        expect(chip.x).toBeCloseTo(x + width + Off)
    })

    it('on a phone a column keeps its side of its goods and its distance as the view comes closer', () => {
        const sideOf = (id: SpaceId, scale: number) => {
            const offer = sizedOffer(pilfersOf([id, 'iron']), chipSizesAt(scale, true))
            const [chip, cross] = placedBoxes(offer, columnAt(state, offer, id))
            const [box, own] = [unionOfBoxes([chip, cross]), blockOf(state, offer, id)]
            expect(gapOf(box, own), `${id} at ${scale}`).toBeCloseTo(Off)
            const beside = box.x >= own.x + own.width || box.x + box.width <= own.x
            return beside ? Math.sign(box.x - own.x) : 2 * Math.sign(box.y - own.y)
        }
        for (const { id } of Spaces) {
            const sides = [0.51, 0.55, 0.6, 0.7, 0.8, 0.9, 1].map((scale) => sideOf(id, scale))
            expect(new Set(sides).size, `${id} ${sides.join()}`).toBe(1)
        }
    })

    it.each(['food', 'targets'] as const)(
        'the chip of a lone pilfer, %s, stands off the step that ends there, on every route',
        (taken) => {
            for (const [from, to, medium] of EveryWay) {
                const step = stepOf(1, from, to, medium)
                const offer = { ...sizedOffer(allAt(to, [taken]), Sizes.desk), trail: [step] }
                const boxes = placedBoxes(offer, columnAt(state, offer, to))
                expect(boxes, `${from} ${to}`).toHaveLength(2)
                const path = pathOf(step)
                for (let share = 0; share <= 1; share += 0.05) {
                    const along = squareAround(routePointAt(path, share), 16)
                    expect(
                        boxes.some((box) => meets(box, along)),
                        `${from} ${to} ${medium}`
                    ).toBe(false)
                }
            }
        }
    )

    it.each([
        ['the tile', ['targets'], []],
        [
            'three goods',
            Three,
            ['space.desert.5 space.badlands.5', 'space.mountain.2 space.badlands.5']
        ],
        ['three goods and the tile', [...Three, 'targets'], ['space.desert.1 space.badlands.3']]
    ] satisfies [string, readonly Taken[], string[]][])(
        'on a phone what each step is numbered stays in sight beside the chips of where it ends, with %s there',
        (_name, takes, noRoom) => {
            const hid: string[] = []
            for (const [from, to, medium] of EveryWay) {
                const step = stepOf(1, from, to, medium)
                const pilfer = sizedOffer(allAt(to, takes), Sizes['a phone held upright'])
                const offer = { ...pilfer, trail: [step] }
                const boxes = placedBoxes(offer, columnAt(full, offer, to))
                expect(boxes, `${from} ${to}`).toHaveLength(2 * takes.length)
                const number = numberOf(step)
                if (boxes.some((box) => meets(box, number))) {
                    hid.push(`${from} ${to}`)
                }
                expect(chipsClear(full, offer), `${from} ${to}`).toBe(true)
            }
            expect(hid.toSorted()).toEqual(noRoom)
        }
    )

    it('a tile and a good at one space share a column, in the order they lie', () => {
        for (const { id } of Spaces) {
            const offer = sizedOffer(pilfersOf([id, 'iron'], [id, 'targets']), Sizes.desk)
            const rings = standingRings(state, offer, id)
            const down = columnAt(state, offer, id).map(({ target }) => rings.get(target)?.y ?? NaN)
            expect(down, id).toHaveLength(2)
            expect(down, id).toEqual(down.toSorted((a, b) => a - b))
            expect(chipsClear(state, offer), id).toBe(true)
        }
    })

    it('pilfers at several spaces each stand nearer their own goods than any other', () => {
        for (const [index, { id }] of Spaces.entries()) {
            const other = Spaces[(index + 1) % Spaces.length].id
            const offer = sizedOffer(
                pilfersOf([id, 'iron'], [id, 'wood'], [other, 'food']),
                Sizes['a phone held upright']
            )
            const spaces = [id, other]
            expect(chipsClear(state, offer), `${id} ${other}`).toBe(true)
            for (const [spaceId, placed] of mapChips(state, offer)) {
                const elsewhere = spaces.find((one) => one !== spaceId) ?? other
                const chips = unionOfBoxes(placedBoxes(offer, placed))
                expect(gapOf(chips, blockOf(state, offer, spaceId)), spaceId).toBeLessThan(
                    gapOf(chips, blockOf(state, offer, elsewhere))
                )
            }
        }
    })

    it('on a phone what two spaces near each other offer stands within its view across, at every zoom', () => {
        const [one, other] = ['space.desert.1', 'space.forest.3'] as const
        for (const scale of [0.51, 0.6, 0.75, 0.9]) {
            const offer = sizedOffer(
                pilfersOf([one, 'iron'], [other, 'targets']),
                chipSizesAt(scale, true)
            )
            const boxes = [one, other].flatMap((id) => [
                blockOf(state, offer, id),
                ...placedBoxes(offer, columnAt(state, offer, id))
            ])
            expect(boxes, `${scale}`).toHaveLength(6)
            const seen = unionOfBoxes(boxes)
            const rings = unionOfBoxes([one, other].map((id) => blockOf(state, offer, id)))
            const spare = Math.max(0, rings.width * scale - rings.width * PhoneScale)
            expect(seen.width * scale, `${scale}`).toBeLessThanOrEqual(PhoneAcross + spare + 1)
            expect(chipsClear(state, offer), `${scale}`).toBe(true)
        }
    })

    it.each(Sideways)(
        'on a phone held sideways, %s, three goods on any space and all their chips stand whole in the view, clear of the zoom row',
        (_name, view) => {
            for (const { id } of Spaces) {
                const pilfers = threeAt(id)
                const [found] = roomsOf(view).flatMap((room) => {
                    const sizes = chipSizesAt(PhoneScale, true, true, room)
                    const offer = packedOffer(state, sizedOffer(pilfers, sizes))
                    return offer.packed?.window
                        ? [{ room, offer, window: offer.packed.window }]
                        : []
                })
                expect(found, id).toBeDefined()
                const { room, offer, window } = found
                expect(window.width * PhoneScale, id).toBeLessThanOrEqual(room.width + 0.01)
                expect(window.height * PhoneScale, id).toBeLessThanOrEqual(room.height + 0.01)
                const boxes = placedBoxes(offer, mapChips(state, offer).get(id) ?? [])
                expect(boxes, id).toHaveLength(6)
                const { corner } = room
                // The zoom row itself, 4 px in from the room it is given, which is the frame's
                // padding in.
                const controls = corner && {
                    x: window.x - FramePadding.x / PhoneScale,
                    y:
                        window.y +
                        window.height +
                        (FramePadding.y - CornerRowHeight + 4) / PhoneScale,
                    width: (corner.width - 4) / PhoneScale,
                    height: (corner.height - 4) / PhoneScale
                }
                const seen = grownBy(window, (FramePadding.x - 2) / PhoneScale + 0.01)
                for (const box of [...boxes, blockOf(state, offer, id)]) {
                    expect(holds(seen, box), id).toBe(true)
                    expect(controls ? meets(box, controls) : false, id).toBe(false)
                }
                expect(chipsClear(state, offer), id).toBe(true)
            }
        }
    )

    it.each(Sideways)(
        'held sideways, %s, two spaces no view holds together: each keeps one column whole on the map, and each chip slides clear',
        (_view, view) => {
            const goodsOf = (id: SpaceId) => blockOf(state, threeAt(id), id)
            const viewsApart = (id: SpaceId, other: SpaceId) => {
                const { width, height } = unionOfBoxes([goodsOf(id), goodsOf(other)])
                return Math.max(width / view.width, height / view.height) * PhoneScale
            }
            const pairs = Spaces.flatMap(({ id }) => {
                const [{ id: other }] = Spaces.toSorted(
                    (a, b) => viewsApart(id, b.id) - viewsApart(id, a.id)
                )
                return viewsApart(id, other) > 1 ? [[id, other] as const] : []
            })
            expect(pairs.length).toBeGreaterThan(Spaces.length / 2)
            for (const [id, other] of pairs) {
                const name = `${id} ${other}`
                const pilfers = pilfersOf(
                    ...[id, other].flatMap((one) => Three.map((good) => [one, good] as const))
                )
                const offers = roomsOf(view).map((room) =>
                    packedOffer(
                        state,
                        sizedOffer(pilfers, chipSizesAt(PhoneScale, true, true, room))
                    )
                )
                expect(
                    offers.some(({ packed }) => packed),
                    name
                ).toBe(false)
                const offer = offers[offers.length - 1]
                for (const one of [id, other]) {
                    const rows = rowsOf(state, offer, one)
                    expect(rows, name).toHaveLength(3)
                    expect(new Set(rows.map(({ x }) => Math.round(x))).size, name).toBe(1)
                    expect(rows.every(wholeOnTheMap), name).toBe(true)
                    expect(
                        rows.every((row) => slidesTo(row, view)),
                        name
                    ).toBe(true)
                }
                expect(chipsClear(state, offer), name).toBe(true)
            }
        }
    )

    describe.each(Tall)('%s on any space', (_name, takes) => {
        it('on a phone held upright: one column in their order, whole on the map and across the view, over nothing lit', () => {
            for (const { id } of Spaces) {
                const offer = sizedOffer(allAt(id, takes), Sizes['a phone held upright'])
                const rows = rowsOf(full, offer, id)
                expect(rows, id).toHaveLength(takes.length)
                expect(rows.every(wholeOnTheMap), id).toBe(true)
                expect(
                    rows.every(({ width }) => width * PhoneScale <= PhoneAcross),
                    id
                ).toBe(true)
                expect(chipsClear(full, offer), id).toBe(true)
            }
        })

        it.each(Sideways)(
            'held sideways, %s: the view rests on all they take and as many whole chips as it holds, the rest a slide away',
            (_view, view, most) => {
                for (const { id } of Spaces) {
                    const [offer] = roomsOf(view).flatMap((room) => {
                        const sizes = chipSizesAt(PhoneScale, true, true, room)
                        const packed = packedOffer(full, sizedOffer(allAt(id, takes), sizes))
                        return packed.packed?.window ? [packed] : []
                    })
                    expect(offer?.packed?.window, id).toBeDefined()
                    const window = offer.packed?.window
                    assertExists(window, 'The view rests somewhere')
                    const seen = grownBy(window, FramePadding.x / PhoneScale)
                    const rows = rowsOf(full, offer, id)
                    expect(rows, id).toHaveLength(takes.length)
                    expect(new Set(rows.map(({ x }) => Math.round(x))).size, id).toBe(1)
                    expect(rows.every(wholeOnTheMap), id).toBe(true)
                    expect(chipsClear(full, offer), id).toBe(true)
                    expect(
                        rows.every((row) => slidesTo(row, view)),
                        id
                    ).toBe(true)
                    const standsIn = (box: BoundingBox) =>
                        holds(grownBy(seen, 0.01), box) && !meets(box, zoomRowIn(seen))
                    const rings = standingRings(full, offer, id)
                    const taken = [...offer.targets.keys()].flatMap((one) => rings.get(one) ?? [])
                    expect(taken, id).toHaveLength(takes.length)
                    expect(taken.every(standsIn), id).toBe(true)
                    expect(rows.filter(standsIn).length, id).toBeGreaterThanOrEqual(most)
                }
            }
        )
    })
})
