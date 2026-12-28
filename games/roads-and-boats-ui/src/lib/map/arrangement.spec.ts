// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
    Good,
    TransporterKind,
    addTransporter,
    tileOf,
    type HydratedRoadsAndBoatsGameState,
    type PlaceId
} from '@tabletop/roads-and-boats'
import { scenario } from '../../testing/scenarios.js'
import { arrange, type Arrangement } from './arrangement.js'
import { siteOf } from './anatomy.js'
import { distance, type Point } from './geometry.js'

type State = HydratedRoadsAndBoatsGameState

// The most crowded maps, and one with docks. Most other scenarios share their tiles.
const names = ['movement', 'end-of-game', 'six-players', 'every-module', 'sail-a-raft']

// Where everything on a place stands, the transporters by themselves.
function spotsAt({ piles, standing }: Arrangement, place: PlaceId): Map<string, Point> {
    return new Map([
        ...piles.filter((pile) => pile.place === place).map(({ key, at }) => [key, at] as const),
        ...standing
            .filter(({ transporters, dock }) => {
                return transporters[0].place === place && dock === undefined
            })
            .flatMap(({ transporters, at }) => transporters.map(({ id }) => [id, at] as const))
    ])
}

function occupied(state: State): PlaceId[] {
    const ashore = state.transporters.filter(({ dock, aboard, place }) => {
        return dock === undefined && aboard === undefined && !place.includes('/r')
    })
    return [
        ...new Set([
            ...ashore.map(({ place }) => place),
            ...Object.keys(state.ground).filter((place) => state.goodsAt(place).length > 0)
        ])
    ]
}

// Others come from their tiles to stand there.
function crowded(name: string, place: PlaceId, count: number) {
    const after = scenario(name)
    const newcomers = after.transporters
        .filter((one) => one.aboard === undefined && tileOf(one.place) !== tileOf(place))
        .slice(0, count)
    for (const newcomer of newcomers) {
        newcomer.place = place
        delete newcomer.dock
    }
    return { after, newcomers: newcomers.map(({ id }) => id) }
}

function joined(name: string, place: PlaceId): { after: State; newcomer: string } | undefined {
    const { after, newcomers } = crowded(name, place, 1)
    return newcomers.length > 0 ? { after, newcomer: newcomers[0] } : undefined
}

describe('where things stand on the map', () => {
    it.each(names)('%s: whoever comes later goes round who is there', (name) => {
        const before = scenario(name)
        const drawn = arrange(before, before.land())
        for (const place of occupied(before)) {
            const arrival = joined(name, place)
            if (!arrival) continue
            const next = arrange(arrival.after, arrival.after.land(), drawn)
            const spots = spotsAt(next, place)
            for (const [key, at] of spotsAt(drawn, place)) {
                if (key !== arrival.newcomer) expect(spots.get(key), `${key} ${place}`).toEqual(at)
            }
            expect(spots.has(arrival.newcomer)).toBe(true)
        }
    })

    it.each([
        ['movement', '-1,5/0'],
        ['every-module', '-1,2/0']
    ])('%s: six in turn come to %s, and nobody makes way', (name, place) => {
        const before = scenario(name)
        let drawn = arrange(before, before.land())
        for (const count of [1, 2, 3, 4, 5, 6]) {
            const { after, newcomers } = crowded(name, place, count)
            const next = arrange(after, after.land(), drawn)
            const spots = spotsAt(next, place)
            for (const [key, at] of spotsAt(drawn, place)) expect(spots.get(key), key).toEqual(at)
            expect(newcomers.every((id) => spots.has(id))).toBe(true)
            drawn = next
        }
    })

    it('moves only what a new building would cover, and back when that is undone', () => {
        const after = scenario('movement')
        for (const building of after.buildings) {
            const before = scenario('movement')
            before.buildings = before.buildings.filter(({ id }) => id !== building.id)
            const drawn = arrange(before, before.land())
            const next = arrange(after, after.land(), drawn)
            const { at: site, size } = siteOf(after.land(), building, after.buildings)
            const stood = spotsAt(drawn, building.place)
            for (const [key, at] of spotsAt(next, building.place)) {
                const was = stood.get(key)
                expect(distance(at, site), `${key} on ${building.id}`).toBeGreaterThan(size / 2)
                if (was && distance(was, site) > size * 1.5) expect(at).toEqual(was)
            }
            const undone = arrange(before, before.land(), next)
            expect(spotsAt(undone, building.place)).toEqual(stood)
        }
    })

    it('leaves the other of two alike where it stands when one is loaded, and unloaded', () => {
        const place = '2,7/0'
        const withTwo = () => {
            const state = scenario('movement')
            const { id } = addTransporter(state, 'cleo', TransporterKind.Wagon, { place })
            const other = addTransporter(state, 'cleo', TransporterKind.Wagon, { place })
            return { state, loads: id, waits: other.id }
        }
        const { state: before, loads, waits } = withTwo()
        const drawn = arrange(before, before.land())
        const spot = spotsAt(drawn, place).get(waits)
        expect(spot).toBeDefined()
        const { state: after } = withTwo()
        after.transporter(loads).cargo = [{ good: Good.Boards, count: 1 }]
        const next = arrange(after, after.land(), drawn)
        const spots = spotsAt(next, place)
        expect(spots.get(waits)).toEqual(spot)
        expect(spots.get(loads)).not.toEqual(spot)
        const again = spotsAt(arrange(before, before.land(), next), place)
        expect([again.get(loads), again.get(waits)]).toEqual([spot, spot])
    })

    it.each(names)('%s: who stays when another leaves does not move', (name) => {
        const before = scenario(name)
        const drawn = arrange(before, before.land())
        for (const place of occupied(before)) {
            const after = scenario(name)
            const leaving = after.transporters.find((one) => one.place === place)
            if (!leaving) continue
            after.transporters = after.transporters.filter(({ id }) => id !== leaving.id)
            const spots = spotsAt(arrange(after, after.land(), drawn), place)
            for (const [key, at] of spots) {
                expect(at, `${key} ${place}`).toEqual(spotsAt(drawn, place).get(key))
            }
        }
    })

    it.each(names)('%s: nothing moves while nothing changes', (name) => {
        const state = scenario(name)
        const drawn = arrange(state, state.land())
        const again = arrange(state, state.land(), drawn)
        expect(again.piles).toEqual(drawn.piles)
        expect(again.standing).toEqual(drawn.standing)
    })

    it.each(names)('%s: everything is back in its place when a move is undone', (name) => {
        const before = scenario(name)
        const drawn = arrange(before, before.land())
        for (const place of occupied(before)) {
            const arrival = joined(name, place)
            if (!arrival) continue
            const next = arrange(arrival.after, arrival.after.land(), drawn)
            const undone = arrange(before, before.land(), next)
            expect(undone.piles).toEqual(drawn.piles)
            expect(undone.standing).toEqual(drawn.standing)
        }
    })

    it('stands a newcomer beside the ones there, not on top of them', () => {
        const before = scenario('movement')
        const drawn = arrange(before, before.land())
        for (const place of occupied(before)) {
            const arrival = joined('movement', place)
            if (!arrival) continue
            const spots = spotsAt(arrange(arrival.after, arrival.after.land(), drawn), place)
            const at = spots.get(arrival.newcomer)
            if (!at) throw Error(`No spot for ${arrival.newcomer} on ${place}`)
            for (const [key, other] of spots) {
                if (key === arrival.newcomer) continue
                expect(distance(at, other), `${key} ${place}`).toBeGreaterThan(30)
            }
        }
    })
})
