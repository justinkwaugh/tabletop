import { assert, type GameAction, Prng, type Visibility } from '@tabletop/common'
import { Facing, Major, minorCard, Suit } from '@tabletop/card-territory'
import { describe, expect, it } from 'vitest'
import { isBid } from '../actions/bid.js'
import { isDrawCards } from '../actions/drawCards.js'
import { isPayTribute } from '../actions/payTribute.js'
import { isUsePower } from '../actions/usePower.js'
import { isFaceDown, STOCK } from '../model/board.js'
import { deckCards } from '../model/cards.js'
import { ZarcanaGameStateValidator, type ZarcanaProjectedState } from '../model/gameState.js'
import { type PowerUse, UseKind } from '../model/uses.js'
import { ActionType } from './actions.js'
import { Length } from './config.js'
import { ZarcanaRuntime } from './runtime.js'
import {
    actionBase,
    chooseAction,
    createGame,
    engine,
    hydrate,
    playerIdsFor,
    startGame,
    userAction,
    type ZarcanaGame
} from './tests/playthrough.js'
import { position, pyramid, SPOT } from './tests/position.js'

// The test positions' draw piles hold the two extra cards.
const EXTRA_CARDS = { extraCards: true }

function perspectives(state: ZarcanaProjectedState): Visibility.Perspective[] {
    return [
        { kind: 'spectator' },
        ...state.players.map((player) => ({ kind: 'player', playerId: player.playerId }) as const)
    ]
}

function sees(perspective: Visibility.Perspective, playerId: string | undefined): boolean {
    return perspective.kind === 'player' && perspective.playerId === playerId
}

// What every Perspective of `state` must hold to: its own hand, bid and face-down cards alone, no
// draw pile and no seeds; and a hypothetical game filled in from it whole, with every card once.
function expectSecretsKept(game: ZarcanaGame, state: ZarcanaProjectedState) {
    for (const perspective of perspectives(state)) {
        assert(ZarcanaGameStateValidator.Check(state), 'The test game is canonical')
        const view = ZarcanaRuntime.visibility.state.project(state, perspective, {
            config: game.config
        })
        for (const [index, faction] of view.factions.entries()) {
            const own = sees(perspective, faction.playerId)
            expect(faction.hand).toEqual(own ? state.factions[index]?.hand : undefined)
            expect(faction.bid).toEqual(own ? state.factions[index]?.bid : undefined)
            expect(faction.hasBid).toBe(state.factions[index]?.hasBid)
            expect(faction.handCount).toBe(state.factions[index]?.handCount)
        }
        for (const [index, card] of view.hiddenCards.entries()) {
            const own = sees(perspective, card.playerId)
            expect(card.cardId).toBe(own ? state.hiddenCards[index]?.cardId : undefined)
        }
        expect(view).not.toHaveProperty('masterSeed')
        expect(view.protectedPrng).toEqual({ seed: 0, invocations: 0 })
        expect(view.deck).toEqual({ items: [], remaining: state.deck.remaining })
        expect(() => ZarcanaRuntime.hydrator.hydrateState(view)).not.toThrow()

        const explored = ZarcanaRuntime.exploration.createFromProjectedState({
            game,
            state: view,
            actions: [],
            perspective,
            random: new Prng({ seed: 7, invocations: 0 }).random
        })
        assert(ZarcanaGameStateValidator.Check(explored), 'A hypothetical game is canonical')
        expect(explored.deck.items).toHaveLength(state.deck.remaining)
        const cards = [
            ...explored.board.territories.flatMap((territory) =>
                territory.layers.flatMap((layer) => (isFaceDown(layer) ? [] : [layer]))
            ),
            ...explored.hiddenCards.map((card) => card.cardId),
            ...explored.discard,
            ...explored.deck.items,
            ...explored.factions.flatMap((faction) => faction.hand ?? [])
        ]
        expect(new Set(cards).size).toBe(cards.length)
        const deck = new Set(deckCards(game.config.extraCards === true))
        expect(cards.every((cardId) => cardId !== undefined && deck.has(cardId))).toBe(true)
        for (const faction of explored.factions) {
            expect(faction.hand).toHaveLength(faction.handCount)
        }
    }
}

