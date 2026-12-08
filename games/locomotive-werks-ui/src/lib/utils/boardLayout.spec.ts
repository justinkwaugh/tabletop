import { afterEach, describe, expect, it } from 'vitest'
import * as layout from './boardLayout.js'

const { BOX, NARROW_STRIP, WIDE_STRIP, existingOrderBox, stripLayout, useStripLayout } = layout

const SLOTS = [0, 1, 2, 3, 4]

afterEach(() => useStripLayout(WIDE_STRIP))

describe('the wide strip', () => {
    it('reads Initial Orders, the Existing Orders left to right, then the Customer Base', () => {
        expect(layout.INITIAL_X + BOX).toBeLessThan(existingOrderBox(0))
        for (const slot of SLOTS.slice(1)) {
            expect(existingOrderBox(slot)).toBeGreaterThanOrEqual(existingOrderBox(slot - 1) + BOX)
        }
        expect(existingOrderBox(4) + BOX).toBeLessThan(layout.FLOW_X)
        expect(layout.FLOW_X).toBeLessThan(layout.CUSTOMER_BASE_X)
        expect(layout.CUSTOMER_BASE_X + BOX).toBeLessThanOrEqual(layout.STRIP_WIDTH)
    })

    it('shows the whole strip in every row', () => {
        expect(WIDE_STRIP.window(1)).toEqual({ left: 0, width: WIDE_STRIP.width })
        expect(WIDE_STRIP.window(5)).toEqual({ left: 0, width: WIDE_STRIP.width })
    })
})

describe('the narrow strip', () => {
    it('packs the Existing Orders against the Customer Base, the first one beside it', () => {
        useStripLayout(NARROW_STRIP)
        expect(existingOrderBox(0) + BOX).toBeLessThan(layout.FLOW_X)
        expect(layout.FLOW_X).toBeLessThan(layout.CUSTOMER_BASE_X)
        for (const slot of SLOTS.slice(1)) {
            expect(existingOrderBox(slot) + BOX).toBeLessThanOrEqual(existingOrderBox(slot - 1))
        }
        expect(existingOrderBox(4)).toBeGreaterThan(0)
        expect(layout.CUSTOMER_BASE_X + BOX).toBeLessThanOrEqual(layout.STRIP_WIDTH)
    })

    it('keeps the Initial Orders die where it becomes the first Existing Orders die', () => {
        useStripLayout(NARROW_STRIP)
        expect(layout.INITIAL_X).toBe(existingOrderBox(0))
    })

    it('shows a row only as far left as its last die, and at least one box', () => {
        useStripLayout(NARROW_STRIP)
        const end = layout.CUSTOMER_BASE_X + BOX
        expect(NARROW_STRIP.window(0)).toEqual(NARROW_STRIP.window(1))
        for (const shown of [1, 2, 3, 4, 5]) {
            const { left, width } = NARROW_STRIP.window(shown)
            expect(left).toBeLessThan(existingOrderBox(shown - 1))
            expect(left + width).toBeGreaterThanOrEqual(end)
            expect(left + width).toBeLessThanOrEqual(layout.STRIP_WIDTH)
            if (shown < 5) {
                expect(left).toBeGreaterThanOrEqual(existingOrderBox(shown) + BOX)
            }
        }
        expect(NARROW_STRIP.window(5).left).toBe(0)
    })
})

describe('switching strips', () => {
    it('moves every place the dice animators read, and back', () => {
        const wide = [layout.INITIAL_X, layout.FLOW_X, layout.CUSTOMER_BASE_X, layout.STRIP_WIDTH]
        useStripLayout(NARROW_STRIP)
        expect([
            layout.INITIAL_X,
            layout.FLOW_X,
            layout.CUSTOMER_BASE_X,
            layout.STRIP_WIDTH,
            existingOrderBox(2)
        ]).toEqual([
            NARROW_STRIP.initialX,
            NARROW_STRIP.flowX,
            NARROW_STRIP.customerBaseX,
            NARROW_STRIP.width,
            NARROW_STRIP.box(2)
        ])
        useStripLayout(WIDE_STRIP)
        expect([
            layout.INITIAL_X,
            layout.FLOW_X,
            layout.CUSTOMER_BASE_X,
            layout.STRIP_WIDTH
        ]).toEqual(wide)
        expect(existingOrderBox(2)).toBe(WIDE_STRIP.box(2))
    })

    it('takes the narrow strip on a phone and the wide one otherwise', () => {
        expect(stripLayout(true)).toBe(NARROW_STRIP)
        expect(stripLayout(false)).toBe(WIDE_STRIP)
    })
})
