import { assert, assertExists, GameEngine, GameResult, validateGameResult } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { isEndHand } from '../actions/endHand.js'
import { Suit } from '../components/cards.js'
import { BidColour, Contract } from '../components/contracts.js'
import { ViraGameStateValidator } from '../model/gameState.js'
import { PinnarPerBet } from '../model/payments.js'
import {
    createGame,
    createTestSession,
    forehandDeclares,
    playOut,
    seats,
    startTestGame,
    suitedDeal,
    TestMasterSeed,
    type TestSession
} from '../util/testHelper.js'
import { ActionType } from './actions.js'
import { Deals } from './config.js'
import { ViraRuntime } from './runtime.js'
import { MachineState } from './states.js'

// Forehand bids begär, names their first card's suit and keeps their cards; everyone else passes
// and keeps theirs.
function playHand(session: TestSession) {
    const forehand = session.activePlayerId()
    session.act(forehand, ActionType.Bid, {
        bid: { contract: Contract.Begar, colour: BidColour.Plain }
    })
    session.act(session.activePlayerId(), ActionType.Pass)
    session.act(session.activePlayerId(), ActionType.Pass)
    const [first] = session.hydrated().trumpChoices()
    assertExists(first, 'A plain bid allows every suit')
    session.act(forehand, ActionType.NameTrump, { suit: first })
    session.act(forehand, ActionType.Exchange, { cardIds: [] })
    session.act(forehand, ActionType.Stand)
    while (session.state.machineState === MachineState.OpponentsExchanging) {
        session.act(session.activePlayerId(), ActionType.Exchange, { cardIds: [] })
    }
    playOut(session)
}

function chipsInPlay(session: TestSession): number {
    const balances = session.state.players.reduce((sum, player) => sum + player.balance, 0)
    return balances + session.state.pool * PinnarPerBet
}

describe('a game', () => {
    it('lasts nine deals unless another length is chosen', () => {
        expect(startTestGame().state.totalDeals).toBe(9)
        expect(startTestGame({ deals: Deals.Short }).state.totalDeals).toBe(6)
    })

    it('lasts the deals chosen, everyone dealing in turn', () => {
        const session = startTestGame({ deals: Deals.Long })
        expect(session.state.totalDeals).toBe(12)
        const dealers: string[] = []
        while (session.state.machineState !== MachineState.EndOfGame) {
            dealers.push(session.state.dealerId)
            playHand(session)
            expect(chipsInPlay(session)).toBe(0)
        }
        expect(dealers).toHaveLength(12)
        expect(dealers.slice(0, 3)).toEqual(dealers.slice(3, 6))
        expect(new Set(dealers.slice(0, 3)).size).toBe(3)
        expect(session.actions.filter(isEndHand)).toHaveLength(12)
    })

    it('is dealt first by the last seat, then passes to the dealer’s left', () => {
        const session = startTestGame()
        const [first, second, last] = session.state.turnManager.turnOrder
        const dealers: string[] = []
        for (let hand = 0; hand < 4; hand++) {
            dealers.push(session.state.dealerId)
            playHand(session)
        }
        expect(dealers).toEqual([last, first, second, last])
    })

    it('is a draw between the players who tie for the highest balance', () => {
        const session = startTestGame({ deals: Deals.Short })
        for (let hand = 1; hand < 6; hand++) {
            playHand(session)
        }
        suitedDeal(session)
        const [forehand = '', middle = '', dealer = ''] = seats(session)
        session.edit((state) => {
            state.pool = 0
            for (const player of state.players) {
                player.balance = player.playerId === forehand ? -10 : 5
            }
        })
        // Surrendered in Common trumps, begär pays 1 bet into the pool and no pinnar. Of its 8
        // pinnar each player then takes 2, and Forehand, still last, the odd 2.
        forehandDeclares(session, { contract: Contract.Begar, colour: BidColour.Plain })
        session.act(forehand, ActionType.NameTrump, { suit: Suit.Clubs })
        session.act(forehand, ActionType.Exchange, { cardIds: [] })
        session.act(forehand, ActionType.Surrender)

        expect(session.state.machineState).toBe(MachineState.EndOfGame)
        expect([forehand, middle, dealer].map(session.balance)).toEqual([-14, 7, 7])
        expect(session.state.result).toBe(GameResult.Draw)
        expect(session.state.winningPlayerIds.toSorted()).toEqual([middle, dealer].toSorted())
    })

    it('shares out the pool at the end, and the highest balance wins', () => {
        const session = startTestGame({ deals: Deals.Short })
        while (session.state.machineState !== MachineState.EndOfGame) {
            playHand(session)
        }
        const shares = session.actions.findLast(isEndHand)?.metadata?.poolShares
        expect(shares).toHaveLength(3)
        expect(session.state.pool).toBe(0)
        expect(chipsInPlay(session)).toBe(0)
        const best = Math.max(...session.state.players.map((player) => player.balance))
        const leaders = session.state.players
            .filter((player) => player.balance === best)
            .map((player) => player.playerId)
        expect(session.state.winningPlayerIds).toEqual(leaders)
    })
})

