import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { Facing } from '@tabletop/card-territory'
import { type Describer, wordsOf } from '@tabletop/card-territory-ui'
import { ActionType, UseKind } from '@tabletop/zarcana'
import { describeAction, describeMove, describeStep } from './describe.js'

const NAMES = ['Alice', 'Bob']
const PLAYERS = ['p1', 'p2']
const names: Describer = {
    factionName: (factionId) => NAMES[factionId] ?? '',
    possessive: (factionId) => `${NAMES[factionId]}'s`,
    playerName: (playerId) => NAMES[PLAYERS.indexOf(playerId)] ?? '',
    samePlayer: (a, b) => a === b,
    colorOf: (factionId) => (factionId === 0 ? 'red' : 'blue'),
    factionOf: (playerId) => PLAYERS.indexOf(playerId),
    tableFacing: (facing) => facing
}

function taken(type: ActionType, more: object = {}): GameAction {
    return { id: 'a', gameId: 'game', source: ActionSource.User, playerId: 'p1', type, ...more }
}
const used = (use: object, metadata?: object) => taken(ActionType.UsePower, { use, metadata })

const MOVES: [string, GameAction][] = [
    ['bid Two of Cups', taken(ActionType.Bid, { cardId: 23 })],
    ['bid nothing', taken(ActionType.Bid)],
    ['placed a small pyramid', taken(ActionType.Start)],
    ['played The Fool', taken(ActionType.PlayCard, { cardId: 0 })],
    ['activated a card', taken(ActionType.ActivateTerritory)],
    [
        'turned their medium pyramid to point right',
        taken(ActionType.Reorient, { facings: [{ pieceId: 5, facing: Facing.East }] })
    ],
    ['drew 1', taken(ActionType.DrawCards)],
    ['stopped drawing', taken(ActionType.EndTurn)],
    [
        'took another turn',
        used({ kind: UseKind.Draw, minionId: 5, count: 0 }, { removed: [], drawnCount: 0 })
    ],
    ['passed', taken(ActionType.Pass)],
    ['called the end: one last turn each', taken(ActionType.CallEnd)],
    ['skipped a power', taken(ActionType.SkipPower)],
    ['played The Fool and skipped its power', taken(ActionType.SkipPower, { play: 0 })],
    [
        'turned over The Magician and played it',
        taken(ActionType.TurnOverCard, { metadata: { cardId: 1 } })
    ],
    [
        'turned over The High Priestess, already used this turn',
        taken(ActionType.TurnOverCard, { metadata: { cardId: 2, barred: true } })
    ],
    ['traded hands with Bob', used({ kind: UseKind.Trade, minionId: 5, withPlayerId: 'p2' })],
    ['handed over The Fool', taken(ActionType.PayTribute, { cardIds: [0] })],
    ['moved their medium pyramid', used({ kind: UseKind.Move, minionId: 5 })],
    ["destroyed Bob's medium pyramid", used({ kind: UseKind.Attack, pieceId: 20 })],
    [
        'added a small pyramid on The Fool',
        used({ kind: UseKind.Clone, minionId: 5, size: 1 }, { removed: [], added: 0, card: 0 })
    ],
    [
        'moved their medium pyramid onto The Fool',
        used({ kind: UseKind.Move, minionId: 5 }, { removed: [], card: 0 })
    ],
    [
        'grew their small pyramid to medium on The Fool',
        used(
            { kind: UseKind.Grow, pieceId: 0 },
            { removed: [], swapped: { from: 0, to: 5 }, card: 0 }
        )
    ],
    [
        "destroyed Bob's medium pyramid on The Fool",
        used({ kind: UseKind.Attack, pieceId: 20 }, { removed: [{ id: 20 }], card: 0 })
    ],
    [
        "shrank Bob's medium pyramid to small on The Fool and demanded 2 cards",
        used(
            { kind: UseKind.Attack, pieceId: 20 },
            { removed: [], swapped: { from: 20, to: 15 }, demanded: 2, card: 0 }
        )
    ],
    [
        "replaced Bob's medium pyramid on The Fool with one of their own",
        used(
            { kind: UseKind.Convert, pieceId: 20 },
            { removed: [{ id: 20 }], swapped: { from: 20, to: 5 }, card: 0 }
        )
    ],
    [
        "sent The Fool across the board; Bob's medium pyramid was lost to the void",
        used({ kind: UseKind.Transport, minionId: 5 }, { removed: [{ id: 20 }], card: 0 })
    ]
]

describe('the words for a move', () => {
    it.each(MOVES)('%s', (words, action) => {
        expect(describeMove(action, names)).toBe(words)
    })

    it('are the history’s, after who did it, where it has a line for one', () => {
        for (const [, action] of MOVES) {
            const step = describeStep(action, names)
            if (step === undefined) continue
            expect(describeAction(action, names)).toBe(`Alice ${wordsOf(step)}`)
        }
    })
})
