import type { Point } from '@tabletop/common'
import type { BoardView } from '../../board/view.js'
import type { Ink } from './drawnEffect.js'

// Shapes the board's flavours are drawn from, as SVG path data in the board's units.

// What shows on the table round a piece or card: an ellipse round a pyramid's base, or a
// card's outline, as the table is tilted.
export type Outline = { kind: 'round'; reach: number } | Card
type Card = { kind: 'card'; width: number; height: number; turn: number }

// A streak along the line from `from` to `to`, between fractions `tail` and `head` of it,
// widest at its head and tapering to a point at its tail.
export function streak(from: Point, to: Point, tail: number, head: number, width: number): string {
    const dx = to.x - from.x
    const dy = to.y - from.y
    const length = Math.hypot(dx, dy) || 1
    const nx = -dy / length
    const ny = dx / length
    const at = (along: number) => ({ x: from.x + dx * along, y: from.y + dy * along })
    const t = at(tail)
    const h = at(head)
    const tip = at(Math.min(1, head + 6 / length))
    const half = width / 2
    return (
        `M${round(t.x)} ${round(t.y)}` +
        `L${round(h.x + nx * half)} ${round(h.y + ny * half)}` +
        `L${round(tip.x)} ${round(tip.y)}` +
        `L${round(h.x - nx * half)} ${round(h.y - ny * half)}Z`
    )
}

// A crescent swept across `at` from upper left to lower right, `sweep` of the way through its
// stroke: its leading edge runs ahead and its tail thins away behind it.
export function crescent(at: Point, reach: number, sweep: number, width: number): string {
    if (sweep <= 0 || sweep >= 1.7) return ''
    const from = (-150 * Math.PI) / 180
    const to = (20 * Math.PI) / 180
    const head = Math.min(1, sweep)
    const tail = Math.max(0, sweep - 0.7)
    if (head <= tail) return ''
    const steps = 14
    const outer: string[] = []
    const inner: string[] = []
    for (let step = 0; step <= steps; step++) {
        const along = tail + ((head - tail) * step) / steps
        const angle = from + (to - from) * along
        const thick =
            width *
            Math.sin(Math.PI * Math.min(1, Math.max(0, (along - tail) / (head - tail || 1))))
        const point = (r: number) =>
            `${round(at.x + r * Math.cos(angle))} ${round(at.y + r * Math.sin(angle) * 0.62)}`
        outer.push(point(reach + thick / 2))
        inner.push(point(reach - thick / 2))
    }
    return `M${outer.join('L')}L${inner.reverse().join('L')}Z`
}

export function starPath(
    at: Point,
    outer: number,
    inner: number,
    points: number,
    turn: number
): string {
    let d = ''
    for (let index = 0; index < points * 2; index++) {
        const angle = turn + (index / (points * 2)) * Math.PI * 2
        const r = index % 2 === 0 ? outer * (index % 4 === 0 ? 1 : 0.62) : inner
        const x = at.x + r * Math.cos(angle)
        const y = at.y + r * Math.sin(angle)
        d += `${index === 0 ? 'M' : 'L'}${round(x)} ${round(y)}`
    }
    return d + 'Z'
}

// A four-pointed glint.
export function sparkle(x: number, y: number, size: number): string {
    if (size <= 0.2) return ''
    const thin = size * 0.22
    return (
        `M${round(x)} ${round(y - size)}L${round(x + thin)} ${round(y - thin)}` +
        `L${round(x + size)} ${round(y)}L${round(x + thin)} ${round(y + thin)}` +
        `L${round(x)} ${round(y + size)}L${round(x - thin)} ${round(y + thin)}` +
        `L${round(x - size)} ${round(y)}L${round(x - thin)} ${round(y - thin)}Z`
    )
}

export function leafPath(x: number, y: number, size: number, turn: number): string {
    if (size <= 0.3) return ''
    const angle = (turn * Math.PI) / 180
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const at = (u: number, v: number) =>
        `${round(x + u * cos - v * sin)} ${round(y + u * sin + v * cos)}`
    const half = size / 2
    const wide = size * 0.32
    return `M${at(-half, 0)}Q${at(0, -wide)} ${at(half, 0)}Q${at(0, wide)} ${at(-half, 0)}Z`
}

export function dot(x: number, y: number, r: number): string {
    if (r <= 0) return ''
    return `M${round(x - r)} ${round(y)}a${round(r)} ${round(r)} 0 1 0 ${round(r * 2)} 0a${round(r)} ${round(r)} 0 1 0 ${round(-r * 2)} 0`
}

// A circle, to be stroked.
export function loopOf(centre: Point, r: number): string {
    return `M${round(centre.x - r)} ${round(centre.y)}a${round(r)} ${round(r)} 0 1 0 ${round(r * 2)} 0a${round(r)} ${round(r)} 0 1 0 ${round(-r * 2)} 0`
}

