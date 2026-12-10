import { describe, expect, it } from 'vitest'
import { Contract, Style, type SlateCell } from '@tabletop/coiffeur-jass'
import { rowAward, scoreSheet } from './scoreSheet.js'

function cell(contract: Contract, written: number): SlateCell {
    return { contract, declaration: { style: Style.Obenabe }, written }
}

const players = [
    { playerId: 'p0', slate: [cell(Contract.Obenabe, 90)], sticks: 2, potatoes: 0 },
    { playerId: 'p1', slate: [cell(Contract.Obenabe, 60)], sticks: 0, potatoes: 3 },
    { playerId: 'p2', slate: [], sticks: 1, potatoes: 0 }
]

describe('the score sheet', () => {
    it('lays out each contract’s row with the cells written so far', () => {
        const sheet = scoreSheet([Contract.Obenabe, Contract.Gustav], players, [])
        expect(sheet.rows.map((row) => [row.contract, row.value, row.tied])).toEqual([
            [Contract.Obenabe, 2, false],
            [Contract.Gustav, 3, false]
        ])
        expect(sheet.rows[0]?.cells.p0?.written).toBe(90)
        expect(sheet.rows[0]?.cells.p2).toBeUndefined()
        expect(sheet.match.p1).toEqual({ sticks: 0, potatoes: 3 })
        expect(sheet.totals.p0).toEqual({ sticks: 2, potatoes: 0 })
    })

    it('takes the paid rows out of the Match row', () => {
        const settled = { contract: Contract.Obenabe, value: 2, highId: 'p0', lowId: 'p1' }
        const sheet = scoreSheet([Contract.Obenabe], players, [settled])
        expect(sheet.rows[0]?.settlement).toEqual(settled)
        expect(sheet.match).toEqual({
            p0: { sticks: 0, potatoes: 0 },
            p1: { sticks: 0, potatoes: 1 },
            p2: { sticks: 1, potatoes: 0 }
        })
        expect(['p0', 'p1', 'p2'].map((playerId) => rowAward(settled, playerId))).toEqual([
            2, -2, 0
        ])
    })

    it('marks a complete row that has not paid as tied', () => {
        const tied = players.map((player) => ({
            ...player,
            slate: [cell(Contract.Obenabe, 70)]
        }))
        const sheet = scoreSheet([Contract.Obenabe], tied, [])
        expect(sheet.rows[0]?.tied).toBe(true)
    })
})
