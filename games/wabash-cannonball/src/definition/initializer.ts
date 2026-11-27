import {
    BaseGameInitializer,
    HydratedTurnManager,
    Prng,
    assertExists,
    shuffle,
    type Game,
    type GameInitializer,
    type StartingPositionAssignment,
    type UninitializedGameState
} from '@tabletop/common'
import { HydratedWabashGameState, type WabashGameState } from '../model/gameState.js'
import { HydratedWabashPlayerState } from '../model/playerState.js'
import { WabashColors } from './colors.js'
import { MachineState } from './states.js'

export class WabashGameInitializer
    extends BaseGameInitializer<WabashGameState, HydratedWabashGameState>
    implements GameInitializer<WabashGameState, HydratedWabashGameState>
{
    readonly supportsStartingPositions = true

    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedWabashGameState {
        const prng = new Prng(state.prng)
        const colors = [...WabashColors]
        shuffle(colors, prng.random)
        const players = game.players.map(
            (player, index) =>
                new HydratedWabashPlayerState({ playerId: player.id, color: colors[index] })
        )
        const turnManager = HydratedTurnManager.generate(players, prng.random, assignment)
        const wabashState: WabashGameState = Object.assign(state, {
            players: turnManager.turnOrder.map((playerId) => {
                const player = players.find((candidate) => candidate.playerId === playerId)
                assertExists(player, `No player ${playerId} in the seat order`)
                return player
            }),
            machineState: MachineState.EndOfGame,
            turnManager
        })
        return new HydratedWabashGameState(wabashState)
    }
}
