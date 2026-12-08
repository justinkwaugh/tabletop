import type { GameAction } from '@tabletop/common'
import {
    MachineState,
    isAdjustMarket,
    isDevelop,
    isExpandCapacity,
    isPassDevelopment,
    isShip,
    type HydratedLwGameState
} from '@tabletop/locomotive-werks'

// Where each player stands in the turn in progress, as the Player Order strip shows it.
export enum OrderMark {
    // Before the seller: sold in this selling round, held everything, or was passed over. Before
    // the player developing or buying: developed, bought, or under Buy and Ship sold; passed
    // (developed or bought nothing, or held everything); or was passed over (skipped).
    Sold = 'sold',
    Developed = 'developed',
    Bought = 'bought',
    Held = 'held',
    Passed = 'passed',
    Skipped = 'skipped',
    // The player acting now.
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

// What a seat before the player acting did in the phase, from its actions there: none means the
// engine passed it over.
function phaseMark(own: readonly GameAction[]): OrderMark {
    if (own.length === 0) {
        return OrderMark.Skipped
    }
    if (own.some((action) => isShip(action) && (action.metadata?.shipments.length ?? 0) > 0)) {
        return OrderMark.Sold
    }
    if (own.some(isDevelop)) {
        return OrderMark.Developed
    }
    if (own.some((action) => isExpandCapacity(action) && action.purchases.length > 0)) {
        return OrderMark.Bought
    }
    return OrderMark.Passed
}

// The strip in Locomotive Development and Production Capacity, from the Game State and this round's
// actions. Who still has a turn in the phase comes from the engine; empty in any other phase.
export function phaseOrder(
    state: HydratedLwGameState,
    actions: readonly GameAction[],
    buyAndShip: boolean
): OrderEntry[] {
    const developing = state.machineState === MachineState.Developing
    if (!developing && state.machineState !== MachineState.ExpandingCapacity) {
        return []
    }
    const actor = state.turnManager.currentTurn()?.playerId
    const order = state.turnManager.turnOrder
    if (actor === undefined || !order.includes(actor)) {
        return []
    }
    const roundStart = actions.findLastIndex((action) => isAdjustMarket(action)) + 1
    const turns = actions
        .slice(roundStart)
        .filter((action) =>
            developing
                ? isDevelop(action) || isPassDevelopment(action)
                : isExpandCapacity(action) || isShip(action)
        )
    const actorAt = order.indexOf(actor)
    let nextGiven = false
    return order.map((playerId, index): OrderEntry => {
        if (index < actorAt) {
            const own = turns.filter((action) => action.playerId === playerId)
            return { playerId, mark: phaseMark(own), auto: false }
        }
        if (index === actorAt) {
            return { playerId, mark: OrderMark.Now, auto: false }
        }
        const turnAhead = developing
            ? state.hasDevelopmentTurn(playerId)
            : state.hasCapacityTurn(playerId, buyAndShip)
        if (!turnAhead) {
            return { playerId, mark: OrderMark.Passes, auto: false }
        }
        const mark = nextGiven ? OrderMark.Waiting : OrderMark.Next
        nextGiven = true
        return { playerId, mark, auto: false }
    })
}
