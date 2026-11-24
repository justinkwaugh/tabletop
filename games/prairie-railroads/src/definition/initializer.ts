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
import {
    CURRENT_PRAIRIE_REVISION,
    HydratedPrairieGameState,
    type PrairieGameState
} from '../model/gameState.js'
import { HydratedPrairiePlayerState } from '../model/playerState.js'
import { PrairieColors } from './colors.js'
import { MachineState } from './states.js'

export class PrairieGameInitializer
    extends BaseGameInitializer<PrairieGameState, HydratedPrairieGameState>
    implements GameInitializer<PrairieGameState, HydratedPrairieGameState>
{
    readonly supportsStartingPositions = true

    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedPrairieGameState {
        const prng = new Prng(state.prng)
        const colors = [...PrairieColors]
        shuffle(colors, prng.random)
        const players = game.players.map(
            (player, index) =>
                new HydratedPrairiePlayerState({ playerId: player.id, color: colors[index] })
        )
        const turnManager = HydratedTurnManager.generate(players, prng.random, assignment)
        const prairieState: PrairieGameState = Object.assign(state, {
            players: turnManager.turnOrder.map((playerId) => {
                const player = players.find((candidate) => candidate.playerId === playerId)
                assertExists(player, `No player ${playerId} in the turn order`)
                return player
            }),
            machineState: MachineState.Bidding,
            turnManager,
            prairieRevision: CURRENT_PRAIRIE_REVISION
        })
        return new HydratedPrairieGameState(prairieState)
    }
}
