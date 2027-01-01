import type { Point } from '@tabletop/common'
import {
    type DrawnEffect,
    FLY_TIME,
    fx,
    LAND_TIME,
    type Outline,
    TEMPO
} from '@tabletop/card-territory-ui'
import { edgeAt } from './parts.js'

// The flavours of the powers that put something on the table.

const {
    heart,
    band,
    dot,
    easeIn,
    easeOut,
    kit,
    loop,
    outlineReach,
    polygon,
    ribbon,
    sparkle,
    swell,
    through,
    GOLD_BAR,
    GOLD_EDGE,
    halo,
    onTable,
    scaled
} = fx

// The Lovers: two lights, rose and gold, wind down round each other trailing their ribbons, and meet
// where the pyramid lands; hearts rise from it.
export function lovers(at: Point, outline: Outline, height: number): DrawnEffect {
    const HEARTS = 0.95 * TEMPO
    const reach = outlineReach(outline)
    const orb = (heart: string, body: string, rim: string) => ({
        fill: {
            round: { x: 0.36, y: 0.32 },
            stops: [
                [0, heart],
                [0.45, body],
                [1, rim]
            ] as const
        },
        stroke: rim,
        width: 0.8
    })
    const { inks, at: part } = kit({
        bloom: { fill: halo('255, 170, 190'), under: true },
        ring: { stroke: 'rgba(255, 110, 150, 0.55)', width: 8, under: true },
        ringLight: { stroke: '#fff0d6', width: 2.4, under: true },
        roseHalo: { fill: halo('255, 90, 140') },
        goldHalo: { fill: halo('255, 205, 90') },
        roseRibbon: { fill: 'rgba(255, 92, 140, 0.85)' },
        goldRibbon: { fill: 'rgba(255, 206, 92, 0.9)' },
        roseOrb: orb('#fff2f6', '#ff6f9c', '#b81a4e'),
        goldOrb: orb('#fffbe8', '#ffcf4a', '#a8650c'),
        rose: { fill: '#b3123f', stroke: '#5c0a22', width: 1.2 },
        gold: { fill: '#cf8411', stroke: '#6b3d05', width: 1.2 },
        roseLit: { fill: '#f7437a' },
        goldLit: { fill: '#ffc83d' },
        shine: { fill: 'rgba(255, 255, 255, 0.85)' }
    })
    return {
        kind: 'drawn',
        length: LAND_TIME + HEARTS,
        inks,
        draw(t, pen, view) {
            const down = t / LAND_TIME
            // Where each light is, `v` of the way down: opposite sides of a closing spiral.
            const spot = (v: number, side: number): Point => {
                const out = (reach * 1.35 + 40) * (1 - easeIn(v)) + 4
                const angle = v * Math.PI * 2.6 + (side > 0 ? 0 : Math.PI)
                return {
                    x: at.x + Math.cos(angle) * out,
                    y:
                        at.y -
                        (height + 62) * view.rise * (1 - v) -
                        height * 0.3 * view.rise +
                        Math.sin(angle) * out * 0.36
                }
            }
            const flying = down > 0 && down < 1
            for (const [side, orb, trail, glow] of [
                [1, 'roseOrb', 'roseRibbon', 'roseHalo'],
                [-1, 'goldOrb', 'goldRibbon', 'goldHalo']
            ] as const) {
                const here = spot(down, side)
                pen(part(glow), flying ? dot(here.x, here.y, 23) : '')
                pen(
                    part(trail),
                    flying
                        ? ribbon(
                              Array.from({ length: 15 }, (_, lag) =>
                                  spot(Math.max(0, down - lag * 0.032), side)
                              ),
                              11
                          )
                        : ''
                )
                pen(part(orb), flying ? dot(here.x, here.y, 8.5) : '')
            }
            const after = (t - LAND_TIME) / HEARTS
            const ring = through(after, 0, 0.55)
            const met = after > 0 && ring < 1
            const spread = met ? loop(at, outline, view, 4 + 42 * easeOut(ring)) : ''
            pen(part('ring'), spread, 1 - ring)
            pen(part('ringLight'), spread, 1 - ring)
            const bloom = through(after, 0, 0.7)
            pen(
                part('bloom'),
                after > 0 && bloom < 1
                    ? loop(at, scaled(outline, 1 + 1.9 * easeOut(bloom)), view, 8)
                    : '',
                1 - bloom
            )
            const drawn = { rose: '', gold: '', roseLit: '', goldLit: '', shine: '' }
            for (let index = 0; index < 10 && after > 0; index++) {
                const v = through(after, (index % 4) * 0.055, 0.78)
                if (v <= 0 || v >= 1) continue
                const angle = ((index * 0.618) % 1) * Math.PI * 2
                const out = reach * 0.55 + (30 + 11 * (index % 3)) * easeOut(v)
                const from = onTable(at, out, angle, view)
                const place = {
                    x: from.x + Math.sin(v * 7 + index) * 5,
                    y: from.y - (height * 0.35 + 64 * easeOut(v)) * view.rise
                }
                const grown = Math.min(1, v * 5) * (1 - easeIn(through(v, 0.62, 0.38)))
                const size = (13 + 4 * (index % 3)) * grown
                const lean = (index % 2 ? 1 : -1) * 0.28 * Math.cos(v * 6)
                const tone = index % 2 === 0 ? 'rose' : 'gold'
                drawn[tone] += heart(place, size, lean)
                drawn[`${tone}Lit`] += heart(
                    { x: place.x - size * 0.07, y: place.y - size * 0.09 },
                    size * 0.8,
                    lean
                )
                drawn.shine += dot(place.x - size * 0.44, place.y - size * 0.42, size * 0.14)
            }
            for (const name of ['rose', 'gold', 'roseLit', 'goldLit', 'shine'] as const)
                pen(part(name), drawn[name])
        }
    }
}

