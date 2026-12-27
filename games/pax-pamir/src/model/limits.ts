import { cardDefinition, tableauDefinition } from '../components/cards.js'
import { Capability, Headline, ISOLATED_BY } from '../components/khyberKnives.js'
import { MODE_OF_ACTION, SpecialAction } from '../components/modes.js'
import { MachineState } from '../definition/states.js'
import type { HydratedPaxGameState } from './gameState.js'
import { augmentable } from './capabilities.js'
import { purchasePrice, slotOf } from './market.js'
import type { HydratedPaxPlayerState } from './playerState.js'
import { AskKind } from './tasks.js'
import { taxProblem } from './tax.js'
import { wazirIn, wazirProblem } from './wazirs.js'
import { REGION_NAMES, type Region } from '../components/regions.js'

export function isActing(state: HydratedPaxGameState, playerId: string): boolean {
    return state.machineState === MachineState.Acting && state.turnPlayerId() === playerId
}

// Rule E1.3: a special action of the regime's own mode does not count.
export function isFree(state: HydratedPaxGameState, action: SpecialAction): boolean {
    return MODE_OF_ACTION[action] === state.regime
}

export function standardProblem(state: HydratedPaxGameState, playerId: string): string | undefined {
    if (!isActing(state, playerId)) return 'It is not your turn to act'
    return state.turn.actionsLeft === 0 ? 'You have no actions left' : undefined
}

// Reputation for Cruelty makes every discard free.
export function discardProblem(state: HydratedPaxGameState, playerId: string): string | undefined {
    if (!discardsFree(state, playerId)) return standardProblem(state, playerId)
    return isActing(state, playerId) ? undefined : 'It is not your turn to act'
}

export function discardsFree(state: HydratedPaxGameState, playerId: string): boolean {
    return state.getPlayerState(playerId).commands(Capability.ReputationForCruelty)
}

// The action is the card's own, or one that the Wazir of a region lends it.
export function specialProblem(
    state: HydratedPaxGameState,
    playerId: string,
    cardId: number,
    action: SpecialAction,
    wazir?: Region
): string | undefined {
    if (!isActing(state, playerId)) return 'It is not your turn to act'
    const player = state.getPlayerState(playerId)
    if (player.tableauCard(cardId) === undefined) return 'That card is not in your tableau'
    if (wazir !== undefined) {
        const problem = wazirProblem(state, playerId, wazir, action)
        if (problem) return problem
    } else if (!cardDefinition(cardId).actions.includes(action)) {
        return 'That card has no such action'
    }
    if (state.turn.used.includes(cardId)) return 'That card has already acted this turn'
    if (!isFree(state, action) && state.turn.actionsLeft === 0) return 'You have no actions left'
    if (action === SpecialAction.Campaign && state.headline(Headline.BadWeather)) {
        return 'Bad weather keeps the armies where they are'
    }
    return action === SpecialAction.Tax ? taxProblem(state, playerId, cardId) : undefined
}

export function spendAction(state: HydratedPaxGameState, free = false) {
    if (!free) state.turn.actionsLeft -= 1
    state.turn.taken += 1
}

export function spendSpecial(
    state: HydratedPaxGameState,
    cardId: number,
    action: SpecialAction,
    region?: Region
) {
    spendAction(state, isFree(state, action))
    state.turn.used.push(cardId)
    const wazir = region === undefined ? undefined : wazirIn(state, region)
    if (wazir) wazir.hostId = cardId
}

export function buyProblem(
    state: HydratedPaxGameState,
    playerId: string,
    cardId: number
): string | undefined {
    const problem = standardProblem(state, playerId)
    if (problem) return problem
    const slot = slotOf(state.market, cardId)
    if (!slot) return 'That card is not in the market'
    if (state.turn.paid.includes(cardId)) return 'You put a rupee on that card this turn'
    const player = state.getPlayerState(playerId)
    if (player.rupees < purchasePrice(state.market, state.regime, slot)) {
        return 'You cannot afford that card'
    }
    return !goesToHand(cardId) || player.hasRoomInHand()
        ? undefined
        : 'You have no room in your hand'
}

// Topples, Headlines and Capabilities are used as they are bought.
export function goesToHand(cardId: number): boolean {
    return tableauDefinition(cardId) !== undefined
}

// Rule J7.2: why a capability cannot be tucked behind a card of the buyer's.
export function augmentProblem(player: HydratedPaxPlayerState, hostId: number): string | undefined {
    if (player.tableauCard(hostId) === undefined) return 'That card is not in your tableau'
    return augmentable(player).includes(hostId) ? undefined : 'That card has three stars already'
}

export type Toll = { playerId: string; amount: number; tribes: number }

// Rule E4.3: a rupee for each tribe of another player's in the card's region, unless its owner
// has agreed to take less this turn.
export function tollsIn(state: HydratedPaxGameState, playerId: string, region: Region): Toll[] {
    if (state.getPlayerState(playerId).commands(Capability.CharismaticCourtiers)) return []
    return state
        .playersAfter(playerId)
        .filter((ownerId) => ownerId !== playerId && state.tribes(region, ownerId) > 0)
        .map((ownerId) => {
            const tribes = state.tribes(region, ownerId)
            const agreement = state.turn.agreed.find(
                (ask) =>
                    ask.kind === AskKind.Toll && ask.playerId === ownerId && ask.region === region
            )
            const amount =
                agreement?.kind === AskKind.Toll ? Math.min(agreement.rupees, tribes) : tribes
            return { playerId: ownerId, amount, tribes }
        })
}

export function tollTotal(state: HydratedPaxGameState, playerId: string, region: Region): number {
    return tollsIn(state, playerId, region).reduce((sum, toll) => sum + toll.amount, 0)
}

export function isIsolated(state: HydratedPaxGameState, region: Region): boolean {
    return (state.headlines ?? []).some(({ cardId }) => ISOLATED_BY.get(cardId) === region)
}

export function playProblem(
    state: HydratedPaxGameState,
    playerId: string,
    cardId: number
): string | undefined {
    const problem = standardProblem(state, playerId)
    if (problem) return problem
    const player = state.getPlayerState(playerId)
    if (!player.hand.includes(cardId)) return 'That card is not in your hand'
    const { region } = cardDefinition(cardId)
    if (isIsolated(state, region)) {
        return `No card of ${REGION_NAMES[region]} can be played until the next Topple`
    }
    return player.rupees < tollTotal(state, playerId, region)
        ? 'You cannot pay the tribes there'
        : undefined
}