// The outline of a piece or card on the table, spread out by `grow`.
export function loop(centre: Point, outline: Outline, view: BoardView, grow: number): string {
    if (outline.kind === 'round') {
        const rx = outline.reach + grow
        const ry = rx * view.tilt
        return `M${round(centre.x - rx)} ${round(centre.y)}a${round(rx)} ${round(ry)} 0 1 0 ${round(rx * 2)} 0a${round(rx)} ${round(ry)} 0 1 0 ${round(-rx * 2)} 0`
    }
    return polygon(cardRim(centre, outline, view, grow))
}

// A card's outline on the table, spread out by `grow`: its corners rounded by how far it has spread,
// turned as the card lies and laid back with the table.
function cardRim(centre: Point, outline: Card, view: BoardView, grow: number): Point[] {
    const halfWidth = outline.width / 2 + grow
    const halfHeight = outline.height / 2 + grow
    const corner = Math.min(halfWidth, halfHeight, 6 + grow)
    const turn = (outline.turn * Math.PI) / 180
    const corners = [
        { x: halfWidth - corner, y: -halfHeight + corner, from: -Math.PI / 2 },
        { x: halfWidth - corner, y: halfHeight - corner, from: 0 },
        { x: -halfWidth + corner, y: halfHeight - corner, from: Math.PI / 2 },
        { x: -halfWidth + corner, y: -halfHeight + corner, from: Math.PI }
    ]
    return corners.flatMap(({ x, y, from }) =>
        Array.from({ length: 5 }, (_, step) => {
            const angle = from + (step / 4) * (Math.PI / 2)
            const px = x + corner * Math.cos(angle)
            const py = y + corner * Math.sin(angle)
            return {
                x: centre.x + px * Math.cos(turn) - py * Math.sin(turn),
                y: centre.y + (px * Math.sin(turn) + py * Math.cos(turn)) * view.tilt
            }
        })
    )
}

// `count` points spaced evenly round the outline of a piece or card, spread out by `grow`.
export function rim(
    centre: Point,
    outline: Outline,
    view: BoardView,
    grow: number,
    count: number
): Point[] {
    const way =
        outline.kind === 'round'
            ? Array.from({ length: 64 }, (_, step) =>
                  onTable(centre, outline.reach + grow, (step / 64) * Math.PI * 2, view)
              )
            : cardRim(centre, outline, view, grow)
    const lengths = way.map((point, index) => {
        const next = way[(index + 1) % way.length] ?? point
        return Math.hypot(next.x - point.x, next.y - point.y)
    })
    const whole = lengths.reduce((sum, length) => sum + length, 0)
    let side = 0
    let passed = 0
    return Array.from({ length: count }, (_, index) => {
        const target = (index / count) * whole
        while (side < way.length - 1 && passed + (lengths[side] ?? 0) < target) {
            passed += lengths[side] ?? 0
            side++
        }
        const from = way[side] ?? centre
        const to = way[(side + 1) % way.length] ?? from
        const along = (target - passed) / (lengths[side] || 1)
        return { x: from.x + (to.x - from.x) * along, y: from.y + (to.y - from.y) * along }
    })
}

// A point on the table round `at`: `r` out at `angle`, laid back with the table.
export function onTable(at: Point, r: number, angle: number, view: BoardView): Point {
    return { x: at.x + r * Math.cos(angle), y: at.y + r * Math.sin(angle) * view.tilt }
}

// The outline at a share of its size.
export function scaled(outline: Outline, share: number): Outline {
    return outline.kind === 'round'
        ? { ...outline, reach: outline.reach * share }
        : { ...outline, width: outline.width * share, height: outline.height * share }
}

// Where a thing's own points come on the board, with its middle at `at`, turned by `turn` and sized.
export function placer(at: Point, turn: number, size = 1): (x: number, y: number) => Point {
    const cos = Math.cos(turn) * size
    const sin = Math.sin(turn) * size
    return (x, y) => ({ x: at.x + x * cos - y * sin, y: at.y + x * sin + y * cos })
}

export function outlineReach(outline: Outline): number {
    return outline.kind === 'round' ? outline.reach : Math.min(outline.width, outline.height) / 2
}

// When a piece eased along its way by `ease` passes `along` of it, as a share of its time.
export function passing(ease: (t: number) => number, along: number): number {
    let low = 0
    let high = 1
    for (let step = 0; step < 16; step++) {
        const middle = (low + high) / 2
        if (ease(middle) < along) low = middle
        else high = middle
    }
    return (low + high) / 2
}

