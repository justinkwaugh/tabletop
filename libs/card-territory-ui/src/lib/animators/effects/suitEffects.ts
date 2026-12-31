import type { Point } from '@tabletop/common'
import { TEMPO } from '../tempo.js'
import type { DrawnEffect, Ink } from './drawnEffect.js'
import { GARLAND_INKS, leaf, LEAF_EDGE } from './foliage.js'
import {
    crescent,
    cutStar,
    dot,
    drop,
    eased,
    easeIn,
    easeOut,
    kit,
    loop,
    onTable,
    type Outline,
    outlineReach,
    passing,
    polygon,
    polyline,
    ribbon,
    rim,
    seeded,
    sparkle,
    streak,
    swell,
    through
} from './shapes.js'
import { halo, ringInks } from './tones.js'
import { noSword, sword, SWORD_INKS, SWORD_PARTS, swordShape } from './wares.js'

// The suits' own flavours, after their emblems:
// - a sword flies from each minion to what it attacks, and sinks into it in a burst of sparks;
// - a rod sprouts: a vine grows along the way a piece or card goes, and sheds its leaves;
// - a cup's new piece or card lands in a crown of water, and ripples spread over the table;
// - a coin is tossed onto a territory it grows, the coin its cards show, for the new card to cover, and
//   a pentagram traced round a pyramid it grows.

// How long a sword flies, which the move waits for before the blow lands.
export const STRIKE = 0.2 * TEMPO
const STUCK = 0.12 * TEMPO
const DRAWN = 0.14 * TEMPO
const BURST = 0.32 * TEMPO
const SLASH = 0.18 * TEMPO
const SPARKS = 0.42 * TEMPO
const CHARGE = 0.36 * TEMPO

// A minion flashing its power's ring as it acts.
export type Charge = { at: Point; outline: Outline; color: string }

export function charged(charges: readonly Charge[]): DrawnEffect {
    const { inks, at: part } = kit({
        glow: { stroke: charges[0]?.color ?? '#ffffff', width: 9, under: true },
        ring: { stroke: '#fffaf0', width: 2.4, under: true }
    })
    return {
        kind: 'drawn',
        length: CHARGE,
        inks,
        draw(t, pen, view) {
            const u = t / CHARGE
            const spread =
                u > 0 && u < 1
                    ? charges
                          .map(({ at, outline }) => loop(at, outline, view, 3 + 24 * easeOut(u)))
                          .join('')
                    : ''
            pen(part('glow'), spread, 0.75 * (1 - u), 9 - 5 * u)
            pen(part('ring'), spread, 1 - u, 2.6 - 1.6 * u)
        }
    }
}

export type Strike = {
    kind: 'strike'
    // Where each sword flies from, and the middle of what it strikes.
    from: Point[]
    to: Point
    outline: Outline
    base: Point
    // Several swords one after another, this long apart, rather than all at once.
    stagger?: number
}

// When the last of a sword's blades lands.
export function strikeLead({ from, stagger = 0 }: Strike): number {
    return STRIKE + Math.max(0, from.length - 1) * stagger
}

