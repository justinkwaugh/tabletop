import type { Point } from '@tabletop/common'
import { TEMPO } from '../tempo.js'
import type { DrawnEffect } from './drawnEffect.js'
import { GARLAND_INKS, GARLAND_PARTS, garland } from './foliage.js'
import {
    cutStar,
    dot,
    eased,
    easeIn,
    easeOut,
    kit,
    loop,
    onTable,
    type Outline,
    outlineReach,
    passing,
    placer,
    polygon,
    ribbon,
    rim,
    sparkle,
    swell,
    through
} from './shapes.js'
import { GOLD_EDGE, halo, ringInks } from './tones.js'
import {
    lantern,
    LANTERN_INKS,
    LANTERN_LIGHT,
    LANTERN_PARTS,
    staff,
    STAFF_INKS,
    STAFF_PARTS,
    trumpet,
    TRUMPET_INKS,
    TRUMPET_PARTS
} from './wares.js'

// The major arcana's own flavours, from what their cards show:
// - the Devil compels: a chain runs from his minion to a shackle on the pyramid he turns, and fire
//   circles its foot the way it turns (any minion turning itself, for the Empress, Emperor, Tower
//   or Star, has the fire without the chain);
// - the Hierophant consecrates: his staff comes down behind the pyramid he replaces, and light falls
//   from the three bars of its cross, the new one appearing in it;
// - the Hermit's lantern, a star burning in it, goes over what he sends, shedding motes of light;
// - the World's laurel wreath closes round the territory it copies;
// - Justice and the Hanged Man trade: a hand of each colour's cards crosses to the other;
// - Judgement calls: her trumpet sounds over its minion, as the cards come back to the hand.

// A pyramid the Devil turns.
export type Compelled = {
    at: Point
    outline: Outline
    // The Devil's chain, from his minion to the middle of the pyramid turned. A minion turning
    // itself has none.
    cord?: { from: Point; to: Point }
    clockwise: boolean
}

export type MajorEffect =
    // The Devil's pyramids, for a title whose Devil turns several.
    | (Compelled & { kind: 'compel'; time: number; others?: Compelled[] })
    | { kind: 'beam'; at: Point; outline: Outline; height: number }
    | {
          kind: 'lantern'
          from: Point
          to: Point
          fromOutline: Outline
          toOutline: Outline
          time: number
      }
    | { kind: 'echo'; at: Point; outline: Outline }
    | {
          kind: 'swap'
          a: Point
          b: Point
          aOutline: Outline
          aBase: Point
          bOutline: Outline
          bBase: Point
          colors: [string, string]
      }
    | { kind: 'call'; at: Point; outline: Outline; base: Point }

type Major<Kind extends MajorEffect['kind']> = Extract<MajorEffect, { kind: Kind }>

// Each major's colour, for the ring its minion flashes.
export const MAJOR_TINTS = {
    devil: '#b3264a',
    hierophant: '#7f9cff',
    hermit: '#f0a030',
    world: '#8a63e8',
    trade: '#c9d3f0',
    judgement: '#d9542e'
} as const

const EMBER = 0.46 * TEMPO

// The fire's head is at its brightest within, and thins away behind.
const FIRE = [
    { behind: 'flameBack', before: 'flame', share: 1 },
    { behind: 'heatBack', before: 'heat', share: 0.62 },
    { behind: 'coreBack', before: 'core', share: 0.28 }
] as const

