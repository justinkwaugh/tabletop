import { describe, expect, it } from 'vitest'
import { assert, type GameAction, GameResult, validateGameResult } from '@tabletop/common'
import { Facing, Major, minorCard, PAGE, PyramidSize, Suit } from '@tabletop/card-territory'
import { drawsLeft } from '../actions/drawCards.js'
import { maySkip } from '../actions/skipPower.js'
import { ActionType } from './actions.js'
import { Length } from './config.js'
import { ZarcanaRuntime } from './runtime.js'
import { MachineState } from './states.js'
import { STOCK } from '../model/board.js'
import { DOPPELGANGER, PORTAL } from '../model/cards.js'
import { ZarcanaGameStateValidator, type ZarcanaProjectedState } from '../model/gameState.js'
import { legalUses } from '../model/candidates.js'
import { Power } from '../model/powers.js'
import { type PowerUse, UseKind } from '../model/uses.js'
import {
    actionBase,
    createGame,
    execute,
    hydrate,
    playerIdsFor,
    startGame,
    userAction,
    type ZarcanaGame
} from './tests/playthrough.js'
import { position, pyramid, SPOT } from './tests/position.js'

const small = (faction: number, index = 0) =>
    STOCK.piecesOf(faction, PyramidSize.Small)[index] ?? -1
const medium = (faction: number, index = 0) =>
    STOCK.piecesOf(faction, PyramidSize.Medium)[index] ?? -1
const large = (faction: number, index = 0) =>
    STOCK.piecesOf(faction, PyramidSize.Large)[index] ?? -1

const CUP = SPOT(Suit.Cups)
const ROD = SPOT(Suit.Rods)
const COIN = SPOT(Suit.Coins)
const SWORD = SPOT(Suit.Swords)

// Runs an action for the player whose turn it is (or the given colour's player).
function act(
    game: ZarcanaGame,
    state: ZarcanaProjectedState,
    fields: Record<string, unknown> & { type: ActionType },
    factionId?: number
): ZarcanaProjectedState {
    const hydrated = hydrate(state)
    const id = factionId ?? hydrated.turnFaction().id
    const playerId = hydrated.faction(id).playerId
    const action: GameAction = userAction({
        ...actionBase(game, playerId),
        ...fields
    })
    return execute(game, state, action)
}

function use(
    game: ZarcanaGame,
    state: ZarcanaProjectedState,
    powerUse: PowerUse,
    revealsInfo = false
): ZarcanaProjectedState {
    return act(game, state, {
        type: ActionType.UsePower,
        use: powerUse,
        ...(revealsInfo ? { revealsInfo: true } : {})
    })
}

function project(state: ZarcanaProjectedState, playerId: string) {
    assert(ZarcanaGameStateValidator.Check(state), 'The test game is canonical')
    return ZarcanaRuntime.visibility.state.project(
        state,
        { kind: 'player', playerId },
        { config: {} }
    )
}

function fails(run: () => unknown) {
    expect(run).toThrow()
}

const square = (cards: number[]) =>
    cards.map((cardId, index) => ({ x: index % 3, y: Math.floor(index / 3), cards: [cardId] }))

describe('setting up', () => {
    it('lays four, nine or thirteen cards by the number of players', () => {
        for (const [players, count] of [
            [2, 4],
            [3, 9],
            [4, 9],
            [5, 13],
            [6, 13]
        ] as const) {
            const { state } = startGame(createGame({}, playerIdsFor(players)))
            expect(state.board.territories).toHaveLength(count)
            expect(state.factions.every((faction) => faction.handCount === 3)).toBe(true)
        }
    })

    it('sets three cards aside, or 25 for a short game', () => {
        const standard = startGame(createGame({}, playerIdsFor(3))).state
        expect(standard.deck.remaining).toBe(78 - 3 - 9 - 9)
        const short = startGame(createGame({ length: Length.Short }, playerIdsFor(3))).state
        expect(short.deck.remaining).toBe(78 - 25 - 9 - 9)
        const extra = startGame(createGame({ extraCards: true }, playerIdsFor(3))).state
        expect(extra.deck.remaining).toBe(80 - 3 - 9 - 9)
    })
})

describe('bidding for first place', () => {
    it('takes every bid in one simultaneous group', () => {
        const { game, state: start } = startGame(createGame({}, playerIdsFor(2)))
        start.factions.forEach((faction, index) => {
            faction.hand = [
                [minorCard(Suit.Cups, 9), SWORD, ROD],
                [minorCard(Suit.Rods, 4), CUP, COIN]
            ][index]
        })
        const bid = { type: ActionType.Bid, simultaneousGroupId: 'bids' }
        const state = act(game, start, { ...bid, cardId: minorCard(Suit.Cups, 9) }, 0)
        expect(
            act(game, state, { ...bid, cardId: minorCard(Suit.Rods, 4) }, 1).machineState
        ).not.toBe(MachineState.Bidding)
    })

    it('lets the highest value go first and discards every card shown', () => {
        const { game, state: start } = startGame(createGame({}, playerIdsFor(2)))
        const [a, b] = start.factions
        if (!a?.hand || !b?.hand) throw Error('Hands are dealt')
        a.hand = [minorCard(Suit.Cups, 9), SWORD, ROD]
        b.hand = [minorCard(Suit.Rods, 4), CUP, COIN]
        let state = act(game, start, { type: ActionType.Bid, cardId: a.hand[0] }, 0)
        expect(hydrate(state).faction(0).handCount).toBe(3)
        state = act(game, state, { type: ActionType.Bid, cardId: b.hand[0] }, 1)
        expect(state.machineState).toBe(MachineState.ChoosingOption)
        expect(hydrate(state).turnFactionId).toBe(0)
        expect(state.discard).toHaveLength(2)
        expect(state.factions.map((faction) => faction.handCount)).toEqual([2, 2])
    })

    it('makes tied bidders bid again, unable to hold back', () => {
        const { game, state: start } = startGame(createGame({}, playerIdsFor(3)))
        const [a, b, c] = start.factions
        if (!a?.hand || !b?.hand || !c?.hand) throw Error('Hands are dealt')
        a.hand = [minorCard(Suit.Cups, 9), minorCard(Suit.Cups, 3)]
        b.hand = [minorCard(Suit.Rods, 9), minorCard(Suit.Rods, 5)]
        c.hand = [minorCard(Suit.Coins, 2)]
        a.handCount = 2
        b.handCount = 2
        c.handCount = 1
        let state = act(game, start, { type: ActionType.Bid, cardId: a.hand[0] }, 0)
        state = act(game, state, { type: ActionType.Bid, cardId: b.hand[0] }, 1)
        state = act(game, state, { type: ActionType.Bid }, 2)
        expect(state.machineState).toBe(MachineState.Bidding)
        expect(state.bidderIds).toEqual([a.playerId, b.playerId])
        expect(state.mandatoryBids).toBe(true)
        fails(() => act(game, state, { type: ActionType.Bid }, 0))
        state = act(game, state, { type: ActionType.Bid, cardId: minorCard(Suit.Cups, 3) }, 0)
        state = act(game, state, { type: ActionType.Bid, cardId: minorCard(Suit.Rods, 5) }, 1)
        expect(hydrate(state).turnFactionId).toBe(1)
        expect(hydrate(state).seats).toEqual([1, 0, 2])
        expect(state.factions.some((faction) => faction.bidValues)).toBe(false)
    })

    it('seats the rest by bid, those who held back last in order from the winner', () => {
        const { game, state: start } = startGame(createGame({}, playerIdsFor(5)))
        const bids = [
            undefined,
            minorCard(Suit.Rods, 4),
            minorCard(Suit.Cups, 9),
            undefined,
            minorCard(Suit.Coins, 7)
        ]
        let state = start
        bids.forEach((cardId, index) => {
            const faction = start.factions[index]
            if (faction && cardId !== undefined) faction.hand = [cardId, SWORD, ROD]
        })
        bids.forEach((cardId, index) => {
            state = act(
                game,
                state,
                { type: ActionType.Bid, ...(cardId === undefined ? {} : { cardId }) },
                index
            )
        })
        expect(hydrate(state).seats).toEqual([2, 4, 1, 3, 0])
        expect(hydrate(state).turnFactionId).toBe(2)
    })

    it('makes everyone bid when everyone held back', () => {
        const { game, state: start } = startGame(createGame({}, playerIdsFor(2)))
        let state = act(game, start, { type: ActionType.Bid }, 0)
        state = act(game, state, { type: ActionType.Bid }, 1)
        expect(state.machineState).toBe(MachineState.Bidding)
        expect(state.mandatoryBids).toBe(true)
        expect(state.discard).toEqual([])
    })

    it('keeps a bid hidden from the other players until shown', () => {
        const { game, state: start } = startGame(createGame({}, playerIdsFor(2)))
        const cardId = start.factions[0]?.hand?.[0]
        const state = act(game, start, { type: ActionType.Bid, cardId }, 0)
        const projected = project(state, 'p2')
        expect(projected.factions[0]?.bid).toBeUndefined()
        expect(projected.factions[0]?.hand).toBeUndefined()
        expect(projected.factions[0]?.handCount).toBe(3)
    })
})

