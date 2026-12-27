import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedAntiquityGameState } from './gameState.js'

// An answer to an offer depends on the offer, so it stands outside the round's group: whoever
// made the offer can then no longer undo it.
const ANSWERS: readonly ActionType[] = [ActionType.AcceptOffer, ActionType.DeclineOffer]

export function simultaneousGroupId(
    state: HydratedAntiquityGameState,
    playerId: string,
    type: ActionType
): string | undefined {
    const round = state.round()
    switch (state.machineState) {
        case MachineState.BuildingCities:
            return ANSWERS.includes(type) ? undefined : `cities-${round}`
        case MachineState.StoringGoods:
            return `stores-${round}`
        case MachineState.BuryingFamine:
            return `famine-${round}`
        case MachineState.Polluting: {
            const wave = state.getPlayerState(playerId).pollution?.wave
            return wave === undefined ? `graves-${round}` : `pollution-${round}-${wave}`
        }
        default:
            return undefined
    }
}
