import { WritLimit } from '../data/writs.js'
import { MachineState } from '../definition/states.js'
import type { HydratedFeudumGameState } from './gameState.js'
import { cardTurnSeat } from './turns.js'

export type AtWillWindow =
    'before-card' | 'mid-card' | 'hand-selection' | 'nourishing' | 'writ-limit'

/** R-4.4-H1 A mandate's one window more: off its turn, where play waits on the seat alone. */
export type MandateWindow = AtWillWindow | 'off-turn'

/** R-4.4-H1 The turn seat's own steps between its card and the card's end. */
const MidCardStates: readonly MachineState[] = [
    MachineState.KeepingWrits,
    MachineState.PlacingDisc,
    MachineState.InspectingHarvest,
    MachineState.CommittingAttack
]

/** R-4.4-H1, R-3.1-H1, R-4.10-H4, R-4.4-H5 While play waits on another seat, the turn seat waits too. */
export function atWillWindow(
    state: HydratedFeudumGameState,
    playerId: string
): AtWillWindow | undefined {
    const { selection, nourish } = state.flow
    const turnSeat = cardTurnSeat(state)
    if (MidCardStates.includes(state.machineState)) {
        return turnSeat === playerId ? 'mid-card' : undefined
    }
    switch (state.machineState) {
        case MachineState.PlayingCards:
            return turnSeat === playerId ? 'before-card' : undefined
        case MachineState.SelectingHands:
            return selection && !selection.finalised.includes(playerId)
                ? 'hand-selection'
                : undefined
        case MachineState.Nourishing:
            return nourish?.pending.includes(playerId) ? 'nourishing' : undefined
        case MachineState.DiscardingWrits:
            return turnSeat === playerId && writsOverLimit(state, playerId)
                ? 'writ-limit'
                : undefined
        default:
            return undefined
    }
}

/** R-4.4-H1 Off its turn the seat play waits on: over the writ limit, or asked for Royal Immunity. */
const OffTurnMandateStates: readonly MachineState[] = [
    MachineState.DiscardingWrits,
    MachineState.AwaitingImmunity
]

/**
 * R-4.4-H1, R-4.4-H9 Every at-will window, and off the seat's turn where play waits on it alone and
 * the turn seat has nothing left that the mandate could change.
 */
export function mandateWindow(
    state: HydratedFeudumGameState,
    playerId: string
): MandateWindow | undefined {
    const window = atWillWindow(state, playerId)
    if (window) {
        return window
    }
    const { turn, combat } = state.flow
    const offTurn =
        OffTurnMandateStates.includes(state.machineState) &&
        cardTurnSeat(state) !== playerId &&
        state.activePlayerIds.length === 1 &&
        state.activePlayerIds[0] === playerId &&
        (turn?.followUps.length ?? 0) === 0 &&
        !combat
    return offTurn ? 'off-turn' : undefined
}

/** R-4.2.2, R-4.2-H3 */
export function inOwnTurnWindow(state: HydratedFeudumGameState, playerId: string): boolean {
    const window = atWillWindow(state, playerId)
    return window === 'before-card' || window === 'mid-card' || window === 'writ-limit'
}

const NotYourTurn = "It isn't your turn."

/** R-4.4-H1 Why an at-will action is refused for the moment, if it is. */
export function reasonNoAtWillWindow(
    state: HydratedFeudumGameState,
    playerId: string
): string | undefined {
    return atWillWindow(state, playerId) ? undefined : NotYourTurn
}

/** R-4.4-H1 Why a mandate is refused for the moment, if it is. */
export function reasonNoMandateWindow(
    state: HydratedFeudumGameState,
    playerId: string
): string | undefined {
    return mandateWindow(state, playerId) ? undefined : NotYourTurn
}

/** R-4.4.4, R-4.4-H9 Every writ held counts; no seat may hold more at any time. */
export function writsOverLimit(state: HydratedFeudumGameState, playerId: string): boolean {
    return state.getPlayerState(playerId).writCount > WritLimit
}

/** R-4.4.4 The seat to discard down first: the turn player, then the others in turn order. */
export function seatOverLimit(state: HydratedFeudumGameState): string | undefined {
    const { turnOrder } = state.turnManager
    const turnPlayerId = cardTurnSeat(state)
    const start = turnPlayerId ? Math.max(turnOrder.indexOf(turnPlayerId), 0) : 0
    return [...turnOrder.slice(start), ...turnOrder.slice(0, start)].find((playerId) =>
        writsOverLimit(state, playerId)
    )
}
