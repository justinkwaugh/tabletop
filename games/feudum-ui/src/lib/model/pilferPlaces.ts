import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import { Spaces, sum, type HydratedFeudumGameState } from '@tabletop/feudum'
import {
    DieCentre,
    DieSize,
    MapArea,
    RoutePaths,
    routeOfStep,
    routePointAt,
    stackBox,
    StackCentres,
    TableArea
} from '$lib/utils/boardGeometry.js'
import { isPickable } from './boardChrome.js'
import {
    chipOf,
    declinesOf,
    roleOf,
    type BoardChip,
    type BoardOffer,
    type BoardTarget
} from './boardOffer.js'
import { grownBy, holds, meets, middleOf, overlapOf, squareAround } from './boxes.js'
import { chipLayout, ColumnGap } from './chipLayout.js'
import { DeclinePress } from './chipPairs.js'
import { crossRoomOf, DeclineRadius, PhoneAcross, sizeOf } from './chipSize.js'
import { darkThings } from './darkThings.js'
import {
    MostTries,
    packedStands,
    placedApart,
    readsAsItsOwn,
    standsWholeIn,
    unionOfBoxes,
    type PackedPlace,
    type PackedRoom,
    type ViewRoom
} from './packedChips.js'
import { pilferRings } from './pilferChips.js'

/** In board units. */
const PilferGap = 10
const PilferStep = 8
const SideCost = 20
/** In px. */
const PilferNearer = 4
/**
 * Board units to a px at about a phone's table's own rest, so a frame that comes closer finds the
 * columns on the same side of their goods at every zoom it tries.
 */
export const PhonePixel = 2
const TrailRoom = 24
const TrailBoxes = 12
const NumberRoom = 26
export const StacksAndDie = [
    ...Object.values(StackCentres).map(stackBox),
    squareAround(DieCentre, DieSize)
]
const PastCorner = 40
/** In px. */
const RowAir = 4
/** In px. */
const RoomEdge = 12
const NearestEdge = 2
const RoomToEdge = RoomEdge - NearestEdge

interface PilferColumn {
    readonly chips: readonly { readonly target: BoardTarget; readonly chip: BoardChip }[]
    readonly own: BoundingBox
    readonly width: number
    readonly height: number
    readonly past: number
    /** Board units to one px on screen. */
    readonly pixel: number
    readonly phone: boolean
}

interface PilferPlace extends PackedPlace {
    readonly hidden: number
    readonly corner: boolean
}

interface PilferStand {
    readonly placed: readonly PilferPlace[]
    readonly window: BoundingBox
}

export interface PilferPlaces {
    readonly places: ReadonlyMap<BoardTarget, Point>
    readonly held: BoundingBox
}

const gapsOf = (chips: PilferColumn['chips']): number[] =>
    chips.map(({ chip }, index) => (index > 0 ? ColumnGap * sizeOf(chip).unit : 0))

const wideOf = (offer: BoardOffer, target: BoardTarget, chip: BoardChip): number =>
    chipLayout(chip).width + (declinesOf(offer, target) ? crossRoomOf(sizeOf(chip)) : 0)

function columnsIn(state: HydratedFeudumGameState, offer: BoardOffer): PilferColumn[] {
    return Spaces.flatMap(({ id }): PilferColumn[] => {
        const rings = [...pilferRings(state, offer, id)]
            .map(([target, ring]) => ({ target, ring, chip: chipOf(offer, target) }))
            .toSorted((a, b) => {
                const [one, other] = [middleOf(a.ring), middleOf(b.ring)]
                return one.y - other.y || one.x - other.x
            })
        const chips = rings.flatMap(({ target, chip }) => (chip ? [{ target, chip }] : []))
        const [first] = chips
        if (!first) {
            return []
        }
        return [
            {
                chips,
                own: unionOfBoxes(rings.map(({ ring }) => ring)),
                width: Math.max(...chips.map(({ target, chip }) => wideOf(offer, target, chip))),
                height: sum([
                    ...gapsOf(chips),
                    ...chips.map(({ chip }) => chipLayout(chip).height)
                ]),
                past: chips.some(({ target }) => declinesOf(offer, target))
                    ? (DeclinePress.after - DeclineRadius) * sizeOf(first.chip).unit
                    : 0,
                pixel: sizeOf(first.chip).pixel,
                phone: sizeOf(first.chip).across !== undefined
            }
        ]
    })
}

