// An outline whose sides bow outward like the Y board's rim, with rounded corners.
type Point = { x: number; y: number }

// `project` maps each point of the finished outline, such as squashing it into the tilted view.
export function bulgedOutline(
    points: Point[],
    bulge: (length: number) => number,
    round: number,
    project: (p: Point) => Point = (p) => p
) {
    const cx = points.reduce((s, p) => s + p.x, 0) / points.length
    const cy = points.reduce((s, p) => s + p.y, 0) / points.length
    const edges = points.map((a, i) => {
        const b = points[(i + 1) % points.length]!
        const length = Math.hypot(b.x - a.x, b.y - a.y)
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
        let nx = -(b.y - a.y) / length
        let ny = (b.x - a.x) / length
        if (nx * (mid.x - cx) + ny * (mid.y - cy) < 0) {
            nx = -nx
            ny = -ny
        }
        const depth = 2 * bulge(length)
        const c = { x: mid.x + nx * depth, y: mid.y + ny * depth }
        const t0 = Math.min(0.45, round / length)
        const t1 = 1 - t0
        const at = (t: number) => ({
            x: (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * c.x + t * t * b.x,
            y: (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * c.y + t * t * b.y
        })
        // The control point of the part of the curve between t0 and t1.
        const k = (u: number, v: number) => ({
            x: (1 - u) * (1 - v) * a.x + ((1 - u) * v + u * (1 - v)) * c.x + u * v * b.x,
            y: (1 - u) * (1 - v) * a.y + ((1 - u) * v + u * (1 - v)) * c.y + u * v * b.y
        })
        return { start: at(t0), end: at(t1), control: k(t0, t1), corner: b }
    })
    const f = (p: Point) => {
        const q = project(p)
        return `${q.x.toFixed(2)} ${q.y.toFixed(2)}`
    }
    let d = `M${f(edges[0]!.start)}`
    edges.forEach((e, i) => {
        const next = edges[(i + 1) % edges.length]!
        d += `Q${f(e.control)} ${f(e.end)}`
        d += `Q${f(e.corner)} ${f(next.start)}`
    })
    return d + 'Z'
}
