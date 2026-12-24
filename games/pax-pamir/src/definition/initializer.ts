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
import { CARDS } from '../components/cards.js'
import { HydratedDeck, buildDeck } from '../components/deck.js'
import {
    LOYALTY_CARDS,
    MARKET_ROWS,
    PlayerColors,
    STARTING_REGIME,
    STARTING_RUPEES,
    deckSize
} from '../components/setup.js'
import { HydratedPaxGameState, newTurn, type PaxGameState } from '../model/gameState.js'
import { emptyRow } from '../model/market.js'
import { HydratedPaxPlayerState } from '../model/playerState.js'
import { MachineState } from './states.js'

export class PaxGameInitializer
    extends BaseGameInitializer<PaxGameState, HydratedPaxGameState>
    implements GameInitializer<PaxGameState, HydratedPaxGameState>
{
    readonly supportsStartingPositions = true

    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedPaxGameState {
        assertExists(state.protectedPrng, 'Dealing requires protectedPrng')
        const prng = new Prng(state.prng)
        const hidden = new Prng(state.protectedPrng)
        const colors = [...PlayerColors]
        shuffle(colors, prng.random)
        const players = game.players.map(
            (player, index) =>
                new HydratedPaxPlayerState({
                    playerId: player.id,
                    color: colors[index],
                    rupees: STARTING_RUPEES,
                    hand: [],
                    tableau: [],
                    prizes: [],
                    gifts: [],
                    points: 0
                })
        )
        const turnManager = HydratedTurnManager.generate(players, prng.random, assignment)

        const loyalties = LOYALTY_CARDS.map((card) => card.id)
        shuffle(loyalties, hidden.random)
        players.forEach((player, index) => {
            player.dealt = loyalties[index]
        })

        const cards = CARDS.map((card) => card.id)
        shuffle(cards, hidden.random)
        const deck = HydratedDeck.of(
            buildDeck(cards.slice(0, deckSize(players.length)), hidden.random)
        )
        const market = Array.from({ length: MARKET_ROWS }, () =>
            emptyRow().map(() => ({ cardId: deck.draw(), rupees: 0 }))
        )
        const gameState: PaxGameState = Object.assign(state, {
            players: players.map((player) => player.dehydrate()),
            machineState: MachineState.ChoosingLoyalty,
            turnManager: turnManager.dehydrate(),
            deck: deck.dehydrate(),
            market,
            discards: [],
            regime: STARTING_REGIME,
            units: { armies: {}, roads: {}, tribes: {} },
            turn: newTurn(),
            tasks: [],
            activePlayerIds: players.map((player) => player.playerId)
        })
        return new HydratedPaxGameState(gameState)
    }
}
