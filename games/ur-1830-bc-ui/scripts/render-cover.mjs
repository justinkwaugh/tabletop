/**
 * Renders the catalog cover, src/lib/images/cover.webp (482 × 680): a lapis band with the title in
 * the table's Cinzel, a strip of the Standard of Ur's inlay, and below it the table's own map,
 * photographed from the harness's "Harvest to use" scenario. It holds no publisher art.
 *
 * Prerequisites: Playwright's Chromium is installed, the logic package is built, and the harness
 * is running: cd games/ur-1830-bc-ui && pnpm dev
 *
 * Run, from the repository root (HARNESS overrides the harness's address):
 *     node games/ur-1830-bc-ui/scripts/render-cover.mjs
 */
import { chromium } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const packageRoot = new URL('../', import.meta.url)
const coverFile = fileURLToPath(new URL('src/lib/images/cover.webp', packageRoot))
const cinzel = [...readFileSync(new URL('src/lib/fonts/Cinzel-Latin.woff2', packageRoot))]

const Harness = process.env.HARNESS ?? 'http://localhost:4330/'
const ScenarioName = 'Harvest to use'
const Width = 482
const Height = 680
const BandHeight = 210
const InlayHeight = 18
const WebpQuality = 0.86
const Lapis = '#1a335f'
const Shell = '#f1e8d4'
const Gold = '#c8a03c'

// The heart of the map in a 1600 × 1000 window, in CSS pixels: the two rivers' junction.
const MapClip = { x: 545, y: 395, width: 460, height: 410 }
const PhotoScale = 3

const INLAY =
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='54' height='18' viewBox='0 0 54 18'%3E%3Crect width='54' height='18' fill='%23b2452c'/%3E%3Crect width='18' height='18' fill='%2324457e'/%3E%3Crect x='36' width='18' height='18' fill='%2324457e'/%3E%3Cpath d='M18,18 L27,2 L36,18 Z' fill='%23f1e8d4'/%3E%3C/svg%3E\")"

async function photographMap(browser) {
    const tab = await browser.newPage({
        viewport: { width: 1600, height: 1000 },
        deviceScaleFactor: PhotoScale
    })
    await tab.goto(Harness)
    await tab.getByText('Scenarios', { exact: true }).first().click()
    await tab.getByText(ScenarioName, { exact: true }).first().click()
    await tab.locator('.ur-inlay').waitFor()
    await tab.waitForTimeout(2500)
    await tab.evaluate(() => document.fonts.ready)
    await tab.mouse.move(0, 0)
    const png = await tab.screenshot({ clip: MapClip })
    await tab.close()
    return png
}

const mapHeight = Height - BandHeight - InlayHeight
const browser = await chromium.launch()
try {
    const map = await photographMap(browser)
    const page = `<!doctype html><html><head><style>
        body { margin: 0; width: ${Width}px; height: ${Height}px; overflow: hidden; background: ${Lapis}; }
        .band { height: ${BandHeight}px; display: flex; flex-direction: column; align-items: center;
            justify-content: center; text-align: center; color: ${Shell}; font-family: 'Cover Cinzel'; }
        .title { font-weight: 900; font-size: 104px; line-height: 0.9; letter-spacing: 0.06em; }
        .year { margin-top: 10px; font-weight: 700; font-size: 34px; letter-spacing: 0.18em; color: ${Gold}; }
        .inlay { height: ${InlayHeight}px; background: ${INLAY} repeat-x; background-size: 54px 18px; }
        .map { width: ${Width}px; height: ${mapHeight}px; background: center / cover no-repeat; }
    </style></head><body>
        <div class="band"><div class="title">UR</div><div class="year">1830 BC</div></div>
        <div class="inlay"></div>
        <div class="map"></div>
    </body></html>`
    const tab = await browser.newPage({ viewport: { width: Width, height: Height } })
    await tab.setContent(page)
    await tab.evaluate(
        async ({ font, photo }) => {
            const face = new FontFace('Cover Cinzel', new Uint8Array(font), { weight: '400 900' })
            document.fonts.add(await face.load())
            const url = URL.createObjectURL(
                new Blob([new Uint8Array(photo)], { type: 'image/png' })
            )
            document.querySelector('.map').style.backgroundImage = `url(${url})`
            await new Promise((resolve) => {
                const image = new Image()
                image.onload = resolve
                image.src = url
            })
            await document.fonts.ready
        },
        { font: cinzel, photo: [...map] }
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
