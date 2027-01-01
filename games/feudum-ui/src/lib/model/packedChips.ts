import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import { DiscFrame, MapArea } from '$lib/utils/boardGeometry.js'
import { boxAround, grownBy, holds, meets, middleOf } from './boxes.js'

export const TargetRoom = DiscFrame
export const ChipMargin = 6

export interface ViewRoom extends RectangleDimensions {
    readonly corner?: RectangleDimensions
    readonly part?: true
    /** In board units, in a view that slides for no chip. */
    readonly at?: Point
}

/** In board units. */
export interface PackedRoom extends ViewRoom {
    readonly step: number
}

export interface PackedItem {
    readonly boxes: readonly BoundingBox[]
    readonly own: BoundingBox
}

export interface PackedPlaces {
    readonly shifts: readonly Point[]
    readonly window: BoundingBox
}

/** In steps: this near its own ring, and at least this much nearer it than any other. */
const ByItsRing = 2
const NearerThanOthers = 2

export function readsAsItsOwn(
    box: BoundingBox,
    own: BoundingBox,
    rings: Iterable<BoundingBox>,
    nearer: number
): boolean {
    const gap = gapOf(box, own)
    return [...rings].every((ring) => ring === own || gapOf(box, ring) >= gap + nearer)
}

export function unionOfBoxes(boxes: readonly BoundingBox[]): BoundingBox {
    const x = Math.min(...boxes.map((box) => box.x))
    const y = Math.min(...boxes.map((box) => box.y))
    return {
        x,
        y,
        width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
        height: Math.max(...boxes.map((box) => box.y + box.height)) - y
    }
}

export function gapOf(a: BoundingBox, b: BoundingBox): number {
    const across = Math.max(0, a.x - b.x - b.width, b.x - a.x - a.width)
    const down = Math.max(0, a.y - b.y - b.height, b.y - a.y - a.height)
    return Math.hypot(across, down)
}

function windowsRound(
    held: BoundingBox,
    { width, height }: RectangleDimensions,
    table: BoundingBox
): BoundingBox[] {
    const whole = unionOfBoxes([held, table])
    const places = (at: number, size: number, room: number, from: number, all: number) =>
        [0.5, 0.25, 0.75, 0, 1].map((share) =>
            Math.max(from, Math.min(at - (room - size) * share, from + all - room))
        )
    return places(held.x, held.width, width, whole.x, whole.width).flatMap((x) =>
        places(held.y, held.height, height, whole.y, whole.height).map((y) => ({
            x,
            y,
            width,
            height
        }))
    )
}

export interface PackedPlace {
    readonly shift: Point
    readonly box: BoundingBox
    readonly far: number
}

function placesBy(
    { boxes, own }: PackedItem,
    rings: readonly BoundingBox[],
    step: number
): PackedPlace[] {
    const whole = unionOfBoxes(boxes)
    const near = ByItsRing * step
    const middle = { x: own.x + own.width / 2, y: own.y + own.height / 2 }
    const spread = (size: number, ring: number) => {
        const most = Math.floor(((size + ring) / 2 + near) / step)
        return Array.from({ length: 2 * most + 1 }, (_, index) => (index - most) * step)
    }
    const found = spread(whole.height, own.height).flatMap((down) =>
        spread(whole.width, own.width).flatMap((across): PackedPlace[] => {
            const box = {
                ...whole,
                x: middle.x + across - whole.width / 2,
                y: middle.y + down - whole.height / 2
            }
            const gap = gapOf(box, own)
            const clear =
                rings.every((ring) => !meets(box, ring)) &&
                readsAsItsOwn(box, own, rings, NearerThanOthers * step)
            return clear && gap <= near
                ? [
                      {
                          shift: { x: box.x - whole.x, y: box.y - whole.y },
                          box,
                          far: gap + Math.hypot(across, down)
                      }
                  ]
                : []
        })
    )
    return found.toSorted((one, other) => one.far - other.far)
}

