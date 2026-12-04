import { assertExists } from '@tabletop/common'
import {
    MachineState,
    railroadDefinition,
    type HydratedWabashGameState
} from '@tabletop/wabash-cannonball'

// The line naming the player being waited on and their step.
export function waitingLine(
    state: HydratedWabashGameState,
    nameOf: (playerId: string) => string
): string | undefined {
    switch (state.machineState) {
        case MachineState.ShareBidding: {
            const bidderId = state.bidding().currentBidderId
            assertExists(bidderId, 'An auction under way has a bidder to act')
            return `${nameOf(bidderId)} is bidding`
        }
        case MachineState.ChoosingDecision:
            return `${nameOf(state.turnPlayerId())} is choosing a Decision`
        case MachineState.Expanding: {
            const expansion = state.expansion
            assertExists(expansion, 'An Expansion is under way')
            const short = railroadDefinition(expansion.railroadId).abbreviation
            return `${nameOf(state.turnPlayerId())} is building ${short} track`
        }
        case MachineState.ResolvingEvents:
        case MachineState.EndOfGame:
            return undefined
    }
}
