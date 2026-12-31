import { describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import { recentTone } from './recentTone.js'

describe("a recent mark's tone", () => {
    it('is light on the cloth and deep on a card', () => {
        expect(recentTone(Color.Red)).toEqual({ line: '#ff5446' })
        expect(recentTone(Color.Red, true)).toEqual({ line: '#c0150f' })
        expect(recentTone('vermilion', true).line).not.toBe(recentTone('vermilion').line)
    })

    it('stays bright on a card for either yellow, edged in black', () => {
        for (const yellow of [Color.Yellow, 'lemon'] as const) {
            const { line, edge } = recentTone(yellow, true)
            expect(line).toBe(recentTone(yellow).line)
            expect(edge).toContain('0 0 0')
        }
    })
})
