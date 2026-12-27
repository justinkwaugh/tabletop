import { BuildingType } from '../components/buildings.js'
import type { HydratedAntiquityGameState } from './gameState.js'
import type { HexId } from './hexes.js'
import type { HydratedAntiquityPlayerState } from './playerState.js'

export function explorableHexes(
    state: HydratedAntiquityGameState,
    player: HydratedAntiquityPlayerState
): HexId[] {
    if (!player.estate.works(BuildingType.Explorer)) return []
    const zone = state.zone(player.playerId)
    return state.countryside.counters.filter((hex) => zone.has(hex))
}

export function exploreProblem(
    state: HydratedAntiquityGameState,
    player: HydratedAntiquityPlayerState,
    hex: HexId
): string | undefined {
    if (!player.estate.works(BuildingType.Explorer)) return 'You need a man at the Explorer'
    return explorableHexes(state, player).includes(hex)
        ? undefined
        : 'Choose an exploration counter in your zone of control'
}
