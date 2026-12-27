/**
 * Renders the slate's textures to src/lib/images/slate: the dusty board, the chalk's grain laid over
 * the writing, and the pine of the frame. Each is fixed, seeded noise, drawn once here rather than in
 * the browser (docs/phone-rendering.md).
 *
 * Needs Playwright's Chromium, and ImageMagick's `convert` built with WebP.
 *
 * Run: node games/coiffeur-jass-ui/scripts/generate-textures.mjs
 */
import { chromium } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const images = fileURLToPath(new URL('../src/lib/images/slate/', import.meta.url))

function noise(id, width, height, baseFrequency, numOctaves, seed, matrix) {
    return `<filter id="${id}" filterUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="${baseFrequency}" numOctaves="${numOctaves}" seed="${seed}" stitchTiles="stitch"/>
        <feColorMatrix type="matrix" values="${matrix}"/>
    </filter><rect width="${width}" height="${height}" filter="url(#${id})"/>`
}

function wood(width, height, frequency) {
    return `<rect width="${width}" height="${height}" fill="#dcc092"/>
        ${noise('grain', width, height, frequency, 3, 8, '0 0 0 0 0.55  0 0 0 0 0.36  0 0 0 0 0.16  2.6 0 0 0 -1.1')}
        ${noise(
            'pores',
            width,
            height,
            frequency
                .split(' ')
                .map((value) => value * 5)
                .join(' '),
            2,
            3,
            '0 0 0 0 0.42  0 0 0 0 0.27  0 0 0 0 0.12  1.6 0 0 0 -0.85'
        )}`
}

// Sizes are in CSS pixels, drawn at two device pixels each.
const tiles = [
    {
        // Dark slate under the smears left by a sponge
        file: 'board.webp',
        width: 400,
        height: 400,
        body: `<rect width="400" height="400" fill="#272b30"/>
            ${noise('smear', 400, 400, '0.006 0.014', 4, 11, '0 0 0 0 0.86  0 0 0 0 0.88  0 0 0 0 0.9  0.42 0 0 0 -0.16')}
            ${noise('dust', 400, 400, '0.7', 2, 5, '0 0 0 0 0.9  0 0 0 0 0.92  0 0 0 0 0.94  0.5 0 0 0 -0.27')}`,
        encode: ['-quality', '78']
    },
    {
        // Slate showing through the chalk: the board's colour in specks, clear between
        file: 'grain.webp',
        width: 160,
        height: 160,
        body: noise(
            'specks',
            160,
            160,
            '0.85 0.7',
            2,
            17,
            '0 0 0 0 0.17  0 0 0 0 0.19  0 0 0 0 0.21  3.4 0 0 0 -1.72'
        ),
        encode: ['-define', 'webp:lossless=true']
    },
    { file: 'wood-across.webp', width: 400, height: 60, body: wood(400, 60, '0.005 0.11') },
    { file: 'wood-along.webp', width: 60, height: 400, body: wood(60, 400, '0.11 0.005') }
]

mkdirSync(images, { recursive: true })
let work
let browser
try {
    work = mkdtempSync(join(tmpdir(), 'coiffeur-jass-textures-'))
    browser = await chromium.launch()
    const page = await browser.newPage({
        deviceScaleFactor: 2,
        viewport: { width: 500, height: 500 }
    })
    for (const { file, width, height, body, encode = ['-quality', '80'] } of tiles) {
        await page.setContent(
            `<body style="margin:0;background:transparent"><svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" style="display:block">${body}</svg></body>`
        )
        const png = join(work, `${file}.png`)
        await page.screenshot({
            path: png,
            omitBackground: true,
            clip: { x: 0, y: 0, width, height }
        })
        execFileSync('convert', [png, ...encode, join(images, file)])
        console.log(`wrote ${file}`)
    }
} finally {
    await browser?.close()
    if (work) {
        rmSync(work, { recursive: true })
    }
}