export function compel(effect: Major<'compel'>): DrawnEffect {
    const { time } = effect
    const turned: Compelled[] = [effect, ...(effect.others ?? [])]
    const flame = { fill: '#d42a1c', stroke: '#6b0d12', width: 1 }
    const heat = { fill: '#ff9a26' }
    const core = { fill: '#fff3b8' }
    const { inks, at: part } = kit({
        glow: { fill: halo('255, 70, 40', 0.7), under: true },
        flameBack: { ...flame, under: true },
        heatBack: { ...heat, under: true },
        coreBack: { ...core, under: true },
        shackleDark: { stroke: '#15131a', width: 9, under: true },
        shackle: { stroke: '#8c8a99', width: 5.5, under: true },
        shackleLight: { stroke: '#e6e4f0', width: 1.6, under: true },
        linksDark: { stroke: '#15131a', width: 5.2 },
        links: { stroke: '#9c9aaa', width: 2.8 },
        linksLight: { stroke: '#f4f2ff', width: 0.9 },
        flame,
        heat,
        core,
        embers: { fill: '#ff6a2a' },
        embersLit: { fill: '#ffe08a' }
    })
    return {
        kind: 'drawn',
        length: time + EMBER,
        inks,
        draw(t, pen, view) {
            const drawn = {
                glow: '',
                flameBack: '',
                heatBack: '',
                coreBack: '',
                flame: '',
                heat: '',
                core: '',
                shackle: '',
                links: '',
                embers: '',
                embersLit: ''
            }
            const u = t / time
            const burning = u > 0 && u < 1
            for (const { at, outline, cord, clockwise } of turned) {
                const reach = outlineReach(outline)
                if (cord) {
                    // Shot out link by link, slack and swinging, then hauled taut.
                    const shot = easeOut(through(t, 0, 0.16 * TEMPO))
                    const slack = 1 - easeOut(through(t, 0.1 * TEMPO, time * 0.45))
                    const { from, to } = cord
                    const long = Math.hypot(to.x - from.x, to.y - from.y) || 1
                    const n = { x: -(to.y - from.y) / long, y: (to.x - from.x) / long }
                    const spot = (v: number) => {
                        const off = Math.sin(v * Math.PI * 2.6 + t * 26) * 9 * slack * swell(v)
                        return {
                            x: from.x + (to.x - from.x) * v + n.x * off,
                            y: from.y + (to.y - from.y) * v + n.y * off + 12 * slack * swell(v)
                        }
                    }
                    const LINK = 11
                    const count = Math.max(4, Math.round(long / LINK))
                    if (u < 1) {
                        for (let index = 0; index < Math.floor(count * shot); index++) {
                            const a = spot(index / count)
                            const b = spot((index + 1) / count)
                            const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
                            const place = placer(middle, Math.atan2(b.y - a.y, b.x - a.x))
                            // Each link lies flat or stands on its edge, turn about.
                            const wide = index % 2 === 0 ? 4.6 : 0.6
                            drawn.links += polygon(
                                Array.from({ length: 12 }, (_, step) => {
                                    const angle = (step / 12) * Math.PI * 2
                                    return place(
                                        Math.cos(angle) * (LINK * 0.66),
                                        Math.sin(angle) * wide
                                    )
                                })
                            )
                        }
                    }
                    const locked = through(t, 0.12 * TEMPO, 0.12 * TEMPO)
                    if (locked > 0 && u < 1)
                        drawn.shackle += loop(at, outline, view, 5 + 14 * (1 - easeOut(locked)))
                }
                // The fire, once round the foot as the pyramid turns: behind the pyramid it is drawn
                // under it, and before it, over it.
                const rx = reach * 1.2 + 14
                const direction = clockwise ? 1 : -1
                const headAt = (v: number) => Math.PI / 2 + direction * Math.PI * 2 * eased(v)
                if (burning) {
                    drawn.glow += loop(at, { kind: 'round', reach: rx * 1.6 }, view, 0)
                    const head = headAt(u)
                    const tail = head - direction * 2.3
                    const STEPS = 30
                    const points = Array.from({ length: STEPS + 1 }, (_, step) => {
                        const along = step / STEPS
                        const lick = 1 + 0.28 * Math.sin(along * 26 - t * 40)
                        return {
                            angle: tail + (head - tail) * along,
                            thick: 19 * along ** 1.25 * lick * (along > 0.93 ? (1 - along) * 14 : 1)
                        }
                    })
                    for (const { behind, before, share } of FIRE) {
                        const strip = (run: typeof points) =>
                            polygon([
                                ...run.map(({ angle, thick }) => {
                                    const place = onTable(at, rx, angle, view)
                                    return { x: place.x, y: place.y - thick * share }
                                }),
                                ...run
                                    .map(({ angle, thick }) => {
                                        const place = onTable(at, rx, angle, view)
                                        return { x: place.x, y: place.y + thick * share * 0.35 }
                                    })
                                    .reverse()
                            ])
                        let run = points.slice(0, 1)
                        points.slice(1).forEach((point, index) => {
                            const front = Math.sin(run[0]?.angle ?? 0) >= 0
                            run.push(point)
                            const crossed = Math.sin(point.angle) >= 0 !== front
                            if (crossed || index === points.length - 2) {
                                drawn[front ? before : behind] += strip(run)
                                run = [point]
                            }
                        })
                    }
                }
                // Embers shed from its head, rising and going out.
                for (let index = 0; index < 13; index++) {
                    const born = (index / 13) * time * 0.9
                    const v = (t - born) / EMBER
                    if (v <= 0 || v >= 1) continue
                    const place = onTable(
                        at,
                        rx,
                        headAt(born / time) + (index % 2 ? 0.2 : -0.2),
                        view
                    )
                    const r = (index % 3 === 0 ? 3.4 : 2.4) * (1 - v * 0.8)
                    const spark = dot(
                        place.x + Math.sin(v * 9 + index) * 6,
                        place.y - (6 + 46 * easeOut(v)) * view.rise,
                        r
                    )
                    if (index % 2 === 0) drawn.embers += spark
                    else drawn.embersLit += spark
                }
            }
            const fade = Math.min(1, u / 0.1) * (1 - through(u, 0.84, 0.16))
            pen(part('glow'), drawn.glow, 0.8 * fade)
            for (const { behind, before } of FIRE) {
                pen(part(behind), drawn[behind], fade)
                pen(part(before), drawn[before], fade)
            }
            const held = 1 - through(u, 0.8, 0.2)
            for (const name of ['shackleDark', 'shackle', 'shackleLight'] as const)
                pen(part(name), drawn.shackle, held)
            for (const name of ['linksDark', 'links', 'linksLight'] as const)
                pen(part(name), drawn.links, held)
            pen(part('embers'), drawn.embers)
            pen(part('embersLit'), drawn.embersLit)
        }
    }
}

