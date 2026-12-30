import type { Point } from '@tabletop/common'
import {
    FLOOR_PLANS,
    FloorKind,
    ROTATIONS,
    STATIONS,
    StationKind,
    cellsOf,
    contains,
    expansionProblem,
    floorRect,
    kindOf,
    stationRect,
    type Cell,
    type Factory,
    type FactoryLayout,
    type Placement,
    type Rect,
    type Rotation,
    type StationType
} from '@tabletop/horseless-carriage'

export type Pose = Pick<Placement, 'rotation' | 'mirrored'>

export const UPRIGHT: Pose = { rotation: 0, mirrored: false }

/** The square of the floor a point lies in. */
export function cellAt({ x, y }: Point): Cell {
    return { x: Math.floor(x), y: Math.floor(y) }
}

export function centerOf({ x, y, width, height }: Rect): Point {
    return { x: x + width / 2, y: y + height / 2 }
}

export function centerOfCell({ x, y }: Cell): Point {
    return { x: x + 0.5, y: y + 0.5 }
}

export function apart(a: Point, b: Point): number {
    return Math.hypot(a.x - b.x, a.y - b.y)
}

export function isFlippable(type: StationType): boolean {
    return kindOf(type) === StationKind.Mainline
}

// Only a mainline has sides that differ, so any other station has at most two ways to lie.
export function isTurnable(type: StationType): boolean {
    const { width, height } = STATIONS[type]
    return isFlippable(type) || width !== height
}

function quarterOn(rotation: Rotation): Rotation {
    return ROTATIONS[(rotation + 1) % ROTATIONS.length]
}

export function turned(type: StationType, { rotation, mirrored }: Pose): Pose {
    if (isFlippable(type)) return { rotation: quarterOn(rotation), mirrored }
    return { rotation: rotation === 0 ? 1 : 0, mirrored: false }
}

/** Mirrored left to right as it is seen, whichever way it is turned. */
export function flipped({ rotation, mirrored }: Pose): Pose {
    return { rotation: ROTATIONS[(4 - rotation) % ROTATIONS.length], mirrored: !mirrored }
}

function isFree(layout: FactoryLayout, rect: Rect, own: ReadonlySet<string>): boolean {
    return cellsOf(rect).every(
        (cell) => layout.isOpen(cell) && layout.piecesAt(cell).every(({ id }) => own.has(id))
    )
}

export function fits(
    layout: FactoryLayout,
    type: StationType,
    placement: Placement,
    own: ReadonlySet<string>
): boolean {
    return isFree(layout, stationRect({ type, ...placement }), own)
}

/** Where a station fits nearest to a point, no farther from it than `reach` cells. */
export function nearestFit(
    layout: FactoryLayout,
    type: StationType,
    { rotation, mirrored }: Pose,
    point: Point,
    { own = new Set(), reach = Infinity }: { own?: ReadonlySet<string>; reach?: number } = {}
): Placement | undefined {
    const { width, height } = stationRect({ type, x: 0, y: 0, rotation, mirrored })
    const corner = { x: point.x - width / 2, y: point.y - height / 2 }
    const around = Math.min(Math.max(width, height), Math.ceil(reach) + 1)
    return cellsOf({
        x: Math.round(corner.x) - around,
        y: Math.round(corner.y) - around,
        width: 2 * around + 1,
        height: 2 * around + 1
    })
        .map(({ x, y }) => ({ x, y, rotation, mirrored }))
        .filter((place) => apart(place, corner) <= reach)
        .toSorted((a, b) => apart(a, corner) - apart(b, corner))
        .find((place) => isFree(layout, { x: place.x, y: place.y, width, height }, own))
}

/** Where a station goes when the player points at a cell: over it, as near the middle as it can. */
export function fitOver(
    layout: FactoryLayout,
    type: StationType,
    { rotation, mirrored }: Pose,
    cell: Cell
): Placement | undefined {
    const { width, height } = stationRect({ type, x: 0, y: 0, rotation, mirrored })
    const middle = centerOfCell(cell)
    return cellsOf({ x: cell.x - width + 1, y: cell.y - height + 1, width, height })
        .map(({ x, y }) => ({ x, y, width, height }))
        .toSorted((a, b) => apart(centerOf(a), middle) - apart(centerOf(b), middle))
        .filter((rect) => contains(rect, cell) && isFree(layout, rect, new Set()))
        .map(({ x, y }) => ({ x, y, rotation, mirrored }))[0]
}

const POSES: readonly Pose[] = [false, true].flatMap((mirrored) =>
    ROTATIONS.map((rotation) => ({ rotation, mirrored }))
)

export function isSamePose(a: Pose, b: Pose): boolean {
    return a.rotation === b.rotation && a.mirrored === b.mirrored
}

/** Every place the next expansion of a factory may lie. */
export function expansionPlaces(factory: Factory): Placement[] {
    const { width, height } = FLOOR_PLANS[FloorKind.Expansion]
    const long = Math.max(width, height)
    const rects = factory.floors.map(floorRect)
    const left = Math.min(...rects.map(({ x }) => x)) - long
    const top = Math.min(...rects.map(({ y }) => y)) - long
    const right = Math.max(...rects.map((rect) => rect.x + rect.width))
    const bottom = Math.max(...rects.map((rect) => rect.y + rect.height))
    return cellsOf({ x: left, y: top, width: right - left + 1, height: bottom - top + 1 })
        .flatMap(({ x, y }) => POSES.map((pose) => ({ x, y, ...pose })))
        .filter((placement) => expansionProblem(factory, placement) === undefined)
}

export function expansionCenter(placement: Placement): Point {
    return centerOf(floorRect({ kind: FloorKind.Expansion, ...placement }))
}

function nearestOf(places: readonly Placement[], point: Point): Placement | undefined {
    return places.toSorted(
        (a, b) => apart(expansionCenter(a), point) - apart(expansionCenter(b), point)
    )[0]
}

// How far the middle of an expansion may shift as it turns against the factory.
const TURN_REACH = 3

/** The place nearest to a point, lying as it did unless that is far off. */
export function nearestExpansion(
    places: readonly Placement[],
    pose: Pose,
    point: Point
): Placement | undefined {
    const alike = nearestOf(
        places.filter((place) => isSamePose(place, pose)),
        point
    )
    if (alike && apart(expansionCenter(alike), point) < 3) return alike
    return nearestOf(places, point)
}

/** The next way round for an expansion that keeps it about where it is. */
export function turnedExpansion(places: readonly Placement[], current: Placement): Placement {
    const from = expansionCenter(current)
    const { mirrored } = current
    for (const quarters of ROTATIONS.slice(1)) {
        const rotation = ROTATIONS[(current.rotation + quarters) % ROTATIONS.length]
        const near = places.filter(
            (place) =>
                isSamePose(place, { rotation, mirrored }) &&
                apart(expansionCenter(place), from) < TURN_REACH
        )
        const place = nearestOf(near, from)
        if (place) return place
    }
    return current
}

/** An expansion mirrored right where it lies, unless its bay would then open onto the factory. */
export function flippedExpansion(
    places: readonly Placement[],
    current: Placement
): Placement | undefined {
    const pose = flipped(current)
    return places.find(
        (place) => place.x === current.x && place.y === current.y && isSamePose(place, pose)
    )
}
