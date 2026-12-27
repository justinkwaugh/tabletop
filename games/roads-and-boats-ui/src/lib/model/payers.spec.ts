// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { Good, asIngredients, type Good as AnyGood } from '@tabletop/roads-and-boats'
import { isPayerOpen, waysToPay } from './payers.js'

const holder = (from: string, ...goods: [AnyGood, number][]) => ({
    from,
    goods: goods.map(([good, count]) => ({ good, count }))
})
const wood = (count: number) => [{ goods: [Good.Trunks, Good.Boards], count }]
const paid = (...args: Parameters<typeof waysToPay>) =>
    waysToPay(...args).map(({ payment }) =>
        payment.map(({ from, goods }) => [from, ...goods.map(({ good }) => good)])
    )

describe('the ways to pay', () => {
    it('are one when all goods lie in one place', () => {
        const ground = holder('0,0/0', [Good.Stone, 2])
        const stone = asIngredients([{ good: Good.Stone, count: 1 }])
        expect(paid([ground], stone, 1)).toEqual([[['0,0/0', Good.Stone]]])
    })

    it('are one for each holder that can pay', () => {
        const sources = [holder('0,0/0', [Good.Stone, 1]), holder('ann:1', [Good.Stone, 1])]
        const stone = asIngredients([{ good: Good.Stone, count: 1 }])
        expect(paid(sources, stone, 1)).toEqual([[['0,0/0', Good.Stone]], [['ann:1', Good.Stone]]])
        expect(isPayerOpen(sources, stone)).toBe(true)
    })

    it('are one when it takes all there is, whoever pays first', () => {
        const sources = [holder('0,0/0', [Good.Stone, 1]), holder('ann:1', [Good.Stone, 1])]
        const stone = asIngredients([{ good: Good.Stone, count: 2 }])
        expect(waysToPay(sources, stone, 1)).toHaveLength(1)
        expect(isPayerOpen(sources, stone)).toBe(false)
    })

    it('are one for each kind of wood', () => {
        const sources = [holder('0,0/0', [Good.Trunks, 2], [Good.Boards, 2])]
        const ways = paid(sources, wood(2), 1)
        expect(ways).toHaveLength(2)
        expect(ways).toContainEqual([['0,0/0', Good.Trunks]])
        expect(ways).toContainEqual([['0,0/0', Good.Boards]])
    })

    it('are none without the goods', () => {
        expect(waysToPay([holder('0,0/0', [Good.Boards, 1])], wood(2), 1)).toEqual([])
    })
})
