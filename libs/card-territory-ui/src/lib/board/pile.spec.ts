import { describe, expect, it } from 'vitest'
import { piledUnder } from './pile.js'

const pile = (...ids: number[]) => ids.map((cardId) => ({ cardId }))

describe('the cards under a pile', () => {
    it('are all but the top one, each leaning the other way from the one it lies on', () => {
        const under = piledUnder(pile(7, 18, 40))
        expect(under.map(({ cardId }) => cardId)).toEqual([7, 18])
        expect(under.map(({ lean }) => Math.sign(lean))).toEqual([1, -1])
        expect(piledUnder(pile(7))).toEqual([])
    })

    it('keep their lean as more are laid over them', () => {
        const before = piledUnder(pile(7, 18, 40))
        const after = piledUnder(pile(7, 18, 40, 51, 60))
        const leans = new Map(after.map(({ cardId, lean }) => [cardId, lean]))
        expect(leans.get(18)).toBe(before[1]?.lean)
    })
})