export function strike(effect: Strike): DrawnEffect {
    const { from, to, base, outline, stagger = 0 } = effect
    const lead = strikeLead(effect)
    const reach = Math.min(48, outlineReach(outline) * 0.9 + 4)
    const { inks, at: part } = kit({
        ...ringInks('220, 60, 40', '#fff0dc'),
        flash: { fill: halo('255, 120, 60', 0.95) },
        trail: { fill: 'rgba(255, 150, 110, 0.6)' },
        trailLight: { fill: 'rgba(255, 250, 240, 0.9)' },
        swordShade: { fill: 'rgba(8, 4, 16, 0.3)', under: true },
        ...SWORD_INKS,
        cut: { fill: 'rgba(214, 40, 28, 0.85)' },
        cutLight: { fill: '#fffdf6' },
        burst: { fill: '#ff9d2e', stroke: '#8c2208', width: 0.9 },
        burstLit: { fill: '#fff6c8' },
        sparks: { fill: '#ffc14a', stroke: '#a8420c', width: 0.6 }
    })
    return {
        kind: 'drawn',
        length: lead + Math.max(BURST, SPARKS, STUCK + DRAWN),
        lead,
        inks,
        draw(t, pen, view) {
            const drawn = { trail: '', trailLight: '', swordShade: '' }
            const swords = noSword()
            let struck = { lit: '', shaded: '' }
            from.forEach((start, index) => {
                const since = t - index * stagger
                const flown = through(since, 0, STRIKE)
                const stuck = since - STRIKE
                const gone = through(stuck, STUCK, DRAWN)
                if (flown <= 0 || gone >= 1) return
                const turn = Math.atan2(to.y - start.y, to.x - start.x)
                const along = easeIn(flown)
                // Its point goes in a little past the middle of what it strikes, and it shivers.
                const deep = 13 * through(stuck, 0, 0.03 * TEMPO)
                const shiver =
                    stuck > 0 ? 0.05 * Math.sin(stuck * 95) * (1 - through(stuck, 0, STUCK)) : 0
                const tip = {
                    x: start.x + (to.x - start.x) * along + Math.cos(turn) * deep,
                    y: start.y + (to.y - start.y) * along + Math.sin(turn) * deep
                }
                const size = (0.45 + 0.6 * easeOut(through(flown, 0, 0.5))) * (1 - 0.7 * gone)
                // Light runs up the blade as it goes.
                const each = sword(tip, turn + shiver, size, through(since, 0, STRIKE * 1.3))
                for (const name of SWORD_PARTS) swords[name] += each[name]
                const above = 5 + 9 * swell(flown) * view.rise
                drawn.swordShade += swordShape({ x: tip.x + 4, y: tip.y + above }, turn, size)
                if (flown < 1) {
                    const tail = Math.max(0, along - 0.5)
                    drawn.trail += streak(start, to, tail, along, 17)
                    drawn.trailLight += streak(start, to, Math.max(0, along - 0.36), along, 6)
                }
                // Each but the last strikes a small light of its own.
                const hit = stuck / (0.16 * TEMPO)
                if (index < from.length - 1 && hit > 0 && hit < 1) {
                    const star = cutStar(to, 13 + 17 * hit, 5 * (1 - hit), 8, index)
                    struck = { lit: struck.lit + star.lit, shaded: struck.shaded + star.shaded }
                }
            })
            for (const name of ['trail', 'trailLight', 'swordShade'] as const)
                pen(part(name), drawn[name])
            for (const name of SWORD_PARTS) pen(part(name), swords[name])

            const after = t - lead
            const burst = after / BURST
            const lit = burst > 0 && burst < 1
            const size = lit ? 20 + 30 * easeOut(burst) : 0
            const star = cutStar(to, size, size * 0.3, 8, 0.25 + burst * 0.5)
            pen(part('burst'), struck.shaded + star.shaded, lit ? 1 - burst ** 2 : 1)
            pen(part('burstLit'), struck.lit + star.lit, lit ? 1 - burst ** 2 : 1)
            pen(part('flash'), lit ? dot(to.x, to.y, size * 1.6) : '', 1 - burst)
            // The cut, swept across what it strikes as it lands.
            const sweep = (after + STRIKE * 0.25) / SLASH
            pen(part('cut'), crescent(to, reach, sweep, 21), 1 - Math.max(0, burst))
            pen(part('cutLight'), crescent(to, reach, sweep, 10), 1 - Math.max(0, burst) ** 2)
            const ring = lit ? loop(base, outline, view, 5 + 34 * easeOut(burst)) : ''
            pen(part('ring'), ring, 0.8 * (1 - burst))
            pen(part('ringLight'), ring, 1 - burst)

            const spark = after / SPARKS
            let sparks = ''
            for (let index = 0; index < 15 && spark > 0 && spark < 1; index++) {
                const turn = ((index + 0.37 * (index % 3)) / 15) * Math.PI * 2
                const place = (v: number) => {
                    const out = 8 + (40 + 13 * (index % 4)) * easeOut(v)
                    return {
                        x: to.x + out * Math.cos(turn),
                        y: to.y + out * Math.sin(turn) * 0.8 - 14 * swell(v) + 26 * v * v
                    }
                }
                sparks += ribbon(
                    [0, 1, 2, 3].map((lag) => place(Math.max(0, spark - lag * 0.05))),
                    (5 - (index % 3)) * (1 - spark)
                )
            }
            pen(part('sparks'), sparks)
        }
    }
}

export type Trail = {
    kind: 'trail'
    from: Point
    to: Point
    // Where the Chariot's first rod leaves it, the second going on from there.
    via?: Point
    // How wide a path the leaves fall along, and how long the piece takes on each leg.
    width: number
    time: number
    lift: number
}

const LEAF = 0.7 * TEMPO
const WITHER = 0.5 * TEMPO

