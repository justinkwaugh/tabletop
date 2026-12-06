import type { GameAction } from '@tabletop/common'
import { isAdjustMarket, isShip, type HydratedLwGameState } from '@tabletop/locomotive-werks'

// Where each player stands in the selling round in progress, as the Player Order strip shows it.
export enum OrderMark {
    // Before the seller: sold in this selling round, held everything, or was passed over.
    Sold = 'sold',
    Held = 'held',
    Passed = 'passed',
    // The player selling now.
    Now = 'now',
    // After the seller: the first still to take a turn, the others still to take one, and those
    // with no turn left in this selling round.
    Next = 'next',
    Waiting = 'waiting',
    Passes = 'passes'
}

// `auto`: still to take a turn, which the engine will take for them.
export type OrderEntry = { playerId: string; mark: OrderMark; auto: boolean }

// The strip, in Player Order, from the Game State and the actions recorded this round. Who is still
// to take a turn comes from the engine; empty while no selling turn is in progress.
export function sellingOrder(
    state: HydratedLwGameState,
    actions: readonly GameAction[],
    buyAndShip: boolean
): OrderEntry[] {
    const round = state.sellingRound
    const seller = state.turnManager.currentTurn()?.playerId
    const order = state.turnManager.turnOrder
    if (!round || seller === undefined || !order.includes(seller)) {
        return []
    }
    const roundStart = actions.findLastIndex((action) => isAdjustMarket(action)) + 1
    const turns = actions
        .slice(roundStart)
        .filter(isShip)
        .filter((ship) => ship.metadata?.sellingRound === round.number)
    const sellerAt = order.indexOf(seller)
    let nextGiven = false
    return order.map((playerId, index): OrderEntry => {
        if (index < sellerAt) {
            const turn = turns.find((ship) => ship.playerId === playerId)
            const mark = !turn
                ? OrderMark.Passed
                : (turn.metadata?.shipments.length ?? 0) > 0
                  ? OrderMark.Sold
                  : OrderMark.Held
            return { playerId, mark, auto: false }
        }
        if (index === sellerAt) {
            return { playerId, mark: OrderMark.Now, auto: false }
        }
        if (!state.hasSellingTurn(playerId, buyAndShip)) {
            return { playerId, mark: OrderMark.Passes, auto: false }
        }
        const mark = nextGiven ? OrderMark.Waiting : OrderMark.Next
        nextGiven = true
        return { playerId, mark, auto: state.getPlayerState(playerId).autoShip === true }
    })
}
