/**
 * Renders the catalog cover, src/lib/images/cover.webp, in the style of John Bohrer's other titles
 * here (Prairie Railroads, Preußische Ostbahn, South African Railroads): a cream title band with
 * the name in a bold serif and a line under it, a navy rule, and below it the board itself.
 *
 * The board is the table's own: the script opens the harness's "Game end track built" scenario,
 * where four railroads have built west from the coast, hides the map key, and photographs the
 * eastern part of the map. The table itself sets no serif, so the title borrows Prairie
 * Railroads' Alegreya Bold and Libre Baskerville files (both OFL); nothing here is bundled.
 *
 * Prerequisites: Playwright's Chromium is installed (pnpm exec playwright install chromium), the
 * logic package is built, and the harness is running on the port the Playwright specs use:
 *     cd games/wabash-cannonball-ui && pnpm dev --port 4265
 *
 * Run, from the repository root (HARNESS overrides the harness's address):
 *     node games/wabash-cannonball-ui/scripts/render-cover.mjs
 */
import { chromium } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const packageRoot = new URL('../', import.meta.url)
const coverFile = fileURLToPath(new URL('src/lib/images/cover.webp', packageRoot))
const font = (file) => [
    ...readFileSync(new URL(`../prairie-railroads-ui/src/lib/fonts/${file}`, packageRoot))
]

const Harness = process.env.HARNESS ?? 'http://localhost:4265/'
const ScenarioName = 'Game end track built'
const Width = 482
const Height = 680
const BandHeight = 196
const RuleHeight = 4
const WebpQuality = 0.86
// The other covers' paper, ink and rule.
const Paper = '#F2E8D4'
const Ink = '#2D2714'
const MutedInk = '#6F6450'
const Rule = '#1F3B5D'

// The map in a 1600 × 1000 window, in CSS pixels: from Cleveland and Wheeling east to the coast.
const MapClip = { x: 742, y: 512, width: 430, height: 430 }
const PhotoScale = 4

async function photographMap(browser) {
    const tab = await browser.newPage({
        viewport: { width: 1600, height: 1000 },
        deviceScaleFactor: PhotoScale
    })
    await tab.goto(Harness)
    await tab.getByRole('button', { name: 'Scenarios' }).click()
    await tab.getByRole('button', { name: ScenarioName, exact: true }).click()
    await tab.locator('.map-key').waitFor()
    await tab.addStyleTag({ content: '.map-key { display: none; }' })
    await tab.waitForTimeout(1500)
    await tab.evaluate(() => document.fonts.ready)
    await tab.mouse.move(0, 0)
    const png = await tab.screenshot({ clip: MapClip })
    await tab.close()
    return png
}

const mapHeight = Height - BandHeight - RuleHeight
const browser = await chromium.launch()
try {
    const map = await photographMap(browser)
    const page = `<!doctype html><html><head><style>
        body { margin: 0; width: ${Width}px; height: ${Height}px; overflow: hidden; background: ${Paper}; }
        .band { height: ${BandHeight}px; display: flex; flex-direction: column; align-items: center;
            justify-content: center; text-align: center; color: ${Ink}; }
        .title { font-family: 'Cover Alegreya'; font-weight: 700; font-size: 58px; line-height: 1; }
        .subtitle { margin-top: 16px; font-family: 'Cover Baskerville'; font-size: 16px; color: ${MutedInk}; }
        .rule { height: ${RuleHeight}px; background: ${Rule}; }
        .map { width: ${Width}px; height: ${mapHeight}px; background: center / cover no-repeat; }
    </style></head><body>
        <div class="band"><div class="title">Wabash<br>Cannonball</div>
            <div class="subtitle">Five railroads west to Chicago</div></div>
        <div class="rule"></div>
        <div class="map"></div>
    </body></html>`
    const tab = await browser.newPage({ viewport: { width: Width, height: Height } })
    await tab.setContent(page)
    await tab.evaluate(
        async ({ alegreya, baskerville, photo }) => {
            const faces = [
                new FontFace('Cover Alegreya', new Uint8Array(alegreya), { weight: '700' }),
                new FontFace('Cover Baskerville', new Uint8Array(baskerville))
            ]
            for (const face of faces) document.fonts.add(await face.load())
            const url = URL.createObjectURL(
                new Blob([new Uint8Array(photo)], { type: 'image/png' })
            )
            const map = document.querySelector('.map')
            map.style.backgroundImage = `url(${url})`
            await new Promise((resolve) => {
                const image = new Image()
                image.onload = resolve
                image.src = url
            })
            await document.fonts.ready
        },
        {
            alegreya: font('Alegreya-Bold.woff2'),
            baskerville: font('LibreBaskerville.woff2'),
            photo: [...map]
        }
    )
    const png = await tab.screenshot({ clip: { x: 0, y: 0, width: Width, height: Height } })
    const webp = await tab.evaluate(
        async ({ bytes, quality, width, height }) => {
            const bitmap = await createImageBitmap(
                new Blob([new Uint8Array(bytes)], { type: 'image/png' })
            )
            const canvas = new OffscreenCanvas(width, height)
            canvas.getContext('2d').drawImage(bitmap, 0, 0)
            const blob = await canvas.convertToBlob({ type: 'image/webp', quality })
            return [...new Uint8Array(await blob.arrayBuffer())]
        },
        { bytes: [...png], quality: WebpQuality, width: Width, height: Height }
    )
    writeFileSync(coverFile, Uint8Array.from(webp))
    console.log(`Wrote ${coverFile} (${webp.length} bytes)`)
} finally {
    await browser.close()
}
