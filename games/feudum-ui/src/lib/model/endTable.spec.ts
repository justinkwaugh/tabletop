import { describe, expect, it } from 'vitest'
import { EndColumns, dawnEndTable, endTableSize, runEndTable, wholeEndTable } from './endTable.js'
import type { EndRunMoment } from './endRun.svelte.js'
import type { GameEndView } from './gameEnd.js'

const none = { vp: 0 }
const View: GameEndView = {
    winners: ['bram'],
    rows: [
        {
            playerId: 'bram',
            beforeDawn: 30,
            fifthDawn: 6,
            voyage: { label: 'Section 3 · space 5', vp: 13 },
            largeEmpire: none,
            shillings: { label: '7s', vp: 2 },
            charters: [{ writId: 'writ.charter.sulfur-barrel', vp: 5 }],
            score: 56,
            winner: true,
            place: 1
        },
        {
            playerId: 'ana',
            beforeDawn: 40,
            fifthDawn: -2,
            voyage: none,
            largeEmpire: none,
            shillings: { label: '4s', vp: 1 },
            charters: [],
            score: 39,
            winner: false,
            place: 2
        }
    ]
}
const Turns = ['ana', 'bram']
const columns = EndColumns.map(({ id }) => id)
type Table = ReturnType<typeof wholeEndTable>
const shown = ({ rows }: Table) =>
    rows.map(({ playerId, cells, total }) => [
        playerId,
        ...columns.map((id) => cells[id].shown),
        total.shown
    ])

const moment = (over: Partial<EndRunMoment>): EndRunMoment => ({
    now: 'voyage',
    paid: [],
    scores: { ana: 38, bram: 36 },
    leading: ['ana'],
    told: false,
    ...over
})

describe('R-6.2 Contract, Game end: the end table while its scores are counted', () => {
    it('R-6.1 the last dawn: what each had, then sun V alone, and the rest to come', () => {
        const before = { ana: 40, bram: 30 }
        const row = (playerId: string, points: readonly (number | undefined)[], total: number) => ({
            playerId,
            points,
            total
        })
        const opens = dawnEndTable(before, {
            epoch: 5,
            rows: [
                row('ana', [undefined, undefined, undefined, undefined], 0),
                row('bram', [undefined, undefined, undefined, undefined], 0)
            ]
        })
        expect(opens.now).toBe('before-dawn')
        expect(opens.toCome).toEqual(columns.slice(1))
        expect(shown(opens)).toEqual([
            ['ana', '40', '', '', '', '', '', '40'],
            ['bram', '30', '', '', '', '', '', '30']
        ])
        const counts = dawnEndTable(before, {
            epoch: 5,
            rows: [row('ana', [-2, 0, undefined, undefined], -2), row('bram', [5, 0, 1, 0], 6)],
            now: 'regions'
        })
        expect(counts.now).toBe('dawn')
        expect(counts.toCome).toEqual(columns.slice(2))
        expect(shown(counts)).toEqual([
            ['ana', '40', '−2', '', '', '', '', '38'],
            ['bram', '30', '+6', '', '', '', '', '36']
        ])
        expect(counts.rows[0].cells.dawn.look).toBe('lost')
        expect(counts.rows.every(({ standing }) => standing === undefined)).toBe(true)
    })

    it('a stage’s column is empty till its sums land; the rows keep the turn order, with no places', () => {
        const waits = runEndTable(View, Turns, moment({}))
        expect(waits).toMatchObject({ now: 'voyage', toCome: ['empire', 'shillings', 'charters'] })
        expect(shown(waits)).toEqual([
            ['ana', '40', '−2', '', '', '', '', '38'],
            ['bram', '30', '+6', '', '', '', '', '36']
        ])
        expect(waits.rows.every(({ standing }) => standing === undefined)).toBe(true)
        const landed = runEndTable(
            View,
            Turns,
            moment({ now: 'shillings', paid: ['voyage', 'empire'], scores: { ana: 38, bram: 49 } })
        )
        expect(shown(landed)).toEqual([
            ['ana', '40', '−2', '·', '·', '', '', '38'],
            ['bram', '30', '+6', '+13', '·', '', '', '49']
        ])
    })

    it('R-6.3 the barrels’ column comes with their stage', () => {
        const tied: GameEndView = {
            ...View,
            tieBreak: { broken: true, shared: false, seats: [] },
            rows: View.rows.map((row, index) => ({ ...row, barrel: 2 - index }))
        }
        const paid = ['voyage', 'empire', 'shillings', 'charters'] as const
        expect(runEndTable(tied, Turns, moment({ now: 'charters' })).tie).toBeUndefined()
        const counted = runEndTable(tied, Turns, moment({ now: 'tie', paid }))
        expect(counted.tie).toBe('Tie broken by barrel sulfur')
        expect(counted.now).toBeUndefined()
        expect(counted.rows.map(({ barrel }) => barrel)).toEqual([1, 2])
        expect(counted.rows.map(({ fullest }) => fullest)).toEqual([false, true])
        expect(wholeEndTable(tied).tie).toBe('Tie broken by barrel sulfur')
    })

    it('R-6.3 the finished table has the places’ order, with nothing tinted or to come', () => {
        const whole = wholeEndTable(View)
        expect(whole.now).toBeUndefined()
        expect(whole.toCome).toEqual([])
        expect(shown(whole)).toEqual([
            ['bram', '30', '+6', '+13', '·', '+2', '+5', '56'],
            ['ana', '40', '−2', '·', '·', '+1', '·', '39']
        ])
        expect(whole.rows.map(({ standing }) => standing)).toEqual([
            { place: 1, won: true },
            { place: 2, won: false }
        ])
    })
})

describe('Contract, Desk layout: the end table where a desk’s size has not the room', () => {
    it('a tablet held upright has the phone’s type and gaps, so a short name stands whole', () => {
        for (const tied of [true, false]) {
            const slim = endTableSize({ width: 425, rows: 3, tied })
            const phone = endTableSize({ width: 425, rows: 3, tied, hold: 'upright' })
            expect(slim).toMatchObject({
                type: phone.type,
                column: phone.column,
                gaps: phone.gaps,
                atHead: true
            })
            expect(slim.seat?.least).toBe(phone.seat?.least)
        }
    })

    it('a wider one keeps the desk’s', () => {
        expect(endTableSize({ width: 681, rows: 3, tied: true })).toMatchObject({
            type: 16,
            column: 62
        })
    })
})
