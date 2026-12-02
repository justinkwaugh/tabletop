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
import { HydratedTakGameState, TakGameState } from '../model/gameState.js'
import { HydratedTakPlayerState } from '../model/playerState.js'
import { MachineState } from './states.js'
import { FirstPlayer, firstPlayerFromConfig, sizeFromConfig } from './config.js'
import { emptyBoard } from '../model/board.js'

export class TakGameInitializer
    extends BaseGameInitializer<TakGameState, HydratedTakGameState>
    implements GameInitializer<TakGameState, HydratedTakGameState>
{
    readonly supportsStartingPositions = true

    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedTakGameState {
        const prng = new Prng(state.prng)
        const turnManager = HydratedTurnManager.generate(
            game.players.map((player) => ({ playerId: player.id, color: Color.White })),
            prng.random,
            assignment ?? this.chosenFirstPlayer(game)
        )
        turnManager.seriesKeeps = 'latest'

        // White moves first.
        const players = turnManager.turnOrder.map(
            (playerId, index) =>
                new HydratedTakPlayerState({
                    playerId,
                    color: index === 0 ? Color.White : Color.Black
                })
        )

        const takGameState = new HydratedTakGameState(
            Object.assign(state, {
                players,
                machineState: MachineState.TakingTurn,
                turnManager,
                board: emptyBoard(sizeFromConfig(game.config))
            })
        )
        takGameState.turnManager.startTurn(takGameState.turnManager.turnOrder[0], 0)
        return takGameState
    }

    // The game creator is the player whose user created the game; in a local game every seat
    // belongs to that user, so the first listed seat counts as the creator's. A creator who does
    // not play leaves the first player to the draw.
    private chosenFirstPlayer(game: Game): StartingPositionAssignment | undefined {
        const choice = firstPlayerFromConfig(game.config)
        const creator = game.players.find((player) => player.userId === game.ownerId)
        if (choice === FirstPlayer.Random || creator === undefined) {
            return undefined
        }
        const opponent = game.players.find((player) => player.id !== creator.id)
        assertExists(opponent, 'Tak needs two players')
        const first = choice === FirstPlayer.Creator ? creator : opponent
        const second = first === creator ? opponent : creator
        return { playerIds: [first.id, second.id] }
    }
}
