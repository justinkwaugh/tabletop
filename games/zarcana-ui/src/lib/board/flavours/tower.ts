import type { Point } from '@tabletop/common'
import {
    type BoardView,
    type DrawnEffect,
    fx,
    type Ink,
    type Outline,
    TEMPO,
    type Vec3
} from '@tabletop/card-territory-ui'
import { crown, CROWN_INKS, CROWN_PARTS } from './parts.js'

const { dot, easeIn, easeOut, kit, loop, polygon, polyline, starPath, through, onTable } = fx

// A tongue of flame `size` tall over its foot, its tip licking about; `share` of it, for the hotter
// flames within.
export function flame(foot: Point, size: number, share: number, sway: number): string {
    if (size * share <= 0.6) return ''
    const STEPS = 11
    const side = (sign: number) =>
        Array.from({ length: STEPS + 1 }, (_, step) => {
            const v = step / STEPS
            const width = Math.sin(Math.PI * Math.min(1, v * 0.86 + 0.14) ** 0.62) * (1 - v) ** 0.45
            const bend = Math.sin(v * 4.2 + sway) * v ** 1.4 * 0.24
            return {
                x: foot.x + (sign * width * 0.34 + bend) * size * share,
                y: foot.y - (v * share + (1 - share) * 0.12) * size
            }
        })
    return polygon([...side(-1), ...side(1).reverse()])
}

// Fire, from its red edge to its white heart: how much of a flame each is.
export const FIRE = [
    { part: 'fireGlow', share: 1.28, opacity: 0.28 },
    { part: 'fireEdge', share: 1, opacity: 1 },
    { part: 'fire', share: 0.76, opacity: 1 },
    { part: 'fireWithin', share: 0.53, opacity: 1 },
    { part: 'fireHeart', share: 0.29, opacity: 0.95 }
] as const

export const FIRE_INKS = {
    fireGlow: { fill: '#ffb84a' },
    fireEdge: { fill: '#e8391a', stroke: '#8c1a08', width: 1 },
    fire: { fill: '#ff8a1c' },
    fireWithin: { fill: '#ffd23f' },
    fireHeart: { fill: '#fffbe0' }
} as const satisfies Record<string, Ink>

const STORM = kit({
    wash: { fill: '#ffd34d', under: true },
    dust: { fill: '#d8cfbf', stroke: '#8d8474', width: 1.2, under: true },
    ring: { stroke: '#fff3c0', width: 3, under: true },
    flash: { fill: '#ffdf6b' },
    boltGlow: { stroke: '#ffc928', width: 13 },
    bolt: { stroke: '#fffdf0', width: 4.5 },
    shade: { fill: '#574e44', stroke: '#241f1a', width: 1.2 },
    plain: { fill: '#8f8475', stroke: '#241f1a', width: 1.2 },
    bright: { fill: '#c9bda8', stroke: '#241f1a', width: 1.2 },
    ...CROWN_INKS,
    ...FIRE_INKS
})

// A block of masonry thrown through the air: its faces towards the viewer, lit from above.
type Block = {
    half: Vec3
    velocity: Vec3
    height: number
    axis: Vec3
    spin: number
    start: number
    from: Point
}

const LIGHT: Vec3 = normalize([-0.45, -0.35, 0.82])
const CUBE = [
    [0, 1, 2],
    [1, 2, 0],
    [2, 0, 1]
] as const

function turned([x, y, z]: Vec3, [a, b, c]: Vec3, angle: number): Vec3 {
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const along = (x * a + y * b + z * c) * (1 - cos)
    return [
        x * cos + (b * z - c * y) * sin + a * along,
        y * cos + (c * x - a * z) * sin + b * along,
        z * cos + (a * y - b * x) * sin + c * along
    ]
}

// Its faces by how they are lit: bright, plain, in shade.
function blockFaces(
    block: Block,
    at: Point,
    height: number,
    angle: number,
    share: number,
    view: BoardView
): [string, string, string] {
    const faces: [string, string, string] = ['', '', '']
    for (const [axis, u, v] of CUBE) {
        for (const side of [-1, 1]) {
            const point = (us: number, vs: number): Vec3 => {
                const corner: [number, number, number] = [0, 0, 0]
                corner[axis] = side * block.half[axis] * share
                corner[u] = us * block.half[u] * share
                corner[v] = vs * block.half[v] * share
                return turned(corner, block.axis, angle)
            }
            const outward: [number, number, number] = [0, 0, 0]
            outward[axis] = side
            const normal = turned(outward, block.axis, angle)
            const seen = normal.reduce(
                (sum, value, index) => sum + value * (view.toViewer[index] ?? 0),
                0
            )
            if (seen <= 0) continue
            const lit = normal.reduce((sum, value, index) => sum + value * (LIGHT[index] ?? 0), 0)
            const corners = [point(-1, -1), point(1, -1), point(1, 1), point(-1, 1)].map(
                ([x, y, z]) => ({
                    x: at.x + x,
                    y: at.y - y * view.tilt - (z + height) * view.rise
                })
            )
            faces[lit > 0.5 ? 0 : lit > -0.05 ? 1 : 2] += polygon(corners)
        }
    }
    return faces
}

