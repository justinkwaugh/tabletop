import { describe, expect, it } from 'vitest'
import { Suit } from '../components/cards.js'
import { BidColour, Contract, type ContractBid } from '../components/contracts.js'
import { ViraGameStateValidator } from '../model/gameState.js'
import {
    forehandDeclares,
    seats,
    startTestGame,
    suitedDeal,
    type TestSession
} from '../util/testHelper.js'
import { ActionType } from './actions.js'
import { MachineState } from './states.js'

const begar: ContractBid = { contract: Contract.Begar, colour: BidColour.Plain }
const begarInColour: ContractBid = { contract: Contract.Begar, colour: BidColour.Colour }
const sevenSpel: ContractBid = { contract: Contract.SevenSpel, colour: BidColour.Plain }
const eightSpel: ContractBid = { contract: Contract.EightSpel, colour: BidColour.Plain }
const nineSpel: ContractBid = { contract: Contract.NineSpel, colour: BidColour.Plain }
const gok: ContractBid = { contract: Contract.Gok }

function table() {
    const session = startTestGame()
    suitedDeal(session)
    const [forehand = '', middle = '', dealer = ''] = seats(session)
    return { session, forehand, middle, dealer }
}

function bid(session: TestSession, playerId: string, offered: ContractBid) {
    expectTurn(session, playerId)
    session.act(playerId, ActionType.Bid, { bid: offered })
}

function pass(session: TestSession, playerId: string) {
    expectTurn(session, playerId)
    session.act(playerId, ActionType.Pass)
}

function mayBid(session: TestSession, playerId: string, offered: ContractBid): boolean {
    return session.hydrated().auctionRules().canBid(playerId, offered)
}

// The turn manager, the active players and the moves offered all name the same bidder.
function expectTurn(session: TestSession, playerId: string) {
    expect(session.state.machineState).toBe(MachineState.Bidding)
    expect(session.hydrated().turnManager.currentTurn()?.playerId).toBe(playerId)
    expect(session.state.activePlayerIds).toEqual([playerId])
    for (const seat of seats(session)) {
        expect(session.validActions(seat).length > 0).toBe(seat === playerId)
    }
}

