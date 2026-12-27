import { describe, expect, it } from 'vitest'
import { cardChange, type CardsLaid } from './cardChange.js'

const priced = (cardId: number) => ({ cardId, rupees: 0 })

const before: CardsLaid = {
    market: [
        { row: 0, column: 0, card: priced(1) },
        { row: 0, column: 1, card: priced(2) }
    ],
    hands: { me: [10, 11], you: [] },
    tableaus: { me: [20, 21, 22], you: [30] }
}

describe('the cards that move between two positions', () => {
    it('shows a card played both where it lay and where it goes', () => {
        const after = {
            ...before,
            hands: { ...before.hands, me: [11] },
            tableaus: { ...before.tableaus, me: [10, 20, 21, 22] }
        }
        const { both, leaving, coming } = cardChange(before, after)
        expect(leaving).toEqual([{ spot: 'hand:me', cardId: 10 }])
        expect(coming).toEqual([{ spot: 'tableau:me', cardId: 10 }])
        expect(both.hands.me).toEqual([10, 11])
        expect(both.tableaus.me).toEqual([10, 20, 21, 22])
    })

    it('keeps the cards a tableau loses beside their neighbors', () => {
        const after = { ...before, tableaus: { me: [21], you: [30] } }
        expect(cardChange(before, after).both.tableaus.me).toEqual([20, 21, 22])
    })

    it('leaves a card bought in its place, and no gap under it', () => {
        const [first, second] = before.market
        const after = {
            ...before,
            market: [{ ...first, card: null }, second],
            hands: { ...before.hands, me: [10, 11, 1] }
        }
        const { both, leaving, coming } = cardChange(before, after)
        expect(both.market).toEqual([second, first])
        expect(leaving).toEqual([{ spot: 'market', cardId: 1 }])
        expect(coming).toEqual([{ spot: 'hand:me', cardId: 1 }])
    })

    it('sees nothing move when cards only change places in the market', () => {
        const [first, second] = before.market
        const after = {
            ...before,
            market: [
                { ...first, card: second.card },
                { ...second, card: first.card }
            ]
        }
        const { both, leaving, coming } = cardChange(before, after)
        expect([...leaving, ...coming]).toEqual([])
        expect(both.market).toEqual(after.market)
    })
})