/** The guild boards stand over whatever runs under them. */
const onMapAcross = ({ x, width }: BoundingBox): boolean =>
    x >= MapArea.x && x + width <= MapArea.x + MapArea.width

export interface Tries {
    left: number
}

/**
 * A count and not a time, so the same pick always gets the same places, and none can hold up the
 * page.
 */
export const MostTries = 20_000

export function placedApart<Stand extends { readonly box: BoundingBox }>(
    places: readonly (readonly Stand[])[],
    tries: Tries
): readonly Stand[] | undefined {
    if (places.length === 0) {
        return []
    }
    const fewest = Math.min(...places.map((some) => some.length))
    const index = places.findIndex((some) => some.length === fewest)
    const rest = places.filter((_, at) => at !== index)
    for (const place of places[index]) {
        if (tries.left <= 0) {
            return undefined
        }
        tries.left -= 1
        const left = rest.map((some) => some.filter(({ box }) => !meets(box, place.box)))
        const others = left.some((some) => some.length === 0) ? undefined : placedApart(left, tries)
        if (others) {
            return [...others.slice(0, index), place, ...others.slice(index)]
        }
    }
    return undefined
}

export function packedChips(
    items: readonly PackedItem[],
    rings: readonly BoundingBox[],
    held: BoundingBox,
    room: PackedRoom,
    tries: Tries = { left: MostTries },
    ground: BoundingBox = MapArea
): PackedPlaces | undefined {
    if (items.length === 0) {
        return undefined
    }
    const places = items.map((item) => placesBy(item, rings, room.step))
    const [first] = packedStands(places, rings, held, room, tries, ground)
    return first && { shifts: first.placed.map(({ shift }) => shift), window: first.window }
}

export function standsWholeIn(
    window: BoundingBox,
    corner: RectangleDimensions | undefined
): (box: BoundingBox) => boolean {
    const controls = corner && {
        x: window.x,
        y: window.y + window.height - corner.height,
        ...corner
    }
    return (box) => holds(window, box) && !(controls && meets(box, controls))
}

export function* packedStands<Stand extends PackedPlace>(
    places: readonly (readonly Stand[])[],
    rings: readonly BoundingBox[],
    held: BoundingBox,
    { width, height, corner }: ViewRoom,
    tries: Tries,
    ground: BoundingBox = MapArea
): Generator<{ readonly placed: readonly Stand[]; readonly window: BoundingBox }> {
    if (held.width > width || held.height > height) {
        return
    }
    for (const window of windowsRound(held, { width, height }, ground)) {
        const standsIn = standsWholeIn(window, corner)
        if (!rings.every(standsIn)) {
            continue
        }
        const placed = placedApart(
            places.map((some) => some.filter(({ box }) => onMapAcross(box) && standsIn(box))),
            tries
        )
        if (placed) {
            yield { placed, window }
        }
    }
}

export interface TailedItem extends RectangleDimensions {
    readonly own: BoundingBox
    readonly over?: boolean
}

/** In board units. */
export interface TabGround {
    readonly items: readonly TailedItem[]
    readonly rings: readonly BoundingBox[]
    readonly kept: readonly BoundingBox[]
    readonly spared: readonly BoundingBox[]
    /** Board units to one px on screen. */
    readonly pixel: number
    /** In px. */
    readonly margins?: readonly number[]
}

export interface TailedRoom {
    readonly view: BoundingBox
    readonly corner?: BoundingBox
}

/** In px. */
export const TailedGap = { least: 5, most: 14 } as const
/** In px. */
const TailedGaps = [5, 6, 9, 11, 14] as const
/** In px: under this its tail is too short to read. */
const TailedClose = 8
const TailedStep = 4
/** In px. */
export const TailedNearer = 6
const TailedAir = 2
/** In px. */
export const TailedMargins = [12, 3] as const
/** A count, so the same view gets the same places. */
export const MostTailedTries = 2400

