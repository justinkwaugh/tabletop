// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
//
// Puffs of dust, as solid little clouds, for where a sign is pulled up or a building set down.
import { noise3, type Raster, type Vec } from './noise.js'
import { hit, lookRegion, renderSdf, type Projection } from './sdf.js'
import { grown, soft } from './houses.js'
import { TOWN_LIGHT } from './townLight.js'
import { TOWN_SCALE } from '../townSizes.js'

const DUST = '#bfa67c'
const RADIUS = 0.07

type Lobe = { x: number; y: number; z: number; r: number }

// A round heart with smaller lobes about it, no two puffs alike.
function lobesOf(puff: number): Lobe[] {
    const noise = noise3(90 + puff)
    const chance = (k: number) => noise(k * 1.7 + 0.3, puff * 2.3 + 0.6, 0.5)
    const around = Array.from({ length: 4 }, (_, k) => {
        const angle = ((k + chance(k)) * Math.PI) / 2
        const r = 0.036 + 0.012 * chance(k + 10)
        const out = 0.034
        return {
            x: Math.cos(angle) * out,
            y: Math.sin(angle) * out * 0.8,
            z: 0.03 + 0.024 * chance(k + 20),
            r
        }
    })
    return [{ x: 0, y: 0, z: 0.052, r: 0.046 }, ...around]
}

export function drawPuff(
    puff: number,
    projection: Projection,
    pixels: number,
    supersample?: number
): Raster {
    const lobes = lobesOf(puff)
    const cloud = (p: Vec) =>
        hit(
            Math.min(...lobes.map(({ x, y, z, r }) => Math.hypot(p.x - x, p.y - y, p.z - z) - r)),
            0
        )
    const top = 0.12 * TOWN_SCALE
    const reach = (RADIUS + 0.03) * TOWN_SCALE
    return renderSdf({
        field: grown(cloud, TOWN_SCALE),
        materials: [soft(DUST)],
        projection,
        region: lookRegion(projection, TOWN_LIGHT, reach, top),
        pixels,
        top,
        reach,
        lighting: TOWN_LIGHT,
        supersample,
        layer: 'piece'
    })
}
