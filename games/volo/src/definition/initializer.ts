import {
    type GameInitializer,
    type StartingPositionAssignment,
    type UninitializedGameState,
    assertExists,
    BaseGameInitializer,
    Game,
    HydratedTurnManager,
    Prng,
    scaleAxial
} from '@tabletop/common'
import { HydratedVoloGameState, VoloGameState } from '../model/gameState.js'
import { HydratedVoloPlayerState } from '../model/playerState.js'
import { MachineState } from './states.js'
import { FirstPlayer, firstPlayerFromConfig } from './config.js'
import { VoloColors } from './colors.js'
import type { VoloBoard } from '../model/board.js'
import { DIRECTIONS, SKY_RADIUS } from '../model/geometry.js'
import { BIRD_COLORS, birdIdsOf, BirdColor } from '../model/birds.js'

export class VoloGameInitializer
    extends BaseGameInitializer<VoloGameState, HydratedVoloGameState>
    implements GameInitializer<VoloGameState, HydratedVoloGameState>
{
    readonly supportsStartingPositions = true

    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedVoloGameState {
        const prng = new Prng(state.prng)
        const turnManager = HydratedTurnManager.generate(
            game.players.map((player, index) => ({
                playerId: player.id,
                color: VoloColors[index % VoloColors.length]
            })),
            prng.random,
            assignment ?? this.chosenFirstPlayer(game)
        )
        turnManager.seriesKeeps = 'latest'
        turnManager.startTurn(turnManager.turnOrder[0], 0)

        const players = turnManager.turnOrder.map(
            (playerId, index) =>
                new HydratedVoloPlayerState({
                    playerId,
                    color: VoloColors[index],
                    birds: BIRD_COLORS[index]
                })
        )

        const voloGameState: VoloGameState = Object.assign(state, {
            players,
            machineState: MachineState.TakingTurn,
            turnManager,
            board: this.startingBoard(),
            passedLastTurn: false
        })

        return new HydratedVoloGameState(voloGameState)
    }

    // Three birds each, one inside each missing corner, alternating round the sky from yellow at
    // the top (the rules' setup figure).
    private startingBoard(): VoloBoard {
        const next = new Map(BIRD_COLORS.map((color) => [color, birdIdsOf(color)]))
        return {
            birds: DIRECTIONS.map((direction, index) => {
                const color = index % 2 === 0 ? BirdColor.Yellow : BirdColor.Blue
                const id = next.get(color)?.shift()
                assertExists(id, 'Each colour has birds to start with')
                return { id, coords: scaleAxial(direction, SKY_RADIUS - 1) }
            })
        }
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
        assertExists(opponent, 'Volo needs two players')
        const first = choice === FirstPlayer.Creator ? creator : opponent
        const second = first === creator ? opponent : creator
        return { playerIds: [first.id, second.id] }
    }
}
