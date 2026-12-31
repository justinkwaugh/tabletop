import type { Point } from '@tabletop/common'
import type { Ink } from './drawnEffect.js'
import { cutStar, dot, placer, polygon, polyline } from './shapes.js'
import { GOLD_BAR, GOLD_EDGE } from './tones.js'

// Things the cards show, that their flavours bring to the table.

const STEEL_EDGE = '#2a3148'
export const SWORD_INKS = {
    grip: { fill: '#4c1a1c', stroke: '#1e0a0c', width: 0.8 },
    gripLit: { fill: '#8a3a34' },
    wire: { stroke: '#e0b04a', width: 0.8 },
    gold: { fill: '#b9781a', stroke: GOLD_EDGE, width: 0.8 },
    goldLit: { fill: '#f3c552' },
    goldShine: { fill: '#fff4c4' },
    steel: { fill: '#8f9bb6', stroke: STEEL_EDGE, width: 0.8 },
    steelLit: { fill: '#dfe7f5' },
    fuller: { fill: '#626d8c' },
    honed: { fill: '#ffffff' },
    gleam: { fill: '#ffffff' },
    jewel: { fill: '#c4182e', stroke: '#4a0812', width: 0.6 }
} as const satisfies Record<string, Ink>
export const SWORD_PARTS = [
    'grip',
    'gripLit',
    'wire',
    'gold',
    'goldLit',
    'goldShine',
    'steel',
    'steelLit',
    'fuller',
    'honed',
    'gleam',
    'jewel'
] as const
export type Sword = Record<(typeof SWORD_PARTS)[number], string>

export function noSword(): Sword {
    return {
        grip: '',
        gripLit: '',
        wire: '',
        gold: '',
        goldLit: '',
        goldShine: '',
        steel: '',
        steelLit: '',
        fuller: '',
        honed: '',
        gleam: '',
        jewel: ''
    }
}

// Down one side of the blade from its point: how far back, and how far out.
const BLADE = [
    [0, 0],
    [-3, 1.1],
    [-8, 2.5],
    [-15, 3.4],
    [-40, 4],
    [-70, 4.7]
] as const
// Along one arm of the guard, from its middle: back, out, and how thick there. It bows towards the
// blade and swells at its end.
const GUARD = [
    [-73.5, 0, 3.4],
    [-73.3, 4, 2.6],
    [-72.6, 8, 1.9],
    [-71, 12, 1.6],
    [-68.6, 15, 1.7],
    [-66.6, 16.6, 2.3],
    [-65, 17.2, 0.8]
] as const
const POMMEL = -96

function guardArm(place: (x: number, y: number) => Point, side: number, from: number, to: number) {
    const edge = (sign: number) => GUARD.map(([x, y, thick]) => place(x + sign * thick, y * side))
    const fore = edge(to)
    const aft = edge(from)
    return polygon([...fore, ...aft.reverse()])
}

// A sword pointing along `turn`, its point at `tip`, about a hundred long at a size of 1; `gleam` is
// how far a glint of light has run up its blade, from the guard to its point.
export function sword(tip: Point, turn: number, size: number, gleam = 1): Sword {
    if (size <= 0.05) return noSword()
    const place = placer(tip, turn, size)
    const shape = (points: readonly (readonly [number, number])[]) =>
        polygon(points.map(([x, y]) => place(x, y)))
    // The side of it that faces up the screen is the lit one.
    const up = Math.cos(turn) >= 0 ? -1 : 1
    const pommel = place(POMMEL, 0)
    const shone = place(POMMEL + 0.8, up * 1.6)
    const wrap = Array.from({ length: 6 }, (_, index) => {
        const a = place(-78.5 - index * 2.6, -2.5)
        const b = place(-80.3 - index * 2.6, 2.5)
        return `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`
    })
    const from = -70 + 62 * gleam
    return {
        grip: shape([
            [-76, -2.5],
            [-84, -3.1],
            [-93, -2.2],
            [-93, 2.2],
            [-84, 3.1],
            [-76, 2.5]
        ]),
        gripLit: shape([
            [-76, up * 0.4],
            [-93, up * 0.3],
            [-93, up * 1.5],
            [-84, up * 2.2],
            [-76, up * 1.7]
        ]),
        wire: wrap.join(''),
        gold:
            guardArm(place, 1, -1, 1) +
            guardArm(place, -1, -1, 1) +
            dot(pommel.x, pommel.y, 4.3 * size),
        goldLit:
            guardArm(place, 1, 0.05, 0.8) +
            guardArm(place, -1, 0.05, 0.8) +
            dot(shone.x, shone.y, 2.5 * size),
        goldShine:
            guardArm(place, up, 0.45, 0.72) +
            shape([
                [-75.4, 0],
                [-73, up * 1.6],
                [-71, 0],
                [-73, up * -0.6]
            ]),
        steel: shape([...BLADE, ...BLADE.map(([x, y]) => [x, -y] as const).toReversed()]),
        steelLit: shape([...BLADE.map(([x, y]) => [x, y * up * 0.94] as const), [-70, 0]]),
        fuller: shape([
            [-70, -1.15],
            [-34, -0.8],
            [-24, 0],
            [-34, 0.8],
            [-70, 1.15]
        ]),
        honed:
            shape([
                ...BLADE.map(([x, y]) => [x, y * up * 0.94] as const),
                ...BLADE.map(([x, y]) => [x, y * up * 0.72] as const).toReversed()
            ]) +
            shape([
                [-68, up * -1.2],
                [-32, up * -0.85],
                [-68, up * -1.75]
            ]),
        gleam:
            gleam > 0 && gleam < 1
                ? shape([
                      [from, -3.6],
                      [from + 7, -3.4],
                      [from + 2, 3.4],
                      [from - 5, 3.6]
                  ])
                : '',
        jewel: dot(pommel.x, pommel.y, 1.7 * size)
    }
}

