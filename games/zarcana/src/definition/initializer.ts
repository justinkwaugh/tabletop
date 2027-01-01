import {
    assertExists,
    BaseGameInitializer,
    Color,
    type Game,
    type GameInitializer,
    HydratedTurnManager,
    Prng,
    shuffle,
    type StartingPositionAssignment,
    type UninitializedGameState
} from '@tabletop/common'
import type { Space } from '@tabletop/card-territory'
import { deckCards } from '../model/cards.js'
import { type Faction, factionColor } from '../model/faction.js'
import {
    HydratedZarcanaGameState,
    type ZarcanaGameState,
    type ZarcanaProjectedState
} from '../model/gameState.js'
import { extraCardsFromConfig, setAsideCount } from './config.js'
import { MachineState } from './states.js'

export const STARTING_HAND = 3

// The rulebook's starting layouts: nine cards in a square, four for two players, and one more
// on each side for five or six.
export function startingSpaces(playerCount: number): Space[] {
    if (playerCount === 2) {
        return [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 0, y: 1 },
            { x: 1, y: 1 }
        ]
    }
    const square = Array.from({ length: 9 }, (_, index) => ({
        x: (index % 3) - 1,
        y: Math.floor(index / 3) - 1
    }))
    if (playerCount < 5) return square
    return [...square, { x: 0, y: -2 }, { x: 2, y: 0 }, { x: 0, y: 2 }, { x: -2, y: 0 }]
}

export class ZarcanaGameInitializer
    extends BaseGameInitializer<ZarcanaProjectedState, HydratedZarcanaGameState>
    implements GameInitializer<ZarcanaProjectedState, HydratedZarcanaGameState>
{
    readonly supportsStartingPositions = true

    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): HydratedZarcanaGameState {
        // Colours and hands are dealt by the seating an unassigned game would have, drawn on a
        // copy of the generator, so an assignment changes only the seating.
        const playerIds = seat(game, new Prng(structuredClone(state.prng))).turnOrder
        const turnManager = seat(game, new Prng(state.prng), assignment)
        turnManager.seriesKeeps = 'latest'

        assertExists(state.protectedPrng, 'Shuffling the tarot needs protected randomness')
        const cards = deckCards(extraCardsFromConfig(game.config))
        shuffle(cards, new Prng(state.protectedPrng).random)
        cards.splice(0, setAsideCount(game.config))
        const territories = startingSpaces(playerIds.length).map((space) => {
            const cardId = cards.shift()
            assertExists(cardId, 'A card for every starting space')
            return { ...space, layers: [cardId] }
        })
        const factions: Faction[] = playerIds.map((playerId, id) => {
            const hand = cards.splice(0, STARTING_HAND)
            return { id, playerId, hand, handCount: hand.length }
        })

        const gameState: ZarcanaGameState = Object.assign(state, {
            players: factions.map((faction) => ({
                playerId: faction.playerId,
                color: factionColor(faction.id)
            })),
            turnManager,
            machineState: MachineState.Bidding,
            factions,
            board: { territories, pyramids: [] },
            hiddenCards: [],
            deck: { items: cards, remaining: cards.length },
            discard: [],
            bidderIds: factions.map((faction) => faction.playerId),
            mandatoryBids: false,
            reshuffled: false
        })
        return new HydratedZarcanaGameState(gameState)
    }
}

// The seating of the players, position zero first. Colours are dealt apart from it, so the turn
// manager is given only the player ids.
function seat(
    game: Game,
    prng: Prng,
    assignment?: StartingPositionAssignment
): HydratedTurnManager {
    const players = game.players.map((player) => ({ playerId: player.id, color: Color.Gray }))
    return HydratedTurnManager.generate(players, prng.random, assignment)
}