// The Wheel of Fortune: a gilded wheel turns round the card as it comes down, and clicks to rest as
// it lands.
export function wheel(at: Point, outline: Outline): DrawnEffect {
    const AFTER = 0.75 * TEMPO
    const length = FLY_TIME + AFTER
    const radius = outlineReach(outline) * 1.68
    const EDGE = '#5a3306'
    const { inks, at: part } = kit({
        shade: { fill: 'rgba(20, 10, 0, 0.38)', under: true },
        depth: { fill: '#7a4a0c', stroke: EDGE, width: 1.2, under: true },
        spokes: { fill: GOLD_BAR, stroke: EDGE, width: 1.1, under: true },
        rim: {
            fill: {
                angle: 60,
                stops: [
                    [0, '#fff0a8'],
                    [0.35, '#f2c033'],
                    [0.7, '#cd8a17'],
                    [1, '#8f560a']
                ]
            },
            stroke: EDGE,
            width: 1.4,
            under: true
        },
        inlay: {
            fill: {
                angle: 60,
                stops: [
                    [0, '#5d7bd6'],
                    [1, '#22357f']
                ]
            },
            stroke: EDGE,
            width: 1,
            under: true
        },
        hub: {
            fill: {
                round: { x: 0.36, y: 0.3 },
                stops: [
                    [0, '#fff6c8'],
                    [0.5, '#efb92e'],
                    [1, '#8f560a']
                ]
            },
            stroke: EDGE,
            width: 1.4,
            under: true
        },
        studs: { fill: '#fff3bd', stroke: EDGE, width: 0.9, under: true },
        flash: { fill: 'rgba(255, 226, 130, 0.6)', under: true },
        glints: { fill: '#fffdf0' }
    })
    return {
        kind: 'drawn',
        length,
        inks,
        draw(t, pen, view) {
            const shown = easeOut(through(t, 0, 0.2 * TEMPO))
            const gone = through(t, length - 0.36 * TEMPO, 0.36 * TEMPO)
            // Fast, slowing until it rocks to rest just after the card lands.
            const spin = through(t, 0, FLY_TIME + 0.16 * TEMPO)
            const rest = through(t, FLY_TIME + 0.16 * TEMPO, 0.3 * TEMPO)
            const turn =
                (1 - (1 - spin) ** 3) * Math.PI * 3.25 +
                0.07 * Math.sin(rest * Math.PI * 2) * (1 - rest)
            const r = radius * (0.62 + 0.38 * shown) * (1 + 0.1 * easeIn(gone))
            const visible = shown > 0 && gone < 1
            const opacity = Math.min(1, shown * 1.6) * (1 - gone)
            const low = { x: at.x, y: at.y + 6.5 * (view.rise + 0.15) }
            const ink = (name: Parameters<typeof part>[0], d: string, share = 1) =>
                pen(part(name), visible ? d : '', opacity * share)
            ink('shade', band({ x: at.x + 5, y: at.y + 12 }, r * 1.07, r * 0.8, view))
            ink('depth', band(low, r * 1.05, r * 0.83, view) + band(low, r * 0.24, 0, view))
            const spokes = Array.from({ length: 8 }, (_, index) => turn + (index / 8) * Math.PI * 2)
            ink(
                'spokes',
                spokes
                    .map((angle) =>
                        polygon([
                            onTable(at, r * 0.16, angle - 0.32, view),
                            onTable(at, r * 0.5, angle - 0.045, view),
                            onTable(at, r * 0.86, angle - 0.055, view),
                            onTable(at, r * 0.86, angle + 0.055, view),
                            onTable(at, r * 0.5, angle + 0.045, view),
                            onTable(at, r * 0.16, angle + 0.32, view)
                        ])
                    )
                    .join('')
            )
            ink('rim', band(at, r * 1.05, r * 0.83, view))
            ink('inlay', band(at, r * 0.985, r * 0.9, view))
            ink('hub', band(at, r * 0.22, 0, view))
            ink(
                'studs',
                spokes
                    .map((angle) => onTable(at, r * 0.942, angle, view))
                    .map(({ x, y }) => dot(x, y, 3.6))
                    .join('')
            )
            const landed = through(t, FLY_TIME, 0.4 * TEMPO)
            pen(
                part('flash'),
                landed > 0 && landed < 1 ? loop(at, outline, view, 5) : '',
                1 - landed
            )
            let glints = ''
            for (let index = 0; index < 8; index++) {
                const v = through(t, FLY_TIME + index * 0.03 * TEMPO, 0.42 * TEMPO)
                const place = onTable(at, r * 1.05, turn + ((index + 0.5) / 8) * Math.PI * 2, view)
                if (v > 0 && v < 1) glints += sparkle(place.x, place.y, 12 * swell(v))
            }
            pen(part('glints'), glints)
        }
    }
}

