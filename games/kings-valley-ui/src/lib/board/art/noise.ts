// Seeded noise and colour arithmetic for the pre-rendered looks. Only the /looks page runs this
// code; the game shows the images it saved (`pnpm run render-looks`).

export type Rgb = [number, number, number]
export type Vec = { x: number; y: number; z: number }

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))

export function smoothstep(edge0: number, edge1: number, value: number): number {
    const t = clamp((value - edge0) / (edge1 - edge0))
    return t * t * (3 - 2 * t)
}

export function mix(a: Rgb, b: Rgb, t: number): Rgb {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

export function scale(color: Rgb, factor: number): Rgb {
    return [color[0] * factor, color[1] * factor, color[2] * factor]
}

export function add(a: Rgb, b: Rgb): Rgb {
    return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}

export function times(a: Rgb, b: Rgb): Rgb {
    return [a[0] * b[0], a[1] * b[1], a[2] * b[2]]
}

export function linearChannel(c: number): number {
    const v = clamp(c)
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

export function linear(hex: string): Rgb {
    const value = Number.parseInt(hex.slice(1), 16)
    const channel = (shift: number) => linearChannel(((value >> shift) & 255) / 255)
    return [channel(16), channel(8), channel(0)]
}

export function srgb(c: number): number {
    const v = clamp(c)
    return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055
}

export function normalize(v: Vec): Vec {
    const length = Math.hypot(v.x, v.y, v.z) || 1
    return { x: v.x / length, y: v.y / length, z: v.z / length }
}

export function dot(a: Vec, b: Vec): number {
    return a.x * b.x + a.y * b.y + a.z * b.z
}

function hash(seed: number, ...values: number[]): number {
    let h = (seed * 374761393) | 0
    for (const value of values) {
        h = Math.imul(h ^ Math.imul(value | 0, 668265263), 2246822519)
        h ^= h >>> 15
    }
    h = Math.imul(h ^ (h >>> 13), 3266489917)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export function random(seed: number, ...values: number[]): number {
    return hash(seed, ...values)
}

export const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

export const wrap = (a: number, n: number) => ((a % n) + n) % n

// Value noise over a lattice of `across` by `down` cells that repeats across a tile from 0 to 1.
export function tiledNoise(seed: number, across: number, down: number) {
    return (x: number, y: number) => {
        const u = x * across
        const v = y * down
        const i = Math.floor(u)
        const j = Math.floor(v)
        const s = fade(u - i)
        const t = fade(v - j)
        const at = (di: number, dj: number) =>
            random(seed, wrap(i + di, across), wrap(j + dj, down))
        const a = at(0, 0)
        const b = at(1, 0)
        const c = at(0, 1)
        const d = at(1, 1)
        return a + (b - a) * s + (c - a) * t + (a - b - c + d) * s * t
    }
}

export function tiledFractal(seed: number, across: number, down: number, octaves: number) {
    const layers = Array.from({ length: octaves }, (_, octave) =>
        tiledNoise(seed + octave * 31, across << octave, down << octave)
    )
    return (x: number, y: number) => {
        let sum = 0
        let weight = 0.5
        let total = 0
        for (const layer of layers) {
            sum += layer(x, y) * weight
            total += weight
            weight *= 0.5
        }
        return sum / total
    }
}

// Value noise in [0, 1).
export function noise2(seed: number): (x: number, y: number) => number {
    return (x, y) => {
        const xi = Math.floor(x)
        const yi = Math.floor(y)
        const u = fade(x - xi)
        const v = fade(y - yi)
        const a = hash(seed, xi, yi)
        const b = hash(seed, xi + 1, yi)
        const c = hash(seed, xi, yi + 1)
        const d = hash(seed, xi + 1, yi + 1)
        return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
    }
}

export function noise3(seed: number): (x: number, y: number, z: number) => number {
    return (x, y, z) => {
        const xi = Math.floor(x)
        const yi = Math.floor(y)
        const zi = Math.floor(z)
        const u = fade(x - xi)
        const v = fade(y - yi)
        const w = fade(z - zi)
        const corner = (dx: number, dy: number, dz: number) => hash(seed, xi + dx, yi + dy, zi + dz)
        const lerp = (a: number, b: number, t: number) => a + (b - a) * t
        return lerp(
            lerp(
                lerp(corner(0, 0, 0), corner(1, 0, 0), u),
                lerp(corner(0, 1, 0), corner(1, 1, 0), u),
                v
            ),
            lerp(
                lerp(corner(0, 0, 1), corner(1, 0, 1), u),
                lerp(corner(0, 1, 1), corner(1, 1, 1), u),
                v
            ),
            w
        )
    }
}

// Several octaves of a noise, each twice as fine and half as strong, in [0, 1).
export function fractal2(base: (x: number, y: number) => number, octaves: number) {
    return (x: number, y: number) => {
        let sum = 0
        let weight = 0.5
        let total = 0
        let f = 1
        for (let octave = 0; octave < octaves; octave++) {
            sum += base(x * f + octave * 17.3, y * f - octave * 9.1) * weight
            total += weight
            weight *= 0.5
            f *= 2.03
        }
        return sum / total
    }
}

export function fractal3(base: (x: number, y: number, z: number) => number, octaves: number) {
    return (x: number, y: number, z: number) => {
        let sum = 0
        let weight = 0.5
        let total = 0
        let f = 1
        for (let octave = 0; octave < octaves; octave++) {
            sum += base(x * f + octave * 17.3, y * f - octave * 9.1, z * f + octave * 5.7) * weight
            total += weight
            weight *= 0.5
            f *= 2.03
        }
        return sum / total
    }
}

export function cellular(
    seed: number
): (x: number, y: number) => { near: number; edge: number; id: number } {
    return (x, y) => {
        const xi = Math.floor(x)
        const yi = Math.floor(y)
        let near = 9
        let second = 9
        let id = 0
        for (let j = -1; j <= 1; j++) {
            for (let i = -1; i <= 1; i++) {
                const cx = xi + i + hash(seed, xi + i, yi + j)
                const cy = yi + j + hash(seed + 1, xi + i, yi + j)
                const d = Math.hypot(x - cx, y - cy)
                if (d < near) {
                    second = near
                    near = d
                    id = hash(seed + 2, xi + i, yi + j)
                } else if (d < second) {
                    second = d
                }
            }
        }
        return { near, edge: second - near, id }
    }
}

// An image of straight RGBA pixels, placed by its anchor: the pixel over a piece's base centre.
export type Raster = {
    width: number
    height: number
    rgba: Uint8ClampedArray
    anchorX: number
    anchorY: number
}

export function rasterOf(
    width: number,
    height: number,
    anchorX: number,
    anchorY: number,
    pixel: (i: number, j: number) => [Rgb, number]
): Raster {
    const rgba = new Uint8ClampedArray(width * height * 4)
    for (let j = 0; j < height; j++) {
        for (let i = 0; i < width; i++) {
            const [color, alpha] = pixel(i, j)
            const at = (j * width + i) * 4
            // Stored unpremultiplied: a pixel's colour is what it shows at full cover.
            rgba[at] = srgb(color[0]) * 255
            rgba[at + 1] = srgb(color[1]) * 255
            rgba[at + 2] = srgb(color[2]) * 255
            rgba[at + 3] = clamp(alpha) * 255
        }
    }
    return { width, height, rgba, anchorX, anchorY }
}

// A square tile `pixels` a side of `colorAt` over 0 to 1, each pixel `supersample` samples a side.
export function drawTile(
    pixels: number,
    supersample: number,
    colorAt: (x: number, y: number) => Rgb
): Raster {
    return rasterOf(pixels, pixels, 0, 0, (i, j) => {
        let color: Rgb = [0, 0, 0]
        for (let sj = 0; sj < supersample; sj++) {
            for (let si = 0; si < supersample; si++) {
                const sample = colorAt(
                    (i + (si + 0.5) / supersample) / pixels,
                    (j + (sj + 0.5) / supersample) / pixels
                )
                color = mix(color, sample, 1 / (sj * supersample + si + 1))
            }
        }
        return [color, 1]
    })
}
