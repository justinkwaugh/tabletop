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
    HydratedDoppelkopfGameState,
    type DoppelkopfGameState,
    type DoppelkopfProjectedState
} from '../model/gameState.js'
import { newPlayerState } from '../model/playerState.js'
import { DoppelkopfColors } from './colors.js'
import { dealsFor, timesAroundOf, variantsOf } from './config.js'
import { MachineState } from './states.js'

export class DoppelkopfGameInitializer
    extends BaseGameInitializer<DoppelkopfProjectedState, HydratedDoppelkopfGameState>
    implements GameInitializer<DoppelkopfProjectedState, HydratedDoppelkopfGameState>
{
    readonly supportsStartingPositions = true

    // Turn order runs clockwise round the table; the last seat deals first, so the first seat is
    // Forehand.
    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedDoppelkopfGameState {
        const prng = new Prng(state.prng)
        assertExists(state.protectedPrng, 'Dealing requires protectedPrng')

        const colors = structuredClone(DoppelkopfColors)
        shuffle(colors, prng.random)
        const turnManager = HydratedTurnManager.generate(
            game.players.map((player, index) => ({ playerId: player.id, color: colors[index] })),
            prng.random,
            assignment
        )
        const dealerId = turnManager.turnOrder.at(-1)
        assertExists(dealerId, 'Doppelkopf needs players')

        const variants = variantsOf(game.config)
        const doppelkopfState: DoppelkopfGameState = Object.assign(state, {
            players: turnManager.turnOrder.map((playerId) => {
                const index = game.players.findIndex((player) => player.id === playerId)
                return newPlayerState(playerId, colors[index])
            }),
            machineState: MachineState.Reserving,
            turnManager,
            roundManager: HydratedRoundManager.generate(),
            variants,
            totalDeals: dealsFor(timesAroundOf(game.config), variants.compulsorySolo),
            dealerId,
            owedSolos: variants.compulsorySolo ? [...turnManager.turnOrder] : [],
            armutDeclined: [],
            // A first hand dealt again out of sight is one deal to the table.
            dealCount: 1,
            announcements: [],
            tricks: []
        })

        // Deal from the hydrated state's own PRNG, so the draws it makes are saved with it.
        const hydrated = new HydratedDoppelkopfGameState(doppelkopfState)
        const random = hydrated.getProtectedPrng().random
        hydrated.dealHand(random)
        // The first hand is dealt again out of sight when it holds five nines.
        while (hydrated.redealsAtOnce() !== undefined) {
            hydrated.dealAgain = true
            hydrated.dealHand(random)
        }
        return hydrated
    }
}
