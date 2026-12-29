import { describe, expect, it } from 'vitest'
import { CUBE, PYRAMID_VARIANTS } from './looks.js'
import {
    PYRAMID_TIME,
    pyramidAt,
    pyramidCubes,
    restingHeight,
    toppling,
    type CubePose
} from './pyramid.js'

const variants = Array.from({ length: PYRAMID_VARIANTS }, (_, variant) => variant)
const STEPS = Array.from({ length: 101 }, (_, k) => k / 100)

function corners({ x, y, yaw }: CubePose) {
    return [0, 1, 2, 3].map((side) => {
        const angle = yaw + Math.PI / 4 + (side * Math.PI) / 2
        const reach = CUBE / Math.SQRT2
        return { x: x + Math.cos(angle) * reach, y: y + Math.sin(angle) * reach }
    })
}

describe('three cubes in a pyramid', () => {
    it.each(variants)(
        'stand in the middle of their lot, off the lines round it (%i)',
        (variant) => {
            const { right, left, top } = pyramidCubes(variant)
            expect(right.x + left.x).toBeCloseTo(0)
            expect(right.y + left.y).toBeCloseTo(0)
            expect([top.x, top.y]).toEqual([0, 0])
            for (const { x, y } of [right, left].flatMap(corners)) {
                const across = Math.max(Math.abs(x), (Math.abs(x) + Math.abs(y) * Math.sqrt(3)) / 2)
                expect(across).toBeLessThan(0.5 - 0.055)
            }
        }
    )

    it.each(variants)('stand the two on the ground clear of each other (%i)', (variant) => {
        const { right, left } = pyramidCubes(variant)
        const [from, to] = [right, left].map((cube) =>
            corners(cube).map(({ x, y }) => x * Math.cos(right.yaw) + y * Math.sin(right.yaw))
        )
        expect(Math.min(...from) - Math.max(...to)).toBeGreaterThan(0)
    })
})

describe('the second cube toppling', () => {
    it('starts flat on the first and ends flat on the ground beside it', () => {
        expect(toppling(0).z).toBeCloseTo(1.5 * CUBE)
        expect(toppling(0).tilt).toBe(0)
        expect(toppling(1).z).toBeCloseTo(CUBE / 2)
        expect(toppling(1).tilt).toBeCloseTo(Math.PI / 2)
    })

    it('never sinks into the ground nor jumps', () => {
        for (const t of STEPS) {
            const { z, tilt } = toppling(t)
            expect(z).toBeGreaterThanOrEqual(restingHeight(tilt) - 1e-9)
            const next = toppling(Math.min(1, t + 0.01))
            expect(Math.abs(next.z - z)).toBeLessThan(0.02)
            expect(Math.abs(next.out - toppling(t).out)).toBeLessThan(0.02)
        }
    })
})

describe('a pyramid going up', () => {
    it.each(variants)('ends as it stands (%i)', (variant) => {
        const work = pyramidAt(variant, PYRAMID_TIME)
        const cubes = pyramidCubes(variant)
        for (const name of ['right', 'left', 'top'] as const) {
            expect(work[name].x).toBeCloseTo(cubes[name].x)
            expect(work[name].y).toBeCloseTo(cubes[name].y)
            expect(work[name].z).toBeCloseTo(cubes[name].z)
            expect(work[name].lift).toBeCloseTo(0)
        }
        expect(work.finished).toBe(true)
        expect(work.shades).toEqual([0, 0, 1])
    })

    it('shows nothing before it starts', () => {
        const work = pyramidAt(0, 0)
        for (const cube of [work.right, work.left, work.top]) expect(cube.opacity).toBe(0)
        expect(work.shades).toEqual([0, 0, 0])
    })
})
