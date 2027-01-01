import { assertExists, type BoundingBox, type Point } from '@tabletop/common'
import {
    Routes,
    Spaces,
    VesselTypes,
    type HydratedFeudumGameState,
    type RouteId
} from '@tabletop/feudum'
import { afterEach, describe, expect, it } from 'vitest'
import { RoutePaths, routePointAt, spaceGeometry } from '$lib/utils/boardGeometry.js'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { hydrated, pickCard, pressTarget } from '$lib/testing/sessionSteps.js'
import { atPlayingCards } from '$lib/testing/turnTable.js'
import type { FeudumHost } from '$lib/testing/sessionHarness.js'
import {
    NoBoardOffer,
    pawnTarget,
    roleOf,
    spaceTarget,
    wayTarget,
    type BoardOffer,
    type ReachRoute
} from './boardOffer.js'
import { farOf, sizedOffer } from './boardChrome.js'
import { chipSizesAt, WayPictureSizes } from './chipSize.js'
import { targetOf } from './shownPieces.js'
import { mapChips, placedBoxes, shownOn, standingRings } from './spaceChips.js'
import {
    distanceToRoute,
    placeWayPictures,
    vesselBoxes,
    wayPictureSize,
    wayPictureSpan,
    wayPicturesPlaced
} from './wayPictures.js'

let host: FeudumHost | undefined

afterEach(() => {
    host?.close()
    host = undefined
})

async function stateOf(edit: (state: HydratedFeudumGameState) => void) {
    const table = await atPlayingCards(['move'])
    host = table.host
    table.host.edit(edit)
    return hydrated(table.host.state)
}

const Lit: readonly ReachRoute[] = Routes.filter(({ medium }) => medium !== 'road').map(
    (route): ReachRoute => ({
        routeId: route.id,
        from: route.a,
        to: route.b,
        medium: route.medium,
        far: false,
        picture: {
            target: wayTarget(route.id),
            art:
                route.medium === 'ferry'
                    ? { kind: 'fare', count: 2 }
                    : { kind: 'vessel', vessel: route.medium === 'ship' ? 'ship' : 'submersible' },
            label: route.medium,
            ring: false
        }
    })
)

function litOffer(routes: readonly ReachRoute[]): BoardOffer {
    return { ...NoBoardOffer, reachRoutes: routes }
}

function boxOf(
    { at, picture }: { at: { x: number; y: number }; picture: { ring: boolean } },
    size = wayPictureSize(NoBoardOffer)
): BoundingBox {
    const span = wayPictureSpan(picture.ring, size)
    return { x: at.x - span / 2, y: at.y - span / 2, width: span, height: span }
}

function overlaps(a: BoundingBox, b: BoundingBox): boolean {
    return (
        a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
    )
}

function chipsAlong(routeId: RouteId, routes: readonly ReachRoute[]): BoardOffer {
    const path = RoutePaths.get(routeId)
    assertExists(path)
    const along = Array.from({ length: 9 }, (_, step) => routePointAt(path, step / 8))
    const spaces = Spaces.map(({ id }) => spaceTarget(id)).slice(0, along.length)
    const chip = { kind: 'cost', text: '', label: 'A chip', tone: 'tab' } as const
    return {
        ...litOffer(routes),
        targets: new Map(spaces.map((target) => [target, { role: 'dimmed', chip }])),
        packed: { places: new Map(spaces.map((target, index) => [target, along[index]])) }
    }
}

const chipBoxesOf = (state: HydratedFeudumGameState, offer: BoardOffer) =>
    placedBoxes(offer, [...mapChips(state, offer).values()].flat())

const PictureReach = wayPictureSpan(false, WayPictureSizes.desk) / 2

function runsAcross(routeId: RouteId): boolean {
    const path = RoutePaths.get(routeId)
    assertExists(path)
    return Math.abs(path.to.x - path.from.x) > 2 * Math.abs(path.to.y - path.from.y)
}

function gap(a: ReachRoute, b: ReachRoute): number {
    const [from, to] = [a, b].map(({ routeId }) => {
        const path = RoutePaths.get(routeId)
        assertExists(path)
        return routePointAt(path, 0.5)
    })
    return Math.hypot(from.x - to.x, from.y - to.y)
}

