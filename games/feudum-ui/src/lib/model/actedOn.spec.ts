import { assertExists } from '@tabletop/common'
import { ActionType, isMove } from '@tabletop/feudum'
import { describe, expect, it } from 'vitest'
import type { FlightEnd } from '$lib/animators/flightPlan.js'
import { GuildAreas, spaceGeometry, SupplyCorner } from '$lib/utils/boardGeometry.js'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { hydrated } from '$lib/testing/sessionSteps.js'
import { actedOn, walkersOf, walksOf } from './actedOn.js'
import { holds } from './boxes.js'

const at = (point: { x: number; y: number }): FlightEnd => ({ kind: 'board', point, size: 40 })
const farm = spaceGeometry('space.forest.2').centre
const next = spaceGeometry('space.badlands.1').centre
const far = spaceGeometry('space.sea.2').centre
const seat: FlightEnd = { kind: 'seat', playerId: 'p1', part: { part: 'shillings' } }
const flight = (from: FlightEnd, ...to: readonly FlightEnd[]) => ({
    from,
    legs: to.map((end) => ({ to: end, at: 0, duration: 1 }))
})
const covers = (box: Parameters<typeof holds>[0], { x, y }: { x: number; y: number }) =>
    holds(box, { x, y, width: 0, height: 0 })

describe('Contract, Watching: the parts of the map another seat’s Action shows on', () => {
    it('a pawn’s whole road, then where it ends', () => {
        const [all, , end] = actedOn({ walks: [], flights: [flight(at(farm), at(next))] })
        expect(covers(all, farm)).toBe(true)
        expect(covers(all, next)).toBe(true)
        expect(covers(end, next)).toBe(true)
        expect(covers(end, farm)).toBe(false)
    })

    it('R-3.7.1 a Move sent by a seat: its pawn walks and never flies, and its whole road counts', async () => {
        const { host, seat } = await fixtureNamed('move-last-step-farmer').build()
        const from = hydrated(host.state)
        await host.send(seat, {
            type: ActionType.Move,
            steps: [
                {
                    piece: { kind: 'pawn', playerId: seat, n: 1 },
                    to: 'space.badlands.1',
                    medium: 'road'
                }
            ]
        })
        const walks = walksOf({ from, to: hydrated(host.state) }, host.actions.findLast(isMove))
        expect(walks).toEqual([['space.forest.2', 'space.badlands.1']])
        const [all, , end] = actedOn({ walks, flights: [] })
        expect(covers(all, farm) && covers(all, next)).toBe(true)
        expect(covers(end, next)).toBe(true)
        expect(covers(end, farm)).toBe(false)
    })

    it('several things at once: all of them, then the last one with a place on the map', () => {
        const [all, last] = actedOn({
            walks: [],
            flights: [flight(at(farm), at(next)), flight(at(far), seat), flight(seat, seat)]
        })
        expect([farm, next, far].filter((point) => !covers(all, point))).toEqual([])
        expect(covers(last, far)).toBe(true)
        expect(covers(last, farm)).toBe(false)
    })

    it('a fight with its tally, with nothing in the air', () => {
        const tally = { x: farm.x + 80, y: farm.y - 60, width: 200, height: 160 }
        const [, fight, space] = actedOn({
            walks: [],
            flights: [],
            settles: { spaceId: 'space.forest.2', tally }
        })
        expect(holds(fight, tally)).toBe(true)
        expect(covers(fight, farm)).toBe(true)
        expect(holds(space, tally)).toBe(false)
    })

    it('a Starve its target is asked about, with nothing in the air', () => {
        const [all, , space] = actedOn({
            walks: [],
            flights: [],
            settles: { spaceId: 'space.forest.2' }
        })
        expect(covers(all, farm)).toBe(true)
        expect(covers(space, farm)).toBe(true)
    })

    it('nothing for a guild board, the general supply or a seat’s panel', () => {
        expect(
            actedOn({
                walks: [],
                flights: [flight(at(GuildAreas.monk), seat), flight(at(SupplyCorner), seat)]
            })
        ).toEqual([])
    })
})

describe('Contract, The board’s view: the pieces a Move walks', () => {
    it('R-3.7.1, R-3.7.3 each piece of its steps and its Godspeed’s monk, by the key the board draws it with', async () => {
        const { host, seat } = await fixtureNamed('move-last-step-farmer').build()
        await host.send(seat, {
            type: ActionType.Move,
            steps: [
                {
                    piece: { kind: 'pawn', playerId: seat, n: 1 },
                    to: 'space.badlands.1',
                    medium: 'road'
                }
            ]
        })
        const move = host.actions.findLast(isMove)
        assertExists(move, 'the Move is sent')
        expect([...walkersOf(move)]).toEqual([`pawn:${seat}:1`])
        const blessed = { ...move, godspeed: { pawn: 2, to: 'space.forest.2', medium: 'road' } }
        expect([...walkersOf(blessed)]).toEqual([`pawn:${seat}:1`, `pawn:${seat}:2`])
        expect([...walkersOf(host.actions.find((action) => !isMove(action)))]).toEqual([])
        expect([...walkersOf(undefined)]).toEqual([])
    })
})
