// Each king's weapon on its own, for the player's banner while it is their turn: Robert's
// warhammer for the Stag, Rhaegar's longsword for the Dragon, clean, lying at a slant from lower
// left to upper right and lit as the board is, with a soft shadow under it on a clear ground.
// Only the /looks page runs this.
import { clamp, mix, normalize, scale, srgb, type Raster, type Rgb } from './noise.js'
import { SUN } from './light.js'
import { HAMMER, SWORD, weaponAlone } from './weapons.js'
import type { WeaponKind } from '../looks.js'

// How far each weapon reaches either side of its length's line, and past its ends.
const REACH: Record<WeaponKind, { length: number; left: number; right: number }> = {
    hammer: { length: HAMMER, left: 0.22, right: 0.16 },
    sword: { length: SWORD, left: 0.12, right: 0.12 }
}
// The slant, up from the horizontal.
const SLANT = (15 * Math.PI) / 180
// The shadow: how far it falls away from the sun and how soft it is, in the weapon's measure.
const SHADOW = { drop: 0.014, blur: 0.01, depth: 0.55 }
const MARGIN = 0.04
const HALF = normalize({ x: SUN.x, y: SUN.y, z: SUN.z + 1 })
const WHITE: Rgb = [1, 1, 1]

// The weapon `kind`, `pixels` to its measure's unit, each pixel `supersample` samples a side.
export function drawWeaponCard(kind: WeaponKind, pixels: number, supersample = 3): Raster {
    const { length, left, right } = REACH[kind]
    const cos = Math.cos(SLANT)
    const sin = Math.sin(SLANT)
    // The picture's corners, in a frame with x to the right and y down, the weapon's foot at 0.
    const corners = [
        [0, -left],
        [0, right],
        [length, -left],
        [length, right]
    ].map(([u, v]) => ({ x: u * cos + v * sin, y: -u * sin + v * cos }))
    const minX = Math.min(...corners.map((p) => p.x)) - MARGIN
    const minY = Math.min(...corners.map((p) => p.y)) - MARGIN
    const width = Math.ceil((Math.max(...corners.map((p) => p.x)) + MARGIN - minX) * pixels)
    const height = Math.ceil((Math.max(...corners.map((p) => p.y)) + MARGIN - minY) * pixels)
    // From a point of the picture back to along the weapon and across it.
    const along = (x: number, y: number) => ({ u: x * cos - y * sin, v: x * sin + y * cos })
    const heightAt = (x: number, y: number) => {
        const { u, v } = along(x, y)
        return weaponAlone(kind, u, v)?.height ?? 0
    }

    const colors = new Float32Array(width * height * 3)
    const cover = new Float32Array(width * height)
    const e = 0.5 / (pixels * supersample)
    for (let j = 0; j < height; j++) {
        for (let i = 0; i < width; i++) {
            let r = 0
            let g = 0
            let b = 0
            let hits = 0
            for (let sj = 0; sj < supersample; sj++) {
                for (let si = 0; si < supersample; si++) {
                    const x = minX + (i + (si + 0.5) / supersample) / pixels
                    const y = minY + (j + (sj + 0.5) / supersample) / pixels
                    const { u, v } = along(x, y)
                    const part = weaponAlone(kind, u, v)
                    if (part === undefined) continue
                    // The picture's y runs down, the sun's towards the viewer: the same way.
                    const n = normalize({
                        x: -(heightAt(x + e, y) - heightAt(x - e, y)) / (2 * e),
                        y: -(heightAt(x, y + e) - heightAt(x, y - e)) / (2 * e),
                        z: 1
                    })
                    const c = lit(part.color, part.gloss, n)
                    r += c[0]
                    g += c[1]
                    b += c[2]
                    hits++
                }
            }
            const at = j * width + i
            cover[at] = hits / (supersample * supersample)
            if (hits > 0) {
                colors[at * 3] = r / hits
                colors[at * 3 + 1] = g / hits
                colors[at * 3 + 2] = b / hits
            }
        }
    }

    const shade = shadowOf(cover, width, height, pixels)
    const rgbaOf = (at: number): [Rgb, number] => {
        const a = cover[at]
        const s = shade[at] * (1 - a)
        const alpha = a + s
        if (alpha === 0) return [[0, 0, 0], 0]
        const color: Rgb = [colors[at * 3], colors[at * 3 + 1], colors[at * 3 + 2]]
        return [scale(color, a / alpha), alpha]
    }
    const rgba = new Uint8ClampedArray(width * height * 4)
    for (let at = 0; at < width * height; at++) {
        const [color, alpha] = rgbaOf(at)
        for (let c = 0; c < 3; c++) rgba[at * 4 + c] = srgb(color[c]) * 255
        rgba[at * 4 + 3] = clamp(alpha) * 255
    }
    return trimmed({ width, height, rgba, anchorX: 0, anchorY: 0 })
}

