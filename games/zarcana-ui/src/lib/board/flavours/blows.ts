import type { Point } from '@tabletop/common'
import { type DrawnEffect, fx, type Outline, TEMPO } from '@tabletop/card-territory-ui'
import { crown, CROWN_INKS, CROWN_PARTS } from './parts.js'

// The flavours of the powers that take something off the table.

const {
    dot,
    eased,
    easeIn,
    easeOut,
    kit,
    loop,
    outlineReach,
    polygon,
    ribbon,
    swell,
    through,
    onTable,
    scaled
} = fx

// The Emperor's demand, over his attack: as many cards as he asks for are pulled out of the pyramid
// struck, gather in a fan over his own under his crown, and are taken in.
export function levy(from: Point, to: Point, count: number, start: number): DrawnEffect {
    const EACH = 0.48 * TEMPO
    const GAP = 0.1 * TEMPO
    const HOLD = 0.3 * TEMPO
    const TAKE = 0.26 * TEMPO
    const gathered = start + (count - 1) * GAP + EACH
    const WIDTH = 33
    const fan = { x: to.x, y: to.y - 34 }
    return {
        kind: 'drawn',
        length: gathered + HOLD + TAKE,
        backs: Array.from({ length: count }, () => ({})),
        inks: CROWN_PARTS.map((part) => CROWN_INKS[part]),
        backsAt: 0,
        draw(t, pen, _view, lay) {
            const taken = easeIn(through(t, gathered + HOLD, TAKE))
            for (let index = 0; index < count; index++) {
                const v = through(t, start + index * GAP, EACH)
                if (v <= 0 || taken >= 1) {
                    lay(index)
                    continue
                }
                const along = eased(v)
                const leaf = index - (count - 1) / 2
                const place = { x: fan.x + leaf * 20, y: fan.y + Math.abs(leaf) * 4 }
                const x = from.x + (place.x - from.x) * along
                const y = from.y + (place.y - from.y) * along - 62 * swell(along)
                lay(index, {
                    x: x + (to.x - x) * taken,
                    y: y + (to.y - y) * taken,
                    width: WIDTH * Math.min(1, 0.35 + v * 3) * (1 - 0.75 * taken),
                    turn:
                        leaf * 15 * along + 200 * (1 - along) * (index % 2 ? 1 : -1) * (1 - along),
                    opacity: Math.min(1, v * 6)
                })
            }
            const shown = through(t, start, 0.24 * TEMPO)
            const pop = shown < 1 ? 1.18 * Math.sin((shown * Math.PI) / 1.7) : 1
            const over = { x: to.x, y: fan.y - 47 + 30 * taken }
            const worn =
                shown > 0 && taken < 1 ? crown(over, 27 * pop * (1 - 0.6 * taken)) : undefined
            CROWN_PARTS.forEach((part, index) => pen(index, worn?.[part] ?? ''))
        }
    }
}

