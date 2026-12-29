import { describe, expect, it } from 'vitest'
import { closeLookPlace } from './closeLookPlace.js'

const LONG = 240 / 140
const box = (left: number, top: number, width: number, height: number) => ({
    left,
    top,
    right: left + width,
    bottom: top + height
})

describe('a card read closely', () => {
    it('stands beside the panel, level with the card, where there is room', () => {
        const screen = { width: 1280, height: 860 }
        const card = box(700, 400, 66, 112)
        const place = closeLookPlace(card, box(600, 180, 480, 520), screen, LONG)
        expect(place).toMatchObject({ x: 360, width: 230 })
        expect(place.y + place.height / 2).toBeCloseTo(456)
    })

    it('keeps to the screen by a card near its foot', () => {
        const screen = { width: 1280, height: 640 }
        const card = box(700, 600, 66, 40)
        const { y, height } = closeLookPlace(card, box(600, 180, 480, 460), screen, LONG)
        expect(y + height).toBeCloseTo(630)
    })

    it.each([
        ['a phone', { width: 390, height: 664 }],
        ['a short phone', { width: 375, height: 548 }]
    ])('leaves the card itself in view on %s, twice as large or more', (_, screen) => {
        const panel = box(20, 100, screen.width - 40, screen.height - 200)
        for (const [left, top] of [
            [30, 130],
            [160, 260],
            [screen.width - 90, screen.height - 210]
        ] as const) {
            const card = box(left, top, 56, 95)
            const { x, y, width, height } = closeLookPlace(card, panel, screen, LONG)
            const clear =
                x >= card.right || x + width <= card.left || y >= card.bottom || y + height <= top
            expect(clear).toBe(true)
            expect(width).toBeGreaterThan(112)
            expect(x).toBeGreaterThanOrEqual(10)
            expect(y).toBeGreaterThanOrEqual(10)
            expect(x + width).toBeLessThanOrEqual(screen.width - 10)
            expect(y + height).toBeLessThanOrEqual(screen.height - 10)
        }
    })
})
