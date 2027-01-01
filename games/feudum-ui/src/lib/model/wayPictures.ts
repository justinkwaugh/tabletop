import type { BoundingBox, Point } from '@tabletop/common'
import {
    Routes,
    Spaces,
    type HydratedFeudumGameState,
    type RouteId,
    type SpaceId
} from '@tabletop/feudum'
import {
    MonsterSize,
    PawnSize,
    Rider,
    RoutePaths,
    SpaceRingFrame,
    VesselSize,
    routePointAt,
    spaceGeometry,
    type RoutePath
} from '$lib/utils/boardGeometry.js'
import { farOf, isPickable } from './boardChrome.js'
import {
    feudumTarget,
    roleOf,
    spaceTarget,
    type BoardOffer,
    type ReachRoute,
    type WayPicture
} from './boardOffer.js'
import { boxAround, squareAround } from './boxes.js'
import { WayPictureSizes } from './chipSize.js'
import { abandonedVessels, vesselsOn } from './mapView.js'
import { SecondRingGap, StepCountLook } from './pickLook.js'
import { mapChips, placedBoxes, shownOn, standingRings } from './spaceChips.js'
import { targetOf } from './shownPieces.js'

export const WayPictureLook = {
    edge: 3,
    ringGap: 4,
    ring: 3,
    halo: 6,
    vessel: 32 / 44,
    fare: 22 / 44
} as const

export const wayPictureSize = ({ wayPictureSize }: BoardOffer): number =>
    wayPictureSize ?? WayPictureSizes.desk

export function wayPictureSpan(ring: boolean, size: number): number {
    const { edge, ringGap, halo } = WayPictureLook
    return ring ? size + 2 * ringGap + halo : size + edge
}
/** A vessel token is two thirds as tall as it is wide. */
const vesselBox = (size: number) => ({ width: size, height: (size * 2) / 3 })

const Slide = { step: 0.02, steps: 16 } as const
/**
 * In its own widths off the route, and shares of the route along it: a place farther along costs
 * `along` of what one as much farther off does.
 */
const Beside = { from: 0.6, to: 1.4, by: 0.1, step: 0.02, steps: 15, along: 0.25 } as const
/** How many lengths a route is read in, to tell how far a place is from it. */
const RouteLengths = 40
/** The error of a length read in floating point. */
const Hair = 0.01

export interface PlacedWayPicture {
    readonly route: ReachRoute
    readonly picture: WayPicture
    readonly at: Point
}

interface Obstacle {
    readonly box: BoundingBox
    readonly corner: number
}
const squared = (box: BoundingBox): Obstacle => ({ box, corner: 0 })
const rounded = (box: BoundingBox): Obstacle => ({
    box,
    corner: Math.min(box.width, box.height) / 2
})

function standsOver({ x, y }: Point, radius: number, { box, corner }: Obstacle): boolean {
    const off = (at: number, from: number, span: number) =>
        Math.max(from + corner - at, 0, at - from - span + corner)
    const apart = Math.hypot(off(x, box.x, box.width), off(y, box.y, box.height))
    return apart < radius + corner - Hair
}

/** R-4.2.2 */
export function vesselBoxes(state: HydratedFeudumGameState, offer: BoardOffer): BoundingBox[] {
    return Spaces.flatMap(({ id }) => {
        const geometry = spaceGeometry(id)
        const abandoned = abandonedVessels(vesselsOn(state, id, offer.vesselsMoved)).map(
            ({ vessel }) => boxAround(geometry.vessels[vessel], vesselBox(VesselSize))
        )
        const riders = shownOn(state, offer, id).shown.flatMap((piece, slot) => {
            const at = geometry.pieceSlots[slot]
            return piece.kind === 'pawn' && piece.vessel && at
                ? [
                      {
                          x: at.x - Rider.vesselSize / 2,
                          y: at.y + Rider.vesselTop,
                          ...vesselBox(Rider.vesselSize)
                      }
                  ]
                : []
        })
        return [...abandoned, ...riders]
    })
}

function pieceBoxes(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    spaceId: SpaceId
): BoundingBox[] {
    const { pieceSlots } = spaceGeometry(spaceId)
    return shownOn(state, offer, spaceId).shown.flatMap((piece, slot) => {
        const at = pieceSlots[slot]
        if (!at) {
            return []
        }
        return piece.kind === 'pawn'
            ? [squareAround({ x: at.x, y: at.y - (piece.vessel ? Rider.rise : 0) }, PawnSize)]
            : [squareAround(at, MonsterSize)]
    })
}

