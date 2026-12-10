import { describe, expect, it } from 'vitest'
import { Contract } from '../components/contracts.js'
import { TieBreak } from '../definition/config.js'
import { settleClearRow, settleRows, type SlateEntry } from './settlement.js'

function sequence(...values: number[]) {
    let index = 0
    return () => values[index++ % values.length] ?? 0
}

function entries(...rows: [Contract, number[]][]): SlateEntry[] {
    return rows.flatMap(([contract, scores]) =>
        scores.map((written, index) => ({ playerId: `p${index}`, contract, written }))
    )
}

describe('paying a row as soon as it is complete', () => {
    it('pays a complete row whose scores all differ', () => {
        const slate = entries([Contract.Roses, [80, 120, 60]])
        expect(settleClearRow(Contract.Roses, slate, 3)).toEqual({
            contract: Contract.Roses,
            value: 1,
            highId: 'p1',
            lowId: 'p2'
        })
    })

    it('waits for a row someone has still to play', () => {
        const slate = entries([Contract.Roses, [80, 120]])
        expect(settleClearRow(Contract.Roses, slate, 3)).toBeUndefined()
    })

    it('leaves a tied row for the last deal, whether the tie is for highest or lowest', () => {
        for (const scores of [
            [90, 90, 40],
            [90, 40, 40],
            [50, 50, 50]
        ]) {
            const slate = entries([Contract.Slalom, scores])
            expect(settleClearRow(Contract.Slalom, slate, 3)).toBeUndefined()
        }
    })
})

describe('settling tied rows after the last deal', () => {
    it('pays each row’s value in sticks to the highest and potatoes to the lowest', () => {
        const rows = settleRows(
            [Contract.Acorns, Contract.Gustav],
            entries([Contract.Acorns, [80, 120, 60]], [Contract.Gustav, [90, 0, 257]]),
            TieBreak.Random,
            sequence(0.5)
        )
        expect(rows).toEqual([
            { contract: Contract.Acorns, value: 1, highId: 'p1', lowId: 'p2' },
            { contract: Contract.Gustav, value: 3, highId: 'p2', lowId: 'p1' }
        ])
    })

    it('cuts for a tie at random', () => {
        const slate = entries([Contract.Slalom, [90, 90, 40]])
        const [first] = settleRows(
            [Contract.Slalom],
            slate,
            TieBreak.Random,
            sequence(0.1, 0.9, 0.5)
        )
        expect(first).toMatchObject({ highId: 'p1', lowId: 'p2', tieBrokenBy: TieBreak.Random })
        const [second] = settleRows(
            [Contract.Slalom],
            slate,
            TieBreak.Random,
            sequence(0.9, 0.1, 0.5)
        )
        expect(second).toMatchObject({ highId: 'p0', lowId: 'p2', tieBrokenBy: TieBreak.Random })
    })

    it('can break a tie by the points of the other contracts', () => {
        const slate = entries([Contract.Obenabe, [70, 70, 70]], [Contract.Undenufe, [100, 120, 90]])
        const [obenabe] = settleRows(
            [Contract.Obenabe, Contract.Undenufe],
            slate,
            TieBreak.OtherContracts,
            sequence(0.5)
        )
        expect(obenabe).toMatchObject({
            highId: 'p1',
            lowId: 'p2',
            tieBrokenBy: TieBreak.OtherContracts
        })
    })

    it('gives a two-way tie for highest to the tied player with more other points', () => {
        const slate = entries([Contract.Slalom, [90, 90, 40]], [Contract.Obenabe, [50, 80, 200]])
        const [slalom] = settleRows(
            [Contract.Slalom],
            slate,
            TieBreak.OtherContracts,
            sequence(0.5)
        )
        expect(slalom).toMatchObject({ highId: 'p1', lowId: 'p2' })
    })

    it('gives a two-way tie for lowest to the tied player with fewer other points', () => {
        const slate = entries([Contract.Slalom, [120, 40, 40]], [Contract.Obenabe, [0, 80, 60]])
        const [slalom] = settleRows(
            [Contract.Slalom],
            slate,
            TieBreak.OtherContracts,
            sequence(0.5)
        )
        expect(slalom).toMatchObject({ highId: 'p0', lowId: 'p2' })
    })

    it('falls back to the cut when the other contracts tie too', () => {
        const slate = entries([Contract.Obenabe, [70, 70, 30]], [Contract.Undenufe, [100, 100, 90]])
        const [obenabe] = settleRows(
            [Contract.Obenabe],
            slate,
            TieBreak.OtherContracts,
            sequence(0.2, 0.8, 0.5)
        )
        expect(obenabe).toMatchObject({ highId: 'p1', lowId: 'p2', tieBrokenBy: TieBreak.Random })
    })
})