// All of a sword as one shape, for its shadow.
export function swordShape(tip: Point, turn: number, size: number): string {
    const { steel, gold, grip } = sword(tip, turn, size)
    return steel + gold + grip
}

export const STAFF_INKS = {
    pole: { fill: '#c98a1c', stroke: GOLD_EDGE, width: 1.1, under: true },
    poleLit: { fill: '#ffe48a', under: true },
    cross: { fill: '#c98a1c', stroke: GOLD_EDGE, width: 1.1 },
    crossLit: { fill: '#f6cc55' },
    crossShine: { fill: '#fff6cf' }
} as const satisfies Record<string, Ink>
export const STAFF_PARTS = ['pole', 'poleLit', 'cross', 'crossLit', 'crossShine'] as const
export type Staff = Record<(typeof STAFF_PARTS)[number], string>

// The Hierophant's staff standing on `foot`, `tall` to its top, with the three bars of its cross
// across its head, the lowest the widest.
export function staff(foot: Point, tall: number, size: number): Staff {
    if (size <= 0.05) return { pole: '', poleLit: '', cross: '', crossLit: '', crossShine: '' }
    const top = { x: foot.x, y: foot.y - tall }
    const place = placer(top, 0, size)
    const shape = (points: readonly (readonly [number, number])[]) =>
        polygon(points.map(([x, y]) => place(x, y)))
    const long = tall / size
    // Each bar waisted at the pole and flared at its ends, with a bead on each.
    const bar = (y: number, half: number, thick: number, from: number) =>
        shape([
            [-half, y + from * thick * 1.25],
            [-half * 0.5, y + from * thick * 0.75],
            [0, y + from * thick],
            [half * 0.5, y + from * thick * 0.75],
            [half, y + from * thick * 1.25],
            [half, y + thick * 1.25 * (from < 0 ? 1 : 0)],
            [half * 0.5, y + thick * 0.75 * (from < 0 ? 1 : 0)],
            [0, y + thick * (from < 0 ? 1 : 0)],
            [-half * 0.5, y + thick * 0.75 * (from < 0 ? 1 : 0)],
            [-half, y + thick * 1.25 * (from < 0 ? 1 : 0)]
        ])
    const bars = [
        [11, 12],
        [22, 18],
        [33.5, 24.5]
    ] as const
    const beads = bars.flatMap(([y, half]) => [place(-half - 1.4, y), place(half + 1.4, y)])
    const crown = place(0, 1.5)
    const knop = place(0, 45)
    const upper = (y: number, half: number) =>
        shape([
            [-half, y - 2.6],
            [-half * 0.5, y - 1.5],
            [0, y - 2],
            [half * 0.5, y - 1.5],
            [half, y - 2.6],
            [half, y],
            [-half, y]
        ])
    return {
        pole: shape([
            [-2.4, 46],
            [2.4, 46],
            [2, long - 6],
            [0, long],
            [-2, long - 6]
        ]),
        poleLit: shape([
            [-1.5, 46],
            [0, 46],
            [0, long - 6],
            [-1.3, long - 7]
        ]),
        cross:
            shape([
                [-2.4, 2],
                [2.4, 2],
                [2.4, 47],
                [-2.4, 47]
            ]) +
            bars.map(([y, half]) => bar(y, half, 2.5, -1)).join('') +
            beads.map(({ x, y }) => dot(x, y, 3.1 * size)).join('') +
            dot(crown.x, crown.y, 3.6 * size) +
            shape([
                [-3, 42],
                [3, 42],
                [5.4, 45],
                [3, 48],
                [-3, 48],
                [-5.4, 45]
            ]),
        crossLit:
            shape([
                [-1.5, 3],
                [0.2, 3],
                [0.2, 46],
                [-1.5, 46]
            ]) +
            bars.map(([y, half]) => upper(y, half)).join('') +
            [...beads, crown]
                .map(({ x, y }) => dot(x - 0.6 * size, y - 0.6 * size, 2 * size))
                .join('') +
            dot(knop.x - 1.2 * size, knop.y - 0.8 * size, 1.9 * size),
        crossShine: [...beads, crown]
            .map(({ x, y }) => dot(x - 1.1 * size, y - 1.1 * size, 0.8 * size))
            .join('')
    }
}

