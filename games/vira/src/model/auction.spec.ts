import { describe, expect, it } from 'vitest'
import { BidColour, BidLadder, Contract, type ContractBid } from '../components/contracts.js'
import { AuctionRules, newAuction } from './auction.js'

const Seats = ['fore', 'middle', 'dealer']
const begar: ContractBid = { contract: Contract.Begar, colour: BidColour.Plain }
const sevenSpel: ContractBid = { contract: Contract.SevenSpel, colour: BidColour.Plain }
const begarInColour: ContractBid = { contract: Contract.Begar, colour: BidColour.Colour }

// The rules of one auction as each player's turn comes; biddingTurns.spec.ts tests the order.
function auction() {
    const state = newAuction()
    return (bidderId?: string) => new AuctionRules(state, Seats, BidLadder, bidderId)
}

describe('the auction', () => {
    it('makes Forehand open', () => {
        const turnOf = auction()
        expect(turnOf('fore').canPass('fore')).toBe(false)
        expect(turnOf('fore').canBid('fore', begar)).toBe(true)
    })

    it('hears only the player whose turn it is', () => {
        const turnOf = auction()
        expect(turnOf('fore').canBid('middle', begar)).toBe(false)
        expect(turnOf().canBid('fore', begar)).toBe(false)
        turnOf('fore').bid('fore', begar)
        expect(turnOf('middle').canPass('middle')).toBe(true)
        expect(turnOf('middle').canPass('dealer')).toBe(false)
        expect(() => turnOf('middle').bid('dealer', sevenSpel)).toThrow()
        expect(() => turnOf('middle').pass('dealer', () => 0)).toThrow()
    })

    it('lets a player hold an equal bid only over a later seat', () => {
        const turnOf = auction()
        turnOf('fore').bid('fore', begar)
        expect(turnOf('middle').canBid('middle', begar)).toBe(false)
        expect(turnOf('middle').canBid('middle', begarInColour)).toBe(true)
        turnOf('middle').bid('middle', begarInColour)
        turnOf('dealer').pass('dealer', () => 0)
        expect(turnOf('fore').canBid('fore', begarInColour)).toBe(true)
        turnOf('fore').bid('fore', begarInColour)
        expect(turnOf('middle').canBid('middle', begarInColour)).toBe(false)
    })

    it('lets Middlehand hold the dealer’s bid, but not the dealer Middlehand’s', () => {
        const turnOf = auction()
        turnOf('fore').bid('fore', begar)
        turnOf('middle').bid('middle', begarInColour)
        expect(turnOf('dealer').canBid('dealer', begarInColour)).toBe(false)
        turnOf('dealer').bid('dealer', sevenSpel)
        turnOf('fore').pass('fore', () => 0)
        expect(turnOf('middle').canBid('middle', sevenSpel)).toBe(true)
        turnOf('middle').bid('middle', sevenSpel)
        expect(turnOf('dealer').canBid('dealer', sevenSpel)).toBe(false)
    })

    it('allows jump bids', () => {
        const turnOf = auction()
        turnOf('fore').bid('fore', begar)
        expect(
            turnOf('middle').canBid('middle', {
                contract: Contract.SoloVira,
                colour: BidColour.Plain
            })
        ).toBe(true)
    })

    it('ends when two have passed, the third declaring the last bid', () => {
        const turnOf = auction()
        turnOf('fore').bid('fore', begar)
        turnOf('middle').bid('middle', sevenSpel)
        turnOf('dealer').pass('dealer', () => 0)
        expect(turnOf('fore').isOver()).toBe(false)
        turnOf('fore').pass('fore', () => 0)
        expect(turnOf().isOver()).toBe(true)
        expect(turnOf().winner()).toEqual({ playerId: 'middle', bid: sevenSpel })
    })
})
