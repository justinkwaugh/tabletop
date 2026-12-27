import { describe, expect, it } from 'vitest'
import { isEndHand } from '../actions/endHand.js'
import { isPlayCard } from '../actions/playCard.js'
import { Deck, trumpId } from '../components/cards.js'
import { Contract } from '../components/contracts.js'
import { Bonus, Side } from '../model/announcements.js'
import type { KoenigrufenGameConfig } from './config.js'
import {
    declareByMeinSpiel,
    passAnnouncements,
    playOutHand,
    setHands,
    startTestGame
} from '../util/testHelper.js'
import { ActionType } from './actions.js'

const range = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, index) => trumpId(from + index))

// Forehand plays a Solodreier and leads the Sküs; the next player has the Mond, the one after
// only the Pagat for a trump, so all three Trull cards fall in the first trick.
function emperorTrick(config: Partial<KoenigrufenGameConfig>) {
    const session = startTestGame(config)
    const [p0, p1, p2, p3] = session.hydrated().seats()
    const suitCards = Deck.filter((card) => card.kind === 'suit').map((card) => card.id)
    setHands(
        session,
        {
            [p0]: [trumpId(22), ...range(2, 12)],
            [p1]: [trumpId(21), ...range(13, 20), ...suitCards.slice(0, 3)],
            [p2]: [trumpId(1), ...suitCards.slice(3, 14)],
            [p3]: suitCards.slice(14, 26)
        },
        suitCards.slice(26)
    )
    declareByMeinSpiel(session, Contract.Solodreier)
    passAnnouncements(session)
    for (const cardId of [trumpId(22), trumpId(21), trumpId(1), suitCards[14]]) {
        session.act(session.activePlayerId(), ActionType.PlayCard, { cardId })
    }
    const firstTrick = session.state.tricks[0]?.winnerId
    const lastPlay = session.actions.findLast(isPlayCard)?.metadata
    playOutHand(session)
    const bonuses = (session.actions.findLast(isEndHand)?.metadata?.bonuses ?? []).filter(
        (result) => result.bonus === Bonus.Mondfang || result.bonus === Bonus.Skusfang
    )
    return { firstTrick, lastPlay, bonuses, seats: [p0, p1, p2, p3] as const }
}

describe('the Trull house rules in play', () => {
    it('let the Sküs take the trick, and score no capture, when they are off', () => {
        const { firstTrick, lastPlay, bonuses, seats } = emperorTrick({})
        expect(firstTrick).toBe(seats[0])
        expect(lastPlay).toEqual({ trickWinnerId: seats[0] })
        expect(bonuses).toEqual([])
    })

    it('score Mondfang, doubled in Solodreier, when the Sküs takes the Mond', () => {
        const { firstTrick, lastPlay, bonuses, seats } = emperorTrick({ mondfang: true })
        expect(firstTrick).toBe(seats[0])
        expect(lastPlay).toEqual({ trickWinnerId: seats[0] })
        expect(bonuses).toEqual([
            {
                bonus: Bonus.Mondfang,
                side: Side.Declarer,
                announced: false,
                doubles: 0,
                made: true,
                points: 2
            }
        ])
    })

    it('give the Emperor Trick to the Pagat, and score Sküsfang for it', () => {
        const { firstTrick, lastPlay, bonuses, seats } = emperorTrick({
            emperorTrick: true,
            mondfang: true,
            skusfang: true
        })
        expect(firstTrick).toBe(seats[2])
        expect(lastPlay).toEqual({ trickWinnerId: seats[2], emperorTrick: true })
        expect(bonuses).toEqual([
            {
                bonus: Bonus.Skusfang,
                side: Side.Defenders,
                announced: false,
                doubles: 0,
                made: true,
                points: 4
            }
        ])
    })
})
