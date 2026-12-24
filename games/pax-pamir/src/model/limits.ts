import { cardDefinition, isTopple } from '../components/cards.js'
import { MODE_OF_ACTION, SpecialAction } from '../components/modes.js'
import { MachineState } from '../definition/states.js'
import type { HydratedPaxGameState } from './gameState.js'
import { purchasePrice, slotOf } from './market.js'
import type { HydratedPaxPlayerState } from './playerState.js'
import { AskKind } from './tasks.js'
import { taxProblem } from './tax.js'
import type { Region } from '../components/regions.js'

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

export function specialProblem(
    state: HydratedPaxGameState,
    playerId: string,
    cardId: number,
    action: SpecialAction
): string | undefined {
    if (!isActing(state, playerId)) return 'It is not your turn to act'
    const player = state.getPlayerState(playerId)
    if (player.tableauCard(cardId) === undefined) return 'That card is not in your tableau'
    if (!cardDefinition(cardId).actions.includes(action)) return 'That card has no such action'
    if (state.turn.used.includes(cardId)) return 'That card has already acted this turn'
    if (!isFree(state, action) && state.turn.actionsLeft === 0) return 'You have no actions left'
    return action === SpecialAction.Tax ? taxProblem(state, playerId, cardId) : undefined
}

export function spendAction(state: HydratedPaxGameState, free = false) {
    if (!free) state.turn.actionsLeft -= 1
    state.turn.taken += 1
}

export function spendSpecial(state: HydratedPaxGameState, cardId: number, action: SpecialAction) {
    spendAction(state, isFree(state, action))
    state.turn.used.push(cardId)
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
    return isToppleOrRoom(player, cardId) ? undefined : 'You have no room in your hand'
}

function isToppleOrRoom(player: HydratedPaxPlayerState, cardId: number): boolean {
    return isTopple(cardId) || player.hasRoomInHand()
}

export type Toll = { playerId: string; amount: number; tribes: number }

// Rule E4.3: a rupee for each tribe of another player's in the card's region, unless its owner
// has agreed to take less this turn.
export function tollsIn(state: HydratedPaxGameState, playerId: string, region: Region): Toll[] {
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

export function playProblem(
    state: HydratedPaxGameState,
    playerId: string,
    cardId: number
): string | undefined {
    const problem = standardProblem(state, playerId)
    if (problem) return problem
    const player = state.getPlayerState(playerId)
    if (!player.hand.includes(cardId)) return 'That card is not in your hand'
    return player.rupees < tollTotal(state, playerId, cardDefinition(cardId).region)
        ? 'You cannot pay the tribes there'
        : undefined
}
