import type { HydratedFeudumGameState } from './gameState.js'
import { barrelRoom } from './supply.js'

/** R-4.10-H2 Sulfur the seat's input couldn't name: with room in its barrel, the seat is asked. */
export function askToStoreSulfur(
    state: HydratedFeudumGameState,
    playerId: string,
    gained: number
): void {
    if (gained === 0 || barrelRoom(state, playerId) === 0) {
        return
    }
    const amount = gained + sulfurToStore(state, playerId)
    const asked = [...othersToStore(state, playerId), { playerId, amount }]
    const { turnOrder } = state.turnManager
    state.flow.sulfurToStore = asked.toSorted(
        (a, b) => turnOrder.indexOf(a.playerId) - turnOrder.indexOf(b.playerId)
    )
}

export function sulfurToStore(state: HydratedFeudumGameState, playerId: string): number {
    return state.flow.sulfurToStore?.find((seat) => seat.playerId === playerId)?.amount ?? 0
}

export function seatsStoringSulfur(state: HydratedFeudumGameState): string[] {
    return (state.flow.sulfurToStore ?? []).map(({ playerId }) => playerId)
}

export function clearSulfurAsk(state: HydratedFeudumGameState, playerId: string): void {
    const others = othersToStore(state, playerId)
    state.flow.sulfurToStore = others.length > 0 ? others : undefined
}

/** R-4.10-H2 Its own collection can fill the barrel while it is asked: nothing is left to choose. */
export function dropAskIfBarrelFull(state: HydratedFeudumGameState, playerId: string): void {
    if (barrelRoom(state, playerId) === 0) {
        clearSulfurAsk(state, playerId)
    }
}

function othersToStore(state: HydratedFeudumGameState, playerId: string) {
    return (state.flow.sulfurToStore ?? []).filter((seat) => seat.playerId !== playerId)
}