function alongside(from: number, size: number, tall: number, past: number): number[] {
    const middle = from + (size - tall) / 2
    const most = Math.floor(
        (past > 0 ? (size + tall) / 2 + past : Math.max(size, tall) / 2) / PilferStep
    )
    return Array.from({ length: 2 * most + 1 }, (_, index) => middle + (index - most) * PilferStep)
}

function betterOf(one: readonly PilferPlace[], other: readonly PilferPlace[]): number {
    const [a, b] = [one, other].map((placed) => [
        sum(placed.map(({ hidden }) => hidden)),
        placed.filter(({ corner }) => corner).length,
        sum(placed.map(({ far }) => far))
    ])
    return a.map((count, index) => count - b[index]).find((more) => more !== 0) ?? 0
}

function placesOf(
    { own, width, height, pixel }: PilferColumn,
    rings: readonly BoundingBox[],
    blocks: readonly BoundingBox[],
    dark: readonly BoundingBox[],
    numbers: readonly BoundingBox[]
): PilferPlace[] {
    const reach = grownBy(own, Math.max(width, height) + PilferGap + PastCorner)
    const near = dark.filter((thing) => meets(thing, reach))
    const told = numbers.filter((number) => meets(number, reach))
    const past = told.length > 0 ? PastCorner : 0
    const downs = alongside(own.y, own.height, height, past)
    const acrosses = alongside(own.x, own.width, width, past)
    const sides: readonly (readonly Point[])[] = [
        downs.map((y) => ({ x: own.x + own.width + PilferGap, y })),
        downs.map((y) => ({ x: own.x - PilferGap - width, y })),
        acrosses.map((x) => ({ x, y: own.y - PilferGap - height })),
        acrosses.map((x) => ({ x, y: own.y + own.height + PilferGap }))
    ]
    const middle = middleOf(own)
    return sides
        .flatMap((side, order) =>
            side.flatMap((at): PilferPlace[] => {
                const box = { ...at, width, height }
                const clear =
                    holds(MapArea, box) &&
                    ![...rings, ...StacksAndDie].some((one) => meets(box, one)) &&
                    readsAsItsOwn(box, own, blocks, PilferNearer * pixel)
                if (!clear) {
                    return []
                }
                const { x, y } = middleOf(box)
                const along = order < 2 ? Math.abs(y - middle.y) : Math.abs(x - middle.x)
                const beside =
                    order < 2
                        ? at.y + height > own.y && at.y < own.y + own.height
                        : at.x + width > own.x && at.x < own.x + own.width
                return [
                    {
                        shift: at,
                        box,
                        hidden: told.filter((number) => meets(box, number)).length,
                        corner: !beside,
                        far:
                            sum(near.map((thing) => overlapOf(box, thing))) +
                            order * SideCost +
                            along / PilferStep
                    }
                ]
            })
        )
        .toSorted((one, other) => betterOf([one], [other]))
}

function trodden(offer: BoardOffer): BoundingBox[] {
    return (offer.trail ?? []).flatMap((step) => {
        const route = routeOfStep(step)
        const path = route && RoutePaths.get(route)
        return path
            ? Array.from({ length: TrailBoxes + 1 }, (_, index) =>
                  squareAround(routePointAt(path, index / TrailBoxes), TrailRoom)
              )
            : []
    })
}

function numbersOf(offer: BoardOffer): BoundingBox[] {
    return (offer.trail ?? []).flatMap((step) => {
        const route = routeOfStep(step)
        const path = route && RoutePaths.get(route)
        return path ? [squareAround(routePointAt(path, 0.5), NumberRoom)] : []
    })
}

function drawnIn(box: BoundingBox, own: BoundingBox, share: number): BoundingBox {
    const { x, y } = middleOf(own)
    const inwards = (at: number, from: number, size: number) =>
        from + (1 - share) * (Math.max(from, Math.min(at, from + size)) - from)
    return {
        x: inwards(x, box.x, box.width),
        y: inwards(y, box.y, box.height),
        width: box.width * share,
        height: box.height * share
    }
}

type Takes = (place: PilferPlace) => boolean
const HidesNone: readonly Takes[] = [
    ({ hidden, corner }) => hidden === 0 && !corner,
    ({ hidden }) => hidden === 0
]
const HidesSome: readonly Takes[] = [() => true]
const EitherWay = [HidesNone, HidesSome]

/**
 * A phone's are found for the size they have at its table's rest, and drawn in from there, so they
 * keep to them as the view comes closer.
 */