export function trail(effect: Trail): DrawnEffect {
    const { from, to, via, width, time, lift } = effect
    const legs = via ? [[from, via] as const, [via, to] as const] : [[from, to] as const]
    const whole = time * legs.length
    // Each leg's vine, and the leaves that fall from the piece as it passes.
    const grown = legs.map(([start, end], leg) => {
        const long = Math.hypot(end.x - start.x, end.y - start.y) || 1
        const random = seeded(Math.round(long * 31) + 7 + leg)
        const count = Math.max(5, Math.round(long / 15))
        return {
            start,
            end,
            long,
            sprouts: Array.from({ length: count }, (_, index) => ({
                along: (index + 0.6) / count,
                side: index % 2 === 0 ? 1 : -1,
                size: 17 + 7 * random(),
                lean: 0.6 + 0.4 * random()
            })),
            falling: Array.from({ length: Math.max(7, Math.round(long / 14)) }, () => ({
                along: random(),
                side: (random() - 0.5) * width,
                drift: (random() - 0.5) * 34,
                turn: random() * Math.PI * 2,
                spin: (random() - 0.5) * 9,
                size: 13 + 7 * random(),
                gold: random() < 0.3
            }))
        }
    })
    const { inks, at: part } = kit({
        wash: { fill: 'rgba(120, 200, 100, 0.28)', under: true },
        bark: { stroke: '#2f1f0c', width: 7, under: true },
        stem: { stroke: '#7a5a28', width: 4, under: true },
        shaded: GARLAND_INKS.shaded,
        lit: GARLAND_INKS.lit,
        fallShaded: { fill: '#2f8a3f', stroke: LEAF_EDGE, width: 0.9 },
        fallLit: { fill: '#8ad05a', stroke: LEAF_EDGE, width: 0.6 },
        goldShaded: { fill: '#b98a1c', stroke: '#4a3306', width: 0.9 },
        goldLit: { fill: '#f0d24a', stroke: '#4a3306', width: 0.6 }
    })
    return {
        kind: 'drawn',
        length: whole + LEAF,
        inks,
        draw(t, pen, view) {
            const drawn = {
                wash: '',
                stem: '',
                shaded: '',
                lit: '',
                fallShaded: '',
                fallLit: '',
                goldShaded: '',
                goldLit: ''
            }
            const wither = through(t, whole + 0.05 * TEMPO, WITHER)
            grown.forEach(({ start, end, long, sprouts, falling }, leg) => {
                const since = t - leg * time
                if (since <= 0) return
                const head = eased(Math.min(1, since / time))
                const n = { x: -(end.y - start.y) / long, y: (end.x - start.x) / long }
                // The vine wanders either side of the way, and is drawn in again from where it began.
                const vine = (v: number) => {
                    const off = 7 * Math.sin(v * long * 0.055 + leg * 2) * Math.sin(Math.PI * v)
                    return {
                        x: start.x + (end.x - start.x) * v + n.x * off,
                        y: start.y + (end.y - start.y) * v + n.y * off
                    }
                }
                const tail = head * easeIn(wither)
                if (head > tail) {
                    drawn.wash += streak(start, end, tail, head, width * 0.7)
                    drawn.stem += polyline(
                        Array.from({ length: 25 }, (_, step) =>
                            vine(tail + ((head - tail) * step) / 24)
                        )
                    )
                }
                const way = Math.atan2(end.y - start.y, end.x - start.x)
                for (const { along, side, size, lean } of sprouts) {
                    const open = easeOut(through(head, along, 0.22))
                    const shut = through(tail, along - 0.12, 0.12)
                    const each = leaf(
                        vine(along),
                        size * open * (1 - shut),
                        way + side * (0.35 + lean * open)
                    )
                    drawn.shaded += each.shaded
                    drawn.lit += each.lit
                }
                for (const { along, side, drift, turn, spin, size, gold } of falling) {
                    const u = (since - passing(eased, along) * time) / LEAF
                    if (u <= 0 || u >= 1) continue
                    const at = {
                        x: start.x + (end.x - start.x) * along,
                        y: start.y + (end.y - start.y) * along
                    }
                    const high = (lift + 16) * (1 - easeOut(Math.min(1, u * 1.2))) * view.rise
                    const sway = Math.sin(u * 7 + turn) * 7
                    const each = leaf(
                        {
                            x: at.x + side + drift * easeOut(u) + sway,
                            y: at.y + side * 0.2 * view.tilt - high + 6 * u
                        },
                        size * Math.min(1, u * 6) * (1 - easeIn(through(u, 0.65, 0.35))),
                        turn + spin * u,
                        // Turning over as it falls, it shows its edge now and then.
                        0.16 + 0.24 * Math.abs(Math.cos(u * 8 + turn))
                    )
                    drawn[gold ? 'goldShaded' : 'fallShaded'] += each.shaded
                    drawn[gold ? 'goldLit' : 'fallLit'] += each.lit
                }
            })
            pen(part('wash'), drawn.wash, 1 - wither)
            pen(part('bark'), drawn.stem)
            pen(part('stem'), drawn.stem)
            for (const name of [
                'shaded',
                'lit',
                'fallShaded',
                'fallLit',
                'goldShaded',
                'goldLit'
            ] as const)
                pen(part(name), drawn[name])
        }
    }
}

// A piece or card landing `when` into its step.
export type Landing = { at: Point; outline: Outline; height: number; when: number }

const CROWN = 0.52 * TEMPO
const RIPPLE = 0.62 * TEMPO