// Temperance: a cup tips over the minion and pours an arc of water that pools under the card as it
// lands, lifting whoever stands there.
export function temperance(from: Point, at: Point, outline: Outline): DrawnEffect {
    const AFTER = 0.75 * TEMPO
    const { inks, at: part } = kit({
        pool: {
            fill: {
                round: { x: 0.45, y: 0.4 },
                stops: [
                    [0, 'rgba(214, 244, 255, 0.9)'],
                    [0.55, 'rgba(92, 176, 236, 0.75)'],
                    [1, 'rgba(34, 104, 190, 0.7)']
                ]
            },
            under: true
        },
        rings: { stroke: 'rgba(48, 128, 214, 0.55)', width: 6.5, under: true },
        ringsLight: { stroke: '#e8f8ff', width: 2.2, under: true },
        water: {
            fill: {
                angle: 90,
                stops: [
                    [0, '#9fdcff'],
                    [0.5, '#4aa3ea'],
                    [1, '#2470c4']
                ]
            },
            stroke: '#1d5a9e',
            width: 1.1
        },
        light: { fill: 'rgba(236, 250, 255, 0.92)' },
        drops: { fill: '#58b0ee', stroke: '#1d5a9e', width: 0.9 },
        dropsLit: { fill: '#e6f7ff' },
        mouth: { fill: '#6f420a', stroke: GOLD_EDGE, width: 1.2 },
        cup: {
            fill: {
                angle: 10,
                stops: [
                    [0, '#fff0a8'],
                    [0.4, '#f0bd33'],
                    [1, '#9a5d0c']
                ]
            },
            stroke: GOLD_EDGE,
            width: 1.6
        },
        gem: {
            fill: {
                round: { x: 0.35, y: 0.3 },
                stops: [
                    [0, '#ffffff'],
                    [0.4, '#7fd0ff'],
                    [1, '#1c62ad']
                ]
            },
            stroke: GOLD_EDGE,
            width: 0.9
        }
    })
    const side = at.x >= from.x ? 1 : -1
    const cupAt = { x: from.x - side * 4, y: from.y - 40 }
    return {
        kind: 'drawn',
        length: FLY_TIME + AFTER,
        inks,
        draw(t, pen, view) {
            // The cup rises, tips as it pours, and rights itself as it goes.
            const up = easeOut(through(t, 0, 0.14 * TEMPO))
            const tipped =
                easeOut(through(t, 0.05 * TEMPO, 0.2 * TEMPO)) *
                (1 - easeIn(through(t, FLY_TIME * 0.85, 0.28 * TEMPO)))
            const gone = through(t, FLY_TIME + 0.16 * TEMPO, 0.22 * TEMPO)
            const turn = side * tipped * 1.75
            const size = 1.18 * up * (1 - 0.4 * gone)
            const place = (x: number, y: number): Point => ({
                x: cupAt.x + (x * Math.cos(turn) - y * Math.sin(turn)) * size,
                y: cupAt.y + (x * Math.sin(turn) + y * Math.cos(turn)) * size
            })
            const visible = up > 0 && gone < 1
            const profile: [number, number][] = [
                [15, -17],
                [14.5, -8],
                [11, 0],
                [5, 4.5],
                [2.6, 8],
                [2.6, 14],
                [8.5, 17.5],
                [9, 20.5]
            ]
            pen(
                part('cup'),
                visible
                    ? polygon([
                          ...profile.map(([x, y]) => place(x, y)),
                          ...profile.map(([x, y]) => place(-x, y)).reverse()
                      ])
                    : '',
                1 - gone
            )
            const lip = Array.from({ length: 16 }, (_, step) => {
                const angle = (step / 16) * Math.PI * 2
                return place(15 * Math.cos(angle), -17 + 4 * Math.sin(angle))
            })
            pen(part('mouth'), visible ? polygon(lip) : '', 1 - gone)
            const jewel = place(0, -6)
            pen(part('gem'), visible ? dot(jewel.x, jewel.y, 3.8 * size) : '', 1 - gone)

            const spout = place(side * 13.5, -17)
            const bend = { x: (spout.x + at.x) / 2, y: Math.min(spout.y, at.y) - 34 }
            const point = (v: number): Point => {
                const w = 1 - v
                return {
                    x: w * w * spout.x + 2 * w * v * bend.x + v * v * at.x,
                    y: w * w * spout.y + 2 * w * v * bend.y + v * v * at.y
                }
            }
            const head = easeIn(through(t, 0.12 * TEMPO, 0.26 * TEMPO))
            const tail = easeIn(through(t, FLY_TIME * 0.8, 0.34 * TEMPO))
            const stream = (width: number, shift: number, wave: number) => {
                if (head - tail < 0.02) return ''
                const left: Point[] = []
                const right: Point[] = []
                for (let step = 0; step <= 30; step++) {
                    const share = step / 30
                    const v = tail + (head - tail) * share
                    const here = point(v)
                    const next = point(Math.min(1, v + 0.02))
                    const back = point(Math.max(0, v - 0.02))
                    const long = Math.hypot(next.x - back.x, next.y - back.y) || 1
                    const n = { x: -(next.y - back.y) / long, y: (next.x - back.x) / long }
                    const swollen = 1 + 0.24 * Math.sin(v * 25 - t * 36) + 0.35 * v
                    const ends = Math.min(1, share * 9 + 0.35, (1 - share) * 5 + 0.12)
                    const half = (width / 2) * swollen * ends
                    const off = shift + wave * Math.sin(v * 17 - t * 27)
                    left.push({ x: here.x + n.x * (half + off), y: here.y + n.y * (half + off) })
                    right.push({ x: here.x - n.x * (half - off), y: here.y - n.y * (half - off) })
                }
                return polygon([...left, ...right.reverse()])
            }
            pen(part('water'), stream(15, 0, 0))
            pen(part('light'), stream(4, -2.6 * side, 1.2))
            const pool = through(t, 0.34 * TEMPO, FLY_TIME * 0.6)
            const dry = through(t, FLY_TIME, AFTER)
            pen(
                part('pool'),
                pool > 0 && dry < 1 ? loop(at, scaled(outline, easeOut(pool)), view, 12 * dry) : '',
                0.85 * (1 - dry)
            )
            let rings = ''
            let fade = 0
            for (const delay of [0.34, 0.5, FLY_TIME / TEMPO, FLY_TIME / TEMPO + 0.12]) {
                const u = (t - delay * TEMPO) / (0.52 * TEMPO)
                if (u <= 0 || u >= 1) continue
                rings += loop(at, outline, view, 2 + 38 * easeOut(u))
                fade = Math.max(fade, 1 - u)
            }
            pen(part('rings'), rings, fade)
            pen(part('ringsLight'), rings, fade)
            let drops = ''
            let lit = ''
            for (let index = 0; index < 15; index++) {
                const v = through(t, (0.36 + 0.04 * index) * TEMPO, 0.38 * TEMPO)
                if (v <= 0 || v >= 1) continue
                const splash = onTable(at, 12 + 42 * v, index * 2.4, view)
                const r = 4.4 * (1 - 0.6 * v)
                const y = splash.y - 58 * swell(v) * Math.max(0.3, view.rise)
                drops += dot(splash.x, y, r)
                lit += dot(splash.x - r * 0.3, y - r * 0.35, r * 0.4)
            }
            pen(part('drops'), drops)
            pen(part('dropsLit'), lit)
        }
    }
}

