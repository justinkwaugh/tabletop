import type { Good, TileId } from '@tabletop/feudum'
import { describe, expect, it } from 'vitest'
import { coverSpends, shortGoods, tilePaysOf } from './tileCover.js'

const [First, Second, Third]: readonly TileId[] = [
    'tile.badlands.i',
    'tile.forest.i',
    'tile.desert.i'
]

function owing(needs: readonly Good[], cover: readonly TileId[] = []) {
    const staged: (readonly TileId[])[] = []
    return { needs, cover, stage: (next: readonly TileId[]) => staged.push(next), staged }
}

describe('R-4.4-H1 a tile pays for a good a cost is short of', () => {
    it('each tile brings the next good owed, in the order pressed', () => {
        const payment = owing(['wood', 'food'], [First])
        expect(tilePaysOf(payment, First)).toMatchObject({
            brings: 'wood',
            label: 'Badlands I tile pays 1 wood'
        })
        const second = tilePaysOf(payment, Second)
        expect(second).toMatchObject({ label: 'Forest I tile pays 1 food' })
        expect(second?.brings).toBeUndefined()
        second?.press?.()
        expect(payment.staged).toEqual([[First, Second]])
    })

    it('a tile that paid takes its good off, and the rest pay again', () => {
        const payment = owing(['wood', 'food'], [First, Second])
        expect(tilePaysOf(payment, Third)).toBeUndefined()
        tilePaysOf(payment, First)?.press?.()
        expect(payment.staged).toEqual([[Second]])
    })

    it('once what is owed is paid no other tile glows, and with nothing owed none does', () => {
        expect(tilePaysOf(owing(['food'], [First]), Second)).toBeUndefined()
        expect(tilePaysOf(owing([]), First)).toBeUndefined()
        expect(tilePaysOf(undefined, First)).toBeUndefined()
    })

    it('the cost is ringed short only of the goods no tile has brought yet', () => {
        expect(shortGoods(owing(['wood', 'food']))).toEqual(['wood', 'food'])
        expect(shortGoods(owing(['wood', 'food'], [First]))).toEqual(['food'])
        expect(shortGoods(owing(['wood', 'food'], [First, Second]))).toEqual([])
    })

    it('goods that come in while tiles are staged leave the later tiles unspent, each spend naming its good', () => {
        const payment = owing(['food'], [First, Second])
        expect(coverSpends(payment.cover, payment.needs)).toEqual([{ tileId: First, good: 'food' }])
        expect(coverSpends(payment.cover, [])).toEqual([])
        expect(tilePaysOf(payment, First)).toMatchObject({ brings: 'food' })
        expect(tilePaysOf(payment, Second)).toBeUndefined()
        expect(shortGoods(payment)).toEqual([])
    })
})
