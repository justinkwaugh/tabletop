import type { Point } from '@tabletop/common'
import {
    type BoardView,
    type DrawnEffect,
    type Exchange,
    fx,
    type Linear,
    type Pip,
    teardropOn,
    TEMPO
} from '@tabletop/card-territory-ui'
import { DAWN, NIGHT } from '$lib/model/badgeInks.js'

// A pyramid grown: a pyramid a size up is the one there with a storey more under it. The storey comes
// up out of the card and lifts the pyramid; its pips light up and stay down by the card as it goes up
// past them, one more joins them, and they cool into the pips of the one pyramid it has become.

const { eased, easeOut, kit, loop, polygon, polyline, spring, through } = fx

// One of the two sizes: its base's side, its height, and its pips on the screen about its middle, face
// by face, drawn `scale` times their size.
type Size = { side: number; height: number; pips: readonly Pip[] }
type Growing = {
    pieceId: number
    from: Point
    to: Point
    was: Size
    now: Size
    scale: number
    reach: number
    yaw: number
    // How much a height above the table shows on the screen.
    rise: number
}

// The walls of a pyramid with its base's middle at `at` between two heights, by how far each reaches
// from its axis: their corners, two below and two above, whether they face away, and whether the
// light falls on them.
type Wall = { points: [Point, Point, Point, Point]; away: boolean; lit: boolean }
function courseOf(
    at: Point,
    view: BoardView,
    yaw: number,
    [low, lowHalf]: readonly [number, number],
    [high, highHalf]: readonly [number, number]
): Wall[] {
    const spot = (half: number, index: number, z: number): Point => {
        const turn = yaw + Math.PI / 4 + (index * Math.PI) / 2
        const far = half * Math.SQRT2
        return {
            x: at.x + Math.cos(turn) * far,
            y: at.y - Math.sin(turn) * far * view.tilt - z * view.rise
        }
    }
    return [0, 1, 2, 3].map((wall) => {
        const faces = yaw + ((wall + 1) * Math.PI) / 2
        const [a, b] = [spot(lowHalf, wall, low), spot(lowHalf, wall + 1, low)]
        const [c, d] = [spot(highHalf, wall + 1, high), spot(highHalf, wall, high)]
        return {
            points: [a, b, c, d],
            away: !view.flat && Math.sin(faces) > 0,
            lit: Math.cos(faces) < 0
        }
    })
}

function partway(from: Linear, to: Linear, share: number): Linear {
    const between = (a: number, b: number) => a + (b - a) * share
    return {
        a: between(from.a, to.a),
        b: between(from.b, to.b),
        c: between(from.c, to.c),
        d: between(from.d, to.d)
    }
}

const times = ({ a, b, c, d }: Linear, size: number): Linear => ({
    a: a * size,
    b: b * size,
    c: c * size,
    d: d * size
})

const LIFT = kit({
    pool: { fill: fx.halo('249, 203, 12', 0.85), under: true },
    behind: { fill: '#151d40', stroke: NIGHT.edge, width: 0.9, under: true },
    left: { fill: '#40589f', stroke: NIGHT.edge, width: 0.9 },
    right: { fill: '#253568', stroke: NIGHT.edge, width: 0.9 },
    sill: { stroke: DAWN.light, width: 2.6 },
    foot: { stroke: DAWN.ring, width: 2.6 },
    dropEdge: { fill: NIGHT.edge, stroke: NIGHT.edge, width: 1.5 },
    drops: { fill: '#ffc93a' },
    dropsLit: { fill: '#fff3b8' },
    ring: { stroke: DAWN.light, width: 3, under: true }
})

const RISES_AT = 0.08 * TEMPO
const RISE = 0.42 * TEMPO
const JOINS_AT = RISES_AT + RISE + 0.12 * TEMPO
const JOIN = 0.2 * TEMPO
const LENGTH = JOINS_AT + JOIN + 0.2 * TEMPO
// How far the storey stands proud of the pyramid's faces.
const PROUD = 0.9

const climbed = (t: number) => spring(through(t, RISES_AT, RISE))
const joined = (t: number) => eased(through(t, JOINS_AT, JOIN))
const slid = (t: number) => eased(through(t, 0, RISES_AT + RISE * 0.45))

