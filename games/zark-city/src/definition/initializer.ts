import {
    assertExists,
    BaseGameInitializer,
    Color,
    type Game,
    type GameInitializer,
    HydratedTurnManager,
    Prng,
    type RandomFunction,
    shuffle,
    type StartingPositionAssignment,
    type UninitializedGameState
} from '@tabletop/common'
import { ALL_CARDS, isNumberCard } from '../model/cards.js'
import { type Faction, factionColor } from '../model/faction.js'
import {
    HydratedZarkCityGameState,
    type ZarkCityGameState,
    type ZarkCityProjectedState
} from '../model/gameState.js'
import { MachineState } from './states.js'

export const STARTING_HAND = 3

// Three cards each. While any hand is nothing but aces and face cards, every player draws one more.
// Should the deck run out first, which the rules leave open, all of it is dealt again.
export function deal(
    players: number,
    random: RandomFunction
): { hands: number[][]; deck: number[] } {
    for (;;) {
        const deck = [...ALL_CARDS]
        shuffle(deck, random)
        const hands = Array.from({ length: players }, () => deck.splice(0, STARTING_HAND))
        const ready = () => hands.every((hand) => hand.some(isNumberCard))
        while (!ready() && deck.length >= players) {
            for (const hand of hands) hand.push(...deck.splice(0, 1))
        }
        if (ready()) return { hands, deck }
    }
}

export class ZarkCityGameInitializer
    extends BaseGameInitializer<ZarkCityProjectedState, HydratedZarkCityGameState>
    implements GameInitializer<ZarkCityProjectedState, HydratedZarkCityGameState>
{
    readonly supportsStartingPositions = true

    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedZarkCityGameState {
        const seated = game.players.map((player) => ({ playerId: player.id, color: Color.Gray }))
        // The seats an ordinary game draws, read from a copy of the random state so the turn
        // manager still makes the draw itself: colours and hands are dealt in this order, so an
        // assigned order (a tournament's) moves players between seats and changes nothing else.
        const ordinary = HydratedTurnManager.generate(
            seated,
            new Prng(structuredClone(state.prng)).random
        ).turnOrder
        const turnManager = HydratedTurnManager.generate(
            seated,
            new Prng(state.prng).random,
            assignment
        )
        turnManager.seriesKeeps = 'latest'

        assertExists(state.protectedPrng, 'Shuffling the deck needs protected randomness')
        const { hands, deck } = deal(ordinary.length, new Prng(state.protectedPrng).random)
        const factions: Faction[] = ordinary.map((playerId, id) => {
            const hand = hands[id]
            assertExists(hand, 'Every seat is dealt a hand')
            return { id, playerId, hand, handCount: hand.length }
        })

        const gameState: ZarkCityGameState = Object.assign(state, {
            players: factions.map((faction) => ({
                playerId: faction.playerId,
                color: factionColor(faction.id)
            })),
            turnManager,
            machineState: MachineState.Bidding,
            factions,
            board: { territories: [], pyramids: [] },
            deck: { items: deck, remaining: deck.length },
            discard: []
        })
        return new HydratedZarkCityGameState(gameState)
    }
}