describe('the turn', () => {
    it('starts with a small upright pyramid only when none is on the board', () => {
        const { game, state } = position({ territories: square([CUP, ROD]) })
        const after = act(game, state, { type: ActionType.Start, x: 1, y: 0 })
        expect(after.board.pyramids).toEqual([pyramid(small(0), 1, 0)])
        const busy = position({ territories: square([CUP]), pyramids: [pyramid(small(0), 0, 0)] })
        fails(() => act(busy.game, busy.state, { type: ActionType.Start, x: 0, y: 0 }))
    })

    it('draws one card at a time, up to three, never past six in the hand', () => {
        const draw = { type: ActionType.DrawCards, revealsInfo: true }
        const { game, state } = position({
            territories: square([CUP]),
            hands: [[1, 2, 3, 4], []]
        })
        fails(() => act(game, state, { type: ActionType.DrawCards }))
        const one = act(game, state, draw)
        expect(one.factions[0]?.handCount).toBe(5)
        expect(one.machineState).toBe(MachineState.Drawing)
        // Once drawing, nothing else may be done.
        fails(() => act(game, one, { type: ActionType.Pass }))
        fails(() => act(game, one, { type: ActionType.Reorient, facings: [] }))
        // The sixth card fills the hand and ends the turn.
        const two = act(game, one, draw)
        expect(two.factions[0]?.handCount).toBe(6)
        expect(hydrate(two).turnFactionId).toBe(1)
        expect(two.machineState).toBe(MachineState.ChoosingOption)
    })

    it('ends the turn after three cards drawn, or when the player stops', () => {
        const draw = { type: ActionType.DrawCards, revealsInfo: true }
        const { game, state } = position({ territories: square([CUP]), hands: [[], []] })
        fails(() => act(game, state, { type: ActionType.EndTurn }))
        const one = act(game, state, draw)
        const stopped = act(game, one, { type: ActionType.EndTurn })
        expect(stopped.factions[0]?.handCount).toBe(1)
        expect(hydrate(stopped).turnFactionId).toBe(1)
        const three = act(game, act(game, one, draw), draw)
        expect(three.factions[0]?.handCount).toBe(3)
        expect(hydrate(three).turnFactionId).toBe(1)
    })

    it('discards any two cards for a wild power, whatever their suits', () => {
        const { game, state } = position({
            territories: square([CUP, CUP + 1]),
            pyramids: [pyramid(small(0), 0, 0, Facing.East)],
            hands: [[SWORD, SWORD + 1, Major.Sun, PORTAL], []],
            config: { extraCards: true }
        })
        const discardForWild = (...cardIds: number[]) =>
            act(game, state, { type: ActionType.DiscardForWild, cardIds })
        fails(() => discardForWild(SWORD))
        fails(() => discardForWild(SWORD, SWORD))
        for (const pair of [
            [SWORD, SWORD + 1],
            [Major.Sun, PORTAL]
        ]) {
            expect(hydrate(discardForWild(...pair)).currentFrame()?.power).toBe(Power.Wild)
        }
        const mixed = discardForWild(SWORD, Major.Sun)
        expect(hydrate(mixed).currentFrame()?.power).toBe(Power.Wild)
        expect(mixed.discard).toEqual([SWORD, Major.Sun])
        const moved = use(game, mixed, { kind: UseKind.Move, minionId: small(0), x: 1, y: 0 })
        expect(moved.board.pyramids).toEqual([pyramid(small(0), 1, 0)])
    })

    it('makes royalty wild from the hand and on the board', () => {
        const page = minorCard(Suit.Swords, PAGE)
        const { game, state } = position({
            territories: square([page, CUP]),
            pyramids: [pyramid(small(0), 0, 0, Facing.East)],
            hands: [[page + 1], []]
        })
        const played = act(game, state, { type: ActionType.PlayCard, cardId: page + 1 })
        const moved = use(game, played, { kind: UseKind.Move, minionId: small(0), x: 1, y: 0 })
        expect(moved.board.pyramids[0]?.x).toBe(1)
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const again = use(game, activated, { kind: UseKind.Move, minionId: small(0), x: 1, y: 0 })
        expect(again.board.pyramids[0]?.x).toBe(1)
    })

    it('gives royalty its suit alone where the Fool turned it over', () => {
        const page = minorCard(Suit.Swords, PAGE)
        const { game, state } = position({
            territories: square([CUP, ROD]),
            pyramids: [pyramid(small(0), 0, 0, Facing.East)],
            hands: [[Major.Fool], []],
            deck: [CUP + 1, page]
        })
        const played = act(game, state, { type: ActionType.PlayCard, cardId: Major.Fool })
        const turned = act(game, played, { type: ActionType.TurnOverCard, revealsInfo: true })
        expect(turned.discard).toEqual([Major.Fool, page])
        expect(hydrate(turned).currentFrame()?.power).toBe(Power.Sword)
    })
})

