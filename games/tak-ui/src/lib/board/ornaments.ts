// Choice marks drawn as brass fittings on the board's plane, round a space's centre in board
// units, before the board's tilt squashes them: a piece at each of a space's corners, and a piece
// where a stone would land. Each is one shape to fill.
export type CornerStyle = 'bar' | 'taper' | 'swept' | 'rounded'
export type LandingStyle = 'diamond' | 'stud'

const f = (n: number) => n.toFixed(2)

// One corner's piece for the corner at (h, h), its arms running back along the two sides. `p`
// writes a point mirrored into the corner being drawn, and `sweep` an arc's sweep flag for it.
function corner(
    style: CornerStyle,
    h: number,
    p: (x: number, y: number) => string,
    sweep: (bit: number) => number
): string {
    const arm = 21
    if (style === 'bar') {
        const w = 4.2
        return `M ${p(h - arm, h)} L ${p(h, h)} L ${p(h, h - arm)} L ${p(h - w, h - arm)} L ${p(h - w, h - w)} L ${p(h - arm, h - w)} Z`
    }
    if (style === 'taper') {
        const w = 7
        return `M ${p(h - arm, h)} L ${p(h, h)} L ${p(h, h - arm)} L ${p(h - w, h - w)} Z`
    }
    if (style === 'swept') {
        const w = 9
        return `M ${p(h - arm, h)} L ${p(h, h)} L ${p(h, h - arm)} Q ${p(h - w, h - w)} ${p(h - arm, h)} Z`
    }
    const w = 4.2
    const r = 11
    return (
        `M ${p(h - arm, h)} L ${p(h - r, h)} A ${r} ${r} 0 0 ${sweep(0)} ${p(h, h - r)} ` +
        `L ${p(h, h - arm)} L ${p(h - w, h - arm)} L ${p(h - w, h - r)} ` +
        `A ${r - w} ${r - w} 0 0 ${sweep(1)} ${p(h - r, h - w)} L ${p(h - arm, h - w)} Z`
    )
}

// Turns a point by `angle` (the board's turn, anticlockwise seen from above) in the marks' own
// frame, whose y runs down the screen.
function turned(x: number, y: number, angle: number): [number, number] {
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    return [x * c + y * s, -x * s + y * c]
}

// The four corners' pieces of a space whose corners stand `h` from its centre, a path each, the
// space turned `angle` with the board.
export function cornerOrnament(style: CornerStyle, h: number, angle = 0): string[] {
    return [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
    ].map(([sx, sy]) =>
        corner(
            style,
            h,
            (x, y) => {
                const [tx, ty] = turned(sx * x, sy * y, angle)
                return `${f(tx)} ${f(ty)}`
            },
            (bit) => (sx * sy < 0 ? 1 - bit : bit)
        )
    )
}

// The piece where a stone would land: a diamond, or a round stud with a ring turned in it, as its
// outline and any line cut in it.
export function landingOrnament(
    style: LandingStyle,
    r: number,
    angle = 0
): { fill: string; line?: string } {
    if (style === 'diamond') {
        const points = [
            [0, -r],
            [r, 0],
            [0, r],
            [-r, 0]
        ].map(([x, y]) => turned(x, y, angle))
        return { fill: `M ${points.map(([x, y]) => `${f(x)} ${f(y)}`).join(' L ')} Z` }
    }
    const circle = (radius: number) =>
        `M ${f(-radius)} 0 A ${f(radius)} ${f(radius)} 0 1 0 ${f(radius)} 0 A ${f(radius)} ${f(radius)} 0 1 0 ${f(-radius)} 0 Z`
    const s = r * 0.75
    return { fill: circle(s), line: circle(s * 0.55) }
}
