import {
    assertExists,
    BaseGameInitializer,
    Game,
    type GameInitializer,
    HydratedRoundManager,
    HydratedTurnManager,
    Prng,
    shuffle,
    type StartingPositionAssignment,
    type UninitializedGameState
} from '@tabletop/common'
import {
    HydratedCoiffeurJassGameState,
    type CoiffeurJassGameState,
    type CoiffeurJassProjectedState
} from '../model/gameState.js'
import { newPlayerState } from '../model/playerState.js'
import { CoiffeurJassColors } from './colors.js'
import { contractsFor, gameLength, PlayerCount, tieBreak } from './config.js'
import { MachineState } from './states.js'

export class CoiffeurJassGameInitializer
    extends BaseGameInitializer<CoiffeurJassProjectedState, HydratedCoiffeurJassGameState>
    implements GameInitializer<CoiffeurJassProjectedState, HydratedCoiffeurJassGameState>
{
    readonly supportsStartingPositions = true

    // Turn order runs clockwise round the table; the last seat deals first, so the first seat
    // receives the first packet and is first to choose a contract.
    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedCoiffeurJassGameState {
        const prng = new Prng(state.prng)
        assertExists(state.protectedPrng, 'Dealing requires protectedPrng')

        const colors = structuredClone(CoiffeurJassColors)
        shuffle(colors, prng.random)
        const turnManager = HydratedTurnManager.generate(
            game.players.map((player, index) => ({ playerId: player.id, color: colors[index] })),
            prng.random,
            assignment
        )
        const dealerId = turnManager.turnOrder.at(-1)
        assertExists(dealerId, 'Coiffeur Jass needs players')
        const contracts = contractsFor(gameLength(game.config))

        const coiffeurJassState: CoiffeurJassGameState = Object.assign(state, {
            players: turnManager.turnOrder.map((playerId) => {
                const index = game.players.findIndex((player) => player.id === playerId)
                return newPlayerState(playerId, colors[index])
            }),
            machineState: MachineState.ChoosingContract,
            turnManager,
            roundManager: HydratedRoundManager.generate(),
            contracts,
            tieBreak: tieBreak(game.config),
            settled: [],
            totalDeals: contracts.length * PlayerCount,
            dealerId,
            passedIds: [],
            tricks: []
        })

        const hydrated = new HydratedCoiffeurJassGameState(coiffeurJassState)
        hydrated.dealHand(hydrated.getProtectedPrng().random)
        return hydrated
    }
}
