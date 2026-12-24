import { describe, expect, it } from 'vitest'
import { render } from 'svelte/server'
import { StockMarketChart, createLinearStockMarketSpaces } from '@tabletop/18xx'
import DividendMarketMove from '../lib/earnings/DividendMarketMove.svelte'

const chart = new StockMarketChart(
    createLinearStockMarketSpaces([0, 0, 40, 45, 50, 55, 60], () => 'white')
)

function shown(fromIndex: number, toIndex: number, steps = Math.abs(toIndex - fromIndex)) {
    const { body } = render(DividendMarketMove, {
        props: {
            chart,
            price: chart.spaces[fromIndex].price,
            move: {
                companyId: 'A',
                fromMarketSpaceId: chart.spaces[fromIndex].id,
                toMarketSpaceId: chart.spaces[toIndex].id,
                steps
            }
        }
    })
    return {
        text: body
            .replace(/<!--.*?-->|<[^>]+>/g, '')
            .replace(/\s+/g, ' ')
            .trim(),
        falls: /class="arrows[^"]*\bfalls\b/.test(body)
    }
}

describe('DividendMarketMove', () => {
    it.each([
        [3, '40 → 45'],
        [4, '40 →→ 50'],
        [6, '40 →→→→ 60']
    ])('draws an arrow for each step up', (toIndex, text) => {
        expect(shown(2, toIndex)).toEqual({ text, falls: false })
    })

    it('draws a fall with down arrows marked as falling', () => {
        expect(shown(4, 2)).toEqual({ text: '50 ↓↓ 40', falls: true })
    })

    it('counts the recorded steps, not the spaces between', () => {
        expect(shown(2, 4, 1).text).toBe('40 → 50')
    })

    it('tells a fall from a rise between spaces of the same price', () => {
        expect(shown(1, 0)).toEqual({ text: '0 ↓ 0', falls: true })
        expect(shown(0, 1)).toEqual({ text: '0 → 0', falls: false })
    })

    it('says the price stays for a move of no steps or no move', () => {
        expect(shown(2, 2).text).toBe('stays at 40')
        const { body } = render(DividendMarketMove, { props: { chart, price: 40 } })
        expect(body).toContain('stays at 40')
    })
})
