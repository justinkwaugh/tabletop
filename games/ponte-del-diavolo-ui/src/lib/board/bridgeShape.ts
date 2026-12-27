import type { Square } from '@tabletop/ponte-del-diavolo'
import { BoardView, CELL, pathOf, TILE_HEIGHT, WATER_LEVEL, type Box, type Point } from './view.js'
import { lightOf, type Vec } from './pieces.js'
import { hull, TILE_FORM } from './tileSprite.js'

// A bridge from one tile to another, in the manner of the Ponte del Diavolo on Torcello: a brick
// arch springing from the tiles' tops where it leaves them, and a flight of sloping steps, brick
// framed in Istrian stone, climbing high to a ridged landing at the crown. Its foot stands on
// each tile on a low plinth, set on a lower stone course. The bridge keeps above the tiles'
// tops throughout, so the tiles beside a diagonal's feet never meet it. Built as faces swept
// along the bridge, each carrying what its texture needs (bridgeLooks.ts); the pictures are
// drawn ahead of time.

// Half the bridge's width.
const HALF_WIDTH = 0.25
// How far in from where the bridge's first side leaves the tile its first riser stands, and
// how far the flush foot reaches on from it.
const LEAD = 0.3
const FOOT = 0.28
// The steps: each tread about this deep, the landing at the crown this long, and the share
// of each step's height its tread climbs, the riser the rest.
const TREAD = 0.2
const LANDING = 0.24
const TILT = 0.35
// The landing's height above the tiles at its edges, the same for every length.
const HEIGHT = 0.45
// The height of the landing's ridge at the crown, above the lagoon's bed.
export const CROWN_HEIGHT = TILE_HEIGHT + HEIGHT
// How far the foot stands above the tile: a stone plinth, framed like the steps, that the
// steps rise from.
const RELIEF = 0.045
// The course the plinth stands on: how high, and how far it reaches past the plinth's front
// and sides. Along the sides it runs under the steps to near where the bridge leaves the tile.
const COURSE = 0.018
const LIP = 0.03
// The least brick between the arch and the steps.
const MASONRY = 0.084
// The depth of the ring of arch stones on the sides, and of the stone band along their tops.
const RING = 0.045
const BAND = 0.03

const SEGMENTS = 28
// Where the underside is divided across the bridge, as shares of its half width.
const SOFFIT_LANES = Array.from({ length: 17 }, (_, i) => -1 + i / 8)
// Lines along the bridge the deck must clear the arch on.
const LANES = [-1, -0.5, 0, 0.5, 1].map((k) => k * HALF_WIDTH)
// Each riser stands between two stations a hair apart.
const RISER_GAP = 1e-4
// How far in from the bridge's sides its shadow on the tiles starts.
const SHADOW_TUCK = 0.015

// What a face is made of: brick walls, the arch's ring of stones, the arch's underside, the
// treads and the risers of the steps, and the stone band along the top of the walls.
export type Surface = 'wall' | 'ring' | 'soffit' | 'deck' | 'riser' | 'band'

// A face in the board's plan and height, with its texture coordinates at each corner, in
// squares across the surface, its outward normal, and how the texture runs across it.
export type BridgeFace = {
    surface: Surface
    corners: Vec[]
    uv: [number, number][]
    normal: Vec
    // The surface's change in plan and height per unit of u and of v.
    tangentU: Vec
    tangentV: Vec
}

export type Steps = {
    // The foot's height, each step's height, and how much of it the tread climbs.
    from: number
    rise: number
    tilt: number
    // Where each riser stands along the bridge, climbing or coming down.
    risers: { at: number; climbs: boolean }[]
    // Where the bridge's feet end along it.
    start: number
    end: number
}

export type BridgeLook = {
    faces: BridgeFace[]
    // The arch stones: how many, so the crown has a keystone, along an underside this long.
    voussoirs: { count: number; arc: number }
    steps: Steps
    // The arch ring's depth, for its stones.
    ring: number
    halfWidth: number
}

const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const scale3 = (a: Vec, k: number): Vec => ({ x: a.x * k, y: a.y * k, z: a.z * k })
const cross = (a: Vec, b: Vec): Vec => ({
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
})
export const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y + a.z * b.z
export const unit = (a: Vec): Vec => {
    const length = Math.hypot(a.x, a.y, a.z) || 1
    return { x: a.x / length, y: a.y / length, z: a.z / length }
}