/** Its corners are so round. */
function roundOver(
    { x, y }: { x: number; y: number },
    radius: number,
    box: BoundingBox,
    corner = 0
): boolean {
    const off = (at: number, from: number, span: number) =>
        Math.max(from + corner - at, 0, at - from - span + corner)
    return Math.hypot(off(x, box.x, box.width), off(y, box.y, box.height)) < radius + corner - 0.02
}

describe('Contract, Move: a way picture never covers another vessel picture', () => {
    it('a clear route carries its picture at its middle', async () => {
        const state = await stateOf(() => undefined)
        const [route] = Lit
        const placed = placeWayPictures(state, litOffer([route]))
        const path = RoutePaths.get(route.routeId)
        expect(path).toBeDefined()
        if (path) {
            expect(placed.map(({ at }) => at)).toEqual([routePointAt(path, 0.5)])
        }
    })

    it('with a vessel left on every space and every route lit, no picture covers a vessel or another picture', async () => {
        const state = await stateOf((edit) => {
            for (const { id } of Spaces) {
                for (const vessel of VesselTypes) {
                    edit.spaces[id].vessels[vessel] = 1
                }
            }
        })
        const offer = litOffer(Lit)
        const vessels = vesselBoxes(state, offer)
        expect(vessels.length).toBe(Spaces.length * VesselTypes.length)
        const placed = placeWayPictures(state, offer)
        expect(placed).toHaveLength(Lit.length)
        const covering = placed.flatMap((each, index) => {
            const reach = boxOf(each).width / 2
            const others = placed.filter((_, other) => other !== index).map((other) => boxOf(other))
            return vessels.some((vessel) => roundOver(each.at, reach, vessel)) ||
                others.some((other) => roundOver(each.at, reach, other, other.width / 2))
                ? [each.route.routeId]
                : []
        })
        expect(covering).toEqual([])
    })

    it('a pawn that rides a vessel keeps its picture clear too', async () => {
        const state = await stateOf((edit) => {
            for (const player of edit.players) {
                for (const pawn of player.pawns) {
                    if (pawn.spaceId) {
                        pawn.vessel = 'ship'
                    }
                }
            }
        })
        const offer = litOffer(Lit)
        const riders = vesselBoxes(state, offer)
        expect(riders.length).toBeGreaterThan(0)
        const covering = placeWayPictures(state, offer).filter((each) =>
            riders.some((rider) => roundOver(each.at, boxOf(each).width / 2, rider))
        )
        expect(covering).toEqual([])
    })

    it('a slid picture stays by its route: on it within a third of the middle, or just off it where no place on it is clear', async () => {
        const state = await stateOf((edit) => {
            for (const { id } of Spaces) {
                for (const vessel of VesselTypes) {
                    edit.spaces[id].vessels[vessel] = 1
                }
            }
        })
        const placed = placeWayPictures(state, litOffer(Lit))
        expect(placed).toHaveLength(Lit.length)
        for (const { route, at } of placed) {
            const path = RoutePaths.get(route.routeId)
            if (!path) {
                throw new Error(`No path for ${route.routeId}`)
            }
            const near = Array.from({ length: 67 }, (_, step) =>
                routePointAt(path, 0.17 + step * 0.01)
            )
            const off = Math.min(...near.map((point) => Math.hypot(point.x - at.x, point.y - at.y)))
            expect(off).toBeLessThanOrEqual(1.4 * WayPictureSizes.desk + 0.5)
        }
    })

    it('a picture with a clear place on its line stays on it, whatever the others do', async () => {
        const state = await stateOf(() => undefined)
        for (const crossed of Lit.slice(0, 6)) {
            const offer = chipsAlong(crossed.routeId, Lit)
            const placed = placeWayPictures(state, offer)
            const pictures = placed.map((each) => boxOf(each))
            const off = placed.flatMap(({ route, at }, index) => {
                const path = RoutePaths.get(route.routeId)
                assertExists(path)
                const line = Array.from({ length: 33 }, (_, step) =>
                    routePointAt(path, 0.18 + step * 0.02)
                )
                const onIt = line.some((point) => Math.hypot(point.x - at.x, point.y - at.y) < 0.5)
                return onIt ? [] : [{ route, line, others: pictures.toSpliced(index, 1) }]
            })
            for (const { route, line, others } of off) {
                if (route.routeId === crossed.routeId) {
                    continue
                }
                const chips = chipBoxesOf(state, offer)
                const free = line.filter(
                    (at) =>
                        !chips.some((chip) => roundOver(at, PictureReach, chip)) &&
                        !others.some((other) => roundOver(at, PictureReach, other, other.width / 2))
                )
                expect(free, route.routeId).toEqual([])
            }
        }
    })

    it('with no place on its route clear it stands just off it, over no chip, nearer it than the way beside it', async () => {
        const state = await stateOf(() => undefined)
        const across = Lit.filter(({ routeId }) => runsAcross(routeId))
        expect(across.length).toBeGreaterThan(3)
        for (const route of across) {
            const [near] = Lit.filter(({ routeId }) => routeId !== route.routeId).toSorted(
                (a, b) => gap(a, route) - gap(b, route)
            )
            const offer = chipsAlong(route.routeId, [route, near])
            const placed = placeWayPictures(state, offer).find((one) => one.route === route)
            assertExists(placed)
            const own = distanceToRoute(placed.at, route.routeId)
            expect(
                chipBoxesOf(state, offer).filter((chip) => roundOver(placed.at, PictureReach, chip))
            ).toEqual([])
            expect(own).toBeLessThanOrEqual(1.41 * WayPictureSizes.desk)
            expect(own < 1 || distanceToRoute(placed.at, near.routeId) > own).toBe(true)
        }
        const [route] = Lit
        const [alone] = placeWayPictures(state, chipsAlong(route.routeId, [route]))
        const off = distanceToRoute(alone.at, route.routeId)
        expect(off).toBeGreaterThanOrEqual(0.59 * WayPictureSizes.desk)
        expect(off).toBeLessThanOrEqual(1.41 * WayPictureSizes.desk)
    })

    it('a search cut short lets no picture over a piece, a ring or a chip that has a clear place', async () => {
        const state = await stateOf(() => undefined)
        const [route] = Lit
        const offer = chipsAlong(route.routeId, [route])
        const [placed] = wayPicturesPlaced(state, offer, 0)
        expect(placed.at).toEqual(wayPicturesPlaced(state, offer)[0].at)
        expect(
            chipBoxesOf(state, offer).filter((chip) => roundOver(placed.at, PictureReach, chip))
        ).toEqual([])
    })

    it('the same table and offer are answered once', async () => {
        const state = await stateOf(() => undefined)
        const offer = litOffer(Lit)
        expect(placeWayPictures(state, offer)).toBe(placeWayPictures(state, offer))
        expect(placeWayPictures(state, { ...offer })).not.toBe(placeWayPictures(state, offer))
    })
})

