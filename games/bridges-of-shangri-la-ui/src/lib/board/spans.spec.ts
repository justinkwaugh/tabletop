import { describe, expect, it } from 'vitest'
import { BRIDGES } from '@tabletop/bridges-of-shangri-la'
import { BridgeImages } from '$lib/art/bridges.js'
import { spanBetween } from './geometry.js'
import { spanKey, Spans } from './spans.js'

describe('spans', () => {
    it('are the bridges of the board, each with its picture', () => {
        expect(Spans.map(({ villages }) => villages)).toEqual(BRIDGES)
        expect(Object.keys(BridgeImages)).toEqual(Spans.map(({ villages }) => spanKey(villages)))
    })

    it('are found from either end', () => {
        for (const span of Spans) {
            const [a, b] = span.villages
            expect(spanBetween(a, b)).toBe(span)
            expect(spanBetween(b, a)).toBe(span)
        }
    })
})
