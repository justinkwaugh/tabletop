// Renders the catalog cover, src/lib/images/streetcar-suburb-cover.webp: the discs and cubes of the
// Town underway scenario on the table's zoning map, under the title on a streetcar's destination
// blind, with a streetcar and a bicycle in the two companies' colours at its ends.
//
// The board is the table's own, photographed in the running dev harness, and the lettering is the
// game's own Righteous:
//   node scripts/render-cover.mjs   (PORT defaults to 5250)
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const COVER = fileURLToPath(
    new URL('../src/lib/images/streetcar-suburb-cover.webp', import.meta.url)
)
const MAP = readFileSync(new URL('../src/lib/images/zoning-map.webp', import.meta.url)).toString(
    'base64'
)
const RIGHTEOUS = readFileSync(
    new URL('../src/lib/fonts/Righteous.woff2', import.meta.url)
).toString('base64')
const HARNESS = `http://localhost:${process.env.PORT ?? 5250}/`
const WIDTH = 880
const HEIGHT = 680
const QUALITY = 0.9
// The board svg's width on the cover, and where its middle and top fall: the board and its tallest
// stack stand clear of the sign.
const BOARD = { width: 782, middle: 440, top: 93 }

const browser = await chromium.launch()

async function photographBoard() {
    const page = await browser.newPage({
        viewport: { width: 1600, height: 1200 },
        deviceScaleFactor: 2
    })
    await page.goto(HARNESS, { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Scenarios' }).click()
    await page.getByText('Town underway', { exact: true }).click()
    await page.locator('svg.board [data-look^="disc-"]').first().waitFor()
    // Three cubes one on another rather than in a pyramid, for a taller skyline.
    await page.getByRole('button', { name: 'View options' }).click()
    await page.getByRole('menuitemcheckbox', { name: 'Cubes in pyramids' }).click()
    await page.keyboard.press('Escape')
    await page.locator('svg.board [data-look^="stack-"]').first().waitFor()
    // Only the board, on nothing, without the marks of the last turn.
    await page.addStyleTag({
        content: `
            .recent { display: none !important }
            body *:not(:has(svg.board)):not(svg.board):not(svg.board *) { visibility: hidden !important }
            html, *:has(svg.board) { background: transparent !important; box-shadow: none !important; border-color: transparent !important }`
    })
    await page.waitForTimeout(500)
    const photo = await page
        .locator('svg.board')
        .screenshot({ omitBackground: true, animations: 'disabled' })
    await page.close()
    return photo.toString('base64')
}

const streetcar = `<svg viewBox="0 0 26 16.5" width="66"><path d="M9 4 L15 .8" stroke="#d9d2bf" stroke-width="1.2" stroke-linecap="round"/><rect x="1" y="4" width="24" height="10" rx="2.5" fill="#dd3a32"/><path d="M1 11.6 H25" stroke="#f3ecda" stroke-width=".9"/><g fill="#f8e7b0"><rect x="3.5" y="6" width="4" height="3.6" rx=".6"/><rect x="9.2" y="6" width="4" height="3.6" rx=".6"/><rect x="14.9" y="6" width="4" height="3.6" rx=".6"/><rect x="20.6" y="6" width="2.6" height="3.6" rx=".6"/></g><circle cx="6.5" cy="14.3" r="1.7" fill="#d9d2bf"/><circle cx="19.5" cy="14.3" r="1.7" fill="#d9d2bf"/></svg>`
const bicycle = `<svg viewBox="0 0 26 16.5" width="66"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="#d9d2bf" stroke-width="1.4"><circle cx="6.5" cy="11" r="4.6"/><circle cx="19.5" cy="11" r="4.6"/></g><path d="M6.5 11 L10 4.4 L17.6 4.4 L12.6 11 Z M12.6 11 L9.2 2.6 M19.5 11 L17 1.8" stroke="#a661cf" stroke-width="1.6"/><path d="M7.4 2.3 H11 M17 1.8 H20" stroke="#d9d2bf" stroke-width="1.6"/></g></svg>`

const board = await photographBoard()
const card = await browser.newPage({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 1
})
await card.setContent(
    `<style>
        @font-face { font-family: Righteous; font-display: block;
            src: url(data:font/woff2;base64,${RIGHTEOUS}) format('woff2') }
        body { margin: 0; width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; position: relative;
            background: radial-gradient(ellipse at 50% 45%, rgb(0 0 0 / 0) 45%, rgb(0 0 0 / .4) 100%),
                url(data:image/webp;base64,${MAP}) 50% 50% / cover }
        .board { position: absolute; width: ${BOARD.width}px; left: ${BOARD.middle - BOARD.width / 2}px; top: ${BOARD.top}px }
        .blind { position: absolute; top: 16px; left: 50%; transform: translateX(-50%); display: flex;
            align-items: center; gap: 26px; padding: 9px 26px 10px; border-radius: 10px; white-space: nowrap;
            background: linear-gradient(#2b2d31, #17181b 30%, #202226 75%, #101113);
            box-shadow: 0 0 0 4px #c9a55a, 0 0 0 6px #6d5426, 0 9px 22px rgb(0 0 0 / .55) }
        .blind svg { flex-shrink: 0 }
        h1 { margin: 0; font: 400 62px/1 'Righteous'; letter-spacing: .015em; color: #f8e7b0;
            text-shadow: 0 0 14px rgb(248 214 120 / .35), 0 2px 0 rgb(0 0 0 / .6) }
    </style>
    <img class="board" src="data:image/png;base64,${board}">
    <div class="blind">${streetcar}<h1>Streetcar Suburb</h1>${bicycle}</div>`,
    { waitUntil: 'networkidle' }
)
await card.evaluate(async () => {
    await document.fonts.load("62px 'Righteous'")
    await document.fonts.ready
    if (!document.fonts.check("62px 'Righteous'")) throw Error('Righteous did not load')
})
const png = (await card.screenshot()).toString('base64')
const webp = await card.evaluate(
    async ({ png, quality }) => {
        const image = new Image()
        image.src = `data:image/png;base64,${png}`
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = image.width
        canvas.height = image.height
        canvas.getContext('2d').drawImage(image, 0, 0)
        return canvas.toDataURL('image/webp', quality).split(',')[1]
    },
    { png, quality: QUALITY }
)
await browser.close()
writeFileSync(COVER, Buffer.from(webp, 'base64'))
console.log(`${COVER} ${WIDTH}x${HEIGHT}`)
