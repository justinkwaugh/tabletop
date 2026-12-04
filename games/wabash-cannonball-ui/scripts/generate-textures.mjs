/**
 * Renders the table's engraved cross-hatch to src/lib/images/table-hatch.webp, the tile
 * GameTable.svelte repeats behind the table. A tile is drawn once here rather than by a CSS
 * gradient on every paint of the whole table (docs/phone-rendering.md, "Textures are
 * pre-rendered"). The colours are app.css's --wc-table and --wc-table-hatch.
 *
 * Prerequisites:
 *   • Playwright's Chromium is installed:
 *       cd games/wabash-cannonball-ui && pnpm exec playwright install chromium
 *   • ImageMagick's `convert`, built with WebP, is on the PATH.
 *
 * Run:
 *   node games/wabash-cannonball-ui/scripts/generate-textures.mjs
 */
import { chromium } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const images = fileURLToPath(new URL('../src/lib/images/', import.meta.url))
const css = readFileSync(new URL('../src/app.css', import.meta.url), 'utf8')

function token(name) {
    const value = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css)?.[1]
    if (!value) throw new Error(`app.css declares no --${name}`)
    return value
}

// The tile's side in CSS pixels (TABLE_HATCH_TILE in GameTable.svelte), drawn at three device
// pixels a CSS pixel for a 3x phone. Both diagonals run corner to corner, so the lines stand
// 10 / √2 ≈ 7 px apart and the tile repeats seamlessly; each line is 1 px wide.
const SIZE = 10
const DENSITY = 3

const lines = [-SIZE, 0, SIZE]
    .flatMap((offset) => [
        `M${offset} 0L${offset + SIZE} ${SIZE}`,
        `M${offset + SIZE} 0L${offset} ${SIZE}`
    ])
    .join('')
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE * DENSITY}" height="${SIZE * DENSITY}" viewBox="0 0 ${SIZE} ${SIZE}">
    <rect width="${SIZE}" height="${SIZE}" fill="${token('wc-table')}"/>
    <path d="${lines}" stroke="${token('wc-table-hatch')}" stroke-width="1" fill="none"/>
</svg>`

const scratch = mkdtempSync(join(tmpdir(), 'wabash-textures-'))
const browser = await chromium.launch()
try {
    const page = await browser.newPage({
        viewport: { width: SIZE * DENSITY, height: SIZE * DENSITY }
    })
    await page.setContent(
        `<body style="margin:0">${svg.replace('<svg ', '<svg style="display:block" ')}</body>`
    )
    const png = join(scratch, 'table-hatch.png')
    await page.locator('svg').screenshot({ path: png, omitBackground: false })
    execFileSync('convert', [
        png,
        '-quality',
        '92',
        '-define',
        'webp:lossless=false',
        join(images, 'table-hatch.webp')
    ])
    console.log(`wrote ${join(images, 'table-hatch.webp')}`)
} finally {
    await browser.close()
    rmSync(scratch, { recursive: true, force: true })
}
