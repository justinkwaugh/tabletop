import { describe, expect, it } from 'vitest'
import { Deck } from '../components/cards.js'
import { seats, startTestGame, type TestSession } from '../util/testHelper.js'

const Pack = Deck.map((card) => card.id)

// Swaps each card with itself, so a pack stays in the order of `Pack`.
const unshuffled = () => 1 - Number.EPSILON

function piles(session: TestSession): string[][] {
    return [...seats(session).map((seat) => session.hand(seat)), session.state.stock ?? []]
}

describe('the deal', () => {
    it('gives each player packets of 4, 3, 3 and 3, and leaves 13 cards for the stock', () => {
        const state = startTestGame().hydrated()
        state.dealHand(unshuffled)
        const packets = (...starts: [number, number][]) =>
            starts.flatMap(([start, size]) => Pack.slice(start, start + size)).toSorted()
        const dealt = state.seats().map((seat) => state.player(seat).knownHand().toSorted())
        expect(dealt).toEqual([
            packets([0, 4], [12, 3], [21, 3], [30, 3]),
            packets([4, 4], [15, 3], [24, 3], [33, 3]),
            packets([8, 4], [18, 3], [27, 3], [36, 3])
        ])
        expect(state.stock).toEqual(Pack.slice(39))
    })

    it('turns the Preference card from a second pack, so any player or the stock may hold its twin', () => {
        const deals = Array.from({ length: 40 }, (_, index) =>
            startTestGame({}, index.toString(16).padStart(32, '0'))
        )
        const holders = deals.map((session) => {
            expect(piles(session).flat().toSorted()).toEqual(Pack.toSorted())
            return piles(session).findIndex((pile) => pile.includes(session.state.preferenceCard))
        })
        expect(new Set(holders)).toEqual(new Set([0, 1, 2, 3]))
        const turned = new Set(deals.map((session) => session.state.preferenceCard))
        expect(turned.size).toBeGreaterThan(13)
    })
})