// How long the light takes to come down before the pyramid under it is exchanged.
export const BEAM_LEAD = 0.26 * TEMPO
const BEAM = 1.1 * TEMPO

export function beam({ at, outline, height }: Major<'beam'>): DrawnEffect {
    const reach = outlineReach(outline)
    const { inks, at: part } = kit({
        pool: { fill: halo('214, 226, 255', 1), under: true },
        ...ringInks('127, 156, 255', '#ffffff'),
        shaft: {
            fill: {
                angle: 90,
                stops: [
                    [0, 'rgba(255, 246, 206, 0.85)'],
                    [0.5, 'rgba(196, 212, 255, 0.5)'],
                    [1, 'rgba(150, 178, 255, 0.35)']
                ]
            }
        },
        heart: {
            fill: {
                angle: 90,
                stops: [
                    [0, 'rgba(255, 255, 255, 0.95)'],
                    [1, 'rgba(255, 255, 255, 0.3)']
                ]
            }
        },
        motes: { fill: '#ffffff' },
        halo: { fill: halo('255, 236, 170', 0.95) },
        rays: { fill: 'rgba(255, 246, 206, 0.75)' },
        ...STAFF_INKS
    })
    return {
        kind: 'drawn',
        length: BEAM,
        lead: BEAM_LEAD,
        inks,
        draw(t, pen, view) {
            // The staff strikes the table behind the pyramid, its cross clear over it whichever way the
            // table is seen, and rises away again at the end.
            const tall = Math.max(104, (height + 58) * view.rise + 54)
            const struck = easeIn(through(t, 0, BEAM_LEAD * 0.8))
            const gone = through(t, BEAM - 0.24 * TEMPO, 0.24 * TEMPO)
            const visible = t > 0 && gone < 1
            const shiver = through(t, BEAM_LEAD * 0.8, 0.2 * TEMPO)
            const foot = {
                x: at.x + (shiver > 0 ? 1.6 * Math.sin(shiver * 22) * (1 - shiver) : 0),
                y: at.y - 5 - 74 * (1 - struck) - 22 * easeIn(gone)
            }
            const stood = staff(foot, tall, 1)
            for (const name of STAFF_PARTS)
                pen(
                    part(name),
                    visible ? stood[name] : '',
                    Math.min(1, struck * 5 + 0.2) * (1 - gone)
                )
            const over = { x: at.x, y: foot.y - tall + 22 }
            const shone = easeOut(through(t, BEAM_LEAD * 0.7, 0.16 * TEMPO)) * (1 - gone)
            pen(part('halo'), visible ? dot(over.x, over.y, 62 * shone) : '', shone)
            pen(
                part('rays'),
                visible && shone > 0
                    ? Array.from({ length: 12 }, (_, index) => {
                          const angle = (index / 12) * Math.PI * 2 + 0.26
                          const place = placer(over, angle, (index % 2 === 0 ? 62 : 46) * shone)
                          return polygon([place(0.5, -0.05), place(1, 0), place(0.5, 0.05)])
                      }).join('')
                    : '',
                shone
            )
            const down = easeOut(through(t, BEAM_LEAD * 0.8, 0.1 * TEMPO))
            const narrow = 1 - easeIn(through(t, BEAM * 0.5, BEAM * 0.42))
            const low = over.y + (at.y - over.y) * down
            const shaft = (width: number) => {
                const half = width * narrow
                if (half <= 0.5 || down <= 0) return ''
                return polygon([
                    { x: at.x - half * 0.36, y: over.y },
                    { x: at.x + half * 0.36, y: over.y },
                    ...Array.from({ length: 13 }, (_, step) => {
                        const place = onTable(at, half, (step / 12) * Math.PI, view)
                        return { x: place.x, y: place.y - at.y + low }
                    })
                ])
            }
            pen(part('shaft'), shaft(reach * 1.5 + 8), 0.9)
            pen(part('heart'), shaft(reach * 0.7 + 3), 0.55 * narrow)
            const landed = through(t, BEAM_LEAD, BEAM - BEAM_LEAD)
            const lit = landed > 0 && landed < 1
            const ring = lit ? loop(at, outline, view, 4 + 42 * easeOut(landed)) : ''
            pen(part('ring'), ring, 0.8 * (1 - landed))
            pen(part('ringLight'), ring, 1 - landed)
            pen(
                part('pool'),
                lit ? loop(at, { kind: 'round', reach: reach * 2.1 + 14 }, view, 0) : '',
                swell(landed ** 0.6)
            )
            let motes = ''
            for (let index = 0; index < 11; index++) {
                const v = through(t, BEAM_LEAD * 0.6 + index * 0.05 * TEMPO, BEAM * 0.36)
                if (v <= 0 || v >= 1) continue
                const x = at.x + (((index * 0.37) % 1) - 0.5) * (reach * 2.1 + 10) * narrow
                const y = over.y + (at.y - over.y) * (0.2 + 0.75 * v)
                motes += sparkle(x, y, (6 + 2.5 * (index % 3)) * swell(v))
            }
            pen(part('motes'), motes)
        }
    }
}

