// Saves what the /looks page draws (board/art/*) as the images the board shows: drawing them as
// a game opens would take minutes. The pieces go on sprite sheets as the /looks page plans them:
// one for each shape of board standing or lying flat, and one of each shape's kings tipped by a
// knock. Each sheet's place for each look is written to board/sheets/<sheet>.ts, gathered by
// board/pieceLooks.ts; the boards' pictures are files of their own, imported by name from
// board/lookUrls.ts. Rerun after changing any look, with the harness running:
//   pnpm run render-looks   (PORT defaults to 5240)
// Drawing everything takes over an hour, so a part of it can be drawn on its own:
//   --boards              only the boards' pictures; the sheets are left as they are
//   --sheets=<a>,<b>      only those sheets, and not the boards
//   --only=<start>,...    of those sheets, only the looks whose names start so; the rest are taken
//                         from the cache of looks drawn before
//   --draft               one sample to a pixel, several times quicker, to see how a look moves
//                         before drawing it well; draw it again without before committing it
// Every look drawn is kept, unpacked, in the repository's tmp/kings-valley-looks (or LOOK_CACHE).
// A sheet needs only those looks drawn again that have changed since they were kept.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'
import { chromium } from '@playwright/test'
import { encodeWebp, packLooks, sheetIndex, sheetModule } from './pack-sheet.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const LIB = join(HERE, '..', 'src', 'lib')
const OUT = join(LIB, 'images', 'looks')
const SHEETS = join(LIB, 'board', 'sheets')
const CACHE = process.env.LOOK_CACHE ?? join(HERE, '..', '..', '..', 'tmp', 'kings-valley-looks')
const GENERATOR = 'scripts/render-looks.mjs'
// Pixels to a cell on the sheet: board/art/light.ts's PIECE_PIXELS times CELL.
const PIECE_SCALE = 200

const option = (name) => {
    const given = process.argv.find((arg) => arg.startsWith(`--${name}=`))
    return given === undefined ? undefined : given.slice(name.length + 3).split(',')
}
const BOARDS_ONLY = process.argv.includes('--boards')
const DRAFT = process.argv.includes('--draft')
const CHOSEN_SHEETS = option('sheets')
const ONLY = option('only')
const EVERYTHING = !BOARDS_ONLY && CHOSEN_SHEETS === undefined && ONLY === undefined

