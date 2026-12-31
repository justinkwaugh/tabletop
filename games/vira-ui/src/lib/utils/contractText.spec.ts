import { describe, expect, it } from 'vitest'
import { BidColour, Contract, Outcome, Suit, type ContractBid } from '@tabletop/vira'
import { startTestGame } from '@tabletop/vira/testing'
import {
    bidText,
    outcomeText,
    playedInSentence,
    playedText,
    settlementText,
    signed,
    upgradeChoiceText
} from './contractText.js'

describe('bid text', () => {
    it('names a plain bid without its color, and the others with it', () => {
        expect(bidText({ contract: Contract.EightSpel, colour: BidColour.Plain })).toBe('8-spel')
        expect(bidText({ contract: Contract.Solo9, colour: BidColour.Colour })).toBe(
            'Solo 9 in color'
        )
        expect(bidText({ contract: Contract.SoloGrandeMisar })).toBe('Solo grande misär')
    })

    it('adds the trumps once they are named', () => {
        const bid = { contract: Contract.Begar, colour: BidColour.Preference }
        expect(playedText(bid, Suit.Hearts, false)).toBe('Begär in Preference, hearts trumps')
        expect(playedInSentence(bid, Suit.Hearts, false)).toBe(
            'Begär in Preference (hearts trumps)'
        )
        expect(playedInSentence({ contract: Contract.KopMisar3 }, undefined, false)).toBe(
            'Köpmisär 3'
        )
        const gask = { contract: Contract.Gask1, colour: BidColour.Plain }
        expect(playedInSentence(gask, undefined, true)).toBe('Gask 1 as misär')
    })
})

describe('what a won bid may be upgraded to', () => {
    // The bids the game itself offers the declarer who won with `bid`.
    function choiceFor(bid: ContractBid): string {
        const session = startTestGame()
        session.edit((state) => {
            state.bid = bid
        })
        return upgradeChoiceText(bid, session.hydrated().upgrades())
    }

    it('is a higher one of its kind, while there is one', () => {
        expect(choiceFor({ contract: Contract.Solo12, colour: BidColour.Preference })).toBe(
            'a higher one of its kind'
        )
        expect(choiceFor({ contract: Contract.KopMisar5 })).toBe('a higher one of its kind')
        // Gask 5 ranks over gask 6.
        expect(choiceFor({ contract: Contract.Gask6, colour: BidColour.Plain })).toBe(
            'a higher one of its kind'
        )
    })

    it.each([Contract.SoloVira, Contract.Gask5])(
        'is only the same contract in color or in Preference for %s, the highest of its kind',
        (contract) => {
            expect(choiceFor({ contract, colour: BidColour.Plain })).toBe(
                'it in color or in Preference'
            )
            expect(choiceFor({ contract, colour: BidColour.Colour })).toBe('it in Preference')
        }
    )
})

describe('settlement text', () => {
    it('reads a win and a loss from the declarer’s side', () => {
        expect(settlementText({ outcome: Outcome.Won, poolBetar: 1, pinnarPerOpponent: 2 })).toBe(
            'takes 1 bet from the pool and 2 pinnar from each opponent'
        )
        expect(
            settlementText({ outcome: Outcome.Codille, poolBetar: -2, pinnarPerOpponent: -1 })
        ).toBe('pays 2 betar into the pool and 1 pinne to each opponent')
    })

    it('leaves the pool out when it is not paid', () => {
        expect(settlementText({ outcome: Outcome.Won, poolBetar: 0, pinnarPerOpponent: 1 })).toBe(
            'takes 1 pinne from each opponent'
        )
    })

    it('leaves out pinnar a Common begär does not pay', () => {
        expect(settlementText({ outcome: Outcome.Won, poolBetar: 1, pinnarPerOpponent: 0 })).toBe(
            'takes 1 bet from the pool'
        )
    })

    it('names a misär loss by the tricks taken', () => {
        expect(outcomeText(Contract.SoloPetiteMisar, Outcome.Simple, false)).toBe(
            'lost, one trick taken'
        )
        expect(outcomeText(Contract.SevenSpel, Outcome.Simple, false)).toBe('lost, one trick short')
    })

    it('signs a change, with a true minus', () => {
        expect([signed(3), signed(0), signed(-2)]).toEqual(['+3', '0', '−2'])
    })
})

describe('a gask played as a misär', () => {
    it('is named as a misär and loses by the tricks taken', () => {
        const bid = { contract: Contract.Gask2, colour: BidColour.Plain }
        expect(playedText(bid, undefined, true)).toBe('Gask 2 as misär')
        expect(outcomeText(Contract.Gask2, Outcome.Simple, true)).toBe('lost, one trick taken')
        expect(outcomeText(Contract.Gask2, Outcome.Simple, false)).toBe('lost, one trick short')
    })
})
