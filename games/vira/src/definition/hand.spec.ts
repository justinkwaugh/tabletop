import { ActionSource } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { Suit } from '../components/cards.js'
import { BidColour, Contract, type ContractBid } from '../components/contracts.js'
import { isEndHand } from '../actions/endHand.js'
import { isExchange } from '../actions/exchange.js'
import { isNameTrump } from '../actions/nameTrump.js'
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

// In `suitedDeal` Forehand holds the hearts, Middlehand the spades, the dealer the diamonds and
// the stock the clubs; the Preference card is the 2 of hearts, so hearts are Preference, diamonds
// Second Preference, clubs and spades Common.
function suitedGame() {
    const session = startTestGame()
    suitedDeal(session)
    const [forehand = '', middle = '', dealer = ''] = seats(session)
    return { session, forehand, middle, dealer }
}

function lastHandResult(session: TestSession) {
    const action = session.actions.findLast(isEndHand)
    return action?.metadata
}

const AllClubs = cards(Suit.Clubs, 'A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2')

describe('a hand of begär', () => {
    it('names trumps, exchanges, plays, and lets the opponents exchange in turn', () => {
        const { session, forehand, middle, dealer } = suitedGame()
        forehandDeclares(session, { contract: Contract.Begar, colour: BidColour.Plain })
        expect(session.state.machineState).toBe(MachineState.NamingTrump)
        expect(session.validActions(forehand)).toEqual([ActionType.NameTrump])
        session.act(forehand, ActionType.NameTrump, { suit: Suit.Hearts })

        expect(session.state.machineState).toBe(MachineState.Exchanging)
        const [exchange] = session.act(forehand, ActionType.Exchange, {
            cardIds: cards(Suit.Hearts, '2', '3', '4')
        })
        expect(isExchange(exchange) && exchange.metadata?.drawn).toEqual(
            cards(Suit.Clubs, 'A', 'K', 'Q')
        )
        expect(session.state.stockCount).toBe(10)

        expect(session.state.machineState).toBe(MachineState.Deciding)
        expect(session.validActions(forehand)).toEqual([
            ActionType.Stand,
            ActionType.Surrender,
            ActionType.Exchange
        ])
        session.act(forehand, ActionType.Stand)

        expect(session.state.machineState).toBe(MachineState.OpponentsExchanging)
        expect(session.activePlayerId()).toBe(middle)
        session.act(middle, ActionType.Exchange, { cardIds: cards(Suit.Spades, '2') })
        expect(session.activePlayerId()).toBe(dealer)
        session.act(dealer, ActionType.Exchange, { cardIds: [] })

        expect(session.state.machineState).toBe(MachineState.Playing)
        expect(session.activePlayerId()).toBe(forehand)
        expect(session.validActions(forehand)).toEqual([ActionType.PlayCard])
        playOut(session)

        const result = lastHandResult(session)
        expect(result?.record.settlement).toEqual({
            outcome: 'won',
            poolBetar: 1,
            pinnarPerOpponent: 1
        })
        // The hand stops at the sixth trick, which settles it.
        expect(result?.record.declarerTricks).toBe(6)
        expect(result?.record.tricksPlayed).toBe(6)
        expect(result?.unusedStock).toHaveLength(9)
        // The pool was empty, so everyone anted a bet before Forehand took one.
        expect(result?.record.antes).toBe(1)
        expect(session.balance(forehand)).toBe(-8 + 8 + 2)
        expect(session.balance(middle)).toBe(-8 - 1)
        expect(session.balance(dealer)).toBe(-8 - 1)
        expect(session.state.pool).toBe(2)
        expect(session.state.machineState).toBe(MachineState.Bidding)
    })

    it('surrenders after exchanging for a simple loss at the rate of the trumps named', () => {
        const { session, forehand, middle } = suitedGame()
        forehandDeclares(session, { contract: Contract.Begar, colour: BidColour.Plain })
        session.act(forehand, ActionType.NameTrump, { suit: Suit.Hearts })
        session.act(forehand, ActionType.Exchange, { cardIds: [] })
        const quoted = session.hydrated().surrenderSettlement()
        session.act(forehand, ActionType.Surrender)

        const record = lastHandResult(session)?.record
        expect(record?.settlement).toEqual(quoted)
        expect(record?.settlement).toEqual({
            outcome: 'simple',
            poolBetar: -1,
            pinnarPerOpponent: -1
        })
        expect(record?.antes).toBe(0)
        expect(session.balance(forehand)).toBe(-8 - 2)
        expect(session.balance(middle)).toBe(1)
        expect(session.state.pool).toBe(1)
    })

    it('pays the opponents for omköp, and a win after it takes nothing from the pool', () => {
        const { session, forehand, middle, dealer } = suitedGame()
        forehandDeclares(session, { contract: Contract.NineSpel, colour: BidColour.Plain })
        session.act(forehand, ActionType.NameTrump, { suit: Suit.Clubs })
        session.act(forehand, ActionType.Exchange, { cardIds: [] })

        const [omkop] = session.act(forehand, ActionType.Exchange, {
            cardIds: cards(Suit.Hearts, '2', '3', '4', '5', '6')
        })
        expect(isExchange(omkop) && omkop.metadata?.omkopPinnar).toBe(1)
        expect(session.balance(forehand)).toBe(-2)
        expect(session.balance(middle)).toBe(1)
        expect(session.validActions(forehand)).toEqual([ActionType.Stand, ActionType.Surrender])

        session.act(forehand, ActionType.Stand)
        opponentsKeepTheirCards(session)
        playOut(session)

        const record = lastHandResult(session)?.record
        expect(record?.secondExchange).toBe(true)
        expect(record?.settlement).toEqual({ outcome: 'won', poolBetar: 0, pinnarPerOpponent: 1 })
        expect(record?.antes).toBe(0)
        expect(record?.changes).toEqual([
            { playerId: forehand, pinnar: 0 },
            { playerId: middle, pinnar: 0 },
            { playerId: dealer, pinnar: 0 }
        ])
        expect(session.state.pool).toBe(0)
    })

    it('needs at least one card for omköp', () => {
        const { session, forehand } = suitedGame()
        forehandDeclares(session, { contract: Contract.Begar, colour: BidColour.Plain })
        session.act(forehand, ActionType.NameTrump, { suit: Suit.Hearts })
        session.act(forehand, ActionType.Exchange, { cardIds: [] })
        expect(() => session.act(forehand, ActionType.Exchange, { cardIds: [] })).toThrow()
    })

    it('lets nobody exchange more cards than the stock holds', () => {
        const { session, forehand, middle, dealer } = suitedGame()
        const spades = (count: number) => cards(Suit.Spades, 'A', 'K', 'Q', 'J').slice(0, count)
        forehandDeclares(session, { contract: Contract.Begar, colour: BidColour.Plain })
        session.act(forehand, ActionType.NameTrump, { suit: Suit.Clubs })
        session.act(forehand, ActionType.Exchange, {
            cardIds: cards(Suit.Hearts, 'A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5')
        })
        expect(session.state.stockCount).toBe(3)
        const omkop = (count: number) => ({
            cardIds: cards(Suit.Clubs, 'A', 'K', 'Q', 'J').slice(0, count)
        })
        expect(() => session.act(forehand, ActionType.Exchange, omkop(4))).toThrow()
        session.act(forehand, ActionType.Exchange, omkop(1))
        session.act(forehand, ActionType.Stand)

        expect(session.state.stockCount).toBe(2)
        expect(() => session.act(middle, ActionType.Exchange, { cardIds: spades(3) })).toThrow()
        session.act(middle, ActionType.Exchange, { cardIds: spades(1) })
        expect(() =>
            session.act(dealer, ActionType.Exchange, { cardIds: cards(Suit.Diamonds, 'A', 'K') })
        ).toThrow()
        session.act(dealer, ActionType.Exchange, { cardIds: cards(Suit.Diamonds, 'A') })
        expect(session.state.stockCount).toBe(0)
        expect(session.hand(dealer)).toHaveLength(13)
    })

    it('holds the declarer to the colour bid', () => {
        const { session, forehand } = suitedGame()
        forehandDeclares(session, { contract: Contract.Begar, colour: BidColour.Colour })
        expect(() => session.act(forehand, ActionType.NameTrump, { suit: Suit.Clubs })).toThrow()
        session.act(forehand, ActionType.NameTrump, { suit: Suit.Diamonds })
        expect(session.state.trump).toBe(Suit.Diamonds)
    })
})

