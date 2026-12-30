import {
    assertExists,
    BaseGameInitializer,
    type Game,
    type GameInitializer,
    HydratedTurnManager,
    Prng,
    shuffle,
    type StartingPositionAssignment,
    type UninitializedGameState
} from '@tabletop/common'
import { POPULARITY_START } from '../components/setup.js'
import { tilesInPlay } from '../components/tiles.js'
import { type CannesProjectedState, HydratedCannesGameState } from '../model/gameState.js'
import { newPlayerState } from '../model/playerState.js'
import { CannesColors } from './colors.js'
import { optionsFromConfig } from './config.js'
import { MachineState } from './states.js'

export class CannesGameInitializer
    extends BaseGameInitializer<CannesProjectedState, HydratedCannesGameState>
    implements GameInitializer<CannesProjectedState, HydratedCannesGameState>
{
    readonly supportsStartingPositions = true

    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedCannesGameState {
        assertExists(state.protectedPrng, 'The tiles are shuffled from the protected stream')
        const prng = new Prng(state.prng)
        const colors = [...CannesColors]
        shuffle(colors, prng.random)
        const turnManager = HydratedTurnManager.generate(
            game.players.map((player, index) => newPlayerState(player.id, colors[index])),
            prng.random,
            assignment
        )
        turnManager.seriesKeeps = 'latest'
        const { turnOrder } = turnManager

        const tileIds = tilesInPlay(turnOrder.length).map(({ id }) => id)
        shuffle(tileIds, new Prng(state.protectedPrng).random)

        const hydrated = new HydratedCannesGameState(
            Object.assign(state, {
                players: turnOrder.map((playerId, seat) => newPlayerState(playerId, colors[seat])),
                machineState: MachineState.LayingTiles,
                turnManager,
                options: optionsFromConfig(game.config),
                tiles: [],
                cigars: [],
                drawPile: { items: tileIds, remaining: tileIds.length },
                discardPile: { items: [], remaining: 0 },
                popularity: {
                    action: POPULARITY_START,
                    girlie: POPULARITY_START,
                    sciFi: POPULARITY_START
                },
                turn: { tiles: 0, rods: 0, supplied: [] }
            })
        )
        hydrated.turnManager.startTurn(turnOrder[0], 0)
        hydrated.drawHand(turnOrder[0])
        return hydrated
    }
}
