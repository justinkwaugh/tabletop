import { describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import { CellShape } from '@tabletop/kings-valley'
import { headingsOf, KNOCK_TIPS, tippedLook, tipSheetOf } from './looks.js'
import { LOOK_SHEETS } from './pieceLooks.js'

describe('looks', () => {
    it('has each king tipped every way a knock tips him, at every heading, on its sheet of tips', () => {
        for (const shape of [CellShape.Square, CellShape.Hex]) {
            const looks = LOOK_SHEETS[tipSheetOf(shape)].looks
            for (const side of [Color.White, Color.Black] as const) {
                for (const heading of headingsOf(shape)) {
                    for (const tip of KNOCK_TIPS) {
                        expect(looks[tippedLook(side, heading, tip)]).toBeDefined()
                    }
                }
            }
        }
    })
})
