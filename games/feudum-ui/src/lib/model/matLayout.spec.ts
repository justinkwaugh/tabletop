import { describe, expect, it } from 'vitest'
import {
    aloneTabs,
    MatTarget,
    openRow,
    raisedOverDesk,
    RaisedSizes,
    tabbedRow
} from './matLayout.js'

const across = (count: number, { width, gap }: { width: number; gap: number }) =>
    width * count + gap * (count - 1)

describe('Contract, Writs in the hand: a raised writ held sideways', () => {
    it('has a tab each side where the column has room beside the zoom row, and both right of it elsewhere', () => {
        const zoomRow = 112
        // 812, 740 and 667 px phones' columns.
        expect(aloneTabs(468, zoomRow)).toBe('sides')
        expect(aloneTabs(396, zoomRow)).toBe('column')
        expect(aloneTabs(323, zoomRow)).toBe('column')
    })
})

describe('Contract, Writs in the hand: a raised writ on a desk', () => {
    const gives = [{ costs: [] }]
    const turnsIn = [{ costs: [] }, { costs: [{ kind: 'good', good: 'wood', count: 1 }] }] as const

    it('keeps its size in a narrow view, its tabs in two lines where they turn goods in', () => {
        expect(raisedOverDesk({ width: 466, height: 584 }, turnsIn)).toBe(RaisedSizes.desk)
        expect(raisedOverDesk({ width: 465, height: 584 }, turnsIn)).toBe(RaisedSizes.slim)
        expect(raisedOverDesk({ width: 396, height: 584 }, turnsIn)).toBe(RaisedSizes.slim)
        expect(raisedOverDesk({ width: 418, height: 584 }, gives)).toBe(RaisedSizes.desk)
        expect(raisedOverDesk({ width: 417, height: 584 }, gives)).toBe(RaisedSizes.slim)
    })

    it('takes the smaller size in a view too narrow for that, or too short', () => {
        expect(raisedOverDesk({ width: 395, height: 584 }, turnsIn)).toBe(RaisedSizes.phone)
        expect(raisedOverDesk({ width: 680, height: 300 }, turnsIn)).toBe(RaisedSizes.phone)
    })
})

describe('Contract, Writs in the hand: a phone’s opened row', () => {
    it('stands every writ and its fold in the row, each a finger’s press', () => {
        for (const room of [306, 314, 330, 374]) {
            for (const count of [2, 4, 5, 6]) {
                const row = openRow(count, room, 'upright')
                expect(row.width).toBeGreaterThanOrEqual(MatTarget)
                expect(row.gap).toBeGreaterThan(0)
                expect(across(count, row)).toBeLessThanOrEqual(room)
            }
        }
    })

    it('stands them nearer before it draws one smaller than a press', () => {
        const row = openRow(7, 330, 'upright')
        expect(row.width).toBe(MatTarget)
        expect(row.gap).toBeCloseTo((330 - 7 * MatTarget) / 6)
    })

    it('draws few of them no larger than the place holds', () => {
        expect(openRow(2, 330, 'upright').width).toBe(80)
        expect(openRow(2, 460, 'sideways').width).toBe(MatTarget)
    })
})

describe('Contract, At-will actions: writs in the hand’s place, each with its discard tab', () => {
    it('stands four at their full size, the tab under each, or beside it held sideways', () => {
        expect(tabbedRow(4, 1000, 'desk')).toEqual({
            width: 74,
            gap: 16,
            tabWidth: 60,
            tab: 'under'
        })
        const upright = tabbedRow(4, 360, 'upright')
        expect(upright).toMatchObject({ width: 80, gap: 8, tab: 'under' })
        // A 375 px phone's column: four a little smaller, clear of the zoom row.
        expect(tabbedRow(4, 312, 'upright')).toMatchObject({ width: 72, gap: 8 })
        expect(tabbedRow(3, 312, 'upright')).toMatchObject({ width: 80, gap: 8 })
        expect(tabbedRow(4, 452, 'sideways')).toEqual({
            width: 54,
            gap: 8,
            tabWidth: MatTarget,
            tab: 'beside'
        })
    })

    it('keeps every tab a finger’s press, inside the row, however many or narrow', () => {
        for (const room of [359, 374, 452, 307, 220]) {
            for (const count of [1, 3, 4, 5, 6]) {
                for (const hold of ['desk', 'upright', 'sideways'] as const) {
                    const { width, gap, tabWidth, tab } = tabbedRow(count, room, hold)
                    const one = tab === 'beside' ? width + 3 + tabWidth : Math.max(width, tabWidth)
                    expect(tabWidth).toBeGreaterThanOrEqual(MatTarget)
                    expect(tabWidth).toBeLessThanOrEqual(Math.max(width, MatTarget))
                    if (count * MatTarget <= room) {
                        expect(one * count + gap * (count - 1)).toBeLessThanOrEqual(room)
                    }
                }
            }
        }
    })

    it('lays a tab over its writ’s foot only where a sideways row has no room beside', () => {
        expect(tabbedRow(4, 307, 'sideways')).toMatchObject({ width: 54, tab: 'over' })
        expect(tabbedRow(5, 452, 'sideways')).toMatchObject({ width: 54, tab: 'over' })
    })
})