// Whether a plan point lies on the tile whose square's near left corner is the origin.
function onTile(x: number, y: number): boolean {
    const { gap, corner } = TILE_FORM
    const half = 0.5 - gap
    const dx = Math.max(0, Math.abs(x - 0.5) - (half - corner))
    const dy = Math.max(0, Math.abs(y - 0.5) - (half - corner))
    return Math.abs(x - 0.5) <= half && Math.abs(y - 0.5) <= half && Math.hypot(dx, dy) <= corner
}

// How far from a tile's centre, along `d`, the line `l` across from it leaves the tile.
function lineExit(d: { x: number; y: number }, l: number): number {
    const p = { x: -d.y, y: d.x }
    let lo = 0
    let hi = 1.2
    for (let i = 0; i < 40; i += 1) {
        const mid = (lo + hi) / 2
        if (onTile(0.5 + d.x * mid + p.x * l, 0.5 + d.y * mid + p.y * l)) lo = mid
        else hi = mid
    }
    return lo
}

// The direction towards the viewer, in plan and height.
export function eyeOf(view: BoardView): Vec {
    const origin = view.at(0, 0)
    const towardX = (view.at(1, 0).y - origin.y) / (view.tilt * CELL)
    const towardY = (view.at(0, 1).y - origin.y) / (view.tilt * CELL)
    return unit({ x: towardX * view.rise, y: towardY * view.rise, z: view.tilt })
}

// The surface's change per unit of u and of v, from two edges of the face.
function tangents(
    corners: Vec[],
    uv: [number, number][]
): { tangentU: Vec; tangentV: Vec } | undefined {
    for (let i = 1; i + 1 < corners.length; i += 1) {
        const j = i + 1
        const e1 = sub(corners[i], corners[0])
        const e2 = sub(corners[j], corners[0])
        const du1 = uv[i][0] - uv[0][0]
        const dv1 = uv[i][1] - uv[0][1]
        const du2 = uv[j][0] - uv[0][0]
        const dv2 = uv[j][1] - uv[0][1]
        const det = du1 * dv2 - du2 * dv1
        if (Math.abs(det) < 1e-9) continue
        return {
            tangentU: scale3(sub(scale3(e1, dv2), scale3(e2, dv1)), 1 / det),
            tangentV: scale3(sub(scale3(e2, du1), scale3(e1, du2)), 1 / det)
        }
    }
    return undefined
}

