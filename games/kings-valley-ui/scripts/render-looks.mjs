// Saves what the /looks page draws (board/art/*) as the images the board shows: drawing them as
// a game opens would take minutes. The pieces go on one sprite sheet, written with
// board/pieceLooks.ts, which places each look on it; the boards' pictures are files of their own,
// imported by name from board/lookUrls.ts. Rerun after changing any look, with the harness
// running:
//   pnpm run render-looks   (PORT defaults to 5240)
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { encodeWebp, lookTable, packLooks } from './pack-sheet.mjs'

const LIB = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'lib')
const OUT = join(LIB, 'images', 'looks')
// Pixels to a cell on the sheet: board/art/light.ts's PIECE_PIXELS times CELL.
const PIECE_SCALE = 200
const LOOK_NAMES = ['king', 'soldier'].flatMap((kind) =>
    ['light', 'dark'].flatMap((side) => [`${kind}-${side}`, `${kind}-${side}-flat`])
)
LOOK_NAMES.push('pillar', 'pillar-flat')

const browser = await chromium.launch()
// Each look drawn on a page of its own, in a context of its own so each gets its own process:
// drawn one after another they take minutes.
const opened = async (query) => {
    const context = await browser.newContext()
    const page = await context.newPage()
    await page.goto(`http://localhost:${process.env.PORT ?? 5240}/looks?${query}`, {
        waitUntil: 'networkidle'
    })
    return page
}
const drawn = async (page) => {
    await page.waitForFunction(() => Reflect.has(window, 'kingsValleyLooks'), undefined, {
        timeout: 1_800_000
    })
    return page.evaluate(() => Reflect.get(window, 'kingsValleyLooks'))
}
const pages = await Promise.all([
    opened('part=boards'),
    ...LOOK_NAMES.map((name) => opened(`look=${name}`))
])
const [{ boards }, ...parts] = await Promise.all(pages.map(drawn))
const pieces = parts.flatMap((part) => part.pieces)

const unpacked = (looks) =>
    looks.map(({ name, width, height, anchorX, anchorY, rgba }) => ({
        name,
        image: {
            width,
            height,
            anchorX,
            anchorY,
            rgba: new Uint8ClampedArray(Buffer.from(rgba, 'base64'))
        }
    }))
// The sheet is encoded before any file is written: a written file can make the dev server reload
// the page the encoding runs in.
const sheet = packLooks(unpacked(pieces))
const sheetBytes = await encodeWebp(pages[0], sheet)

mkdirSync(OUT, { recursive: true })
for (const old of readdirSync(OUT)) rmSync(join(OUT, old))
writeFileSync(join(OUT, 'sheet.webp'), sheetBytes)
writeFileSync(
    join(LIB, 'board', 'pieceLooks.ts'),
    lookTable(sheet, { scale: PIECE_SCALE, sheetImport: '../images/looks/sheet.webp' }).replace(
        'Sizes and anchors are in board units.',
        'Sizes and anchors are in cell widths.'
    )
)
console.log(`sheet ${sheet.width}x${sheet.height}, ${Math.round(sheetBytes.length / 1024)} KB`)

for (const { name, dataUrl } of boards) {
    const bytes = Buffer.from(dataUrl.split(',')[1], 'base64')
    writeFileSync(join(OUT, `${name}.webp`), bytes)
    console.log(name, `${Math.round(bytes.length / 1024)} KB`)
}
await browser.close()

// Each file imported on its own: Vite and the published bundle's Rolldown both turn such an
// import into the file's URL, where a glob is Vite's alone and fails in the bundle.
const variable = (name) => name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())
const names = boards.map(({ name }) => name).toSorted()
writeFileSync(
    join(LIB, 'board', 'lookUrls.ts'),
    [
        "// Written by scripts/render-looks.mjs: the boards' pictures, by name.",
        ...names.map((name) => `import ${variable(name)} from '../images/looks/${name}.webp'`),
        '',
        'export const LOOK_URLS: Record<string, string> = {',
        ...names.map(
            (name, index) =>
                `    '${name}': ${variable(name)}${index < names.length - 1 ? ',' : ''}`
        ),
        '}',
        ''
    ].join('\n')
)
