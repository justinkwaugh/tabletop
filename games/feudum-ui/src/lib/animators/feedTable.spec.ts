import { flushSync } from 'svelte'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { assertExists } from '@tabletop/common'
import { ActionType, type PawnNumber } from '@tabletop/feudum'
import { giveTile } from '@tabletop/feudum/testing'
import type { Feed } from '$lib/model/nourishDraft.svelte.js'
import type { FeudumGameSession } from '$lib/model/session.svelte.js'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import {
    atNourishingTogether,
    fillBarrel,
    holdFood,
    threePawns
} from '$lib/testing/followUpTable.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { hydrated } from '$lib/testing/sessionSteps.js'
import { FeedTable } from './feedTable.svelte.js'
import { FlightAnimator } from './flightAnimator.svelte.js'
import { planMeal, type Flight, type FlightEnd } from './flightPlan.js'

let host: FeudumHost | undefined

afterEach(() => {
    host?.close()
    host = undefined
})

const Stage = {
    locate: () => ({ x: 0, y: 0, size: 20 }),
    forget: () => undefined
}

const named = (end: FlightEnd) => (end.kind === 'seen' ? end.of[0] : end)

const waysOf = (flights: readonly Flight[]) =>
    flights
        .filter(({ row }) => row === 'goods')
        .map(({ face, from, legs }) => ({
            good: face.kind === 'good' ? face.good : undefined,
            from: named(from),
            to: named(legs[legs.length - 1].to)
        }))

/** R-4.10.1 */
async function hungry(fixture = 'nourish-choice') {
    const table = await fixtureNamed(fixture).build()
    host = table.host
    const session = await table.host.openSeat(table.seat)
    flushSync()
    await settled(session)
    session.flightAnimator.useStage(Stage)
    const { seat } = table
    const pawn = (n: PawnNumber) => expect.objectContaining({ piece: `pawn:${seat}:${n}` })
    return {
        session,
        seat,
        pawns: [...session.nourish.open],
        pawn,
        plate: expect.objectContaining({
            kind: 'seat',
            playerId: seat,
            part: { part: 'good', good: 'food' }
        }),
        barrel: { kind: 'barrel', playerId: seat }
    }
}

async function press(session: FeudumGameSession, n: PawnNumber, feed: Feed) {
    await session.pressFeed(n, feed)
    await settled(session)
}

