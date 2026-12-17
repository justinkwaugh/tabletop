import { afterEach, describe, expect, it } from 'vitest'
import * as layout from './boardLayout.js'

const {
    BOX,
    DIE,
    NARROW_STRIP,
    ROW_HEIGHT,
    WIDE_STRIP,
    existingOrderBox,
    stripLayout,
    useStripLayout
} = layout

// A phone draws the strip 41 px tall.
const PHONE_STRIP_PX = 41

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

    it('shows the whole strip, one row tall, every die on the middle line of its row', () => {
        expect(WIDE_STRIP.height).toBe(ROW_HEIGHT)
        expect(WIDE_STRIP.baseDie).toBe(DIE)
        for (const count of [1, 3, 5]) {
            for (const slot of SLOTS.slice(0, count)) {
                expect(WIDE_STRIP.line(slot, count)).toBe(0)
            }
        }
    })
})

describe('the narrow strip', () => {
    it('gives each order a standard place, three to a line, left to right, before the Customer Base', () => {
        useStripLayout(NARROW_STRIP)
        expect(existingOrderBox(0)).toBeGreaterThanOrEqual(0)
        for (const slot of [1, 2]) {
            expect(existingOrderBox(slot)).toBeGreaterThanOrEqual(existingOrderBox(slot - 1) + BOX)
        }
        expect(existingOrderBox(3)).toBe(existingOrderBox(0))
        expect(existingOrderBox(4)).toBe(existingOrderBox(1))
        expect(existingOrderBox(2) + BOX).toBeLessThan(layout.FLOW_X)
        expect(layout.FLOW_X).toBeLessThan(layout.CUSTOMER_BASE_X)
        const baseCentre = layout.CUSTOMER_BASE_X + BOX / 2
        expect(baseCentre + NARROW_STRIP.baseDie / 2).toBeLessThanOrEqual(layout.STRIP_WIDTH)
    })

    it('keeps one centred line for up to three orders and starts a second line for a fourth and fifth', () => {
        for (const count of [1, 2, 3]) {
            for (const slot of SLOTS.slice(0, count)) {
                expect(NARROW_STRIP.line(slot, count)).toBe(0)
            }
        }
        for (const count of [4, 5]) {
            const first = NARROW_STRIP.line(0, count)
            const second = NARROW_STRIP.line(3, count)
            expect([1, 2].map((slot) => NARROW_STRIP.line(slot, count))).toEqual([first, first])
            expect(NARROW_STRIP.line(count - 1, count)).toBe(second)
            expect(first).toBe(-second)
            expect(second - first).toBeGreaterThanOrEqual(DIE)
            expect(second + DIE / 2).toBeLessThanOrEqual(NARROW_STRIP.height / 2)
        }
    })

    it('draws an order die 18 px and the Customer Base pile 20 px on a phone', () => {
        const scale = PHONE_STRIP_PX / NARROW_STRIP.height
        expect(DIE * scale).toBeCloseTo(18, 0)
        expect(NARROW_STRIP.baseDie * scale).toBeCloseTo(20, 0)
    })

    it('keeps the Initial Orders die where it becomes the first Existing Orders die', () => {
        useStripLayout(NARROW_STRIP)
        expect(layout.INITIAL_X).toBe(existingOrderBox(0))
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