// The Hanged Man: the space itself opens, a funnel darkening as it goes down, whirling everything on
// it in.
export function hangedMan(at: Point, outline: Outline): DrawnEffect {
    const LENGTH = 1.05 * TEMPO
    const reach = outlineReach(outline)
    const DEPTHS = ['#4b3a9a', '#36287a', '#241a58', '#150f38', '#07051a'] as const
    const { inks, at: part } = kit({
        glow: { stroke: 'rgba(150, 120, 255, 0.45)', width: 13, under: true },
        rim: { stroke: '#c9b8ff', width: 2.6, under: true },
        depth0: { fill: DEPTHS[0], under: true },
        depth1: { fill: DEPTHS[1], under: true },
        depth2: { fill: DEPTHS[2], under: true },
        depth3: { fill: DEPTHS[3], under: true },
        depth4: { fill: DEPTHS[4], under: true },
        dim: { fill: 'rgba(148, 124, 240, 0.55)', under: true },
        arms: { fill: '#d9ccff', under: true },
        streaks: { fill: '#e4dbff' },
        motes: { fill: '#ffffff' }
    })
    return {
        kind: 'drawn',
        length: LENGTH,
        lead: 0.16 * TEMPO,
        inks,
        draw(t, pen, view) {
            const u = t / LENGTH
            const open = easeOut(through(u, 0, 0.18))
            const shut = easeIn(through(u, 0.58, 0.42))
            const share = open * (1 - 0.98 * shut)
            const still = u < 1
            const mouth = scaled(outline, share)
            pen(part('glow'), still ? loop(at, mouth, view, 5) : '', 1 - shut * 0.6)
            pen(part('rim'), still ? loop(at, mouth, view, 3) : '')
            // Each level lower down the funnel, smaller and a little nearer the viewer's side.
            const levels = [1, 0.8, 0.6, 0.41, 0.23]
            const level = (size: number) => ({
                x: at.x,
                y: at.y + (1 - size) * 15 * share * view.rise
            })
            levels.forEach((size, index) => {
                const names = ['depth0', 'depth1', 'depth2', 'depth3', 'depth4'] as const
                const name = names[index]
                if (name)
                    pen(
                        part(name),
                        still ? loop(level(size), scaled(outline, share * size), view, 2) : ''
                    )
            })
            // The whirl: arms winding down, faster as it closes.
            const arm = (turn: number, width: number, long: number) => {
                const points = Array.from({ length: 22 }, (_, step) => {
                    const along = step / 21
                    const size = (1 - along * 0.86) * (0.97 - long)
                    return onTable(
                        level(size),
                        reach * share * size,
                        turn + along * 3.4 + t * 8 + 6 * shut,
                        view
                    )
                })
                return ribbon(points, width * share)
            }
            const turns = [0, 1, 2, 3, 4].map((index) => (index / 5) * Math.PI * 2)
            pen(part('dim'), still ? turns.map((turn) => arm(turn + 0.42, 11, 0.02)).join('') : '')
            pen(part('arms'), still ? turns.map((turn) => arm(turn, 5.5, 0)).join('') : '')
            // Streaks and motes drawn in from round about, over the pyramids.
            let streaks = ''
            let motes = ''
            for (let index = 0; index < 18 && u < 0.74; index++) {
                const v = (u * 1.8 + index * 0.137) % 1
                const angle = index * 2.4 + v * 1.1
                const far = (w: number) => reach * (1.75 - 1.15 * easeIn(w)) + 12
                if (index % 3 === 0) {
                    const mote = onTable(at, far(v), angle, view)
                    motes += dot(mote.x, mote.y - 7 * (1 - v) * view.rise, 2.7 * swell(v))
                } else {
                    streaks += ribbon(
                        [0, 1, 2, 3].map((lag) =>
                            onTable(at, far(Math.max(0, v - lag * 0.045)), angle - lag * 0.05, view)
                        ),
                        4.5 * swell(v)
                    )
                }
            }
            pen(part('streaks'), streaks, 0.8 * open)
            pen(part('motes'), motes)
        }
    }
}

