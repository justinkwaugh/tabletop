import { assertExists, type BoundingBox, type Point } from '@tabletop/common'
import { existsSync } from 'node:fs'
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './errorWatch.js'
import { GuildById, GuildIds, MarketSpaces } from '@tabletop/feudum'
import {
    boxOf,
    createGame,
    openBenchTable,
    openFeast,
    openOnGrown,
    pickGuildOnBoard,
    playFromHand,
    playToHands,
    settled
} from './helpers.js'
import { boardsPrinted, NoPrint } from './printedBoards.js'

/** With no printed files the drawn board is proved by the other specs, and these skip. */

const panelImage = (scope: Locator, guild: string) =>
    scope.locator(
        `svg[aria-label="${GuildById[guild as keyof typeof GuildById].name} guild panel"]`
    )

function expectSameBox(a: BoundingBox, b: BoundingBox, slack = 1) {
    expect(Math.abs(a.x - b.x)).toBeLessThanOrEqual(slack)
    expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(slack)
    expect(Math.abs(a.width - b.width)).toBeLessThanOrEqual(slack)
    expect(Math.abs(a.height - b.height)).toBeLessThanOrEqual(slack)
}

function centre({ x, y, width, height }: BoundingBox) {
    return { x: x + width / 2, y: y + height / 2 }
}

function inside(point: Point, { x, y, width, height }: BoundingBox) {
    return point.x >= x && point.x <= x + width && point.y >= y && point.y <= y + height
}

async function openFunction(page: Page, scene: string, guild: string, fn: RegExp) {
    await openBenchTable(page, scene)
    await playFromHand(page, /^Guild/)
    await pickGuildOnBoard(page, guild)
    await openOnGrown(page, fn)
}

test('R-3.1 each printed card fills its face, its art inside the drawn print, and at standard size carries no name plate over it', async ({
    page
}) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await createGame(page)
    await playToHands(page)
    await settled(page)
    // Each card is turned, so a face is measured in its own drawing's units, which its turn does
    // not change.
    const cards = page.locator('[data-bottom-hand] [data-hand-card]')
    await expect(cards).toHaveCount(11)
    const prints = cards.locator('svg[role="img"] > g[data-print]')
    test.skip(
        (await prints.count()) === 0,
        'no card art in the folder, or a seat colour the print lacks'
    )
    for (let index = 0; index < 11; index++) {
        const card = cards.nth(index)
        const face = card.locator('svg[role="img"]').first()
        const drawn = await face.evaluate((svg) => {
            if (!(svg instanceof SVGSVGElement)) {
                throw new Error('a card face is an svg')
            }
            const local = (element: Element) => {
                if (!(element instanceof SVGGraphicsElement)) {
                    throw new Error('a drawn part is an svg graphic')
                }
                const box = element.getBBox()
                const [face, part] = [svg.getScreenCTM(), element.getScreenCTM()]
                if (!face || !part) {
                    throw new Error('a drawn card is laid out')
                }
                const toFace = face.inverse().multiply(part)
                const corner = (x: number, y: number) => new DOMPoint(x, y).matrixTransform(toFace)
                const one = corner(box.x, box.y)
                const two = corner(box.x + box.width, box.y + box.height)
                return { x: one.x, y: one.y, width: two.x - one.x, height: two.y - one.y }
            }
            const band = svg.querySelector('[data-print-band]')
            const art = svg.querySelector('g[data-print] > image')
            if (!band || !art) {
                throw new Error('a printed face draws its band and art')
            }
            return {
                view: { width: svg.viewBox.baseVal.width, height: svg.viewBox.baseVal.height },
                width: svg.width.baseVal.value,
                band: local(band),
                art: local(art)
            }
        })
        const { view, band, art } = drawn
        // 580 x 938 is the print's proportion.
        expect(Math.abs(band.height - view.height)).toBeLessThanOrEqual(1)
        expect(Math.abs(band.width - (view.height * 580) / 938)).toBeLessThanOrEqual(1)
        expect(Math.abs(band.x + band.width / 2 - view.width / 2)).toBeLessThanOrEqual(1)
        expect(art.x).toBeGreaterThanOrEqual(band.x - 1)
        expect(art.x + art.width).toBeLessThanOrEqual(band.x + band.width + 1)
        expect(drawn.width, `card ${index + 1}`).toBeGreaterThanOrEqual(60)
        await expect(face.locator('> rect'), `card ${index + 1}`).toHaveCount(0)
        const kind = await card.getAttribute('data-hand-card')
        assertExists(kind, 'A hand card carries its kind')
        await expect(face).toHaveAccessibleName(new RegExp(`'s ${kind}.* card$`, 'i'))
    }
})

