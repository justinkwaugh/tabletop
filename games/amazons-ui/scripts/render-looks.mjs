// Saves what the /looks page draws (board/art/*) as the images the board shows: drawing them as
// a game opens would take minutes. The amazons and arrows go on one sprite sheet, written with
// board/pieceLooks.ts, which places each look on it; the board's pictures are files of their own,
// imported by name from board/lookUrls.ts. Rerun after changing any look, with the harness
// running:
//   pnpm run render-looks   (PORT defaults to 5235; AMAZON= and ARROW= pick the materials)
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { encodeWebp, lookTable, packLooks } from './pack-sheet.mjs'

const LIB = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'lib')
const OUT = join(LIB, 'images', 'looks')
// Pixels to a square on the sheet: board/art/light.ts's PIECE_PIXELS times CELL.
const PIECE_SCALE = 160

const query = new URLSearchParams()
if (process.env.AMAZON) query.set('amazon', process.env.AMAZON)
if (process.env.ARROW) query.set('arrow', process.env.ARROW)
const browser = await chromium.launch()
// Each share of the looks drawn on a page of its own, in a context of its own so each gets its
// own process: drawn one after another they take longer than half an hour.
const opened = async (part) => {
    const context = await browser.newContext()
    const page = await context.newPage()
    const search = new URLSearchParams(query)
    search.set('part', part)
    await page.goto(`http://localhost:${process.env.PORT ?? 5235}/looks?${search}`, {
        waitUntil: 'networkidle'
    })
    return page
}
const drawn = async (page) => {
    await page.waitForFunction(() => Reflect.has(window, 'amazonsLooks'), undefined, {
        timeout: 1_800_000
    })
    return page.evaluate(() => Reflect.get(window, 'amazonsLooks'))
}
const page = await opened('pieces')
const keys = await page.evaluate(() => Reflect.get(window, 'amazonsCraterKeys'))
const amazonParts = await page.evaluate(() => Reflect.get(window, 'amazonsAmazonParts'))
const otherPages = await Promise.all(
    [...amazonParts, ...keys.map((key) => `craters-${key}`)].map((part) => opened(part))
)
const [{ pieces: arrows, boards }, ...parts] = await Promise.all([page, ...otherPages].map(drawn))
const pieces = [...parts.flatMap((part) => part.pieces), ...arrows]
const craters = Object.assign({}, ...parts.map((part) => part.craters))
await Promise.all(otherPages.map((otherPage) => otherPage.context().close()))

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
// Every sheet is encoded before any file is written: a written file can make the dev server
// reload the page the encoding runs in.
const sheet = packLooks(unpacked(pieces))
const sheetBytes = await encodeWebp(page, sheet)
const craterSheets = []
for (const [key, crater] of Object.entries(craters)) {
    const packed = packLooks(unpacked(crater.looks))
    craterSheets.push({ key, ...crater, packed, bytes: await encodeWebp(page, packed) })
}

mkdirSync(OUT, { recursive: true })
for (const old of readdirSync(OUT)) rmSync(join(OUT, old))
writeFileSync(join(OUT, 'sheet.webp'), sheetBytes)
writeFileSync(
    join(LIB, 'board', 'pieceLooks.ts'),
    lookTable(sheet, { scale: PIECE_SCALE, sheetImport: '../images/looks/sheet.webp' }).replace(
        'Sizes and anchors are in board units.',
        'Sizes and anchors are in squares.'
    )
)
console.log(`sheet ${sheet.width}x${sheet.height}, ${Math.round(sheetBytes.length / 1024)} KB`)

// The craters, plain and red-dusted, a sheet to each, as fine as the pieces: PIECE_SCALE.
const CRATER_SCALE = PIECE_SCALE
const units = (px) => Number((px / CRATER_SCALE).toFixed(3))
const craterTables = []
for (const { key, label, depth, packed, bytes } of craterSheets) {
    writeFileSync(join(OUT, `craters-${key}.webp`), bytes)
    console.log(
        `craters ${key} ${packed.width}x${packed.height}, ${Math.round(bytes.length / 1024)} KB`
    )
    craterTables.push(
        [
            `    '${key}': {`,
            `        label: '${label}',`,
            `        depth: ${depth},`,
            `        sheet: { url: craters${key}, width: ${units(packed.width)}, height: ${units(packed.height)} },`,
            '        looks: {',
            ...packed.placed.map(
                ({ name, box, sheetX, sheetY }) =>
                    `            '${name}': { x: ${-units(box.anchorX)}, y: ${-units(box.anchorY)}, width: ${units(box.width)}, height: ${units(box.height)}, sheetX: ${units(sheetX)}, sheetY: ${units(sheetY)} },`
            ),
            '        }',
            '    },'
        ].join('\n')
    )
}
writeFileSync(
    join(LIB, 'board', 'craterLooks.ts'),
    [
        '// Generated by scripts/render-looks.mjs: the craters arrows leave, a sheet to each style.',
        '// Sizes and anchors are in squares; depth is how deep the crater is at the point.',
        "import type { PieceLook } from './pieceLooks.js'",
        ...Object.keys(craters).map(
            (key) => `import craters${key} from '../images/looks/craters-${key}.webp'`
        ),
        '',
        'export type CraterLooks = {',
        '    label: string',
        '    depth: number',
        '    sheet: { url: string; width: number; height: number }',
        '    looks: Record<string, PieceLook>',
        '}',
        '',
        'export const CRATER_LOOKS: Record<string, CraterLooks> = {',
        ...craterTables,
        '}',
        ''
    ].join('\n')
)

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
        "// Written by scripts/render-looks.mjs: the board's pictures, by name.",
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
