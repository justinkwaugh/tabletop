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
import { HydratedPonteGameState, PonteGameState } from '../model/gameState.js'
import { HydratedPontePlayerState } from '../model/playerState.js'
import { MachineState } from './states.js'
import { FirstPlayer, firstPlayerFromConfig } from './config.js'
import { emptyBoard } from '../model/board.js'
import { BoardSize } from '../model/boardSize.js'

export class PonteGameInitializer
    extends BaseGameInitializer<PonteGameState, HydratedPonteGameState>
    implements GameInitializer<PonteGameState, HydratedPonteGameState>
{
    readonly supportsStartingPositions = true

    // The first player plays light and opens with two light tiles. Every new game is played on
    // the published 10 × 10 board, the only board Martin Ebel permits here.
    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedPonteGameState {
        const prng = new Prng(state.prng)
        const turnManager = HydratedTurnManager.generate(
            game.players.map((player) => ({ playerId: player.id, color: Color.White })),
            prng.random,
            assignment ?? this.chosenFirst(game)
        )
        turnManager.seriesKeeps = 'latest'
        const players = turnManager.turnOrder.map(
            (playerId, index) =>
                new HydratedPontePlayerState({
                    playerId,
                    color: index === 0 ? Color.White : Color.Red
                })
        )
        const ponteGameState = new HydratedPonteGameState(
            Object.assign(state, {
                players,
                machineState: MachineState.Building,
                turnManager,
                board: emptyBoard(BoardSize.Ten),
                swapped: false,
                lightPassed: false
            })
        )
        ponteGameState.turnManager.startTurn(ponteGameState.turnManager.turnOrder[0], 0)
        return ponteGameState
    }

    // In a local game every seat belongs to the creator's user, so the first listed seat counts
    // as the creator's. A creator who does not play leaves the first turn to the draw.
    private chosenFirst(game: Game): StartingPositionAssignment | undefined {
        const choice = firstPlayerFromConfig(game.config)
        const creator = game.players.find((player) => player.userId === game.ownerId)
        if (choice === FirstPlayer.Random || creator === undefined) {
            return undefined
        }
        const opponent = game.players.find((player) => player.id !== creator.id)
        assertExists(opponent, 'Ponte del Diavolo needs two players')
        const first = choice === FirstPlayer.Creator ? creator : opponent
        const second = first === creator ? opponent : creator
        return { playerIds: [first.id, second.id] }
    }
}
