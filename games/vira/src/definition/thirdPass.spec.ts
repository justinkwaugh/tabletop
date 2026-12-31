import { describe, expect, it } from 'vitest'
import { isEndHand } from '../actions/endHand.js'
import { isNameTrump } from '../actions/nameTrump.js'
import { Suit } from '../components/cards.js'
import { BidColour, Contract, type ContractBid } from '../components/contracts.js'
import { thiefPenalty } from '../model/thiefPass.js'
import {
    cards,
    forehandDeclares,
    playOut,
    seats,
    stackDeal,
    startTestGame,
    suitedDeal,
    type TestSession
} from '../util/testHelper.js'
import { ActionType } from './actions.js'
import { MachineState } from './states.js'

const Ranks = ['A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2']

// Forehand holds the hearts, Middlehand the spades, the dealer the diamonds, the stock the clubs
// from the ace down; hearts are Preference. Each player holds a low guard in one suit, the 2.
function suitedGame() {
    const session = startTestGame()
    suitedDeal(session)
    const [forehand = '', middle = '', dealer = ''] = seats(session)
    return { session, forehand, middle, dealer }
}

function gask(contract: Contract, colour = BidColour.Plain): ContractBid {
    return { contract, colour }
}

const Gok: ContractBid = { contract: Contract.Gok }
const Begar: ContractBid = { contract: Contract.Begar, colour: BidColour.Plain }

function lastRecord(session: TestSession) {
    return session.actions.findLast(isEndHand)?.metadata?.record
}

