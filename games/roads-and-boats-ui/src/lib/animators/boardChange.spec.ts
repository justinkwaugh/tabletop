// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
    ActionType,
    TransporterKind,
    faresFor,
    plain,
    trainStops,
    waysOf,
    type HydratedRoadsAndBoatsGameState,
    type Transporter
} from '@tabletop/roads-and-boats'
import { arrange } from '$lib/map/arrangement.js'
import {
    add,
    distance,
    hexCorners,
    isInside,
    sideMiddle,
    tileCenter,
    type Point
} from '$lib/map/geometry.js'
import { crossing, railPoints } from '$lib/map/ways.js'
import { played, scenario } from '../../testing/scenarios.js'
import { boardChange, brickKey, isNothing, pileKey, type BoardChange } from './boardChange.js'
import { Route, legsOf } from './route.js'

type State = HydratedRoadsAndBoatsGameState

function between(before: State, after: State): BoardChange {
    const drawn = arrange(before, before.land())
    return boardChange(before, after, drawn, arrange(after, after.land(), drawn))
}

function driven(name: string, id: string, to: string) {
    const state = scenario(name)
    const way = waysOf(state, state.transporter(id), state.land()).find(({ at }) => at.place === to)
    if (!way) throw Error(`${id} cannot go to ${to}`)
    return played(name, 'ann', {
        type: ActionType.Move,
        transporterId: id,
        path: way.path,
        geese: 0
    })
}

describe('what changes on the board', () => {
    it('is nothing between a state and itself', () => {
        const state = scenario('movement')
        expect(isNothing(between(state, state))).toBe(true)
    })

    it('sends a truck on its way with what it carries, and nothing else', () => {
        const { before, after } = driven('movement', 'ann:11', '-1,5/0')
        const { travelers, grown, built } = between(before, after)
        expect(travelers.map(({ id, leaves }) => [id, leaves])).toEqual([['ann:11', false]])
        expect(plain(travelers[0].stand.transporters[0].cargo)).toEqual(
            before.transporter('ann:11').cargo
        )
        expect(grown).toEqual([])
        expect(built).toEqual([])
    })

    it('shows a load put down as a pile that grew', () => {
        const state = scenario('movement')
        const { id, place, cargo } = state.transporter('ann:11')
        const [{ good }] = cargo
        const { before, after } = played('movement', 'ann', {
            type: ActionType.MoveGoods,
            transporterId: id,
            from: id,
            to: place,
            goods: [{ good, count: 1 }]
        })
        const { travelers, grown } = between(before, after)
        expect(travelers).toEqual([])
        expect(grown.map(({ key, isNew }) => [key, isNew])).toEqual([
            [pileKey({ key: `${place}:${good}` }), false]
        ])
    })

    it('has what stays grow or shrink from the size it had', () => {
        const before = scenario('movement')
        const after = scenario('movement')
        for (const one of after.transporters.filter(({ aboard }) => aboard === undefined)) {
            one.place = '-1,5/0'
            delete one.dock
        }
        const drawn = arrange(before, before.land())
        const next = arrange(after, after.land(), drawn)
        const sizes = new Map(drawn.piles.map(({ key, scale }) => [pileKey({ key }), scale]))
        const settling = boardChange(before, after, drawn, next).settling
        const shrunk = next.piles.filter(({ place }) => place === '-1,5/0')
        expect(shrunk.length).toBeGreaterThan(0)
        for (const pile of shrunk) {
            const change = settling.find(({ key }) => key === pileKey(pile))
            expect(change?.fromScale).toBe((sizes.get(pileKey(pile)) ?? 0) / pile.scale)
            expect(change?.fromScale).toBeGreaterThan(1)
        }
    })

    it('lays the bricks of a new turn after those that were there', () => {
        const before = scenario('lay-bricks')
        const after = scenario('lay-bricks')
        after.wonder.push('ann', null)
        const laid = before.wonder.length
        expect(between(before, after).built).toEqual([brickKey(laid), brickKey(laid + 1)])
        expect(isNothing(between(after, before))).toBe(true)
    })
})

const SHARES = Array.from({ length: 101 }, (_, index) => index / 100)

function routeOf({ before, after, action }: ReturnType<typeof played>): Route {
    const [{ from, to }] = between(before, after).travelers
    return new Route(from, legsOf(before, before.land(), action), to)
}