describe('a bid in Preference', () => {
    // The last pass closes the auction; its cascade names trumps.
    function namedInCascade(session: TestSession, forehand: string, bid: ContractBid) {
        session.act(forehand, ActionType.Bid, { bid })
        session.act(session.activePlayerId(), ActionType.Pass)
        const passed = session.act(session.activePlayerId(), ActionType.Pass)
        // A solo is kept as bid, and trumps named in that action's cascade.
        const cascade =
            session.state.machineState === MachineState.Upgrading
                ? session.act(forehand, ActionType.Upgrade, { bid })
                : passed
        return cascade.filter(isNameTrump)
    }

    it('names Preference for the declarer, who goes straight to the exchange', () => {
        const { session, forehand, middle, dealer } = suitedGame()
        const named = namedInCascade(session, forehand, {
            contract: Contract.Begar,
            colour: BidColour.Preference
        })
        expect(named).toHaveLength(1)
        expect(named[0]).toMatchObject({ source: ActionSource.System, suit: Suit.Hearts })
        expect(named[0]?.playerId).toBeUndefined()
        expect(session.state.trump).toBe(Suit.Hearts)
        expect(session.state.machineState).toBe(MachineState.Exchanging)
        expect(session.activePlayerId()).toBe(forehand)
        for (const playerId of [forehand, middle, dealer]) {
            expect(session.validActions(playerId)).not.toContain(ActionType.NameTrump)
        }
    })

    it('in a solo, goes straight to playing or surrendering', () => {
        const { session, forehand } = suitedGame()
        namedInCascade(session, forehand, {
            contract: Contract.Solo6,
            colour: BidColour.Preference
        })
        expect(session.state.trump).toBe(Suit.Hearts)
        expect(session.state.machineState).toBe(MachineState.Deciding)
        expect(session.validActions(forehand)).toEqual([ActionType.Stand, ActionType.Surrender])
    })

    it('in vira, names Preference once the declarer has discarded', () => {
        const { session, forehand } = suitedGame()
        namedInCascade(session, forehand, { contract: Contract.Vira, colour: BidColour.Preference })
        expect(session.state.machineState).toBe(MachineState.Discarding)
        expect(session.state.trump).toBeUndefined()
        const cascade = session.act(forehand, ActionType.Discard, { cardIds: AllClubs })
        expect(cascade.filter(isNameTrump)).toHaveLength(1)
        expect(session.state.trump).toBe(Suit.Hearts)
        expect(session.state.machineState).toBe(MachineState.Deciding)
    })

    it('still asks the declarer, and only the declarer, when the bid allows a choice', () => {
        const { session, forehand, middle } = suitedGame()
        const named = namedInCascade(session, forehand, {
            contract: Contract.Begar,
            colour: BidColour.Colour
        })
        expect(named).toEqual([])
        expect(session.state.machineState).toBe(MachineState.NamingTrump)
        expect(session.validActions(forehand)).toEqual([ActionType.NameTrump])
        expect(() => session.act(middle, ActionType.NameTrump, { suit: Suit.Hearts })).toThrow()
        session.act(forehand, ActionType.NameTrump, { suit: Suit.Diamonds })
        expect(session.state.machineState).toBe(MachineState.Exchanging)
    })
})

