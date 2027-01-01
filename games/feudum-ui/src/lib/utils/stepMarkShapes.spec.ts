import type { Point } from '@tabletop/common'
import { Spaces, type SpaceId } from '@tabletop/feudum'
import { describe, expect, it } from 'vitest'
import { grownBy, holds, squareAround } from '$lib/model/boxes.js'
import { stepBox } from '$lib/model/stepFrame.js'
import { SpaceCentres, TableArea } from './boardGeometry.js'
import { arrowShape, gonePlace, GoneSize, markReach } from './stepMarkShapes.js'

const Bare = { kept: [], spared: [] }
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const pointsOf = (path: string): Point[] =>
    [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) }))

const From: SpaceId = 'space.forest.1'
const To: SpaceId = 'space.forest.2'

describe('Contract, The step shown: the shapes of its marks', () => {
    it.each([0.6, 1, 2.6])('an arrow goes from ring to ring at %s units a px', (pixel) => {
        const { shaft, head } = arrowShape({ from: From, to: To }, pixel)
        const [start] = pointsOf(shaft)
        const [tip] = pointsOf(head)
        expect(far(start, SpaceCentres[From])).toBeCloseTo(markReach(pixel), 0)
        expect(far(tip, SpaceCentres[To])).toBeCloseTo(markReach(pixel), 0)
    })

    it('there and back are two lines, and so is the same way twice', () => {
        const bend = (shaft: string) => pointsOf(shaft)[1]
        const there = bend(arrowShape({ from: From, to: To }, 1).shaft)
        const back = bend(arrowShape({ from: To, to: From }, 1).shaft)
        const again = bend(arrowShape({ from: From, to: To }, 1, 1).shaft)
        expect(far(there, back)).toBeGreaterThan(10)
        expect(far(there, again)).toBeGreaterThan(10)
    })

    it('with nothing in the way, one gone stands up and to the right of the ring, but by the map’s edge', () => {
        const elsewhere = Spaces.filter(({ id }) => {
            const [{ x, y }] = gonePlace(id, 1, Bare, stepBox(id), 1.2).at
            return x <= SpaceCentres[id].x || y >= SpaceCentres[id].y
        })
        expect(elsewhere.map(({ id }) => id)).toEqual(['space.mountain.2'])
    })

    it('what left stands outside the ring and on the table, by every space, however many', () => {
        for (const { id: spaceId } of Spaces) {
            for (const count of [1, 2, 3, 5]) {
                for (const pixel of [0.6, 1, 2.6]) {
                    const { at, more, box } = gonePlace(
                        spaceId,
                        count,
                        Bare,
                        stepBox(spaceId),
                        pixel
                    )
                    expect(at).toHaveLength(Math.min(count, 3))
                    expect(more?.count).toBe(count > 3 ? `+${count - 3}` : undefined)
                    const discs = at.map((middle) => squareAround(middle, GoneSize))
                    const chips = more ? [squareAround(more.at, 0)] : []
                    expect(
                        [...discs, ...chips].every((one) => holds(grownBy(box, 0.01), one))
                    ).toBe(true)
                    for (const middle of at) {
                        expect(far(middle, SpaceCentres[spaceId])).toBeGreaterThanOrEqual(
                            markReach(pixel) + GoneSize / 2
                        )
                        expect(middle.x - GoneSize / 2).toBeGreaterThanOrEqual(TableArea.x)
                        expect(middle.x + GoneSize / 2).toBeLessThanOrEqual(
                            TableArea.x + TableArea.width
                        )
                    }
                }
            }
        }
    })
})