function ringBoxes(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    spaceId: SpaceId
): BoundingBox[] {
    const own = [spaceTarget(spaceId), feudumTarget(spaceId)]
    const ways = offer.targets.get(spaceTarget(spaceId))?.ways ?? []
    const second = ways.length > 1 ? 2 * SecondRingGap : 0
    const { centre } = spaceGeometry(spaceId)
    const pieces = new Set(shownOn(state, offer, spaceId).shown.map(targetOf))
    return [
        ...(own.some((target) => isPickable(roleOf(offer, target)))
            ? [squareAround(centre, SpaceRingFrame + second)]
            : []),
        ...[...standingRings(state, offer, spaceId)].flatMap(([target, ring]) =>
            pieces.has(target) && isPickable(roleOf(offer, target)) ? [ring] : []
        )
    ]
}

/** R-3.7.1 */
function stepCountBoxes(offer: BoardOffer, spaceId: SpaceId): BoundingBox[] {
    const target = spaceTarget(spaceId)
    if (roleOf(offer, target) !== 'lit' || farOf(offer, target) === undefined) {
        return []
    }
    const { centre } = spaceGeometry(spaceId)
    const { radius, edge, inset } = StepCountLook
    const out = SpaceRingFrame / 2 - inset
    return [squareAround({ x: centre.x + out, y: centre.y - out }, 2 * radius + edge)]
}

function standingOnTheMap(state: HydratedFeudumGameState, offer: BoardOffer): Obstacle[] {
    return [
        ...Spaces.flatMap(({ id }) => [
            ...pieceBoxes(state, offer, id).map(squared),
            ...[...ringBoxes(state, offer, id), ...stepCountBoxes(offer, id)].map(rounded)
        ]),
        ...placedBoxes(offer, [...mapChips(state, offer).values()].flat()).map(squared)
    ]
}

interface Places {
    readonly on: readonly Point[]
    readonly beside: readonly Point[]
    readonly radius: number
}

function placesOn(route: ReachRoute): readonly Point[] {
    const path = RoutePaths.get(route.routeId)
    if (!path) {
        return []
    }
    const steps = Array.from({ length: Slide.steps }, (_, index) => index + 1)
    return [
        0.5,
        ...steps.flatMap((step) => [0.5 - step * Slide.step, 0.5 + step * Slide.step])
    ].map((share) => routePointAt(path, share))
}

type Length = readonly [Point, Point]

const RouteLines: ReadonlyMap<RouteId, readonly Length[]> = new Map(
    Routes.flatMap(({ id, a, b }) => {
        const path = RoutePaths.get(id)
        if (!path) {
            return []
        }
        const ends = [a, b].map((space) => spaceGeometry(space).centre)
        const points = Array.from({ length: RouteLengths + 1 }, (_, at) =>
            routePointAt(path, at / RouteLengths)
        )
        const lengths = points.slice(1).map((to, at): Length => [points[at], to])
        const shows = lengths.filter((length) =>
            length.every(({ x, y }) =>
                ends.every((end) => Math.hypot(end.x - x, end.y - y) >= SpaceRingFrame / 2)
            )
        )
        return [[id, shows.length > 0 ? shows : lengths] as const]
    })
)

function distanceToLength({ x, y }: Point, [from, to]: Length): number {
    const run = { x: to.x - from.x, y: to.y - from.y }
    const square = run.x ** 2 + run.y ** 2
    const along = square > 0 ? ((x - from.x) * run.x + (y - from.y) * run.y) / square : 0
    const share = Math.max(0, Math.min(1, along))
    return Math.hypot(from.x + run.x * share - x, from.y + run.y * share - y)
}

export function distanceToRoute(point: Point, routeId: RouteId): number {
    return Math.min(
        ...(RouteLines.get(routeId) ?? []).map((length) => distanceToLength(point, length))
    )
}

/** Off its line, a picture could be taken for another way of the same step. */
export function marginFrom(
    route: ReachRoute,
    other: Pick<ReachRoute, 'far' | 'from' | 'to'>,
    size: number
): number {
    return other.far || (other.from === route.from && other.to === route.to) ? 0 : size
}

function besideRoute(path: RoutePath, share: number, off: number): Point {
    const [from, at, to] = [-0.02, 0, 0.02].map((by) => routePointAt(path, share + by))
    const run = { x: to.x - from.x, y: to.y - from.y }
    const length = Math.hypot(run.x, run.y) || 1
    return { x: at.x - (off * run.y) / length, y: at.y + (off * run.x) / length }
}