export function splash({ at, outline, when }: Landing): DrawnEffect {
    const reach = outlineReach(outline)
    const POINTS = outline.kind === 'card' ? 21 : 11
    const STEPS = POINTS * 9
    const wet = (top: string, foot: string) => ({
        angle: 90,
        stops: [
            [0, '#f4fcff'],
            [0.35, top],
            [1, foot]
        ] as const
    })
    const { inks, at: part } = kit({
        pool: {
            fill: {
                round: { x: 0.45, y: 0.4 },
                stops: [
                    [0, 'rgba(226, 248, 255, 0.9)'],
                    [0.55, 'rgba(92, 176, 236, 0.7)'],
                    [1, 'rgba(34, 104, 190, 0.65)']
                ]
            },
            under: true
        },
        ...ringInks('48, 128, 214', '#e8f8ff'),
        back: { fill: wet('#7cc0f0', '#1f64b4'), stroke: '#174f91', width: 1.1, under: true },
        front: { fill: wet('#9ad6fb', '#2f80d2'), stroke: '#174f91', width: 1.1 },
        shine: { fill: 'rgba(255, 255, 255, 0.85)' },
        drops: { fill: '#58b0ee', stroke: '#174f91', width: 1 },
        dropsLit: { fill: '#eefaff' }
    })
    return {
        kind: 'drawn',
        length: when + Math.max(CROWN, RIPPLE + 0.2 * TEMPO),
        inks,
        draw(t, pen, view) {
            const after = t - when
            const high = Math.max(0.25, view.rise)
            const u = through(after, 0, CROWN)
            const up = u > 0 && u < 1
            // The crown: a wall of water thrown up round the edge of what lands, drawn out into
            // points, leaning out and falling back as it spreads.
            const tall = (18 + Math.min(reach, 46) * 0.55) * swell(Math.min(1, u * 1.08)) * high
            const edge = up ? rim(at, outline, view, 3 + 15 * easeOut(u), STEPS) : []
            const lean = 1 + (0.22 * easeOut(u) * 34) / Math.max(34, reach)
            const wall = edge.map((low, index) => {
                const peak = (0.5 + 0.5 * Math.cos((index / STEPS) * POINTS * Math.PI * 2)) ** 1.7
                const lift = tall * (0.3 + 0.7 * peak * (0.75 + 0.25 * Math.sin(index * 1.9)))
                const out = 1 + (lean - 1) * (0.4 + 0.6 * peak)
                return {
                    low,
                    high: {
                        x: at.x + (low.x - at.x) * out,
                        y: at.y + (low.y - at.y) * out - lift
                    }
                }
            })
            // The half of it before what lands is drawn over it, and the half behind, under.
            const half = (front: boolean) => {
                const near = (index: number) => (wall[index % STEPS]?.low.y ?? 0) >= at.y === front
                const first = wall.findIndex((_, index) => near(index) && !near(index + STEPS - 1))
                if (first < 0) return ''
                const run = [...wall.slice(first), ...wall.slice(0, first)].filter((_, index) =>
                    near(first + index)
                )
                return polygon([
                    ...run.map((each) => each.low),
                    ...run.map((each) => each.high).reverse()
                ])
            }
            const fade = 1 - easeIn(through(u, 0.7, 0.3))
            pen(part('back'), half(false), 0.85 * fade)
            pen(part('front'), half(true), 0.8 * fade)
            let shine = ''
            let drops = ''
            let lit = ''
            for (let index = 0; index < POINTS && up; index++) {
                const point = wall[Math.round((index / POINTS) * STEPS) % STEPS]
                if (!point) continue
                const { low, high: top } = point
                if (low.y > at.y + 2) {
                    shine += ribbon(
                        [0.12, 0.45, 0.8].map((v) => ({
                            x: low.x + (top.x - low.x) * v - 1.5,
                            y: low.y + (top.y - low.y) * v
                        })),
                        4.4 * fade
                    )
                }
                // A drop thrown off each point, and a smaller one after it.
                for (const [lag, size] of [
                    [0.1, 5],
                    [0.24, 3.4]
                ] as const) {
                    const v = through(u, lag, 1 - lag)
                    if (v <= 0 || v >= 1) continue
                    const away = Math.hypot(low.x - at.x, low.y - at.y) || 1
                    const out = 1 + ((14 + 9 * (index % 3)) * v) / away
                    const x = at.x + (low.x - at.x) * out + (lag - 0.17) * 40 * v
                    const y =
                        at.y +
                        (low.y - at.y) * out -
                        (tall * 0.5 + (50 + 16 * (index % 4)) * swell(v) * high) * (1 - v * 0.5)
                    const r = size * (1 - 0.6 * v)
                    drops += drop({ x, y }, r * 1.5)
                    lit += dot(x - r * 0.25, y + r * 0.2, r * 0.36)
                }
            }
            pen(part('shine'), shine, 0.9)
            pen(part('drops'), drops)
            pen(part('dropsLit'), lit)
            const spread = through(after, 0, RIPPLE)
            pen(
                part('pool'),
                spread > 0 && spread < 1 ? loop(at, outline, view, 2 + 18 * easeOut(spread)) : '',
                0.8 * (1 - spread)
            )
            let rings = ''
            let strongest = 0
            for (const delay of [0, 0.1, 0.2]) {
                const v = (after - delay * TEMPO) / RIPPLE
                if (v <= 0 || v >= 1) continue
                rings += loop(at, outline, view, 4 + 50 * easeOut(v))
                strongest = Math.max(strongest, 1 - v)
            }
            pen(part('ring'), rings, 0.75 * strongest)
            pen(part('ringLight'), rings, strongest)
        }
    }
}