// The walk over a bridge from one tile to another: where it runs, where each line along it
// leaves the tiles, and its steps, from the first, just onto the tile, to the landing at the
// crown.
function walkOf(from: Square, to: Square) {
    const a = { x: from.column + 0.5, y: from.row + 0.5 }
    const b = { x: to.column + 0.5, y: to.row + 0.5 }
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    const d = { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
    const p = { x: -d.y, y: d.x }
    const base = TILE_HEIGHT
    const middle = length / 2

    // Each line along the bridge, `l` across from its middle, leaves the near tile and reaches
    // the far one where the tiles' outlines cross it, so the bridge closes on a tile's corner
    // as on its side; its arch springs there. The far tile is the near one turned half round.
    const exits = new Map<number, number>()
    const tileExit = (l: number) => {
        if (!exits.has(l)) exits.set(l, lineExit(d, l))
        return exits.get(l)!
    }
    const nearEdge = (l: number) => tileExit(l)
    const farEdge = (l: number) => length - tileExit(-l)

    // Equal risers up to the landing and down from it, the first in from where the bridge's
    // first side leaves the tile, so the walk stands above the arch where it springs.
    const leaves = Math.min(...LANES.map(nearEdge))
    const first = leaves - LEAD
    const available = middle - LANDING / 2 - first
    const count = Math.max(1, Math.round(available / TREAD))
    const run = available / count
    const risers: { at: number; climbs: boolean }[] = []
    for (let i = 0; i < count; i += 1) risers.push({ at: first + i * run, climbs: true })
    for (let i = 0; i < count; i += 1) risers.push({ at: length - first - i * run, climbs: false })
    const foot = base + RELIEF
    const rise = (HEIGHT - RELIEF) / (count - TILT)
    const start = first - FOOT
    const end = length - start
    const levelAt = (s: number) => {
        let up = 0
        let down = 0
        for (const riser of risers) {
            if (riser.climbs && s > riser.at) up += 1
            if (!riser.climbs && s < riser.at) down += 1
        }
        return Math.min(up, down)
    }
    // The foot lies on its plinth; each tread above it, the landing too, climbs a share TILT of a
    // step, its riser the rest, so the landing rises to a ridge at the crown.
    const deck = (s: number) => {
        const level = levelAt(s)
        if (level === 0) return foot
        const from = risers[level - 1].at
        const tread = level === count ? middle - from : run
        const along = (s < middle ? s - from : length - from - s) / tread
        return foot + (level - TILT + TILT * along) * rise
    }
    // A point `side` across the bridge from its middle line, `s` along it, at height `z`.
    const world = (s: number, side: number, z: number): Vec => ({
        x: a.x + d.x * s + p.x * side,
        y: a.y + d.y * s + p.y * side,
        z
    })
    return {
        length,
        d,
        p,
        base,
        middle,
        nearEdge,
        farEdge,
        risers,
        foot,
        rise,
        start,
        end,
        deck,
        world
    }
}

// The places along the bridge where its walk bends: its ends, the crown, and either side of
// each riser. The walk is straight between them.
function stationsOf(walk: ReturnType<typeof walkOf>): number[] {
    const stations = [walk.start, walk.end, walk.middle]
    for (const riser of walk.risers) stations.push(riser.at - RISER_GAP, riser.at + RISER_GAP)
    return stations.sort((x, y) => x - y)
}

// Where the light carries a point down to the level `z`.
function castTo(sun: Vec, v: Vec, z: number): Vec {
    const k = (v.z - z) / sun.z
    return { x: v.x - sun.x * k, y: v.y - sun.y * k, z }
}

// A bridge's shadow on the water: its walk's edges cast down along the light.
export function bridgeShadow(view: BoardView, from: Square, to: Square): string {
    const walk = walkOf(from, to)
    const { deck, world } = walk
    const sun = lightOf(view)
    const stations = stationsOf(walk)
    const cast = (v: Vec): Point => {
        const ground = castTo(sun, v, WATER_LEVEL)
        return view.at(ground.x, ground.y, WATER_LEVEL)
    }
    return pathOf([
        ...stations.map((s) => cast(world(s, HALF_WIDTH, deck(s)))),
        ...stations.toReversed().map((s) => cast(world(s, -HALF_WIDTH, deck(s))))
    ])
}

// A bridge's shadow on the level of the tiles' tops, on screen, as one convex piece for each
// stretch of its walk above that level: the walk there and its shadow, the bridge standing solid
// beneath it. Each piece's foot is drawn a little in from the bridge's sides, so no shadow
// shows along the edges of its picture.
export function bridgeShadowOnTops(view: BoardView, from: Square, to: Square): Point[][] {
    const walk = walkOf(from, to)
    const { deck, world, base } = walk
    const sun = lightOf(view)
    const stations = stationsOf(walk)
    const foot = HALF_WIDTH - SHADOW_TUCK
    const pieces: Point[][] = []
    for (let k = 0; k + 1 < stations.length; k += 1) {
        const ends = [stations[k], stations[k + 1]]
        if (ends.every((s) => deck(s) <= base + 1e-6)) continue
        const points: Point[] = []
        for (const s of ends) {
            for (const side of [1, -1]) {
                const top = world(s, side * HALF_WIDTH, deck(s))
                const shadow = castTo(sun, top, TILE_HEIGHT)
                const under = world(s, side * foot, TILE_HEIGHT)
                points.push(view.at(shadow.x, shadow.y, TILE_HEIGHT))
                points.push(view.at(under.x, under.y, TILE_HEIGHT))
            }
        }
        pieces.push(hull(points))
    }
    return pieces
}

export function bridgeLook(view: BoardView, from: Square, to: Square): BridgeLook {
    const {
        length,
        d,
        p,
        base,
        middle,
        nearEdge,
        farEdge,
        risers,
        foot,
        rise,
        start,
        end,
        deck,
        world
    } = walkOf(from, to)
    const hw = HALF_WIDTH
    const springZ = base
    const overWater = (s: number, l: number) => s > nearEdge(l) && s < farEdge(l)

    // The arch along each line, springing from the tiles' tops where it leaves them and rising
    // as high as it can while every tread clears it by MASONRY: part of a circle.
    type Arch = { s0: number; mid: number; radius: number; centreZ: number }
    let total = 0
    const arches = new Map<number, Arch>()
    const archOf = (l: number): Arch => {
        let arch = arches.get(l)
        if (arch === undefined) {
            const s0 = nearEdge(l)
            const s1 = farEdge(l)
            const span = s1 - s0
            const radius = (span * span) / (8 * total) + total / 2
            arch = { s0, mid: (s0 + s1) / 2, radius, centreZ: springZ + total - radius }
            arches.set(l, arch)
        }
        return arch
    }
    // The arch's underside along each line.
    const archUnder = (s: number, l: number) => {
        const arch = archOf(l)
        const x = s - arch.mid
        return Math.max(springZ, arch.centreZ + Math.sqrt(Math.max(0, arch.radius ** 2 - x * x)))
    }
    // The bridge's underside: the arch, and the tiles' tops under the feet.
    const under = (s: number, l: number) => (overWater(s, l) ? archUnder(s, l) : base)
    const fits = () => {
        for (const l of LANES) {
            const s0 = nearEdge(l)
            const s1 = farEdge(l)
            for (let n = 1; n < 200; n += 1) {
                const at = s0 + ((s1 - s0) * n) / 200
                if (archUnder(at, l) + MASONRY > deck(at) + 1e-6) return false
            }
        }
        return true
    }
    let lo = 0.02
    let hi = 3
    for (let i = 0; i < 40; i += 1) {
        total = (lo + hi) / 2
        arches.clear()
        if (fits()) lo = total
        else hi = total
    }
    total = lo
    arches.clear()

    const ring = (s: number, l: number) =>
        overWater(s, l) ? Math.min(under(s, l) + RING, deck(s)) : under(s, l)
    // Where the stone band along the wall's top starts, above the arch's ring.
    const bandFrom = (s: number, l: number) => Math.max(ring(s, l), deck(s) - BAND)

    // Round each line's arch from its near springing, in squares along its underside, and out
    // from it.
    const arcAt = (s: number, z: number, l: number) => {
        const arch = archOf(l)
        const spring = Math.atan2(springZ - arch.centreZ, arch.s0 - arch.mid)
        const angle = Math.atan2(z - arch.centreZ, s - arch.mid)
        return {
            along: arch.radius * (spring - angle),
            out: Math.hypot(s - arch.mid, z - arch.centreZ) - arch.radius
        }
    }
    const arc = arcAt(farEdge(0), springZ, 0).along
    // An odd count, so a keystone sits at the crown.
    const voussoirs = Math.max(3, 2 * Math.round((arc / 0.065 - 1) / 2) + 1)

    // Stations along the bridge: the feet, closely where the bridge leaves the tiles, the
    // risers, and the arch between.
    const stations = [start, end]
    const leave = Math.min(nearEdge(hw), nearEdge(-hw), nearEdge(0)) - 0.01
    const clear = Math.max(...LANES.map(nearEdge)) + 0.03
    for (let i = 0; i <= 16; i += 1) {
        const s = leave + ((clear - leave) * i) / 16
        stations.push(s, length - s)
    }
    for (const l of [...LANES, ...SOFFIT_LANES.map((k) => k * hw)]) {
        stations.push(nearEdge(l), nearEdge(l) + 1e-4, farEdge(l), farEdge(l) - 1e-4)
    }
    stations.push((start + leave) / 2, (end + length - leave) / 2)
    for (let i = 1; i < SEGMENTS; i += 1) {
        stations.push(clear + ((length - 2 * clear) * i) / SEGMENTS)
    }
    for (const riser of risers) stations.push(riser.at - RISER_GAP, riser.at + RISER_GAP)
    stations.sort((x, y) => x - y)
    for (let i = stations.length - 1; i > 0; i -= 1) {
        if (stations[i] - stations[i - 1] < 1e-7) stations.splice(i, 1)
    }

    const eye = eyeOf(view)

    const faces: BridgeFace[] = []
    const add = (surface: Surface, corners: Vec[], uv: [number, number][], expected: Vec) => {
        let normal = cross(sub(corners[1], corners[0]), sub(corners.at(-1)!, corners[0]))
        if (Math.hypot(normal.x, normal.y, normal.z) < 1e-12) {
            normal = cross(sub(corners[2], corners[1]), sub(corners[0], corners[1]))
            if (Math.hypot(normal.x, normal.y, normal.z) < 1e-12) return
        }
        normal = unit(normal)
        if (dot(normal, expected) < 0) normal = scale3(normal, -1)
        if (dot(normal, eye) <= 1e-4) return
        const frame = tangents(corners, uv)
        if (!frame) return
        faces.push({ surface, corners, uv, normal, ...frame })
    }
    const upward = { x: 0, y: 0, z: 1 }
    const left = { x: p.x, y: p.y, z: 0 }
    const right = { x: -p.x, y: -p.y, z: 0 }

    stations.slice(0, -1).forEach((s0, index) => {
        const s1 = stations[index + 1]
        // A wall standing at `side`, between two heights; u along the bridge, v up.
        const wall = (side: number, lower: (s: number) => number, upper: (s: number) => number) => {
            const corners = [
                world(s0, side, lower(s0)),
                world(s1, side, lower(s1)),
                world(s1, side, upper(s1)),
                world(s0, side, upper(s0))
            ]
            const uv = corners.map((c, k): [number, number] => [k === 0 || k === 3 ? s0 : s1, c.z])
            return { corners, uv }
        }
        for (const [side, out] of [
            [hw, left],
            [-hw, right]
        ] as const) {
            const ringTop = (s: number) => ring(s, side)
            const wallTop = (s: number) => bandFrom(s, side)
            const ringFace = wall(side, (s) => under(s, side), ringTop)
            add(
                'ring',
                ringFace.corners,
                ringFace.corners.map((c, k): [number, number] => {
                    const at = arcAt(k === 0 || k === 3 ? s0 : s1, c.z, side)
                    return [at.along, at.out]
                }),
                out
            )
            const rest = wall(side, ringTop, wallTop)
            add('wall', rest.corners, rest.uv, out)
            const band = wall(side, wallTop, deck)
            add('band', band.corners, band.uv, out)
        }
        // The walk, u along the bridge and v across; or a riser facing down the steps, u
        // across and v up.
        const walk = [
            world(s0, hw, deck(s0)),
            world(s1, hw, deck(s1)),
            world(s1, -hw, deck(s1)),
            world(s0, -hw, deck(s0))
        ]
        const lift = deck(s1) - deck(s0)
        if (s1 - s0 < 3 * RISER_GAP && Math.abs(lift) > 1e-9) {
            add(
                'riser',
                walk,
                walk.map((c, k): [number, number] => [k < 2 ? hw : -hw, c.z]),
                {
                    x: -d.x * Math.sign(lift),
                    y: -d.y * Math.sign(lift),
                    z: 0
                }
            )
        } else {
            const uv: [number, number][] = [
                [s0, hw],
                [s1, hw],
                [s1, -hw],
                [s0, -hw]
            ]
            add('deck', walk, uv, upward)
        }
    })
    // The plinth's front at each end, from the tile up to the foot.
    for (const [s, out] of [
        [start, -1],
        [end, 1]
    ] as const) {
        const front = [
            world(s, hw, base),
            world(s, -hw, base),
            world(s, -hw, foot),
            world(s, hw, foot)
        ]
        add(
            'riser',
            front,
            front.map((c, k): [number, number] => [k === 0 || k === 3 ? hw : -hw, c.z]),
            {
                x: d.x * out,
                y: d.y * out,
                z: 0
            }
        )
    }
    // The course under each foot: its front LIP before the plinth's, its top, and along each
    // side a wall, the strip of top beside the plinth and the course's end under the steps.
    const course = base + COURSE
    const outer = hw + LIP
    const reach = Math.min(nearEdge(outer), nearEdge(-outer)) - LIP
    // An upright face through points along the bridge, across it and up, u along the bridge
    // (or across it, `across`) and v up; and a level face between two stations and two lines,
    // u along the bridge and v across.
    const upright = (points: [number, number, number][], across: boolean) => ({
        corners: points.map(([s, l, z]) => world(s, l, z)),
        uv: points.map(([s, l, z]): [number, number] => [across ? l : s, z])
    })
    const level = (s0: number, s1: number, l0: number, l1: number, z: number) => {
        const at: [number, number][] = [
            [s0, l0],
            [s1, l0],
            [s1, l1],
            [s0, l1]
        ]
        return { corners: at.map(([s, l]) => world(s, l, z)), uv: at }
    }
    const put = (surface: Surface, face: { corners: Vec[]; uv: [number, number][] }, n: Vec) =>
        add(surface, face.corners, face.uv, n)
    for (const [at, out] of [
        [(t: number) => t, -1],
        [(t: number) => length - t, 1]
    ] as const) {
        const towards = { x: d.x * out, y: d.y * out, z: 0 }
        const back = { x: -towards.x, y: -towards.y, z: 0 }
        const f0 = at(start)
        const a0 = at(start - LIP)
        const a1 = at(reach)
        const across = (s: number, l0: number, l1: number) =>
            upright(
                [
                    [s, l0, base],
                    [s, l1, base],
                    [s, l1, course],
                    [s, l0, course]
                ],
                true
            )
        put('riser', across(a0, outer, -outer), towards)
        put('band', level(a0, f0, outer, -outer, course), upward)
        for (const side of [1, -1]) {
            put(
                'band',
                upright(
                    [
                        [a0, side * outer, base],
                        [a1, side * outer, base],
                        [a1, side * outer, course],
                        [a0, side * outer, course]
                    ],
                    false
                ),
                side > 0 ? left : right
            )
            put('band', level(f0, a1, side * hw, side * outer, course), upward)
            put('riser', across(a1, side * hw, side * outer), back)
        }
    }

    // The underside, in lanes across the bridge, each running from where it leaves the near
    // tile to where it reaches the far one, so its ends follow the tiles' outlines.
    const SOFFIT_STEPS = 48
    const laneAt = (l: number, t: number) =>
        nearEdge(l) + 1e-4 + t * (farEdge(l) - nearEdge(l) - 2e-4)
    for (let k = 0; k + 1 < SOFFIT_LANES.length; k += 1) {
        const l0 = SOFFIT_LANES[k] * hw
        const l1 = SOFFIT_LANES[k + 1] * hw
        for (let i = 0; i < SOFFIT_STEPS; i += 1) {
            // Closer together towards the ends, where the arch turns fastest.
            const t0 = (1 - Math.cos((Math.PI * i) / SOFFIT_STEPS)) / 2
            const t1 = (1 - Math.cos((Math.PI * (i + 1)) / SOFFIT_STEPS)) / 2
            const at = [
                [laneAt(l0, t0), l0],
                [laneAt(l0, t1), l0],
                [laneAt(l1, t1), l1],
                [laneAt(l1, t0), l1]
            ]
            const corners = at.map(([s, l]) => world(s, l, under(s, l)))
            const sm = at.reduce((sum, [s]) => sum + s, 0) / 4
            const zm = corners.reduce((sum, c) => sum + c.z, 0) / 4
            add(
                'soffit',
                corners,
                at.map(([s, l], n): [number, number] => [arcAt(s, corners[n].z, l).along, l]),
                // Towards the opening under the arch.
                { x: d.x * (middle - sm), y: d.y * (middle - sm), z: Math.min(-0.2, springZ - zm) }
            )
        }
    }

    return {
        faces,
        voussoirs: { count: voussoirs, arc },
        steps: { from: foot, rise, tilt: TILT, risers, start, end },
        ring: RING,
        halfWidth: HALF_WIDTH
    }
}

// The box a bridge's picture fills, in board units: its faces on screen, with a little room.
export function bridgeBox(view: BoardView, faces: readonly BridgeFace[]): Box {
    const points = faces.flatMap((face) => face.corners.map((c) => view.at(c.x, c.y, c.z)))
    const xs = points.map((q) => q.x)
    const ys = points.map((q) => q.y)
    const x = Math.floor(Math.min(...xs)) - 1
    const y = Math.floor(Math.min(...ys)) - 1
    return {
        x,
        y,
        width: Math.ceil(Math.max(...xs)) + 1 - x,
        height: Math.ceil(Math.max(...ys)) + 1 - y
    }
}
