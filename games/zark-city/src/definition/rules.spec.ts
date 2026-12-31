import { describe, expect, it } from 'vitest'
import { type GameAction, GameResult } from '@tabletop/common'
import { PyramidSize } from '@tabletop/card-territory'
import { ActionType } from './actions.js'
import { MachineState } from './states.js'
import { STOCK } from '../model/board.js'
import { ACE, cardOf, isNumberCard, JACK, KING, QUEEN, ZarkSuit } from '../model/cards.js'
import type { ZarkCityProjectedState } from '../model/gameState.js'
import {
    actionBase,
    createGame,
    execute,
    hydrate,
    playerIdsFor,
    startGame,
    userAction,
    type ZarkCityGame
} from './tests/playthrough.js'
import { at, position } from './tests/position.js'

const small = (faction: number, index = 0) =>
    STOCK.piecesOf(faction, PyramidSize.Small)[index] ?? -1
const medium = (faction: number, index = 0) =>
    STOCK.piecesOf(faction, PyramidSize.Medium)[index] ?? -1
const large = (faction: number, index = 0) =>
    STOCK.piecesOf(faction, PyramidSize.Large)[index] ?? -1
const card = (suit: ZarkSuit, rank: number) => cardOf(suit, rank)
const { Stars, Spades, Hearts, Clubs, Diamonds } = ZarkSuit

function act(
    game: ZarkCityGame,
    state: ZarkCityProjectedState,
    fields: Record<string, unknown> & { type: ActionType },
    factionId?: number
): ZarkCityProjectedState {
    const hydrated = hydrate(state)
    const id = factionId ?? hydrated.turnFaction().id
    const action: GameAction = userAction({
        ...actionBase(game, hydrated.faction(id).playerId),
        ...fields
    })
    return execute(game, state, action)
}

function fails(run: () => unknown) {
    expect(run).toThrow()
}

const row = (cards: number[], y = 0) => cards.map((cardId, x) => ({ x, y, cardId }))

describe('setting up', () => {
    it('deals three cards, every hand holding a number card', () => {
        for (const players of [2, 3, 4, 5]) {
            for (const seed of ['1', '2', '3', '4']) {
                const { state } = startGame(createGame({}, playerIdsFor(players)), seed.repeat(32))
                expect(state.board.territories).toEqual([])
                for (const faction of state.factions) {
                    expect(faction.handCount).toBeGreaterThanOrEqual(3)
                    expect(faction.hand?.some(isNumberCard)).toBe(true)
                }
            }
        }
    })
})

