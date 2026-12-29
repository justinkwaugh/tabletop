import { ActionSource, assert, GameEngine, type Visibility } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { isDiscard } from '../actions/discard.js'
import { isEndHand } from '../actions/endHand.js'
import { isExchange } from '../actions/exchange.js'
import { Deck, Suit } from '../components/cards.js'
import { BidColour, Contract } from '../components/contracts.js'
import { ViraGameStateValidator, type ViraProjectedState } from '../model/gameState.js'
import {
    cards,
    forehandDeclares,
    opponentsKeepTheirCards,
    playOut,
    seats,
    stackDeal,
    startTestGame,
    suitedDeal,
    type TestSession
} from '../util/testHelper.js'
import { ActionType } from './actions.js'
import { MachineState } from './states.js'
import { ViraRuntime } from './runtime.js'

const Ranks = ['A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2']

function perspectives(state: ViraProjectedState): Visibility.Perspective[] {
    return [
        { kind: 'spectator' },
        ...state.turnManager.turnOrder.map((playerId) => ({ kind: 'player', playerId }) as const)
    ]
}

// What the Perspective is sent, which must hydrate on its own screen.
function project(session: TestSession, perspective: Visibility.Perspective) {
    const state = session.state
    assert(ViraGameStateValidator.Check(state), 'The test game is canonical')
    const view = ViraRuntime.visibility.state.project(state, perspective, {
        config: session.game.config
    })
    expect(() => ViraRuntime.hydrator.hydrateState(structuredClone(view))).not.toThrow()
    return view
}

function viewer(perspective: Visibility.Perspective): string | undefined {
    return perspective.kind === 'player' ? perspective.playerId : undefined
}

