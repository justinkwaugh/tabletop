// The crater an arrow leaves: the flagstone broken in rings that step down from just inside its
// joints to the slot where the shaft went in, split by radial cracks that crowd downrange, the
// way the arrow was flying, with fine crazing and the arrow's red dust as a style asks. Drawn as
// a height field marched pixel by pixel from the board's own viewpoint, so the far steps show
// their broken faces while the near ones hide theirs, the sun casts shade down them, and earth
// shows in the slot. Only the /looks page runs this.
import {
    cellular,
    clamp,
    fractal2,
    linear,
    mix,
    noise2,
    random,
    rasterOf,
    scale,
    smoothstep,
    type Raster,
    type Rgb
} from './noise.js'
import { SUN } from './light.js'
import { grain, JOINT, STONE, swell, wobble } from './boardLight.js'

export type CraterStyle = {
    // How deep the crater is at the point, in squares, and in how many rings it steps down to
    // it: the outermost just inside the joints, so the whole square drops.
    depth: number
    rings: number
    // The slot the shaft went in by: its half width.
    slot: number
    // How wide the radial cracks open, and how many run out.
    crack: number
    rays: [number, number]
    // Crazing over the broken stone, darkening it: cells to a square, how dark, and how wide its
    // lines open, in cells.
    web?: { cells: number; dark: number; width?: number }
    // The arrow's red dust: in the cracks and crazing, stained round the point, tinting the
    // whole square.
    red?: { cracks?: number; stain?: number; tint?: number }
    // Soot round the point.
    scorch?: number
    // Rings round all the way out but for the outermost step, which follows the tile, rather
    // than squaring off towards the joints.
    round?: boolean
    bright: number
}

// How thick a flagstone is: below it, the slot shows earth.
const SLAB = 0.06
const EARTH: Rgb = linear('#3a2c1e')
const PEBBLE: Rgb = linear('#7d6f58')
const SOOT: Rgb = linear('#2a2420')

type Ground = {
    height: number
    // The height the broken stone's own surface would have there: lower than that by more than
    // its thickness, the slot shows earth.
    stone: number
    // Which piece of broken stone, -1 off the stone in the joint.
    shard: number
    crack: number
    web: number
    // How far out from the point, 1 at the outermost step.
    out: number
    inside: number
}