describe('bidding for turn order', () => {
    function bidding(hands: number[][]) {
        const { game, state } = startGame(createGame({}, playerIdsFor(hands.length)))
        state.factions.forEach((faction, index) => {
            faction.hand = [...(hands[index] ?? [])]
            faction.handCount = faction.hand.length
        })
        return { game, state }
    }

    it('takes bids sent at the same moment, in one simultaneous group', () => {
        const { game, state: start } = bidding([[card(Hearts, 9)], [card(Stars, 5)]])
        const first = { type: ActionType.Bid, cardId: card(Hearts, 9), index: start.actionCount }
        const second = { type: ActionType.Bid, cardId: card(Stars, 5), index: start.actionCount }
        const group = { simultaneousGroupId: 'bids' }
        const state = act(game, start, { ...first, ...group }, 0)
        fails(() => act(game, state, second, 1))
        expect(act(game, state, { ...second, ...group }, 1).machineState).not.toBe(
            MachineState.Bidding
        )
    })

    it('lays the highest card in the middle with a small pyramid, then the others lay theirs', () => {
        const { game, state: start } = bidding([
            [card(Hearts, 9), card(Clubs, 2)],
            [card(Stars, 4), card(Stars, 5)]
        ])
        let state = act(game, start, { type: ActionType.Bid, cardId: card(Hearts, 9) }, 0)
        state = act(game, state, { type: ActionType.Bid, cardId: card(Stars, 5) }, 1)
        expect(state.machineState).toBe(MachineState.PlacingStarters)
        expect(state.board.territories).toEqual([{ x: 0, y: 0, cardId: card(Hearts, 9) }])
        expect(state.board.pyramids).toEqual([at(small(0), 0, 0)])
        fails(() => act(game, state, { type: ActionType.PlaceStarter, x: 1, y: 1 }, 1))
        state = act(game, state, { type: ActionType.PlaceStarter, x: 1, y: 0 }, 1)
        expect(state.board.territories[1]).toEqual({ x: 1, y: 0, cardId: card(Stars, 5) })
        expect(state.machineState).toBe(MachineState.Drawing)
        expect(hydrate(state).turnFactionId).toBe(0)
    })

    it('seats everyone by number, level ones in the order they sat', () => {
        const numbers = [card(Clubs, 3), card(Hearts, 9), card(Stars, 5), card(Stars, 9)]
        const { game, state: start } = bidding(numbers.map((cardId) => [cardId, card(Clubs, 2)]))
        let state = start
        numbers.forEach((cardId, index) => {
            state = act(game, state, { type: ActionType.Bid, cardId }, index)
        })
        expect(hydrate(state).seats).toEqual([1, 3, 2, 0])
        expect(state.board.territories).toEqual([{ x: 0, y: 0, cardId: card(Hearts, 9) }])
        expect(hydrate(state).nextToPlace).toBe(state.factions[3]?.playerId)
        expect(state.factions.map((faction) => faction.starter)).toEqual([
            card(Clubs, 3),
            undefined,
            card(Stars, 5),
            card(Stars, 9)
        ])
    })
})

describe('the turn', () => {
    it('starts with a card drawn and ends down to six', () => {
        const hand = [1, 2, 3, 4, 5, 6].map((rank) => card(Spades, rank + 1))
        const { game, state } = position({
            territories: row([card(Hearts, 2)]),
            pyramids: [at(small(0), 0, 0)],
            hands: [hand, []],
            drawn: false
        })
        fails(() => act(game, state, { type: ActionType.DrawMore, revealsInfo: true }))
        let after = act(game, state, { type: ActionType.DrawCard, revealsInfo: true })
        after = act(game, after, { type: ActionType.Spawn, x: 0, y: 0 })
        expect(after.machineState).toBe(MachineState.Discarding)
        fails(() => act(game, after, { type: ActionType.Discard, cardIds: hand.slice(0, 2) }))
        after = act(game, after, { type: ActionType.Discard, cardIds: hand.slice(0, 1) })
        expect(hydrate(after).turnFactionId).toBe(1)
    })

    it('builds a number card beside a card the player occupies', () => {
        const { game, state } = position({
            territories: row([card(Hearts, 2), card(Clubs, 3)]),
            pyramids: [at(small(0), 0, 0)],
            hands: [[card(Stars, 7), card(Stars, KING)], []]
        })
        fails(() =>
            act(game, state, { type: ActionType.Build, cardId: card(Stars, 7), x: 2, y: 0 })
        )
        fails(() =>
            act(game, state, { type: ActionType.Build, cardId: card(Stars, KING), x: 0, y: 1 })
        )
        const built = act(game, state, {
            type: ActionType.Build,
            cardId: card(Stars, 7),
            x: 0,
            y: 1
        })
        expect(built.board.territories).toHaveLength(3)
    })

    it('moves a pyramid onto a card beside it, never off the cards', () => {
        const { game, state } = position({
            territories: row([card(Hearts, 2), card(Clubs, 3)]),
            pyramids: [at(small(0), 0, 0)]
        })
        fails(() => act(game, state, { type: ActionType.Move, pieceId: small(0), x: 0, y: 1 }))
        const moved = act(game, state, { type: ActionType.Move, pieceId: small(0), x: 1, y: 0 })
        expect(moved.board.pyramids).toEqual([at(small(0), 1, 0)])
    })

    it('grows and spawns only with pyramids left in the stash', () => {
        const smalls = STOCK.piecesOf(0, PyramidSize.Small)
        const { game, state } = position({
            territories: row([card(Hearts, 2)]),
            pyramids: smalls.map((id) => at(id, 0, 0))
        })
        fails(() => act(game, state, { type: ActionType.Spawn, x: 0, y: 0 }))
        const grown = act(game, state, { type: ActionType.Grow, pieceId: small(0) })
        expect(grown.board.pyramids.map((piece) => piece.id)).toContain(medium(0))
    })

    it('hatches a new card anywhere beside the board with no pyramids left', () => {
        const { game, state } = position({
            territories: row([card(Hearts, 2)]),
            pyramids: [at(small(1), 0, 0)],
            hands: [[card(Stars, 3)], []]
        })
        fails(() => act(game, state, { type: ActionType.Spawn, x: 0, y: 0 }))
        const hatched = act(game, state, {
            type: ActionType.Hatch,
            cardId: card(Stars, 3),
            x: 0,
            y: -1
        })
        expect(hatched.board.pyramids).toContainEqual(at(small(0), 0, -1))
    })
})