const MOTE = 0.7 * TEMPO

export function lanternLit(effect: Major<'lantern'>): DrawnEffect {
    const { from, to, fromOutline, toOutline, time } = effect
    const AFTER = 0.62 * TEMPO
    const { inks, at: part } = kit({
        left: { fill: halo('255, 190, 80', 0.9), under: true },
        pool: { fill: halo('255, 214, 120', 0.95), under: true },
        ...ringInks('240, 160, 48', '#fff0c4'),
        glow: { fill: halo('255, 206, 100', 0.95) },
        beams: { fill: 'rgba(255, 236, 150, 0.85)' },
        ...LANTERN_INKS,
        motes: { fill: '#f0a030' },
        motesLit: { fill: '#fff2b8' }
    })
    return {
        kind: 'drawn',
        length: time + Math.max(AFTER, MOTE),
        inks,
        draw(t, pen, view) {
            const v = eased(through(t, 0, time))
            const here = { x: from.x + (to.x - from.x) * v, y: from.y + (to.y - from.y) * v }
            const up = easeOut(through(t, 0, 0.14 * TEMPO))
            const gone = through(t, time + 0.3 * TEMPO, AFTER - 0.3 * TEMPO)
            const visible = t > 0 && gone < 1
            // Carried over what it sends, swinging back as it goes and forward as it stops.
            const speed = Math.cos(Math.PI * through(t, 0, time)) * (v > 0 && v < 1 ? 1 : 0)
            const still = through(t, time, 0.3 * TEMPO)
            const side = to.x >= from.x ? 1 : -1
            const swing =
                side * (0.42 * speed + (still > 0 ? -0.3 * Math.sin(still * 9) * (1 - still) : 0))
            const hook = { x: here.x, y: here.y - (92 + 25 * view.rise) * up }
            const size = 1.25 * up
            const light = placer(hook, swing, size)(0, LANTERN_LIGHT)
            const lamp = lantern(hook, swing, size)
            for (const name of LANTERN_PARTS) pen(part(name), visible ? lamp[name] : '', 1 - gone)
            const flicker = 1 + 0.06 * Math.sin(t * 34)
            pen(part('glow'), visible ? dot(light.x, light.y, 66 * size * flicker) : '', 1 - gone)
            // Its light bursts out of its windows to either side, as on his card.
            const rays = [-1, 1]
                .flatMap((way) =>
                    [-2, -1, 0, 1, 2].map((ray) => {
                        const angle = (way > 0 ? 0 : Math.PI) + swing + ray * 0.36
                        const long = (ray % 2 === 0 ? 47 : 37) * size * flicker
                        const place = placer(light, angle, long)
                        return polygon([place(0.42, -0.055), place(1, 0), place(0.42, 0.055)])
                    })
                )
                .join('')
            pen(part('beams'), visible ? rays : '', 1 - gone)
            const reach = Math.max(34, outlineReach(toOutline) * 1.5)
            pen(
                part('pool'),
                visible ? loop(here, { kind: 'round', reach: reach * 1.25 }, view, 0) : '',
                up * (1 - gone)
            )
            const leave = through(t, 0, time * 0.9)
            pen(
                part('left'),
                leave > 0 && leave < 1 ? loop(from, fromOutline, view, 14 * (1 - leave)) : '',
                1 - leave
            )
            const land = through(t, time * 0.92, 0.5 * TEMPO)
            const ring =
                land > 0 && land < 1 ? loop(to, toOutline, view, 3 + 38 * easeOut(land)) : ''
            pen(part('ring'), ring, 0.85 * (1 - land))
            pen(part('ringLight'), ring, 1 - land)
            // Motes of its light left along the way, rising as they go out.
            const distance = Math.hypot(to.x - from.x, to.y - from.y)
            const count = Math.max(12, Math.min(26, Math.round(distance / 10)))
            let motes = ''
            let lit = ''
            for (let index = 0; index < count; index++) {
                const along = (index + 0.5) / count
                const w = (t - passing(eased, along) * time) / MOTE
                if (w <= 0 || w >= 1) continue
                const off = ((index * 0.618) % 1) - 0.5
                const x = from.x + (to.x - from.x) * along + off * 38 + Math.sin(w * 6 + index) * 5
                const y =
                    from.y +
                    (to.y - from.y) * along +
                    off * 14 * view.tilt -
                    (8 + 48 * easeOut(w)) * view.rise
                const r = (index % 3 === 0 ? 4.6 : 3.2) * swell(Math.min(1, w * 1.2))
                motes += dot(x, y, r)
                lit += dot(x, y, r * 0.55)
            }
            pen(part('motes'), motes)
            pen(part('motesLit'), lit)
        }
    }
}

