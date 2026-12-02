// Saves the tiles' and bridges' pictures the /looks page draws (board/tileLooks.ts,
// board/stoneTexture.ts, board/bridgeShape.ts, board/bridgeLooks.ts) as the images in
// ../src/lib/images/looks that the board shows: drawing them as a game opens would take
// minutes. It also writes board/lookUrls.ts, importing each file by name, and
// board/bridgeBoxes.ts, the box each bridge picture fills, so the game need not build the
// bridges to place them. Rerun after changing any look, with the harness running:
//   pnpm run render-looks   (PORT defaults to 5221)
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const LIB = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'lib')
const OUT = join(LIB, 'images', 'looks')
const browser = await chromium.launch()
const page = await browser.newPage()
await page.goto(`http://localhost:${process.env.PORT ?? 5221}/looks`, { waitUntil: 'networkidle' })
const drawn = await page.locator('[data-looks]').getAttribute('data-looks', { timeout: 900_000 })
const boxes = JSON.parse(await page.locator('[data-boxes]').getAttribute('data-boxes'))
await browser.close()

const looks = Object.entries(JSON.parse(drawn)).toSorted(([a], [b]) => a.localeCompare(b))
mkdirSync(OUT, { recursive: true })
for (const old of readdirSync(OUT)) rmSync(join(OUT, old))
let total = 0
for (const [name, data] of looks) {
    const bytes = Buffer.from(data.split(',')[1], 'base64')
    writeFileSync(join(OUT, `${name}.webp`), bytes)
    total += bytes.length
}
console.log(`${looks.length} looks, ${Math.round(total / 1024)} KB`)

// Each file imported on its own: Vite and the published bundle's rolldown both turn such an
// import into the file's URL, where a glob is Vite's alone and fails in the bundle.
const variable = (name) => name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())
writeFileSync(
    join(LIB, 'board', 'lookUrls.ts'),
    [
        '// Written by scripts/render-looks.mjs: the file of every look, by name.',
        ...looks.map(([name]) => `import ${variable(name)} from '../images/looks/${name}.webp'`),
        '',
        'export const LOOK_URLS: Record<string, string> = {',
        ...looks.map(
            ([name], index) =>
                `    '${name}': ${variable(name)}${index < looks.length - 1 ? ',' : ''}`
        ),
        '}',
        ''
    ].join('\n')
)

writeFileSync(
    join(LIB, 'board', 'bridgeBoxes.ts'),
    [
        '// Written by scripts/render-looks.mjs: the box each bridge picture fills on the board,',
        "// from the screen point of the square it is drawn from (bridgeSprite.ts's DRAWN_FROM).",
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