describe('a hand of vira', () => {
    it('takes the whole stock, discards 13, names trumps, then plays or surrenders', () => {
        const { session, forehand, middle } = suitedGame()
        forehandDeclares(session, { contract: Contract.Vira, colour: BidColour.Plain })
        expect(session.state.machineState).toBe(MachineState.Discarding)
        expect(session.hand(forehand)).toHaveLength(26)
        expect(session.state.stockCount).toBe(0)

        session.act(forehand, ActionType.Discard, { cardIds: AllClubs })
        expect(session.state.machineState).toBe(MachineState.NamingTrump)
        session.act(forehand, ActionType.NameTrump, { suit: Suit.Hearts })
        expect(session.state.machineState).toBe(MachineState.Deciding)
        expect(session.validActions(forehand)).toEqual([ActionType.Stand, ActionType.Surrender])
        session.act(forehand, ActionType.Stand)
        expect(session.state.machineState).toBe(MachineState.Playing)
        playOut(session)

        const record = lastHandResult(session)?.record
        expect(record?.declarerTricks).toBe(13)
        expect(record?.settlement).toEqual({ outcome: 'won', poolBetar: 1, pinnarPerOpponent: 8 })
        expect(session.balance(forehand)).toBe(-8 + 8 + 16)
        expect(session.balance(middle)).toBe(-8 - 8)
    })
})