export function midpoint(a: Point, b: Point): Point {
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

// A flavour's own shapes by name: its inks in the order they are drawn, and each one's number.
export function kit<Part extends string>(inks: Readonly<Record<Part, Ink>>) {
    const names: readonly string[] = Object.keys(inks)
    return { inks: Object.values<Ink>(inks), at: (part: Part) => names.indexOf(part) }
}

// How far through a stretch of time `t` is, held to between 0 and 1.
export function through(t: number, start: number, time: number): number {
    return Math.max(0, Math.min(1, (t - start) / time))
}

// Up from nothing and back again over 0 to 1.
export function swell(u: number): number {
    return Math.sin(Math.PI * Math.max(0, Math.min(1, u)))
}

// Out to its place and a little past it, then back.
export function spring(u: number): number {
    if (u <= 0) return 0
    if (u >= 1) return 1
    return 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2
}

// Slow, fast, slow.
export function eased(v: number): number {
    return v < 0.5 ? 2 * v * v : 1 - (-2 * v + 2) ** 2 / 2
}

export function polygon(points: readonly Point[]): string {
    if (points.length < 3) return ''
    return `M${points.map(({ x, y }) => `${round(x)} ${round(y)}`).join('L')}Z`
}

export function polyline(points: readonly Point[]): string {
    if (points.length < 2) return ''
    return `M${points.map(({ x, y }) => `${round(x)} ${round(y)}`).join('L')}`
}

// A ribbon through points, `width` wide at its first and tapering to its last.
export function ribbon(points: readonly Point[], width: number): string {
    const left: Point[] = []
    const right: Point[] = []
    points.forEach((point, index) => {
        const before = points[index - 1] ?? point
        const after = points[index + 1] ?? point
        const length = Math.hypot(after.x - before.x, after.y - before.y) || 1
        const half = (width / 2) * (1 - index / Math.max(1, points.length - 1))
        const nx = (-(after.y - before.y) / length) * half
        const ny = ((after.x - before.x) / length) * half
        left.push({ x: point.x + nx, y: point.y + ny })
        right.push({ x: point.x - nx, y: point.y - ny })
    })
    return polygon([...left, ...right.reverse()])
}

// A star cut like a gem: each of its arms in a lit half and a shaded one.
export function cutStar(
    at: Point,
    outer: number,
    inner: number,
    points: number,
    turn: number,
    // Lying on the table, as far as it is tilted, rather than facing the viewer.
    tilt = 1
): { lit: string; shaded: string } {
    if (outer <= 0.6) return { lit: '', shaded: '' }
    const corner = (index: number): Point => {
        const angle = turn + (index / (points * 2)) * Math.PI * 2
        const short = points % 4 === 0 && points > 4 && index % 4 === 2 ? 0.66 : 1
        const r = index % 2 === 0 ? outer * short : inner
        return { x: at.x + r * Math.cos(angle), y: at.y + r * Math.sin(angle) * tilt }
    }
    let lit = ''
    let shaded = ''
    for (let arm = 0; arm < points; arm++) {
        const tip = corner(arm * 2)
        lit += polygon([at, corner(arm * 2 - 1), tip])
        shaded += polygon([at, tip, corner(arm * 2 + 1)])
    }
    return { lit, shaded }
}

// A flat ring on the table, seen as the table is tilted: `inner` to `outer` from its centre.
export function band(at: Point, outer: number, inner: number, view: BoardView): string {
    if (outer <= 0.5) return ''
    const STEPS = 40
    const circle = (r: number) =>
        Array.from({ length: STEPS }, (_, step) => {
            const angle = (step / STEPS) * Math.PI * 2
            return { x: at.x + r * Math.cos(angle), y: at.y + r * Math.sin(angle) * view.tilt }
        })
    // The hole goes round the other way, so it is left unfilled.
    return polygon(circle(outer)) + (inner > 0.5 ? polygon(circle(inner).reverse()) : '')
}

export function easeOut(t: number): number {
    return 1 - (1 - t) ** 2
}

export function easeIn(t: number): number {
    return t * t
}

export function round(value: number): number {
    return Math.round(value * 10) / 10
}

// The same scatter every time a step plays, so a replay looks as the move did.
export function seeded(seed: number): () => number {
    let state = (Math.abs(Math.floor(seed)) % 2147483646) + 1
    return () => {
        state = (state * 16807) % 2147483647
        return (state - 1) / 2147483646
    }
}

// A drop of light, fire or water, its point up, `size` from its middle to its tip.
export function drop(at: Point, size: number): string {
    if (size <= 0.4) return ''
    const { x, y } = at
    const w = size * 0.52
    return (
        `M${round(x)} ${round(y - size)}` +
        `C${round(x + w * 0.35)} ${round(y - size * 0.35)} ${round(x + w)} ${round(y)} ${round(x + w)} ${round(y + size * 0.28)}` +
        `C${round(x + w)} ${round(y + size * 0.92)} ${round(x - w)} ${round(y + size * 0.92)} ${round(x - w)} ${round(y + size * 0.28)}` +
        `C${round(x - w)} ${round(y)} ${round(x - w * 0.35)} ${round(y - size * 0.35)} ${round(x)} ${round(y - size)}Z`
    )
}

export function heart(at: Point, size: number, turn: number): string {
    if (size <= 0.4) return ''
    const points = Array.from({ length: 18 }, (_, index) => {
        const a = (index / 18) * Math.PI * 2
        const x = (16 * Math.sin(a) ** 3 * size) / 17
        const y =
            (-(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) *
                size) /
            17
        return {
            x: at.x + x * Math.cos(turn) - y * Math.sin(turn),
            y: at.y + x * Math.sin(turn) + y * Math.cos(turn)
        }
    })
    return polygon(points)
}
