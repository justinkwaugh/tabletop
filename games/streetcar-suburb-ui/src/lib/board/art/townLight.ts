// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
import { normalize } from './noise.js'
import type { Lighting } from './sdf.js'

// A soft, hazy afternoon over the town: the sun high on the left and somewhat in front, so a
// roof's front slope is lit and its back in shade even seen from above, broad sky light, and
// shadows with soft edges, so the town reads as a few calm masses.
export const TOWN_LIGHT: Lighting = {
    sun: normalize({ x: -0.6, y: -0.36, z: 0.72 }),
    sunColor: [0.92, 0.88, 0.8],
    sky: [0.52, 0.56, 0.62],
    bounce: [0.26, 0.26, 0.22],
    fill: 0.34,
    penumbra: 5,
    shadow: 0.38,
    contact: 0.38,
    horizon: [0.8, 0.83, 0.86],
    zenith: [0.5, 0.58, 0.68],
    exposure: 1
}