describe('Contract, Move: two ways between the same spaces on a crowded port', () => {
    it('the ship and the submersible to Desert 2 slide apart, clear of the vessels at both ends', async () => {
        const fixture = await fixtureNamed('move-ways-crowded').build()
        host = fixture.host
        const session = await fixture.host.openSeat(fixture.seat)
        pickCard(session, 'move')
        await pressTarget(session, pawnTarget(fixture.seat, 1))
        const state = hydrated(fixture.host.state)
        const offer = session.boardOffer
        const placed = placeWayPictures(state, offer)
        const toDesert2 = placed.filter(({ route }) => route.to === 'space.desert.2')
        expect(toDesert2.map(({ route }) => route.medium)).toEqual(['ship', 'submersible'])
        const boxes = placed.map((other) => boxOf(other))
        const vessels = vesselBoxes(state, offer)
        const covering = boxes.flatMap((box, index) =>
            [...vessels, ...boxes.filter((_, other) => other !== index)].some((other) =>
                overlaps(box, other)
            )
                ? [placed[index]?.route.routeId]
                : []
        )
        expect(covering).toEqual([])
    })
})

/** R-3.7.1 As drawn: 32.5 across, on the ring's upper right. */
const stepCountAt = ({ x, y }: Point): BoundingBox => ({
    x: x + 31 - 16.25,
    y: y - 31 - 16.25,
    width: 32.5,
    height: 32.5
})

const Reaches = [
    ['move-port', undefined],
    ['move-port-abandoned', undefined],
    ['move-board-or-place', undefined],
    ['move-ways-crowded', 1],
    ['move-ways-crowded', 2],
    ['move-way-popup', 2],
    ['move-ferry', undefined]
] as const

