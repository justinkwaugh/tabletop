import backUrl from '../images/card-back.webp'
import { cardRules } from './cardRules.js'

// How a card's back is drawn: the tarot's, or, with the minimal faces and a title's emblem
// (cardRules.backEmblem), white or black with the emblem in the middle, as the faces are light
// or dark, or a title's own (cardRules.back), the same on both.
export type BackLook = 'tarot' | 'light' | 'dark'

// The minimal faces' card and ink, which the minimal backs are.
export const BACK_PAPER: Record<Exclude<BackLook, 'tarot'>, string> = {
    light: '#f6f2e7',
    dark: '#1c1a17'
}
// The pale line just inside a black back's edge, as a dark face has, and how wide the emblem is
// across the back.
export const BACK_EDGE = '#f6f2e7'
export const EMBLEM_SHARE = 0.66

// The back's look for the faces shown: 'tarot' for the art, 'light' or 'dark' for the minimal
// faces.
export function backLook(faces: 'tarot' | 'light' | 'dark'): BackLook {
    return faces !== 'tarot' && (cardRules.back || cardRules.backEmblem) ? faces : 'tarot'
}

// A minimal back, light or dark, drawn in a title's colours round its emblem: one colour all
// over, or two either side of a slash from the card's top right corner to its bottom left, or
// either side of its bolt (`split`); the emblem's ring drawn again in two colours split along the
// slash (`inner`, its inside edge, as a share of its radius); an ink line round the ring; a band
// round the ring (`halo`) joined with the bolt's outline, as one shape; a bolt of lightning
// behind the emblem; and an edge round the card (`edgeLine`, its width, a tarot card being 140
// across, in ink or `edgeColor`).
export type BackDesign = {
    fill: string | readonly [string, string]
    split?: readonly [string, string]
    ring?: { colors: readonly [string, string]; inner: number }
    ringLine?: boolean
    halo?: { color: string; width: number }
    bolt?: Bolt
    edgeLine?: number
    edgeColor?: string
}

// A bolt of lightning down a card, in a tarot card's units (140 by 240): its middle line from
// top to foot, ending at the arrowhead's tip, and its half-width at each point before the tip;
// the arrowhead, barbed as the Zarcana badge's, its barbs `length` back from the tip and `spread`
// either side, its shaft `shaft` either side at the neck; its colour, and its outline.
export type Bolt = {
    points: readonly (readonly [number, number])[]
    widths: readonly number[]
    arrow: { length: number; spread: number; shaft: number }
    color: string
    outline: { color: string; width: number }
}

type Point = readonly [number, number]

function unitOf(x: number, y: number): Point {
    const length = Math.hypot(x, y)
    return [x / length, y / length]
}

// A line widened either side, its corners mitred: offset along the bisector of the two
// segments' normals, as far as keeps the width.
function widened(points: readonly Point[], widths: readonly number[]): [Point[], Point[]] {
    const left: Point[] = []
    const right: Point[] = []
    points.forEach(([x, y], index) => {
        const normals: Point[] = []
        const before = points[index - 1]
        const after = points[index + 1]
        if (before) {
            const [dx, dy] = unitOf(x - before[0], y - before[1])
            normals.push([dy, -dx])
        }
        if (after) {
            const [dx, dy] = unitOf(after[0] - x, after[1] - y)
            normals.push([dy, -dx])
        }
        const [nx, ny] = unitOf(
            normals.reduce((sum, [n]) => sum + n, 0),
            normals.reduce((sum, [, n]) => sum + n, 0)
        )
        const first = normals[0] ?? [nx, ny]
        const width = (widths[index] ?? 0) / Math.max(0.25, nx * first[0] + ny * first[1])
        left.push([x + nx * width, y + ny * width])
        right.push([x - nx * width, y - ny * width])
    })
    return [left, right]
}

// The bolt's outline, as SVG polygon points in a tarot card's units: its body, narrowing to the
// neck, and the barbed arrowhead to its tip.
export function boltShape(bolt: Bolt): string {
    const tip = bolt.points.at(-1)
    const last = bolt.points.at(-2)
    if (!tip || !last) return ''
    const [dx, dy] = unitOf(tip[0] - last[0], tip[1] - last[1])
    const [nx, ny] = [dy, -dx]
    const at = (back: number, side: number): Point => [
        tip[0] - dx * back + nx * side,
        tip[1] - dy * back + ny * side
    ]
    const { length, spread, shaft } = bolt.arrow
    const notch = length * 0.62
    const [left, right] = widened(
        [...bolt.points.slice(0, -1), at(notch, 0)],
        [...bolt.widths, shaft]
    )
    const head = [at(notch, shaft), at(length, spread), tip, at(length, -spread), at(notch, -shaft)]
    const round = (value: number) => Math.round(value * 100) / 100
    return [...left.slice(0, -1), ...head, ...right.slice(0, -1).reverse()]
        .map(([x, y]) => `${round(x)},${round(y)}`)
        .join(' ')
}

// The side of a card above its bolt (up and to the left), as polygon points, for a split fill.
export function aboveBolt(bolt: Bolt): string {
    return [...bolt.points, [-20, 260], [-20, -20]].map(([x, y]) => `${x},${y}`).join(' ')
}

// The tarot's back as a CSS background, for the piles and hands drawn in HTML; the minimal backs
// are drawn by CardBack.
export function tarotBackground(): string {
    return `url(${backUrl}) center / cover`
}