function besideLine({ routeId }: ReachRoute, size: number): readonly Point[] {
    const path = RoutePaths.get(routeId)
    if (!path) {
        return []
    }
    const { from, to, by, step, steps, along } = Beside
    const length = Math.hypot(path.to.x - path.from.x, path.to.y - path.from.y)
    const offs = Array.from(
        { length: Math.round((to - from) / by) + 1 },
        (_, index) => (from + index * by) * size
    )
    const shares = Array.from({ length: 2 * steps + 1 }, (_, index) => (index - steps) * step)
    return offs
        .flatMap((off) =>
            shares.map((share) => ({ off, share, away: off + Math.abs(share) * length * along }))
        )
        .toSorted((a, b) => a.away - b.away)
        .flatMap(({ off, share }) =>
            [-1, 1].map((side) => besideRoute(path, 0.5 + share, side * off))
        )
}

function pickedOn(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    spaceId: SpaceId
): Obstacle | undefined {
    const pieces = new Set(shownOn(state, offer, spaceId).shown.map(targetOf))
    const ring = [...standingRings(state, offer, spaceId)].find(
        ([target]) => pieces.has(target) && roleOf(offer, target) === 'picked'
    )?.[1]
    return ring && rounded({ ...ring, height: ring.width })
}

function goesOnFrom(
    route: ReachRoute,
    piece: Obstacle | undefined,
    radius: number
): ((point: Point) => boolean) | undefined {
    const path = RoutePaths.get(route.routeId)
    if (!piece || !path) {
        return undefined
    }
    const { box } = piece
    const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    const { centre } = spaceGeometry(route.from)
    const starts =
        Math.hypot(path.from.x - centre.x, path.from.y - centre.y) <=
        Math.hypot(path.to.x - centre.x, path.to.y - centre.y)
    const line = Array.from({ length: RouteLengths + 1 }, (_, at) =>
        routePointAt(path, starts ? at / RouteLengths : 1 - at / RouteLengths)
    )
    const last = line.findLastIndex((point) => standsOver(point, radius, piece))
    if (last < 0) {
        return undefined
    }
    const past = line[Math.min(last + 1, RouteLengths)]
    return ({ x, y }) =>
        (x - middle.x) * (past.x - middle.x) + (y - middle.y) * (past.y - middle.y) >= 0
}

function placesBeside(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    route: ReachRoute,
    radius: number,
    clear: (point: Point) => boolean
): readonly Point[] {
    const size = wayPictureSize(offer)
    const onItsSide = goesOnFrom(route, pickedOn(state, offer, route.from), radius)
    const others = (offer.reachRoutes ?? []).filter(({ routeId }) => routeId !== route.routeId)
    const places = besideLine(route, size).flatMap((point) => {
        if (!clear(point) || onItsSide?.(point) === false) {
            return []
        }
        const own = distanceToRoute(point, route.routeId)
        const farther = others.map((other) => ({
            by: distanceToRoute(point, other.routeId) - own,
            margin: marginFrom(route, other, size)
        }))
        return farther.every(({ by }) => by > Hair)
            ? [{ point, apart: farther.every(({ by, margin }) => by >= margin) }]
            : []
    })
    const apart = places.filter((place) => place.apart)
    return (apart.length > 0 ? apart : places).map(({ point }) => point)
}

interface Standing {
    readonly at: Point
    readonly radius: number
}
const standsClearOf = (point: Point, radius: number, others: readonly Standing[]): boolean =>
    others.every(
        ({ at, radius: other }) =>
            Math.hypot(at.x - point.x, at.y - point.y) >= other + radius - Hair
    )

/** How many places the search tries before it gives up, which proves nothing of those it left. */
const SearchBudget = 20000

/** `none` where there is no such answer; `spent` where the budget ran out before one was found. */
function placeApart(
    routes: readonly Places[],
    budget: number
): readonly Point[] | 'none' | 'spent' {
    let left = budget
    const mustLeave = routes.map(
        (_, index) => routes.slice(index).filter(({ on }) => on.length === 0).length
    )
    const chosen: Standing[] = []
    const place = (index: number, off: number): boolean => {
        const route = routes[index]
        if (!route) {
            return true
        }
        const { on, beside, radius } = route
        const after = mustLeave[index + 1] ?? 0
        const tried = [
            ...(off >= after ? on.map((at) => ({ at, takes: 0 })) : []),
            ...(off > after ? beside.map((at) => ({ at, takes: 1 })) : [])
        ]
        for (const { at, takes } of tried) {
            left -= 1
            if (left < 0) {
                return false
            }
            if (standsClearOf(at, radius, chosen)) {
                chosen.push({ at, radius })
                if (place(index + 1, off - takes)) {
                    return true
                }
                chosen.pop()
            }
        }
        return false
    }
    for (let off = mustLeave[0] ?? 0; off <= routes.length; off += 1) {
        if (place(0, off)) {
            return chosen.map(({ at }) => at)
        }
        if (left < 0) {
            return 'spent'
        }
    }
    return 'none'
}