function normalize([x, y, z]: Vec3): Vec3 {
    const length = Math.hypot(x, y, z) || 1
    return [x / length, y / length, z / length]
}

// The Tower, as on its card: lightning strikes, the tower's stones fly and tumble across the table,
// its crown is knocked off the top, and flames fall.
const BOLT = 0.13 * TEMPO
export function tower(at: Point, outline: Outline): DrawnEffect {
    const AFTER = 1.05 * TEMPO
    const GRAVITY = 1050
    const random = fx.seeded(Math.round(at.x * 7 + at.y * 13) + 41)
    const between = (low: number, high: number) => low + (high - low) * random()
    const forked = (from: Point, to: Point, steps: number, wild: number): Point[] =>
        Array.from({ length: steps + 1 }, (_, step) => {
            const along = step / steps
            const off = step === 0 || step === steps ? 0 : (random() - 0.5) * wild
            return {
                x: from.x + (to.x - from.x) * along + off,
                y: from.y + (to.y - from.y) * along
            }
        })
    const bolts = [
        forked({ x: at.x + 46, y: at.y - 330 }, at, 9, 62),
        forked({ x: at.x - 30, y: at.y - 330 }, at, 9, 70)
    ]
    const forks = bolts.map((bolt) =>
        [3, 5, 6].map((joint, index) => {
            const from = bolt[joint] ?? at
            const side = index % 2 === 0 ? 1 : -1
            return forked(from, { x: from.x + side * (46 + 20 * random()), y: from.y + 62 }, 4, 26)
        })
    )
    const BLOCKS = 13
    const blocks: Block[] = Array.from({ length: BLOCKS }, (_, index) => {
        const angle = (index / BLOCKS) * Math.PI * 2 + between(-0.25, 0.25)
        const speed = between(70, 270)
        const size = index < 5 ? between(11, 16) : between(5, 10)
        return {
            half: [size, size * between(0.6, 0.85), size * between(0.5, 0.75)],
            velocity: [Math.cos(angle) * speed, Math.sin(angle) * speed, between(190, 430)],
            height: between(4, 44),
            axis: normalize([between(-1, 1), between(-1, 1), between(-0.6, 0.6)]),
            spin: between(5, 13) * (random() < 0.5 ? -1 : 1),
            start: between(0, 6),
            from: { x: at.x + Math.cos(angle) * 16, y: at.y - Math.sin(angle) * 11 }
        }
    })
    // Flames falling as on the card, and more left burning a moment where the tower stood.
    const falling = Array.from({ length: 10 }, () => ({
        x: between(-108, 108),
        top: between(80, 195),
        start: between(0, 0.32),
        size: between(23, 36),
        phase: between(0, 6)
    }))
    const burning = Array.from({ length: 7 }, (_, index) => ({
        x: (index - 3) * 19 + between(-6, 6),
        y: between(-10, 18),
        start: between(0.02, 0.12),
        size: between(30, 52),
        phase: between(0, 6)
    }))
    // Where a block is `s` seconds after it is thrown: up and down, a lower bounce, then sliding.
    const thrown = ({ velocity, height }: Block, s: number) => {
        const [vx, vy, vz] = velocity
        const lands = (vz + Math.sqrt(vz * vz + 2 * GRAVITY * height)) / GRAVITY
        const again = (0.62 * vz) / GRAVITY
        const flown = Math.min(s, lands) + 0.5 * Math.min(Math.max(0, s - lands), again)
        const slid = 0.16 * (1 - Math.exp(-7 * Math.max(0, s - lands - again)))
        const hop = s - lands
        return {
            x: vx * (flown + slid),
            y: vy * (flown + slid),
            z:
                s < lands
                    ? height + vz * s - 0.5 * GRAVITY * s * s
                    : hop < again
                      ? 0.31 * vz * hop - 0.5 * GRAVITY * hop * hop
                      : 0,
            turns: flown + slid
        }
    }
    return {
        kind: 'drawn',
        length: BOLT + AFTER,
        lead: BOLT,
        inks: STORM.inks,
        draw(t, pen, view) {
            // Down in a flash, then again by another way, fainter.
            const after = t - BOLT
            const down = through(t, 0, BOLT)
            const flicker = after < 0 ? 0 : Math.floor(after / (0.07 * TEMPO))
            const which = flicker < 2 ? 0 : 1
            const bright = after < 0 ? 1 : ([1, 0.45, 0.85, 0.5, 0.25, 0][flicker] ?? 0)
            const bolt = bolts[which] ?? []
            const shown = bolt.slice(0, Math.max(2, Math.ceil(bolt.length * down)))
            let path = bright > 0 && t > 0 ? polyline(shown) : ''
            if (down >= 1 && bright > 0) path += (forks[which] ?? []).map(polyline).join('')
            pen(STORM.at('boltGlow'), path, 0.65 * bright)
            pen(STORM.at('bolt'), path, bright)
            const u = through(after, 0, 0.42 * TEMPO)
            const lit = after > 0 && u < 1
            pen(STORM.at('wash'), lit ? loop(at, outline, view, 4) : '', 0.75 * (1 - u))
            pen(
                STORM.at('flash'),
                lit ? starPath(at, 44 + 60 * easeOut(u), 20 + 16 * u, 9, 0.3) : '',
                0.8 * (1 - u) ** 1.4
            )
            pen(STORM.at('ring'), lit ? loop(at, outline, view, 6 + 52 * easeOut(u)) : '', 1 - u)

            // Dust rolling out over the table.
            const settling = through(after, 0, 0.75 * TEMPO)
            let dust = ''
            for (let index = 0; index < 18 && after > 0 && settling < 1; index++) {
                const angle = (index / 18) * Math.PI * 2 + (index % 2) * 0.2
                const out = (index % 3 === 0 ? 62 : 92) * easeOut(settling) + 18
                const puff = onTable(at, out, angle, view)
                dust += dot(
                    puff.x,
                    puff.y - 8 * settling,
                    (8 + 4 * (index % 3)) * Math.min(1, settling * 7) * (1 - easeIn(settling))
                )
            }
            pen(STORM.at('dust'), dust, 0.85)

            const v = after / AFTER
            const flying = v > 0 && v < 1
            const share = 1 - easeIn(through(v, 0.8, 0.2))
            const faces: [string, string, string] = ['', '', '']
            if (flying) {
                for (const block of blocks) {
                    const { x, y, z, turns } = thrown(block, after)
                    const place = { x: block.from.x + x, y: block.from.y - y * view.tilt }
                    const low = Math.max(z, block.half[2] * share)
                    blockFaces(
                        block,
                        place,
                        low,
                        block.start + block.spin * turns,
                        share,
                        view
                    ).forEach((face, index) => (faces[index] = (faces[index] ?? '') + face))
                }
            }
            pen(STORM.at('bright'), faces[0])
            pen(STORM.at('plain'), faces[1])
            pen(STORM.at('shade'), faces[2])

            // The crown off the tower's top, end over end.
            const tossed = through(after, 0, 0.8 * TEMPO)
            const top = {
                x: at.x + 118 * tossed,
                y: at.y - (70 + 300 * tossed * (1 - tossed * 1.12)) * Math.max(0.35, view.rise)
            }
            const off = crown(top, 21 * (1 - easeIn(through(tossed, 0.82, 0.18))), tossed * 7.5)
            CROWN_PARTS.forEach((part) =>
                pen(STORM.at(part), flying && tossed < 1 ? off[part] : '')
            )

            const fires = [
                ...falling.flatMap(({ x, top, start, size, phase }) => {
                    const w = through(after, start * TEMPO, 0.62 * TEMPO)
                    if (w <= 0 || w >= 1) return []
                    return [
                        {
                            foot: {
                                x: at.x + x + 6 * Math.sin(w * 8 + phase),
                                y: at.y - top * (1 - easeIn(w)) * Math.max(0.5, view.rise)
                            },
                            size: size * Math.min(1, w * 5) * (1 - easeIn(through(w, 0.7, 0.3))),
                            sway: t * 17 + phase
                        }
                    ]
                }),
                ...burning.flatMap(({ x, y, start, size, phase }) => {
                    const w = through(after, start * TEMPO, 0.8 * TEMPO)
                    if (w <= 0 || w >= 1) return []
                    const flicker = 0.88 + 0.12 * Math.sin(t * 31 + phase)
                    return [
                        {
                            foot: { x: at.x + x, y: at.y + y * view.tilt },
                            size: size * Math.min(1, w * 6) * (1 - easeIn(w)) * flicker,
                            sway: t * 14 + phase
                        }
                    ]
                })
            ]
            FIRE.forEach(({ part, share, opacity }) => {
                pen(
                    STORM.at(part),
                    fires.map(({ foot, size, sway }) => flame(foot, size, share, sway)).join(''),
                    opacity
                )
            })
        }
    }
}
