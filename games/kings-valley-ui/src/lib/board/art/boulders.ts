// The Trident's pillar stones: grey river boulders, rounded by the water and sunk into the meadow,
// each of its own proportions, split faces and moss, as its seed lays it, so that no two pillars
// on a board are alike. Materials by index: 0 the stone, 1 moss, 2 lichen. Only the /looks page
// runs this; `pnpm run render-looks` saves what it draws.
import { fractal3, noise3, random, smoothstep, type Vec } from './noise.js'
import { smin, type Field, type Hit } from './pieceLight.js'
import type { PieceShape } from './helms.js'

const hit = (distance: number, material: number): Hit => ({ distance, material })

function smax(a: number, b: number, k: number): number {
    return -smin(-a, -b, k)
}

function ellipsoid(p: Vec, c: Vec, r: Vec): number {
    const x = (p.x - c.x) / r.x
    const y = (p.y - c.y) / r.y
    const z = (p.z - c.z) / r.z
    const k0 = Math.hypot(x, y, z)
    const k1 = Math.hypot(x / r.x, y / r.y, z / r.z)
    return k1 === 0 ? -Math.min(r.x, r.y, r.z) : (k0 * (k0 - 1)) / k1
}

const grain = fractal3(noise3(212), 4)
const spots = fractal3(noise3(214), 2)

type Facet = { n: Vec; d: number; k: number }

function boulderOf(seed: number): PieceShape {
    const r = (k: number) => random(seed * 31 + 7, k)
    const size = { x: 0.36 + 0.08 * r(1), y: 0.3 + 0.08 * r(2), z: 0.3 + 0.14 * r(3) }
    const centre = { x: 0, y: 0, z: size.z * (0.3 + 0.2 * r(4)) }
    const turn = r(5) * Math.PI
    const lean = (r(6) - 0.5) * 0.35
    const facets: Facet[] = []
    const count = 3 + Math.floor(r(7) * 3)
    for (let i = 0; i < count; i++) {
        const around = r(10 + i) * 2 * Math.PI
        const up = i === 0 ? 0.75 + r(20) * 0.25 : 0.05 + r(20 + i) * 0.6
        const n = { x: Math.cos(around) * (1 - up), y: Math.sin(around) * (1 - up), z: up }
        const length = Math.hypot(n.x, n.y, n.z)
        const unit = { x: n.x / length, y: n.y / length, z: n.z / length }
        const reach = Math.hypot(size.x * unit.x, size.y * unit.y, size.z * unit.z)
        facets.push({ n: unit, d: reach * (0.62 + 0.18 * r(30 + i)), k: 0.012 + 0.025 * r(40 + i) })
    }
    const lumps = fractal3(noise3(300 + seed), 3)
    const lumpiness = 0.012 + 0.01 * r(8)
    const swell = fractal3(noise3(600 + seed), 2)
    const mossy = fractal3(noise3(400 + seed), 3)
    const patches = fractal3(noise3(500 + seed), 3)
    const moss = r(9)
    const top = centre.z + size.z + 0.05
    const radius = Math.max(size.x, size.y) + 0.08
    const field: Field = (p) => {
        const reach = Math.max(Math.hypot(p.x, p.y) - radius, p.z - top)
        if (reach > 0.05) return hit(reach, 0)
        const c = Math.cos(turn)
        const s = Math.sin(turn)
        const a = { x: c * p.x + s * p.y, y: -s * p.x + c * p.y, z: p.z - centre.z }
        const q = {
            x: Math.cos(lean) * a.x - Math.sin(lean) * a.z,
            y: a.y,
            z: Math.sin(lean) * a.x + Math.cos(lean) * a.z
        }
        let stone = ellipsoid(q, { x: 0, y: 0, z: 0 }, size)
        for (const { n, d, k } of facets)
            stone = smax(stone, q.x * n.x + q.y * n.y + q.z * n.z - d, k)
        if (stone < 0.08)
            stone +=
                (swell(q.x * 1.6, q.y * 1.6, q.z * 1.6) - 0.5) * 0.1 +
                (lumps(q.x * 6, q.y * 6, q.z * 6) - 0.5) * lumpiness * 2
        stone = Math.max(stone * 0.8, -p.z)
        if (stone > 0.01) return hit(stone, 0)
        const crown = p.z / top + (mossy(p.x * 6, p.y * 6, p.z * 6) - 0.5) * 0.5
        const green =
            smoothstep(0.85 - 0.35 * moss, 1 - 0.3 * moss, crown) *
            smoothstep(0.5 - 0.2 * moss, 0.62 - 0.2 * moss, patches(p.x * 8, p.y * 8, p.z * 8))
        const lichen =
            smoothstep(0.73, 0.745, spots(p.x * 16 + seed, p.y * 16, p.z * 16)) * (1 - green)
        return {
            distance: stone,
            material: lichen > 0.5 ? 2 : 0,
            blend: { material: 1, by: green },
            relief: (grain(p.x * 40, p.y * 40, p.z * 40) - 0.5) * 0.008 + green * 0.004
        }
    }
    return { field, radius, top }
}

// Chosen by eye from the seeds; catalog.ts gives each its stone.
export const BOULDERS: readonly PieceShape[] = [1, 3, 7, 8].map(boulderOf)