// The picture cut down to what shows in it: the frame above was laid out to hold the widest part
// of the weapon along its whole length, and centred in the banner it would sit off its middle.
function trimmed(raster: Raster): Raster {
    const { width, height, rgba } = raster
    let left = width
    let right = -1
    let top = height
    let bottom = -1
    for (let j = 0; j < height; j++) {
        for (let i = 0; i < width; i++) {
            if (rgba[(j * width + i) * 4 + 3] === 0) continue
            left = Math.min(left, i)
            right = Math.max(right, i)
            top = Math.min(top, j)
            bottom = Math.max(bottom, j)
        }
    }
    if (right < 0) return raster
    const w = right - left + 1
    const h = bottom - top + 1
    const out = new Uint8ClampedArray(w * h * 4)
    for (let j = 0; j < h; j++)
        out.set(
            rgba.subarray(((top + j) * width + left) * 4, ((top + j) * width + right + 1) * 4),
            j * w * 4
        )
    return { width: w, height: h, rgba: out, anchorX: 0, anchorY: 0 }
}

// Lit from the board's sun: a dark side, the sky's light, and a glint on what is polished.
function lit(color: Rgb, gloss: number, n: { x: number; y: number; z: number }): Rgb {
    const facing = Math.max(0, n.x * SUN.x + n.y * SUN.y + n.z * SUN.z)
    let c = scale(color, 0.4 + 0.75 * (facing / SUN.z))
    const glint = Math.max(0, n.x * HALF.x + n.y * HALF.y + n.z * HALF.z) ** 60
    c = mix(c, WHITE, clamp(glint * gloss * 1.2))
    return c
}

// The weapon's shadow on the ground under it: its cover, moved away from the sun and blurred.
function shadowOf(cover: Float32Array, width: number, height: number, pixels: number) {
    const dx = Math.round(-SUN.x * SHADOW.drop * pixels * 2)
    const dy = Math.round(-SUN.y * SHADOW.drop * pixels * 2)
    let shade = new Float32Array(width * height)
    for (let j = 0; j < height; j++) {
        for (let i = 0; i < width; i++) {
            const si = i - dx
            const sj = j - dy
            if (si >= 0 && sj >= 0 && si < width && sj < height)
                shade[j * width + i] = cover[sj * width + si]
        }
    }
    // Three box blurs, near enough a Gaussian.
    const radius = Math.max(1, Math.round(SHADOW.blur * pixels))
    for (let pass = 0; pass < 3; pass++) {
        shade = boxBlur(shade, width, height, radius, true)
        shade = boxBlur(shade, width, height, radius, false)
    }
    for (let at = 0; at < shade.length; at++) shade[at] *= SHADOW.depth
    return shade
}

function boxBlur(
    source: Float32Array,
    width: number,
    height: number,
    radius: number,
    across: boolean
) {
    const out = new Float32Array(width * height)
    const span = 2 * radius + 1
    const lines = across ? height : width
    const long = across ? width : height
    const index = (line: number, k: number) => (across ? line * width + k : k * width + line)
    for (let line = 0; line < lines; line++) {
        let sum = 0
        for (let k = -radius; k <= radius; k++)
            if (k >= 0 && k < long) sum += source[index(line, k)]
        for (let k = 0; k < long; k++) {
            out[index(line, k)] = sum / span
            const leaving = k - radius
            const entering = k + radius + 1
            if (leaving >= 0) sum -= source[index(line, leaving)]
            if (entering < long) sum += source[index(line, entering)]
        }
    }
    return out
}