export function lifted(growing: Growing): { effect: DrawnEffect; exchange: Exchange } {
    const { pieceId, from, to, was, now, scale, reach, yaw, rise } = growing
    const storey = now.height - was.height
    // Both sizes show the same faces, each with one pip more than it had.
    const faces = now.pips.length - was.pips.length
    const row = now.pips.length / faces

    // Where each lit pip is, `up` of the way through the rise, and how large.
    const lights = (t: number, up: number): { at: Point; axes: Linear }[] =>
        now.pips.map((pip, index) => {
            const face = Math.floor(index / row)
            const old = index % row < row - 1 ? was.pips[index - face] : undefined
            if (!old) {
                const size = spring(through(t, RISES_AT + RISE * 0.62, 0.24 * TEMPO))
                return { at: pip, axes: times(pip.axes, size) }
            }
            return {
                at: { x: old.x + (pip.x - old.x) * up, y: old.y + (pip.y - old.y) * up },
                axes: partway(old.axes, pip.axes, Math.min(1, up))
            }
        })

    const exchange: Exchange = {
        pieceId,
        length: LENGTH,
        pose: (t) => ({
            along: slid(t),
            gone: {
                up: storey * climbed(t) * rise,
                scale: 1,
                opacity: 1 - through(joined(t), 0.5, 0.5),
                pips: 1 - through(t, 0, RISES_AT)
            },
            placed: { up: 0, scale: 1, opacity: Math.min(1, joined(t) * 2) }
        })
    }
    const effect: DrawnEffect = {
        kind: 'drawn',
        length: LENGTH,
        inks: LIFT.inks,
        draw(t, pen, view) {
            const along = slid(t)
            const at = { x: from.x + (to.x - from.x) * along, y: from.y + (to.y - from.y) * along }
            const up = climbed(t)
            const left = 1 - joined(t)
            pen(
                LIFT.at('pool'),
                loop(at, { kind: 'round', reach: reach * (1.7 + 0.6 * up) }, view, 0),
                Math.min(1, up) * left
            )
            // As much of the storey as is out of the card, so its foot spreads as it comes.
            const head = was.side / 2 + PROUD
            const foot = head + ((now.side - was.side) / 2) * up
            const walls = { behind: '', left: '', right: '', sill: '', foot: '' }
            if (up > 0.03)
                for (const wall of courseOf(at, view, yaw, [0, foot], [storey * up, head])) {
                    const [a, b, c, d] = wall.points
                    walls[wall.away ? 'behind' : wall.lit ? 'left' : 'right'] += polygon([
                        a,
                        b,
                        c,
                        d
                    ])
                    if (wall.away) continue
                    walls.sill += polyline([d, c])
                    walls.foot += polyline([a, b])
                }
            for (const name of ['behind', 'left', 'right', 'sill', 'foot'] as const)
                pen(LIFT.at(name), walls[name], left)

            const shown = lights(t, up)
            const drops = (size: number) =>
                shown
                    .filter(({ axes }) => Math.abs(axes.a * axes.d - axes.b * axes.c) > 0.02)
                    .map((light) =>
                        polygon(
                            teardropOn(
                                { x: at.x + light.at.x * scale, y: at.y + light.at.y * scale },
                                times(light.axes, size * scale)
                            )
                        )
                    )
                    .join('')
            const glows =
                through(t, 0, RISES_AT) *
                (1 - eased(through(t, JOINS_AT + JOIN * 0.5, 0.26 * TEMPO)))
            pen(LIFT.at('dropEdge'), drops(1), glows)
            pen(LIFT.at('drops'), drops(1), glows)
            pen(LIFT.at('dropsLit'), drops(0.55), glows)

            const out = through(t, RISES_AT + RISE - 0.1 * TEMPO, 0.42 * TEMPO)
            const spread = reach * (1.35 + 0.9 * easeOut(out))
            pen(
                LIFT.at('ring'),
                out > 0 && out < 1 ? loop(at, { kind: 'round', reach: spread }, view, 0) : '',
                1 - out
            )
        }
    }
    return { effect, exchange }
}
