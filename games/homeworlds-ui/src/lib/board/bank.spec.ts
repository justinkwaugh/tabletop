import { describe, expect, it } from 'vitest'
import type { Point } from '@tabletop/common'
import { PyramidColor, PyramidSize } from '@tabletop/homeworlds'
import { badgeSpot, towerOutline } from './bank.js'
import type { TowerPlacement } from './layout.js'
import { TOP_DOWN_VIEW, onTable, TILTED_VIEW } from './view.js'

function inside(point: Point, polygon: readonly Point[]): boolean {
    let crossings = 0
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const a = polygon[i]
        const b = polygon[j]
        if (a.y > point.y !== b.y > point.y) {
            const x = a.x + ((point.y - a.y) * (b.x - a.x)) / (b.y - a.y)
            if (point.x < x) crossings += 1
        }
    }
    return crossings % 2 === 1
}

// One of the Bank's columns as laid out: Small nearest, Large furthest.
const column: TowerPlacement[] = [
    { color: PyramidColor.Red, size: PyramidSize.Small, x: 0, y: 20 },
    { color: PyramidColor.Red, size: PyramidSize.Medium, x: 0, y: 63 },
    { color: PyramidColor.Red, size: PyramidSize.Large, x: 0, y: 121 }
]

describe('the Bank', () => {
    for (const counts of [
        [3, 3, 3],
        [1, 1, 2],
        [3, 1, 3]
    ]) {
        const towers = column.map((tower, index) => ({ tower, count: counts[index] }))
        const outlines = towers.map(({ tower, count }) => towerOutline(TILTED_VIEW, tower, count))

        it(`sets each count on its own tower, clear of the tower in front (${counts})`, () => {
            towers.forEach(({ tower, count }, index) => {
                const spot = badgeSpot(TILTED_VIEW, towers, tower, count)
                expect(inside(spot, outlines[index])).toBe(true)
                if (index > 0 && counts[index - 1] <= counts[index]) {
                    expect(inside(spot, outlines[index - 1])).toBe(false)
                }
            })
        })

        it(`reaches each tower's tip and the foot of its mark (${counts})`, () => {
            towers.forEach(({ tower }, index) => {
                const base = onTable(TILTED_VIEW, tower.x, tower.y)
                const top = Math.min(...outlines[index].map((point) => point.y))
                const bottom = Math.max(...outlines[index].map((point) => point.y))
                expect(top).toBeLessThan(base.y - 40)
                expect(bottom).toBeGreaterThan(base.y)
            })
        })
    }

    it("sets a count on its base's near right corner, seen from above", () => {
        const tower = column[2]
        const spot = badgeSpot(TOP_DOWN_VIEW, [{ tower, count: 3 }], tower, 3)
        expect(spot.x).toBeGreaterThan(tower.x)
        expect(spot.y).toBeGreaterThan(onTable(TOP_DOWN_VIEW, tower.x, tower.y).y)
    })
})