describe('the turn to bid', () => {
    it('goes clockwise from Forehand, round and round', () => {
        const { session, forehand, middle, dealer } = table()
        expect(session.validActions(forehand)).toEqual([ActionType.Bid])
        bid(session, forehand, begar)
        expect(session.validActions(middle)).toEqual([ActionType.Bid, ActionType.Pass])
        bid(session, middle, begarInColour)
        bid(session, dealer, sevenSpel)
        bid(session, forehand, eightSpel)
        expectTurn(session, middle)
    })

    it('refuses a player out of turn', () => {
        const { session, forehand, middle, dealer } = table()
        expect(() => session.act(middle, ActionType.Bid, { bid: begar })).toThrow()
        bid(session, forehand, begar)
        expect(() => session.act(dealer, ActionType.Pass)).toThrow()
        expect(() => session.act(forehand, ActionType.Bid, { bid: sevenSpel })).toThrow()
        expectTurn(session, middle)
    })

    it.each([
        ['Middlehand', 1],
        ['the dealer', 2]
    ])('skips %s once they have passed', (_name, passer) => {
        const { session, forehand } = table()
        const order = seats(session)
        const ladder = [begar, begarInColour, sevenSpel, eightSpel]
        const passerId = order[passer]
        bid(session, forehand, begar)
        let raises = 1
        for (const playerId of order.slice(1)) {
            if (playerId === passerId) {
                pass(session, playerId)
            } else {
                bid(session, playerId, ladder[raises++])
            }
        }
        for (const playerId of order.filter((candidate) => candidate !== passerId)) {
            bid(session, playerId, ladder[raises++])
        }
        expectTurn(session, forehand)
    })

    it('skips Forehand once they have passed', () => {
        const { session, forehand, middle, dealer } = table()
        bid(session, forehand, begar)
        bid(session, middle, begarInColour)
        bid(session, dealer, sevenSpel)
        pass(session, forehand)
        bid(session, middle, eightSpel)
        bid(session, dealer, nineSpel)
        expectTurn(session, middle)
    })

    it('ends with the second pass, and the bidder left declares', () => {
        const { session, forehand, middle, dealer } = table()
        bid(session, forehand, begar)
        bid(session, middle, sevenSpel)
        pass(session, dealer)
        pass(session, forehand)
        expect(session.state.declarerId).toBe(middle)
        expect(session.state.machineState).toBe(MachineState.NamingTrump)
        expect(session.activePlayerId()).toBe(middle)
        expect(mayBid(session, middle, eightSpel)).toBe(false)
    })

    it('passes to the next clockwise when a bid is held', () => {
        const { session, forehand, middle, dealer } = table()
        bid(session, forehand, begar)
        bid(session, middle, sevenSpel)
        pass(session, dealer)
        bid(session, forehand, sevenSpel)
        expect(session.state.auction.high).toEqual({ playerId: forehand, bid: sevenSpel })
        expectTurn(session, middle)
        expect(mayBid(session, middle, sevenSpel)).toBe(false)
        expect(mayBid(session, middle, eightSpel)).toBe(true)
    })

    it('starts again at the new Forehand after a hand', () => {
        const { session, forehand, middle, dealer } = table()
        forehandDeclares(session, begar)
        session.act(forehand, ActionType.NameTrump, { suit: Suit.Hearts })
        session.act(forehand, ActionType.Exchange, { cardIds: [] })
        session.act(forehand, ActionType.Surrender)
        expect(seats(session)).toEqual([middle, dealer, forehand])
        bid(session, middle, begar)
        pass(session, dealer)
        bid(session, forehand, sevenSpel)
        expectTurn(session, middle)
    })

    it('is kept only by the turn manager', () => {
        const { session, forehand } = table()
        bid(session, forehand, begar)
        expect(Object.keys(session.state.auction).toSorted()).toEqual([
            'gokPasses',
            'high',
            'passedIds'
        ])
        expect(ViraGameStateValidator.Check(session.state)).toBe(true)
    })
})

describe('Undo in the auction', () => {
    it('gives the turn back through bids, a raise, passes, a held bid and the last pass', () => {
        const { session, forehand, middle, dealer } = table()
        const moves: [string, ActionType, { bid: ContractBid }?][] = [
            [forehand, ActionType.Bid, { bid: begar }],
            [middle, ActionType.Bid, { bid: sevenSpel }],
            [dealer, ActionType.Pass],
            [forehand, ActionType.Bid, { bid: sevenSpel }],
            [middle, ActionType.Bid, { bid: gok }],
            [forehand, ActionType.Pass]
        ]
        const before: TestSession['state'][] = []
        for (const [playerId, type, payload] of moves) {
            expectTurn(session, playerId)
            before.push(structuredClone(session.state))
            session.act(playerId, type, payload)
        }
        expect(session.state.declarerId).toBe(middle)

        for (const [index, [playerId]] of [...moves.entries()].toReversed()) {
            session.undo()
            expect(session.state).toEqual(before[index])
            expectTurn(session, playerId)
        }
        expect(session.actions).toEqual([])
    })

    it('lets the player choose otherwise, and the turn goes on from there', () => {
        const { session, forehand, middle, dealer } = table()
        bid(session, forehand, begar)
        pass(session, middle)
        session.undo()
        bid(session, middle, sevenSpel)
        pass(session, dealer)
        bid(session, forehand, sevenSpel)
        session.undo()
        expect(mayBid(session, forehand, sevenSpel)).toBe(true)
        pass(session, forehand)
        expect(session.state.declarerId).toBe(middle)
    })
})
