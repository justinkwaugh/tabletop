/**
 * Renders the catalog cover, src/lib/images/zarcana-cover.webp: Looney Labs' Zarcana badge on
 * the table's green cloth, the title under it in the badge's gold over its flames' orange, cut
 * across the middle of its capitals by a bolt of lightning, as the badge's strikes.
 *
 * The badge, scripts/cover-art/emblem.webp, is the publisher's, rendered from the vector art in
 * the 5th edition's rules and trimmed to its ring. The font is Alegreya Bold (SIL Open Font
 * License, cover-art/Alegreya-OFL.txt).
 *
 * Prerequisites: Playwright's Chromium is installed (pnpm exec playwright install chromium).
 *
 *     node games/zarcana-ui/scripts/render-cover.mjs [--out <file>]
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const packageRoot = new URL('..', import.meta.url)
const art = (file) => readFileSync(new URL(`scripts/cover-art/${file}`, packageRoot))
const dataUrl = (file, type) => `data:${type};base64,${art(file).toString('base64')}`

const { values } = parseArgs({ options: { out: { type: 'string' } } })
const coverFile =
    values.out ?? fileURLToPath(new URL('src/lib/images/zarcana-cover.webp', packageRoot))

const Size = 680
const WebpQuality = 0.9

// The table's cloth (src/app.css), and the badge's gold and flame the title is cut in.
const Cloth = '#13261f'
const ClothGlow = '#1f3d31'
const Gold = '#fccc0b'
const Flame = '#f26a17'
// The lightning's zigzag across the title's middle: the gold above it, as a clip of the title.
const Bolt = 'polygon(0 0, 100% 0, 100% 46%, 78% 62%, 62% 40%, 44% 64%, 28% 42%, 12% 60%, 0 48%)'

// The title's box is trimmed to its capitals, so the cut at its middle is theirs; the padding
// leaves room for the round letters' overshoot, evenly, so the middle stays put.
const html = `<!doctype html>
<html><head><style>
    @font-face { font-family: 'Cover Alegreya'; font-weight: 700;
        src: url(${dataUrl('Alegreya-Bold.woff2', 'font/woff2')}); }
    html, body { margin: 0; }
    body {
        width: ${Size}px; height: ${Size}px; overflow: hidden;
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        gap: 22px;
        background: radial-gradient(circle at 50% 42%, ${ClothGlow} 0%, ${Cloth} 65%);
    }
    .emblem {
        display: block; width: 520px; height: 520px;
        filter: drop-shadow(0 10px 22px rgb(0 0 0 / 0.55));
    }
    .cut { position: relative; }
    .title {
        padding: 8px 0;
        font-family: 'Cover Alegreya'; font-weight: 700; font-size: 84px; line-height: 1;
        text-box: trim-both cap alphabetic;
        letter-spacing: 0.08em; margin-right: -0.08em;
        color: ${Flame};
    }
    .title.gold { position: absolute; inset: 0; color: ${Gold}; clip-path: ${Bolt}; }
</style></head><body>
    <img class="emblem" src="${dataUrl('emblem.webp', 'image/webp')}" alt="" />
    <div class="cut">
        <div class="title">ZARCANA</div>
        <div class="title gold" aria-hidden="true">ZARCANA</div>
    </div>
</body></html>`

const browser = await chromium.launch()
try {
    const tab = await browser.newPage({ viewport: { width: Size, height: Size } })
    await tab.setContent(html)
    await tab.evaluate(async () => {
        await document.fonts.ready
        await Promise.all([...document.images].map((image) => image.decode()))
    })
    const png = await tab.screenshot({ clip: { x: 0, y: 0, width: Size, height: Size } })
    const webp = await tab.evaluate(
        async ({ bytes, quality, size }) => {
            const image = await createImageBitmap(new Blob([new Uint8Array(bytes)]))
            const canvas = new OffscreenCanvas(size, size)
            canvas.getContext('2d').drawImage(image, 0, 0)
            const blob = await canvas.convertToBlob({ type: 'image/webp', quality })
            return [...new Uint8Array(await blob.arrayBuffer())]
        },
        { bytes: [...png], quality: WebpQuality, size: Size }
    )
    writeFileSync(coverFile, Uint8Array.from(webp))
    console.log(`Wrote ${coverFile} (${webp.length} bytes)`)
} finally {
    await browser.close()
}