export const LANTERN_INKS = {
    bail: { stroke: '#17151f', width: 2.6 },
    bailLit: { stroke: '#7d7f96', width: 0.9 },
    glass: {
        fill: {
            round: { x: 0.5, y: 0.5, r: 0.62 },
            stops: [
                [0, '#fffbe0'],
                [0.4, '#ffdf6e'],
                [0.8, '#f0982a'],
                [1, '#a8500f']
            ]
        }
    },
    behind: { stroke: 'rgba(92, 44, 8, 0.75)', width: 1.3 },
    starShaded: { fill: '#ffc93f', stroke: '#b9630e', width: 0.7 },
    starLit: { fill: '#ffffff' },
    iron: { fill: '#24232f', stroke: '#0a090f', width: 0.9 },
    ironLit: { fill: '#777a92' },
    warm: { stroke: '#ffb347', width: 0.9 }
} as const satisfies Record<string, Ink>
export const LANTERN_PARTS = [
    'bail',
    'bailLit',
    'glass',
    'behind',
    'starShaded',
    'starLit',
    'iron',
    'ironLit',
    'warm'
] as const
export type Lantern = Record<(typeof LANTERN_PARTS)[number], string>

// Where the light burns in a lantern, down from its hook.
export const LANTERN_LIGHT = 32

// The Hermit's lantern as he carries it, of black iron under a domed cap, its tall windows lit by the
// six-pointed star burning in it; hung from `hook` and swung by `turn`.
export function lantern(hook: Point, turn: number, size: number): Lantern {
    if (size <= 0.05) {
        return {
            bail: '',
            bailLit: '',
            glass: '',
            behind: '',
            starShaded: '',
            starLit: '',
            iron: '',
            ironLit: '',
            warm: ''
        }
    }
    const place = placer(hook, turn, size)
    const curve = (points: readonly (readonly [number, number])[]) =>
        points.map(([x, y]) => place(x, y))
    const shape = (points: readonly (readonly [number, number])[]) => polygon(curve(points))
    // Round in plan, so its hoops sag towards the viewer.
    const hoop = (y: number, half: number, sag: number, from = -1, to = 1) =>
        Array.from({ length: 13 }, (_, step) => {
            const v = from + ((to - from) * step) / 12
            return [v * half, y + sag * Math.sqrt(Math.max(0, 1 - v * v))] as const
        })
    const slab = (y: number, half: number, deep: number, sag: number) =>
        shape([...hoop(y, half, -sag * 0.4), ...hoop(y + deep, half, sag).toReversed()])
    const dome = (half: number, low: number, high: number, from = -1, to = 1) =>
        Array.from({ length: 15 }, (_, step) => {
            const v = from + ((to - from) * step) / 14
            return [v * half, low - (low - high) * (1 - Math.abs(v) ** 2.6)] as const
        })
    const bail = polyline(
        curve([
            [-6.4, 11.5],
            ...Array.from({ length: 13 }, (_, step) => {
                const angle = Math.PI + (step / 12) * Math.PI
                return [Math.cos(angle) * 6.8, 7.6 + Math.sin(angle) * 7.6] as const
            }),
            [6.4, 11.5]
        ])
    )
    const bar = (x: number, half: number) =>
        shape([
            [x - half, 21],
            [x + half, 21],
            [x + half, 45],
            [x - half, 45]
        ])
    const light = place(0, LANTERN_LIGHT)
    const star = cutStar(light, 8.6 * size, 4.9 * size, 6, -Math.PI / 2 + turn)
    const finial = place(0, 6.6)
    return {
        bail,
        bailLit: bail,
        glass: shape([...hoop(20, 11, 1), ...hoop(44, 11, 3).toReversed()]),
        behind: [-5.2, 5.2]
            .map((x) =>
                polyline(
                    curve([
                        [x, 21],
                        [x, 45]
                    ])
                )
            )
            .join(''),
        starShaded: star.shaded + star.lit,
        starLit: star.lit,
        iron:
            bar(-10.4, 1.5) +
            bar(10.4, 1.5) +
            slab(43.5, 12.6, 3.6, 3) +
            shape([
                [-9.5, 49],
                [9.5, 49],
                [11, 53],
                [-11, 53]
            ]) +
            dot(finial.x, finial.y, 2.3 * size) +
            shape([...dome(11.5, 18.5, 8.5), [11.5, 19.5], [-11.5, 19.5]]) +
            slab(18, 14.6, 2.6, 2.6),
        ironLit:
            shape([
                ...dome(9.6, 17, 10, -0.92, -0.2),
                ...dome(8.2, 17, 11.8, -0.86, -0.2).toReversed()
            ]) +
            shape([
                ...hoop(18.6, 14, 1.4, -0.95, -0.1),
                ...hoop(19.5, 14, 1.4, -0.95, -0.1).toReversed()
            ]) +
            shape([
                ...hoop(44.6, 12, 2, -0.95, -0.1),
                ...hoop(45.7, 12, 2, -0.95, -0.1).toReversed()
            ]) +
            shape([
                [-11.4, 23],
                [-10.7, 23],
                [-10.7, 43],
                [-11.4, 43]
            ]),
        warm:
            polyline(curve(hoop(21.6, 10, 2.4))) +
            polyline(
                curve([
                    [-8.9, 24],
                    [-8.9, 43]
                ])
            ) +
            polyline(
                curve([
                    [8.9, 24],
                    [8.9, 43]
                ])
            ) +
            polyline(curve(hoop(43.2, 9, 1.6)))
    }
}