function standsOnMap(
    columns: readonly PilferColumn[],
    rings: readonly BoundingBox[],
    placesFor: (column: PilferColumn) => PilferPlace[]
): readonly PilferPlace[] | undefined {
    const placed = (by: number) => {
        const places = columns.map((column) =>
            placesFor({
                ...column,
                width: column.width * by,
                height: column.height * by,
                pixel: column.pixel * by
            })
        )
        const [{ phone, pixel }] = columns
        const across = { width: PhoneAcross * pixel * by, height: TableArea.height }
        return firstOf(
            EitherWay,
            (orders) =>
                (phone ? bestStand(places, rings, across, orders)?.placed : undefined) ??
                firstOf(orders, (takes) =>
                    placedApart(
                        places.map((some) => some.filter(takes)),
                        { left: MostTries }
                    )
                )
        )
    }
    const by = Math.max(1, ...columns.map(({ phone, pixel }) => (phone ? PhonePixel / pixel : 1)))
    const steady = placed(by)?.map((place, index) => {
        const box = drawnIn(place.box, columns[index].own, 1 / by)
        return { ...place, box, shift: { x: box.x, y: box.y } }
    })
    return steady ?? (by > 1 ? placed(1) : undefined)
}

function firstOf<Each, Found>(
    each: readonly Each[],
    find: (one: Each) => Found | undefined
): Found | undefined {
    for (const one of each) {
        const found = find(one)
        if (found) {
            return found
        }
    }
    return undefined
}

function bestStand(
    places: readonly (readonly PilferPlace[])[],
    rings: readonly BoundingBox[],
    room: ViewRoom,
    orders: readonly Takes[]
): PilferStand | undefined {
    const held = unionOfBoxes(rings)
    return firstOf(orders, (takes) =>
        [
            ...packedStands(
                places.map((some) => some.filter(takes)),
                rings,
                held,
                room,
                { left: MostTries },
                TableArea
            )
        ]
            .toSorted((one, other) => betterOf(one.placed, other.placed))
            .at(0)
    )
}

function tightStand(
    places: readonly (readonly PilferPlace[])[],
    rings: readonly BoundingBox[],
    room: ViewRoom,
    orders: readonly Takes[]
): PilferStand | undefined {
    const [column, ...others] = places
    if (others.length > 0) {
        return bestStand(places, rings, room, orders)
    }
    return firstOf(orders, (takes) =>
        firstOf(column.filter(takes), (place) => {
            const held = unionOfBoxes([...rings, place.box])
            const tries = { left: MostTries }
            return packedStands([[place]], rings, held, room, tries, TableArea).next().value
        })
    )
}

interface EdgedRoom extends PackedRoom {
    readonly corner: RectangleDimensions
}

function edgedRoom(room: PackedRoom, corner: RectangleDimensions, pixel: number): EdgedRoom {
    const more = RoomToEdge * pixel
    return {
        ...room,
        width: room.width + 2 * more,
        height: room.height + 2 * more,
        corner: {
            width: corner.width - (RowAir + NearestEdge) * pixel,
            height: corner.height - (RowAir + NearestEdge) * pixel
        }
    }
}

function rowsOf(column: PilferColumn, { x, y }: Point): BoundingBox[] {
    const gaps = gapsOf(column.chips)
    const heights = column.chips.map(({ chip }) => chipLayout(chip).height)
    return heights.map((height, index) => ({
        x,
        y: y + sum(heights.slice(0, index)) + sum(gaps.slice(0, index + 1)),
        width: column.width + column.past,
        height
    }))
}

function chipsIn(offer: BoardOffer, column: PilferColumn, at: Point): [BoardTarget, Point][] {
    return rowsOf(column, at).map((row, index) => {
        const { target, chip } = column.chips[index]
        const { width } = chipLayout(chip)
        const right = at.x + column.width - (wideOf(offer, target, chip) - width)
        return [target, { x: right - width / 2, y: row.y + row.height / 2 }]
    })
}

