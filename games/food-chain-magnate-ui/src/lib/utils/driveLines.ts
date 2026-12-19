import type { Point } from '@tabletop/common'

function pointKey(point: Point): string {
    return `${point.x},${point.y}`
}

function before(a: Point, b: Point): boolean {
    return a.x < b.x || (a.x === b.x && a.y < b.y)
}

function stretchKey(a: Point, b: Point): string {
    return before(a, b) ? `${pointKey(a)}|${pointKey(b)}` : `${pointKey(b)}|${pointKey(a)}`
}

export type DriveLine = { points: readonly Point[]; width: number }

type Step = { from: Point; to: Point; along: Point; aside: Point; length: number; shift: number }

function samePoint(a: Point | undefined, b: Point | undefined): boolean {
    return a !== undefined && b !== undefined && a.x === b.x && a.y === b.y
}

// Which side of a drive passing `vertex` from `behind` the point lies on: 1 left, -1 right.
function sideOf(point: Point | undefined, behind: Point, vertex: Point): number {
    if (!point) return 0
    const ahead = { x: vertex.x - behind.x, y: vertex.y - behind.y }
    return Math.sign(ahead.y * (point.x - vertex.x) - ahead.x * (point.y - vertex.y))
}

// Whether the first of two lines driving the same way along the stretch that ends at their
// points `a` and `b` belongs on the left of the second: more than 0 if so, less if on the
// right. The line that came onto their common road from the left keeps left, so the two never
// cross where they meet; lines that set out together are told apart by the side each leaves
// to.
function keepsLeft(first: readonly Point[], a: number, second: readonly Point[], b: number) {
    let met = a
    let other = b
    while (met > 1 && other > 1 && samePoint(first[met - 2], second[other - 2])) {
        met--
        other--
    }
    // Read against the way they came: what lay on the right then lies on the left now.
    const joined =
        sideOf(second[other - 2], second[other], second[other - 1]) -
        sideOf(first[met - 2], first[met], first[met - 1])
    if (joined !== 0) return joined
    let parted = a
    other = b
    while (samePoint(first[parted + 1], second[other + 1])) {
        parted++
        other++
    }
    return (
        sideOf(first[parted + 1], first[parted - 1], first[parted]) -
        sideOf(second[other + 1], second[other - 1], second[other])
    )
}

// Each line moved aside wherever it shares a stretch, so that the lines there run next to one
// another, `gap` apart and centered on the road between them. Their order across the road is
// the one that keeps them from crossing: whoever joined from the left runs on the left. Which
// side is whose is counted from the way the first of them drives, so two lines that take a
// stretch in opposite ways still keep to their own sides. A line turns a corner at its own
// distance from the road's middle and slants over where its place in the row changes.
export function driveLanes(lines: readonly DriveLine[], gap: number): Point[][] {
    const sharing = new Map<string, { sharers: number[]; from: Point }>()
    const places = lines.map(() => new Map<string, number>())
    lines.forEach((line, index) => {
        for (let at = 1; at < line.points.length; at++) {
            const key = stretchKey(line.points[at - 1], line.points[at])
            places[index].set(key, at)
            const known = sharing.get(key)
            if (!known) sharing.set(key, { sharers: [index], from: line.points[at - 1] })
            else if (!known.sharers.includes(index)) known.sharers.push(index)
        }
    })
    for (const [key, shared] of sharing) {
        const at = (index: number) => places[index].get(key) ?? 1
        const forward = (index: number) =>
            samePoint(lines[index].points[at(index) - 1], shared.from)
        shared.sharers.sort((one, two) => {
            if (forward(one) !== forward(two)) return one - two
            const left = keepsLeft(lines[one].points, at(one), lines[two].points, at(two))
            return (forward(one) ? -left : left) || one - two
        })
    }
    const SLANT = 5
    return lines.map((line, index) => {
        const steps: Step[] = []
        for (let at = 1; at < line.points.length; at++) {
            const from = line.points[at - 1]
            const to = line.points[at]
            const length = Math.hypot(to.x - from.x, to.y - from.y)
            if (length === 0) continue
            const along = { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
            const shared = sharing.get(stretchKey(from, to))
            const sharers = shared?.sharers ?? [index]
            const widths = sharers.map((sharer) => lines[sharer].width)
            const row = widths.reduce((sum, width) => sum + width, 0) + gap * (widths.length - 1)
            const place = sharers.indexOf(index)
            const before = widths.slice(0, place).reduce((sum, width) => sum + width + gap, 0)
            const sameWay = shared === undefined || pointKey(shared.from) === pointKey(from)
            const shift = (before + line.width / 2 - row / 2) * (sameWay ? 1 : -1)
            steps.push({ from, to, along, aside: { x: -along.y, y: along.x }, length, shift })
        }
        const moved = (point: Point, step: Step, back = 0): Point => ({
            x: point.x + step.aside.x * step.shift + step.along.x * back,
            y: point.y + step.aside.y * step.shift + step.along.y * back
        })
        const [first] = steps
        if (!first) return [...line.points]
        const points = [moved(first.from, first)]
        for (let at = 1; at < steps.length; at++) {
            const last = steps[at - 1]
            const next = steps[at]
            const turn = last.along.x * next.along.y - last.along.y * next.along.x
            if (Math.abs(turn) > 1e-6) {
                points.push({
                    x: next.from.x + last.aside.x * last.shift + next.aside.x * next.shift,
                    y: next.from.y + last.aside.y * last.shift + next.aside.y * next.shift
                })
            } else if (Math.abs(last.shift - next.shift) > 1e-6) {
                const slant = Math.min(SLANT, last.length / 2, next.length / 2)
                points.push(moved(next.from, last, -slant), moved(next.from, next, slant))
            }
        }
        const end = steps[steps.length - 1]
        points.push(moved(end.to, end))
        return points
    })
}
