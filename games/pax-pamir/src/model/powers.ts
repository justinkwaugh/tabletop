import { Capability } from '../components/khyberKnives.js'
import { REGIONS, Region } from '../components/regions.js'
import type { HydratedPaxGameState, SpySeat } from './gameState.js'
import { isActing, standardProblem } from './limits.js'
import { costProblem } from './specials.js'

// The capabilities that are standard actions, and what they need.

export const CONSCRIPTS = 2
export const RECRUIT_COST = 2
export const HIDING_COST_PER_RANK = 2
export const TERROR_RUPEES = 2
export const KOH_I_NOOR_COST = 2
export const OUTREACH_REGIONS: readonly Region[] = [Region.Herat, Region.Kandahar]

export function hidingCost(state: HydratedPaxGameState, cardId: number): number {
    return state.rankOf(cardId) * HIDING_COST_PER_RANK
}

// The spies of other players on a player's own cards.
export function intruders(state: HydratedPaxGameState, playerId: string): SpySeat[] {
    return state.players
        .filter((player) => player.playerId !== playerId)
        .flatMap((player) => state.spySeats(player.playerId))
        .filter(({ ownerId }) => ownerId === playerId)
}

// Rupees Terror Tactics can take out of the game: everybody else's and the market's.
export function rupeesAbroad(state: HydratedPaxGameState, playerId: string): number {
    const held = state.players
        .filter((player) => player.playerId !== playerId)
        .reduce((sum, { rupees }) => sum + rupees, 0)
    return state.market.flat().reduce((sum, card) => sum + (card?.rupees ?? 0), held)
}

export function terrorRupees(state: HydratedPaxGameState, playerId: string): number {
    return Math.min(TERROR_RUPEES, rupeesAbroad(state, playerId))
}

// Why a player cannot take the action a capability gives them.
export function powerProblem(
    state: HydratedPaxGameState,
    playerId: string,
    capability: Capability
): string | undefined {
    return standardProblem(state, playerId) ?? powerShortage(state, playerId, capability)
}

// What a capability lacks to be used, whatever the turn stands at.
export function powerShortage(
    state: HydratedPaxGameState,
    playerId: string,
    capability: Capability
): string | undefined {
    const player = state.getPlayerState(playerId)
    if (!player.commands(capability)) return 'You have no such capability awake'
    switch (capability) {
        case Capability.Conscription:
            return REGIONS.some((region) => state.tribes(region, playerId) > 0)
                ? undefined
                : 'You have no tribe to conscript'
        case Capability.GhilzaiOutreach:
        case Capability.SpyRecruiter:
            if (capability === Capability.SpyRecruiter && player.tableau.length === 0) {
                return 'You have no card for a spy'
            }
            return costProblem(state, playerId, RECRUIT_COST)
        case Capability.Hiding:
            if (player.tableau.length === 0) return 'You have no card to hide'
            return player.tableau.every(({ cardId }) =>
                costProblem(state, playerId, hidingCost(state, cardId))
            )
                ? 'You cannot pay to hide any of your cards'
                : undefined
        case Capability.Dungeon:
            return intruders(state, playerId).length > 0
                ? undefined
                : 'There is no other player’s spy on your cards'
        case Capability.TerrorTactics:
            if (state.spySeats(playerId).length === 0) return 'You have no spy to send'
            return terrorRupees(state, playerId) > 0 ? undefined : 'Nobody has a rupee to lose'
        default:
            return 'That capability is no action'
    }
}

export function availablePowers(state: HydratedPaxGameState, playerId: string): Capability[] {
    return (state.getPlayerState(playerId).capabilities ?? [])
        .map(({ cardId }) => cardId)
        .filter((capability) => powerProblem(state, playerId, capability) === undefined)
}

export function releaseProblem(state: HydratedPaxGameState, playerId: string): string | undefined {
    return isActing(state, playerId)
        ? releaseShortage(state, playerId)
        : 'It is not your turn to act'
}

export function releaseShortage(state: HydratedPaxGameState, playerId: string): string | undefined {
    const { prisoners, tableau } = state.getPlayerState(playerId)
    if (!prisoners || prisoners.length === 0) return 'You have no prisoners'
    return tableau.length === 0 ? 'You have no card to release a spy to' : undefined
}

// Koh-i-Noor wakes when its owner pays for it, in their own turn and without an action.
export function kohINoorProblem(state: HydratedPaxGameState, playerId: string): string | undefined {
    return isActing(state, playerId)
        ? kohINoorShortage(state, playerId)
        : 'It is not your turn to act'
}

export function kohINoorShortage(
    state: HydratedPaxGameState,
    playerId: string
): string | undefined {
    const card = state
        .getPlayerState(playerId)
        .capabilities?.find(({ cardId }) => cardId === Capability.KohINoor)
    if (!card) return 'You do not have Koh-i-Noor'
    return card.awake ? 'Koh-i-Noor is paid for' : costProblem(state, playerId, KOH_I_NOOR_COST)
}
