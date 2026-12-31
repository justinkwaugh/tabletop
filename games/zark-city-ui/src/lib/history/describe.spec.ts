import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { type Describer, setCardRules } from '@tabletop/card-territory-ui'
import { ActionType, cardName } from '@tabletop/zark-city'
import { describeAction, describeMove, describeStep } from './describe.js'

function taken(type: ActionType, more: object = {}): GameAction {
    return { id: 'a', gameId: 'game', source: ActionSource.User, playerId: 'p1', type, ...more }
}
const NAMES = ['Alice', 'Bob']
const PLAYERS = ['p1', 'p2']
const names: Describer = {
    factionName: (factionId) => NAMES[factionId] ?? '',
    possessive: (factionId) => `${NAMES[factionId]}'s`,
    playerName: (playerId) => NAMES[PLAYERS.indexOf(playerId)] ?? '',
    samePlayer: (a, b) => a === b,
    colorOf: (factionId) => (factionId === 0 ? 'red' : 'yellow'),
    factionOf: (playerId) => PLAYERS.indexOf(playerId),
    tableFacing: (facing) => facing
}

// Cards 3, 16 and 25 are the Four of Stars, the Four of Spades and the King of Spades; pyramids 0, 3
// and 15 Alice's first small and medium and Bob's first large.
const attack = { pieceId: 15, cardIds: [25] }
const struck = { removed: { id: 15, x: 0, y: 0 }, cardId: 3, drawnCount: 0 }
const MOVES: [string, GameAction][] = [
    ['bid Four of Stars', taken(ActionType.Bid, { cardId: 3 })],
    [
        'started on Four of Stars',
        taken(ActionType.PlaceStarter, { metadata: { cardId: 3, pieceId: 0 } })
    ],
    ['drew a card', taken(ActionType.DrawCard)],
    ['passed', taken(ActionType.DrawMore, { metadata: { drawnCount: 0 } })],
    ['drew 3 cards', taken(ActionType.DrawMore, { metadata: { drawnCount: 3 } })],
    [
        'grew to a medium on Four of Stars',
        taken(ActionType.Grow, { pieceId: 0, metadata: { to: 3, cardId: 3 } })
    ],
    [
        'spawned a small on Four of Stars',
        taken(ActionType.Spawn, { metadata: { pieceId: 0, cardId: 3 } })
    ],
    ['built Four of Stars', taken(ActionType.Build, { cardId: 3 })],
    [
        'hatched a small on Four of Stars',
        taken(ActionType.Hatch, { cardId: 3, metadata: { pieceId: 0 } })
    ],
    [
        'moved a small from Four of Stars to Four of Spades',
        taken(ActionType.Move, { pieceId: 0, metadata: { fromCardId: 3, toCardId: 16 } })
    ],
    [
        'flew Four of Stars beside Four of Spades and King of Spades with Ace of Spades',
        taken(ActionType.Fly, { aceId: 13, metadata: { cardId: 3, besideCardIds: [16, 25] } })
    ],
    [
        'demolished Bob’s large on Four of Stars with King of Spades',
        taken(ActionType.Attack, { ...attack, metadata: struck })
    ],
    [
        'converted Bob’s large on Four of Stars to a small with King of Spades, drawing 1 card',
        taken(ActionType.Attack, {
            ...attack,
            convertTo: 1,
            metadata: { ...struck, added: 0, drawnCount: 1 }
        })
    ],
    ['discarded Four of Stars and Ace of Spades', taken(ActionType.Discard, { cardIds: [3, 13] })]
]

describe('the words for a move', () => {
    it.each(MOVES)('%s', (words, action) => {
        expect(describeMove(action, names)).toBe(words)
    })

    it('name who made it, told outside a turn', () => {
        expect(describeAction(taken(ActionType.Build, { cardId: 3 }), names)).toBe(
            'Alice built Four of Stars'
        )
    })

    it('name the bids and the turn order they set', () => {
        setCardRules({ cardName })
        const bids = [
            { playerId: 'p1', cardId: 3 },
            { playerId: 'p2', cardId: 16 }
        ]
        const metadata = { bids, seats: ['p2', 'p1'], pieceId: 0 }
        expect(describeAction(taken(ActionType.RevealBids, { metadata }), names)).toBe(
            'Bids: Alice Four of Stars, Bob Four of Spades; turn order: Bob, Alice'
        )
    })

    it('leave out of a turn the card it starts by drawing', () => {
        expect(describeStep(taken(ActionType.DrawCard), names)).toBeUndefined()
    })
})
