import { describe, expect, it } from 'vitest'
import { BidColour, Contract, MachineState, Suit } from '@tabletop/vira'
import { waitingText, type WaitingTable } from './waiting.js'

function table(overrides: Partial<WaitingTable>): WaitingTable {
    return {
        machineState: MachineState.Bidding,
        auction: { bidderId: 'b', passedIds: [], gokPasses: [] },
        gaskMisar: false,
        stockCount: 13,
        discardsDue: () => 0,
        choosesCardsToKeep: () => false,
        keeps: () => 13,
        mayDeclareMisar: () => false,
        mayDeclarerExchange: () => false,
        mayTurnAgain: () => false,
        ...overrides
    }
}

describe('the waiting view', () => {
    it('tells who opens the bidding, then what they must beat', () => {
        expect(waitingText(table({}), 'Bo')).toBe('Waiting for Bo to open the bidding')
        const high = {
            playerId: 'a',
            bid: { contract: Contract.EightSpel, colour: BidColour.Colour }
        }
        expect(
            waitingText(
                table({ auction: { bidderId: 'b', passedIds: [], gokPasses: [], high } }),
                'Bo'
            )
        ).toBe('Waiting for Bo to bid over 8-spel in color, or pass')
    })

    it('names the declarer’s choice before play, omköp included', () => {
        const deciding = table({
            machineState: MachineState.Deciding,
            bid: { contract: Contract.SevenSpel, colour: BidColour.Plain },
            trump: Suit.Spades,
            mayDeclarerExchange: () => true
        })
        expect(waitingText(deciding, 'Ana')).toBe(
            'Waiting for Ana to play 7-spel, spades trumps, surrender, or exchange again'
        )
    })

    it('counts the cards a vira declarer discards and the stock an opponent buys from', () => {
        expect(
            waitingText(
                table({ machineState: MachineState.Discarding, discardsDue: () => 13 }),
                'Ana'
            )
        ).toBe('Waiting for Ana to discard 13 cards')
        expect(
            waitingText(
                table({ machineState: MachineState.OpponentsExchanging, stockCount: 7 }),
                'Bo'
            )
        ).toBe('Waiting for Bo to buy from the stock (7 cards left)')
    })

    it('names the upgrade, and turning again', () => {
        const solo = { contract: Contract.Solo7, colour: BidColour.Plain }
        expect(waitingText(table({ machineState: MachineState.Upgrading, bid: solo }), 'Bo')).toBe(
            'Waiting for Bo to keep Solo 7 or upgrade it'
        )
        const turne = { contract: Contract.Turne6 }
        expect(
            waitingText(
                table({
                    machineState: MachineState.Deciding,
                    bid: turne,
                    trump: Suit.Clubs,
                    mayTurnAgain: () => true
                }),
                'Bo'
            )
        ).toBe('Waiting for Bo to play Turné 6, clubs trumps, surrender, or turn again')
    })

    it('names the gask steps: keeping cards, then trumps or misär', () => {
        const gask = { contract: Contract.Gask2, colour: BidColour.Plain }
        expect(
            waitingText(
                table({
                    machineState: MachineState.Discarding,
                    bid: gask,
                    choosesCardsToKeep: () => true,
                    keeps: () => 2
                }),
                'Bo'
            )
        ).toBe('Waiting for Bo to keep 2 cards and take the stock')
        expect(
            waitingText(
                table({
                    machineState: MachineState.NamingTrump,
                    bid: gask,
                    mayDeclareMisar: () => true
                }),
                'Bo'
            )
        ).toBe('Waiting for Bo to name trumps or play misär for Gask 2')
        expect(
            waitingText(
                table({ machineState: MachineState.Deciding, bid: gask, gaskMisar: true }),
                'Bo'
            )
        ).toBe('Waiting for Bo to play Gask 2 as misär or surrender')
    })
})
