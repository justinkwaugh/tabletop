import { describe, expect, it } from 'vitest'
import { cloudOutline } from './cloudOutline.js'

// The point each drawing command ends at.
function ends(path: string): [number, number][] {
    return path
        .replace(/ Z$/, '')
        .split(/(?=[MCA])/)
        .map((command) => command.trim().split(/\s+/).slice(1).map(Number))
        .filter((numbers) => numbers.length >= 2)
        .map((numbers) => [numbers.at(-2)!, numbers.at(-1)!])
}

describe('cloudOutline', () => {
    it('draws the same cloud for the same card every time', () => {
        expect(cloudOutline(16, 304, 34, 150, 1)).toBe(cloudOutline(16, 304, 34, 150, 1))
        expect(cloudOutline(16, 304, 34, 150, 0)).not.toBe(cloudOutline(16, 304, 34, 150, 1))
    })

    it('keeps every point of the top within the sides, so no billow stands out past them', () => {
        for (const seed of [0, 1, 2, 3]) {
            const path = cloudOutline(16, 304, 34, 150, seed)
            expect(path.startsWith('M 16 37')).toBe(true)
            expect(path.endsWith(' Z')).toBe(true)
            for (const [x, y] of ends(path)) {
                expect(x).toBeGreaterThanOrEqual(16)
                expect(x).toBeLessThanOrEqual(304)
                expect(y).toBeLessThanOrEqual(150)
            }
        }
    })
})