describe('gask', () => {
    it('keeps the bid’s cards, takes the stock, names trumps and discards down to 13', () => {
        const { session, forehand } = suitedGame()
        forehandDeclares(session, gask(Contract.Gask2))
        expect(session.state.machineState).toBe(MachineState.Discarding)
        expect(session.hydrated().choosesCardsToKeep()).toBe(true)
        expect(session.activePlayerId()).toBe(forehand)
        expect(() =>
            session.act(forehand, ActionType.Discard, {
                cardIds: cards(Suit.Hearts, ...Ranks.slice(3))
            })
        ).toThrow()
        session.act(forehand, ActionType.Discard, {
            cardIds: cards(Suit.Hearts, ...Ranks.slice(2))
        })

        expect(session.state.machineState).toBe(MachineState.NamingTrump)
        expect(session.state.stockCount).toBe(0)
        expect(session.hand(forehand)).toHaveLength(15)
        expect(session.validActions(forehand)).toEqual([
            ActionType.NameTrump,
            ActionType.DeclareMisar
        ])
        session.act(forehand, ActionType.NameTrump, { suit: Suit.Clubs })
        expect(session.state.machineState).toBe(MachineState.Discarding)
        expect(session.hydrated().discardsDue()).toBe(2)
        expect(session.hydrated().choosesCardsToKeep()).toBe(false)
        session.act(forehand, ActionType.Discard, { cardIds: cards(Suit.Clubs, '3', '2') })

        expect(session.state.machineState).toBe(MachineState.Deciding)
        expect(session.validActions(forehand)).toEqual([ActionType.Stand, ActionType.Surrender])
        session.act(forehand, ActionType.Stand)
        // The opponents do not exchange: the stock is gone.
        expect(session.state.machineState).toBe(MachineState.Playing)
        playOut(session)

        expect(lastRecord(session)).toMatchObject({
            bid: gask(Contract.Gask2),
            trump: Suit.Clubs,
            gaskMisar: false,
            declarerTricks: 9,
            settlement: { outcome: 'won', poolBetar: 1, pinnarPerOpponent: 0 },
            thiefPasses: []
        })
    })

    it('in gask 0 discards the whole hand for the stock, and may play an 11-card misär', () => {
        const { session, forehand } = suitedGame()
        forehandDeclares(session, gask(Contract.Gask0))
        expect(session.state.machineState).toBe(MachineState.NamingTrump)
        expect(session.hand(forehand)).toEqual(cards(Suit.Clubs, ...Ranks))
        expect(session.state.players.find((p) => p.playerId === forehand)?.discardCount).toBe(13)

        session.act(forehand, ActionType.DeclareMisar)
        expect(session.state.gaskMisar).toBe(true)
        expect(session.state.trump).toBeUndefined()
        expect(session.state.machineState).toBe(MachineState.Discarding)
        expect(session.hydrated().discardsDue()).toBe(2)
        session.act(forehand, ActionType.Discard, { cardIds: cards(Suit.Clubs, 'A', 'K') })
        session.act(forehand, ActionType.Stand)
        expect(session.state.machineState).toBe(MachineState.Playing)
        expect(session.state.shownHandId).toBeUndefined()
        playOut(session)

        // Forehand leads clubs nobody can follow: a second trick is a codille.
        expect(lastRecord(session)).toMatchObject({
            gaskMisar: true,
            declarerTricks: 2,
            tricksPlayed: 2,
            settlement: { outcome: 'codille', poolBetar: -2, pinnarPerOpponent: 0 }
        })
    })

    it('lays the hand open before the first lead in a gask 3 or 4 misär', () => {
        const { session, forehand } = suitedGame()
        forehandDeclares(session, gask(Contract.Gask3))
        session.act(forehand, ActionType.Discard, {
            cardIds: cards(Suit.Hearts, ...Ranks.slice(0, 10))
        })
        session.act(forehand, ActionType.DeclareMisar)
        // 3 kept and 13 taken, down to 12.
        session.act(forehand, ActionType.Discard, {
            cardIds: cards(Suit.Clubs, 'A', 'K', 'Q', 'J')
        })
        session.act(forehand, ActionType.Stand)
        expect(session.state.shownHandId).toBe(forehand)
        expect(session.state.machineState).toBe(MachineState.Playing)
        expect(session.hydrated().declarerHandSize()).toBe(12)
    })

    it('offers no misär in colour, in Preference, or in gask 5 and 6', () => {
        const inColour = suitedGame()
        forehandDeclares(inColour.session, gask(Contract.Gask0, BidColour.Colour))
        expect(inColour.session.validActions(inColour.forehand)).toEqual([ActionType.NameTrump])
        expect(inColour.session.hydrated().trumpChoices()).toEqual([Suit.Diamonds, Suit.Hearts])
        expect(() => inColour.session.act(inColour.forehand, ActionType.DeclareMisar)).toThrow()

        const gask5 = suitedGame()
        forehandDeclares(gask5.session, gask(Contract.Gask5))
        gask5.session.act(gask5.forehand, ActionType.Discard, {
            cardIds: cards(Suit.Hearts, ...Ranks.slice(5))
        })
        expect(gask5.session.validActions(gask5.forehand)).toEqual([ActionType.NameTrump])
    })

    it('names Preference for the declarer of a gask bid in Preference', () => {
        const { session } = suitedGame()
        const declarer = forehandDeclares(session, gask(Contract.Gask0, BidColour.Preference))
        expect(session.activePlayerId()).toBe(declarer)
        expect(session.actions.filter(isNameTrump).at(-1)).toMatchObject({ suit: Suit.Hearts })
        expect(session.state.trump).toBe(Suit.Hearts)
        expect(session.state.machineState).toBe(MachineState.Deciding)
    })

    it('upgrades to any higher gask, of any colour, but never to gök or vira', () => {
        const { session, forehand } = suitedGame()
        session.act(forehand, ActionType.Bid, { bid: gask(Contract.Gask0, BidColour.Colour) })
        session.act(session.activePlayerId(), ActionType.Pass)
        session.act(session.activePlayerId(), ActionType.Pass)
        expect(session.state.machineState).toBe(MachineState.Upgrading)
        const upgrades = session.hydrated().upgrades()
        expect(upgrades[0]).toEqual(gask(Contract.Gask0, BidColour.Colour))
        expect(upgrades).toContainEqual(gask(Contract.Gask1, BidColour.Plain))
        expect(upgrades).toContainEqual(gask(Contract.Gask5, BidColour.Preference))
        expect(upgrades.some((bid) => bid.contract === Contract.Gok)).toBe(false)
        expect(upgrades.some((bid) => bid.contract === Contract.Vira)).toBe(false)

        session.act(forehand, ActionType.Upgrade, { bid: gask(Contract.Gask1) })
        expect(session.state.machineState).toBe(MachineState.Discarding)
        expect(session.hydrated().discardsDue()).toBe(12)
    })

    it('surrenders for a simple loss, at the rate of the trumps named', () => {
        const { session, forehand, middle, dealer } = suitedGame()
        forehandDeclares(session, gask(Contract.Gask2))
        session.act(forehand, ActionType.Discard, {
            cardIds: cards(Suit.Hearts, ...Ranks.slice(2))
        })
        session.act(forehand, ActionType.NameTrump, { suit: Suit.Hearts })
        session.act(forehand, ActionType.Discard, { cardIds: cards(Suit.Clubs, '3', '2') })
        session.act(forehand, ActionType.Surrender)

        // Gask 2 in Preference: 1 pinne each, and 1 bet into the pool.
        expect(lastRecord(session)).toMatchObject({
            surrendered: true,
            settlement: { outcome: 'simple', poolBetar: -1, pinnarPerOpponent: -1 }
        })
        expect(session.balance(forehand)).toBe(-10)
        expect(session.balance(middle)).toBe(1)
        expect(session.balance(dealer)).toBe(1)
    })
})

