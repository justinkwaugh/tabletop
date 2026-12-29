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
import { HydratedKingsValleyGameState, KingsValleyGameState } from '../model/gameState.js'
import { HydratedKingsValleyPlayerState } from '../model/playerState.js'
import { MachineState } from './states.js'
import {
    FirstPlayer,
    firstPlayerFromConfig,
    layoutFromConfig,
    lineupFromConfig,
    setupFromConfig
} from './config.js'
import { startingPieces, startingPillars } from '../model/setups.js'
import { MOON_TOKENS, SIDES } from '../model/layouts.js'
import { Layout } from '../model/variants.js'

export class KingsValleyGameInitializer
    extends BaseGameInitializer<KingsValleyGameState, HydratedKingsValleyGameState>
    implements GameInitializer<KingsValleyGameState, HydratedKingsValleyGameState>
{
    readonly supportsStartingPositions = true

    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedKingsValleyGameState {
        const prng = new Prng(state.prng)
        // The order drawn here says who plays the light side, so no side is known yet; the turn
        // manager reads only the player ids, and each player gets a side from the order below.
        const turnManager = HydratedTurnManager.generate(
            game.players.map((player) => ({ playerId: player.id, color: Color.White })),
            prng.random,
            assignment ?? this.chosenFirst(game)
        )
        turnManager.seriesKeeps = 'latest'

        const layout = layoutFromConfig(game.config)
        const moons = layout === Layout.MoonLabyrinth ? { moons: MOON_TOKENS } : {}
        const players = turnManager.turnOrder.map(
            (playerId, index) =>
                new HydratedKingsValleyPlayerState({ playerId, color: SIDES[index], ...moons })
        )
        const kingsValleyState = new HydratedKingsValleyGameState(
            Object.assign(state, {
                players,
                machineState: MachineState.Moving,
                turnManager,
                board: {
                    layout,
                    pieces: startingPieces(
                        layout,
                        setupFromConfig(game.config),
                        lineupFromConfig(game.config)
                    ),
                    pillars: startingPillars(layout)
                }
            })
        )
        kingsValleyState.turnManager.startTurn(kingsValleyState.turnManager.turnOrder[0], 0)
        return kingsValleyState
    }

    // In a local game every seat belongs to the creator's user, so the first listed seat counts
    // as the creator's. A creator who does not play leaves the first move to the draw.
    private chosenFirst(game: Game): StartingPositionAssignment | undefined {
        const choice = firstPlayerFromConfig(game.config)
        const creator = game.players.find((player) => player.userId === game.ownerId)
        if (choice === FirstPlayer.Random || creator === undefined) {
            return undefined
        }
        const opponent = game.players.find((player) => player.id !== creator.id)
        assertExists(opponent, "King's Valley needs two players")
        const first = choice === FirstPlayer.Creator ? creator : opponent
        const second = first === creator ? opponent : creator
        return { playerIds: [first.id, second.id] }
    }
}