describe('a tournament game', () => {
    const engine = new GameEngine(ViraRuntime)
    const seatings = [
        ['p0', 'p1', 'p2'],
        ['p0', 'p2', 'p1'],
        ['p1', 'p0', 'p2'],
        ['p1', 'p2', 'p0'],
        ['p2', 'p0', 'p1'],
        ['p2', 'p1', 'p0']
    ]

    function startAssigned(playerIds: string[], config = {}): TestSession {
        const { initialState, startedGame } = engine.startGame(createGame(config), {
            masterSeed: TestMasterSeed,
            startingPositions: { playerIds }
        })
        expect(startedGame.protectedInformation).toBe(true)
        return createTestSession(startedGame, initialState)
    }

    it.each(seatings)('seats %s, %s, %s as assigned, the last dealing', (...order) => {
        const session = startAssigned(order)
        const [forehand, middle, dealer] = order
        expect(session.state.turnManager.turnOrder).toEqual(order)
        expect(session.state.dealerId).toBe(dealer)
        expect(session.activePlayerId()).toBe(forehand)
        session.act(session.activePlayerId(), ActionType.Bid, {
            bid: { contract: Contract.Begar, colour: BidColour.Plain }
        })
        expect(session.activePlayerId()).toBe(middle)
        session.act(session.activePlayerId(), ActionType.Pass)
        expect(session.activePlayerId()).toBe(dealer)
    })

    it('deals the same cards to the seats whoever is assigned to them', () => {
        const game = createGame()
        const uninitialized = engine.generateUninitializedState(game, TestMasterSeed)
        const initialize = (playerIds?: string[]) =>
            ViraRuntime.initializer
                .initializeGameState(
                    game,
                    structuredClone(uninitialized),
                    playerIds ? { playerIds } : undefined
                )
                .dehydrate()
        const table = (state: ReturnType<typeof initialize>) => ({
            hands: state.turnManager.turnOrder.map(
                (playerId) => state.players.find((player) => player.playerId === playerId)?.hand
            ),
            colors: Object.fromEntries(
                state.players.map((player) => [player.playerId, player.color])
            ),
            stock: state.stock,
            preferenceCard: state.preferenceCard,
            prng: state.prng,
            protectedPrng: state.protectedPrng
        })
        const drawn = initialize()
        expect(initialize(drawn.turnManager.turnOrder)).toEqual(drawn)
        for (const order of seatings) {
            const assigned = initialize(order)
            assert(ViraGameStateValidator.Check(assigned), 'Setup must be canonical')
            expect(table(assigned)).toEqual(table(drawn))
        }
    })

    it('offers tringel 9 unless the tournament leaves it out', () => {
        const offersTringel = (session: TestSession) =>
            session
                .hydrated()
                .auctionRules()
                .biddable(session.activePlayerId())
                .some((bid) => bid.contract === Contract.Tringel9)
        const order = ['p2', 'p0', 'p1']
        expect(offersTringel(startAssigned(order))).toBe(true)
        const session = startAssigned(order, { tringel: false })
        expect(offersTringel(session)).toBe(false)
        expect(() =>
            session.act(session.activePlayerId(), ActionType.Bid, {
                bid: { contract: Contract.Tringel9 }
            })
        ).toThrow()
    })

    it('ends with a valid result and a score for every player', () => {
        const session = startAssigned(['p2', 'p0', 'p1'], { deals: Deals.Long, tringel: false })
        while (session.state.machineState !== MachineState.EndOfGame) {
            playHand(session)
        }
        const finished = session.state
        assert(ViraGameStateValidator.Check(finished), 'Finished state must be canonical')
        expect(() => validateGameResult(finished)).not.toThrow()
        const scores = ViraRuntime.scoring.finalScores(finished)
        expect(scores).toEqual(
            Object.fromEntries(['p0', 'p1', 'p2'].map((id) => [id, session.balance(id)]))
        )
        const best = Math.max(...Object.values(scores))
        expect(finished.winningPlayerIds.toSorted()).toEqual(
            Object.keys(scores).filter((playerId) => scores[playerId] === best)
        )
        const spectatorView = ViraRuntime.visibility.state.project(
            finished,
            { kind: 'spectator' },
            { config: session.game.config }
        )
        expect(ViraRuntime.scoring.finalScores(spectatorView)).toEqual(scores)
    })
})
