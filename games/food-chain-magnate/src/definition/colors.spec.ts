import { describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import { chainColorsFor } from './colors.js'

describe('chain colors', () => {
    it('keep the expansion chain for a sixth player', () => {
        for (const players of [2, 3, 4, 5]) {
            expect(chainColorsFor(players)).not.toContain(Color.Black)
            expect(chainColorsFor(players)).toHaveLength(5)
        }
        expect(chainColorsFor(6)).toContain(Color.Black)
        expect(chainColorsFor(6)).toHaveLength(6)
    })
})