// The ground of a square struck by an arrow flying along `travel` (in the screen's plan, x right
// and y towards you), its point gone in at the centre.
function groundOf(style: CraterStyle, seed: number, travel: { x: number; y: number }) {
    const heading = Math.atan2(travel.y, travel.x)
    const count = style.rays[0] + Math.floor(random(seed, 13) * (style.rays[1] - style.rays[0] + 1))
    // Radial cracks crowd downrange, the way the arrow was flying.
    const rays = Array.from({ length: count }, (_, k) => {
        const even = ((k + 0.5 + (random(seed, 20 + k) - 0.5) * 0.7) * Math.PI * 2) / count
        const spread = even - Math.PI
        return {
            angle: heading + spread - 0.3 * Math.sin(spread),
            width: 0.7 + random(seed, 60 + k) * 0.6
        }
    })
    const bend = fractal2(noise2(seed + 97), 3)
    const rough = fractal2(noise2(seed + 5), 3)
    const lumps = cellular(seed + 71)
    const craze = cellular(seed + 83)
    const { depth, rings, slot } = style
    const reach = 0.5 - JOINT - 0.02
    // The steps, outermost first, from just inside the joints in towards the slot.
    const steps = Array.from(
        { length: rings },
        (_, i) => 0.92 - (i * (0.92 - 0.3)) / Math.max(1, rings - 1)
    )
    const drop = depth / rings

    return (x: number, y: number): Ground => {
        const inside = 0.5 - Math.max(Math.abs(x), Math.abs(y))
        const joint = JOINT + (wobble(x * 3 + seed, y * 3) - 0.5) * 0.018
        const none = { height: 0, stone: 0, shard: -1, crack: 1, web: 1, out: 2, inside }
        if (inside < joint) return none
        const r = Math.hypot(x, y)
        const angle = Math.atan2(y, x)
        // Round near the point, square towards the joints, so the outer rings follow the tile.
        const squareness = style.round ? smoothstep(0.34, 0.46, r) : smoothstep(0.12, 0.42, r)
        const out = (r * (1 - squareness) + Math.max(Math.abs(x), Math.abs(y)) * squareness) / reach

        const wander = (bend(x * 3, y * 3) - 0.5) * 0.35
        let crack = Infinity
        let sector = 0
        let past = Infinity
        for (let k = 0; k < rays.length; k++) {
            const ray = rays[k]
            const off = Math.atan2(
                Math.sin(angle + wander - ray.angle),
                Math.cos(angle + wander - ray.angle)
            )
            const round = (off + Math.PI * 2) % (Math.PI * 2)
            if (round < past) {
                past = round
                sector = k
            }
            const taper = 1 - clamp(out / 1.05)
            const width = style.crack * ray.width * (0.004 + 0.014 * taper)
            crack = Math.min(crack, Math.abs(off) * r - width)
        }

        // Each step's edge wanders, and shifts at every radial crack, so the broken rings do
        // not line up.
        let level = 0
        let toStep = Infinity
        for (let i = 0; i < steps.length; i++) {
            const edge =
                steps[i] +
                (rough(angle * 2 + i * 7, i) - 0.5) * 0.06 +
                (random(seed, 200 + i * 31 + sector) - 0.5) * 0.04
            if (out < edge) level = i + 1
            toStep = Math.min(toStep, Math.abs(out - edge) * reach)
        }
        if (out > 1.02) return none
        const shard = sector * 16 + level
        const tipX = (random(seed, 80 + shard) - 0.5) * 0.04
        const tipY = (random(seed, 90 + shard) - 0.5) * 0.04
        // Each ring slopes a little down towards the point, its pieces tipped their own way.
        let height = -drop * level - 0.012 * (1 - out) + tipX * x + tipY * y
        const stone = height
        // A dark gap at the foot of each step.
        crack = Math.min(crack, toStep - 0.005)
        if (crack < 0) height -= 0.02

        const fine = style.web ? craze(x * style.web.cells + seed, y * style.web.cells) : undefined
        const width = style.web?.width ?? 0.03
        const web = fine ? fine.edge - width * (0.5 + 0.5 * (1 - out)) : 1
        if (web < 0) height -= 0.004

        const a = (x * travel.x + y * travel.y + slot * 0.2) / (slot * 1.5)
        const b = (-x * travel.y + y * travel.x) / slot
        const q = a * a + b * b
        if (q < 1) {
            const lump = lumps(x * 14, y * 14)
            const floor =
                (rough(x * 8, y * 8) - 0.5) * 0.02 + 0.015 * (1 - smoothstep(0, 0.35, lump.near))
            height = Math.min(height, -depth - drop - depth * 0.5 * (1 - q) ** 0.6 + floor)
        }
        return { height, stone, shard, crack, web, out, inside }
    }
}

