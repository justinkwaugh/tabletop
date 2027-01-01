import type { Locator, Page } from '@playwright/test'
import { expect, test } from './errorWatch.js'
import {
    boxOf,
    grown,
    openBenchTable,
    openOnGrown,
    pickGuildOnBoard,
    playFromHand,
    pressInView,
    settled,
    shot,
    turnOf,
    UprightTurn
} from './helpers.js'
import { panel, popup, undo } from './locators.js'

/** No short game reaches these boards. */

declare global {
    interface Window {
        feudumErrorEvents?: string[]
    }
}

const problems = new WeakMap<Page, string[]>()

test.beforeEach(({ page }) => {
    const seen: string[] = []
    problems.set(page, seen)
    page.on('pageerror', (error) => seen.push(error.message))
    page.on('console', (message) => {
        if (/Error (applying|handling)/.test(message.text())) {
            seen.push(message.text())
        }
    })
})

test.afterEach(({ page }) => {
    expect(problems.get(page)).toEqual([])
})

const boardGuild = (page: Page, guild: string) =>
    page.locator(`[data-board-surface] [data-pick="guild:${guild}"]`)

async function readGuildOf(page: Page, guild: string): Promise<Locator> {
    const lens = page.locator(`[data-guild-lens="${guild}"]`)
    await pressInView(
        page,
        (await lens.count()) > 0
            ? lens
            : page.locator(`[data-board-surface] [data-guild-board="${guild}"]`)
    )
    const read = page.locator(`[data-guild-read="${guild}"]`)
    await expect(read).toBeVisible()
    await grown(read)
    return read
}

async function pressGuildCard(page: Page) {
    await playFromHand(page, /^Guild/)
    await settled(page)
}

const popupRow = (page: Page, label: RegExp) =>
    popup(page).locator('button').filter({ hasText: label }).first()

async function openFunction(page: Page, scene: string, guild: string, fn: RegExp) {
    await openBenchTable(page, scene)
    await pressGuildCard(page)
    await pickGuildOnBoard(page, guild)
    await openOnGrown(page, fn)
}

const grownGuild = (page: Page, guild: string) => page.locator(`[data-guild-grown="${guild}"]`)

test('S40 R-3.16 guilds light, a used one doesn’t; the picked board grows; Undo shrinks it, then the card', async ({
    page
}) => {
    await openBenchTable(page, 'guildPick')
    await pressGuildCard(page)
    await expect(boardGuild(page, 'noble')).not.toHaveAttribute('data-pick-role', 'lit')
    await expect(boardGuild(page, 'merchant')).toHaveAttribute('data-pick-role', 'lit')
    await shot(page, 'guild-pick')
    await boardGuild(page, 'merchant').click()
    await settled(page)
    const grown = page.locator('[data-guild-grown="merchant"]')
    await expect(grown).toBeVisible()
    await expect(popup(page)).toHaveCount(0)
    await expect(grown.locator('[data-trade-medallion]')).toHaveCount(1)
    await expect(grown.locator('[data-trade-piece][data-trade-role="lit"]')).not.toHaveCount(0)
    await expect(grown.locator('[data-guild-open="pull"]')).toHaveCount(1)
    await expect(grown.locator('[data-guild-open="push"]')).toHaveCount(0)
    await shot(page, 'guild-grown')
    await undo(page).click()
    await settled(page)
    await expect(grown).toHaveCount(0)
    await expect(boardGuild(page, 'merchant')).toHaveAttribute('data-pick-role', 'lit')
    await undo(page).click()
    await expect(page.locator('[data-pick-role="lit"]')).toHaveCount(0)
})

test('S47 R-3.16.3 a Feast asks no mode: the boards and the meeting space lit in one pick', async ({
    page
}) => {
    await openBenchTable(page, 'feast')
    await pressGuildCard(page)
    await expect(panel(page).getByRole('button', { name: /^Feast/ })).toHaveCount(0)
    await expect(
        page.locator('[data-board-surface] [data-pick="space:space.desert.1"]')
    ).toHaveAttribute('data-pick-role', 'lit')
    await expect(boardGuild(page, 'merchant')).toHaveAttribute('data-pick-role', 'lit')
    await shot(page, 'feast-one-pick')
})
test('S48 R-4.4-H1, R-4.3-H3 a Migrate short of food, with two tiles: one pays, the other waits, and a press on it again asks both', async ({
    page
}) => {
    await openBenchTable(page, 'migrateShortTwoTiles')
    await playFromHand(page, /^Migrate/)
    await settled(page)
    const tiles = page.locator('button[data-tile-pays]')
    await expect(tiles).toHaveCount(0)
    await page
        .locator('[data-board-surface] [data-pick^="space:"][data-pick-role="lit"]')
        .first()
        .click()
    await settled(page)
    await expect(popupRow(page, /Monk/)).toHaveAttribute('aria-disabled', 'true')
    await expect(tiles).toHaveCount(2)
    // R-4.3
    await expect(tiles.first()).toHaveAccessibleName(/^[A-Z][a-z]+ I{1,3}V? tile pays 1 food$/)
    await tiles.first().click()
    await settled(page)
    await expect(tiles).toHaveCount(1)
    await expect(tiles).toHaveAttribute('data-tile-brings', 'food')
    await shot(page, 'migrate-cover')
    await tiles.click()
    await settled(page)
    await expect(tiles).toHaveCount(2)
})

