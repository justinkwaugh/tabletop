import { assertExists } from '@tabletop/common'
import { ActionType, HydratedFeudumGameState, placeMarker, type SpaceId } from '@tabletop/feudum'
import { addPawn, buildFeudum } from '@tabletop/feudum/testing'
import { flushSync } from 'svelte'
import { expect } from 'vitest'
import { seatedAtCards } from './followUpTable.js'
import { settled } from './sessionHarness.js'
import { emptySpace, giveGood, returnGoods } from './turnTable.js'

/**
 * R-3.10.1, R-4.4.1, R-3.3 One turn: 11 Explore, 12 KeepWrits, 13 AdvanceTurn with the same seat,
 * 14 Migrate.
 */
export async function playWritTurn() {
    let onto: SpaceId = 'space.desert.1'
    const table = await seatedAtCards(
        ['explore', 'migrate', 'tax'],
        (state, { seat }) => {
            onto = emptySpace(state, 'outpost')
            placeMarker(state, seat, onto)
            buildFeudum(state, seat, emptySpace(state, 'farm'))
            state.recomputeRanks()
            returnGoods(state, seat)
            addPawn(state, seat, 'knight', emptySpace(state, 'outpost'))
            giveGood(state, seat, 'food')
            giveGood(state, seat, 'food')
        },
        { pouchGood: 'sulfur', otherCards: ['tax', 'guild'] }
    )
    const { host, seat, other, session } = table
    const thirdId = host.order.find((id) => id !== seat && id !== other)
    assertExists(thirdId, 'Three seats')
    const watchers = {
        other: await host.openSeat(other),
        third: await host.openSeat(thirdId),
        spectator: await host.openSpectator()
    }
    const everyone = [session, ...Object.values(watchers)]
    await host.send(seat, { type: ActionType.Explore, revealsInfo: true, secondCard: true })
    const drawn =
        new HydratedFeudumGameState(structuredClone(host.state)).getPlayerState(seat).writsDrawn ??
        []
    expect(drawn.length).toBeGreaterThan(1)
    await host.send(seat, { type: ActionType.KeepWrits, keep: drawn.slice(0, 1) })
    const { pawns } = new HydratedFeudumGameState(structuredClone(host.state)).getPlayerState(seat)
    const free = pawns.find(({ spaceId }) => !spaceId)
    assertExists(free, 'A pawn is off the board')
    await host.send(seat, {
        type: ActionType.Migrate,
        pawn: free.n,
        onto: { character: 'monk', spaceId: onto }
    })
    for (const one of everyone) {
        await settled(one)
    }
    flushSync()
    return { ...table, ...watchers, drawn }
}