describe('a solo', () => {
    it('names trumps, then plays or surrenders before the opponents exchange', () => {
        const { session, forehand, middle } = suitedGame()
        forehandDeclares(session, { contract: Contract.Solo6, colour: BidColour.Plain })
        expect(session.validActions(forehand)).toEqual([ActionType.NameTrump])
        session.act(forehand, ActionType.NameTrump, { suit: Suit.Hearts })
        expect(session.state.machineState).toBe(MachineState.Deciding)
        expect(session.validActions(forehand)).toEqual([ActionType.Stand, ActionType.Surrender])
        session.act(forehand, ActionType.Stand)

        expect(session.state.machineState).toBe(MachineState.OpponentsExchanging)
        expect(session.activePlayerId()).toBe(middle)
        session.act(middle, ActionType.Exchange, { cardIds: cards(Suit.Spades, '2', '3') })
        opponentsKeepTheirCards(session)
        expect(session.validActions(forehand)).toEqual([ActionType.PlayCard])
    })

    it('surrenders for a codille, with pinnar at the rate of the trumps named', () => {
        const { session, forehand, middle } = suitedGame()
        forehandDeclares(session, { contract: Contract.Solo9, colour: BidColour.Plain })
        session.act(forehand, ActionType.NameTrump, { suit: Suit.Hearts })
        expect(session.hydrated().surrenderSettlement()).toEqual({
            outcome: 'codille',
            poolBetar: -2,
            pinnarPerOpponent: -8
        })
        session.act(forehand, ActionType.Surrender)
        expect(lastHandResult(session)?.record.settlement).toEqual({
            outcome: 'codille',
            poolBetar: -2,
            pinnarPerOpponent: -8
        })
        expect(session.balance(forehand)).toBe(-16 - 16)
        expect(session.balance(middle)).toBe(8)
        expect(session.state.pool).toBe(2)
    })

    it('pays a surrender in Common trumps at the Common rate', () => {
        const { session, forehand } = suitedGame()
        forehandDeclares(session, { contract: Contract.Solo9, colour: BidColour.Plain })
        session.act(forehand, ActionType.NameTrump, { suit: Suit.Clubs })
        session.act(forehand, ActionType.Surrender)
        expect(lastHandResult(session)?.record.settlement.pinnarPerOpponent).toBe(-2)
    })
})