const ECHO = 1.05 * TEMPO

export function echo({ at, outline }: Major<'echo'>): DrawnEffect {
    const { inks, at: part } = kit({
        glow: { stroke: 'rgba(168, 132, 255, 0.5)', width: 16, under: true },
        flash: { fill: 'rgba(206, 184, 255, 0.75)', under: true },
        ...GARLAND_INKS,
        ribbons: { fill: '#d5232f', stroke: '#5c0a12', width: 1, under: true },
        gem: { fill: '#fff0a0', under: true },
        gemShade: { fill: '#dd9a1a', stroke: GOLD_EDGE, width: 0.8, under: true },
        glints: { fill: '#fbf7ff' }
    })
    return {
        kind: 'drawn',
        length: ECHO,
        inks,
        draw(t, pen, view) {
            // The wreath grows as it closes in, holds a moment round the territory, and opens again.
            const close = easeOut(through(t, 0, 0.4 * TEMPO))
            const gone = easeIn(through(t, ECHO - 0.28 * TEMPO, 0.28 * TEMPO))
            const visible = t > 0 && gone < 1
            const grow = 12 + 34 * (1 - close) + 18 * gone
            const size = 21 * (0.3 + 0.7 * close)
            const COUNT = 38
            const way = rim(at, outline, view, grow, COUNT)
            const wreath = garland(way, size)
            for (const name of GARLAND_PARTS)
                pen(part(name), visible ? wreath[name] : '', Math.min(1, close * 1.8) * (1 - gone))
            pen(part('glow'), visible ? loop(at, outline, view, grow) : '', close * (1 - gone))
            // Bound with red ribbon at its head and its foot, as on her card, and set with stars.
            const highest = way.reduce((best, point) => (point.y < best.y ? point : best), at)
            const lowest = way.reduce((best, point) => (point.y > best.y ? point : best), at)
            let ribbons = ''
            for (const end of [
                { x: at.x, y: highest.y },
                { x: at.x, y: lowest.y }
            ]) {
                for (const turn of [0.75, -0.75]) {
                    const place = placer(end, turn, close)
                    ribbons += polygon([
                        place(-15, -3.6),
                        place(15, -3.6),
                        place(15, 3.6),
                        place(-15, 3.6)
                    ])
                }
            }
            pen(part('ribbons'), visible ? ribbons : '', close * (1 - gone))
            const flash = through(t, 0.34 * TEMPO, 0.5 * TEMPO)
            pen(
                part('flash'),
                flash > 0 && flash < 1 ? loop(at, outline, view, 2) : '',
                0.8 * swell(flash)
            )
            let gems = ''
            let shade = ''
            let glints = ''
            const wide = rim(at, outline, view, grow + 6, 12)
            wide.forEach((point, index) => {
                const v = through(t, (0.3 + (index % 4) * 0.06) * TEMPO, 0.5 * TEMPO)
                if (v <= 0 || v >= 1) return
                const place = { x: point.x, y: point.y - 26 * easeOut(v) * view.rise }
                if (index % 2 === 0) {
                    const each = cutStar(place, 13 * swell(v), 6 * swell(v), 5, -Math.PI / 2 + v)
                    gems += each.lit
                    shade += each.shaded
                } else glints += sparkle(place.x, place.y, 13 * swell(v))
            })
            pen(part('gemShade'), shade)
            pen(part('gem'), gems)
            pen(part('glints'), glints)
        }
    }
}

