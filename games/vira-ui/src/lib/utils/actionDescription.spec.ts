import { describe, expect, it } from 'vitest'
import { ActionType, BidColour, Contract, Suit } from '@tabletop/vira'
import {
    cards,
    forehandDeclares,
    seats,
    stackDeal,
    startTestGame,
    suitedDeal,
    type TestSession
} from '@tabletop/vira/testing'
import { actionLine, thiefPassText, type Names } from './actionDescription.js'

const names: Names = {
    name: (playerId) => ({ p0: 'Anna', p1: 'Björn', p2: 'Cecilia' })[playerId] ?? playerId
}

// Each action's history line, in order, told from that action alone.
function lines(session: TestSession): string[] {
    return session.actions.flatMap((action) => {
        const line = actionLine(action, names)
        return line === undefined ? [] : [line.text]
    })
}

function winAuction(session: TestSession, bid: object) {
    const forehand = session.activePlayerId()
    session.act(forehand, ActionType.Bid, { bid })
    session.act(session.activePlayerId(), ActionType.Pass)
    session.act(session.activePlayerId(), ActionType.Pass)
    return forehand
}

describe('the history of the second-pass contracts', () => {
    it('says whether a won solo was kept or upgraded', () => {
        const kept = startTestGame()
        suitedDeal(kept)
        const forehand = winAuction(kept, { contract: Contract.Solo7, colour: BidColour.Plain })
        kept.act(forehand, ActionType.Upgrade, {
            bid: { contract: Contract.Solo7, colour: BidColour.Plain }
        })
        expect(lines(kept)).toContain(`${names.name(forehand)} kept Solo 7`)

        const upgraded = startTestGame()
        suitedDeal(upgraded)
        winAuction(upgraded, { contract: Contract.Solo7, colour: BidColour.Plain })
        upgraded.act(forehand, ActionType.Upgrade, {
            bid: { contract: Contract.Solo9, colour: BidColour.Preference }
        })
        expect(lines(upgraded)).toEqual(
            expect.arrayContaining([
                `${names.name(forehand)} upgraded to Solo 9 in Preference`,
                'Hearts are trumps, as bid in Preference'
            ])
        )
    })

    it('names the cards turned up, trumps named as turned, and the price of turning again', () => {
        const session = startTestGame()
        const all = ['A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2']
        stackDeal(
            session,
            [
                [...cards(Suit.Hearts, ...all.slice(0, 12)), ...cards(Suit.Clubs, '2')],
                cards(Suit.Spades, ...all),
                cards(Suit.Diamonds, ...all)
            ],
            [...cards(Suit.Hearts, '2'), ...cards(Suit.Clubs, ...all.slice(0, 12))]
        )
        const [forehand = ''] = seats(session)
        forehandDeclares(session, { contract: Contract.Turne6 })
        session.act(forehand, ActionType.Exchange, { cardIds: cards(Suit.Clubs, '2') })
        session.act(forehand, ActionType.TurnAgain)
        expect(lines(session)).toEqual(
            expect.arrayContaining([
                '2♥ turned up for trumps',
                'Hearts are trumps, as turned',
                `${names.name(forehand)} paid 1 pinne to each opponent to turn again`,
                'A♣ turned up for trumps',
                'Clubs are trumps, as turned'
            ])
        )
    })
})

describe('the history of gask and gök', () => {
    it('says what a gask declarer kept, took and chose', () => {
        const session = startTestGame()
        suitedDeal(session)
        const forehand = forehandDeclares(session, {
            contract: Contract.Gask2,
            colour: BidColour.Plain
        })
        session.act(forehand, ActionType.Discard, {
            cardIds: cards(Suit.Hearts, 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2')
        })
        session.act(forehand, ActionType.DeclareMisar)
        session.act(forehand, ActionType.Discard, { cardIds: cards(Suit.Hearts, 'A', 'K') })
        expect(lines(session).slice(-5)).toEqual([
            'Björn kept Gask 2',
            'Björn kept 2 cards and discarded the rest',
            'Björn picked up the stock',
            'Björn chose to play misär',
            'Björn discarded'
        ])
    })

    it('says a gask 0 declarer discarded their whole hand for the stock', () => {
        const session = startTestGame()
        suitedDeal(session)
        forehandDeclares(session, { contract: Contract.Gask0, colour: BidColour.Plain })
        expect(lines(session).at(-1)).toBe(
            'Björn discarded their whole hand and picked up the stock'
        )
    })

    it('names the gök declarer taking the stock and laying their hand face up', () => {
        const session = startTestGame()
        suitedDeal(session)
        const [forehand = '', middle = '', dealer = ''] = seats(session)
        session.act(forehand, ActionType.Bid, {
            bid: { contract: Contract.Begar, colour: BidColour.Plain }
        })
        session.act(middle, ActionType.Bid, { bid: { contract: Contract.Gok } })
        session.act(dealer, ActionType.Pass)
        session.act(forehand, ActionType.Pass)
        session.act(middle, ActionType.Discard, { cardIds: session.hand(middle).slice(13) })
        session.act(middle, ActionType.Stand)
        expect(lines(session).slice(-4)).toEqual([
            'Cecilia picked up the stock',
            'Cecilia discarded',
            'Cecilia chose to play',
            'Cecilia’s hand was laid face up'
        ])
    })

    it('names a thief and what they pay once a gök is won', () => {
        const record = {
            thiefPasses: [{ playerId: 'p2', needed: 2, held: 1 }],
            thiefPenalty: { thiefId: 'p2', partnerId: 'p0', pinnar: 3 }
        }
        expect(thiefPassText(record, names)).toBe(
            'Cecilia passed the gök as a thief, holding low guards in 1 of the 2 suits needed, and pays Anna 3 pinnar'
        )
        expect(
            thiefPassText(
                {
                    thiefPasses: [
                        { playerId: 'p2', needed: 2, held: 1 },
                        { playerId: 'p0', needed: 1, held: 0 }
                    ]
                },
                names
            )
        ).toBe('Cecilia and Anna both passed the gök as thieves, so neither pays the other')
        expect(thiefPassText({ thiefPasses: [] }, names)).toBeUndefined()
    })
})