function restOver(
    rows: readonly BoundingBox[],
    rings: readonly BoundingBox[],
    { width, height, corner }: EdgedRoom
): { readonly window: BoundingBox; readonly shown: number } | undefined {
    const goods = unionOfBoxes(rings)
    const across = unionOfBoxes([goods, ...rows])
    if (across.width > width || goods.height > height) {
        return undefined
    }
    const table = unionOfBoxes([goods, TableArea])
    const within = (at: number, least: number, most: number) => Math.max(least, Math.min(at, most))
    const lefts = [across.x + (across.width - width) / 2, across.x + across.width - width, across.x]
    const tops = [
        goods.y + (goods.height - height) / 2,
        ...rows.flatMap((row) => {
            const foot = row.y + row.height - height
            return [row.y, foot, foot + corner.height]
        }),
        goods.y + goods.height - height + corner.height
    ].map((y) => within(y, goods.y + goods.height - height, goods.y))
    const rests = lefts.flatMap((left) =>
        tops.map((top) => {
            const window = {
                x: within(left, table.x, table.x + table.width - width),
                y: within(top, table.y, table.y + table.height - height),
                width,
                height
            }
            const standsIn = standsWholeIn(window, corner)
            return { window, goods: rings.every(standsIn), shown: rows.filter(standsIn).length }
        })
    )
    return rests
        .filter((rest) => rest.goods)
        .toSorted((one, other) => other.shown - one.shown)
        .at(0)
}

function restStand(
    columns: readonly PilferColumn[],
    stands: readonly (readonly PilferPlace[])[],
    rings: readonly BoundingBox[],
    room: EdgedRoom
): PilferStand | undefined {
    const hiddenBy = (placed: readonly PilferPlace[]) => sum(placed.map(({ hidden }) => hidden))
    return stands
        .flatMap((placed) => {
            const rowsBy = (past: (column: PilferColumn) => number) =>
                columns.flatMap((column, index) =>
                    rowsOf({ ...column, past: past(column) }, placed[index].shift)
                )
            // The crosses' presses run past the view where only the crosses themselves have room.
            const over = firstOf([({ past }: PilferColumn) => past, () => 0], (past) =>
                restOver(rowsBy(past), rings, room)
            )
            return over ? [{ ...over, placed }] : []
        })
        .toSorted(
            (one, other) =>
                hiddenBy(one.placed) - hiddenBy(other.placed) ||
                other.shown - one.shown ||
                betterOf(one.placed, other.placed)
        )
        .at(0)
}

export function pilferPlaces(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    room?: PackedRoom
): PilferPlaces | undefined {
    const columns = columnsIn(state, offer)
    if (columns.length === 0) {
        return undefined
    }
    const rings = litGoods(state, offer)
    const blocks = columns.map(({ own }) => own)
    const dark = [...darkThings(state, offer), ...trodden(offer)]
    const numbers = numbersOf(offer)
    const placesFor = (column: PilferColumn) => placesOf(column, rings, blocks, dark, numbers)
    const chipsAt = (placed: readonly PackedPlace[]) =>
        new Map(columns.flatMap((column, index) => chipsIn(offer, column, placed[index].shift)))
    const tightOf = (placed: readonly PackedPlace[]) =>
        unionOfBoxes([...rings, ...placed.map(({ box }) => box)])
    if (!room) {
        const placed = standsOnMap(columns, rings, placesFor)
        return placed && { places: chipsAt(placed), held: tightOf(placed) }
    }
    const places = columns.map(placesFor)
    const pressed = places.map((some, index) =>
        some.map(({ box, ...place }) => ({
            ...place,
            box: { ...box, width: box.width + columns[index].past }
        }))
    )
    const [{ pixel }] = columns
    const { corner } = room
    const edged = corner && edgedRoom(room, corner, pixel)
    const padded = ({ placed, window }: PilferStand) => ({
        places: chipsAt(placed),
        held: grownBy(window, -RoomToEdge * pixel)
    })
    const wholeBy = (orders: readonly Takes[]): PilferPlaces | undefined => {
        const best =
            bestStand(pressed, rings, room, orders) ?? bestStand(places, rings, room, orders)
        if (best) {
            const { placed, window } = best
            return { places: chipsAt(placed), held: corner ? window : tightOf(placed) }
        }
        const tight = edged && tightStand(places, rings, edged, orders)
        return tight && padded(tight)
    }
    const whole = firstOf(corner ? EitherWay : [HidesNone], wholeBy)
    if (whole || !edged) {
        return whole
    }
    const together = columns.length > 1 ? standsOnMap(columns, rings, placesFor) : undefined
    const stands = together ? [together] : columns.length > 1 ? [] : places[0].map((one) => [one])
    const rest = restStand(columns, stands, rings, edged)
    return rest && padded(rest)
}

function litGoods(state: HydratedFeudumGameState, offer: BoardOffer): BoundingBox[] {
    return Spaces.flatMap(({ id }) =>
        [...pilferRings(state, offer, id)].flatMap(([target, ring]) =>
            isPickable(roleOf(offer, target)) ? [ring] : []
        )
    )
}
