import { describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import { Edge } from '@tabletop/hex'
import { edgesFacing } from './edgesFacing.js'

describe('edgesFacing', () => {
    it("pipes each side's own edges on the board seen across", () => {
        expect(edgesFacing(Color.Red, false)).toEqual([Edge.Top, Edge.Bottom])
        expect(edgesFacing(Color.Blue, false)).toEqual([Edge.Left, Edge.Right])
    })

    it('upright, pipes the card edges lying the way each side runs', () => {
        expect(edgesFacing(Color.Red, true)).toEqual([Edge.Left, Edge.Right])
        expect(edgesFacing(Color.Blue, true)).toEqual([Edge.Top, Edge.Bottom])
    })
})
