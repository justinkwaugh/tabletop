import { shuffle, type ExplorationPopulation, type GameExploration } from '@tabletop/common'
import { type TileId, tilesInPlay } from '../components/tiles.js'
import type { CannesProjectedState } from '../model/gameState.js'

// The tiles a player cannot see are dealt afresh among the hidden hands and the two piles.
export class CannesGameExploration implements GameExploration<CannesProjectedState> {
    createFromCanonicalState(state: CannesProjectedState): CannesProjectedState {
        return structuredClone(state)
    }

    createFromProjectedState({
        state,
        random
    }: ExplorationPopulation<CannesProjectedState>): CannesProjectedState {
        const result = structuredClone(state)
        const seen = new Set<TileId>(result.tiles.map(({ tileId }) => tileId))
        for (const player of result.players) {
            if (player.storedTile !== undefined) seen.add(player.storedTile)
            for (const tileId of player.hand ?? []) seen.add(tileId)
        }
        const unseen = tilesInPlay(result.players.length)
            .map(({ id }) => id)
            .filter((id) => !seen.has(id))
        shuffle(unseen, random)
        for (const player of result.players) {
            player.hand ??= unseen.splice(0, player.handCount)
        }
        result.drawPile.items = unseen.splice(0, result.drawPile.remaining)
        result.discardPile.items = unseen.splice(0, result.discardPile.remaining)
        return result
    }
}
