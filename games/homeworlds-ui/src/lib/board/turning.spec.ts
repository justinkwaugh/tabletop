import { describe, expect, it } from 'vitest'
import { PyramidSize } from '@tabletop/homeworlds'
import { solid, type RestingPose } from './pyramid.js'

const poses: [RestingPose, RestingPose][] = [
    [
        { kind: 'star', yaw: 0.3, lift: 12 },
        { kind: 'ship', heading: 1.1 }
    ],
    [
        { kind: 'ship', heading: -2.4 },
        { kind: 'star', yaw: 0, lift: 0 }
    ],
    [
        { kind: 'ship', heading: 0.5 },
        { kind: 'ship', heading: 0.5 + Math.PI }
    ],
    [
        { kind: 'star', yaw: 0, lift: 0 },
        { kind: 'star', yaw: 0.2, lift: 30 }
    ]
]

// Which way round the base its corners run, seen from the tip: the pips follow it.
function handedness(pose: RestingPose): number {
    const { base, apex } = solid(PyramidSize.Medium, pose)
    const edge = (a: number, b: number) => base[b]!.map((value, axis) => value - base[a]![axis]!)
    const [u, v] = [edge(0, 1), edge(1, 2)]
    const normal = [
        u[1]! * v[2]! - u[2]! * v[1]!,
        u[2]! * v[0]! - u[0]! * v[2]!,
        u[0]! * v[1]! - u[1]! * v[0]!
    ]
    const centre = [0, 1, 2].map((axis) => base.reduce((sum, corner) => sum + corner[axis]!, 0) / 4)
    return Math.sign(
        normal.reduce((sum, value, axis) => sum + value * (apex[axis]! - centre[axis]!), 0)
    )
}

describe('corner order', () => {
    it('runs round a lying ship as round a star, so the pips sit alike', () => {
        const star = handedness({ kind: 'star', yaw: 0.4, lift: 0 })
        for (const heading of [0, 1, 2.5, -2]) {
            expect(handedness({ kind: 'ship', heading })).toBe(star)
        }
    })
})

describe('turning', () => {
    for (const [from, to] of poses) {
        it(`${from.kind} to ${to.kind}`, () => {
            for (const [t, pose] of [
                [0, from],
                [1, to]
            ] as const) {
                const turned = solid(PyramidSize.Large, { kind: 'turning', from, to, t })
                const target = solid(PyramidSize.Large, pose)
                turned.base.forEach((corner, index) =>
                    corner.forEach((value, axis) =>
                        expect(value).toBeCloseTo(target.base[index]![axis]!, 6)
                    )
                )
                turned.apex.forEach((value, axis) =>
                    expect(value).toBeCloseTo(target.apex[axis]!, 6)
                )
            }
            // Rigid all the way: edge lengths stay those of the pyramid.
            const edge = (t: number) => {
                const s = solid(PyramidSize.Large, { kind: 'turning', from, to, t })
                return Math.hypot(...s.base[0].map((v, i) => v - s.apex[i]!))
            }
            expect(edge(0.37)).toBeCloseTo(edge(0), 6)
        })
    }
})
