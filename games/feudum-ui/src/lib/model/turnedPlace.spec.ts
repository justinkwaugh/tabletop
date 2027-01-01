import { describe, expect, it } from 'vitest'
import { CornerRowHeight, CornerRowWidth } from './viewEdges.js'
import { turnedPlace } from './turnedPlace.js'
import { meets } from './boxes.js'

const Views = {
    '1440x900': { width: 1093, height: 648, phone: false },
    '1280x800': { width: 933, height: 548, phone: false },
    '1024x768': { width: 677, height: 516, phone: false },
    '768x1024': { width: 736, height: 620, phone: false },
    '375x812': { width: 351, height: 446, phone: true },
    '390x844': { width: 366, height: 478, phone: true },
    '812x375': { width: 600, height: 218, phone: true },
    '667x375': { width: 455, height: 218, phone: true }
} as const

describe('R-4.4.3 Contract, Game end: where the sealed charters turn up', () => {
    it.each(Object.entries(Views))(
        'at %s one to ten stand whole in the view, none on another or on the zoom row',
        (_, view) => {
            const zoomRow = {
                x: 0,
                y: view.height - CornerRowHeight,
                width: CornerRowWidth,
                height: CornerRowHeight
            }
            let last = Infinity
            for (let count = 1; count <= 10; count += 1) {
                const { width, boxes } = turnedPlace({ ...view, count })
                expect(boxes, `${count}`).toHaveLength(count)
                expect(width).toBeLessThanOrEqual(last)
                last = width
                for (const [index, box] of boxes.entries()) {
                    expect(box.x).toBeGreaterThanOrEqual(0)
                    expect(box.y).toBeGreaterThanOrEqual(0)
                    expect(box.x + box.width).toBeLessThanOrEqual(view.width)
                    expect(box.y + box.height).toBeLessThanOrEqual(view.height)
                    expect(meets(box, zoomRow)).toBe(false)
                    expect(boxes.slice(index + 1).filter((other) => meets(box, other))).toEqual([])
                }
            }
        }
    )

    it('as large as drawn where they have room, and smaller together where they are many', () => {
        const desk = Views['1440x900']
        const phone = Views['375x812']
        expect(turnedPlace({ ...desk, count: 3 }).width).toBe(168)
        expect(turnedPlace({ ...desk, count: 5 }).width).toBe(132)
        expect(turnedPlace({ ...phone, count: 3 }).width).toBe(92)
        expect(turnedPlace({ ...phone, count: 5 }).width).toBe(74)
        expect(turnedPlace({ ...Views['667x375'], count: 7 }).width).toBeLessThan(74)
    })
})
