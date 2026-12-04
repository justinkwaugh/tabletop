// Pre-renders the wood behind each player card's name, a strip of the top face of that colour's
// stones (scripts/looks/pieceLight.mjs woodColor, lit as a stone's top is), and the board's cherry
// (scripts/looks/boardLight.mjs) that frames the cards and the prompt, to ../src/lib/images/bands.
// Rerun after changing a stone's or the board's wood, or the light:
//   pnpm run render-bands
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { linearToSrgb, woodColor } from './looks/pieceLight.mjs'
import { cherry } from './looks/boardLight.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const OUT = join(HERE, '..', 'src', 'lib', 'images', 'bands')

// Each strip: its wood (board units to colour, `x` along the grain), its size in pixels (twice
// what it covers) and the board units to a pixel, the grain at about the size the board draws it.
const STRIPS = {
    white: {
        wood: (x, y) => woodColor('maple', 3, x, y, 18.6, false),
        width: 760,
        height: 84,
        units: 0.42
    },
    black: {
        wood: (x, y) => woodColor('walnut', 3, x, y, 18.6, false),
        width: 760,
        height: 84,
        units: 0.42
    },
    cherry: { wood: (x, y) => cherry(x, y, 0, 2), width: 1200, height: 260, units: 0.7 }
}
const SUPERSAMPLE = 2
// A face looking up, lit as the stones' and the board's tops are (sky and diffuse light).
const LIGHT = 0.26 + 0.12 + 0.78 * (0.78 / Math.hypot(0.5, 0.38, 0.78))

function strip({ wood, width, height, units }) {
    const rgba = new Uint8ClampedArray(width * height * 4)
    for (let py = 0; py < height; py++) {
        for (let px = 0; px < width; px++) {
            const sum = [0, 0, 0]
            for (let sy = 0; sy < SUPERSAMPLE; sy++) {
                for (let sx = 0; sx < SUPERSAMPLE; sx++) {
                    const x = (px + (sx + 0.5) / SUPERSAMPLE - width / 2) * units
                    const y = (py + (sy + 0.5) / SUPERSAMPLE - height / 2) * units
                    const color = wood(x, y)
                    for (let i = 0; i < 3; i++) sum[i] += color[i] * LIGHT
                }
            }
            const o = (py * width + px) * 4
            for (let i = 0; i < 3; i++) {
                rgba[o + i] = Math.round(linearToSrgb(sum[i] / SUPERSAMPLE ** 2) * 255)
            }
            rgba[o + 3] = 255
        }
    }
    return rgba
}

mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage()
for (const [name, spec] of Object.entries(STRIPS)) {
    const dataUrl = await page.evaluate(
        ({ width, height, pixels }) => {
            const canvas = document.createElement('canvas')
            canvas.width = width
            canvas.height = height
            const context = canvas.getContext('2d')
            context.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0)
            return canvas.toDataURL('image/webp', 0.82)
        },
        { width: spec.width, height: spec.height, pixels: [...strip(spec)] }
    )
    writeFileSync(join(OUT, `${name}.webp`), Buffer.from(dataUrl.split(',')[1], 'base64'))
}
await browser.close()