describe('R-4.10.1 Contract, Round end: a meal flies as its pawn is pressed', () => {
    it('food from its cell on the plate, wine from the seat’s barrel, and each back the same way', async () => {
        const { session, seat, pawns, pawn, plate, barrel } = await hungry()
        const [n] = pawns
        const way = (good: 'food' | 'sulfur', back: boolean) =>
            waysOf(planMeal(session.gameState, seat, { n, good, back }).flights)
        expect(way('food', false)).toEqual([{ good: 'food', from: plate, to: pawn(n) }])
        expect(way('food', true)).toEqual([{ good: 'food', from: pawn(n), to: plate }])
        expect(way('sulfur', false)).toEqual([{ good: 'sulfur', from: barrel, to: pawn(n) }])
        expect(way('sulfur', true)).toEqual([{ good: 'sulfur', from: pawn(n), to: barrel }])
    })

    it('R-4.3.3 a good a tile brings comes from the tile', async () => {
        const { seat, pawns, pawn } = await hungry()
        assertExists(host, 'The table is built')
        const state = hydrated(host.state)
        const tileId = giveTile(state, seat)
        const { flights } = planMeal(state, seat, {
            n: pawns[0],
            good: 'food',
            back: false,
            tileId
        })
        expect(waysOf(flights)).toEqual([
            {
                good: 'food',
                from: expect.objectContaining({ part: { part: 'tile', tileId } }),
                to: pawn(pawns[0])
            }
        ])
    })

    it('one press flies one meal, Undo flies it back, and one sent home flies none', async () => {
        const { session, pawns, pawn, plate } = await hungry()
        const flown = vi.spyOn(session.flightAnimator, 'playApart')
        const last = () => waysOf(flown.mock.calls.at(-1)?.[0].flights ?? [])
        await press(session, pawns[0], 'food')
        expect(flown).toHaveBeenCalledTimes(1)
        expect(last()).toEqual([{ good: 'food', from: plate, to: pawn(pawns[0]) }])
        await session.undo()
        expect(flown).toHaveBeenCalledTimes(2)
        expect(last()).toEqual([{ good: 'food', from: pawn(pawns[0]), to: plate }])
        await press(session, pawns[0], 'unfed')
        expect(flown).toHaveBeenCalledTimes(2)
    })

    const Sends: readonly (readonly [Feed, Feed, Feed])[] = [
        ['wine', 'unfed', 'food'],
        ['food', 'unfed', 'wine'],
        ['food', 'wine', 'unfed']
    ]
    for (const feeds of Sends) {
        const last = feeds[2]
        it(`R-4.10.1 the send flies ${last === 'unfed' ? 'no meal when the last pawn goes home' : `the last pawn’s ${last} alone`}`, async () => {
            const { session, pawns, pawn, plate, barrel } = await hungry()
            const planned = vi.spyOn(session.flightAnimator, 'plan')
            for (const [index, feed] of feeds.entries()) {
                await press(session, pawns[index], feed)
            }
            const at = planned.mock.calls.findIndex(
                ([{ action }]) => action?.type === ActionType.Nourish
            )
            const sent = planned.mock.results.at(at)
            assertExists(at < 0 ? undefined : sent, 'The send is planned')
            expect(waysOf(sent?.type === 'return' ? sent.value.flights : [])).toEqual(
                last === 'unfed'
                    ? []
                    : [
                          {
                              good: last === 'food' ? 'food' : 'sulfur',
                              from: last === 'food' ? plate : barrel,
                              to: pawn(pawns[2])
                          }
                      ]
            )
        })
    }

    /** R-4.3.3 */
    async function withFood({ session, seat }: Awaited<ReturnType<typeof hungry>>) {
        const [tileId] = session.gameState.getPlayerState(seat).regionTiles
        const pays = () =>
            (session.ownPlate?.cells ?? []).flatMap((cell) =>
                cell.kind === 'tile' && cell.tileId === tileId ? (cell.pays ?? []) : []
            )
        await session.pressTilePays(pays()[0])
        const food = session.ownPlate?.goods?.find(({ good }) => good === 'food')
        assertExists(food, 'R-4.3.3 The tile could bring food')
        await session.pressDraftChoice(food)
        await settled(session)
        const tile = expect.objectContaining({ part: { part: 'tile', tileId } })
        return { tileId, tile, pays }
    }

    it('R-4.3.3 a tile’s food flies from it to its pawn at the press, and back as the tile is taken off', async () => {
        const table = await hungry('nourish-one-tile')
        const { session, pawns, pawn } = table
        const { tile, pays } = await withFood(table)
        const flown = vi.spyOn(session.flightAnimator, 'playApart')
        const last = () => waysOf(flown.mock.calls.at(-1)?.[0].flights ?? [])
        await press(session, pawns[0], 'food')
        await press(session, pawns[1], 'food')
        expect(last()).toEqual([{ good: 'food', from: tile, to: pawn(pawns[1]) }])
        await session.pressTilePays(pays()[0])
        expect(flown).toHaveBeenCalledTimes(3)
        expect(last()).toEqual([{ good: 'food', from: pawn(pawns[1]), to: tile }])
    })

    it.each([
        {
            when: 'fed the last pawn: the food flies from it as it fades',
            feeds: ['food', 'unfed', 'food']
        },
        { when: 'fed an earlier one: it fades alone', feeds: ['food', 'food', 'unfed'] }
    ] as const)('R-4.3.3 at the send a tile that $when', async ({ feeds }) => {
        const table = await hungry('nourish-one-tile')
        const { session, pawns, pawn, seat } = table
        const { tileId, tile } = await withFood(table)
        const stood: unknown[] = []
        const stands = () =>
            stood.push(session.ownPlate?.cells.find(({ kind }) => kind === 'tile')?.pays)
        const plan = session.flightAnimator.plan.bind(session.flightAnimator)
        const planned = vi.spyOn(session.flightAnimator, 'plan').mockImplementation((change) => {
            if (change.action?.type === ActionType.Nourish) {
                stands()
            }
            return plan(change)
        })
        for (const [index, feed] of feeds.entries()) {
            if (index === 2) {
                const send = session.pressFeed(pawns[index], feed)
                stands()
                await send
                await settled(session)
            } else {
                await press(session, pawns[index], feed)
            }
        }
        const at = planned.mock.calls.findIndex(
            ([{ action }]) => action?.type === ActionType.Nourish
        )
        const sent = planned.mock.results.at(at)
        assertExists(at < 0 ? undefined : sent, 'The send is planned')
        const flights = sent?.type === 'return' ? sent.value.flights : []
        const last = feeds[2] === 'food'
        expect(waysOf(flights)).toEqual(
            last ? [{ good: 'food', from: tile, to: pawn(pawns[2]) }] : []
        )
        expect(flights.filter(({ row }) => row === 'tiles').map(({ from }) => from)).toEqual([tile])
        const held = {
            label: expect.stringContaining('tile pays 1 food'),
            does: 'pays 1 food',
            brings: 'food',
            ...(last ? {} : { eaten: true })
        }
        expect(stood).toEqual([held, held])
        expect(session.gameState.getPlayerState(seat).regionTiles).not.toContain(tileId)
    })

    it('with reduced motion nothing flies, and the plate’s count changes with the press', async () => {
        const { session, pawns, seat } = await hungry()
        const flights = new FlightAnimator(() => true)
        flights.useStage(Stage)
        const table = new FeedTable({
            draft: session.nourish,
            flights,
            tallies: session.plateTallies,
            playerId: () => seat,
            state: () => session.gameState,
            decision: () => 'here'
        })
        const food = () => session.ownPlate?.cells.find(({ key }) => key === 'good:food')?.shown
        expect(food()).toBe('1')
        table.press(() => session.nourish.feed(pawns[0], 'food'))
        expect(flights.flights).toEqual([])
        expect(food()).toBe('0')
        expect(session.plateTallies.tagOf(seat, 'good:food')?.change).toBe(-1)
    })
})

it('Contract, Round end: a sent meal taken back is asked for afresh, every hungry pawn in the frame', async () => {
    const table = await atNourishingTogether((state, { seat, other }) => {
        for (const playerId of [seat, other]) {
            threePawns(state, playerId)
            holdFood(state, playerId, 1)
            fillBarrel(state, playerId, 1)
        }
    })
    host = table.host
    const { session } = table
    const pawns = [...session.nourish.open]
    for (const [index, feed] of (['food', 'wine', 'unfed'] as const).entries()) {
        await press(session, pawns[index], feed)
    }
    expect(session.nourishPanel).toBeUndefined()
    await session.undo()
    await settled(session)
    expect(session.nourish.open).toEqual(pawns)
    expect(session.feedTable.aim).toBeUndefined()
})
