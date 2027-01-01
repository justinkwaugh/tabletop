import { cardTurnSeat, type HydratedFeudumGameState } from '@tabletop/feudum'
import {
    combatTarget,
    fightersOf,
    type BoardOffer,
    type BoardTarget,
    type BoardTargetOffer,
    type BoardViewer
} from './boardOffer.js'

/**
 * R-4.8 Read from the State's combat alone, so the rings tell nothing of the asked seat's hand
 * (R-3.14-H1).
 */
export function withWatchedFight(
    offer: BoardOffer,
    state: HydratedFeudumGameState,
    {
        viewerId,
        viewingHistory,
        fightOver
    }: Pick<BoardViewer, 'viewerId' | 'viewingHistory'> & {
        /** The Actions replayed so far have ended the fight the State still shows. */
        readonly fightOver: boolean
    }
): BoardOffer {
    const { combat } = state.flow
    const attackerId = cardTurnSeat(state)
    if (
        !combat ||
        fightOver ||
        viewingHistory ||
        attackerId === undefined ||
        attackerId === viewerId ||
        (viewerId !== undefined && state.activePlayerIds.includes(viewerId))
    ) {
        return offer
    }
    const ring = (target: BoardTarget, seatId: string): [BoardTarget, BoardTargetOffer] => [
        target,
        { role: 'being-decided', seatId }
    ]
    return {
        ...offer,
        targets: new Map([
            ...offer.targets,
            ...fightersOf(state, attackerId, combat.spaceId).map((target) =>
                ring(target, attackerId)
            ),
            ring(combatTarget(combat), combat.defenderId)
        ])
    }
}