describe('running out of cards', () => {
    const table = { territories: row([card(Hearts, 2), card(Clubs, 4)]), hands: [[], []] }
    const pyramids = [at(small(0), 0, 0), at(small(1), 1, 0)]

    it('shuffles the discards in when the deck runs out, so three can still be drawn', () => {
        const discard = [card(Spades, 5), card(Spades, 6), card(Spades, 7)]
        const { game, state } = position({ ...table, pyramids, deck: [card(Stars, 9)], discard })
        const after = act(game, state, { type: ActionType.DrawMore, revealsInfo: true })
        expect(after.factions[0]?.handCount).toBe(3)
        expect(after.discard).toEqual([])
        expect(after.deck.remaining).toBe(1)
    })

    it('draws what is left, then passes from turn to turn without a card to draw', () => {
        const { game, state } = position({ ...table, pyramids, deck: [card(Stars, 9)] })
        fails(() => act(game, state, { type: ActionType.DrawMore }))
        let after = act(game, state, { type: ActionType.DrawMore, revealsInfo: true })
        expect(after.factions[0]?.hand).toEqual([card(Stars, 9)])
        // Nothing to draw: the turn starts at its option, and drawing passes, which Undo may take back.
        expect(after.machineState).toBe(MachineState.ChoosingOption)
        expect(hydrate(after).turnFactionId).toBe(1)
        after = act(game, after, { type: ActionType.DrawMore })
        expect(after.factions[1]?.handCount).toBe(0)
        expect(hydrate(after).turnFactionId).toBe(0)
    })
})