// Death's two blows as one: his scythe swung back across after the sword, cutting a great dark slash
// through what it strikes, pale along its edge.
export function scythe(at: Point, start: number): DrawnEffect {
    const RAISE = 0.1 * TEMPO
    const SWEEP = 0.36 * TEMPO
    const FADE = 0.3 * TEMPO
    const LONG = 96
    const { inks, at: part } = kit({
        slash: { fill: '#231638' },
        slashEdge: { fill: '#f3efff' },
        handle: {
            fill: {
                angle: 0,
                stops: [
                    [0, '#8a6238'],
                    [0.5, '#5b3b1e'],
                    [1, '#2e1c0d']
                ]
            },
            stroke: '#1d1108',
            width: 1.4
        },
        grips: { fill: '#4a2f18', stroke: '#1d1108', width: 1.1 },
        blade: {
            fill: {
                angle: 70,
                stops: [
                    [0, '#4b5269'],
                    [0.45, '#aab4cb'],
                    [1, '#e8eefb']
                ]
            },
            stroke: '#141726',
            width: 1.8
        },
        edge: { fill: '#ffffff' },
        collar: { fill: '#c9973a', stroke: '#3d2606', width: 1.1 }
    })
    return {
        kind: 'drawn',
        length: start + SWEEP + FADE,
        inks,
        draw(t, pen) {
            const raised = through(t, start - RAISE, RAISE)
            const sweep = easeOut(through(t, start, SWEEP))
            const gone = through(t, start + SWEEP * 0.72, FADE * 0.7)
            const visible = raised > 0 && gone < 1
            // Swung over from low on the right round to low on the left.
            const pivot = { x: at.x + 4, y: at.y + 34 }
            const FROM = 1.75
            const ROUND = 3.5
            const angle = FROM - ROUND * sweep
            const place = (x: number, y: number, turn = angle): Point => ({
                x: pivot.x + x * Math.cos(turn) - y * Math.sin(turn),
                y: pivot.y + (x * Math.sin(turn) + y * Math.cos(turn)) * 0.86
            })
            const curve = (from: [number, number], bend: [number, number], to: [number, number]) =>
                Array.from({ length: 13 }, (_, step) => {
                    const v = step / 12
                    const w = 1 - v
                    return place(
                        w * w * from[0] + 2 * w * v * bend[0] + v * v * to[0],
                        w * w * from[1] + 2 * w * v * bend[1] + v * v * to[1]
                    )
                })
            const ink = (name: Parameters<typeof part>[0], d: string, opacity = 1) =>
                pen(part(name), visible ? d : '', opacity * Math.min(1, raised * 2) * (1 - gone))
            const back = curve([4, -LONG - 5], [-54, -LONG - 16], [-94, -LONG + 38])
            const inside = curve([2, -LONG + 13], [-46, -LONG + 4], [-94, -LONG + 38])
            ink('blade', polygon([...back, ...[...inside].reverse()]))
            const honed = curve([2, -LONG + 8.5], [-46, -LONG], [-94, -LONG + 38])
            ink('edge', polygon([...honed, ...[...inside].reverse()]), 0.9)
            ink(
                'handle',
                polygon([
                    ...curve([-3, 20], [-8, -44], [-1, -LONG - 7]),
                    ...curve([5, -LONG - 7], [-1, -44], [3.5, 20])
                ])
            )
            const grip = (y: number) =>
                polygon([place(-3, y), place(-17, y - 5), place(-17, y - 10), place(-3, y - 6)])
            ink('grips', grip(-16) + grip(-48))
            ink(
                'collar',
                polygon([
                    place(-5, -LONG - 8),
                    place(8, -LONG - 8),
                    place(7, -LONG + 14),
                    place(-5, -LONG + 14)
                ])
            )
            // The slash it leaves, thickest behind the blade, its tail drawn after it as it goes.
            const tail = easeIn(through(t, start + SWEEP * 0.5, SWEEP * 0.5 + FADE * 0.7))
            const cut = (width: number) => {
                if (sweep <= tail) return ''
                const outer: Point[] = []
                const inner: Point[] = []
                for (let step = 0; step <= 26; step++) {
                    const share = step / 26
                    const turn = FROM - ROUND * (tail + (sweep - tail) * share)
                    const thick = width * Math.sin(Math.PI * Math.min(1, share * 0.62 + 0.03))
                    outer.push(place(-22, -LONG - 6, turn))
                    inner.push(place(-22, -LONG - 6 + thick, turn))
                }
                return polygon([...outer, ...inner.reverse()])
            }
            pen(part('slash'), cut(46), 0.92 * (1 - tail * 0.5))
            pen(part('slashEdge'), cut(10), 1 - tail * 0.5)
        }
    }
}