function nearestApart(routes: readonly Places[]): readonly (Point | undefined)[] {
    const chosen: Standing[] = []
    return routes.map(({ on, beside, radius }) => {
        const at = [...on, ...beside].find((point) => standsClearOf(point, radius, chosen))
        if (at) {
            chosen.push({ at, radius })
        }
        return at
    })
}

interface Choice {
    readonly middle: Point
    readonly clear: Places
    readonly looser: () => Places
}

function placesFor(choices: readonly Choice[], budget: number): readonly Point[] {
    const isWhole = (found: readonly (Point | undefined)[]): found is readonly Point[] =>
        !found.includes(undefined)
    let found: readonly (Point | undefined)[] = []
    for (const places of [
        () => choices.map(({ clear }) => clear),
        () => choices.map(({ looser }) => looser())
    ]) {
        const routes = places()
        const best = placeApart(routes, budget)
        // A search given up proves nothing: what a look place by place finds clear is still clear.
        found = typeof best === 'string' ? nearestApart(routes) : best
        if (isWhole(found)) {
            return found
        }
    }
    return choices.map(({ middle }, index) => found[index] ?? middle)
}

interface Together {
    readonly routes: readonly number[]
    readonly at: readonly Point[]
}

/** A crowd in one part of the map asks nothing of the pictures in another. */
function placeAll(choices: readonly Choice[], budget: number): readonly Point[] {
    const together = (routes: readonly number[]): Together => ({
        routes,
        at: placesFor(
            routes.map((route) => choices[route]),
            budget
        )
    })
    const standing = ({ routes, at }: Together): readonly Standing[] =>
        routes.map((route, index) => ({ at: at[index], radius: choices[route].clear.radius }))
    const touch = (a: Together, b: Together) =>
        standing(a).some(({ at, radius }) => !standsClearOf(at, radius, standing(b)))
    let lots: readonly Together[] = choices.map((_, route) => together([route]))
    for (;;) {
        const met = lots
            .flatMap((one, index) => lots.slice(index + 1).map((other) => [one, other] as const))
            .find(([one, other]) => touch(one, other))
        if (!met) {
            break
        }
        const [one, other] = met
        const routes = [...one.routes, ...other.routes].toSorted((a, b) => a - b)
        lots = [...lots.filter((lot) => lot !== one && lot !== other), together(routes)]
    }
    const places = new Map(
        lots.flatMap(({ routes, at }) => routes.map((route, index) => [route, at[index]] as const))
    )
    return choices.map(({ middle }, route) => places.get(route) ?? middle)
}

/** The pictures, their frame and their presses all ask. */
const Placed = new WeakMap<
    HydratedFeudumGameState,
    { readonly offer: BoardOffer; readonly pictures: readonly PlacedWayPicture[] }
>()

/**
 * On its route's middle where that is clear, else slid along it, else just off it: the slide goes
 * before the step off.
 */
export function placeWayPictures(
    state: HydratedFeudumGameState,
    offer: BoardOffer
): readonly PlacedWayPicture[] {
    const last = Placed.get(state)
    if (last?.offer === offer) {
        return last.pictures
    }
    const pictures = wayPicturesPlaced(state, offer)
    Placed.set(state, { offer, pictures })
    return pictures
}

export function wayPicturesPlaced(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    budget: number = SearchBudget
): readonly PlacedWayPicture[] {
    const size = wayPictureSize(offer)
    const pictured = (offer.reachRoutes ?? []).flatMap((route) => {
        const { picture } = route
        const points = placesOn(route)
        const [middle] = points
        const radius = wayPictureSpan(picture?.ring ?? false, size) / 2
        return picture && middle ? [{ route, picture, points, middle, radius }] : []
    })
    if (pictured.length === 0) {
        return []
    }
    const vessels = vesselBoxes(state, offer).map(squared)
    const standing = [...vessels, ...standingOnTheMap(state, offer)]
    const at = placeAll(
        pictured.map(({ route, points, middle, radius }): Choice => {
            const placesClearOf = (obstacles: readonly Obstacle[]): Places => {
                const clear = (point: Point) =>
                    !obstacles.some((obstacle) => standsOver(point, radius, obstacle))
                return {
                    on: points.filter(clear),
                    beside: placesBeside(state, offer, route, radius, clear),
                    radius
                }
            }
            return {
                middle,
                clear: placesClearOf(standing),
                looser: () => placesClearOf(vessels)
            }
        }),
        budget
    )
    return pictured.map(({ route, picture }, index) => ({ route, picture, at: at[index] }))
}
