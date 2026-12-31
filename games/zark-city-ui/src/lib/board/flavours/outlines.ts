import type { Point } from '@tabletop/common'
import { fx } from '@tabletop/card-territory-ui'

// Shapes Zark City's flavours are drawn from, as SVG path data in the board's units.

const { round } = fx

// A drawing's path moved to `at`, sized and turned: M, L, H, V, C, Q, Z and round arcs, any case.
export function drawingAt(d: string, at: Point, size: number, turn = 0): string {
    if (size <= 0.3) return ''
    const cos = Math.cos(turn) * size
    const sin = Math.sin(turn) * size
    const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+/g) ?? []
    let [x, y, startX, startY, index] = [0, 0, 0, 0, 0]
    let command = ''
    let out = ''
    const next = () => Number(tokens[index++])
    const point = (px: number, py: number) =>
        `${round(at.x + px * cos - py * sin)} ${round(at.y + px * sin + py * cos)}`
    while (index < tokens.length) {
        if (/[a-zA-Z]/.test(tokens[index] ?? '')) command = tokens[index++] ?? ''
        const relative = command === command.toLowerCase()
        const [ox, oy] = relative ? [x, y] : [0, 0]
        switch (command.toUpperCase()) {
            case 'Z':
                out += 'Z'
                ;[x, y] = [startX, startY]
                break
            case 'H':
                x = ox + next()
                out += `L${point(x, y)}`
                break
            case 'V':
                y = oy + next()
                out += `L${point(x, y)}`
                break
            case 'A': {
                const r = round(next() * size)
                next()
                next()
                const [large, sweep] = [next(), next()]
                x = ox + next()
                y = oy + next()
                out += `A${r} ${r} 0 ${large} ${sweep} ${point(x, y)}`
                break
            }
            default: {
                const kind = command.toUpperCase()
                const count = kind === 'C' ? 3 : kind === 'Q' ? 2 : 1
                const points: string[] = []
                for (let each = 0; each < count; each++) {
                    const px = ox + next()
                    const py = oy + next()
                    points.push(point(px, py))
                    ;[x, y] = [px, py]
                }
                out += kind + points.join(' ')
                if (kind === 'M') {
                    ;[startX, startY] = [x, y]
                    command = relative ? 'l' : 'L'
                }
            }
        }
    }
    return out
}

// A closed way round, its corners rounded by `r`.
export function rounded(corners: readonly Point[], r: number): string {
    const towards = (from: Point, to: Point) => {
        const length = Math.hypot(to.x - from.x, to.y - from.y) || 1
        return `${round(from.x + ((to.x - from.x) * r) / length)} ${round(from.y + ((to.y - from.y) * r) / length)}`
    }
    return (
        corners
            .map((corner, index) => {
                const before = corners.at(index - 1) ?? corner
                const after = corners[(index + 1) % corners.length] ?? corner
                return `${index ? 'L' : 'M'}${towards(corner, before)}Q${round(corner.x)} ${round(corner.y)} ${towards(corner, after)}`
            })
            .join('') + 'Z'
    )
}

// The points along a way round, about `gap` apart on it as it is `sized`, with one at each corner.
export function evenly(
    way: readonly Point[],
    gap: number,
    sized = way
): (Point & { corner: boolean })[] {
    return way.flatMap((from, index) => {
        const next = (index + 1) % way.length
        const to = way[next] ?? from
        const [start, stop] = [sized[index] ?? from, sized[next] ?? to]
        const count = Math.max(1, Math.round(Math.hypot(stop.x - start.x, stop.y - start.y) / gap))
        return Array.from({ length: count }, (_, step) => ({
            x: from.x + ((to.x - from.x) * step) / count,
            y: from.y + ((to.y - from.y) * step) / count,
            corner: step === 0
        }))
    })
}
