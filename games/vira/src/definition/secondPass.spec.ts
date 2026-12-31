import { describe, expect, it } from 'vitest'
import { Suit } from '../components/cards.js'
import { BidColour, Contract, type ContractBid } from '../components/contracts.js'
import { isEndHand } from '../actions/endHand.js'
import { isExchange } from '../actions/exchange.js'
import { isNameTrump } from '../actions/nameTrump.js'
import { isTurnAgain } from '../actions/turnAgain.js'
import { isTurnCards } from '../actions/turnCards.js'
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

// Forehand holds the hearts, Middlehand the spades, the dealer the diamonds, the stock the clubs
// from the ace down; hearts are Preference.
function suitedGame(config = {}) {
    const session = startTestGame(config)
    suitedDeal(session)
    const [forehand = '', middle = '', dealer = ''] = seats(session)
    return { session, forehand, middle, dealer }
}

// As `suitedGame`, but the 2 of hearts lies on top of the stock and Forehand holds the 2 of clubs
// in its place.
function heartOnTopGame() {
    const session = startTestGame()
    const [forehand = '', middle = '', dealer = ''] = seats(session)
    const ranks = (suit: Suit, ...ranks: string[]) => cards(suit, ...ranks)
    const all = ['A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2']
    stackDeal(
        session,
        [
            [...ranks(Suit.Hearts, ...all.slice(0, 12)), ...ranks(Suit.Clubs, '2')],
            ranks(Suit.Spades, ...all),
            ranks(Suit.Diamonds, ...all)
        ],
        [...ranks(Suit.Hearts, '2'), ...ranks(Suit.Clubs, ...all.slice(0, 12))]
    )
    return { session, forehand, middle, dealer }
}

function bidAndWin(session: TestSession, bid: ContractBid) {
    const forehand = session.activePlayerId()
    session.act(forehand, ActionType.Bid, { bid })
    session.act(session.activePlayerId(), ActionType.Pass)
    return session.act(session.activePlayerId(), ActionType.Pass)
}

function lastRecord(session: TestSession) {
    return session.actions.findLast(isEndHand)?.metadata?.record
}