describe('suit powers', () => {
    it('grows or clones with an upright pyramid on a card, up to three in a space', () => {
        const { game, state } = position({
            territories: square([CUP, COIN]),
            pyramids: [pyramid(small(0), 0, 0), pyramid(medium(0), 0, 0), pyramid(small(1), 0, 0)]
        })
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        fails(() => use(game, activated, { kind: UseKind.Clone, minionId: small(0), size: 1 }))
        const grown = use(game, activated, {
            kind: UseKind.Grow,
            minionId: small(0),
            pieceId: medium(0)
        })
        expect(grown.board.pyramids.map((piece) => piece.id)).toContain(large(0))
        fails(() =>
            use(game, activated, { kind: UseKind.Grow, minionId: small(0), pieceId: small(1) })
        )
    })

    it('clones no larger than a pyramid of yours there', () => {
        const { game, state } = position({
            territories: square([CUP]),
            pyramids: [pyramid(small(0), 0, 0)]
        })
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        fails(() =>
            use(game, activated, {
                kind: UseKind.Clone,
                minionId: small(0),
                size: PyramidSize.Medium
            })
        )
        const cloned = use(game, activated, {
            kind: UseKind.Clone,
            minionId: small(0),
            size: PyramidSize.Small
        })
        expect(cloned.board.pyramids).toHaveLength(2)
    })

    it('grows past a size its owner has run out of, and not with none larger left', () => {
        const mediums = STOCK.piecesOf(0, PyramidSize.Medium).map((id) => pyramid(id, 1, 0))
        const larges = STOCK.piecesOf(0, PyramidSize.Large).map((id) => pyramid(id, 2, 0))
        const grow: PowerUse = { kind: UseKind.Grow, minionId: small(0), pieceId: small(0) }
        const growWith = (others: typeof mediums) => {
            const { game, state } = position({
                territories: square([CUP, ROD, COIN]),
                pyramids: [pyramid(small(0), 0, 0), ...others]
            })
            const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
            return use(game, activated, grow)
        }
        expect(growWith(mediums).board.pyramids).toContainEqual(pyramid(large(0), 0, 0))
        fails(() => growWith([...mediums, ...larges]))
    })

    it('moves a lying pyramid where it points, standing it up, never into the void', () => {
        const { game, state } = position({
            territories: square([ROD, CUP]),
            pyramids: [pyramid(small(0), 0, 0, Facing.East)],
            hands: [[ROD + 1], []]
        })
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const moved = use(game, activated, { kind: UseKind.Move, minionId: small(0), x: 1, y: 0 })
        expect(moved.board.pyramids).toEqual([pyramid(small(0), 1, 0)])
        const lost = position({
            territories: square([CUP]),
            pyramids: [pyramid(small(0), 0, -1, Facing.North)],
            hands: [[ROD], []]
        })
        const out = act(lost.game, lost.state, { type: ActionType.PlayCard, cardId: ROD })
        fails(() => use(lost.game, out, { kind: UseKind.Move, minionId: small(0), x: 0, y: -2 }))
    })

    it('does not let an upright pyramid use a rod', () => {
        const { game, state } = position({
            territories: square([ROD, CUP]),
            pyramids: [pyramid(small(0), 0, 0)]
        })
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        fails(() => use(game, activated, { kind: UseKind.Move, minionId: small(0), x: 0, y: 0 }))
    })

    it('builds from the draw pile, covering a card, not under another colour', () => {
        const { game, state } = position({
            territories: square([COIN, CUP]),
            pyramids: [pyramid(small(0), 0, 0, Facing.East)],
            deck: [Major.Star]
        })
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const built = use(game, activated, { kind: UseKind.Build, minionId: small(0) }, true)
        expect(built.board.territories.find((t) => t.x === 1)?.layers).toEqual([CUP, Major.Star])
        const blocked = position({
            territories: square([COIN, CUP]),
            pyramids: [pyramid(small(0), 0, 0, Facing.East), pyramid(small(1), 1, 0)]
        })
        const tried = act(blocked.game, blocked.state, {
            type: ActionType.ActivateTerritory,
            x: 0,
            y: 0
        })
        fails(() => use(blocked.game, tried, { kind: UseKind.Build, minionId: small(0) }, true))
    })

    it.each([
        ['small', small(0)],
        ['medium', medium(0)],
        ['large', large(0)]
    ])('shrinks a pyramid a size, or destroys a small one, attacked by a %s', (_, attacker) => {
        const attacked = (pieceId: number) => {
            const { game, state } = position({
                territories: square([SWORD, CUP]),
                pyramids: [pyramid(attacker, 0, 0, Facing.East), pyramid(pieceId, 1, 0)]
            })
            const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
            return use(game, activated, { kind: UseKind.Attack, minionId: attacker, pieceId })
                .board.pyramids.map((piece) => piece.id)
                .filter((id) => id !== attacker)
        }
        expect(attacked(large(1))).toEqual([medium(1)])
        expect(attacked(medium(1))).toEqual([small(1)])
        expect(attacked(small(1))).toEqual([])
    })

    it('never attacks with a pyramid itself', () => {
        const { game, state } = position({
            territories: square([SWORD, CUP]),
            pyramids: [pyramid(medium(0), 0, 0), pyramid(small(0), 0, 0)]
        })
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        fails(() =>
            use(game, activated, { kind: UseKind.Attack, minionId: medium(0), pieceId: medium(0) })
        )
    })

    it('shrinks a pyramid past a size its owner has run out of, destroying it with none left', () => {
        const mediums = STOCK.piecesOf(1, PyramidSize.Medium).map((id) => pyramid(id, 1, 1))
        const smalls = STOCK.piecesOf(1, PyramidSize.Small).map((id) => pyramid(id, 0, 1))
        const attackWith = (others: typeof mediums) => {
            const { game, state } = position({
                territories: square([SWORD, CUP, COIN, ROD, ROD + 1]),
                pyramids: [pyramid(small(0), 0, 0, Facing.East), pyramid(large(1), 1, 0), ...others]
            })
            const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
            return use(game, activated, {
                kind: UseKind.Attack,
                minionId: small(0),
                pieceId: large(1)
            })
                .board.pyramids.filter((piece) => piece.x === 1 && piece.y === 0)
                .map((piece) => piece.id)
        }
        expect(attackWith(mediums)).toEqual([small(1)])
        expect(attackWith([...mediums, ...smalls])).toEqual([])
    })

    it('attacks a card only when nobody stands on it, stranding the wasteland beyond', () => {
        const { game, state } = position({
            territories: square([SWORD, CUP]),
            pyramids: [pyramid(small(0), 0, 0, Facing.East), pyramid(small(1), 2, 0)]
        })
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const razed = use(game, activated, { kind: UseKind.AttackCard, minionId: small(0) })
        expect(razed.board.territories).toHaveLength(1)
        expect(razed.discard).toEqual([CUP])
        expect(razed.board.pyramids).toEqual([pyramid(small(0), 0, 0, Facing.East)])
    })

    it('uncovers the card beneath when the top one is destroyed', () => {
        const { game, state } = position({
            territories: [
                { x: 0, y: 0, cards: [SWORD] },
                { x: 1, y: 0, cards: [Major.Sun, CUP] }
            ],
            pyramids: [pyramid(small(0), 0, 0, Facing.East)]
        })
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const razed = use(game, activated, { kind: UseKind.AttackCard, minionId: small(0) })
        expect(razed.board.territories.find((t) => t.x === 1)?.layers).toEqual([Major.Sun])
    })
})

