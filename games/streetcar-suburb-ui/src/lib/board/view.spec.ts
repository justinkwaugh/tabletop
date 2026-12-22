import { describe, expect, it } from 'vitest'
import { TOWN } from '@tabletop/streetcar-suburb'
import { boardView, CELL, PLATE_PLAN } from './view.js'

function inside(points: readonly { x: number; y: number }[], x: number, y: number): boolean {
    let crossing = false
    for (let k = 0, m = points.length - 1; k < points.length; m = k++) {
        const a = points[k]
        const b = points[m]
        if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) {
            crossing = !crossing
        }
    }
    return crossing
}

describe('the board view', () => {
    it('lays the plate round every corner of the town, with its verge beyond', () => {
        for (const corner of TOWN.corners) {
            expect(inside(PLATE_PLAN, corner.at.x, corner.at.y)).toBe(true)
        }
        expect(PLATE_PLAN.length).toBe(TOWN.sides.filter((side) => side.cells.length === 1).length)
    })

    it('fits every space and the tallest building inside the frame, in either view', () => {
        for (const topDown of [false, true]) {
            const view = boardView(topDown)
            for (const place of TOWN.cells.keys()) {
                const top = view.centre(place, 0.95)
                const ground = view.centre(place)
                expect(top.y).toBeGreaterThanOrEqual(view.frame.y)
                expect(ground.y).toBeLessThanOrEqual(view.frame.y + view.frame.height)
                expect(ground.x - CELL / 2).toBeGreaterThanOrEqual(view.frame.x)
                expect(ground.x + CELL / 2).toBeLessThanOrEqual(view.frame.x + view.frame.width)
            }
        }
    })

    it('draws nearer spaces later', () => {
        const view = boardView(false)
        const near = TOWN.cellNamed('A1')
        const far = TOWN.cellNamed('H1')
        expect(view.depthOf(far)).toBeLessThan(view.depthOf(near))
    })

    it('labels each row once and the columns along the near and far rows', () => {
        const view = boardView(false)
        const rows = view.labels.filter((label) => label.key.startsWith('row-'))
        expect(rows.map((label) => label.text)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'])
        expect(view.labels.filter((label) => label.key.startsWith('column-')).length).toBe(16)
    })
})
