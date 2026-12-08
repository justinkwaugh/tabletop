import { assert } from '@tabletop/common'
import type { Decision } from '../components/rules.js'
import { isInEnd } from './economy.js'
import type { HydratedWabashGameState } from './gameState.js'

export function canTakeDecision(
    state: HydratedWabashGameState,
    playerId: string,
    decision: Decision
): boolean {
    return state.isTurnPlayer(playerId) && !isInEnd(state.decisions, decision)
}

// Turn: the player takes a Decision whose marker is not in End and moves it one box first;
// the Decision may then do nothing (rulings: taking a Decision and doing nothing).
export function takeDecision(
    state: HydratedWabashGameState,
    playerId: string,
    decision: Decision
): number {
    assert(state.isTurnPlayer(playerId), 'It is not your turn')
    assert(!isInEnd(state.decisions, decision), `The ${decision} marker is in End`)
    state.decisions[decision] += 1
    return state.decisions[decision]
}