function seenActions(game: ZarcanaGame, state: ZarcanaProjectedState, action: GameAction) {
    return perspectives(state).map((perspective) => ({
        actor: sees(perspective, action.playerId),
        seen: ZarcanaRuntime.visibility.actions.project(action, perspective, {
            config: game.config
        })
    }))
}

function take(
    game: ZarcanaGame,
    state: ZarcanaProjectedState,
    fields: Record<string, unknown> & { type: ActionType },
    factionId = hydrate(state).turnFaction().id
) {
    const { playerId } = hydrate(state).faction(factionId)
    const action = userAction({ ...actionBase(game, playerId), ...fields })
    const { processedActions, updatedState } = engine.executeCanonicalAction({
        game,
        state,
        action
    })
    const [taken] = processedActions
    assert(taken !== undefined, 'The action was taken')
    return { taken, state: updatedState }
}

const usePower = (use: PowerUse, revealsInfo = false) => ({
    type: ActionType.UsePower,
    use,
    ...(revealsInfo ? { revealsInfo: true } : {})
})

describe('what each Perspective sees', () => {
    it.each([2, 3, 6])('keeps every secret through random games of %i players', (players) => {
        const { game, state: initial } = startGame(
            createGame({ length: Length.Short, extraCards: true }, playerIdsFor(players))
        )
        const random = new Prng({ seed: players, invocations: 0 }).random
        let state = initial
        for (let step = 0; step < 4000; step++) {
            if (step < players + 2 || step % 9 === 0) expectSecretsKept(game, state)
            const action = chooseAction(game, state, random)
            if (action === undefined) break
            state = engine.executeCanonicalAction({ game, state, action }).updatedState
        }
        expectSecretsKept(game, state)
        expect(state.result).toBeDefined()
    })

    it('shows a bid only to its bidder, and holding back to nobody else', () => {
        const { game, state } = startGame(createGame({}, playerIdsFor(3)))
        const cardId = state.factions[0]?.hand?.[0]
        const bid = take(game, state, { type: ActionType.Bid, cardId }, 0)
        expectSecretsKept(game, bid.state)
        for (const { actor, seen } of seenActions(game, bid.state, bid.taken)) {
            assert(isBid(seen), 'Still a bid')
            expect(seen.cardId).toBe(actor ? cardId : undefined)
        }
        const held = take(game, bid.state, { type: ActionType.Bid }, 1)
        expectSecretsKept(game, held.state)
    })

    it('lets no player turn the bids up before every bid is in', () => {
        const { game, state } = startGame(createGame({}, playerIdsFor(3)))
        const cardId = state.factions[0]?.hand?.[0]
        const bid = take(game, state, { type: ActionType.Bid, cardId }, 0)
        const reveal = { type: ActionType.RevealBids, revealsInfo: true }
        expect(() => take(game, bid.state, reveal, 1)).toThrow()
    })

    it('shows a card drawn only to the player who drew it', () => {
        const { game, state } = position({
            config: EXTRA_CARDS,
            territories: [{ x: 0, y: 0, cards: [SPOT(Suit.Cups)] }]
        })
        const drawn = take(game, state, { type: ActionType.DrawCards, revealsInfo: true })
        expectSecretsKept(game, drawn.state)
        assert(isDrawCards(drawn.taken) && drawn.taken.metadata, 'The draw was recorded')
        const { metadata } = drawn.taken
        for (const { actor, seen } of seenActions(game, drawn.state, drawn.taken)) {
            assert(isDrawCards(seen), 'Still a draw')
            expect(seen.metadata?.drawn).toEqual(actor ? metadata.drawn : undefined)
            expect(seen.metadata?.drawnCount).toBe(1)
        }
    })

    it("shows the Star's cards only to the player who drew them", () => {
        const minionId = STOCK.piecesOf(0, 1)[0] ?? -1
        const { game, state } = position({
            config: EXTRA_CARDS,
            territories: [{ x: 0, y: 0, cards: [Major.Star] }],
            pyramids: [pyramid(minionId, 0, 0)]
        })
        const activated = take(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const draw: PowerUse = { kind: UseKind.Draw, minionId, count: 4 }
        const drawn = take(game, activated.state, usePower(draw, true))
        assert(isUsePower(drawn.taken) && drawn.taken.metadata, 'The use was recorded')
        const { metadata } = drawn.taken
        expect(metadata.drawn).toHaveLength(4)
        for (const { actor, seen } of seenActions(game, drawn.state, drawn.taken)) {
            assert(isUsePower(seen), 'Still a use')
            expect(seen.metadata?.drawn).toEqual(actor ? metadata.drawn : undefined)
            expect(seen.metadata?.drawnCount).toBe(4)
        }
    })

    it("shows the Emperor's tribute only to the two players it passes between", () => {
        const attacker = STOCK.piecesOf(0, 1)[0] ?? -1
        const victim = STOCK.piecesOf(1, 1)[0] ?? -1
        const cards = [minorCard(Suit.Cups, 4), minorCard(Suit.Rods, 4)]
        const { game, state } = position({
            config: EXTRA_CARDS,
            players: 3,
            territories: [
                { x: 0, y: 0, cards: [Major.Emperor] },
                { x: 1, y: 0, cards: [SPOT(Suit.Discs)] }
            ],
            pyramids: [pyramid(attacker, 0, 0, Facing.East), pyramid(victim, 1, 0)],
            hands: [[], cards, []]
        })
        const activated = take(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
        const demand: PowerUse = {
            kind: UseKind.Attack,
            minionId: attacker,
            pieceId: victim,
            demand: 1
        }
        const struck = take(game, activated.state, usePower(demand))
        const paid = take(
            game,
            struck.state,
            { type: ActionType.PayTribute, cardIds: cards.slice(0, 1), revealsInfo: true },
            1
        )
        // The taker has the card in the hand they now see; the action names it to its giver.
        expect(paid.state.factions[0]?.hand).toEqual(cards.slice(0, 1))
        expectSecretsKept(game, paid.state)
        for (const { actor, seen } of seenActions(game, paid.state, paid.taken)) {
            assert(isPayTribute(seen), 'Still a tribute')
            expect(seen.cardIds).toEqual(actor ? cards.slice(0, 1) : undefined)
            expect(seen.metadata).toEqual({ toPlayerId: game.players[0]?.id, count: 1 })
        }
    })

    it('shows only the hand each player now holds after a trade, and a face-down card to its layer', () => {
        const minionId = STOCK.piecesOf(0, 1)[0] ?? -1
        const setup = (cardId: number) =>
            position({
                config: EXTRA_CARDS,
                territories: [
                    { x: 0, y: 0, cards: [cardId] },
                    { x: 1, y: 0, cards: [SPOT(Suit.Discs)] }
                ],
                pyramids: [pyramid(minionId, 0, 0, Facing.East)],
                hands: [[SPOT(Suit.Cups)], [SPOT(Suit.Rods), SPOT(Suit.Swords)]]
            })
        const withPlayerId = setup(Major.Justice).state.factions[1]?.playerId ?? ''
        const uses: [number, PowerUse][] = [
            [Major.Justice, { kind: UseKind.Trade, minionId, withPlayerId }],
            [Major.WheelOfFortune, { kind: UseKind.Build, minionId }]
        ]
        for (const [cardId, use] of uses) {
            const { game, state } = setup(cardId)
            const activated = take(game, state, { type: ActionType.ActivateTerritory, x: 0, y: 0 })
            expect(() => take(game, activated.state, usePower(use))).toThrow()
            const used = take(game, activated.state, usePower(use, true))
            expectSecretsKept(game, used.state)
            for (const { seen } of seenActions(game, used.state, used.taken)) {
                assert(isUsePower(seen), 'Still a use')
                expect(seen.metadata?.laid).toBeUndefined()
            }
        }
    })
})