test('S48 R-3.6, R-4.4-H1 a Migrate short of food, with no tile: no space lights, and nothing is said', async ({
    page
}) => {
    await openBenchTable(page, 'migrateNoTile')
    await playFromHand(page, /^Migrate/)
    await settled(page)
    await expect(
        page.locator('[data-board-surface] [data-pick^="space:"][data-pick-role="lit"]')
    ).toHaveCount(0)
    await expect(panel(page).locator('[data-flow-line]')).toHaveCount(0)
    await shot(page, 'migrate-no-tile')
    await page.reload()
    await openBenchTable(page, 'migrateNoPawn')
    await playFromHand(page, /^Migrate/)
    await settled(page)
    await shot(page, 'migrate-no-pawn')
    await expect(panel(page)).toContainText('needs 1 food')
})

test('S48 R-4.6.2 a price short of shillings is not drawn, and no cover', async ({ page }) => {
    await openBenchTable(page, 'shortOfShillings')
    await pressGuildCard(page)
    await pickGuildOnBoard(page, 'merchant')
    await expect(page.locator('[data-trade-medallion], [data-trade-piece]')).toHaveCount(0)
    await expect(page.locator('[data-action-panel]')).not.toContainText(/cover/i)
    await shot(page, 'short-of-shillings')
})

test('S48 R-3.4, R-4.3-H3 a Feast short of sulfur, with a tile: its one space is lit, the barrel ringed red, and its press asks the tile; no row and no refusal', async ({
    page
}) => {
    await openBenchTable(page, 'feastShort')
    await pressGuildCard(page)
    await settled(page)
    await expect(panel(page).getByRole('button', { name: /^Feast/ })).toHaveCount(0)
    await expect(panel(page).locator('[data-refusal], [data-reason]')).toHaveCount(0)
    await expect(
        page.locator('[data-board-surface] [data-pick^="space:"][data-pick-role="lit"]')
    ).toHaveCount(1)
    await expect(page.locator('[data-chip-of^="space:"] [data-chip-short="barrel"]')).toHaveCount(1)
    const paying = page.locator('button[data-tile-pays]')
    await expect(paying).toHaveCount(0)
    await shot(page, 'feast-short')
    await pressInView(
        page,
        page.locator('[data-board-surface] [data-pick^="space:"][data-pick-role="lit"]')
    )
    await settled(page)
    await expect(paying).toHaveCount(1)
    await expect(page.locator('[data-guild-pair]')).toHaveCount(0)
    await paying.click()
    await settled(page)
    await expect(page.locator('[data-chip-short="barrel"]')).toHaveCount(0)
    await expect(page.locator('[data-guild-pair]')).toHaveCount(2)
})

const FeastLit = '[data-pick^="space:"][data-pick-role="lit"], [data-feast-tab]'

test('S74 R-3.16.3 a trade open, the control row stands above it; a Feast short of sulfur has no row', async ({
    page
}) => {
    await openBenchTable(page, 'feastShortTrade')
    await pressGuildCard(page)
    await expect(page.locator(FeastLit)).toHaveCount(0)
    await pickGuildOnBoard(page, 'knight')
    await openOnGrown(page, /^\s*Trade/)
    await expect(page.locator(FeastLit)).toHaveCount(0)
    await expect(page.locator('[data-card-tray] [data-row^="Feast"]')).toHaveCount(0)
    await expect(page.locator('[data-card-tray] [data-rows="card"]')).toHaveCount(0)
    await expect(page.locator('[data-played-forfeit]')).toBeVisible()
    await expect(grownGuild(page, 'knight')).toBeVisible()
    await shot(page, 'feast-short-trade')
})

test('S70 R-4.6.3 full screen: the grown board and its Tame chips stand inside the dialog, and still send', async ({
    page
}) => {
    await openBenchTable(page, 'knightTrade')
    await page.getByRole('button', { name: 'Enter full screen' }).click()
    await settled(page)
    await pressGuildCard(page)
    await pickGuildOnBoard(page, 'knight')
    await openOnGrown(page, /^\s*Trade/)
    const modal = page.locator('dialog:modal')
    await expect(modal.locator('[data-guild-grown="knight"]')).toBeVisible()
    await modal.locator('[data-trade-piece="row:seat"]').click()
    await settled(page)
    await expect(modal.locator('[data-tame-chip]').first()).toBeVisible()
    await shot(page, 'full-screen-trade')
    await page.keyboard.press('Escape')
    await settled(page)
    await expect(modal).toHaveCount(0)
    await expect(grownGuild(page, 'knight')).toBeVisible()
    await page.locator('[data-played-done]').click()
    await settled(page)
    await expect(grownGuild(page, 'knight')).toHaveCount(0)
})

