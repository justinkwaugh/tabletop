/**
 * Renders the catalog cover, src/lib/images/zark-city-cover.webp: Looney Labs' Zark City badge,
 * its ring on a ground of the badge's own navy, the title under it in the badge's gold over its
 * orange, the gold hanging in points as the badge's crown does.
 *
 * The badge is drawn here to the measures of the publisher's, in the colours its rules print it
 * in (src/lib/model/badgeInks.ts). The font is Alegreya Bold (SIL Open Font License,
 * cover-art/Alegreya-OFL.txt).
 *
 * Prerequisites: Playwright's Chromium is installed (pnpm exec playwright install chromium).
 *
 *     node games/zark-city-ui/scripts/render-cover.mjs [--out <file>]
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const packageRoot = new URL('..', import.meta.url)
const font = readFileSync(new URL('scripts/cover-art/Alegreya-Bold.woff2', packageRoot))

const { values } = parseArgs({ options: { out: { type: 'string' } } })
const coverFile =
    values.out ?? fileURLToPath(new URL('src/lib/images/zark-city-cover.webp', packageRoot))

const Size = 680
const WebpQuality = 0.9

const Night = { glow: '#26376b', sky: '#21305d', deep: '#1b234a' }
const Dawn = { ring: '#f5791b', light: '#f9cb0c', glow: '#f4ac10' }
const Sand = { pale: '#efe8d5', ring: '#e1d3b6', shade: '#d6c39d' }

// The badge about its middle, where the crown's middle point meets the pyramid's tip: the ring's
// edges, and the crown's three points.
const Outer = 546
const Inner = 409.5
// What lies inside the ring runs on under it to here, so no seam shows at its edge.
const Under = 425
const CrownPoints = 'L135,-75L82,-205L0,0L-82,-205L-135,-75Z'

// A point on a circle, `degrees` clockwise from straight up.
function on(radius, degrees) {
    const angle = (degrees * Math.PI) / 180
    return `${(radius * Math.sin(angle)).toFixed(2)},${(-radius * Math.cos(angle)).toFixed(2)}`
}

// The ground inside the ring, `degrees` either side of straight down.
function ground(degrees) {
    const [from, to] = [180 - degrees, 180 + degrees]
    return `M0,0L${on(Under, from)}A${Under},${Under} 0 0 1 ${on(Under, to)}Z`
}

// The ring, `degrees`, up to 90, either side of `middle`.
function ring(middle, degrees) {
    const [from, to] = [middle - degrees, middle + degrees]
    return (
        `M${on(Outer, from)}A${Outer},${Outer} 0 0 1 ${on(Outer, to)}` +
        `L${on(Inner, to)}A${Inner},${Inner} 0 0 0 ${on(Inner, from)}Z`
    )
}

const badge = [
    [ground(69), Night.deep],
    [ground(45), Sand.shade],
    [ground(22), Sand.pale],
    [`M-245,-347.3A${Under},${Under} 0 0 1 245,-347.3${CrownPoints}`, Dawn.light],
    [`M-193,-217A290,290 0 0 1 193,-217${CrownPoints}`, Dawn.glow],
    [ring(180, 90), Sand.pale],
    [ring(180, 45), Sand.ring],
    [ring(0, 90), Dawn.ring]
]
    .map(([d, fill]) => `<path d="${d}" fill="${fill}"></path>`)
    .join('')

// The gold above the zigzag across the title's middle, as a clip of the title.
const Points = 9
const zigzag = Array.from({ length: 2 * Points + 1 }, (_, index) => {
    const across = 100 - (50 * index) / Points
    return `${across.toFixed(2)}% ${index % 2 ? 64 : 40}%`
})
const Crown = `polygon(0 0, 100% 0, ${zigzag.join(', ')})`

// The title's box is trimmed to its capitals, so the cut at its middle is theirs; the padding
// leaves room for the round letters' overshoot, evenly, so the middle stays put.
const html = `<!doctype html>
<html><head><style>
    @font-face { font-family: 'Cover Alegreya'; font-weight: 700;
        src: url(data:font/woff2;base64,${font.toString('base64')}); }
    html, body { margin: 0; }
    body {
        width: ${Size}px; height: ${Size}px; overflow: hidden;
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        gap: 22px;
        background: radial-gradient(circle at 50% 42%,
            ${Night.glow} 0%, ${Night.sky} 45%, ${Night.deep} 100%);
    }
    .cut { position: relative; }
    .title {
        padding: 8px 0; white-space: nowrap;
        font-family: 'Cover Alegreya'; font-weight: 700; font-size: 80px; line-height: 1;
        text-box: trim-both cap alphabetic;
        letter-spacing: 0.08em; margin-right: -0.08em;
        color: ${Dawn.ring};
    }
    .title.gold { position: absolute; inset: 0; color: ${Dawn.light}; clip-path: ${Crown}; }
</style></head><body>
    <svg width="520" height="520" viewBox="${-Outer} ${-Outer} ${2 * Outer} ${2 * Outer}">${badge}</svg>
    <div class="cut">
        <div class="title">ZARK CITY</div>
        <div class="title gold" aria-hidden="true">ZARK CITY</div>
    </div>
</body></html>`

const browser = await chromium.launch()
try {
    const tab = await browser.newPage({ viewport: { width: Size, height: Size } })
    await tab.setContent(html)
    await tab.evaluate(() => document.fonts.ready)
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
