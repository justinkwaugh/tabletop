import { Color, assertExists } from '@tabletop/common'
import { Empire } from './empires.js'
import { Mode } from './modes.js'

export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 5
export const STARTING_RUPEES = 4
export const CUBES_PER_PLAYER = 10
export const ACTIONS_PER_TURN = 2
export const BASE_HAND_SIZE = 1
export const BASE_TABLEAU_SIZE = 3
export const MARKET_ROWS = 2
export const MARKET_COLUMNS = 6
export const DECK_STACKS = 6
export const BASE_DECK_SIZE = 40
export const DECK_CARDS_PER_PLAYER = 8
// Rule J2.2: ten more with the expansion.
export const EXPANDED_DECK_SIZE = 50
export const STARTING_REGIME = Mode.Political

// The gift spaces on the player card, by what each costs.
export const GIFTS: readonly number[] = [2, 4, 6]

export const PlayerColors: Color[] = [
    Color.White,
    Color.Black,
    Color.Orange,
    Color.Yellow,
    Color.Purple
]

export type LoyaltySide = { seat: number; empire: Empire }

export type LoyaltyCardDefinition = { id: number; sides: readonly [LoyaltySide, LoyaltySide] }

export const LOYALTY_CARDS: readonly LoyaltyCardDefinition[] = [
    {
        id: 94,
        sides: [
            { seat: 1, empire: Empire.British },
            { seat: 6, empire: Empire.Afghan }
        ]
    },
    {
        id: 95,
        sides: [
            { seat: 2, empire: Empire.Russian },
            { seat: 7, empire: Empire.British }
        ]
    },
    {
        id: 96,
        sides: [
            { seat: 3, empire: Empire.Afghan },
            { seat: 8, empire: Empire.Russian }
        ]
    },
    {
        id: 97,
        sides: [
            { seat: 4, empire: Empire.British },
            { seat: 9, empire: Empire.Afghan }
        ]
    },
    {
        id: 98,
        sides: [
            { seat: 5, empire: Empire.Russian },
            { seat: 10, empire: Empire.British }
        ]
    }
]

export function loyaltyCard(cardId: number): LoyaltyCardDefinition {
    const card = LOYALTY_CARDS.find((candidate) => candidate.id === cardId)
    assertExists(card, `No Loyalty card ${cardId}`)
    return card
}

export function loyaltySide(cardId: number, empire: Empire): LoyaltySide {
    const chosen = loyaltyCard(cardId).sides.find((side) => side.empire === empire)
    assertExists(chosen, 'That empire is not on your Loyalty card')
    return chosen
}

export function deckSize(playerCount: number, expanded = false): number {
    const base = expanded ? EXPANDED_DECK_SIZE : BASE_DECK_SIZE
    return base + DECK_CARDS_PER_PLAYER * playerCount
}