test('S71 markers and discs are drawn shapes; a reeve’s print stands centred on its disc', async ({
    page
}) => {
    await openBenchTable(page, 'merchantPush')
    const within = (inner: string) => page.locator(`[data-board-surface] ${inner}`)
    const reeves = within('[role="img"][aria-label$="reeve"] image[href*="piece.reeve"]')
    const seen = { marker: 0, disc: 0, reeve: 0 }
    const check = async () => {
        await expect(within('image[href*="piece.marker"], image[href*="piece.disc"]')).toHaveCount(
            0
        )
        seen.marker += await within(
            '[role="img"][aria-label*="influence marker"] [data-piece-face]'
        ).count()
        seen.disc += await within('svg[aria-label$="player disc"] > circle').count()
        for (let index = 0; index < (await reeves.count()); index++) {
            const image = reeves.nth(index)
            const token = image.locator('xpath=..').locator('[data-piece-face]')
            const at = centre(await boxOf(image))
            const middle = centre(await boxOf(token))
            expect(Math.abs(at.x - middle.x)).toBeLessThanOrEqual(1)
            expect(Math.abs(at.y - middle.y)).toBeLessThanOrEqual(1)
            await expect(image.locator('xpath=ancestor::*[@role="img"][1]')).toHaveAttribute(
                'aria-label',
                /^.+'s reeve$/
            )
            seen.reeve++
        }
    }
    await check()
    expect(seen.marker).toBeGreaterThan(0)
    expect(seen.disc).toBeGreaterThan(0)
    const supplied = await page.locator('[data-board-surface] image[href*="board.map"]').count()
    expect(seen.reeve > 0).toBe(supplied > 0)
})

test('R-1.3 each printed panel fills its guild board on the table; the table draws no ring print', async ({
    page
}) => {
    await openBenchTable(page, 'guildPick')
    test.skip(!boardsPrinted(), NoPrint)
    const surface = page.locator('[data-board-surface]')
    for (const guild of GuildIds) {
        const frame = panelImage(surface, guild)
        await expect(frame.locator('> image')).toBeVisible()
        expectSameBox(await boxOf(frame.locator('> image')), await boxOf(frame))
    }
    const ring = surface.locator('svg[aria-label="The board\'s edge"]')
    await expect(ring.locator('image')).toHaveCount(0)
})

test('R-1.3 on a phone the table draws no ring and loads no ring print', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await openBenchTable(page, 'guildPick')
    const surface = page.locator('[data-board-surface]')
    await expect(surface.locator('[data-ring-piece]')).toHaveCount(0)
    await expect(surface.locator('svg[aria-label="The board\'s edge"] image')).toHaveCount(0)
})

test('R-4.6.2 on the printed market grown for a trade, each lit good stands on its own space', async ({
    page
}) => {
    await openFunction(page, 'merchantTrade', 'merchant', /^\s*Trade/)
    test.skip(!boardsPrinted(), NoPrint)
    const area = page.locator('[data-guild-grown="merchant"]')
    const panel = await boxOf(panelImage(area, 'merchant').locator('> image'))
    let seen = 0
    for (const { id } of MarketSpaces) {
        const spot = area.locator(`[data-trade-piece="good:${id}"]`)
        if ((await spot.count()) === 0) {
            continue
        }
        const ring = await boxOf(spot)
        expect(inside(centre(ring), panel)).toBe(true)
        const piece = area.locator(`[data-world="good:${id}"]`)
        expect(inside(centre(await boxOf(piece.first())), ring), id).toBe(true)
        seen++
    }
    expect(seen).toBeGreaterThan(0)
})

