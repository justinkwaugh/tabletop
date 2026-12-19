import { describe, expect, it } from 'vitest'
import { Contract } from '../components/contracts.js'
import { TieBreak } from '../definition/config.js'
import { cutPack } from './cut.js'
import { settleCompleteRow, settleRows, type SlateEntry } from './settlement.js'

// Deals these cards, in order, to the players who cut.
function pack(...cardIds: string[]) {
    const left = [...cardIds]
    return (count: number) => left.splice(0, count)
}

function entries(...rows: [Contract, number[]][]): SlateEntry[] {
    return rows.flatMap(([contract, scores]) =>
        scores.map((written, index) => ({ playerId: `p${index}`, contract, written }))
    )
}

const noDraw = (): string[] => {
    throw new Error('No tie to cut')
}

describe('paying a row as soon as it is complete', () => {
    it('pays a complete row whose scores all differ, without drawing at random', () => {
        const slate = entries([Contract.Roses, [80, 120, 60]])
        for (const tieBreak of Object.values(TieBreak)) {
            expect(settleCompleteRow(Contract.Roses, slate, 3, tieBreak, noDraw)).toEqual({
                row: { contract: Contract.Roses, highId: 'p1', lowId: 'p2' }
            })
        }
    })

    it('waits for a row someone has still to play', () => {
        const slate = entries([Contract.Roses, [80, 120]])
        expect(settleCompleteRow(Contract.Roses, slate, 3, TieBreak.Random, noDraw)).toBeUndefined()
    })

    it('cuts a tie at once when ties are cut for (Pagat)', () => {
        const slate = entries([Contract.Slalom, [90, 90, 40]])
        expect(
            settleCompleteRow(
                Contract.Slalom,
                slate,
                3,
                TieBreak.Random,
                pack('bells-7', 'roses-K')
            )
        ).toEqual({
            row: {
                contract: Contract.Slalom,
                highId: 'p1',
                lowId: 'p2',
                tieBrokenBy: TieBreak.Random
            },
            cut: {
                contract: Contract.Slalom,
                rounds: [
                    [
                        { playerId: 'p0', cardId: 'bells-7' },
                        { playerId: 'p1', cardId: 'roses-K' }
                    ]
                ]
            }
        })
    })

    it('leaves a tied row for the last deal when the other contracts break ties', () => {
        for (const scores of [
            [90, 90, 40],
            [90, 40, 40],
            [50, 50, 50]
        ]) {
            const slate = entries([Contract.Slalom, scores])
            expect(
                settleCompleteRow(Contract.Slalom, slate, 3, TieBreak.OtherContracts, noDraw)
            ).toBeUndefined()
        }
    })
})

describe('cutting cards for a tie', () => {
    const rowOf = (scores: number[], ...cards: string[]) =>
        settleRows(
            [Contract.Slalom],
            entries([Contract.Slalom, scores]),
            TieBreak.Random,
            pack(...cards)
        )[0]

    it('gives a tie for highest to the higher cut, and the potatoes to the third player', () => {
        expect(rowOf([90, 90, 40], 'acorns-A', 'bells-6')?.row).toMatchObject({
            highId: 'p0',
            lowId: 'p2'
        })
    })

    it('gives a tie for lowest to the lower cut, and the sticks to the third player', () => {
        expect(rowOf([120, 40, 40], 'acorns-U', 'bells-O')?.row).toMatchObject({
            highId: 'p0',
            lowId: 'p1'
        })
    })

    it('ranks a three-way tie by the cut: highest sticks, lowest potatoes, the middle nothing', () => {
        expect(rowOf([50, 50, 50], 'roses-9', 'acorns-6', 'shields-A')?.row).toMatchObject({
            highId: 'p2',
            lowId: 'p1'
        })
    })

    it('ranks the cut A K O U 10 9 8 7 6 whatever the suit', () => {
        expect(rowOf([90, 90, 40], 'roses-10', 'acorns-U')?.row).toMatchObject({ highId: 'p1' })
    })

    it('has players who cut the same rank cut again, and records every cut', () => {
        const settled = rowOf(
            [50, 50, 50],
            'roses-K',
            'acorns-K',
            'bells-7',
            'shields-9',
            'bells-A'
        )
        expect(settled?.row).toMatchObject({ highId: 'p1', lowId: 'p2' })
        expect(settled?.cut?.rounds).toEqual([
            [
                { playerId: 'p0', cardId: 'roses-K' },
                { playerId: 'p1', cardId: 'acorns-K' },
                { playerId: 'p2', cardId: 'bells-7' }
            ],
            [
                { playerId: 'p0', cardId: 'shields-9' },
                { playerId: 'p1', cardId: 'bells-A' }
            ]
        ])
    })
})