export const TRUMPET_INKS = {
    cloth: { fill: '#fffdf5', stroke: '#3a2a20', width: 1.2 },
    cross: { fill: '#d5232f' },
    tube: { fill: GOLD_BAR, stroke: GOLD_EDGE, width: 1.3 },
    bell: { fill: '#7a4a0c', stroke: GOLD_EDGE, width: 1.3 },
    shine: { stroke: '#fff8d8', width: 1.5 }
} as const satisfies Record<string, Ink>
export const TRUMPET_PARTS = ['cloth', 'cross', 'tube', 'bell', 'shine'] as const
export type Trumpet = Record<(typeof TRUMPET_PARTS)[number], string>

// Judgement's trumpet from its mouthpiece at `lips`, sounding along `turn`, with its banner of the
// red cross hung from it and waving; about ninety long at a size of 1.
export function trumpet(lips: Point, turn: number, size: number, wave: number): Trumpet {
    if (size <= 0.05) return { cloth: '', cross: '', tube: '', bell: '', shine: '' }
    const place = placer(lips, turn, size)
    // The banner hangs plumb from the tube, square whichever way the trumpet lies.
    const drop = (along: number, down: number): Point => {
        const from = place(18 + along * 32, 2.5)
        return {
            x: from.x + Math.sin(wave + along * 3 + down * 2) * 3.5 * down * size,
            y: from.y + down * 34 * size
        }
    }
    const patch = (a: number, b: number, c: number, d: number) =>
        polygon([
            ...[0, 0.33, 0.67, 1].map((v) => drop(a + (b - a) * v, c)),
            ...[0, 0.33, 0.67, 1].map((v) => drop(b, c + (d - c) * v)),
            ...[0, 0.33, 0.67, 1].map((v) => drop(b + (a - b) * v, d)),
            ...[0, 0.33, 0.67, 1].map((v) => drop(a, d + (c - d) * v))
        ])
    const side = (sign: number) =>
        [
            [0, 1.8],
            [58, 2.6],
            [72, 5],
            [82, 9.5],
            [89, 16]
        ].map(([x = 0, y = 0]) => place(x, y * sign))
    const mouth = Array.from({ length: 18 }, (_, step) => {
        const angle = (step / 18) * Math.PI * 2
        return place(89 + Math.cos(angle) * 4.4, Math.sin(angle) * 16)
    })
    const from = place(6, -0.6)
    const to = place(66, -1.2)
    return {
        cloth: patch(0, 1, 0, 1),
        cross: patch(0.4, 0.6, 0.02, 0.98) + patch(0.02, 0.98, 0.38, 0.6),
        tube:
            polygon([...side(-1), ...side(1).reverse()]) +
            polygon([place(-3, -3.4), place(1, -3.4), place(1, 3.4), place(-3, 3.4)]),
        bell: polygon(mouth),
        shine: `M${from.x.toFixed(1)} ${from.y.toFixed(1)}L${to.x.toFixed(1)} ${to.y.toFixed(1)}`
    }
}