// The Sun: rays open round the card as it lands as on the Sun's own card, straight ones cut in light
// and shade and waving ones between them.
export function sun(at: Point, outline: Outline): DrawnEffect {
    const AFTER = 0.9 * TEMPO
    const length = FLY_TIME + AFTER
    const reach = outlineReach(outline)
    const EDGE = '#8a4a05'
    const { inks, at: part } = kit({
        glow: {
            fill: {
                round: { x: 0.5, y: 0.5, r: 0.5 },
                stops: [
                    [0, 'rgba(255, 226, 120, 0)'],
                    [0.34, 'rgba(255, 226, 120, 0)'],
                    [0.5, 'rgba(255, 214, 90, 0.85)'],
                    [1, 'rgba(255, 150, 20, 0)']
                ]
            },
            under: true
        },
        waves: { fill: '#f2761b', stroke: EDGE, width: 1.2, under: true },
        wavesLit: { fill: '#ffab3d', under: true },
        shaded: { fill: '#e79a12', stroke: EDGE, width: 1.2, under: true },
        lit: { fill: '#ffe66b', stroke: EDGE, width: 0.6, under: true },
        ring: { stroke: 'rgba(255, 168, 40, 0.6)', width: 8, under: true },
        ringLight: { stroke: '#fff6cc', width: 2.6, under: true },
        glints: { fill: '#fffbe4' }
    })
    return {
        kind: 'drawn',
        length,
        inks,
        draw(t, pen, view) {
            const risen = easeOut(through(t, FLY_TIME * 0.35, FLY_TIME * 0.75))
            const gone = through(t, length - 0.42 * TEMPO, 0.42 * TEMPO)
            const turn = t * 0.5
            const long = (70 + 6 * Math.sin(t * 9)) * risen * (1 + 0.22 * gone)
            const drawn = { waves: '', wavesLit: '', shaded: '', lit: '' }
            for (let index = 0; index < 16 && risen > 0 && gone < 1; index++) {
                const angle = turn + (index / 16) * Math.PI * 2
                const inner = edgeAt(outline, angle) + 4
                const half = 13 / inner
                if (index % 2 === 0) {
                    const root = onTable(at, inner, angle, view)
                    const tip = onTable(at, inner + long, angle, view)
                    drawn.lit += polygon([onTable(at, inner, angle - half, view), tip, root])
                    drawn.shaded += polygon([root, tip, onTable(at, inner, angle + half, view)])
                    continue
                }
                const wave = (share: number) => {
                    const side = (sign: number) =>
                        Array.from({ length: 11 }, (_, step) => {
                            const along = step / 10
                            const sway = half * 0.75 * Math.sin(along * 7.5 + t * 10) * along ** 0.5
                            return onTable(
                                at,
                                inner + long * 0.92 * along,
                                angle + sway + sign * half * 0.78 * share * (1 - along) ** 0.8,
                                view
                            )
                        })
                    return polygon([...side(-1), ...side(1).reverse()])
                }
                drawn.waves += wave(1)
                drawn.wavesLit += wave(0.45)
            }
            for (const name of ['waves', 'wavesLit', 'shaded', 'lit'] as const)
                pen(part(name), drawn[name], 1 - gone)
            pen(
                part('glow'),
                risen > 0 && gone < 1
                    ? loop(at, { kind: 'round', reach: (reach + 118) * risen }, view, 0)
                    : '',
                0.8 * (1 - gone)
            )
            const landed = through(t, FLY_TIME, 0.5 * TEMPO)
            const ring =
                landed > 0 && landed < 1 ? loop(at, outline, view, 4 + 50 * easeOut(landed)) : ''
            pen(part('ring'), ring, 1 - landed)
            pen(part('ringLight'), ring, 1 - landed)
            let glints = ''
            for (let index = 0; index < 11; index++) {
                const v = through(t, FLY_TIME + index * 0.035 * TEMPO, 0.5 * TEMPO)
                if (v <= 0 || v >= 1) continue
                const from = onTable(at, reach * (0.7 + 0.6 * v), index * 2.4, view)
                glints += sparkle(
                    from.x,
                    from.y - 42 * easeOut(v) * view.rise,
                    (9 + 4 * (index % 3)) * swell(v)
                )
            }
            pen(part('glints'), glints)
        }
    }
}