const tileAt = (state: State, point: Point) =>
    state.land().tiles.find(({ id }) =>
        isInside(
            point,
            hexCorners(1).map((corner) => add(tileCenter(id), corner))
        )
    )?.id

function tilesCrossed(state: State, route: Route) {
    return SHARES.map((share) => tileAt(state, route.at(share)))
        .filter((id) => id !== undefined)
        .filter((id, index, all) => id !== all[index - 1])
}

function sailed(isStart: (raft: Transporter) => boolean, place: string) {
    const raft = scenario('sail-a-raft')
        .transportersOf('ann')
        .find((one) => one.kind === TransporterKind.Raft && isStart(one))
    if (!raft) throw Error('No such raft')
    return driven('sail-a-raft', raft.id, place)
}

describe('the way a transporter goes', () => {
    it('passes every tile of its path in turn', () => {
        const trip = driven('movement', 'ann:11', '-1,5/0')
        expect(tilesCrossed(trip.before, routeOf(trip))).toEqual([
            '2,3',
            '1,3',
            '1,4',
            '0,4',
            '-1,5'
        ])
    })

    it.each([
        { from: 'open water', isStart: ({ place }: Transporter) => place === '3,3/0' },
        { from: 'another dock', isStart: ({ dock }: Transporter) => dock !== undefined }
    ])('takes a boat from $from straight to its dock, and not ashore', ({ isStart }) => {
        for (const place of ['4,3/0', '3,2/0', '2,4/0']) {
            const trip = sailed(isStart, place)
            const route = routeOf(trip)
            expect(tilesCrossed(trip.before, route)).toEqual(['3,3'])
            const [start, dock] = [route.at(0), route.at(1)]
            expect(route.length).toBeCloseTo(distance(start, dock))
            const [{ to }] = between(trip.before, trip.after).travelers
            expect(distance(dock, to)).toBeCloseTo(0)
        }
    })

    it('joins the road and leaves it beside where it stands', () => {
        const trip = driven('movement', 'ann:11', '1,3/0')
        const route = routeOf(trip)
        const [{ from }] = between(trip.before, trip.after).travelers
        const eastward = SHARES.filter((share) => route.at(share).x > from.x + 1)
        expect(eastward).toEqual([])
    })

    it('goes along the rails by train', () => {
        const state = scenario('take-the-train')
        const land = state.land()
        const passenger = state
            .transportersOf('ann')
            .find((transporter) => trainStops(state, transporter, land).length > 1)
        if (!passenger) throw Error('Nobody can take the train')
        const to = trainStops(state, passenger, land).at(-1)
        const [{ from, goods }] = faresFor(state, passenger, land)
        const { before, action } = played('take-the-train', 'ann', {
            type: ActionType.TakeTrain,
            transporterId: passenger.id,
            to,
            fare: { from, good: goods[0].good },
            geese: 0
        })
        const points = legsOf(before, land, action).flat()
        const onRails = state.rails.flatMap((id) => railPoints(land, id).flat())
        expect(points.length).toBeGreaterThan(8)
        for (const point of points) {
            expect(Math.min(...onRails.map((rail) => distance(rail, point)))).toBeLessThan(1)
        }
    })

    it('crosses beside a river, on the bank it goes along, without a road too', () => {
        const { before, action } = driven('movement', 'ann:7', '0,5/0')
        const land = before.land()
        const lane = land.lane('0,4:1.0')
        expect(before.roads).not.toContain(lane.id)
        const [[crossed]] = legsOf(before, land, action)
        expect(crossed).toEqual(crossing(lane))
        expect(distance(crossed, add(tileCenter('0,4'), sideMiddle(1)))).toBeGreaterThan(40)
    })

    it('keeps an even pace, and rounds a corner', () => {
        const route = new Route({ x: 0, y: 0 }, [[{ x: 300, y: 0 }]], { x: 300, y: 200 })
        const at = (share: number) => {
            const { x, y } = route.at(share)
            return [Math.round(x), Math.round(y)]
        }
        expect(route.length).toBe(500)
        expect([0, 0.2, 0.8, 1].map(at)).toEqual([
            [0, 0],
            [100, 0],
            [300, 100],
            [300, 200]
        ])
        const [x, y] = at(0.6)
        expect(x).toBeLessThan(300)
        expect(y).toBeGreaterThan(0)
    })
})
