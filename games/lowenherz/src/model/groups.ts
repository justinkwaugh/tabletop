import { assertExists, type PlayerAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { LowenherzProjectedState } from './gameState.js'

export function simultaneousGroupId(
    state: LowenherzProjectedState,
    { type }: Pick<PlayerAction, 'type'>
): string | undefined {
    return type === ActionType.SubmitDuelBid ? duelRoundId(state) : undefined
}

function duelRoundId({ duel, actionDeckBacks }: LowenherzProjectedState): string | undefined {
    if (duel === undefined) return undefined
    assertExists(actionDeckBacks, 'Everybody can count the cards left')
    return `duel-${actionDeckBacks.length}-${duel.slot}-${duel.tieCount}`
}