describe('a solo misär', () => {
    it('in petite ouverte royale discards one and lays the hand open before deciding', () => {
        const { session, forehand, middle } = suitedGame()
        forehandDeclares(session, { contract: Contract.SoloPetiteMisarOuverteRoyale })
        expect(session.state.machineState).toBe(MachineState.Discarding)
        session.act(forehand, ActionType.Discard, { cardIds: cards(Suit.Hearts, 'A') })
        expect(session.state.shownHandId).toBe(forehand)
        expect(session.state.machineState).toBe(MachineState.Deciding)
        session.act(forehand, ActionType.Stand)
        expect(session.state.machineState).toBe(MachineState.OpponentsExchanging)
        expect(session.activePlayerId()).toBe(middle)
        opponentsKeepTheirCards(session)
        playOut(session)

        // Forehand leads hearts that nobody else can follow: two tricks make a codille.
        const record = lastHandResult(session)?.record
        expect(record?.declarerTricks).toBe(2)
        expect(record?.settlement).toEqual({
            outcome: 'codille',
            poolBetar: -2,
            pinnarPerOpponent: -16
        })
    })

    it('in grande ouverte lays the hand open after the opponents exchange', () => {
        const { session, forehand } = suitedGame()
        forehandDeclares(session, { contract: Contract.SoloGrandeMisarOuverte })
        expect(session.state.machineState).toBe(MachineState.Deciding)
        session.act(forehand, ActionType.Stand)
        expect(session.state.machineState).toBe(MachineState.OpponentsExchanging)
        expect(session.state.shownHandId).toBeUndefined()
        opponentsKeepTheirCards(session)
        expect(session.state.shownHandId).toBe(forehand)
        expect(session.state.machineState).toBe(MachineState.Playing)
    })

    it('surrenders before the opponents exchange for a codille at its one rate', () => {
        const { session, forehand, middle } = suitedGame()
        forehandDeclares(session, { contract: Contract.SoloPetiteMisar })
        session.act(forehand, ActionType.Discard, { cardIds: cards(Suit.Hearts, 'A') })
        expect(session.validActions(forehand)).toEqual([ActionType.Stand, ActionType.Surrender])
        session.act(forehand, ActionType.Surrender)
        expect(lastHandResult(session)?.record.settlement).toEqual({
            outcome: 'codille',
            poolBetar: -2,
            pinnarPerOpponent: -2
        })
        expect(session.balance(middle)).toBe(2)
    })

    it('ends a petite misär when the declarer has played their twelfth card', () => {
        const session = startTestGame()
        stackDeal(
            session,
            [
                [
                    ...cards(Suit.Hearts, '2', '3', '4', '5', '6', '7', '8'),
                    ...cards(Suit.Spades, '2', '3', '4', '5', '6', '7')
                ],
                [
                    ...cards(Suit.Hearts, '9', '10', 'J', 'Q', 'K', 'A'),
                    ...cards(Suit.Spades, '8', '9', '10', 'J', 'Q', 'K', 'A')
                ],
                cards(
                    Suit.Diamonds,
                    'A',
                    'K',
                    'Q',
                    'J',
                    '10',
                    '9',
                    '8',
                    '7',
                    '6',
                    '5',
                    '4',
                    '3',
                    '2'
                )
            ],
            AllClubs
        )
        const [forehand = '', middle = ''] = seats(session)
        forehandDeclares(session, { contract: Contract.SoloPetiteMisar })
        session.act(forehand, ActionType.Discard, { cardIds: cards(Suit.Hearts, '8') })
        session.act(forehand, ActionType.Stand)
        opponentsKeepTheirCards(session)
        playOut(session)

        const record = lastHandResult(session)?.record
        expect(record?.declarerTricks).toBe(0)
        expect(record?.settlement).toEqual({ outcome: 'won', poolBetar: 1, pinnarPerOpponent: 2 })
        const plays = session.actions.filter((action) => action.type === ActionType.PlayCard)
        expect(plays).toHaveLength(36)
        expect(session.hand(middle)).toHaveLength(13)
    })
})

describe('the pool', () => {
    it('starts empty', () => {
        const session = startTestGame()
        expect(session.state.pool).toBe(0)
        for (const player of session.state.players) {
            expect(player.balance).toBe(0)
        }
    })

    it('takes a loser’s betar without anyone anteing', () => {
        const { session, forehand, middle } = suitedGame()
        session.edit((state) => {
            state.pool = 0
        })
        forehandDeclares(session, { contract: Contract.Vira, colour: BidColour.Plain })
        session.act(forehand, ActionType.Discard, { cardIds: AllClubs })
        session.act(forehand, ActionType.NameTrump, { suit: Suit.Spades })
        session.act(forehand, ActionType.Surrender)
        expect(lastHandResult(session)?.record.antes).toBe(0)
        expect(session.state.pool).toBe(1)
        expect(session.balance(middle)).toBe(2)
    })
})