describe('turné, vingel and tringel', () => {
    it('turns the top card for everyone to see, and the game names its suit trumps', () => {
        const { session, forehand } = suitedGame()
        const cascade = bidAndWin(session, { contract: Contract.Turne6 })
        expect(cascade.filter(isTurnCards)[0]?.metadata?.cardIds).toEqual(cards(Suit.Clubs, 'A'))
        expect(cascade.filter(isNameTrump)[0]).toMatchObject({ suit: Suit.Clubs })
        expect(session.state.turned).toEqual(cards(Suit.Clubs, 'A'))
        expect(session.state.trump).toBe(Suit.Clubs)
        expect(session.state.machineState).toBe(MachineState.Exchanging)
        expect(session.activePlayerId()).toBe(forehand)
    })

    it('makes the declarer exchange at least the turned cards, and draws them first', () => {
        const { session, forehand } = suitedGame()
        forehandDeclares(session, { contract: Contract.Turne6 })
        expect(() => session.act(forehand, ActionType.Exchange, { cardIds: [] })).toThrow()
        const [exchange] = session.act(forehand, ActionType.Exchange, {
            cardIds: cards(Suit.Hearts, '2', '3')
        })
        expect(isExchange(exchange) && exchange.metadata?.drawn).toEqual(
            cards(Suit.Clubs, 'A', 'K')
        )
        expect(session.state.turned).toEqual([])
        expect(session.state.machineState).toBe(MachineState.Deciding)
        expect(session.validActions(forehand)).toEqual([
            ActionType.Stand,
            ActionType.Surrender,
            ActionType.TurnAgain
        ])
    })

    it('in vingel lets the declarer name trumps among the turned suits', () => {
        const { session, forehand } = heartOnTopGame()
        forehandDeclares(session, { contract: Contract.Vingel6 })
        expect(session.state.turned).toEqual([
            ...cards(Suit.Hearts, '2'),
            ...cards(Suit.Clubs, 'A')
        ])
        expect(session.state.machineState).toBe(MachineState.NamingTrump)
        expect(session.hydrated().trumpChoices()).toEqual([Suit.Clubs, Suit.Hearts])
        expect(() => session.act(forehand, ActionType.NameTrump, { suit: Suit.Spades })).toThrow()
        session.act(forehand, ActionType.NameTrump, { suit: Suit.Hearts })
        expect(() =>
            session.act(forehand, ActionType.Exchange, { cardIds: cards(Suit.Hearts, '3') })
        ).toThrow()
        session.act(forehand, ActionType.Exchange, { cardIds: cards(Suit.Hearts, '3', '4') })
        expect(session.state.machineState).toBe(MachineState.Deciding)
    })

    it('turns again after paying pinnar in the first trumps, and pays the rest in the last', () => {
        const { session, forehand, middle, dealer } = heartOnTopGame()
        forehandDeclares(session, { contract: Contract.Turne6 })
        expect(session.state.trump).toBe(Suit.Hearts)
        session.act(forehand, ActionType.Exchange, { cardIds: cards(Suit.Clubs, '2') })

        // Turné 6 in Preference pays 1 pinne.
        const cascade = session.act(forehand, ActionType.TurnAgain)
        expect(cascade.filter(isTurnAgain)[0]?.metadata).toEqual({ pinnar: 1 })
        expect(session.balance(forehand)).toBe(-2)
        expect(session.balance(middle)).toBe(1)
        expect(session.state.turned).toEqual(cards(Suit.Clubs, 'A'))
        expect(session.state.trump).toBe(Suit.Clubs)
        expect(session.state.machineState).toBe(MachineState.Exchanging)

        session.act(forehand, ActionType.Exchange, { cardIds: cards(Suit.Hearts, 'Q') })
        expect(session.validActions(forehand)).toEqual([ActionType.Stand, ActionType.Surrender])

        // A simple loss after a second turn: 3 betar, and clubs (Common) pay no pinnar.
        session.act(forehand, ActionType.Surrender)
        const record = lastRecord(session)
        expect(record?.secondExchange).toBe(true)
        expect(record?.settlement.poolBetar).toBe(-3)
        expect(session.balance(forehand)).toBe(-2 - 24)
        expect(session.balance(dealer)).toBe(1)
        const change = (playerId: string) =>
            record?.changes.find((entry) => entry.playerId === playerId)?.pinnar
        expect([change(forehand), change(middle), change(dealer)]).toEqual([-26, 1, 1])
    })

    // Turning again needs n + 1 cards in the stock, n being the cards the contract turns.
    it.each([
        { contract: Contract.Turne6, turned: 1 },
        { contract: Contract.Vingel6, turned: 2 },
        { contract: Contract.Tringel9, turned: 3 }
    ])(
        'turns again in $contract only while $turned + 1 cards are left in the stock',
        ({ contract, turned }) => {
            const all = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
            const leaving = (left: number) => {
                const { session, forehand } = suitedGame()
                forehandDeclares(session, { contract })
                session.act(forehand, ActionType.Exchange, {
                    cardIds: cards(Suit.Hearts, ...all.slice(0, 13 - left))
                })
                expect(session.state.stockCount).toBe(left)
                return session.validActions(forehand)
            }
            expect(leaving(turned + 1)).toContain(ActionType.TurnAgain)
            expect(leaving(turned)).toEqual([ActionType.Stand, ActionType.Surrender])
        }
    )

    it('is not upgraded', () => {
        const { session } = suitedGame()
        bidAndWin(session, { contract: Contract.Turne7 })
        expect(session.state.machineState).toBe(MachineState.Exchanging)
    })
})

describe('köpmisär', () => {
    it('buys exactly its number, again in omköp, then discards to 12 before the opponents buy', () => {
        const { session, forehand, middle } = suitedGame()
        forehandDeclares(session, { contract: Contract.KopMisar3 })
        expect(session.state.machineState).toBe(MachineState.Exchanging)
        expect(() =>
            session.act(forehand, ActionType.Exchange, { cardIds: cards(Suit.Hearts, 'A', 'K') })
        ).toThrow()
        session.act(forehand, ActionType.Exchange, { cardIds: cards(Suit.Hearts, 'A', 'K', 'Q') })
        expect(session.validActions(forehand)).toEqual([
            ActionType.Stand,
            ActionType.Surrender,
            ActionType.Exchange
        ])

        // Köpmisär 3 pays no pinnar for omköp.
        const [omkop] = session.act(forehand, ActionType.Exchange, {
            cardIds: cards(Suit.Hearts, 'J', '10', '9')
        })
        expect(isExchange(omkop) && omkop.metadata?.omkopPinnar).toBe(0)
        expect(session.validActions(forehand)).toEqual([ActionType.Stand, ActionType.Surrender])

        session.act(forehand, ActionType.Stand)
        expect(session.state.machineState).toBe(MachineState.Discarding)
        expect(session.hydrated().discardsDue()).toBe(1)
        session.act(forehand, ActionType.Discard, { cardIds: cards(Suit.Hearts, '8') })
        expect(session.state.machineState).toBe(MachineState.OpponentsExchanging)
        expect(session.activePlayerId()).toBe(middle)
        expect(session.hydrated().player(forehand).handCount).toBe(12)
    })

    it('plays köpmisär 1 with 11 cards, discarding two', () => {
        const { session, forehand } = suitedGame()
        forehandDeclares(session, { contract: Contract.KopMisar1 })
        session.act(forehand, ActionType.Exchange, { cardIds: cards(Suit.Hearts, 'A') })
        session.act(forehand, ActionType.Stand)
        expect(session.hydrated().discardsDue()).toBe(2)
        session.act(forehand, ActionType.Discard, { cardIds: cards(Suit.Hearts, 'K', 'Q') })
        opponentsKeepTheirCards(session)
        expect(session.hydrated().player(forehand).handCount).toBe(11)
        playOut(session)
        expect(lastRecord(session)?.tricksPlayed).toBeLessThanOrEqual(11)
    })

    it('surrenders for a simple loss, and the record names the dealer and Preference', () => {
        const { session, forehand, dealer } = suitedGame()
        forehandDeclares(session, { contract: Contract.KopMisar4 })
        session.act(forehand, ActionType.Exchange, {
            cardIds: cards(Suit.Hearts, 'A', 'K', 'Q', 'J')
        })
        session.act(forehand, ActionType.Surrender)
        expect(lastRecord(session)?.settlement).toMatchObject({
            outcome: 'simple',
            poolBetar: -1,
            pinnarPerOpponent: -1
        })
        expect(lastRecord(session)).toMatchObject({
            dealerId: dealer,
            preferenceCard: cards(Suit.Hearts, '2')[0]
        })
    })
})

