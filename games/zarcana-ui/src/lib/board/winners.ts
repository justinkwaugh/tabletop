import { asPyramidColor, type Winner } from '@tabletop/card-territory-ui'
import { MachineState, type HydratedZarcanaGameState, type Territory } from '@tabletop/zarcana'

// The winners of a scored game and the territories they hold. Colours level on the best score share
// it. A game called or conceded has a result, but was never scored.
export function winnersOf(state: HydratedZarcanaGameState): Winner[] {
    if (state.machineState !== MachineState.EndOfGame) return []
    const worth = (territory: Territory) => {
        const cardId = state.board.faceUpCard(territory)
        return cardId === undefined ? 0 : state.cardValue(cardId)
    }
    return state.factions
        .filter((faction) => state.winningPlayerIds.includes(faction.playerId))
        .map((faction) => ({
            color: asPyramidColor(faction.color),
            held: state.board.territories
                .filter((territory) => state.board.controls(faction.id, territory))
                .map((territory) => ({ space: territory, value: worth(territory) }))
        }))
}