test('R-1.3 a read guild board stands its print upright: a west guild turned clockwise, an east one counter-clockwise', async ({
    page
}) => {
    await openBenchTable(page, 'guildPick')
    for (const [guild, turn] of Object.entries(UprightTurn)) {
        const read = await readGuildOf(page, guild)
        const turned = read.locator('[data-upright-turned]')
        await expect(turned).toBeVisible()
        expect(await turnOf(turned), guild).toBe(turn)
        await page.keyboard.press('Escape')
        await expect(read).toHaveCount(0)
    }
})

test('R-4.6.3 the board grown for a trade stands an east guild upright, its lit row inside it', async ({
    page
}) => {
    await openFunction(page, 'knightTrade', 'knight', /^\s*Trade/)
    const turned = grownGuild(page, 'knight').locator('[data-upright-turned]')
    expect(await turnOf(turned)).toBe(UprightTurn.knight)
    const area = await boxOf(grownGuild(page, 'knight'))
    const rings = grownGuild(page, 'knight').locator('[data-trade-piece]')
    expect(await rings.count()).toBeGreaterThan(0)
    for (let index = 0; index < (await rings.count()); index++) {
        const ring = await boxOf(rings.nth(index))
        expect(ring.x >= area.x - 1 && ring.y >= area.y - 1).toBe(true)
        expect(
            ring.x + ring.width <= area.x + area.width + 1 &&
                ring.y + ring.height <= area.y + area.height + 1
        ).toBe(true)
    }
})

test('R-4.6.2 the board grown for a trade stands a west guild upright', async ({ page }) => {
    await openFunction(page, 'merchantTrade', 'merchant', /^\s*Trade/)
    const turned = page.locator('[data-guild-grown="merchant"] [data-upright-turned]')
    expect(await turnOf(turned)).toBe(UprightTurn.merchant)
})

async function netTurn(element: Locator): Promise<number> {
    return element.evaluate((start) => {
        let radians = 0
        for (let node: Element | null = start; node; node = node.parentElement) {
            if (node instanceof SVGGraphicsElement) {
                const matrix = node.transform.baseVal.consolidate()?.matrix
                if (matrix) {
                    radians += Math.atan2(matrix.b, matrix.a)
                }
            } else {
                const style = getComputedStyle(node)
                if (style.transform && style.transform !== 'none') {
                    const matrix = new DOMMatrix(style.transform)
                    radians += Math.atan2(matrix.b, matrix.a)
                }
                if (style.rotate && style.rotate !== 'none') {
                    radians += (parseFloat(style.rotate) * Math.PI) / 180
                }
            }
        }
        return (Math.round((radians * 180) / Math.PI) + 720) % 360
    })
}

/** R-1.2.3 */
async function expectLevel(scope: Locator) {
    const pieces = scope.locator(
        '[data-world] :is(svg, g[role="img"]), [data-guild] text:not(svg[aria-label$="guild panel"] text, [data-print-stand-in])'
    )
    for (let index = 0; index < (await pieces.count()); index++) {
        const piece = pieces.nth(index)
        const name = await piece.evaluate(
            (node) => node.closest('[data-world]')?.getAttribute('data-world') ?? 'label'
        )
        expect(await netTurn(piece), name).toBe(0)
    }
}

test('R-4.7 on a turned grown board the reeve stands upright, the rank’s marker larger than it', async ({
    page
}) => {
    await openFunction(page, 'merchantPush', 'merchant', /^\s*Push/)
    const area = grownGuild(page, 'merchant')
    const reeve = area.locator('[data-world^="reeve:"] [role="img"]').first()
    const marker = area.locator('[data-world^="rank:"] [role="img"]').first()
    await expect(reeve).toHaveCount(1)
    expect((await boxOf(marker)).width).toBeGreaterThan((await boxOf(reeve)).width)
    // Once the board has grown, its turn and the reeve's own cancel.
    await expect.poll(() => netTurn(reeve)).toBe(0)
})

test('R-1.3 the read and the picked guild areas keep their pieces upright', async ({ page }) => {
    await openBenchTable(page, 'merchantPush')
    await expectLevel(await readGuildOf(page, 'merchant'))
    await page.keyboard.press('Escape')
    await openFunction(page, 'monkTrade', 'monk', /^\s*Trade/)
    await expectLevel(grownGuild(page, 'monk'))
})