const browser = await chromium.launch()
// Each look drawn on a page of its own, in a context of its own so each gets its own process:
// drawn one after another they take minutes.
const opened = async (query) => {
    const context = await browser.newContext()
    const page = await context.newPage()
    // Only until the page is read: a built app starts drawing at once, and the network never goes
    // quiet while it does; `drawn` waits for the drawing.
    await page.goto(`http://localhost:${process.env.PORT ?? 5240}/looks?${query}`, {
        waitUntil: 'domcontentloaded'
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

// The cache: each look as the page saved it, under the quality it was drawn at. A draft may use a
// look drawn well; a sheet drawn well uses only looks drawn well.
const quality = DRAFT ? 'draft' : 'full'
const cached = (name, at) => join(CACHE, at, `${name}.json.gz`)
const keep = (look) => {
    mkdirSync(join(CACHE, quality), { recursive: true })
    writeFileSync(cached(look.name, quality), gzipSync(JSON.stringify(look)))
}
const kept = (name) => {
    for (const at of DRAFT ? ['draft', 'full'] : ['full']) {
        if (existsSync(cached(name, at)))
            return JSON.parse(gunzipSync(readFileSync(cached(name, at))))
    }
    throw Error(`${name} is not drawn in this run nor kept from an earlier one: draw it too`)
}

// Each sheet's looks, the sheets chosen, and every look on any of them to draw, each once.
const plan = BOARDS_ONLY ? [] : (await drawing('part=sheets')).sheets
const unknown = (CHOSEN_SHEETS ?? []).filter((name) => !plan.some((sheet) => sheet.name === name))
if (unknown.length > 0) throw Error(`No sheet ${unknown.join(', ')}`)
const chosen = plan.filter((sheet) => CHOSEN_SHEETS?.includes(sheet.name) ?? true)
const LOOK_NAMES = [...new Set(chosen.flatMap((sheet) => sheet.looks))].filter(
    (name) => ONLY === undefined || ONLY.some((start) => name.startsWith(start))
)
const queue = LOOK_NAMES.map((name) => `look=${name}${DRAFT ? '&draft' : ''}`)
const pieces = []
const worker = async () => {
    for (let query = queue.shift(); query !== undefined; query = queue.shift()) {
        for (const look of (await drawing(query)).pieces) {
            keep(look)
            pieces.push(look)
        }
        console.log(`${pieces.length}/${LOOK_NAMES.length} looks`)
    }
}
// A page that draws nothing, to encode the sheets in.
const encoder = await opened('look=none')
// @tabletop/kings-valley's BOARD_STYLES: each style's pictures drawn on a page of their own.
const STYLES = ['castle', 'trident', 'throne', 'table', 'strongholds']
const drawBoards = BOARDS_ONLY || EVERYTHING
const workers = Math.max(1, availableParallelism() - (drawBoards ? STYLES.length : 0))
const [boardParts] = await Promise.all([
    Promise.all(drawBoards ? STYLES.map((style) => drawing(`part=boards&style=${style}`)) : []),
    ...Array.from({ length: workers }, worker)
])
const boards = boardParts.flatMap((part) => part.boards)

const unpacked = ({ name, width, height, anchorX, anchorY, rgba }) => ({
    name,
    image: {
        width,
        height,
        anchorX,
        anchorY,
        rgba: new Uint8ClampedArray(Buffer.from(rgba, 'base64'))
    }
})
// The sheets are encoded before any file is written: a written file can make the dev server
// reload the page the encoding runs in.
const drawnLooks = new Map(pieces.map((look) => [look.name, look]))
const sheets = []
for (const { name, looks } of chosen) {
    const sheet = packLooks(looks.map((look) => unpacked(drawnLooks.get(look) ?? kept(look))))
    sheets.push({ name, sheet, bytes: await encodeWebp(encoder, sheet) })
}
await browser.close()

mkdirSync(OUT, { recursive: true })
mkdirSync(SHEETS, { recursive: true })
if (EVERYTHING) {
    for (const old of readdirSync(OUT)) rmSync(join(OUT, old))
} else if (BOARDS_ONLY) {
    for (const old of readdirSync(OUT)) if (old.startsWith('board-')) rmSync(join(OUT, old))
}
const written = []
for (const { name, sheet, bytes } of sheets) {
    writeFileSync(join(OUT, `pieces-${name}.webp`), bytes)
    const module = join(SHEETS, `${name}.ts`)
    writeFileSync(module, sheetModule(name, sheet, { scale: PIECE_SCALE, generator: GENERATOR }))
    written.push(module)
    console.log(
        `pieces-${name} ${sheet.width}x${sheet.height}, ${Math.round(bytes.length / 1024)} KB${DRAFT ? ', draft' : ''}`
    )
}
if (sheets.length > 0) {
    // Every sheet drawn so far, whether now or before.
    const index = join(LIB, 'board', 'pieceLooks.ts')
    writeFileSync(
        index,
        sheetIndex(
            plan
                .map((sheet) => sheet.name)
                .filter((name) => existsSync(join(SHEETS, `${name}.ts`))),
            {
                generator: GENERATOR,
                comment: [
                    'the pre-rendered looks, on a sheet for each shape',
                    'of board standing or lying flat and one for its kings tipped by a knock, so that a',
                    'page fetches and holds only those of the board it shows.'
                ]
            }
        )
    )
    written.push(index)
}

for (const { name, dataUrl } of boards) {
    const bytes = Buffer.from(dataUrl.split(',')[1], 'base64')
    writeFileSync(join(OUT, `${name}.webp`), bytes)
    console.log(name, `${Math.round(bytes.length / 1024)} KB`)
}

// Each file imported on its own: Vite and the published bundle's Rolldown both turn such an
// import into the file's URL, where a glob is Vite's alone and fails in the bundle.
if (boards.length > 0) {
    const variable = (name) => name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())
    const names = boards.map(({ name }) => name).toSorted()
    const urls = join(LIB, 'board', 'lookUrls.ts')
    writeFileSync(
        urls,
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
    written.push(urls)
}
// The generated modules in the repository's style.
if (written.length > 0) spawnSync('npx', ['prettier', '--write', ...written], { stdio: 'inherit' })
