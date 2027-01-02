import type { Point } from '@tabletop/common'
import type { HouseColor } from '@tabletop/streetcar-suburb'
import { CUBE } from './looks.js'
import { pyramidCubes, type CubePose } from './pyramid.js'
import { cubePlace } from './stacks.js'
import { CROWN, TOWER, TOWN_SCALE, wallsAt } from './townSizes.js'
import { CELL } from './view.js'

// What a building covers on screen: the outline round it, in board units from its lot's middle.
type Projection = { depth: number; rise: number }

// A building of the town, from the far side of its roof down to the foot of its front.
export function towerOutline(height: number, { depth, rise }: Projection): Point[] {
    const at = (x: number, y: number, z: number): Point => ({
        x: x * TOWN_SCALE * CELL,
        y: -(y * depth + z * rise) * TOWN_SCALE * CELL
    })
    const { halfWidth, halfDepth } = TOWER
    return outlineOf(
        [-halfWidth, halfWidth].flatMap((x) => [
            at(x, halfDepth, wallsAt(height) + CROWN.rise),
            at(x, -halfDepth, 0)
        ])
    )
}

// A stack of the abstract set, round all its cubes.
export function stackOutline(
    color: HouseColor,
    height: number,
    variant: number,
    projection: Projection
): Point[] {
    return cubesOutline(
        Array.from({ length: height }, (_, level) => {
            const { angle, x, y } = cubePlace(color, variant, level)
            return { x, y, z: (level + 0.5) * CUBE, yaw: angle }
        }),
        projection
    )
}

// Three cubes in a pyramid, round them all.
export function pyramidOutline(variant: number, projection: Projection): Point[] {
    return cubesOutline(Object.values(pyramidCubes(variant)), projection)
}

function cubesOutline(
    cubes: readonly Omit<CubePose, 'tilt'>[],
    { depth, rise }: Projection
): Point[] {
    const half = CUBE / 2
    const sides = [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1]
    ]
    return outlineOf(
        cubes.flatMap(({ x, y, z, yaw }) => {
            const [cos, sin] = [Math.cos(yaw) * half, Math.sin(yaw) * half]
            return sides.flatMap(([u, v]) =>
                [z - half, z + half].map((up) => ({
                    x: (x + u * cos - v * sin) * CELL,
                    y: -((y + u * sin + v * cos) * depth + up * rise) * CELL
                }))
            )
        })
    )
}

// The tightest outline round the points that never bends inwards, always the same way round.
function outlineOf(points: readonly Point[]): Point[] {
    const sorted = points.toSorted((a, b) => a.x - b.x || a.y - b.y)
    const side = (along: readonly Point[]) => {
        const kept: Point[] = []
        for (const p of along) {
            for (;;) {
                const [a, b] = kept.slice(-2)
                if (b === undefined) break
                if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 0) break
                kept.pop()
            }
            kept.push(p)
        }
        return kept.slice(0, -1)
    }
    return [...side(sorted), ...side(sorted.toReversed())]
}

// The share of the way from `a` to `b` that lies inside an outline.
export function shareHidden(outline: readonly Point[], a: Point, b: Point): number {
    let from = 0
    let to = 1
    for (const [k, p] of outline.entries()) {
        const q = outline[(k + 1) % outline.length]
        const inside = ({ x, y }: Point) => (q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x)
        const [start, end] = [inside(a), inside(b)]
        if (start < 0 && end < 0) return 0
        if (start < 0) from = Math.max(from, start / (start - end))
        if (end < 0) to = Math.min(to, start / (start - end))
    }
    return Math.max(0, to - from)
}