const SWAP = 0.78 * TEMPO
const HAND = [-1, 0, 1] as const

export function swap(effect: Major<'swap'>): DrawnEffect {
    const { a, b, aOutline, aBase, bOutline, bBase, colors } = effect
    const FAN = 0.16 * TEMPO
    const TAKE = 0.2 * TEMPO
    const landed = FAN + SWAP
    const { inks, at: part } = kit({
        ...ringInks('150, 168, 220', '#ffffff'),
        one: { fill: colors[0], stroke: 'rgba(255, 255, 255, 0.7)', width: 1 },
        other: { fill: colors[1], stroke: 'rgba(255, 255, 255, 0.7)', width: 1 },
        glints: { fill: '#ffffff' }
    })
    const long = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const bow = Math.max(38, Math.min(76, long * 0.4))
    const n = { x: (-(b.y - a.y) / long) * bow, y: ((b.x - a.x) / long) * bow }
    // Held over its pyramid, each hand crosses to the other's on its own side of the way.
    const raised = (at: Point) => ({ x: at.x, y: at.y - 26 })
    const crossing = (hand: number, v: number) => {
        const [from, to] = hand === 0 ? [raised(a), raised(b)] : [raised(b), raised(a)]
        const side = (hand === 0 ? -1 : 1) * swell(v)
        return {
            x: from.x + (to.x - from.x) * v + n.x * side,
            y: from.y + (to.y - from.y) * v + n.y * side
        }
    }
    return {
        kind: 'drawn',
        length: landed + TAKE + 0.4 * TEMPO,
        backs: colors.flatMap((edge) => HAND.map(() => ({ edge }))),
        backsAt: inks.length - 1,
        inks,
        draw(t, pen, view, lay) {
            const up = easeOut(through(t, 0, FAN))
            const raw = through(t, FAN * 0.7, SWAP)
            const v = eased(raw)
            const taken = easeIn(through(t, landed, TAKE))
            colors.forEach((_, hand) => {
                const here = crossing(hand, v)
                const base = hand === 0 ? b : a
                HAND.forEach((leaf, index) => {
                    const back = hand * HAND.length + index
                    if (up <= 0 || taken >= 1) {
                        lay(back)
                        return
                    }
                    const spread = 1 - 0.6 * swell(v)
                    lay(back, {
                        x: here.x + leaf * 13 * spread * up + (base.x - here.x) * taken,
                        y: here.y + Math.abs(leaf) * 2.5 + (base.y - here.y) * taken,
                        width: 31 * up * (1 - 0.7 * taken),
                        turn: leaf * 17 * spread + (hand === 0 ? 1 : -1) * 14 * swell(v),
                        opacity: Math.min(1, up * 2)
                    })
                })
                pen(
                    part(hand === 0 ? 'one' : 'other'),
                    raw > 0 && raw < 1
                        ? ribbon(
                              Array.from({ length: 14 }, (_, lag) =>
                                  crossing(hand, v - lag * Math.min(0.03, v / 13))
                              ),
                              22 * swell(v)
                          )
                        : '',
                    0.85
                )
            })
            const land = through(t, landed + TAKE * 0.6, 0.42 * TEMPO)
            const lit = land > 0 && land < 1
            const rings = lit
                ? loop(aBase, aOutline, view, 3 + 32 * easeOut(land)) +
                  loop(bBase, bOutline, view, 3 + 32 * easeOut(land))
                : ''
            pen(part('ring'), rings, 1 - land)
            pen(part('ringLight'), rings, 1 - land)
            let glints = ''
            for (let index = 0; index < 10 && lit; index++) {
                const at = index % 2 === 0 ? aBase : bBase
                const place = onTable(at, 34 + 16 * land, index * 1.9, view)
                glints += sparkle(place.x, place.y - 26 * land * view.rise, 9 * swell(land))
            }
            pen(part('glints'), glints)
        }
    }
}

