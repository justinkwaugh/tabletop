import {
    type GameInitializer,
    type StartingPositionAssignment,
    type UninitializedGameState,
    assertExists,
    BaseGameInitializer,
    Color,
    Game,
    HydratedTurnManager,
    Prng
} from '@tabletop/common'
import { HydratedAmazonsGameState, AmazonsGameState } from '../model/gameState.js'
import { HydratedAmazonsPlayerState } from '../model/playerState.js'
import { MachineState } from './states.js'
import { setupFromConfig, WhitePlayer, whitePlayerFromConfig } from './config.js'
import { startingAmazons } from '../model/setups.js'
import { SIDES } from '../model/board.js'

export class AmazonsGameInitializer
    extends BaseGameInitializer<AmazonsGameState, HydratedAmazonsGameState>
    implements GameInitializer<AmazonsGameState, HydratedAmazonsGameState>
{
    readonly supportsStartingPositions = true

    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedAmazonsGameState {
        const prng = new Prng(state.prng)
        // The order drawn here says who plays White, so no colour is known yet; the turn
        // manager reads only the player ids, and each player gets a colour from the order below.
        const turnManager = HydratedTurnManager.generate(
            game.players.map((player) => ({ playerId: player.id, color: Color.White })),
            prng.random,
            assignment ?? this.chosenWhite(game)
        )
        turnManager.seriesKeeps = 'latest'

        const players = turnManager.turnOrder.map(
            (playerId, index) => new HydratedAmazonsPlayerState({ playerId, color: SIDES[index] })
        )

        const amazonsState = new HydratedAmazonsGameState(
            Object.assign(state, {
                players,
                machineState: MachineState.MovingAmazon,
                turnManager,
                board: { amazons: startingAmazons(setupFromConfig(game.config)), arrows: [] },
                swapped: false
            })
        )
        amazonsState.turnManager.startTurn(amazonsState.turnManager.turnOrder[0], 0)
        return amazonsState
    }

    // In a local game every seat belongs to the creator's user, so the first listed seat counts
    // as the creator's. A creator who does not play leaves White to the draw.
    private chosenWhite(game: Game): StartingPositionAssignment | undefined {
        const choice = whitePlayerFromConfig(game.config)
        const creator = game.players.find((player) => player.userId === game.ownerId)
        if (choice === WhitePlayer.Random || creator === undefined) {
            return undefined
        }
        const opponent = game.players.find((player) => player.id !== creator.id)
        assertExists(opponent, 'Amazons needs two players')
        const white = choice === WhitePlayer.Creator ? creator : opponent
        const black = white === creator ? opponent : creator
        return { playerIds: [white.id, black.id] }
    }
}
