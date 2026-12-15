// Saves what the /looks page draws (board/art/*) as the images the board shows: drawing them as
// a game opens would take minutes. The pieces go on sprite sheets, one for each shape of board
// standing or lying flat, as the /looks page plans them, written with board/pieceLooks.ts, which
// places each look on its sheets; the boards' pictures are files of their own, imported by name
// from board/lookUrls.ts. Rerun after changing any look, with the harness running:
//   pnpm run render-looks   (PORT defaults to 5240)
// With `--boards`, only the boards' pictures are drawn again, and the sheets are left as they are.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { encodeWebp, lookTable, packLooks } from './pack-sheet.mjs'

const LIB = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'lib')
const OUT = join(LIB, 'images', 'looks')
// Pixels to a cell on the sheet: board/art/light.ts's PIECE_PIXELS times CELL.
const PIECE_SCALE = 200
const BOARDS_ONLY = process.argv.includes('--boards')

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
// As many looks drawn at once as there are processors to draw them.
const drawing = async (query) => {
    const page = await opened(query)
    const result = await drawn(page)
    await page.context().close()
    return result
}
// Each sheet's looks, and every look on any of them, each drawn once.
const plan = BOARDS_ONLY ? [] : (await drawing('part=sheets')).sheets
const LOOK_NAMES = [...new Set(plan.flatMap((sheet) => sheet.looks))]
const queue = LOOK_NAMES.map((name) => `look=${name}`)
const parts = []
const worker = async () => {
    for (let query = queue.shift(); query !== undefined; query = queue.shift()) {
        parts.push(await drawing(query))
        console.log(`${parts.length}/${LOOK_NAMES.length} looks`)
    }
}
// A page that draws nothing, to encode the sheets in.
const encoder = await opened('look=none')
// @tabletop/kings-valley's BOARD_STYLES: each style's pictures drawn on a page of their own.
const STYLES = ['castle', 'trident', 'throne', 'table', 'strongholds']
const workers = Math.max(1, availableParallelism() - STYLES.length)
const [boardParts] = await Promise.all([
    Promise.all(STYLES.map((style) => drawing(`part=boards&style=${style}`))),
    ...Array.from({ length: workers }, worker)
])
const boards = boardParts.flatMap((part) => part.boards)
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
// The sheets are encoded before any file is written: a written file can make the dev server
// reload the page the encoding runs in.
const drawnLooks = new Map(unpacked(pieces).map((look) => [look.name, look]))
const sheets = []
for (const { name, looks } of plan) {
    const sheet = packLooks(looks.map((look) => drawnLooks.get(look)))
    sheets.push({ name, sheet, bytes: await encodeWebp(encoder, sheet) })
}

mkdirSync(OUT, { recursive: true })
for (const old of readdirSync(OUT)) {
    if (!BOARDS_ONLY || old.startsWith('board-')) rmSync(join(OUT, old))
}
for (const { name, sheet, bytes } of sheets) {
    writeFileSync(join(OUT, `pieces-${name}.webp`), bytes)
    console.log(
        `pieces-${name} ${sheet.width}x${sheet.height}, ${Math.round(bytes.length / 1024)} KB`
    )
}
if (sheets.length > 0) {
    writeFileSync(
        join(LIB, 'board', 'pieceLooks.ts'),
        lookTable(
            sheets.map(({ name, sheet }) => ({
                name,
                sheet,
                file: `../images/looks/pieces-${name}.webp`
            })),
            {
                scale: PIECE_SCALE,
                unit: 'cell widths',
                comment: [
                    'the pre-rendered looks, on a sheet for each shape of board',
                    'standing or lying flat, so that a page fetches and holds only those of the board it shows.'
                ]
            }
        )
    )
}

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
