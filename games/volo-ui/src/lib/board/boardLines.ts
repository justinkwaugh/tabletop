import {
    addAxial,
    sameCoordinates,
    scaleAxial,
    type AxialCoordinates,
    type Point
} from '@tabletop/common'
import { DIRECTIONS, isPoint, pointKey, POINTS, SKY_RADIUS } from '@tabletop/volo'
import type { BoardView } from './geometry.js'

// The three line directions, each drawn once: S, SE and NE.
const AXES: AxialCoordinates[] = [
    { q: 0, r: 1 },
    { q: 1, r: 0 },
    { q: 1, r: -1 }
]

// The board's printed lines in `view`: along each axis, as far as consecutive points go. The
// centre hole and the missing corners break them.
export function boardLines(view: BoardView): { from: Point; to: Point }[] {
    return AXES.flatMap((axis) =>
        POINTS.filter((point) => !isPoint(addAxial(point, { q: -axis.q, r: -axis.r }))).flatMap(
            (start) => {
                let end = start
                while (isPoint(addAxial(end, axis))) end = addAxial(end, axis)
                if (sameCoordinates(end, start)) return []
                return [{ from: view.center(start), to: view.center(end) }]
            }
        )
    )
}

// The small triangles between the lines, each as its three corner points, with its band: the
// ring of its outermost corner.
export function boardTriangles(): { corners: AxialCoordinates[]; band: number }[] {
    const triangles: { corners: AxialCoordinates[]; band: number }[] = []
    for (const point of POINTS) {
        for (const [a, b] of [
            [
                { q: 1, r: -1 },
                { q: 1, r: 0 }
            ],
            [
                { q: 1, r: 0 },
                { q: 0, r: 1 }
            ]
        ]) {
            const corners = [point, addAxial(point, a), addAxial(point, b)]
            if (!corners.every(isPoint)) continue
            const ring = Math.max(
                ...corners.map((c) => Math.max(Math.abs(c.q), Math.abs(c.r), Math.abs(c.q + c.r)))
            )
            triangles.push({ corners, band: ring })
        }
    }
    return triangles
}

// The notches' inner points, one in from each missing corner.
const NOTCHES: AxialCoordinates[] = DIRECTIONS.map((direction) =>
    scaleAxial(direction, SKY_RADIUS - 1)
)

// The printed board's pale blue hexagon: every triangle inside the edge's ring, but those
// touching a notch, which stay white one point further in.
export function shadedTriangles(): AxialCoordinates[][] {
    return boardTriangles()
        .filter(
            ({ corners, band }) =>
                band < SKY_RADIUS &&
                !corners.some((c) => NOTCHES.some((notch) => sameCoordinates(notch, c)))
        )
        .map(({ corners }) => corners)
}

const ring = (c: AxialCoordinates) => Math.max(Math.abs(c.q), Math.abs(c.r), Math.abs(c.q + c.r))

// The pale blue hexagon's outer edge, as the points round it in turn. Its inner edge is the
// hole's.
export function shadedOutline(): AxialCoordinates[] {
    const sides = new Map<string, { ends: AxialCoordinates[]; count: number }>()
    for (const corners of shadedTriangles()) {
        corners.forEach((from, index) => {
            const to = corners[(index + 1) % 3]
            const key = [pointKey(from), pointKey(to)].sort((a, b) => a - b).join()
            const side = sides.get(key) ?? { ends: [from, to], count: 0 }
            side.count += 1
            sides.set(key, side)
        })
    }
    const next = new Map<number, AxialCoordinates[]>()
    for (const { ends, count } of sides.values()) {
        if (count > 1 || ends.every((end) => ring(end) === 1)) continue
        const [a, b] = ends
        next.set(pointKey(a), [...(next.get(pointKey(a)) ?? []), b])
        next.set(pointKey(b), [...(next.get(pointKey(b)) ?? []), a])
    }
    const [startKey, [first]] = [...next.entries()][0]
    const start = POINTS.find((point) => pointKey(point) === startKey)
    if (start === undefined) throw Error('The outline starts at a point')
    const outline = [start]
    let previous = start
    let current = first
    while (pointKey(current) !== startKey) {
        outline.push(current)
        const onward = (next.get(pointKey(current)) ?? []).find(
            (point) => pointKey(point) !== pointKey(previous)
        )
        if (onward === undefined) throw Error('The outline runs on round the hexagon')
        previous = current
        current = onward
    }
    return outline
}
