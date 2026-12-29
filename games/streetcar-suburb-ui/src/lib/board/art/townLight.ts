// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
import { normalize } from './noise.js'
import type { Lighting } from './sdf.js'
import { CASTER, SUN } from '../townSizes.js'

// A clear, bright afternoon over the town: the sun high on the left and somewhat in front, so a
// roof's front slope is lit and its back in shade even seen from above, a blue sky light that
// keeps the colours clean, and short, light shadows with soft edges, so the town reads as a few calm masses.
export const TOWN_LIGHT: Lighting = {
    sun: normalize(SUN),
    caster: normalize(CASTER),
    sunColor: [1, 0.96, 0.88],
    sky: [0.5, 0.57, 0.68],
    bounce: [0.26, 0.28, 0.2],
    fill: 0.34,
    penumbra: 5,
    shadow: 0.2,
    contact: 0.32,
    horizon: [0.8, 0.83, 0.86],
    zenith: [0.5, 0.58, 0.68],
    exposure: 1
}