describe('what each Perspective sees', () => {
    it('shows each player only their own hand, and nobody the stock', () => {
        const session = startTestGame()
        for (const perspective of perspectives(session.state)) {
            const view = project(session, perspective)
            for (const player of view.players) {
                expect(player.hand !== undefined).toBe(viewer(perspective) === player.playerId)
                expect(player.handCount).toBe(13)
            }
            expect(view.stock).toBeUndefined()
            expect(view.stockCount).toBe(13)
        }
    })

    it('shows the cards turned for trumps to everyone, and still nobody the stock', () => {
        const session = startTestGame()
        suitedDeal(session)
        forehandDeclares(session, { contract: Contract.Vingel6 })
        const turnCards = session.actions.find((action) => action.type === ActionType.TurnCards)
        assert(turnCards !== undefined, 'The game turned cards')
        for (const perspective of perspectives(session.state)) {
            const view = project(session, perspective)
            expect(view.turned).toEqual(cards(Suit.Clubs, 'A', 'K'))
            expect(view.stock).toBeUndefined()
            const seen = ViraRuntime.visibility.actions.project(turnCards, perspective, {
                config: session.game.config
            })
            expect('metadata' in seen && seen.metadata).toEqual({
                cardIds: cards(Suit.Clubs, 'A', 'K')
            })
        }
    })

    it('shows an exchange’s discards and draws only to the player exchanging', () => {
        const session = startTestGame()
        suitedDeal(session)
        const [forehand = ''] = seats(session)
        forehandDeclares(session, { contract: Contract.Begar, colour: BidColour.Plain })
        session.act(forehand, ActionType.NameTrump, { suit: Suit.Hearts })
        const [action] = session.act(forehand, ActionType.Exchange, {
            cardIds: cards(Suit.Hearts, '2', '3')
        })
        assert(isExchange(action), 'The declarer exchanged')
        for (const perspective of perspectives(session.state)) {
            const own = viewer(perspective) === forehand
            const seen = ViraRuntime.visibility.actions.project(action, perspective, {
                config: session.game.config
            })
            expect('cardIds' in seen && seen.cardIds !== undefined).toBe(own)
            const metadata = 'metadata' in seen ? seen.metadata : undefined
            expect(metadata).toMatchObject({ count: 2 })
            expect(typeof metadata === 'object' && metadata !== null && 'drawn' in metadata).toBe(
                own
            )
            const declarer = project(session, perspective).players.find(
                (player) => player.playerId === forehand
            )
            expect(declarer?.discards !== undefined).toBe(own)
            expect(declarer?.discardCount).toBe(2)
        }
    })

    it.each([
        {
            contract: 'gask 2, before taking the stock',
            bid: { contract: Contract.Gask2, colour: BidColour.Plain },
            cardIds: cards(Suit.Hearts, ...Ranks.slice(2)),
            metadata: { kept: 2 }
        },
        {
            contract: 'vira, after taking the stock',
            bid: { contract: Contract.Vira, colour: BidColour.Plain },
            cardIds: cards(Suit.Clubs, ...Ranks),
            metadata: {}
        },
        {
            contract: 'a solo petite misär',
            bid: { contract: Contract.SoloPetiteMisar },
            cardIds: cards(Suit.Hearts, 'A'),
            metadata: {}
        }
    ])('shows the cards discarded in $contract only to the declarer', (discard) => {
        const { bid, cardIds, metadata } = discard
        const session = startTestGame()
        suitedDeal(session)
        const forehand = forehandDeclares(session, bid)
        const [action] = session.act(forehand, ActionType.Discard, { cardIds })
        assert(isDiscard(action), 'The declarer discarded')
        for (const perspective of perspectives(session.state)) {
            const own = viewer(perspective) === forehand
            const seen = ViraRuntime.visibility.actions.project(action, perspective, {
                config: session.game.config
            })
            expect('cardIds' in seen ? seen.cardIds : undefined).toEqual(own ? cardIds : undefined)
            expect('metadata' in seen && seen.metadata).toEqual(metadata)
            const declarer = project(session, perspective).players.find(
                (player) => player.playerId === forehand
            )
            expect(declarer?.discards).toEqual(own ? cardIds : undefined)
            expect(declarer?.discardCount).toBe(cardIds.length)
        }
    })

    it('shows everyone an ouverte declarer’s hand', () => {
        const session = startTestGame()
        const [forehand = ''] = seats(session)
        forehandDeclares(session, { contract: Contract.SoloGrandeMisarOuverteRoyale })
        for (const perspective of perspectives(session.state)) {
            const view = project(session, perspective)
            const declarer = view.players.find((player) => player.playerId === forehand)
            expect(declarer?.hand).toEqual(session.hand(forehand))
        }
    })

    it('keeps the opponents’ hands from each other in solo grande misär ouverte royale', () => {
        const session = startTestGame()
        const [forehand = '', middle = '', dealer = ''] = seats(session)
        forehandDeclares(session, { contract: Contract.SoloGrandeMisarOuverteRoyale })
        for (const playerId of [middle, dealer]) {
            const shown = project(session, { kind: 'player', playerId })
                .players.filter((player) => player.hand !== undefined)
                .map((player) => player.playerId)
            expect(shown.sort()).toEqual([forehand, playerId].sort())
        }
    })

    it('shows the low guards a player held passing a gök only to them', () => {
        const session = startTestGame()
        suitedDeal(session)
        const [forehand = '', middle = '', dealer = ''] = seats(session)
        session.act(forehand, ActionType.Bid, {
            bid: { contract: Contract.Begar, colour: BidColour.Plain }
        })
        session.act(middle, ActionType.Bid, { bid: { contract: Contract.Gok } })

        // The dealer's own view can count their low guards and pass before the host confirms.
        const engine = new GameEngine(ViraRuntime)
        const perspective = { kind: 'player', playerId: dealer } as const
        const pass = {
            id: 'guarded-pass',
            gameId: session.game.id,
            playerId: dealer,
            source: ActionSource.User,
            type: ActionType.Pass
        }
        const view = project(session, perspective)
        expect(() =>
            engine.executeAction({ game: session.game, state: view, action: pass, perspective })
        ).not.toThrow()

        session.act(dealer, ActionType.Pass)
        for (const perspective of perspectives(session.state)) {
            const [gokPass] = project(session, perspective).auction.gokPasses
            expect(gokPass).toMatchObject({ playerId: dealer, needed: 2 })
            expect(gokPass?.held !== undefined).toBe(viewer(perspective) === dealer)
        }
    })

    it('tells nobody of two thieves, who pay nothing for a won gök', () => {
        const session = startTestGame()
        const high = Ranks.slice(0, 6)
        const lowCards = [
            ...cards(Suit.Clubs, '5', '4', '3', '2'),
            ...cards(Suit.Hearts, '4', '3', '2'),
            ...cards(Suit.Spades, '4', '3', '2'),
            ...cards(Suit.Diamonds, '4', '3', '2')
        ]
        // Neither opponent holds a low guard, and both take every trick from Forehand's low cards.
        const hands = [
            lowCards,
            [...cards(Suit.Clubs, ...high), ...cards(Suit.Hearts, ...high), 'spades-A'],
            [
                ...cards(Suit.Diamonds, ...high, '7'),
                ...cards(Suit.Spades, 'K', 'Q', 'J', '10', '9', '8')
            ]
        ]
        const dealt = new Set(hands.flat())
        const stock = Deck.map((card) => card.id).filter((cardId) => !dealt.has(cardId))
        stackDeal(session, hands, stock)
        const forehand = forehandDeclares(session, { contract: Contract.Gok })
        expect(session.state.auction.gokPasses).toMatchObject([
            { needed: 2, held: 0 },
            { needed: 1, held: 0 }
        ])
        session.act(forehand, ActionType.Discard, { cardIds: stock })
        session.act(forehand, ActionType.Stand)
        playOut(session)

        const endHand = session.actions.find(isEndHand)
        assert(endHand !== undefined, 'The hand ended')
        for (const perspective of perspectives(session.state)) {
            const seen = ViraRuntime.visibility.actions.project(endHand, perspective, {
                config: session.game.config
            })
            const metadata = 'metadata' in seen ? seen.metadata : undefined
            expect(metadata).toMatchObject({
                record: { settlement: { outcome: 'won' }, thiefPasses: [] }
            })
            expect(metadata).not.toHaveProperty('record.thiefPenalty')
            expect(project(session, perspective).auction.gokPasses).toEqual([])
        }
    })

    it('keeps the stock hidden from a solo declarer', () => {
        const session = startTestGame()
        const [forehand = ''] = seats(session)
        forehandDeclares(session, { contract: Contract.Solo6, colour: BidColour.Plain })
        expect(project(session, { kind: 'player', playerId: forehand }).stock).toBeUndefined()
    })

    // The open hand's policy is a named custom one, which can't authorize a move on a player's own
    // screen; no card play reads another player's hand, so plays still run there before the host
    // confirms them. Only the card that ends the hand waits, as in every contract, because ending
    // it shows the unused stock.
    it('lets each card but the last run from its player’s own view in an ouverte royale', () => {
        const session = startTestGame()
        const [forehand = ''] = seats(session)
        forehandDeclares(session, { contract: Contract.SoloGrandeMisarOuverteRoyale })
        session.act(forehand, ActionType.Stand)
        opponentsKeepTheirCards(session)
        const engine = new GameEngine(ViraRuntime)
        let plays = 0
        while (session.state.machineState === MachineState.Playing) {
            const playerId = session.activePlayerId()
            const [cardId] = session.hydrated().legalPlays(playerId)
            const perspective = { kind: 'player', playerId } as const
            const action = {
                id: `guarded-${plays}`,
                gameId: session.game.id,
                playerId,
                source: ActionSource.User,
                type: ActionType.PlayCard,
                cardId
            }
            const view = project(session, perspective)
            const run = () =>
                engine.executeAction({ game: session.game, state: view, action, perspective })
            session.act(playerId, ActionType.PlayCard, { cardId })
            plays++
            if (session.state.machineState === MachineState.Playing) {
                expect(run).not.toThrow()
            }
        }
        expect(plays).toBeGreaterThan(3)
    })
})
