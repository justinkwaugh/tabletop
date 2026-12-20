// Pre-renders the pieces' looks onto one WebP sheet in ../src/lib/images/looks, a look per colour
// and view plus a shadow per view, a pebble's for each way it can point, and writes
// board/pieceLooks.ts, which gives each look's size, anchor and place on the sheet. Pieces are ray
// traced pixel by pixel (scripts/looks/pieceLight.mjs); drawn live with gradients they looked flat. Rerun after
// changing a piece's shape, plastic or light:
//   pnpm run render-looks
// It encodes WebP in headless Chromium.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'
import { chromium } from '@playwright/test'

// Pixels per board unit: 2.5 times the largest the board is fitted at (maxFitScale 2.5).
const LOOK_SCALE = 6.25
const STYLE = { edge: 1.8, shine: 0.1, sheen: 0.05 }

const HERE = dirname(fileURLToPath(import.meta.url))
const LIB = join(HERE, '..', 'src', 'lib')
const OUT = join(LIB, 'images', 'looks')

const VIEWS = { tilted: 0.75 }
// A pebble rests pointing one of the six ways a bird flies, clockwise from north, and turns in
// steps of TURN_STEP degrees as it takes off; between steps the board turns the nearest look on
// the board's plane. Its shadow, soft enough to turn the farther, has a look for each way only.
const TURN_STEP = 15
const TURNS = 360 / TURN_STEP
const HEADINGS = [0, 1, 2, 3, 4, 5]
const jobs = Object.entries(VIEWS).flatMap(([view, tilt]) => [
    ...Array.from({ length: TURNS }, (_, turn) =>
        ['yellow', 'blue'].map((color) => ({
            name: `${view}-pebble-${color}-${turn}`,
            color,
            options: {
                tilt,
                scale: LOOK_SCALE,
                ...STYLE,
                shape: 'pebble',
                heading: turn * TURN_STEP
            }
        }))
    ).flat(),
    ...HEADINGS.map((direction) => ({
        name: `${view}-pebble-shadow-${direction}`,
        color: 'shadow',
        options: { tilt, scale: LOOK_SCALE, ...STYLE, shape: 'pebble', heading: direction * 60 }
    }))
])

const looks = []
let next = 0
await Promise.all(
    Array.from({ length: Math.max(1, availableParallelism() - 1) }, async () => {
        const worker = new Worker(join(HERE, 'looks', 'lookWorker.mjs'))
        while (next < jobs.length) {
            const job = jobs[next++]
            const image = await new Promise((resolve, reject) => {
                worker.once('message', resolve)
                worker.once('error', reject)
                worker.postMessage(job)
            })
            looks.push({ name: job.name, image })
        }
        await worker.terminate()
    })
)
looks.sort(
    (a, b) => jobs.findIndex((j) => j.name === a.name) - jobs.findIndex((j) => j.name === b.name)
)

// Every look goes on one sheet, so the page fetches them all at once: hosted, each image is a
// fetch of its own across the network, and one yet to arrive draws nothing. Each look is cropped
// to its pixels and kept PAD pixels clear of its neighbours, so none bleeds into another as the
// sheet is scaled.
const PAD = 6
const SHEET_WIDTH = 2048

function crop({ width, height, rgba, anchorX, anchorY }) {
    let left = width
    let right = -1
    let top = height
    let bottom = -1
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (rgba[(y * width + x) * 4 + 3] === 0) continue
            left = Math.min(left, x)
            right = Math.max(right, x)
            top = Math.min(top, y)
            bottom = Math.max(bottom, y)
        }
    }
    return {
        left,
        top,
        width: right - left + 1,
        height: bottom - top + 1,
        anchorX: anchorX - left,
        anchorY: anchorY - top
    }
}

// Shelves of looks, tallest first, each row as tall as its tallest look.
const placed = looks.map((look) => ({ ...look, box: crop(look.image) }))
let cursorX = 0
let cursorY = 0
let rowHeight = 0
for (const look of placed.toSorted((a, b) => b.box.height - a.box.height)) {
    const cellWidth = look.box.width + PAD * 2
    const cellHeight = look.box.height + PAD * 2
    if (cursorX + cellWidth > SHEET_WIDTH) {
        cursorX = 0
        cursorY += rowHeight
        rowHeight = 0
    }
    look.sheetX = cursorX + PAD
    look.sheetY = cursorY + PAD
    cursorX += cellWidth
    rowHeight = Math.max(rowHeight, cellHeight)
}
const sheetWidth = Math.max(...placed.map((look) => look.sheetX + look.box.width + PAD))
const sheetHeight = cursorY + rowHeight
const sheet = new Uint8ClampedArray(sheetWidth * sheetHeight * 4)
for (const { image, box, sheetX, sheetY } of placed) {
    for (let y = 0; y < box.height; y++) {
        const from = ((box.top + y) * image.width + box.left) * 4
        sheet.set(
            image.rgba.subarray(from, from + box.width * 4),
            ((sheetY + y) * sheetWidth + sheetX) * 4
        )
    }
}

rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage()
const dataUrl = await page.evaluate(
    ({ width, height, base64 }) => {
        const pixels = Uint8ClampedArray.from(atob(base64), (char) => char.charCodeAt(0))
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const context = canvas.getContext('2d')
        context.putImageData(new ImageData(pixels, width, height), 0, 0)
        return canvas.toDataURL('image/webp', 0.9)
    },
    { width: sheetWidth, height: sheetHeight, base64: Buffer.from(sheet.buffer).toString('base64') }
)
writeFileSync(join(OUT, 'sheet.webp'), Buffer.from(dataUrl.split(',')[1], 'base64'))
await browser.close()

const units = (px) => Number((px / LOOK_SCALE).toFixed(3))
const lines = [
    '// Generated by scripts/render-looks.mjs: the pre-rendered piece looks, all on one sheet so the',
    '// page fetches them at once. Sizes and anchors are in board units.',
    "import sheetUrl from '$lib/images/looks/sheet.webp'",
    '',
    `export const LOOK_SHEET = { url: sheetUrl, width: ${units(sheetWidth)}, height: ${units(sheetHeight)} }`,
    '',
    'export type PieceLook = {',
    "    // The look's top-left corner from the piece's base centre, and its size.",
    '    x: number',
    '    y: number',
    '    width: number',
    '    height: number',
    '    // Its top-left corner on the sheet.',
    '    sheetX: number',
    '    sheetY: number',
    '}',
    '',
    'export const PIECE_LOOKS: Record<string, PieceLook> = {',
    ...placed.map(
        ({ name, box, sheetX, sheetY }) =>
            `    '${name}': { x: ${-units(box.anchorX)}, y: ${-units(box.anchorY)}, width: ${units(box.width)}, height: ${units(box.height)}, sheetX: ${units(sheetX)}, sheetY: ${units(sheetY)} },`
    ),
    '}',
    ''
]
writeFileSync(join(LIB, 'board', 'pieceLooks.ts'), lines.join('\n'))
console.log(placed.length, 'looks on a', sheetWidth, 'x', sheetHeight, 'sheet')
