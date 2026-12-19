// Pre-renders the board, ray traced as the pieces are (scripts/looks/boardLight.mjs), to
// ../src/lib/images/boards: one image per game size played in the squares or on the points (a board
// a square smaller, its rim wider), view (from the near side, or straight down) and grain
// direction (along the screen, or up it once the board is turned a quarter), and writes
// board/boardImages.ts, which imports each by name with where it lies in board units.
// Seen from the near side, each board is drawn in perspective.
// Rerun after changing the board:
//   pnpm run render-board
// or, to redraw only the boards whose names match a pattern, keeping the rest:
//   ONLY=tilted45 pnpm run render-board
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'
import { BOARD, renderBoard } from './looks/boardLight.mjs'
import { FLAT_SHADOW, FLAT_SHARPEN } from './looks/catalogue.mjs'
import { chromium } from '@playwright/test'

const HERE = dirname(fileURLToPath(import.meta.url))
const LIB = join(HERE, '..', 'src', 'lib')
const OUT = join(LIB, 'images', 'boards')
// Pixels per board unit. The grooves are a few units wide, so the board is drawn finer than the
// grain alone would need.
const SCALE = 2.6
const VIEWS = { tilted: 0.75, flat: 1 }
// From the near side, the eye is BOARD.perspective of the board's half widths away: the board the
// game is played on in the squares, so on the points the stones show where they do in the squares.
const perspective = (squares, margin) => BOARD.perspective * ((squares * BOARD.cell) / 2 + margin)

// The board turned 45 degrees on the table, seen from the near side only: an eighth turn, and
// three eighths for the grain across the other diagonal. Played on the points, a game's board is a
// square smaller, its rim wider (BOARD.pointsMargin), named for the game's size with "-points".
const boards = [5, 6, 7].flatMap((game) => [
    { game, squares: game, margin: BOARD.margin, kind: '' },
    { game, squares: game - 1, margin: BOARD.pointsMargin, kind: '-points' }
])
const jobs = boards.flatMap(({ game, squares, margin, kind }) => [
    ...Object.entries(VIEWS).flatMap(([view, tilt]) =>
        [false, true].map((vertical) => ({
            size: squares,
            margin,
            view,
            tilt,
            vertical,
            angle: 0,
            distance: tilt < 1 ? perspective(game, BOARD.margin) : Infinity,
            // Straight down, its shadow on the table as short and sharp as the pieces'.
            ...(view === 'flat' ? { shadow: { lean: FLAT_SHADOW, sharpen: FLAT_SHARPEN } } : {}),
            name: `${view}-${game}${kind}-${vertical ? 'vertical' : 'level'}`
        }))
    ),
    ...[1, 3].map((eighths) => ({
        size: squares,
        margin,
        view: 'tilted45',
        tilt: VIEWS.tilted,
        vertical: false,
        angle: (eighths * Math.PI) / 4,
        distance: perspective(game, BOARD.margin),
        name: `tilted45-${game}${kind}-${eighths === 1 ? 'level' : 'vertical'}`
    }))
])
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : undefined
const drawn = (job) => only === undefined || only.test(job.name)

// Each image in bands of rows, spread over the workers.
const BANDS = 8
const tasks = jobs.flatMap((job, index) =>
    drawn(job) ? Array.from({ length: BANDS }, (_, band) => ({ ...job, index, band })) : []
)
const parts = new Map()
const workerCount = Math.max(1, availableParallelism() - 1)
let next = 0
await Promise.all(
    Array.from({ length: workerCount }, async () => {
        const worker = new Worker(join(HERE, 'looks', 'boardWorker.mjs'))
        while (next < tasks.length) {
            const task = tasks[next++]
            const result = await new Promise((resolve, reject) => {
                worker.once('message', resolve)
                worker.once('error', reject)
                worker.postMessage({ ...task, scale: SCALE, bands: BANDS })
            })
            parts.set(`${task.index}/${task.band}`, result)
        }
        await worker.terminate()
    })
)

if (only === undefined) rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage()
const images = []
for (const [index, job] of jobs.entries()) {
    if (!drawn(job)) {
        // Kept as drawn before: only where it lies.
        const { x, y, unitsWide, unitsHigh } = renderBoard(job.size, {
            ...job,
            scale: SCALE,
            rows: [0, 0]
        })
        images.push({ name: job.name, job, x, y, unitsWide, unitsHigh })
        continue
    }
    const bands = Array.from({ length: BANDS }, (_, band) => parts.get(`${index}/${band}`))
    const { width, height, x, y, unitsWide, unitsHigh } = bands[0]
    const rgba = new Uint8ClampedArray(width * height * 4)
    for (const band of bands) rgba.set(band.rgba, band.rowStart * width * 4)
    const name = job.name
    const dataUrl = await page.evaluate(
        ({ width, height, base64 }) => {
            const pixels = Uint8ClampedArray.from(atob(base64), (c) => c.charCodeAt(0))
            const canvas = document.createElement('canvas')
            canvas.width = width
            canvas.height = height
            canvas.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0)
            return canvas.toDataURL('image/webp', 0.86)
        },
        // As base64: an array of numbers this size runs Node out of memory.
        { width, height, base64: Buffer.from(rgba.buffer).toString('base64') }
    )
    writeFileSync(join(OUT, `${name}.webp`), Buffer.from(dataUrl.split(',')[1], 'base64'))
    images.push({ name, job, x, y, unitsWide, unitsHigh })
}
await browser.close()

const camel = (name) => name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())
const id = (name) => `board${camel(`-${name}`)}`
// Written as prettier writes it, so a rerun reproduces the module: three places, trailing zeros
// dropped but one.
const num = (value) => value.toFixed(3).replace(/(\.\d+?)0+$/, '$1')
const lines = [
    '// Generated by scripts/render-board.mjs: the ray-traced board for each size, view and grain',
    "// direction, imported by name, with the image's top-left corner and size in board units, the",
    "// board's centre at 0, 0.",
    ...images.map(({ name }) => `import ${id(name)} from '$lib/images/boards/${name}.webp'`),
    '',
    'export type BoardImage = { url: string; x: number; y: number; width: number; height: number }',
    '',
    'export const BOARD_IMAGES: Record<string, BoardImage> = {',
    ...images.flatMap(({ name, x, y, unitsWide, unitsHigh }, index) => [
        `    '${name}': {`,
        `        url: ${id(name)},`,
        `        x: ${num(x)},`,
        `        y: ${num(y)},`,
        `        width: ${num(unitsWide)},`,
        `        height: ${num(unitsHigh)}`,
        index === images.length - 1 ? '    }' : '    },'
    ]),
    '}',
    ''
]
writeFileSync(join(LIB, 'board', 'boardImages.ts'), lines.join('\n'))
console.log(images.length, 'boards written')