describe('gök', () => {
    // Forehand bids begär, Middlehand gök, and the dealer and Forehand pass. Forehand then leads
    // hearts nobody can follow, and Middlehand loses every trick.
    function middlehandGok() {
        const game = suitedGame()
        const { session, forehand, middle, dealer } = game
        session.act(forehand, ActionType.Bid, { bid: Begar })
        session.act(middle, ActionType.Bid, { bid: Gok })
        session.act(dealer, ActionType.Pass)
        session.act(forehand, ActionType.Pass)
        return game
    }

    function playGok(session: TestSession, declarerId: string, discardSuit: Suit) {
        expect(session.state.machineState).toBe(MachineState.Discarding)
        expect(session.hand(declarerId)).toHaveLength(26)
        session.act(declarerId, ActionType.Discard, { cardIds: cards(discardSuit, ...Ranks) })
        expect(session.validActions(declarerId)).toEqual([ActionType.Stand, ActionType.Surrender])
        session.act(declarerId, ActionType.Stand)
        expect(session.state.shownHandId).toBe(declarerId)
        playOut(session)
    }

    it('takes the stock, discards 13 and plays an open misär for the pool alone', () => {
        const { session, middle } = middlehandGok()
        playGok(session, middle, Suit.Clubs)
        expect(lastRecord(session)).toMatchObject({
            declarerId: middle,
            declarerTricks: 0,
            tricksPlayed: 13,
            settlement: { outcome: 'won', poolBetar: 1, pinnarPerOpponent: 0 }
        })
    })

    it('makes a thief pay their honest partner 3 pinnar when the gök is won', () => {
        const { session, forehand, middle, dealer } = middlehandGok()
        // The dealer passed first and held one low guard of two; Forehand one of one.
        expect(session.state.auction.gokPasses).toEqual([
            { playerId: dealer, needed: 2, held: 1 },
            { playerId: forehand, needed: 1, held: 1 }
        ])
        playGok(session, middle, Suit.Clubs)
        expect(lastRecord(session)).toMatchObject({
            thiefPasses: [{ playerId: dealer, needed: 2, held: 1 }],
            thiefPenalty: { thiefId: dealer, partnerId: forehand, pinnar: 3 }
        })
        // Everyone antes a bet for the winner, who takes it back.
        expect(session.balance(middle)).toBe(0)
        expect(session.balance(forehand)).toBe(-5)
        expect(session.balance(dealer)).toBe(-11)
    })

    it('counts a player who passed before the gök was bid as honest', () => {
        const { session, forehand, middle, dealer } = suitedGame()
        session.act(forehand, ActionType.Bid, { bid: Begar })
        session.act(middle, ActionType.Pass)
        session.act(dealer, ActionType.Bid, { bid: Gok })
        expect(session.hydrated().lowGuardsToPass(forehand)).toEqual({
            needed: 2,
            held: 1,
            guards: [['hearts-2']]
        })
        session.act(forehand, ActionType.Pass)
        playGok(session, dealer, Suit.Clubs)
        expect(lastRecord(session)?.thiefPenalty).toEqual({
            thiefId: forehand,
            partnerId: middle,
            pinnar: 3
        })
    })

    it('starts the count again when the gök is held or outbid', () => {
        const { session, forehand, middle, dealer } = suitedGame()
        session.act(forehand, ActionType.Bid, { bid: Begar })
        session.act(middle, ActionType.Bid, { bid: Gok })
        session.act(dealer, ActionType.Pass)
        expect(session.state.auction.gokPasses).toHaveLength(1)
        session.act(forehand, ActionType.Bid, { bid: Gok })
        expect(session.state.auction.gokPasses).toEqual([])
        expect(session.hydrated().lowGuardsToPass(middle)).toEqual({
            needed: 2,
            held: 1,
            guards: [['spades-2']]
        })
        session.act(middle, ActionType.Bid, { bid: { contract: Contract.Turne7 } })
        expect(session.hydrated().lowGuardsToPass(forehand)).toBeUndefined()
    })

    it('brings no penalty when the gök is surrendered', () => {
        const { session, forehand, middle, dealer } = middlehandGok()
        session.act(middle, ActionType.Discard, { cardIds: cards(Suit.Clubs, ...Ranks) })
        session.act(middle, ActionType.Surrender)
        expect(lastRecord(session)).toMatchObject({
            surrendered: true,
            settlement: { outcome: 'simple', poolBetar: -2, pinnarPerOpponent: 0 },
            thiefPasses: []
        })
        expect(lastRecord(session)?.thiefPenalty).toBeUndefined()
        expect(session.balance(middle)).toBe(-16)
        expect(session.balance(forehand)).toBe(0)
        expect(session.balance(dealer)).toBe(0)
    })

    it('brings no penalty when the gök is lost by one trick', () => {
        const session = startTestGame()
        // The dealer is the thief. Middlehand must take Forehand's 3 of spades with the ace, then
        // leads the 2 of hearts and takes nothing more.
        stackDeal(
            session,
            [
                [...cards(Suit.Spades, '3'), ...cards(Suit.Hearts, ...Ranks.slice(0, 12))],
                [
                    ...cards(Suit.Hearts, '2'),
                    ...cards(Suit.Spades, ...Ranks.filter((rank) => rank !== '3'))
                ],
                cards(Suit.Diamonds, ...Ranks)
            ],
            cards(Suit.Clubs, ...Ranks)
        )
        const [forehand = '', middle = '', dealer = ''] = seats(session)
        session.act(forehand, ActionType.Bid, { bid: Begar })
        session.act(middle, ActionType.Bid, { bid: Gok })
        session.act(dealer, ActionType.Pass)
        session.act(forehand, ActionType.Pass)
        expect(session.state.auction.gokPasses).toEqual([
            { playerId: dealer, needed: 2, held: 1 },
            { playerId: forehand, needed: 1, held: 1 }
        ])
        playGok(session, middle, Suit.Clubs)
        expect(lastRecord(session)).toMatchObject({
            declarerTricks: 1,
            settlement: { outcome: 'simple', poolBetar: -2, pinnarPerOpponent: 0 },
            thiefPasses: []
        })
        expect(lastRecord(session)?.thiefPenalty).toBeUndefined()
        expect(session.balance(forehand)).toBe(0)
        expect(session.balance(dealer)).toBe(0)
    })

    it('brings no penalty when the gök is lost', () => {
        const { session, forehand } = suitedGame()
        forehandDeclares(session, Gok)
        expect(session.state.auction.gokPasses).toHaveLength(2)
        // Forehand leads, and wins, clubs nobody can follow.
        playGok(session, forehand, Suit.Hearts)
        expect(lastRecord(session)).toMatchObject({
            settlement: { outcome: 'codille', poolBetar: -4 },
            thiefPasses: []
        })
        expect(lastRecord(session)?.thiefPenalty).toBeUndefined()
    })
})

describe('the thief’s penalty', () => {
    it('is not paid when both opponents passed as thieves', () => {
        const thieves = [
            { playerId: 'a', needed: 2, held: 0 },
            { playerId: 'b', needed: 1, held: 0 }
        ]
        expect(thiefPenalty(thieves, ['a', 'b'])).toBeUndefined()
        expect(thiefPenalty([], ['a', 'b'])).toBeUndefined()
        expect(thiefPenalty(thieves.slice(1), ['a', 'b'])).toEqual({
            thiefId: 'b',
            partnerId: 'a',
            pinnar: 3
        })
    })
})
