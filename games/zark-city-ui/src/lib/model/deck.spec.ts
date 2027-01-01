import { describe, expect, it } from 'vitest'
import { ACE, ALL_CARDS, JACK, rankOf, ZARK_SUITS } from '@tabletop/zark-city'
import { aceShapes } from './aces.js'
import { courtShapes } from './courts.js'
import { INDEX_FIGURES } from './indexFigures.js'
import { isTurned, PIP_LAYOUTS, rankLabel } from './suits.js'

describe('the deck as drawn', () => {
    it('has an index for every card', () => {
        for (const cardId of ALL_CARDS) {
            expect(INDEX_FIGURES[rankLabel(rankOf(cardId))]).toBeTruthy()
        }
    })

    it('counts out every number card in pips', () => {
        for (let rank = ACE + 1; rank < JACK; rank++) {
            expect(PIP_LAYOUTS[rank]).toHaveLength(rank)
        }
    })

    it('turns five of a nine and leaves its middle pip upright', () => {
        const nine = PIP_LAYOUTS[9] ?? []
        expect(nine.filter(([x, y]) => isTurned(9, x, y))).toHaveLength(5)
        expect(isTurned(9, 0, 0)).toBe(false)
    })

    it.each(ZARK_SUITS)('draws a court card apart for each rank of the %s', (suit) => {
        const drawings = [11, 12, 13].map((rank) => JSON.stringify(courtShapes(suit, rank)))
        expect(new Set(drawings).size).toBe(3)
        for (const drawing of drawings) expect(drawing).not.toMatch(/NaN|undefined/)
    })

    it('gives every ace the same wings, and its own suit between them', () => {
        const aces = ZARK_SUITS.map((suit) => aceShapes(suit).map(({ d }) => d))
        const wings = aces.map((paths) => paths.slice(0, -2).join())
        expect(new Set(wings).size).toBe(1)
        expect(new Set(aces.map((paths) => paths.at(-1))).size).toBe(ZARK_SUITS.length)
        expect(wings[0]).not.toMatch(/NaN|undefined/)
    })
})