describe('attacks', () => {
    const table = (hand: number[]) =>
        position({
            territories: row([card(Hearts, 2), card(Clubs, 3)]),
            pyramids: [at(small(0), 0, 0), at(large(1), 1, 0)],
            hands: [hand, []]
        })

    it('spends face cards and aces worth at least the pyramid’s size', () => {
        const { game, state } = table([card(Stars, QUEEN), card(Stars, JACK), card(Stars, KING)])
        fails(() =>
            act(game, state, {
                type: ActionType.Attack,
                pieceId: large(1),
                cardIds: [card(Stars, QUEEN)]
            })
        )
        const demolished = act(game, state, {
            type: ActionType.Attack,
            pieceId: large(1),
            cardIds: [card(Stars, QUEEN), card(Stars, JACK)]
        })
        expect(demolished.board.pyramids).toEqual([at(small(0), 0, 0)])
        expect(demolished.discard).toHaveLength(2)
    })

    it('refuses cards that do not count, and draws change for points left over', () => {
        const { game, state } = position({
            territories: row([card(Hearts, 2), card(Clubs, 3)]),
            pyramids: [at(small(0), 0, 0), at(small(1), 1, 0)],
            hands: [[card(Stars, KING), card(Stars, ACE)], []]
        })
        fails(() =>
            act(game, state, {
                type: ActionType.Attack,
                pieceId: small(1),
                cardIds: [card(Stars, KING), card(Stars, ACE)],
                revealsInfo: true
            })
        )
        const after = act(game, state, {
            type: ActionType.Attack,
            pieceId: small(1),
            cardIds: [card(Stars, KING)],
            revealsInfo: true
        })
        expect(after.factions[0]?.handCount).toBe(3)
    })

    it('converts the pyramid to one of the player’s own, no larger', () => {
        const { game, state } = table([card(Stars, KING)])
        const converted = act(game, state, {
            type: ActionType.Attack,
            pieceId: large(1),
            cardIds: [card(Stars, KING)],
            convertTo: PyramidSize.Medium
        })
        expect(converted.board.pyramids).toEqual([at(small(0), 0, 0), at(medium(0), 1, 0)])
    })

    it('reaches only pyramids on or beside a card the player occupies', () => {
        const { game, state } = position({
            territories: row([card(Hearts, 2), card(Clubs, 3), card(Clubs, 4)]),
            pyramids: [at(small(0), 0, 0), at(small(1), 2, 0)],
            hands: [[card(Stars, KING)], []]
        })
        fails(() =>
            act(game, state, {
                type: ActionType.Attack,
                pieceId: small(1),
                cardIds: [card(Stars, KING)],
                revealsInfo: true
            })
        )
    })
})

describe('flying', () => {
    it('flies an occupied card and its pyramids beside another card for an ace', () => {
        const { game, state } = position({
            territories: row([card(Hearts, 2), card(Clubs, 3), card(Clubs, 4)]),
            pyramids: [at(small(0), 2, 0), at(small(1), 2, 0)],
            hands: [[card(Stars, ACE)], []]
        })
        const flown = act(game, state, {
            type: ActionType.Fly,
            aceId: card(Stars, ACE),
            from: { x: 2, y: 0 },
            to: { x: 0, y: 1 }
        })
        expect(flown.board.territories[2]).toEqual({ x: 0, y: 1, cardId: card(Clubs, 4) })
        expect(flown.board.pyramids).toEqual([at(small(0), 0, 1), at(small(1), 0, 1)])
    })

    it('may leave cards joined by a corner, but never split the board', () => {
        const { game, state } = position({
            territories: row([card(Hearts, 2), card(Clubs, 3), card(Clubs, 4)]),
            pyramids: [at(small(0), 1, 0)],
            hands: [[card(Stars, ACE)], []]
        })
        fails(() =>
            act(game, state, {
                type: ActionType.Fly,
                aceId: card(Stars, ACE),
                from: { x: 1, y: 0 },
                to: { x: 0, y: 1 }
            })
        )
        const corner = position({
            territories: [
                ...row([card(Hearts, 2), card(Clubs, 3)]),
                { x: 1, y: 1, cardId: card(Clubs, 4) }
            ],
            pyramids: [at(small(0), 1, 0)],
            hands: [[card(Stars, ACE)], []]
        })
        const flown = act(corner.game, corner.state, {
            type: ActionType.Fly,
            aceId: card(Stars, ACE),
            from: { x: 1, y: 0 },
            to: { x: 2, y: 1 }
        })
        expect(flown.board.territories.map((t) => [t.x, t.y])).toEqual([
            [0, 0],
            [2, 1],
            [1, 1]
        ])
    })
})