// The signs of the five wandering stars, set round a seal between its points: Mercury, Venus, Mars,
// Jupiter and Saturn, as lines about their middles, a unit up and down.
type Line = readonly (readonly [number, number])[]
const ringAt = (x: number, y: number, r: number): Line =>
    Array.from({ length: 13 }, (_, step) => {
        const angle = (step / 12) * Math.PI * 2
        return [x + Math.cos(angle) * r, y + Math.sin(angle) * r] as const
    })
const line = (...ends: [number, number, number, number]): Line => [
    [ends[0], ends[1]],
    [ends[2], ends[3]]
]
const HORNS: Line = Array.from({ length: 9 }, (_, step) => {
    const angle = Math.PI * (1 - step / 8)
    return [Math.cos(angle) * 0.42, -1.05 + Math.sin(angle) * 0.36] as const
})
const SIGNS: readonly (readonly Line[])[] = [
    [HORNS, ringAt(0, -0.27, 0.42), line(0, 0.15, 0, 1), line(-0.42, 0.6, 0.42, 0.6)],
    [ringAt(0, -0.45, 0.5), line(0, 0.05, 0, 1), line(-0.45, 0.52, 0.45, 0.52)],
    [
        ringAt(-0.2, 0.3, 0.58),
        line(0.2, -0.12, 0.85, -0.85),
        [
            [0.25, -0.88],
            [0.88, -0.88],
            [0.88, -0.25]
        ]
    ],
    [
        [
            [-0.65, -0.55],
            [-0.3, -0.92],
            [0.08, -0.72],
            [0.05, -0.3],
            [-0.7, 0.4],
            [0.8, 0.4]
        ],
        line(0.4, -0.5, 0.4, 0.95)
    ],
    [
        line(-0.65, -0.65, 0.25, -0.65),
        [
            [-0.2, -1],
            [-0.2, 0.75]
        ],
        [
            [-0.2, -0.02],
            [0.2, -0.28],
            [0.55, -0.02],
            [0.45, 0.4],
            [0.15, 0.7],
            [0.35, 0.98]
        ]
    ]
]

// The ritual goes to a quicker beat than the table, so that a second's drawing is done in 0.8.
const BEAT = 0.76 * TEMPO
const TRACE = 0.56 * BEAT
const SEALED = 1.24 * BEAT