interface TailedPlace {
    readonly centre: Point
    readonly box: BoundingBox
    readonly covers: boolean
    readonly aside: boolean
    readonly turned: boolean
    readonly far: number
}

export function offTheRing(box: BoundingBox, ring: BoundingBox): number {
    return gapOf(box, { ...middleOf(ring), width: 0, height: 0 }) - ring.width / 2
}

function standsByItsOwn(box: BoundingBox, own: BoundingBox, ground: TabGround): boolean {
    const { rings, pixel } = ground
    const off = offTheRing(box, own)
    return (
        gapOf(box, own) >= TailedGap.least * pixel - Hair &&
        off <= TailedGap.most * pixel + Hair &&
        readsAsItsOwn(box, own, rings, TailedNearer * pixel) &&
        rings.every((ring) => ring === own || offTheRing(box, ring) >= off + TailedNearer * pixel)
    )
}

const slantOf = (centre: Point, ring: Point): number =>
    Math.min(Math.abs(centre.x - ring.x), Math.abs(centre.y - ring.y))

/** The error of a place read in floating point, in board units. */
const Hair = 0.01

type TabSide = 'over' | 'under' | 'left' | 'right'

function sideOf({ x, y, height }: BoundingBox, own: BoundingBox): TabSide {
    if (y + height <= own.y) {
        return 'over'
    }
    if (y >= own.y + own.height) {
        return 'under'
    }
    return x < own.x ? 'left' : 'right'
}

function placeReader(
    item: TailedItem,
    ground: TabGround,
    { view, corner }: TailedRoom,
    first?: Point
): (centre: Point) => TailedPlace | undefined {
    const { own } = item
    const { rings, pixel } = ground
    // Only what a tab could reach from here is held against each place.
    const reach = grownBy(own, Math.max(item.width, item.height) + 2 * TailedGap.most * pixel)
    const taken = [...rings, ...ground.kept].filter((box) => meets(box, reach))
    const spared = ground.spared.filter((box) => meets(box, reach))
    const seen = grownBy(view, Hair)
    const ring = middleOf(own)
    const rather = first ?? ring
    const side = first && sideOf(boxAround(first, item), own)
    return (centre) => {
        const drawn = boxAround(centre, item)
        const box = grownBy(drawn, TailedAir * pixel)
        const clear =
            holds(seen, drawn) &&
            onMapAcross(box) &&
            !(corner && meets(drawn, corner)) &&
            !taken.some((other) => meets(box, other)) &&
            standsByItsOwn(drawn, own, ground)
        if (!clear) {
            return undefined
        }
        return {
            centre,
            box,
            covers: spared.some((dark) => meets(drawn, dark)),
            aside: item.over === true && drawn.y + drawn.height > own.y,
            turned: side !== undefined && sideOf(drawn, own) !== side,
            far:
                Math.hypot(centre.x - rather.x, centre.y - rather.y) +
                (first ? 0 : gapOf(drawn, own) + (item.over ? 0 : slantOf(centre, ring))) +
                (offTheRing(drawn, own) < TailedClose * pixel ? own.width : 0)
        }
    }
}

/**
 * Level with its ring or as near that as the room lets it, so as the room slides over it the tab
 * keeps to the room's edge.
 */