describe('winning', () => {
    it('wins alone on three joined cards of a number, in a line or bent', () => {
        const { game, state } = position({
            territories: [
                { x: 0, y: 0, cardId: card(Hearts, 7) },
                { x: 1, y: 0, cardId: card(Clubs, 7) },
                { x: 1, y: 1, cardId: card(Stars, 7) }
            ],
            pyramids: [at(small(0), 0, 0), at(small(0, 1), 1, 0), at(small(0, 2), 1, 0)]
        })
        expect(hydrate(state).board.powerBlocks(0)).toEqual([])
        const won = act(game, state, { type: ActionType.Move, pieceId: small(0, 2), x: 1, y: 1 })
        expect(won.machineState).toBe(MachineState.EndOfGame)
        expect(hydrate(won).win).toEqual({
            factionId: 0,
            block: [
                { x: 0, y: 0 },
                { x: 1, y: 0 },
                { x: 1, y: 1 }
            ]
        })
    })

    it('wins on a run in one suit, in any order, and not with another colour on it', () => {
        const territories = row([card(Diamonds, 5), card(Diamonds, 3), card(Diamonds, 4)])
        const { game, state } = position({
            territories,
            pyramids: [
                at(small(0), 0, 0),
                at(small(0, 1), 1, 0),
                at(medium(0), 2, 0),
                at(small(1), 2, 0)
            ],
            hands: [[card(Stars, KING)], []]
        })
        const won = act(game, state, {
            type: ActionType.Attack,
            pieceId: small(1),
            cardIds: [card(Stars, KING)],
            revealsInfo: true
        })
        expect(won.machineState).toBe(MachineState.EndOfGame)
        expect(won.winningPlayerIds).toEqual([hydrate(state).faction(0).playerId])
        expect(hydrate(won).win?.block).toHaveLength(3)
    })

    it('gives the win to the mover before another player who completes a block', () => {
        const { game, state } = position({
            territories: [
                ...row([card(Hearts, 7), card(Clubs, 7), card(Stars, 7)]),
                ...row([card(Spades, 2), card(Spades, 3), card(Spades, 4)], 1)
            ],
            pyramids: [
                at(small(1), 0, 0),
                at(small(1, 1), 1, 0),
                at(small(1, 2), 2, 0),
                at(small(0), 0, 1),
                at(small(0, 1), 1, 1),
                at(medium(0), 2, 1),
                at(large(1), 2, 1)
            ],
            hands: [[card(Stars, KING)], []]
        })
        const won = act(game, state, {
            type: ActionType.Attack,
            pieceId: large(1),
            cardIds: [card(Stars, KING)]
        })
        expect(won.winningPlayerIds).toEqual(['p1'])
        expect(hydrate(won).win?.factionId).toBe(0)
    })

    it('has no block won in a game conceded, whatever its winner holds', () => {
        const { state } = position({
            territories: row([card(Hearts, 7), card(Clubs, 7), card(Stars, 7)]),
            pyramids: [at(small(0), 0, 0), at(small(0, 1), 1, 0), at(small(0, 2), 2, 0)]
        })
        const conceded = hydrate(state)
        expect(conceded.board.powerBlocks(0)).toHaveLength(1)
        conceded.result = GameResult.Win
        conceded.winningPlayerIds = [conceded.faction(0).playerId]
        expect(conceded.win).toBeUndefined()
    })
})

describe('a power block one card short', () => {
    const run = [card(Hearts, 2), card(Hearts, 3), card(Hearts, 4)]
    const near = (pyramids: { id: number; x: number; y: number }[], factionId = 0) =>
        hydrate(
            position({ territories: row(run), pyramids, hands: [[], []] }).state
        ).board.nearPowerBlocks(factionId)

    it('is one whose other two cards the colour is alone on', () => {
        const blocks = near([at(small(0), 0, 0), at(medium(0), 2, 0), at(small(1), 1, 0)])
        expect(blocks.map(({ missing }) => missing)).toEqual([{ x: 1, y: 0 }])
        expect(near([at(small(0), 0, 0), at(small(1), 0, 0), at(medium(0), 2, 0)])).toEqual([])
    })

    it('is not one already won, nor one held by another', () => {
        const all = [at(small(0), 0, 0), at(small(0, 1), 1, 0), at(small(0, 2), 2, 0)]
        expect(near(all)).toEqual([])
        expect(near(all, 1)).toEqual([])
    })
})
