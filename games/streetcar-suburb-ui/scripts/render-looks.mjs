// Saves what the /looks page draws as the images the board shows: drawing them as a game opens
// would take minutes. Rerun after changing any look, with the harness running:
//   pnpm run render-looks   (PORT defaults to 5250)
// A part of it can be drawn on its own:
//   --boards              only the boards' pictures; the sheets are left as they are
//   --sheets=<a>,<b>      only those sheets, and not the boards
//   --only=<start>,...    of those sheets, only the looks whose names start so; the rest are taken
//                         from the cache of looks drawn before
//   --draft               one sample to a pixel, several times quicker, to see how a look moves
//                         before drawing it well; draw it again without before committing it
// Every look drawn is kept in the package's .look-cache, which git ignores.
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
const CACHE = join(HERE, '..', '.look-cache')
const GENERATOR = 'scripts/render-looks.mjs'
// Pixels to a cell on the sheet: board/art/catalog.ts's PIECE_PIXELS.
const PIECE_SCALE = 250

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
// A context each gives each its own process: drawn one after another they take minutes.
const opened = async (query) => {
    const context = await browser.newContext()
    const page = await context.newPage()
    // Only until the page is read: a built app starts drawing at once, and the network never goes
    // quiet while it does; `drawn` waits for the drawing.
    await page.goto(`http://localhost:${process.env.PORT ?? 5250}/looks?${query}`, {
        waitUntil: 'domcontentloaded'
    })
    return page
}
const drawn = async (page) => {
    await page.waitForFunction(() => Reflect.has(window, 'streetcarLooks'), undefined, {
        timeout: 1_800_000
    })
    return page.evaluate(() => Reflect.get(window, 'streetcarLooks'))
}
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

// A shadow that still shows at its picture's edge is cut off there in a straight line:
// `lookRegion` in board/art/sdf.ts leaves it too little room.
const FAINT = 6
const cutOff = []
function checkWhole({ sheet, name, width, height, rgba }) {
    const pixels = Buffer.from(rgba, 'base64')
    let most = 0
    for (let y = 0; y < height; y++) {
        const edge = y === 0 || y === height - 1
        for (let x = 0; x < width; x += edge ? 1 : Math.max(1, width - 1)) {
            most = Math.max(most, pixels[(y * width + x) * 4 + 3])
        }
    }
    if (most > FAINT) cutOff.push(`${sheet} ${name} (alpha ${most})`)
}

const plan = BOARDS_ONLY ? [] : (await drawing('part=sheets')).sheets
const unknown = (CHOSEN_SHEETS ?? []).filter((name) => !plan.some((sheet) => sheet.name === name))
if (unknown.length > 0) throw Error(`No sheet ${unknown.join(', ')}`)
const chosen = plan.filter((sheet) => CHOSEN_SHEETS?.includes(sheet.name) ?? true)
// A look's name is the same on each view's sheet, so the cache and the queue key it by both.
const keyOf = (sheet, name) => `${sheet}--${name}`
const LOOK_KEYS = chosen.flatMap((sheet) =>
    sheet.looks
        .filter((name) => ONLY === undefined || ONLY.some((start) => name.startsWith(start)))
        .map((name) => ({ sheet: sheet.name, name }))
)
const queue = LOOK_KEYS.map(
    ({ sheet, name }) => `look=${name}&sheet=${sheet}${DRAFT ? '&draft' : ''}`
)
const pieces = []
const worker = async () => {
    for (let query = queue.shift(); query !== undefined; query = queue.shift()) {
        for (const look of (await drawing(query)).pieces) {
            checkWhole(look)
            const key = { ...look, name: keyOf(look.sheet, look.name) }
            keep(key)
            pieces.push(key)
        }
        console.log(`${pieces.length}/${LOOK_KEYS.length} looks`)
    }
}
const encoder = await opened('look=none')
const drawBoards = BOARDS_ONLY || EVERYTHING
const workers = Math.max(1, availableParallelism() - (drawBoards ? 1 : 0))
const [boardPart] = await Promise.all([
    drawBoards ? drawing('part=boards') : { boards: [] },
    ...Array.from({ length: workers }, worker)
])
const boards = boardPart.boards
if (cutOff.length > 0) throw Error(`Cut off at the picture's edge: ${cutOff.join(', ')}`)

const unpacked = ({ name, width, height, anchorX, anchorY, rgba }) => ({
    name: name.split('--')[1],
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
    const sheet = packLooks(
        looks.map((look) => {
            const key = keyOf(name, look)
            return unpacked(drawnLooks.get(key) ?? kept(key))
        })
    )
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
                    'the pre-rendered houses and buildings, on a sheet',
                    'for each view of the board, so that a page fetches and holds only those it shows.'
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
            "// Written by scripts/render-looks.mjs: the town's ground, by name.",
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
if (written.length > 0) {
    spawnSync('pnpm', ['exec', 'prettier', '--write', ...written], { stdio: 'inherit' })
}