describe('Contract, Move: a way’s picture stands clear, by its own route, at each size', () => {
    for (const [name, pawn] of Reaches) {
        for (const [size, phone] of [
            ['a desk', false],
            ['a phone', true]
        ] as const) {
            it(`S26 S27 ${name}${pawn ? `, pawn ${pawn}` : ''} on ${size}: over no piece, picked or not, no vessel, lit ring, step count or other picture, and nearer its own route than any other lit one`, async () => {
                const fixture = await fixtureNamed(name).build()
                host = fixture.host
                const session = await fixture.host.openSeat(fixture.seat)
                pickCard(session, 'move')
                if (pawn) {
                    await pressTarget(session, pawnTarget(fixture.seat, pawn))
                }
                const state = hydrated(fixture.host.state)
                const offer = sizedOffer(session.boardOffer, chipSizesAt(0.5036, phone))
                expect(wayPictureSize(offer)).toBe(WayPictureSizes[phone ? 'phone' : 'desk'])
                const placed = placeWayPictures(state, offer)
                expect(placed.length).toBeGreaterThan(0)
                const vessels = vesselBoxes(state, offer)
                const rings = Spaces.flatMap(({ id }) => {
                    const pieces = shownOn(state, offer, id).shown.map(targetOf)
                    return [...standingRings(state, offer, id)].flatMap(([target, ring]) =>
                        pieces.includes(target) || roleOf(offer, target) === 'lit' ? [ring] : []
                    )
                })
                const counts = Spaces.flatMap(({ id }) =>
                    farOf(offer, spaceTarget(id)) === undefined
                        ? []
                        : [stepCountAt(spaceGeometry(id).centre)]
                )
                const spanOf = ({ picture }: (typeof placed)[number]) =>
                    wayPictureSpan(picture.ring, wayPictureSize(offer))
                const met = placed.flatMap((each, index) => {
                    const radius = spanOf(each) / 2
                    const over =
                        vessels.some((box) => roundOver(each.at, radius, box)) ||
                        [...rings, ...counts].some((ring) =>
                            roundOver(each.at, radius, ring, ring.width / 2)
                        ) ||
                        placed
                            .slice(index + 1)
                            .some(
                                (other) =>
                                    Math.hypot(each.at.x - other.at.x, each.at.y - other.at.y) <
                                    radius + spanOf(other) / 2 - 0.02
                            )
                    return over ? [each.route.routeId] : []
                })
                expect(met).toEqual([])
                for (const { route, at } of placed) {
                    const own = distanceToRoute(at, route.routeId)
                    const others = (offer.reachRoutes ?? []).filter(
                        ({ routeId }) => routeId !== route.routeId
                    )
                    const nearest = Math.min(
                        ...others.map(({ routeId }) => distanceToRoute(at, routeId))
                    )
                    // To within the lengths the line is read in.
                    expect(own < nearest || own < 1).toBe(true)
                }
            })
        }
    }

    it('S27 at the crowded port on a phone the flying machine stands on its own line, and the submersible a way off alone by its own, far from every other way of the step', async () => {
        const fixture = await fixtureNamed('move-ways-crowded').build()
        host = fixture.host
        const session = await fixture.host.openSeat(fixture.seat)
        pickCard(session, 'move')
        await pressTarget(session, pawnTarget(fixture.seat, 1))
        const offer = sizedOffer(session.boardOffer, chipSizesAt(0.5036, true))
        const placed = placeWayPictures(hydrated(fixture.host.state), offer)
        const of = (medium: string, to: string) => {
            const found = placed.find(({ route }) => route.medium === medium && route.to === to)
            assertExists(found)
            return found
        }
        const machine = of('flying-machine', 'space.island.2')
        expect(distanceToRoute(machine.at, machine.route.routeId)).toBeLessThan(1)
        const submersible = of('submersible', 'space.desert.2')
        const own = distanceToRoute(submersible.at, submersible.route.routeId)
        for (const other of (offer.reachRoutes ?? []).filter(
            ({ far, to }) => !far && to !== 'space.desert.2'
        )) {
            expect(distanceToRoute(submersible.at, other.routeId) - own).toBeGreaterThanOrEqual(58)
        }
    })
})
