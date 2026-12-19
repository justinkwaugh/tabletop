// Choice marks drawn as brass fittings on the board's plane, round a space's centre in board
// units, before the board's tilt squashes them: a piece at each of a space's corners, and a piece
// where a stone would land. Each is one shape to fill.
const f = (n: number) => n.toFixed(2)

// How wide a fitting's bar is.
export const BAR_WIDTH = 4.2

// One corner's piece for the corner at (h, h): a bar of even width, its arms running back along
// the two sides. `p` writes a point mirrored into the corner being drawn.
function corner(h: number, p: (x: number, y: number) => string): string {
    const arm = 21
    const w = BAR_WIDTH
    return `M ${p(h - arm, h)} L ${p(h, h)} L ${p(h, h - arm)} L ${p(h - w, h - arm)} L ${p(h - w, h - w)} L ${p(h - arm, h - w)} Z`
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
export function cornerOrnament(h: number, angle = 0): string[] {
    return [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
    ].map(([sx, sy]) =>
        corner(h, (x, y) => {
            const [tx, ty] = turned(sx * x, sy * y, angle)
            return `${f(tx)} ${f(ty)}`
        })
    )
}

// The piece where a stone would land: a diamond, its points `r` from the centre.
export function landingOrnament(r: number, angle = 0): string {
    const points = [
        [0, -r],
        [r, 0],
        [0, r],
        [-r, 0]
    ].map(([x, y]) => turned(x, y, angle))
    return `M ${points.map(([x, y]) => `${f(x)} ${f(y)}`).join(' L ')} Z`
}