describe('major arcana', () => {
    it('has Death destroy the pyramid targeted whatever its size, but no card', () => {
        const { game, state } = position({
            territories: square([Major.Death, CUP]),
            pyramids: [pyramid(small(0), 0, 0, Facing.East), pyramid(large(1), 1, 0)]
        })
        const death = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const after = use(game, death, {
            kind: UseKind.Attack,
            minionId: small(0),
            pieceId: large(1)
        })
        expect(after.board.pyramids.map((piece) => piece.id)).toEqual([small(0)])
        expect(hydrate(after).turnFactionId).toBe(1)

        const empty = position({
            territories: square([Major.Death, CUP]),
            pyramids: [pyramid(small(0), 0, 0, Facing.East)]
        })
        const activate = { type: ActionType.ActivateTerritory, x: 0, y: 0 }
        const idle = act(empty.game, empty.state, activate)
        fails(() => use(empty.game, idle, { kind: UseKind.AttackCard, minionId: small(0) }))
    })

    describe('the Magician', () => {
        const draw = { kind: UseKind.Draw, minionId: small(0), count: 1 } as const
        const move = { kind: UseKind.Move, minionId: small(0), x: 1, y: 0 } as const
        const setup = (options: Partial<Parameters<typeof position>[0]> = {}) =>
            position({
                territories: square([CUP, ROD]),
                pyramids: [pyramid(small(0), 0, 0, Facing.East)],
                hands: [[Major.Magician], []],
                deck: [SWORD],
                ...options
            })
        const play = { type: ActionType.PlayCard, cardId: Major.Magician }

        it('draws a card, then takes a wild power', () => {
            const { game, state } = setup()
            const played = act(game, state, play)
            fails(() => use(game, played, move))
            // A card drawn must say it reveals information.
            fails(() => use(game, played, draw))
            const drawn = use(game, played, draw, true)
            expect(drawn.factions[0]?.hand).toEqual([SWORD])
            expect(hydrate(drawn).currentFrame()?.power).toBe(Power.Wild)
            const moved = use(game, drawn, move)
            expect(moved.board.pyramids).toEqual([pyramid(small(0), 1, 0)])
            expect(hydrate(moved).turnFactionId).toBe(1)
        })

        it('draws past six in the hand', () => {
            const hand = [CUP + 1, CUP + 2, CUP + 3, ROD + 1, ROD + 2, ROD + 3]
            const { game, state } = setup({
                territories: square([Major.Magician, ROD]),
                hands: [hand, []]
            })
            const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
            const drawn = use(game, activated, draw, true)
            expect(drawn.factions[0]?.handCount).toBe(7)
        })

        it('is wild at once with no card left to draw', () => {
            const { game, state } = setup({
                territories: square([Major.Magician, ROD]),
                hands: [[], []],
                deck: [],
                discard: []
            })
            const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
            expect(use(game, activated, move).board.pyramids).toEqual([pyramid(small(0), 1, 0)])
        })

        it('draws for the World too', () => {
            const { game, state } = setup({
                territories: square([Major.World, Major.Magician]),
                hands: [[], []]
            })
            const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
            const copied = use(game, activated, { kind: UseKind.Copy, x: 1, y: 0 })
            expect(use(game, use(game, copied, draw, true), move).board.pyramids[0]?.x).toBe(1)
        })
    })

    it('lets the Tower destroy a card whoever stands on it', () => {
        const { game, state } = position({
            territories: square([Major.Tower, CUP, ROD]),
            pyramids: [pyramid(small(0), 0, 0, Facing.East), pyramid(small(1), 1, 0)]
        })
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        fails(() => use(game, activated, { kind: UseKind.AttackCard, minionId: small(0) }))
        const razed = use(game, activated, {
            kind: UseKind.AttackCard,
            minionId: small(0),
            regardless: true
        })
        expect(razed.discard).toEqual([CUP])
        expect(razed.board.pyramids.map((piece) => piece.id)).toContain(small(1))
    })

    it('converts another colour with the Hierophant, standing the minion up', () => {
        const { game, state } = position({
            territories: square([Major.Hierophant, CUP]),
            pyramids: [pyramid(small(0), 0, 0, Facing.East), pyramid(large(1), 1, 0)]
        })
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const after = use(game, activated, {
            kind: UseKind.Convert,
            minionId: small(0),
            pieceId: large(1),
            size: PyramidSize.Large
        })
        expect(after.board.pyramids).toEqual([pyramid(small(0), 0, 0), pyramid(large(0), 1, 0)])
    })

    it("lets the Emperor's victim choose the cards it hands over", () => {
        const { game, state } = position({
            territories: square([Major.Emperor, CUP]),
            pyramids: [pyramid(medium(0), 0, 0, Facing.East), pyramid(small(1), 1, 0)],
            hands: [[1], [CUP + 1, ROD + 1, COIN + 1, SWORD + 1]]
        })
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const attacked = use(game, activated, {
            kind: UseKind.Attack,
            minionId: medium(0),
            pieceId: small(1),
            demand: 3
        })
        expect(attacked.machineState).toBe(MachineState.PayingTribute)
        expect(attacked.activePlayerIds).toEqual(['p2'])
        const paid = act(
            game,
            attacked,
            {
                type: ActionType.PayTribute,
                cardIds: [CUP + 1, ROD + 1, COIN + 1],
                revealsInfo: true
            },
            1
        )
        expect(paid.factions[0]?.handCount).toBe(4)
        expect(paid.factions[1]?.hand).toEqual([SWORD + 1])
        expect(hydrate(paid).turnFactionId).toBe(1)
    })

    it('gives the High Priestess two cards, one at a time, and another turn, without herself', () => {
        const { game, state } = position({
            territories: square([Major.HighPriestess, CUP]),
            pyramids: [pyramid(small(0), 0, 0)],
            hands: [[], []]
        })
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const draw = (count: number): PowerUse => ({
            kind: UseKind.Draw,
            minionId: small(0),
            count
        })
        fails(() => use(game, activated, draw(2), true))
        const one = use(game, activated, draw(1), true)
        expect(one.machineState).toBe(MachineState.Drawing)
        expect(one.factions[0]?.handCount).toBe(1)
        fails(() => act(game, one, { type: ActionType.Pass }))
        const drawn = act(game, one, { type: ActionType.DrawCards, revealsInfo: true })
        expect(drawn.machineState).toBe(MachineState.ChoosingOption)
        expect(hydrate(drawn).turnFactionId).toBe(0)
        expect(drawn.factions[0]?.handCount).toBe(2)
        fails(() => act(game, drawn, { type: ActionType.ActivateTerritory, x: 0, y: 0 }))
        // Stopping after one card still gives the turn, which may draw three of its own.
        const stopped = act(game, one, { type: ActionType.EndTurn })
        expect(stopped.machineState).toBe(MachineState.ChoosingOption)
        expect(hydrate(stopped).turnFactionId).toBe(0)
        const option = act(game, stopped, { type: ActionType.DrawCards, revealsInfo: true })
        expect(option.machineState).toBe(MachineState.Drawing)
        expect(drawsLeft(hydrate(option), 0)).toBe(2)
    })

    it('keeps the High Priestess from being played again in the turn she grants', () => {
        // Played with the draw pile empty, she is shuffled in and drawn again.
        const { game, state } = position({
            territories: square([CUP]),
            pyramids: [pyramid(small(0), 0, 0)],
            hands: [[Major.HighPriestess, Major.Sun]],
            deck: []
        })
        const played = act(game, state, {
            type: ActionType.PlayCard,
            cardId: Major.HighPriestess
        })
        const drawn = use(game, played, { kind: UseKind.Draw, minionId: small(0), count: 1 }, true)
        expect(drawn.machineState).toBe(MachineState.ChoosingOption)
        expect(drawn.factions[0]?.hand).toEqual([Major.Sun, Major.HighPriestess])
        expect(hydrate(drawn).turnFactionId).toBe(0)
        const again = { type: ActionType.PlayCard, cardId: Major.HighPriestess }
        fails(() => act(game, drawn, again))
        // Nor carried by the first use of her power.
        const reuse = { kind: UseKind.Draw, minionId: small(0), count: 0 }
        fails(() =>
            act(game, drawn, {
                type: ActionType.UsePower,
                use: reuse,
                play: Major.HighPriestess,
                revealsInfo: true
            })
        )
        // A pair with her may be discarded for a wild power, which does not use her.
        const pair = { type: ActionType.DiscardForWild, cardIds: [Major.Sun, Major.HighPriestess] }
        expect(act(game, drawn, pair).turn?.frames[0]?.power).toBe(Power.Wild)
        // On the player's next turn she may be.
        let later = act(game, drawn, { type: ActionType.Pass })
        later = act(game, later, { type: ActionType.Pass })
        expect(act(game, later, again).machineState).toBe(MachineState.UsingPowers)
    })

    it('passes over her where the Fool turns her up in the turn she grants', () => {
        // Reshuffled as the deck runs out, she comes off the new draw pile.
        const { game, state } = position({
            territories: square([CUP]),
            pyramids: [pyramid(small(0), 0, 0)],
            hands: [[Major.Fool], []],
            discard: [Major.HighPriestess],
            deck: []
        })
        const { turn } = state
        assert(turn, 'A turn is under way')
        turn.barred = [Major.HighPriestess]
        const turnOver = { type: ActionType.TurnOverCard, revealsInfo: true }
        const played = act(game, state, { type: ActionType.PlayCard, cardId: Major.Fool })
        const first = act(game, played, turnOver)
        expect(first.discard).toContain(Major.HighPriestess)
        expect(first.turn?.frames).toMatchObject([{ power: Power.Fool, used: 1 }])

        // As his second card, she ends his play.
        const fool = played.turn?.frames[0]
        assert(fool, 'The Fool is in play')
        fool.used = 1
        const second = act(game, played, turnOver)
        expect(second.discard).toContain(Major.HighPriestess)
        expect(hydrate(second).turnFactionId).toBe(1)
    })

    it('has the Fool play two cards from the draw pile, which must be used if they can', () => {
        const { game, state } = position({
            territories: square([CUP, ROD]),
            pyramids: [pyramid(small(0), 0, 0, Facing.East)],
            hands: [[Major.Fool], []],
            deck: [CUP + 1, ROD + 1]
        })
        const played = act(game, state, { type: ActionType.PlayCard, cardId: Major.Fool })
        const turned = act(game, played, { type: ActionType.TurnOverCard, revealsInfo: true })
        expect(turned.discard).toEqual([Major.Fool, ROD + 1])
        fails(() => act(game, turned, { type: ActionType.SkipPower }))
        expect(maySkip(hydrate(turned))).toBe(false)
        const moved = use(game, turned, { kind: UseKind.Move, minionId: small(0), x: 1, y: 0 })
        const second = act(game, moved, { type: ActionType.TurnOverCard, revealsInfo: true })
        expect(hydrate(second).currentFrame()?.power).toBe(Power.Cup)
        expect(second.machineState).toBe(MachineState.UsingPowers)
    })

    // Each game's only cards left: those played, on the board, or still to draw.
    const playOut = (hand: number, up: number[], left: number[]) => {
        const { game, state } = position({
            territories: square([CUP, ...up]),
            pyramids: [pyramid(small(0), 0, 0)],
            hands: [[hand], []],
            deck: [],
            discard: left,
            config: { extraCards: true }
        })
        const turnedOver: number[] = []
        let now = act(game, state, { type: ActionType.PlayCard, cardId: hand })
        for (let step = 0; step < 60; step++) {
            if (now.machineState !== MachineState.UsingPowers) return { turnedOver, now }
            const hydrated = hydrate(now)
            const [use] = legalUses(hydrated)
            if (maySkip(hydrated) && use?.kind !== UseKind.Copy) {
                now = act(game, now, { type: ActionType.SkipPower })
            } else if (use) {
                now = act(game, now, { type: ActionType.UsePower, use, revealsInfo: true })
            } else {
                now = act(game, now, { type: ActionType.TurnOverCard, revealsInfo: true })
                turnedOver.push(now.discard.at(-1) ?? -1)
            }
        }
        throw Error(`Still turning cards over: ${turnedOver.join(', ')}`)
    }

    it('never turns the Fool over by itself, with nothing else left to draw', () => {
        expect(playOut(Major.Fool, [], []).turnedOver).toEqual([])
    })

    it('shuffles what the Fool turned over back in, but not the Fool', () => {
        const { turnedOver, now } = playOut(Major.Fool, [], [SWORD])
        expect(turnedOver).toEqual([SWORD, SWORD])
        expect(now.discard.toSorted()).toEqual([Major.Fool, SWORD].toSorted())
        expect(now.reshuffled).toBe(true)
    })

    it.each([
        ['the Fool and the Doppelganger', Major.Fool, [], [DOPPELGANGER]],
        ['the Doppelganger as the Fool', DOPPELGANGER, [], [Major.Fool]],
        ['the World as the Fool', Major.World, [Major.Fool], [DOPPELGANGER]],
        ['the Doppelganger as the World', DOPPELGANGER, [Major.Fool], [Major.World]]
    ])('comes to an end with only %s to draw', (_name, hand, up, left) => {
        const { turnedOver } = playOut(hand, up, left)
        expect(turnedOver.length).toBeLessThan(10)
    })

    it('keeps the World off a Doppelganger that stands for the World', () => {
        const { game, state } = position({
            territories: square([CUP, DOPPELGANGER]),
            pyramids: [pyramid(small(0), 0, 0)],
            hands: [[Major.Fool], []],
            deck: [ROD, Major.World],
            config: { extraCards: true }
        })
        const played = act(game, state, { type: ActionType.PlayCard, cardId: Major.Fool })
        const turned = act(game, played, { type: ActionType.TurnOverCard, revealsInfo: true })
        expect(hydrate(turned).currentFrame()?.power).toBe(Power.World)
        fails(() => use(game, turned, { kind: UseKind.Copy, x: 1, y: 0 }))
        const skipped = act(game, turned, { type: ActionType.SkipPower })
        expect(hydrate(skipped).currentFrame()?.power).toBe(Power.Fool)
    })

    it('draws no cards only for the High Priestess, whose turn follows, and hides nothing', () => {
        const none = { kind: UseKind.Draw, minionId: small(0), count: 0 } as const
        const played = (cardId: Major) => {
            const { game, state } = position({
                territories: square([cardId]),
                pyramids: [pyramid(small(0), 0, 0)],
                deck: [],
                discard: []
            })
            const activate = { type: ActionType.ActivateTerritory, x: 0, y: 0 }
            return { game, state: act(game, state, activate) }
        }
        const priestess = played(Major.HighPriestess)
        const again = use(priestess.game, priestess.state, none)
        expect(again.machineState).toBe(MachineState.ChoosingOption)
        expect(hydrate(again).turnFactionId).toBe(0)
        const star = played(Major.Star)
        fails(() => use(star.game, star.state, none))
        expect(maySkip(hydrate(star.state))).toBe(true)
    })

    it('lays the Wheel of Fortune face down, seen only by its builder', () => {
        const { game, state } = position({
            territories: square([Major.WheelOfFortune]),
            pyramids: [pyramid(small(0), 0, 0, Facing.East)],
            deck: [Major.Sun]
        })
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const built = use(game, activated, { kind: UseKind.Build, minionId: small(0) }, true)
        expect(built.board.territories.find((t) => t.x === 1)?.layers).toEqual([{ hiddenId: 0 }])
        const mine = project(built, 'p1')
        const theirs = project(built, 'p2')
        expect(mine.hiddenCards[0]?.cardId).toBe(Major.Sun)
        expect(theirs.hiddenCards[0]?.cardId).toBeUndefined()
    })

    it('moves a card and its pyramids with the Moon, standing them up', () => {
        const { game, state } = position({
            territories: square([Major.Moon, CUP]),
            pyramids: [pyramid(small(0), 0, 0, Facing.South), pyramid(small(1), 0, 0, Facing.East)]
        })
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const moved = use(game, activated, {
            kind: UseKind.Transport,
            minionId: small(0),
            x: 2,
            y: 0
        })
        expect(moved.board.territories.map((t) => [t.x, t.layers])).toEqual([
            [1, [CUP]],
            [2, [Major.Moon]]
        ])
        expect(moved.board.pyramids).toEqual([pyramid(small(0), 2, 0), pyramid(small(1), 2, 0)])
    })

    it('has Judgement take back cards from the discards, not itself', () => {
        const { game, state } = position({
            territories: square([CUP]),
            pyramids: [pyramid(small(0), 0, 0)],
            hands: [[Major.Judgement], []],
            discard: [ROD, COIN, SWORD]
        })
        const played = act(game, state, { type: ActionType.PlayCard, cardId: Major.Judgement })
        const recalled = use(game, played, { kind: UseKind.Recall, minionId: small(0), count: 2 })
        expect(recalled.factions[0]?.hand).toEqual([SWORD, COIN])
        expect(recalled.discard).toEqual([ROD, Major.Judgement])
    })

    it('lets the World take on another major on the board', () => {
        const { game, state } = position({
            territories: square([Major.World, Major.Star]),
            pyramids: [pyramid(small(0), 0, 0)],
            hands: [[], []]
        })
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const copied = use(game, activated, { kind: UseKind.Copy, x: 1, y: 0 })
        expect(hydrate(copied).currentFrame()?.power).toBe(Power.Star)
        const drawn = use(game, copied, { kind: UseKind.Draw, minionId: small(0), count: 4 }, true)
        expect(drawn.factions[0]?.handCount).toBe(4)
    })

    it('lets the World take on the High Priestess, each giving one more turn, whichever is first', () => {
        const worldAt = { x: 0, y: 0 }
        const priestessAt = { x: 1, y: 0 }
        for (const order of [
            [worldAt, priestessAt],
            [priestessAt, worldAt]
        ]) {
            const { game, state } = position({
                territories: square([Major.World, Major.HighPriestess]),
                pyramids: [pyramid(small(0), 0, 0), pyramid(small(0, 1), 1, 0)],
                hands: [[], []]
            })
            let now = state
            for (const space of order) {
                now = act(game, now, { type: ActionType.ActivateTerritory, ...space })
                if (space === worldAt) now = use(game, now, { kind: UseKind.Copy, ...priestessAt })
                const minionId = space === worldAt ? small(0) : small(0, 1)
                now = use(game, now, { kind: UseKind.Draw, minionId, count: 0 }, true)
                now = act(game, now, { type: ActionType.EndTurn })
                expect(now.machineState).toBe(MachineState.ChoosingOption)
                expect(hydrate(now).turnFactionId).toBe(0)
            }
            for (const space of order) {
                fails(() => act(game, now, { type: ActionType.ActivateTerritory, ...space }))
            }
        }
    })

    it('counts the Portal and the Doppelganger among the majors the World takes on', () => {
        const { game, state } = position({
            territories: square([Major.World, PORTAL, DOPPELGANGER, CUP]),
            pyramids: [pyramid(small(0), 0, 0)],
            hands: [[], []],
            discard: [Major.Star],
            config: { extraCards: true }
        })
        const [, portal, doppelganger, cup] = state.board.territories
        assert(portal && doppelganger && cup, 'Four territories')
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const teleporting = use(game, activated, { kind: UseKind.Copy, x: portal.x, y: portal.y })
        expect(hydrate(teleporting).currentFrame()?.power).toBe(Power.Portal)
        const moved = use(game, teleporting, {
            kind: UseKind.Move,
            minionId: small(0),
            x: cup.x,
            y: cup.y
        })
        expect(moved.board.pyramids).toEqual([pyramid(small(0), cup.x, cup.y)])
        const mimic = { kind: UseKind.Copy, x: doppelganger.x, y: doppelganger.y } as const
        const drawing = use(game, activated, mimic)
        expect(hydrate(drawing).currentFrame()?.power).toBe(Power.Star)
    })

    it('gives the Doppelganger the last discard’s power and value', () => {
        const { game, state } = position({
            territories: square([CUP, ROD]),
            pyramids: [pyramid(small(0), 0, 0, Facing.East)],
            hands: [[DOPPELGANGER], []],
            discard: [ROD + 1],
            config: { extraCards: true }
        })
        const played = act(game, state, { type: ActionType.PlayCard, cardId: DOPPELGANGER })
        expect(hydrate(played).currentFrame()?.power).toBe(Power.Rod)
        expect(hydrate(played).cardValue(DOPPELGANGER)).toBe(3)
    })

    it('teleports through the Portal to any other territory', () => {
        const { game, state } = position({
            territories: [
                { x: 0, y: 0, cards: [PORTAL] },
                { x: 0, y: 1, cards: [CUP] },
                { x: 0, y: 2, cards: [ROD] }
            ],
            pyramids: [pyramid(small(0), 0, 0)],
            config: { extraCards: true }
        })
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const moved = use(game, activated, { kind: UseKind.Move, minionId: small(0), x: 0, y: 2 })
        expect(moved.board.pyramids).toEqual([pyramid(small(0), 0, 2)])
    })

    it('places any size on empty wasteland with the Lovers', () => {
        const { game, state } = position({
            territories: square([Major.Lovers]),
            pyramids: [pyramid(small(0), 0, 0, Facing.East)]
        })
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const placed = use(game, activated, {
            kind: UseKind.PlaceInWasteland,
            minionId: small(0),
            x: 0,
            y: 1,
            size: PyramidSize.Large
        })
        expect(placed.board.pyramids).toEqual([pyramid(small(0), 0, 0), pyramid(large(0), 0, 1)])
    })

    it('turns any pyramid nearby with the Devil', () => {
        const { game, state } = position({
            territories: square([Major.Devil, CUP]),
            pyramids: [pyramid(small(0), 0, 0), pyramid(small(1), 1, 0)]
        })
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const turned = use(game, activated, {
            kind: UseKind.ReorientAround,
            minionId: small(0),
            facings: [{ pieceId: small(1), facing: Facing.West }]
        })
        expect(turned.board.pyramids[1]?.facing).toBe(Facing.West)
        const same = [{ pieceId: small(1), facing: Facing.Up }]
        const nothing = { kind: UseKind.ReorientAround, minionId: small(0), facings: same } as const
        fails(() => use(game, activated, nothing))
    })

    it('trades hands with Justice', () => {
        const { game, state } = position({
            territories: square([Major.Justice]),
            pyramids: [pyramid(small(0), 0, 0)],
            hands: [[CUP], [ROD, COIN]]
        })
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const traded = use(
            game,
            activated,
            {
                kind: UseKind.Trade,
                minionId: small(0),
                withPlayerId: state.factions[1]?.playerId ?? ''
            },
            true
        )
        expect(traded.factions.map((faction) => faction.hand)).toEqual([[ROD, COIN], [CUP]])
    })

    it('destroys the whole space with the Hanged Man', () => {
        const { game, state } = position({
            territories: square([Major.HangedMan, CUP]),
            pyramids: [pyramid(small(0), 0, 0), pyramid(small(1), 0, 0), pyramid(small(1, 1), 1, 0)]
        })
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const after = use(game, activated, { kind: UseKind.DestroySpace, minionId: small(0) })
        expect(after.board.pyramids).toEqual([pyramid(small(1, 1), 1, 0)])
        expect(after.discard).toEqual([Major.HangedMan])
    })

    it('lets the Hermit ignore the limit and the Chariot move twice', () => {
        const crowd = [small(1), small(1, 1), small(1, 2)].map((id) => pyramid(id, 1, 0))
        const { game, state } = position({
            territories: square([Major.Hermit, CUP]),
            pyramids: [pyramid(small(0), 0, 0), ...crowd]
        })
        const hermit = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const moved = use(game, hermit, { kind: UseKind.Move, minionId: small(0), x: 1, y: 0 })
        expect(moved.board.pyramids[0]).toEqual(pyramid(small(0), 1, 0))
        const chariot = position({
            territories: square([Major.Chariot, CUP, ROD]),
            pyramids: [pyramid(small(0), 0, 0)]
        })
        const driven = act(chariot.game, chariot.state, {
            type: ActionType.ActivateTerritory,
            x: 0,
            y: 0
        })
        const once = use(chariot.game, driven, {
            kind: UseKind.Move,
            minionId: small(0),
            x: 1,
            y: 0
        })
        expect(once.machineState).toBe(MachineState.UsingPowers)
        const twice = use(chariot.game, once, {
            kind: UseKind.Move,
            minionId: small(0),
            x: 2,
            y: 0
        })
        expect(twice.board.pyramids).toEqual([pyramid(small(0), 2, 0)])
    })

    it('builds with Temperance under other colours, and with the Sun from the hand', () => {
        const { game, state } = position({
            territories: square([Major.Temperance, CUP]),
            pyramids: [pyramid(small(0), 0, 0, Facing.East), pyramid(small(1), 1, 0)],
            deck: [ROD]
        })
        const activated = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const built = use(game, activated, { kind: UseKind.Build, minionId: small(0) }, true)
        expect(built.board.territories.find((t) => t.x === 1)?.layers).toEqual([CUP, ROD])
        const sun = position({
            territories: square([Major.Sun]),
            pyramids: [pyramid(small(0), 0, 0, Facing.East)],
            hands: [[Major.Star], []]
        })
        const shone = act(sun.game, sun.state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const laid = use(sun.game, shone, {
            kind: UseKind.Build,
            minionId: small(0),
            cardId: Major.Star
        })
        expect(laid.board.territories.find((t) => t.x === 1)?.layers).toEqual([Major.Star])
    })
})

describe('the end', () => {
    it('may be called only once the draw pile has been made again', () => {
        const { game, state } = position({ territories: square([CUP]) })
        fails(() => act(game, state, { type: ActionType.CallEnd }))
        const ready = position({ territories: square([CUP]), reshuffled: true })
        const called = act(ready.game, ready.state, { type: ActionType.CallEnd })
        expect(called.endCallerId).toBe(called.factions[0]?.playerId)
        expect(hydrate(called).lastTurnsLeft()).toBe(2)
    })

    it('gives everyone a last turn, the caller last, then scores', () => {
        const { game, state } = position({
            players: 3,
            territories: square([minorCard(Suit.Cups, 7), Major.Sun, minorCard(Suit.Rods, 4)]),
            pyramids: [pyramid(small(0), 0, 0), pyramid(small(1), 1, 0), pyramid(small(2), 2, 0)],
            reshuffled: true
        })
        const left = () => hydrate(after).lastTurnsLeft()
        let after = act(game, state, { type: ActionType.CallEnd })
        expect(left()).toBe(3)
        after = act(game, after, { type: ActionType.Pass })
        expect(left()).toBe(2)
        after = act(game, after, { type: ActionType.Pass })
        expect(left()).toBe(1)
        expect(after.machineState).toBe(MachineState.ChoosingOption)
        expect(hydrate(after).turnFactionId).toBe(0)
        after = act(game, after, { type: ActionType.Pass })
        expect(after.machineState).toBe(MachineState.EndOfGame)
        expect(after.result).toBe(GameResult.Win)
        expect(after.winningPlayerIds).toEqual(['p2'])
        const final = hydrate(after)
        expect(final.factions.map((faction) => final.scoreOf(faction.id))).toEqual([7, 19, 4])
    })

    it('shares a draw among players tied for the best score', () => {
        const { game, state } = position({
            territories: square([minorCard(Suit.Cups, 5), minorCard(Suit.Rods, 5)]),
            pyramids: [pyramid(small(0), 0, 0), pyramid(small(1), 1, 0)],
            reshuffled: true
        })
        let after = act(game, state, { type: ActionType.CallEnd })
        after = act(game, after, { type: ActionType.Pass })
        after = act(game, after, { type: ActionType.Pass })
        expect(after.result).toBe(GameResult.Draw)
        expect(after.winningPlayerIds).toEqual(['p1', 'p2'])
    })

    it('turns face-down cards up to score them', () => {
        const { game, state } = position({
            territories: square([Major.WheelOfFortune]),
            pyramids: [pyramid(small(0), 0, 0)],
            deck: [Major.World],
            reshuffled: true
        })
        let after = act(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        after = use(game, after, { kind: UseKind.Build, minionId: small(0) }, true)
        expect(hydrate(after).scoreOf(0)).toBe(0)
        after = act(game, after, { type: ActionType.CallEnd })
        after = act(game, after, { type: ActionType.Pass })
        after = act(game, after, { type: ActionType.Pass })
        expect(after.machineState).toBe(MachineState.EndOfGame)
        expect(after.board.territories[0]?.layers).toEqual([Major.WheelOfFortune, Major.World])
        expect(after.winningPlayerIds).toEqual(['p1'])
    })

    it('comes at once, a draw between everyone, when the last territory is destroyed', () => {
        const { game, state } = position({
            players: 3,
            territories: square([CUP]),
            pyramids: [pyramid(small(0), 1, 0, Facing.West), pyramid(small(1), 0, 1)],
            hands: [[SWORD], [ROD], []]
        })
        const played = act(game, state, { type: ActionType.PlayCard, cardId: SWORD })
        const after = use(game, played, { kind: UseKind.AttackCard, minionId: small(0) })
        expect(after.board).toEqual({ territories: [], pyramids: [] })
        expect(after.machineState).toBe(MachineState.EndOfGame)
        expect(after.result).toBe(GameResult.Draw)
        expect(after.winningPlayerIds).toEqual(['p1', 'p2', 'p3'])
        assert(ZarcanaGameStateValidator.Check(after), 'A finished game is canonical')
        expect(() => validateGameResult(after)).not.toThrow()
        expect(after.activePlayerIds).toEqual([])
    })

    it('comes with the last territory even with powers and turns still to come', () => {
        const { game, state } = position({
            territories: square([CUP]),
            pyramids: [pyramid(small(0), 0, 0)],
            hands: [[Major.Fool], []],
            deck: [COIN, Major.HangedMan]
        })
        assert(state.turn, 'A turn is under way')
        state.turn.extraTurns = 1
        const played = act(game, state, { type: ActionType.PlayCard, cardId: Major.Fool })
        const turned = act(game, played, { type: ActionType.TurnOverCard, revealsInfo: true })
        expect(hydrate(turned).currentFrame()?.cardId).toBe(Major.HangedMan)
        const after = use(game, turned, { kind: UseKind.DestroySpace, minionId: small(0) })
        expect(after.machineState).toBe(MachineState.EndOfGame)
        expect(after.result).toBe(GameResult.Draw)
    })

    it('waits while a card is left under the one destroyed', () => {
        const { game, state } = position({
            territories: [{ x: 0, y: 0, cards: [ROD, CUP] }],
            pyramids: [pyramid(small(0), 1, 0, Facing.West)],
            hands: [[SWORD], []]
        })
        const played = act(game, state, { type: ActionType.PlayCard, cardId: SWORD })
        const after = use(game, played, { kind: UseKind.AttackCard, minionId: small(0) })
        expect(after.machineState).toBe(MachineState.ChoosingOption)
        expect(after.board.territories).toEqual([{ x: 0, y: 0, layers: [ROD] }])
    })

    it('comes with the next option in a game already left with no territories', () => {
        const { game, state } = position()
        const after = act(game, state, { type: ActionType.Pass })
        expect(after.machineState).toBe(MachineState.EndOfGame)
        expect(after.result).toBe(GameResult.Draw)
    })
})