// The crater as a view at `tilt` sees it, anchored at the square's centre, `pixels` to a square,
// for an arrow leaning back along `lean` (towards where it came from). Squares round it are left
// clear.
export function drawCrater(
    dark: boolean,
    seed: number,
    dust: Rgb,
    lean: { dx: number; dy: number },
    pixels: number,
    tilt: number,
    style: CraterStyle
): Raster {
    const length = Math.hypot(lean.dx, lean.dy) || 1
    const ground = groundOf(style, seed, { x: -lean.dx / length, y: -lean.dy / length })
    const stones = cellular(seed + 3)
    const rise = Math.sqrt(1 - tilt * tilt)
    const top = 0.01
    const upper = 0.5 * tilt + top * rise
    const height = Math.ceil((upper + 0.5 * tilt) * pixels)
    const base = dark ? [STONE.dark, STONE.darkDeep] : [STONE.pale, STONE.paleDeep]
    const lowest = -style.depth * 1.9 - 0.06
    const e = 0.6 / pixels

    const heightAt = (x: number, y: number) =>
        Math.abs(x) > 0.5 || Math.abs(y) > 0.5 ? 0 : ground(x, y).height

    // Where a view ray down through screen point (sx, sy) first meets the ground.
    const hitOf = (sx: number, sy: number) => {
        if (rise === 0) return { x: sx, y: sy, z: heightAt(sx, sy) }
        const steps = 240
        const dz = (top - lowest) / steps
        let z = top
        for (let s = 0; s <= steps; s++) {
            const y = (sy + z * rise) / tilt
            if (z <= heightAt(sx, y)) return { x: sx, y, z }
            z -= dz
        }
        return { x: sx, y: (sy + lowest * rise) / tilt, z: lowest }
    }

    const shadowAt = (x: number, y: number, z: number) => {
        let shade = 1
        for (let t = 0.01; t < 0.6; t += 0.008) {
            const q = { x: x + SUN.x * t, y: y + SUN.y * t, z: z + SUN.z * t }
            if (q.z > top) break
            const above = heightAt(q.x, q.y) - q.z
            if (above > 0) return 0
            shade = Math.min(shade, clamp((-above / t) * 18))
        }
        return shade
    }

    const shadeOf = (sx: number, sy: number): [Rgb, number] => {
        const { x, y, z } = hitOf(sx, sy)
        if (Math.abs(x) > 0.5 || Math.abs(y) > 0.5) return [[0, 0, 0], 0]
        const here = ground(x, y)
        if (here.shard < 0 && z > -0.002) return [[0, 0, 0], 0]
        const nx = -(heightAt(x + e, y) - heightAt(x - e, y)) / (2 * e)
        const ny = -(heightAt(x, y + e) - heightAt(x, y - e)) / (2 * e)
        const size = Math.hypot(nx, ny, 1)
        const normal = { x: nx / size, y: ny / size, z: 1 / size }
        const steep = Math.hypot(nx, ny) > 1.5
        const red = style.red ?? {}
        let color: Rgb
        if (z < here.stone - SLAB - 0.01 * wobble(x * 9, y * 9)) {
            // Below the flagstone: earth, with stones in it.
            const stone = stones(x * 18, y * 18 + z * 6)
            color = stone.near < 0.3 ? mix(PEBBLE, EARTH, stone.near / 0.3) : EARTH
        } else {
            color = mix(base[0], base[1], swell(x * 1.3 + seed, y * 1.3) * 0.7)
            color = scale(
                color,
                (0.9 + grain(x * 30, y * 30) * 0.2) *
                    (0.82 + random(seed, 100 + here.shard) * 0.12) *
                    style.bright
            )
            const toward = 1 - clamp(here.out)
            if (style.scorch) color = mix(color, SOOT, style.scorch * toward ** 0.8)
            color = mix(color, dust, clamp((red.tint ?? 0) + (red.stain ?? 0) * toward ** 1.4))
            // A step's broken face is fresh stone, paler.
            if (steep) color = mix(color, base[0], 0.35)
            const gap = mix(scale(EARTH, 0.5), dust, red.cracks ?? 0)
            if (here.crack < 0) color = mix(gap, color, 0.12)
            else if (here.web < 0 && style.web) {
                color = mix(color, gap, style.web.dark * (0.55 + 0.45 * toward))
            }
            // Crazing darkens the stone between its lines too.
            if (style.web) color = scale(color, 1 - style.web.dark * 0.25 * (0.4 + 0.6 * toward))
        }
        // Light: the sun where it reaches, the sky dimmer the deeper the hollow.
        const facing = Math.max(0, normal.x * SUN.x + normal.y * SUN.y + normal.z * SUN.z)
        const sun = facing * shadowAt(x, y, z + 0.002)
        const sky =
            0.42 * (1 - clamp(-z / (style.depth * 1.6 + 0.05)) * 0.8) * (0.6 + 0.4 * normal.z)
        // Matched to the board's own picture where the stone lies flat and lit.
        const level = SUN.z * 0.95 + 0.42
        return [scale(color, (sun * 0.95 + sky) / level), 1]
    }

    const ss = 2
    return rasterOf(pixels, height, pixels / 2, Math.round(upper * pixels), (i, j) => {
        let r = 0
        let g = 0
        let b = 0
        let cover = 0
        for (let v = 0; v < ss; v++) {
            for (let u = 0; u < ss; u++) {
                const sx = -0.5 + (i + (u + 0.5) / ss) / pixels
                const sy = -upper + (j + (v + 0.5) / ss) / pixels
                const [color, alpha] = shadeOf(sx, sy)
                r += color[0] * alpha
                g += color[1] * alpha
                b += color[2] * alpha
                cover += alpha
            }
        }
        if (cover === 0) return [[0, 0, 0], 0]
        return [[r / cover, g / cover, b / cover], cover / (ss * ss)]
    })
}
