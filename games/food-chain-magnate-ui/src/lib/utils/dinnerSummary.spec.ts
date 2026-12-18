import { noGoods, type DinnerReport, type Sale } from '@tabletop/food-chain-magnate'
import { describe, expect, it } from 'vitest'
import { coffeeByChain, dinnerQuiet, dinnerSummary } from './dinnerSummary.js'

function sale(house: number, playerId: string | undefined, income = 0): Sale {
    return {
        house,
        demand: noGoods(),
        garden: false,
        park: false,
        offers: [],
        served: noGoods(),
        bonus: noGoods(),
        fries: 0,
        income,
        coffees: [],
        coffeePassedUp: [],
        ...(playerId ? { playerId } : {})
    }
}

function report(change: Partial<DinnerReport> = {}): DinnerReport {
    return {
        sales: [],
        earnings: [
            { playerId: 'flo', sales: 0, coffee: 0, tips: 0, cfoBonus: 0 },
            { playerId: 'mel', sales: 0, coffee: 0, tips: 0, cfoBonus: 0 }
        ],
        bankBroke: 0,
        cfosLetGo: [],
        bankrupt: [],
        milestones: [],
        gameOver: false,
        ...change
    }
}

describe('dinnerSummary', () => {
    const served = report({
        sales: [sale(3, 'flo', 20), sale(7, undefined), sale(9, 'flo', 10)],
        earnings: [
            { playerId: 'flo', sales: 30, coffee: 0, tips: 3, cfoBonus: 17 },
            { playerId: 'mel', sales: 0, coffee: 0, tips: 0, cfoBonus: 0 }
        ]
    })

    it('puts the reader first and lists the houses each chain served', () => {
        const summary = dinnerSummary(served, 'mel')
        expect(summary.chains.map((chain) => chain.playerId)).toEqual(['mel', 'flo'])
        expect(summary.chains[1].houses).toEqual([3, 9])
        expect(summary.chains[0].houses).toEqual([])
    })

    it('adds sales, tips and the CFO into one total and keeps the parts that count', () => {
        const [flo, mel] = dinnerSummary(served, 'flo').chains
        expect(flo.total).toBe(50)
        expect(flo.parts.map((part) => part.label)).toEqual(['sales', 'tips', 'CFO'])
        expect(mel).toMatchObject({ total: 0, parts: [] })
    })

    it('names the houses nobody served', () => {
        expect(dinnerSummary(served).unserved).toEqual([7])
    })
})

describe('dinnerQuiet', () => {
    it('is quiet when no house wanted anything and no money moved', () => {
        expect(dinnerQuiet(report())).toBe(true)
    })

    it('is not quiet when a house went unserved, tips came in or the bank broke', () => {
        expect(dinnerQuiet(report({ sales: [sale(7, undefined)] }))).toBe(false)
        expect(
            dinnerQuiet(
                report({
                    earnings: [{ playerId: 'flo', sales: 0, coffee: 0, tips: 3, cfoBonus: 0 }]
                })
            )
        ).toBe(false)
        expect(dinnerQuiet(report({ bankBroke: 1 }))).toBe(false)
    })
})

describe('the coffee a house bought on its way', () => {
    it('is counted for each chain, in the order the house first stopped at one', () => {
        const cup = (playerId: string, place: number, income: number) => ({
            playerId,
            placeId: `${playerId}/coffee/${place}`,
            cells: [{ x: place, y: 0 }],
            fries: 0,
            income
        })

        expect(coffeeByChain([cup('flo', 1, 10), cup('mel', 1, 15), cup('flo', 2, 10)])).toEqual([
            { playerId: 'flo', cups: 2, income: 20 },
            { playerId: 'mel', cups: 1, income: 15 }
        ])
    })
})
