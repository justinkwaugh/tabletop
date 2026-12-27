// Draws a picture of every map for the forms and pages that offer it: each designers' map, and an
// example of each random one. Build the logic package first, and run it after changing a map or how
// the ground is drawn, then list the pictures:
//   node scripts/draw-maps.mjs [map …] && node scripts/list-art.mjs
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import sharp from 'sharp'
import { createServer } from 'vite'
import { RANDOM_MAPS, SCENARIOS } from '@tabletop/roads-and-boats'
import { EXAMPLE_PLAYERS } from '../src/lib/images/examplePlayers.ts'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const OUT = `${ROOT}src/lib/images/maps/`
const LONGEST = 640
const PAGES = 6

const maps = [
    ...Object.keys(RANDOM_MAPS).map((id) => ({ id, players: EXAMPLE_PLAYERS })),
    ...SCENARIOS
]
const only = process.argv.slice(2)
const waiting = maps.filter(({ id }) => only.length === 0 || only.includes(id))

mkdirSync(OUT, { recursive: true })
const server = await createServer({ root: ROOT, server: { port: 0, host: 'localhost' } })
await server.listen()
const browser = await chromium.launch()

async function draw() {
    const page = await browser.newPage({ viewport: { width: LONGEST, height: LONGEST } })
    await page.goto(server.resolvedUrls.local[0])
    for (let map = waiting.shift(); map; map = waiting.shift()) {
        await page.evaluate(
            async ([id, players, longest]) => {
                const { showMap } = await import('/src/testing/mapPicture.ts')
                await showMap(id, players, longest)
            },
            [map.id, map.players, LONGEST]
        )
        const drawn = await page.locator('svg').screenshot({ omitBackground: true })
        await sharp(drawn)
            .webp({ quality: 60, alphaQuality: 60, effort: 6 })
            .toFile(`${OUT}${map.id}.webp`)
    }
}

await Promise.all(Array.from({ length: PAGES }, draw))
await browser.close()
await server.close()