// A pyramid grown: a circle is struck round its foot, its signs lighting as it closes; a spark traces a
// pentagram in one line, each of its points taking flame, its lines passing over and under each
// other; and as it flares the pyramid grows, and it burns away.
export function seal({ at, outline, height, when }: Landing): DrawnEffect {
    const wide = Math.max(52, outlineReach(outline) * 1.85)
    // Its lines are finer on a smaller circle.
    const fine = Math.max(0.72, Math.min(1, wide / 66))
    const INNER = 0.75
    const { inks, at: part } = kit({
        glow: { fill: halo('255, 120, 40', 0.95), under: true },
        ...ringInks('214, 92, 24', '#ffe2a0'),
        ground: {
            fill: {
                round: { x: 0.5, y: 0.5, r: 0.5 },
                stops: [
                    [0, 'rgba(74, 16, 40, 0.82)'],
                    [0.75, 'rgba(34, 8, 34, 0.86)'],
                    [1, 'rgba(14, 4, 20, 0.92)']
                ]
            },
            under: true
        },
        heat: { stroke: 'rgba(255, 96, 30, 0.45)', width: 10, under: true },
        circles: { stroke: '#f2bb3c', width: 2, under: true },
        signs: { stroke: '#ffe39a', width: 1.9, under: true },
        lineEdge: { stroke: '#1d0714', width: 7.4, under: true },
        line: { stroke: '#ffc93c', width: 4, under: true },
        lineLight: { stroke: '#fff6cc', width: 1.2, under: true },
        overEdge: { stroke: '#1d0714', width: 1.8, under: true },
        over: { stroke: '#ffc93c', width: 4, under: true },
        overLight: { stroke: '#fff6cc', width: 1.2, under: true },
        flamesBack: { fill: '#e8501c', stroke: '#6b1408', width: 0.9, under: true },
        flamesLitBack: { fill: '#ffc23a', under: true },
        flamesHeartBack: { fill: '#fffbe0', under: true },
        sparkBack: { fill: halo('255, 236, 160', 1), under: true },
        sparkHeartBack: { fill: '#ffffff', under: true },
        flames: { fill: '#e8501c', stroke: '#6b1408', width: 0.9 },
        flamesLit: { fill: '#ffc23a' },
        flamesHeart: { fill: '#fffbe0' },
        spark: { fill: halo('255, 236, 160', 1) },
        sparkHeart: { fill: '#ffffff' },
        embers: { fill: '#ff8a2a' },
        embersLit: { fill: '#ffe6a0' }
    })
    // The pentagram in one line, from its top point to every second one round.
    const corners = [0, 2, 4, 1, 3, 0].map((index) => -Math.PI / 2 + (index / 5) * Math.PI * 2)
    // Where along a line the two others cross it, by the pentagram's proportions.
    const CROSSED = [0.382, 0.618] as const
    return {
        kind: 'drawn',
        length: when + SEALED,
        lead: TRACE + 0.04 * BEAT,
        inks,
        draw(t, pen, view) {
            const after = t - when
            const shown = after > 0 && after < SEALED
            const gone = through(after, SEALED - 0.34 * BEAT, 0.34 * BEAT)
            const flare = swell(through(after, TRACE + 0.06 * BEAT, 0.36 * BEAT))
            const fade = 1 - easeIn(gone)
            const r = wide * (0.9 + 0.1 * easeOut(through(after, 0, 0.2 * BEAT)) + 0.05 * gone)
            const spot = (out: number, angle: number) => onTable(at, r * out, angle, view)
            const ink = (
                name: Parameters<typeof part>[0],
                d: string,
                opacity = 1,
                width?: number
            ) => pen(part(name), shown ? d : '', opacity * fade, width && width * fine)
            const open = easeOut(through(after, 0, 0.24 * BEAT))
            const round = (size: number) => loop(at, { kind: 'round', reach: size }, view, 0)
            ink('ground', round(r * 1.04 * open))
            ink('glow', round(r * 1.75), 0.35 * open + 0.65 * flare)

            const swept = eased(through(after, 0, TRACE * 0.7))
            const arc = (size: number, way: number) =>
                polyline(
                    Array.from({ length: 49 }, (_, step) =>
                        spot(size, -Math.PI / 2 + way * swept * (step / 48) * Math.PI * 2)
                    )
                )
            ink('circles', swept > 0 ? arc(1, 1) + arc(INNER, -1) : '')
            ink(
                'signs',
                SIGNS.map((lines, index) => {
                    const share = (index + 0.5) / SIGNS.length
                    const lit = easeOut(through(swept, share - 0.05, 0.15))
                    if (lit <= 0) return ''
                    const middle = spot((1 + INNER) / 2, -Math.PI / 2 + share * Math.PI * 2)
                    const size = r * 0.105 * lit
                    return lines
                        .map((points) =>
                            polyline(
                                points.map(([x, y]) => ({
                                    x: middle.x + x * size,
                                    y: middle.y + y * size * (0.3 + 0.7 * view.tilt)
                                }))
                            )
                        )
                        .join('')
                }).join('')
            )

            const traced = eased(through(after, 0.08 * BEAT, TRACE)) * 5
            const along = (each: number, v: number): Point => {
                const from = spot(INNER, corners[each] ?? 0)
                const to = spot(INNER, corners[each + 1] ?? 0)
                return { x: from.x + (to.x - from.x) * v, y: from.y + (to.y - from.y) * v }
            }
            const head = Math.min(4, Math.floor(traced))
            const path = Array.from({ length: head + 1 }, (_, each) => along(each, 0))
            path.push(along(head, traced - head))
            const star = traced > 0 ? polyline(path) : ''
            ink('heat', star, 0.6 + 0.4 * flare, 10)
            ink('lineEdge', star, 1, 7.4)
            ink('line', star, 1, 4)
            ink('lineLight', star, 0.5 + 0.5 * flare, 1.2)
            // Woven: each line lies over the first it meets, its edges drawn across it, and under the
            // second.
            const crossings = Array.from({ length: 5 }, (_, each) => {
                const [first, second] = CROSSED
                const crossed = traced > each + first + 0.1 && traced > ((each + 3) % 5) + second
                return crossed ? [along(each, first - 0.085), along(each, first + 0.085)] : []
            })
            ink(
                'overEdge',
                crossings
                    .flatMap(([from, to]) => {
                        if (!from || !to) return []
                        const long = Math.hypot(to.x - from.x, to.y - from.y) || 1
                        const n = { x: -(to.y - from.y) / long, y: (to.x - from.x) / long }
                        return [-2.9 * fine, 2.9 * fine].map((off) =>
                            polyline(
                                [from, to].map(({ x, y }) => ({
                                    x: x + n.x * off,
                                    y: y + n.y * off
                                }))
                            )
                        )
                    })
                    .join('')
            )
            const over = crossings.map(polyline).join('')
            ink('over', over, 1, 4)
            ink('overLight', over, 0.5 + 0.5 * flare, 1.2)

            // A flame at each point, lit as the line comes to it: those behind the pyramid burn behind
            // it.
            const drawn = {
                flames: '',
                flamesLit: '',
                flamesHeart: '',
                flamesBack: '',
                flamesLitBack: '',
                flamesHeartBack: '',
                embers: '',
                embersLit: ''
            }
            for (let point = 0; point < 5; point++) {
                const lit = easeOut(through(traced, point + 0.02, 0.5)) * fade
                if (!shown || traced <= 0 || lit <= 0.02) continue
                const foot = along(point, 0)
                const tall =
                    r * 0.17 * lit * (1 + 0.12 * Math.sin(t * 34 + point * 2) + 0.55 * flare)
                const lean = 1.6 * Math.sin(t * 19 + point * 3)
                const tongue = (size: number) =>
                    drop({ x: foot.x + lean * size, y: foot.y - tall * 0.55 * size }, tall * size)
                const side = foot.y < at.y ? 'Back' : ''
                drawn[`flames${side}`] += tongue(1)
                drawn[`flamesLit${side}`] += tongue(0.68)
                drawn[`flamesHeart${side}`] += tongue(0.36)
            }
            // Embers rising off the lines as it flares and burns away.
            for (let index = 0; index < 18; index++) {
                const v = through(after, TRACE + (0.04 + 0.012 * index) * BEAT, 0.38 * BEAT)
                if (v <= 0 || v >= 1) continue
                const from = along(index % 5, (index * 0.618) % 1)
                const each = dot(
                    from.x + Math.sin(v * 8 + index) * 5,
                    from.y - (10 + (30 + height * 0.5) * easeOut(v)) * Math.max(0.4, view.rise),
                    (3.2 - (index % 3) * 0.6) * (1 - v * 0.8)
                )
                if (index % 2 === 0) drawn.embers += each
                else drawn.embersLit += each
            }
            for (const name of [
                'flames',
                'flamesLit',
                'flamesHeart',
                'flamesBack',
                'flamesLitBack',
                'flamesHeartBack',
                'embers',
                'embersLit'
            ] as const)
                pen(part(name), drawn[name])

            const tip = along(head, traced - head)
            const drawing = shown && traced > 0 && traced < 5
            for (const side of ['', 'Back'] as const) {
                const here = drawing && (tip.y < at.y ? 'Back' : '') === side
                pen(part(`spark${side}`), here ? dot(tip.x, tip.y, 17 * fine) : '')
                pen(part(`sparkHeart${side}`), here ? sparkle(tip.x, tip.y, 11 * fine) : '')
            }
            const spread = through(after, TRACE + 0.06 * BEAT, 0.5 * BEAT)
            const ring =
                spread > 0 && spread < 1 ? loop(at, outline, view, 2 + 40 * easeOut(spread)) : ''
            pen(part('ring'), ring, 0.85 * (1 - spread))
            pen(part('ringLight'), ring, 1 - spread)
        }
    }
}