function tailedPlaces(
    item: TailedItem,
    ground: TabGround,
    room: TailedRoom,
    first?: Point
): TailedPlace[] {
    const { own } = item
    const { pixel } = ground
    const { view } = room
    const ring = middleOf(own)
    const rather = first ?? ring
    const half = { x: item.width / 2, y: item.height / 2 }
    const within = (at: number, from: number, size: number, reach: number) =>
        Math.max(from + reach, Math.min(at, from + size - reach))
    const across = (at: number) => within(at, view.x, view.width, half.x)
    const down = (at: number) => within(at, view.y, view.height, half.y)
    const along = (middle: number, reach: number) => {
        const step = TailedStep * pixel
        const most = Math.floor((own.width / 2 + reach + TailedGap.most * pixel) / step)
        return Array.from({ length: 2 * most + 1 }, (_, index) => middle + (index - most) * step)
    }
    const offs = (middle: number, reach: number) =>
        TailedGaps.flatMap((gap) => {
            const off = own.width / 2 + reach + gap * pixel
            return [middle - off, middle + off]
        })
    const placeAt = placeReader(item, ground, room, first)
    return [
        ...(first ? [first] : []),
        ...offs(ring.y, half.y).flatMap((y) =>
            [across(rather.x), across(ring.x), ...along(ring.x, half.x)].map((x) => ({ x, y }))
        ),
        ...[across(rather.x), ...offs(ring.x, half.x)].flatMap((x) =>
            [down(rather.y), down(ring.y), ...along(ring.y, half.y)].map((y) => ({ x, y }))
        )
    ]
        .flatMap((centre) => placeAt(centre) ?? [])
        .toSorted(
            (one, other) =>
                Number(one.covers) - Number(other.covers) ||
                Number(one.aside) - Number(other.aside) ||
                Number(one.turned) - Number(other.turned) ||
                one.far - other.far
        )
}

function bareOf(places: readonly TailedPlace[]): readonly TailedPlace[] {
    const bare = places.filter(({ covers }) => !covers)
    return bare.length > 0 ? bare : places
}

function clustersOf(places: readonly (readonly TailedPlace[])[]): number[][] {
    const hulls = places.map((some) => unionOfBoxes(some.map(({ box }) => box)))
    return hulls.reduce<number[][]>((clusters, hull, index) => {
        const joined = clusters.filter((cluster) => cluster.some((at) => meets(hulls[at], hull)))
        const apart = clusters.filter((cluster) => !joined.includes(cluster))
        return [...apart, [...joined.flat(), index]]
    }, [])
}

function tailedApart(
    places: readonly (readonly TailedPlace[])[],
    tries: Tries
): readonly TailedPlace[] | undefined {
    if (places.some((some) => some.length === 0)) {
        return undefined
    }
    const found = new Map<number, TailedPlace>()
    for (const cluster of clustersOf(places)) {
        const placed = placedApart(
            cluster.map((index) => places[index]),
            tries
        )
        if (!placed) {
            return undefined
        }
        placed.forEach((place, at) => found.set(cluster[at], place))
    }
    return places.flatMap((_, index) => found.get(index) ?? [])
}

function placedRoundFirst(
    ground: TabGround,
    room: TailedRoom,
    first: readonly Point[],
    tries: Tries
): readonly TailedPlace[] | undefined {
    const { items } = ground
    const stay = items.map((item, index) =>
        placeReader(item, ground, room, first[index])(first[index])
    )
    const held = stay.filter((place) => place !== undefined)
    if (held.some((one, at) => held.slice(at + 1).some((other) => meets(one.box, other.box)))) {
        return undefined
    }
    const places = items.map((item, index) => {
        const place = stay[index]
        return place
            ? [place]
            : bareOf(tailedPlaces(item, ground, room, first[index])).filter(
                  ({ box }) => !held.some((other) => meets(box, other.box))
              )
    })
    return tailedApart(places, tries)
}

export function tailedStand(
    ground: TabGround,
    room: TailedRoom,
    first?: readonly Point[],
    tries: Tries = { left: MostTailedTries }
): readonly Point[] | undefined {
    for (const margin of ground.margins ?? TailedMargins) {
        const inner = { ...room, view: grownBy(room.view, -margin * ground.pixel) }
        const near = first && placedRoundFirst(ground, inner, first, tries)
        if (near) {
            return near.map(({ centre }) => centre)
        }
        const places = ground.items.map((item, index) =>
            tailedPlaces(item, ground, inner, first?.[index])
        )
        const placed = tailedApart(places.map(bareOf), tries) ?? tailedApart(places, tries)
        if (placed) {
            return placed.map(({ centre }) => centre)
        }
    }
    return undefined
}