test('R-4.6.3 on the printed Knight panel, each row’s markers stand in its press', async ({
    page
}) => {
    await openFeast(page, 'feastKnightPush', 'knight')
    test.skip(!boardsPrinted(), NoPrint)
    const area = page.locator('[data-guild-grown="knight"]')
    const panel = await boxOf(panelImage(area, 'knight').locator('> image'))
    const rows = area.locator('[data-pair-piece^="row:"]')
    const presses: BoundingBox[] = []
    for (let index = 0; index < (await rows.count()); index++) {
        const press = await boxOf(rows.nth(index))
        expect(inside(centre(press), panel)).toBe(true)
        presses.push(press)
    }
    expect(presses.length).toBeGreaterThan(0)
    const markers = area.locator('[data-world^="knight:"]')
    for (let index = 0; index < (await markers.count()); index++) {
        const at = centre(await boxOf(markers.nth(index)))
        expect(presses.some((press) => inside(at, press))).toBe(true)
    }
})

test('R-4.6.3 on the printed rosary of the grown Monk board, every bead lies on the panel', async ({
    page
}) => {
    await openFunction(page, 'monkTrade', 'monk', /^\s*Trade/)
    test.skip(!boardsPrinted(), NoPrint)
    const area = page.locator('[data-guild-grown="monk"]')
    const panel = await boxOf(panelImage(area, 'monk').locator('> image'))
    const beads = area.locator('[data-world^="bead:"]')
    expect(await beads.count()).toBeGreaterThan(0)
    for (let index = 0; index < (await beads.count()); index++) {
        expect(inside(centre(await boxOf(beads.nth(index))), panel)).toBe(true)
    }
})

test('R-1.3 the printed map carries no seam: no one-pixel yellow column stands out from its neighbours', async ({
    page
}) => {
    await openBenchTable(page, 'guildPick')
    const map = page.locator('[data-board-surface] svg[aria-label="The map"] > image')
    test.skip((await map.count()) === 0, 'no printed map in the folder')
    const href = await map.first().getAttribute('href')
    expect(href).toBeTruthy()
    const seams = await page.evaluate(async (url) => {
        const image = new Image()
        image.src = url
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = image.naturalWidth
        canvas.height = image.naturalHeight
        const context = canvas.getContext('2d', { willReadFrequently: true })
        if (!context) {
            throw new Error('no canvas')
        }
        context.drawImage(image, 0, 0)
        const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height)
        const found: number[] = []
        for (let x = 1; x < width - 1; x += 1) {
            let apart = 0
            for (let y = 0; y < height; y += 1) {
                const at = (dx: number, channel: number) => data[(y * width + x + dx) * 4 + channel]
                let differs = 0
                for (let channel = 0; channel < 3; channel += 1) {
                    differs += Math.abs(at(0, channel) - (at(-1, channel) + at(1, channel)) / 2)
                }
                const [r, g, b] = [at(0, 0), at(0, 1), at(0, 2)]
                if (differs > 40 && r > 150 && g > 150 && b < r - 30) {
                    apart += 1
                }
            }
            if (apart / height > 0.2) {
                found.push(x)
            }
        }
        return found
    }, href as string)
    expect(seams).toEqual([])
})

test('the catalog’s cover is the supplied box front where the folder holds it', async ({
    page
}) => {
    test.skip(
        !existsSync(new URL('../src/lib/art/supplied/cover.webp', import.meta.url)),
        'no supplied cover in the folder'
    )
    await page.goto('/')
    await page.addScriptTag({
        type: 'module',
        content: `import { UiDefinition } from '/src/lib/definitions/definition.ts'
            document.body.dataset.thumbnail = UiDefinition.info.thumbnailUrl`
    })
    await page.waitForSelector('body[data-thumbnail]')
    const thumbnail = await page.locator('body').getAttribute('data-thumbnail')
    expect(thumbnail).toContain('supplied/cover.webp')
    const served = await page.evaluate(async (url) => {
        const response = await fetch(url)
        return { ok: response.ok, type: response.headers.get('content-type') }
    }, thumbnail as string)
    expect(served).toEqual({ ok: true, type: 'image/webp' })
})
