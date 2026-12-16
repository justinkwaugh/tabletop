import { describe, expect, it } from 'vitest'
import { coverFromTop } from './geometry.js'

describe('art sized to cover a frame', () => {
    it('fills the width of a frame wider than the art and hangs below it', () => {
        expect(coverFromTop({ width: 120, height: 30 }, { width: 3, height: 2 })).toEqual({
            x: 0,
            y: 0,
            width: 120,
            height: 80
        })
    })

    it('fills the height of a frame taller than the art, centered across it', () => {
        expect(coverFromTop({ width: 30, height: 60 }, { width: 2, height: 1 })).toEqual({
            x: -45,
            y: 0,
            width: 120,
            height: 60
        })
    })
})
