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
import { HydratedStreetcarGameState, StreetcarGameState } from '../model/gameState.js'
import { HydratedStreetcarPlayerState } from '../model/playerState.js'
import { MachineState } from './states.js'
import { FirstPlayer, firstPlayerFromConfig, penaltyFromConfig } from './config.js'
import { StreetcarColors } from './colors.js'
import { CELL_COUNT } from '../model/geometry.js'
import { PENALTY_POINTS } from '../model/penalty.js'
import type { House } from '../model/board.js'

export class StreetcarGameInitializer
    extends BaseGameInitializer<StreetcarGameState, HydratedStreetcarGameState>
    implements GameInitializer<StreetcarGameState, HydratedStreetcarGameState>
{
    readonly supportsStartingPositions = true

    // The houses are laid out before the seats are drawn, so an assigned seating leaves the town
    // the seed gives.
    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedStreetcarGameState {
        const prng = new Prng(state.prng)
        const houses = shuffledHouses(prng)
        const turnManager = HydratedTurnManager.generate(
            game.players.map((player) => ({ playerId: player.id, color: Color.Red })),
            prng.random,
            assignment ?? this.chosenFirst(game)
        )
        turnManager.seriesKeeps = 'latest'
        const players = turnManager.turnOrder.map(
            (playerId, index) =>
                new HydratedStreetcarPlayerState({
                    playerId,
                    color: StreetcarColors[index],
                    lines: [],
                    taken: []
                })
        )
        const streetcarState = new HydratedStreetcarGameState(
            Object.assign(state, {
                players,
                machineState: MachineState.Developing,
                turnManager,
                board: { houses, buildings: [] },
                penalty: PENALTY_POINTS[penaltyFromConfig(game.config)],
                drawn: [],
                removed: false
            })
        )
        streetcarState.turnManager.startTurn(streetcarState.turnManager.turnOrder[0], 0)
        return streetcarState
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
        assertExists(opponent, 'Streetcar Suburb needs two players')
        const first = choice === FirstPlayer.Creator ? creator : opponent
        const second = first === creator ? opponent : creator
        return { playerIds: [first.id, second.id] }
    }
}

// Every space starts with a house, the 52 placed at random.
function shuffledHouses(prng: Prng): House[] {
    const ids = Array.from({ length: CELL_COUNT }, (_, id) => id)
    for (let i = ids.length - 1; i > 0; i -= 1) {
        const j = prng.randInt(i + 1)
        ;[ids[i], ids[j]] = [ids[j], ids[i]]
    }
    return ids.map((id, cell) => ({ id, cell }))
}
