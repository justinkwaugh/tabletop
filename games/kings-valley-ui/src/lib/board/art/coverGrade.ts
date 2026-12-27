import type { Raster } from './noise.js'

// The library cover's grade, so that the Trident and the pieces play as the cover shows them:
// CSS's brightness(1.12) contrast(1.05) saturate(1.3), applied in that order to sRGB.
const BRIGHTNESS = 1.12
const CONTRAST = 1.05
const SATURATION = 1.3

const toned = (channel: number) =>
    Math.min(1, Math.max(0, Math.min(1, channel * BRIGHTNESS) * CONTRAST + (1 - CONTRAST) / 2))

export function coverGraded(raster: Raster): Raster {
    const rgba = Uint8ClampedArray.from(raster.rgba)
    for (let at = 0; at < rgba.length; at += 4) {
        const red = toned(rgba[at] / 255)
        const green = toned(rgba[at + 1] / 255)
        const blue = toned(rgba[at + 2] / 255)
        const grey = (1 - SATURATION) * (0.213 * red + 0.715 * green + 0.072 * blue)
        rgba[at] = (SATURATION * red + grey) * 255
        rgba[at + 1] = (SATURATION * green + grey) * 255
        rgba[at + 2] = (SATURATION * blue + grey) * 255
    }
    return { ...raster, rgba }
}