const SOUND = 0.95 * TEMPO

export function call({ at, outline, base }: Major<'call'>): DrawnEffect {
    const RAISE = 0.18 * TEMPO
    const LOWER = 0.24 * TEMPO
    const length = RAISE + SOUND + LOWER * 0.4
    const TURN = -0.52
    const { inks, at: part } = kit({
        ...ringInks('217, 84, 46', '#ffe9c8'),
        glow: { fill: halo('255, 226, 150', 0.9) },
        waves: { fill: '#e2662e', stroke: '#8c2a0c', width: 0.9 },
        wavesLit: { fill: '#ffe6a4' },
        ...TRUMPET_INKS,
        glints: { fill: '#fffdf0' }
    })
    return {
        kind: 'drawn',
        length,
        inks,
        draw(t, pen, view) {
            const up = easeOut(through(t, 0, RAISE))
            const gone = through(t, length - LOWER, LOWER)
            const visible = t > 0 && gone < 1
            const lips = { x: at.x - 38, y: at.y - 6 - 34 * (1 - view.rise) }
            // It swells a little with each of its three notes.
            const NOTES = 3
            const note = through(t, RAISE * 0.8, SOUND * 0.75) * NOTES
            const blown = note > 0 && note < NOTES ? Math.abs(Math.sin(note * Math.PI)) : 0
            const turn = TURN + 0.35 * (1 - up) - 0.04 * blown
            const size = 1.04 * up * (1 + 0.04 * blown) * (1 - 0.3 * easeIn(gone))
            const horn = trumpet(lips, turn, size, t * 9)
            for (const name of TRUMPET_PARTS) pen(part(name), visible ? horn[name] : '', 1 - gone)
            const mouth = placer(lips, turn, size)(91, 0)
            pen(
                part('glow'),
                visible ? dot(mouth.x, mouth.y, (34 + 20 * blown) * up) : '',
                (0.6 + 0.4 * blown) * (1 - gone)
            )
            // Waves of sound out of its bell, widening as they go.
            let waves = ''
            let lit = ''
            const ahead = placer(mouth, turn)
            for (let index = 0; index < NOTES * 2; index++) {
                const u = through(t, RAISE * 0.8 + (index / (NOTES * 2)) * SOUND * 0.6, 0.5 * TEMPO)
                if (u <= 0 || u >= 0.85) continue
                const r = 14 + 74 * easeOut(u)
                const arc = (thick: number) => {
                    const side = (out: number) =>
                        Array.from({ length: 15 }, (_, step) => {
                            const along = step / 14
                            const angle = (along - 0.5) * 1.75
                            const edge = r + out * thick * Math.sin(Math.PI * along)
                            return ahead(Math.cos(angle) * edge - 6, Math.sin(angle) * edge)
                        })
                    return polygon([...side(1), ...side(-1).reverse()])
                }
                const wide = (index % 2 === 0 ? 6.5 : 4) * (1 - u)
                waves += arc(wide)
                lit += arc(wide * 0.45)
            }
            pen(part('waves'), waves)
            pen(part('wavesLit'), lit)
            const spread = through(t, 0, 0.6 * TEMPO)
            const ring =
                spread > 0 && spread < 1 ? loop(base, outline, view, 4 + 34 * easeOut(spread)) : ''
            pen(part('ring'), ring, 0.8 * (1 - spread))
            pen(part('ringLight'), ring, 1 - spread)
            let glints = ''
            for (let index = 0; index < 9; index++) {
                const v = through(t, RAISE + index * 0.07 * TEMPO, 0.45 * TEMPO)
                if (v <= 0 || v >= 1) continue
                const place = ahead(24 + 62 * easeOut(v), (((index * 0.618) % 1) - 0.5) * 90 * v)
                glints += sparkle(place.x, place.y, (8 + 3 * (index % 3)) * swell(v))
            }
            pen(part('glints'), glints)
        }
    }
}
