export type Point = { x: number; y: number }

// Travels with the shape on its right-hand side, seen on the screen.
export type Edge = { from: Point; to: Point }

function keyOf({ x, y }: Point): string {
    return `${Math.round(x * 10)},${Math.round(y * 10)}`
}

export function traceLoops(edges: readonly Edge[]): Point[][] {
    const waiting = new Map<string, Edge[]>()
    for (const edge of edges) {
        const key = keyOf(edge.from)
        waiting.set(key, [...(waiting.get(key) ?? []), edge])
    }
    const loops: Point[][] = []
    for (const starting of waiting.values()) {
        for (let edge = starting.pop(); edge; edge = starting.pop()) {
            const loop: Point[] = []
            for (let next: Edge | undefined = edge; next;) {
                loop.push(next.from)
                next = waiting.get(keyOf(next.to))?.pop()
            }
            loops.push(loop)
        }
    }
    return loops
}

function direction(from: Point, to: Point): Point {
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    return { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
}

function withoutStraightCorners(loop: readonly Point[]): Point[] {
    return loop.filter((point, index) => {
        const before = loop.at(index - 1) ?? point
        const after = loop[(index + 1) % loop.length]
        const [one, two] = [direction(before, point), direction(point, after)]
        return Math.abs(one.x * two.y - one.y * two.x) > 1e-6
    })
}

// A negative `inset` lets the loop out.
export function insetLoop(loop: readonly Point[], inset: number): Point[] {
    const corners = withoutStraightCorners(loop)
    return corners.map((corner, index) => {
        const before = corners.at(index - 1) ?? corner
        const after = corners[(index + 1) % corners.length]
        const [one, two] = [direction(before, corner), direction(corner, after)]
        const cross = one.x * two.y - one.y * two.x
        const dot = one.x * two.x + one.y * two.y
        // Where the two edges meet once each has moved sideways by `inset`.
        const slide = (inset * (dot - 1)) / cross
        return {
            x: corner.x - one.y * inset + one.x * slide,
            y: corner.y + one.x * inset + one.y * slide
        }
    })
}

export function loopsPath(loops: readonly (readonly Point[])[]): string {
    const round = (value: number) => Math.round(value * 10) / 10
    return loops
        .map((loop) => `M${loop.map(({ x, y }) => `${round(x)} ${round(y)}`).join('L')}Z`)
        .join('')
}
