/**
 * Renders the starfield tiles in src/lib/images that the table lays behind the star map. Each tile
 * is fixed, seeded dots on a clear ground, drawn once here rather than in the browser; two tiles of
 * different sizes overlap so the pattern does not visibly repeat.
 *
 * Prerequisites:
 *   • Playwright's Chromium is installed:
 *       cd games/homeworlds-ui && pnpm exec playwright install chromium
 *   • ImageMagick's `convert`, built with WebP, is on the PATH.
 *
 * Run:
 *   node games/homeworlds-ui/scripts/generate-stars.mjs
 */
import { chromium } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const images = fileURLToPath(new URL('../src/lib/images/', import.meta.url))
// Drawn at two pixels a CSS pixel, so the dots stay crisp on phones.
const SCALE = 2
const TINTS = ['255 255 255', '255 240 220', '210 225 255', '235 215 255']

function random(seed) {
    let state = seed
    return () => {
        state = (state + 0x6d2b79f5) | 0
        let t = Math.imul(state ^ (state >>> 15), 1 | state)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

// `size` is the tile's side in CSS pixels; the brightest stars are `largest` across.
function tile(size, count, seed, largest) {
    const next = random(seed)
    const radii = [0.45, 0.5, 0.6, 0.7, 0.8, largest]
    const dots = Array.from({ length: count }, () => {
        const x = next() * size
        const y = next() * size
        const radius = radii[Math.floor(next() * radii.length)]
        const alpha = radius < 0.9 ? 0.25 + next() * 0.6 : 0.7 + next() * 0.3
        const tint = TINTS[Math.floor(next() * TINTS.length)]
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${radius}" fill="rgb(${tint} / ${alpha.toFixed(2)})"/>`
    })
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${dots.join('')}</svg>`
}

const tiles = [
    { name: 'stars-near', size: 331, count: 14, seed: 1, largest: 1.3 },
    { name: 'stars-far', size: 211, count: 22, seed: 2, largest: 0.8 }
]

const work = mkdtempSync(join(tmpdir(), 'homeworlds-stars-'))
const browser = await chromium.launch()
try {
    for (const { name, size, count, seed, largest } of tiles) {
        const page = await browser.newPage({
            viewport: { width: size, height: size },
            deviceScaleFactor: SCALE
        })
        await page.setContent(
            `<style>html,body{margin:0;background:transparent}</style>${tile(size, count, seed, largest)}`
        )
        const png = join(work, `${name}.png`)
        await page.screenshot({ path: png, omitBackground: true })
        execFileSync('convert', [
            png,
            '-define',
            'webp:lossless=true',
            join(images, `${name}.webp`)
        ])
        await page.close()
    }
} finally {
    await browser.close()
    rmSync(work, { recursive: true, force: true })
}
