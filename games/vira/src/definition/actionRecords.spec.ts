import { describe, expect, it } from 'vitest'
import { Suit } from '../components/cards.js'
import { BidColour, Contract } from '../components/contracts.js'
import {
    cards,
    forehandDeclares,
    seats,
    startTestGame,
    suitedDeal,
    type TestSession
} from '../util/testHelper.js'
import { ActionType } from './actions.js'

function suitedGame() {
    const session = startTestGame()
    suitedDeal(session)
    const [forehand = ''] = seats(session)
    return { session, forehand }
}

function lastMetadata(session: TestSession, type: ActionType) {
    const action = session.actions.findLast((candidate) => candidate.type === type)
    return action !== undefined && 'metadata' in action ? action.metadata : undefined
}

describe('what an Action records for the history', () => {
    it.each([
        { colour: BidColour.Plain, kept: true },
        { colour: BidColour.Preference, kept: false }
    ])('says whether an upgrade to solo 7 $colour kept the solo 7 won: $kept', (upgrade) => {
        const { session, forehand } = suitedGame()
        session.act(forehand, ActionType.Bid, {
            bid: { contract: Contract.Solo7, colour: BidColour.Plain }
        })
        session.act(session.activePlayerId(), ActionType.Pass)
        session.act(session.activePlayerId(), ActionType.Pass)
        session.act(forehand, ActionType.Upgrade, {
            bid: { contract: Contract.Solo7, colour: upgrade.colour }
        })
        expect(lastMetadata(session, ActionType.Upgrade)).toEqual({ kept: upgrade.kept })
    })

    it('says whether trumps were turned or bid', () => {
        const turned = suitedGame()
        forehandDeclares(turned.session, { contract: Contract.Turne6 })
        expect(lastMetadata(turned.session, ActionType.NameTrump)).toEqual({ turned: true })

        const inPreference = suitedGame()
        forehandDeclares(inPreference.session, {
            contract: Contract.Begar,
            colour: BidColour.Preference
        })
        expect(lastMetadata(inPreference.session, ActionType.NameTrump)).toEqual({ turned: false })
    })

    it('names who took the stock, and says whether they discarded their whole hand', () => {
        const gask0 = suitedGame()
        forehandDeclares(gask0.session, { contract: Contract.Gask0, colour: BidColour.Plain })
        expect(lastMetadata(gask0.session, ActionType.TakeStock)).toEqual({
            declarerId: gask0.forehand,
            discardedHand: true
        })

        const vira = suitedGame()
        forehandDeclares(vira.session, { contract: Contract.Vira, colour: BidColour.Plain })
        expect(lastMetadata(vira.session, ActionType.TakeStock)).toEqual({
            declarerId: vira.forehand,
            discardedHand: false
        })
    })

    it('counts the cards kept in gask before the stock, and none discarding after it', () => {
        const { session, forehand } = suitedGame()
        forehandDeclares(session, { contract: Contract.Gask2, colour: BidColour.Plain })
        session.act(forehand, ActionType.Discard, { cardIds: session.hand(forehand).slice(2) })
        expect(lastMetadata(session, ActionType.Discard)).toEqual({ kept: 2 })
        session.act(forehand, ActionType.NameTrump, { suit: Suit.Clubs })
        session.act(forehand, ActionType.Discard, { cardIds: cards(Suit.Clubs, '2', '3') })
        expect(lastMetadata(session, ActionType.Discard)).toEqual({})
    })

    it('names whose hand was laid face up', () => {
        const { session, forehand } = suitedGame()
        forehandDeclares(session, { contract: Contract.SoloGrandeMisarOuverteRoyale })
        expect(lastMetadata(session, ActionType.ShowHand)).toEqual({
            declarerId: forehand,
            cardIds: session.hand(forehand)
        })
    })
})
