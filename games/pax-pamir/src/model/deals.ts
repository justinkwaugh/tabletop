import type { HydratedPaxGameState } from './gameState.js'
import { hasOwnSpyIn } from './campaign.js'
import { isActing, standardProblem } from './limits.js'
import { AskKind, type Ask } from './tasks.js'

// The same request, whatever is offered for it.
export function sameSubject(a: Ask, b: Ask): boolean {
    if (a.playerId !== b.playerId) return false
    if (a.kind === AskKind.Card || b.kind === AskKind.Card) {
        return a.kind === AskKind.Card && b.kind === AskKind.Card && a.cardId === b.cardId
    }
    return a.kind === b.kind && a.region === b.region
}

export function offered(ask: Ask): number {
    return ask.kind === AskKind.Intel ? 0 : ask.rupees
}

// What the other player has already offered to settle for, in answer to a lower price.
export function standingOffer(state: HydratedPaxGameState, ask: Ask): Ask | undefined {
    return state.turn.offers.find((offer) => sameSubject(offer, ask))
}

// The most a player who refuses can offer to settle for: less than they have offered already this
// turn, and for a card no more than the other player has.
export function dearestCounterOffer(state: HydratedPaxGameState, ask: Ask): number {
    if (ask.kind === AskKind.Intel) return 0
    const standing = standingOffer(state, ask)
    if (standing) return offered(standing) - 1
    if (ask.kind === AskKind.Toll) return state.tribes(ask.region, ask.playerId) - 1
    const askerId = state.turnPlayerId()
    return askerId === undefined ? 0 : state.getPlayerState(askerId).rupees
}

// Whether a player who refuses what is asked can offer to settle for this many rupees instead.
export function counterOfferProblem(
    state: HydratedPaxGameState,
    ask: Ask,
    rupees: number
): string | undefined {
    if (ask.kind === AskKind.Intel) return 'There is no price on what a spy knows'
    if (rupees <= ask.rupees) return 'They have offered that already'
    if (rupees <= dearestCounterOffer(state, ask)) return undefined
    if (standingOffer(state, ask)) return 'You have offered to settle for that or less already'
    return ask.kind === AskKind.Toll
        ? 'They pay that without an agreement'
        : 'They do not have that many rupees'
}

export function askProblem(
    state: HydratedPaxGameState,
    playerId: string,
    ask: Ask
): string | undefined {
    if (!isActing(state, playerId)) return 'It is not your turn to act'
    if (ask.playerId === playerId) return 'You can only ask another player'
    const owner = state.findPlayerState(ask.playerId)
    if (!owner) return 'There is no such player'
    if (state.turn.agreed.some((agreed) => sameSubject(agreed, ask))) {
        return 'They have already agreed to that this turn'
    }
    const refusal = state.turn.refused.some(
        (refused) => sameSubject(refused, ask) && offered(refused) >= offered(ask)
    )
    if (refusal) return 'They have already refused that this turn'
    const standing = standingOffer(state, ask)
    if (standing && offered(ask) > offered(standing)) return 'They would settle for less'
    const player = state.getPlayerState(playerId)
    switch (ask.kind) {
        case AskKind.Card: {
            const problem = standardProblem(state, playerId)
            if (problem) return problem
            if (!owner.hand.includes(ask.cardId)) return 'That card is not in their hand'
            if (!player.hasRoomInHand()) return 'You have no room in your hand'
            return player.rupees < ask.rupees ? 'You do not have that many rupees' : undefined
        }
        case AskKind.Toll: {
            const tribes = state.tribes(ask.region, ask.playerId)
            return ask.rupees < tribes ? undefined : 'They charge no more than that already'
        }
        case AskKind.Intel:
            if (hasOwnSpyIn(state, playerId, ask.region)) return 'You have a spy there yourself'
            return hasOwnSpyIn(state, ask.playerId, ask.region)
                ? undefined
                : 'They have no spy on a card of that region'
    }
}