// How long the coin is in the air, and how long it hops and rocks before it lies flat.
const TOSS = 0.38 * TEMPO
const SETTLE = 0.36 * TEMPO
const PAID = 0.5 * TEMPO
// With no pyramids to rise first, the card waits to set off, so it comes over the coin as it settles.
const PAID_LEAD = 0.3 * TEMPO
const RAYS = 44

// Where the new card takes the old one's place, the old one is off before the coin comes down, and the
// new one sets off this much later for it.
const CLEARING = 0.14 * TEMPO
const PAID_HOLD = 0.3 * TEMPO

// A coin tossed for a card: where the minion tosses it from; whether pyramids stand where it goes,
// which rise out of its way first; and whether the card there leaves, rather than being laid on.
export type Toss = Landing & { from: Point; stood: boolean; replaces?: boolean }

// A territory grown, as the cards draw their coins: a yellow coin in the woodcut's black ink, a line
// within its rim and a pentagram in one stroke. The minion tosses it onto the card that lies there,
// where it hops and rocks flat, and the new card comes over it, landing in the short rays that stand
// round the Ace's.
export function pentacle({ at, outline, when, from, stood, replaces }: Toss): DrawnEffect {
    const INK = '#15110d'
    const wide = outlineReach(outline) * 0.82
    const clears = replaces === true && !stood
    const lead = stood || clears ? 0 : PAID_LEAD
    const start = clears ? CLEARING : 0
    const landed = lead + when
    const coin = (place: Pick<Ink, 'beneath'>) =>
        ({
            edge: { fill: '#b98a1e', stroke: INK, width: 3, ...place },
            face: {
                fill: {
                    round: { x: 0.38, y: 0.3, r: 0.8 },
                    stops: [
                        [0, '#fdf09a'],
                        [0.55, '#f3dc55'],
                        [1, '#dcb636']
                    ]
                },
                stroke: INK,
                width: 3.2,
                ...place
            },
            within: { stroke: INK, width: 2.2, ...place },
            star: { stroke: INK, width: 2.6, ...place }
        }) satisfies Record<string, Ink>
    // In the air it passes over the pyramids; down, it lies under them and the card to come.
    const [down, up] = [coin({ beneath: true }), coin({})]
    const { inks, at: part } = kit({
        ...ringInks('232, 190, 60', '#fffbe0'),
        rays: { fill: '#fffdf4', stroke: 'rgba(40, 28, 14, 0.75)', width: 0.8, under: true },
        shade: { fill: 'rgba(8, 4, 16, 0.32)', beneath: true },
        edge: down.edge,
        face: down.face,
        within: down.within,
        star: down.star,
        glints: {
            fill: '#ffffff',
            stroke: 'rgba(40, 28, 14, 0.6)',
            width: 0.6,
            beneath: true
        },
        edgeUp: up.edge,
        faceUp: up.face,
        withinUp: up.within,
        starUp: up.star
    })
    return {
        kind: 'drawn',
        length: landed + PAID,
        lead,
        hold: clears ? PAID_HOLD : 0,
        inks,
        draw(t, pen, view) {
            const tossed = through(t, start, TOSS)
            const rest = through(t, start + TOSS, SETTLE)
            const shown = t > start && t < landed
            // Over and over as it flies, a face up as it lands, then rocking flatter and flatter.
            const rock = 0.55 * Math.abs(Math.sin(rest * Math.PI * 3)) * (1 - rest) ** 1.5
            const lie = Math.cos(tossed < 1 ? (1 - tossed) * Math.PI * 4 : rock)
            const hop = 24 * swell(through(rest, 0, 0.5)) + 8 * swell(through(rest, 0.5, 0.32))
            const high = (74 * Math.sin(Math.PI * tossed) + hop) * Math.max(0.35, view.rise)
            const r =
                wide * (0.34 + 0.66 * easeOut(tossed)) * (1 + 0.05 * swell(through(rest, 0, 0.5)))
            const foot = {
                x: from.x + (at.x - from.x) * tossed,
                y: from.y + (at.y - from.y) * tossed
            }
            const deep = 3 + 7 * (1 - Math.abs(lie))
            const flat = view.tilt * lie
            const place = (out: number, angle: number, low = 0): Point => ({
                x: foot.x + r * out * Math.cos(angle),
                y: foot.y - high + r * out * Math.sin(angle) * flat + low
            })
            const circle = (out: number) =>
                polygon(
                    Array.from({ length: 48 }, (_, step) => place(out, (step / 48) * Math.PI * 2))
                )
            // Its thickness, swept from the face down to the back.
            const rimLow = Array.from({ length: 25 }, (_, step) =>
                place(1, (step / 24) * Math.PI * (flat < 0 ? -1 : 1), deep)
            )
            const corners = [0, 2, 4, 1, 3].map((index) =>
                place(0.7, -Math.PI / 2 + (index / 5) * Math.PI * 2)
            )
            const landing = tossed > 0.85
            const ink = (name: 'edge' | 'face' | 'within' | 'star', d: string) => {
                pen(part(name), shown && landing ? d : '')
                pen(part(`${name}Up`), shown && !landing ? d : '')
            }
            ink('edge', polygon([place(1, Math.PI), place(1, 0), ...rimLow]))
            ink('face', circle(1))
            ink('within', circle(0.84))
            ink('star', polygon(corners))
            const cast = { x: foot.x + 5 + high * 0.08, y: foot.y + 7 }
            const round = { kind: 'round' as const, reach: r * (1 - high * 0.003) }
            pen(part('shade'), shown ? loop(cast, round, view, 0) : '')
            let glints = ''
            for (let index = 0; index < 5; index++) {
                const v = through(t, start + TOSS + index * 0.05 * TEMPO, 0.3 * TEMPO)
                const spot = place(0.93, index * 2.4 - 0.6)
                if (v > 0 && v < 1) glints += sparkle(spot.x, spot.y, 12 * swell(v))
            }
            pen(part('glints'), shown ? glints : '')

            // The Ace's rays stand off the new card as it lands, thrown outward with a ring of gold.
            const burst = through(t, landed, PAID)
            const bursting = burst > 0 && burst < 1
            const ring = bursting ? loop(at, outline, view, 1 + 30 * easeOut(burst)) : ''
            pen(part('ring'), ring, 0.65 * (1 - burst))
            pen(part('ringLight'), ring, 0.8 * (1 - burst))
            let rays = ''
            if (bursting) {
                const off = 6 + 16 * easeOut(burst)
                const long = 17 * swell(Math.min(1, burst * 0.75 + 0.25))
                const tips = rim(at, outline, view, off + long, RAYS)
                rim(at, outline, view, off, RAYS).forEach((root, index) => {
                    const tip = tips[index]
                    if (tip) rays += streak(root, tip, 0, 1, 1.7)
                })
            }
            pen(part('rays'), rays, 0.8 * (1 - easeIn(burst)))
        }
    }
}