describe('the pack cut from', () => {
    it('is shuffled only when a card is cut, and afresh when re-cuts run it short', () => {
        let draws = 0
        const draw = cutPack(() => {
            draws += 1
            return 0.5
        })
        expect(draws).toBe(0)
        const first = draw(34)
        expect(draws).toBeGreaterThan(0)
        expect(new Set([...first, ...draw(2)]).size).toBe(36)
        const shuffled = draws
        expect(new Set(draw(3)).size).toBe(3)
        expect(draws).toBeGreaterThan(shuffled)
    })
})

describe('settling tied rows after the last deal', () => {
    it('pays sticks to each row’s highest and potatoes to its lowest', () => {
        const rows = settleRows(
            [Contract.Acorns, Contract.Gustav],
            entries([Contract.Acorns, [80, 120, 60]], [Contract.Gustav, [90, 0, 257]]),
            TieBreak.Random,
            noDraw
        )
        expect(rows.map(({ row }) => row)).toEqual([
            { contract: Contract.Acorns, highId: 'p1', lowId: 'p2' },
            { contract: Contract.Gustav, highId: 'p2', lowId: 'p1' }
        ])
    })

    it('can break a tie by the points of the other contracts', () => {
        const slate = entries([Contract.Obenabe, [70, 70, 70]], [Contract.Undenufe, [100, 120, 90]])
        const [{ row: obenabe } = { row: undefined }] = settleRows(
            [Contract.Obenabe, Contract.Undenufe],
            slate,
            TieBreak.OtherContracts,
            noDraw
        )
        expect(obenabe).toMatchObject({
            highId: 'p1',
            lowId: 'p2',
            tieBrokenBy: TieBreak.OtherContracts
        })
    })

    it('gives a two-way tie for highest to the tied player with more other points', () => {
        const slate = entries([Contract.Slalom, [90, 90, 40]], [Contract.Obenabe, [50, 80, 200]])
        const [{ row: slalom } = { row: undefined }] = settleRows(
            [Contract.Slalom],
            slate,
            TieBreak.OtherContracts,
            noDraw
        )
        expect(slalom).toMatchObject({ highId: 'p1', lowId: 'p2' })
    })

    it('gives a two-way tie for lowest to the tied player with fewer other points', () => {
        const slate = entries([Contract.Slalom, [120, 40, 40]], [Contract.Obenabe, [0, 80, 60]])
        const [{ row: slalom } = { row: undefined }] = settleRows(
            [Contract.Slalom],
            slate,
            TieBreak.OtherContracts,
            noDraw
        )
        expect(slalom).toMatchObject({ highId: 'p0', lowId: 'p2' })
    })

    it('falls back to the cut when the other contracts tie too', () => {
        const slate = entries([Contract.Obenabe, [70, 70, 30]], [Contract.Undenufe, [100, 100, 90]])
        const [{ row: obenabe } = { row: undefined }] = settleRows(
            [Contract.Obenabe],
            slate,
            TieBreak.OtherContracts,
            pack('acorns-7', 'acorns-A')
        )
        expect(obenabe).toMatchObject({ highId: 'p1', lowId: 'p2', tieBrokenBy: TieBreak.Random })
    })
})
