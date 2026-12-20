import { describe, expect, it } from 'vitest'
import { driveLanes } from './driveLines.js'

const at = (x: number, y: number) => ({ x, y })

describe('drives that run side by side', () => {
    it('keep to the middle of the road where a drive is alone', () => {
        const points = [at(0, 0), at(40, 0), at(40, 40)]
        expect(driveLanes([{ points, width: 4 }], 1)).toEqual([[at(0, 0), at(40, 0), at(40, 40)]])
    })

    it('move apart where two share a stretch, and slant over to get there', () => {
        const [first, second] = driveLanes(
            [
                { points: [at(0, 0), at(40, 0), at(80, 0)], width: 4 },
                { points: [at(40, 40), at(40, 0), at(80, 0)], width: 4 }
            ],
            1
        )
        expect(first).toEqual([at(0, 0), at(35, 0), at(45, -2.5), at(80, -2.5)])
        expect(second).toEqual([at(40, 40), at(40, 2.5), at(80, 2.5)])
    })

    it('give a wider line its room', () => {
        const [wide, narrow] = driveLanes(
            [
                { points: [at(0, 0), at(40, 0)], width: 8 },
                { points: [at(0, 0), at(40, 0)], width: 4 }
            ],
            1
        )
        expect(wide.map((point) => point.y)).toEqual([-2.5, -2.5])
        expect(narrow.map((point) => point.y)).toEqual([4.5, 4.5])
    })

    it('keep two drives on their own sides when they take a stretch in opposite ways', () => {
        const [first, second] = driveLanes(
            [
                { points: [at(0, 0), at(40, 0)], width: 4 },
                { points: [at(40, 0), at(0, 0)], width: 4 }
            ],
            1
        )
        expect(first.map((point) => point.y)).toEqual([-2.5, -2.5])
        expect(second.map((point) => point.y)).toEqual([2.5, 2.5])
    })

    it('put the line that joins from the left on the left, so that none cross', () => {
        // Heading east: one comes down from the north, one up from the south, in either order.
        const north = { points: [at(40, -40), at(40, 0), at(80, 0), at(120, 0)], width: 4 }
        const south = { points: [at(40, 40), at(40, 0), at(80, 0), at(120, 0)], width: 4 }
        for (const lines of [
            [north, south],
            [south, north]
        ]) {
            const lanes = driveLanes(lines, 1)
            const fromNorth = lanes[lines.indexOf(north)]
            const fromSouth = lanes[lines.indexOf(south)]
            expect(fromNorth.at(-1)).toEqual(at(120, -2.5))
            expect(fromSouth.at(-1)).toEqual(at(120, 2.5))
        }
    })

    it('keep a line that joins later outside the ones already there', () => {
        // Two drive east together from the start; a third comes down onto their road.
        const upper = { points: [at(0, -40), at(0, 0), at(40, 0), at(80, 0), at(120, 0)], width: 4 }
        const lower = { points: [at(0, 40), at(0, 0), at(40, 0), at(80, 0), at(120, 0)], width: 4 }
        const late = { points: [at(80, -40), at(80, 0), at(120, 0)], width: 4 }
        const lanes = driveLanes([lower, late, upper], 1)
        expect(lanes.map((lane) => lane.at(-1)?.y)).toEqual([5, -5, 0])
    })

    it('tell lines that set out together apart by the side each leaves to', () => {
        const left = { points: [at(0, 0), at(40, 0), at(40, -40)], width: 4 }
        const right = { points: [at(0, 0), at(40, 0), at(40, 40)], width: 4 }
        const [turnsRight, turnsLeft] = driveLanes([right, left], 1)
        expect(turnsLeft[0]).toEqual(at(0, -2.5))
        expect(turnsRight[0]).toEqual(at(0, 2.5))
    })

    it('run six abreast', () => {
        const lanes = driveLanes(
            Array.from({ length: 6 }, () => ({ points: [at(0, 0), at(40, 0)], width: 3 })),
            1
        )
        expect(lanes.map(([start]) => start.y)).toEqual([-10, -6, -2, 2, 6, 10])
    })
})
