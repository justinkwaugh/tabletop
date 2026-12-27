// Saves the tiles' and bridges' pictures the /looks page draws (board/tileLooks.ts,
// board/stoneTexture.ts, board/bridgeShape.ts, board/bridgeLooks.ts) as the images in
// ../src/lib/images/looks that the board shows: drawing them as a game opens would take
// minutes. It also writes board/lookUrls.ts, importing each file by name, and
// board/bridgeBoxes.ts, the box each bridge's picture fills for each way it runs and each way the
// board is seen, so the game need not build the bridges to place them. Each file is saved
// without its colour profile (webp.mjs). Rerun after changing any look, with the harness running:
//   pnpm run render-looks   (PORT defaults to 5221)
// ONLY=glows redraws just the glows behind the pieces, from the pictures already saved;
// ONLY=bands just the paving of the player cards' name bands; ONLY=icons just the small traced
// tiles of the cards and history, from the tile pictures already saved.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { withoutProfile } from './webp.mjs'

const LIB = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'lib')
const OUT = join(LIB, 'images', 'looks')
const browser = await chromium.launch()
const page = await browser.newPage()
// The files a partial run redraws, by the start of their names.
const PARTS = { glows: 'glow-', bands: 'band-', icons: 'icon-' }
const only = process.env.ONLY
const prefix = only === undefined ? undefined : PARTS[only]
if (only !== undefined && prefix === undefined)
    throw new Error(`ONLY must be glows, bands or icons`)
await page.goto(
    `http://localhost:${process.env.PORT ?? 5221}/looks${only === undefined ? '' : `?only=${only}`}`,
    { waitUntil: 'networkidle' }
)
const drawn = await page.locator('[data-looks]').getAttribute('data-looks', { timeout: 900_000 })
const boxes = JSON.parse(await page.locator('[data-boxes]').getAttribute('data-boxes'))
await browser.close()

const looks = Object.entries(JSON.parse(drawn)).toSorted(([a], [b]) => a.localeCompare(b))
mkdirSync(OUT, { recursive: true })
for (const old of readdirSync(OUT)) {
    if (prefix === undefined || old.startsWith(prefix)) rmSync(join(OUT, old))
}
let total = 0
for (const [name, data] of looks) {
    const bytes = withoutProfile(Buffer.from(data.split(',')[1], 'base64'))
    writeFileSync(join(OUT, `${name}.webp`), bytes)
    total += bytes.length
}
console.log(`${looks.length} looks, ${Math.round(total / 1024)} KB`)
// Every file saved, with the pictures kept when only the glows were drawn.
const saved = readdirSync(OUT)
    .filter((file) => file.endsWith('.webp'))
    .map((file) => [file.slice(0, -'.webp'.length)])
    .toSorted(([a], [b]) => a.localeCompare(b))

// Each file imported on its own: Vite and the published bundle's rolldown both turn such an
// import into the file's URL, where a glob is Vite's alone and fails in the bundle.
const variable = (name) => name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())
writeFileSync(
    join(LIB, 'board', 'lookUrls.ts'),
    [
        '// Written by scripts/render-looks.mjs: the file of every look, by name.',
        ...saved.map(([name]) => `import ${variable(name)} from '../images/looks/${name}.webp'`),
        '',
        'export const LOOK_URLS: Record<string, string> = {',
        ...saved.map(
            ([name], index) =>
                `    '${name}': ${variable(name)}${index < saved.length - 1 ? ',' : ''}`
        ),
        '}',
        ''
    ].join('\n')
)

if (only !== undefined) process.exit(0)
writeFileSync(
    join(LIB, 'board', 'bridgeBoxes.ts'),
    [
        '// Written by scripts/render-looks.mjs: the box each bridge picture fills on the board, by',
        "// its run and the way the board is seen (bridgeSprite.ts's bridgeBoxKey), from the screen",
        "// point of the square it is drawn from (bridgeSprite.ts's DRAWN_FROM).",
        "import type { Box } from './view.js'",
        '',
        'export const BRIDGE_BOXES: Record<string, Box> = {',
        ...Object.entries(boxes)
            .toSorted(([a], [b]) => a.localeCompare(b))
            .map(
                ([name, { x, y, width, height }], index, all) =>
                    `    '${name}': { x: ${x}, y: ${y}, width: ${width}, height: ${height} }${index < all.length - 1 ? ',' : ''}`
            ),
        '}',
        ''
    ].join('\n')
)
