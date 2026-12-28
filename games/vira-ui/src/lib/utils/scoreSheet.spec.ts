import {
    ActionType,
    BidColour,
    Contract,
    Deals,
    MachineState,
    PinnarPerBet,
    Suit
} from '@tabletop/vira'
import {
    forehandDeclares,
    opponentsKeepTheirCards,
    playOut,
    startTestGame,
    type TestSession
} from '@tabletop/vira/testing'
import { describe, expect, it } from 'vitest'
import { firstDealLine } from './actionDescription.js'
import { handRecords, poolChange, trumpStanding } from './scoreSheet.js'

// Forehand plays begär on the cards dealt.
function playHand(session: TestSession) {
    const declarer = forehandDeclares(session, {
        contract: Contract.Begar,
        colour: BidColour.Plain
    })
    const [suit] = session.hydrated().trumpChoices()
    session.act(declarer, ActionType.NameTrump, { suit })
    session.act(declarer, ActionType.Exchange, { cardIds: [] })
    session.act(declarer, ActionType.Stand)
    opponentsKeepTheirCards(session)
    playOut(session)
}

const names = { name: (playerId: string) => playerId }

describe('the score sheet', () => {
    it('has a line for each hand ended, and none for the one being played', () => {
        const session = startTestGame({ deals: Deals.Short })
        const dealt = firstDealLine(session.actions, session.hydrated(), names)
        expect(handRecords(session.actions)).toEqual([])
        playHand(session)
        playHand(session)
        expect(handRecords(session.actions).map(({ deal }) => deal)).toEqual([1, 2])
        expect(dealt?.text).toContain('dealt hand 1')
        expect(firstDealLine(session.actions, session.hydrated(), names)).toEqual(dealt)
    })

    it('gives what each hand did to the pool, in pinnar as the players are', () => {
        const session = startTestGame({ deals: Deals.Short })
        while (session.state.machineState !== MachineState.EndOfGame) {
            playHand(session)
        }
        const records = handRecords(session.actions)
        expect(records).toHaveLength(6)
        records.forEach((record, index) => {
            const before = records[index - 1]?.pool ?? 0
            expect(poolChange(record)).toBe((record.pool - before) * PinnarPerBet)
        })
    })

    it('names what the trumps were worth beside that hand’s Preference card', () => {
        const hand = { preferenceCard: 'spades-10', gaskMisar: false }
        expect(trumpStanding({ ...hand, trump: Suit.Spades })).toBe('Preference')
        expect(trumpStanding({ ...hand, trump: Suit.Clubs })).toBe('Second')
        expect(trumpStanding({ ...hand, trump: Suit.Hearts })).toBe('Common')
        expect(trumpStanding(hand)).toBeUndefined()
    })
})
