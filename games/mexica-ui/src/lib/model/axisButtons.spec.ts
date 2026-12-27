import { describe, expect, it } from 'vitest'
import { Axis } from '@tabletop/mexica'
import { boardView } from '$lib/board/view.js'
import { axisButtons } from './axisButtons.js'

const BOTH = [Axis.NorthSouth, Axis.EastWest]

describe('axisButtons', () => {
    it('labels the axes as the board has them when it is not turned sideways', () => {
        for (const turns of [0, 2] as const) {
            expect(axisButtons(BOTH, boardView(false, turns))).toEqual([
                { axis: Axis.NorthSouth, label: '↕' },
                { axis: Axis.EastWest, label: '↔' }
            ])
        }
    })

    it('swaps the labels on a quarter turn, keeping ↕ first', () => {
        for (const turns of [1, 3] as const) {
            expect(axisButtons(BOTH, boardView(true, turns))).toEqual([
                { axis: Axis.EastWest, label: '↕' },
                { axis: Axis.NorthSouth, label: '↔' }
            ])
        }
    })
})