describe('the upgrade', () => {
    it('lets the declarer of a solo choose any higher solo, whatever its colour', () => {
        const { session, forehand } = suitedGame()
        bidAndWin(session, { contract: Contract.Solo7, colour: BidColour.Preference })
        expect(session.state.machineState).toBe(MachineState.Upgrading)
        expect(session.validActions(forehand)).toEqual([ActionType.Upgrade])
        const upgrades = session.hydrated().upgrades()
        expect(upgrades[0]).toEqual({ contract: Contract.Solo7, colour: BidColour.Preference })
        expect(upgrades.at(-1)).toEqual({
            contract: Contract.SoloVira,
            colour: BidColour.Preference
        })

        const upgrade = (bid: ContractBid) => () =>
            session.act(forehand, ActionType.Upgrade, { bid })
        expect(upgrade({ contract: Contract.Solo7, colour: BidColour.Plain })).toThrow()
        expect(upgrade({ contract: Contract.SoloGrandeMisar })).toThrow()
        expect(upgrade({ contract: Contract.Vira, colour: BidColour.Plain })).toThrow()
        upgrade({ contract: Contract.Solo8, colour: BidColour.Plain })()
        expect(session.state.bid).toEqual({ contract: Contract.Solo8, colour: BidColour.Plain })
        expect(session.state.machineState).toBe(MachineState.NamingTrump)
        expect(session.hydrated().trumpChoices()).toHaveLength(4)
    })

    // Patches edit the contract in place, so an object it shared with the auction would change the
    // winning bid too.
    it('leaves the winning bid of the auction as it was', () => {
        const { session } = suitedGame()
        const bid = { contract: Contract.Solo7, colour: BidColour.Preference }
        bidAndWin(session, bid)
        expect(session.state.bid).toEqual(bid)
        expect(session.state.auction.high?.bid).toEqual(bid)
        expect(session.state.bid).not.toBe(session.state.auction.high?.bid)
    })

    it('raises a köpmisär to a higher köpmisär, never to a solo misär', () => {
        const { session, forehand } = suitedGame()
        bidAndWin(session, { contract: Contract.KopMisar2 })
        expect(
            session
                .hydrated()
                .upgrades()
                .map((bid) => bid.contract)
        ).toEqual([
            Contract.KopMisar2,
            Contract.KopMisar3,
            Contract.KopMisar4,
            Contract.KopMisar5,
            Contract.KopMisar6
        ])
        session.act(forehand, ActionType.Upgrade, { bid: { contract: Contract.KopMisar5 } })
        expect(session.hydrated().exchangeLimits(forehand)).toEqual({ min: 5, max: 5 })
    })

    it('is skipped when nothing of the type is higher', () => {
        const { session } = suitedGame()
        bidAndWin(session, { contract: Contract.KopMisar6 })
        expect(session.state.machineState).toBe(MachineState.Exchanging)

        const other = suitedGame()
        bidAndWin(other.session, { contract: Contract.SoloVira, colour: BidColour.Preference })
        expect(other.session.state.machineState).not.toBe(MachineState.Upgrading)
    })
})

describe('tringel 9', () => {
    it('is offered unless the game is set up without it', () => {
        const offered = (config = {}) => {
            const { session, forehand } = suitedGame(config)
            return session
                .hydrated()
                .auctionRules()
                .biddable(forehand)
                .some((bid) => bid.contract === Contract.Tringel9)
        }
        expect(offered()).toBe(true)
        expect(offered({ tringel: false })).toBe(false)

        const { session, forehand } = suitedGame({ tringel: false })
        expect(() =>
            session.act(forehand, ActionType.Bid, { bid: { contract: Contract.Tringel9 } })
        ).toThrow()
    })
})
