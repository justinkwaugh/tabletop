import { cardDefinition } from '../components/cards.js'
import { Capability } from '../components/khyberKnives.js'
import { SpecialAction } from '../components/modes.js'
import { GIFTS } from '../components/setup.js'
import type { HydratedPaxGameState } from './gameState.js'
import { specialProblem } from './limits.js'
import { marketSlots } from './market.js'
import { CONSOLIDATE_COST_PER_UNIT, REGIME_CHANGE_COST, wazirsOf } from './wazirs.js'
import { WAZIRS } from '../components/wazirs.js'
import type { Region } from '../components/regions.js'

export const ASSASSINATION_COST = 2
export const BRIBE_COST_PER_RANK = 2

export function costProblem(
    state: HydratedPaxGameState,
    playerId: string,
    cost: number
): string | undefined {
    if (state.getPlayerState(playerId).rupees < cost) return `That costs ${cost} rupees`
    return marketSlots(state.market).length < cost
        ? 'The market has too few cards to take the payment'
        : undefined
}

export function hasSpyOn(state: HydratedPaxGameState, playerId: string, cardId: number): boolean {
    return state.spySeats(playerId).some(({ card }) => card.cardId === cardId)
}

export function bribeCost(state: HydratedPaxGameState, cardId: number): number {
    return state.rankOf(cardId) * BRIBE_COST_PER_RANK
}

export function bribeProblem(
    state: HydratedPaxGameState,
    playerId: string,
    targetId: number
): string | undefined {
    if (!hasSpyOn(state, playerId, targetId)) return 'You need a spy on that card'
    const owner = state.ownerOf(targetId)
    if (owner?.playerId === playerId) return 'That card is already yours'
    if (owner?.commands(Capability.Propaganda))
        return 'Propaganda keeps that card from being bribed'
    return costProblem(state, playerId, bribeCost(state, targetId))
}

export function assassinationProblem(
    state: HydratedPaxGameState,
    playerId: string,
    targetId: number
): string | undefined {
    if (!hasSpyOn(state, playerId, targetId)) return 'You need a spy on that card'
    return costProblem(state, playerId, ASSASSINATION_COST)
}

export function giftProblem(
    state: HydratedPaxGameState,
    playerId: string,
    gift: number
): string | undefined {
    if (!GIFTS.includes(gift)) return 'There is no such gift'
    if (state.getPlayerState(playerId).gifts.includes(gift))
        return 'You have bought that gift already'
    return costProblem(state, playerId, gift)
}

// A card's own action, or one of a Wazir's that it hosts.
export type CardAction = { cardId: number; action: SpecialAction; wazir?: Region }

// Why a special action that needs something to act on finds nothing. The others may be taken to no
// effect.
function outletProblem(
    state: HydratedPaxGameState,
    playerId: string,
    action: SpecialAction
): string | undefined {
    const watched = state.spySeats(playerId)
    switch (action) {
        case SpecialAction.Assassinate:
            if (watched.length === 0) return 'You have no spy on any card'
            return watched.every(({ card }) => assassinationProblem(state, playerId, card.cardId))
                ? `You cannot pay the ${ASSASSINATION_COST} rupees`
                : undefined
        case SpecialAction.Bribe: {
            const others = watched.filter(({ ownerId }) => ownerId !== playerId)
            if (others.length === 0) return 'You have no spy on another player’s card'
            return others.every(({ card }) => bribeProblem(state, playerId, card.cardId))
                ? 'You cannot pay for any card your spies are on'
                : undefined
        }
        case SpecialAction.Gift:
            // Rupees may go to another player instead.
            return state.getPlayerState(playerId).rupees === 0
                ? 'You have no rupees to give'
                : undefined
        case SpecialAction.Consolidate:
            return costProblem(state, playerId, CONSOLIDATE_COST_PER_UNIT)
        case SpecialAction.RegimeChange:
            return costProblem(state, playerId, REGIME_CHANGE_COST)
        default:
            return undefined
    }
}

// Why a card's special action cannot be taken now.
export function cardActionProblem(
    state: HydratedPaxGameState,
    playerId: string,
    cardId: number,
    action: SpecialAction,
    wazir?: Region
): string | undefined {
    return (
        specialProblem(state, playerId, cardId, action, wazir) ??
        outletProblem(state, playerId, action)
    )
}

export function availableSpecials(state: HydratedPaxGameState, playerId: string): CardAction[] {
    const lent = wazirsOf(state, playerId).flatMap(({ region }) =>
        WAZIRS[region].actions.map((action) => ({ action, wazir: region }))
    )
    return state
        .getPlayerState(playerId)
        .tableau.flatMap(({ cardId }): CardAction[] => [
            ...cardDefinition(cardId).actions.map((action) => ({ cardId, action })),
            ...lent.map((each) => ({ cardId, ...each }))
        ])
        .filter(
            ({ cardId, action, wazir }) =>
                !cardActionProblem(state, playerId, cardId, action, wazir)
        )
}
