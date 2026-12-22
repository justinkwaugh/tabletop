import { describe, expect, it } from 'vitest'
import { MarketColor } from '@tabletop/marracash'
import { stallFabricId, StallFabrics } from './stallFabrics.js'

const Colors = Object.values(MarketColor)

describe('stall fabrics', () => {
    it('weaves every market colour in a pattern of its own', () => {
        const weaves = Colors.map((color) =>
            StallFabrics[color].marks.map((mark) => mark.path).join(' ')
        )
        expect(new Set(weaves).size).toBe(Colors.length)
    })

    it('names each colour and direction separately', () => {
        const ids = Colors.flatMap((color) => [
            stallFabricId(color, false),
            stallFabricId(color, true)
        ])
        expect(new Set(ids).size).toBe(ids.length)
    })
})
