import { flushSync } from 'svelte'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { assertExists } from '@tabletop/common'
import { ActionType, type SpaceId } from '@tabletop/feudum'
import type { CollectStep } from '$lib/model/landscapesDraft.svelte.js'
import type { FeudumGameSession } from '$lib/model/session.svelte.js'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import type { Flight, FlightEnd } from './flightPlan.js'

let host: FeudumHost | undefined

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

const Stage = {
    locate: () => ({ x: 0, y: 0, size: 20 }),
    forget: () => undefined
}

const named = (end: FlightEnd) => (end.kind === 'seen' ? end.of[0] : end)

const ends = (flights: readonly Flight[], end: 'from' | 'to') =>
    flights
        .filter(({ row }) => row === 'goods')
        .map(({ from, legs }) => named(end === 'from' ? from : legs[legs.length - 1].to))

async function collecting(fixture: string) {
    const table = await fixtureNamed(fixture).build()
    host = table.host
    const session = await table.host.openSeat(table.seat)
    flushSync()
    await settled(session)
    session.flightAnimator.useStage(Stage)
    const [seat, ruler] = table.host.order
    const spaces = session.landscapes.panel?.spaces ?? []
    const mine = spaces.find(({ resource }) => resource === 'sulfur')
    assertExists(mine, 'One landscape is a sulfur mine')
    const other = spaces.find(({ spaceId }) => spaceId !== mine.spaceId)
    assertExists(other, 'The seat is asked about two')
    const seatEnd = (playerId: string) => expect.objectContaining({ kind: 'seat', playerId })
    return {
        session,
        mine,
        other,
        plate: seatEnd(seat),
        ruler: seatEnd(ruler),
        barrel: { kind: 'barrel', playerId: seat }
    }
}

async function press(session: FeudumGameSession, spaceId: SpaceId, way: CollectStep['press']) {
    await session.pressCollect(spaceId, way)
    await settled(session)
}

describe('R-4.3.4 Contract, Round end: what a landscape gives flies as its chip is pressed', () => {
    it('to the plate, the barrel and the ruler; back with Undo; and one left flies none', async () => {
        const { session, mine, other, plate, ruler, barrel } = await collecting('dawn-collect-mine')
        const flown = vi.spyOn(session.flightAnimator, 'playApart')
        const last = () => flown.mock.calls.at(-1)?.[0].flights ?? []
        await press(session, mine.spaceId, 'barrel')
        expect(flown).not.toHaveBeenCalled()
        await press(session, mine.spaceId, 'take')
        expect(flown).toHaveBeenCalledTimes(1)
        const { kept, paid } = mine
        const places = [...Array(kept - 1).fill(plate), barrel, ...Array(paid).fill(ruler)]
        expect(ends(last(), 'to')).toHaveLength(places.length)
        expect(ends(last(), 'to')).toEqual(expect.arrayContaining(places))
        await session.undo()
        await settled(session)
        expect(flown).toHaveBeenCalledTimes(2)
        expect(ends(last(), 'from')).toHaveLength(places.length)
        expect(ends(last(), 'from')).toEqual(expect.arrayContaining(places))
        await press(session, other.spaceId, 'leave')
        expect(flown).toHaveBeenCalledTimes(2)
    })

    it('the send flies the last chip’s alone, and nothing when the last is left', async () => {
        for (const way of ['take', 'leave'] as const) {
            const { session, mine, other } = await collecting('dawn-collect-mine')
            const planned = vi.spyOn(session.flightAnimator, 'plan')
            await press(session, other.spaceId, 'take')
            await press(session, mine.spaceId, way)
            const at = planned.mock.calls.findIndex(
                ([{ action }]) => action?.type === ActionType.CollectLandscapes
            )
            const sent = planned.mock.results.at(at)
            assertExists(at < 0 ? undefined : sent, 'The send is planned')
            const flights: readonly Flight[] = sent?.type === 'return' ? sent.value.flights : []
            expect(ends(flights, 'to')).toHaveLength(way === 'take' ? mine.kept + mine.paid : 0)
            host?.close()
        }
    })

    it('the plate’s count, the barrel’s and the ruler’s goods change with the press, and back with Undo', async () => {
        const { session, mine } = await collecting('dawn-collect-mine')
        const read = () =>
            session.shownState.players
                .slice(0, 2)
                .map(({ goods, barrel }) => ({ sulfur: goods.sulfur, barrel }))
        const [seat, ruler] = read()
        await press(session, mine.spaceId, 'barrel')
        expect(read()).toEqual([seat, ruler])
        await press(session, mine.spaceId, 'take')
        expect(read()).toEqual([
            { sulfur: seat.sulfur + mine.kept - 1, barrel: seat.barrel + 1 },
            { sulfur: ruler.sulfur + mine.paid, barrel: ruler.barrel }
        ])
        await session.undo()
        expect(read()).toEqual([seat, ruler])
    })
})
