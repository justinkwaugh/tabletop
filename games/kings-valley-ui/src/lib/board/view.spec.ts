import { describe, expect, it } from 'vitest'
import { BOARD_STYLES, Layout } from '@tabletop/kings-valley'
import { boardView } from './view.js'

describe('board view', () => {
    it('centres every board across its frame, in every view', () => {
        for (const layout of Object.values(Layout)) {
            for (const style of BOARD_STYLES) {
                for (const flat of [false, true]) {
                    for (const turned of [false, true]) {
                        for (const upright of layout === Layout.Hex ? [false, true] : [false]) {
                            const view = boardView(layout, flat, turned, upright, style)
                            const board = view.top.x + view.top.width / 2
                            const frame = view.frame.x + view.frame.width / 2
                            expect(board).toBeCloseTo(frame, 6)
                        }
                    }
                }
            }
        }
    })
})
