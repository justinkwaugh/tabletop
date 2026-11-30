import { before, after, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import postcss from 'postcss'
import tailwind from '@tailwindcss/postcss'
import { chromium } from '@playwright/test'

let browser
let css
before(async () => {
    const file = fileURLToPath(new URL('../src/app.css', import.meta.url))
    css = (await postcss([tailwind()]).process(await readFile(file, 'utf8'), { from: file })).css
    browser = await chromium.launch({ headless: true, args: ['--disable-gpu'] })
})
after(async () => {
    await browser?.close()
})

// Before frontend-components c502f4801 the game column took 90vw on a phone, so the table opened on
// the game with the side column scrolled off to the left. Sol, Estates, Kaivai and Fresh Fish ship
// no Tailwind of their own and still use that utility.
test('published phone table keeps the game column wide enough to scroll the side column away', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    const gameMinWidth = ['min-w', '[90vw]'].join('-')
    try {
        await page.setContent(`<style>${css}</style>
            <div id="scroller" class="w-full overflow-auto">
                <div class="p-2 w-full h-full flex flex-row justify-between items-start">
                    <div class="flex flex-col gap-2 shrink-0 grow-0 w-[320px] min-w-[320px] max-w-[90vw]">Arks</div>
                    <div id="game" class="ms-2 shrink grow ${gameMinWidth} flex flex-col overflow-auto">Board</div>
                </div>
            </div>`)
        const gameWidth = await page
            .locator('#game')
            .evaluate((element) => element.getBoundingClientRect().width)
        assert.equal(gameWidth, 390 * 0.9)
    } finally {
        await page.close()
    }
})

for (const width of [1280, 390]) {
    for (const banner of [0, 48]) {
        test(`published layout keeps the board visible at width ${width}, banner ${banner}`, async () => {
            const page = await browser.newPage({ viewport: { width, height: 900 } })
            // Assemble legacy utilities so Tailwind's test-file scan cannot accidentally supply them.
            const desktop = ['sm', 'h-[calc(100dvh-16px-var(--app-shell-height))]'].join(':')
            const mobile = ['max-sm', 'h-[calc(100dvh-16px-44px-var(--app-shell-height))]'].join(
                ':'
            )
            try {
                await page.setContent(`<style>${css}</style>
                    <div class="flex flex-col overflow-auto ${desktop} ${mobile}"
                        style="--app-shell-height:${60 + banner}px;width:100%">
                        <div style="height:180px;flex-shrink:0">Hut scoring</div>
                        <div id="board" style="flex:1;overflow:hidden">
                            <div style="position:relative;height:100%">
                                <svg style="position:absolute;width:100%;height:100%">
                                    <rect width="100%" height="100%" fill="blue"/>
                                </svg>
                            </div>
                        </div>
                    </div>`)
                const height = await page
                    .locator('#board')
                    .evaluate((element) => element.getBoundingClientRect().height)
                assert.equal(height, 900 - 16 - 60 - banner - 180 - (width < 640 ? 44 : 0))
            } finally {
                await page.close()
            }
        })
    }
}
