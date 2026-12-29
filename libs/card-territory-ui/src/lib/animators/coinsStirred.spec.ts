import { beforeAll, describe, expect, it } from 'vitest'
import { setCardRules } from '../board/cardRules.js'
import { cardLayout } from '../board/geometry.js'
import { lyingCoins } from '../board/lyingCoins.js'
import { screenCentre } from '../board/placement.js'
import { TILTED_VIEW } from '../board/view.js'
import { coinsStirred } from './coinsStirred.js'

const layout = cardLayout(false)
const centre = (x: number, y: number) => screenCentre(layout, TILTED_VIEW, { x, y })
const card = (x: number, y: number) => ({ x, y, cardId: (y + 1) * 3 + x + 1 })
const cards = [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((x) => card(x, y)))

const stirred = (
    changes: Parameters<typeof coinsStirred>[3],
    slides: Parameters<typeof coinsStirred>[4]
) => [...coinsStirred(layout, TILTED_VIEW, cards, changes, slides)].toSorted()

describe('the coins a move stirs', () => {
    beforeAll(() => setCardRules({ coinFaces: () => [undefined] }))

    it('are none where nothing slides and no card changes', () => {
        expect(stirred([], [])).toEqual([])
    })

    it("are its own card's alone where a card flies to its space", () => {
        expect(stirred([{ space: { x: 0, y: 0 }, slides: false, lift: 0 }], [])).toEqual(['0,0'])
    })

    it("are its neighbours' too where a card slides out from under its pyramids", () => {
        const changed = stirred([{ space: { x: 0, y: 0 }, slides: true, lift: 0 }], [])
        expect(changed).toContain('0,0')
        expect(changed.length).toBeGreaterThan(1)
    })

    it('are those a pyramid slides over, if they would be drawn over it', () => {
        const [coin] = lyingCoins(layout, TILTED_VIEW, card(0, 0))
        if (!coin) throw new Error('No coin')
        const way = {
            points: [centre(-1, 0), centre(1, 0)].map(({ x }) => ({ x, y: coin.box.top })),
            reach: 20,
            tall: 40
        }
        expect(stirred([], [{ ...way, depth: coin.depth + 1 }])).toContain('0,0')
        expect(stirred([], [{ ...way, depth: coin.depth - 1 }])).not.toContain('0,0')
    })
})
