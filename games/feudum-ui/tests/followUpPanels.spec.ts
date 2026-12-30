import type { Page } from '@playwright/test'
import { expect, test } from './errorWatch.js'
import { settled, shot } from './helpers.js'
import { panel, primary } from './locators.js'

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

async function openTable(page: Page, call: string) {
    await page.goto('/')
    await page.addScriptTag({
        type: 'module',
        content: `import * as tables from '/src/lib/testing/followUpTablePage.ts'
            await tables.${call}
            document.body.dataset.benchTable = ''`
    })
    await page.waitForSelector('body[data-bench-table]', { timeout: 45_000 })
    await settled(page)
    await page.evaluate(() => document.fonts.ready)
}

const waiting = (page: Page) => page.locator('[data-header-waiting]')

/** Scaled art rasters a few pixels differently between loads, so the markup stands for the page. */
async function worldOf(page: Page, call: string) {
    await openTable(page, call)
    return {
        markup: await page.locator('div[data-game-ui]').innerHTML(),
        panel: await panel(page).screenshot({ animations: 'disabled' })
    }
}

for (const [name, opener] of [
    ['S34 the ask to defend', 'openDefendTable'],
    ['S38 the ask to starve', 'openStarveTable']
] as const) {
    for (const role of ['attacker', 'third'] as const) {
        test(`${name}: the ${role}'s page is the same with Defend held and not held`, async ({
            page
        }) => {
            const held = await worldOf(page, `${opener}(true, '${role}')`)
            const not = await worldOf(page, `${opener}(false, '${role}')`)
            expect(not.markup).toBe(held.markup)
            expect(not.panel.equals(held.panel)).toBe(true)
            await shot(page, `${opener}-${role}`)
        })
    }
}

/** R-3.14.1, R-3.14.2 */
const answerChip = (page: Page) =>
    page.locator('[data-board-surface] [data-answer] [data-answer-chip] [role="button"]')
const answerCross = (page: Page) =>
    page.locator('[data-board-surface] [data-answer] [data-decline] [role="button"]')
const litCard = (page: Page) =>
    page.locator('[data-hand-mode="answering"] [data-hand-card][data-picked] button.face')

test('S33 with Defend: no words in the tray; the Defend chip and cross on the board, the card lit', async ({
    page
}) => {
    await openTable(page, `openDefendTable(true, 'asked')`)
    await expect(panel(page).locator('[data-flow-line]')).toHaveCount(0)
    await expect(primary(page)).toHaveCount(0)
    await expect(panel(page).locator('[data-combat-tally]')).toHaveCount(0)
    await expect(answerChip(page)).toHaveAccessibleName('Flip Defend')
    await expect(answerCross(page)).toHaveAccessibleName('Let it stand')
    await expect(litCard(page)).toHaveCount(1)
    await shot(page, 'S33-asked-held')
})

test('S34 without Defend: the cross alone, and no card lit', async ({ page }) => {
    await openTable(page, `openDefendTable(false, 'asked')`)
    await expect(panel(page).locator('[data-flow-line]')).toHaveCount(0)
    await expect(primary(page)).toHaveCount(0)
    await expect(answerChip(page)).toHaveCount(0)
    await expect(answerCross(page)).toHaveAccessibleName('Let it stand')
    await expect(litCard(page)).toHaveCount(0)
    await shot(page, 'S34-asked-not-held')
})

test('S38 the asked seat: no words in the tray; the Royal Immunity chip and cross with Defend, the cross alone without', async ({
    page
}) => {
    await openTable(page, `openStarveTable(true, 'asked')`)
    await expect(panel(page).locator('[data-flow-line]')).toHaveCount(0)
    await expect(primary(page)).toHaveCount(0)
    await expect(answerChip(page)).toHaveAccessibleName('Royal Immunity')
    await expect(answerCross(page)).toHaveAccessibleName('Let it go')
    await expect(litCard(page)).toHaveCount(1)
    await shot(page, 'S38-asked-held')
    await openTable(page, `openStarveTable(false, 'asked')`)
    await expect(panel(page).locator('[data-flow-line]')).toHaveCount(0)
    await expect(panel(page).locator('[data-note-line]')).toHaveCount(0)
    await expect(primary(page)).toHaveCount(0)
    await expect(answerChip(page)).toHaveCount(0)
    await expect(answerCross(page)).toHaveAccessibleName('Let it go')
    await expect(litCard(page)).toHaveCount(0)
    await shot(page, 'S38-asked-not-held')
})

test('R-4.8.2 the commit: the saltpeter chip by the attacker raises the tally; the third seat reads the fight', async ({
    page
}) => {
    await openTable(page, `openCommitTable('attacker')`)
    const board = page.locator('[data-board-surface]')
    const saltpeter = board.locator('[data-commit-chip="Add saltpeter"]')
    await expect(saltpeter.locator('[data-chip-bonus="1"]')).toHaveCount(1)
    await expect(panel(page).locator('[data-rows="saltpeter"]')).toHaveCount(0)
    await expect(panel(page).locator('[data-combat-tally]')).toHaveCount(0)
    await expect(primary(page).filter({ hasText: 'Attack' })).toHaveCount(0)
    const attack = board.locator('[data-fight-tally] [data-tally-total="attack"]')
    const before = Number(await attack.textContent())
    await saltpeter.locator('[role="button"]').click()
    await expect(attack).toHaveText(String(before + 1))
    await shot(page, 'commit-attacker')
    await openTable(page, `openCommitTable('third')`)
    await expect(waiting(page)).toHaveText(/^Waiting on\s+Player \d$/)
    await expect(board.locator('[data-fight-tally]')).toHaveCount(1)
    await expect(board.locator('[data-fight-send]')).toHaveCount(0)
    await expect(panel(page).locator('[data-combat-tally]')).toHaveCount(0)
    await shot(page, 'commit-third')
})

test('S50 the plate stages a tile, the hand its writs; a card pick holds the plate; S51 no seal during play', async ({
    page
}) => {
    await openTable(page, 'openAtWillTable()')
    await expect(panel(page).locator('[data-rows="at-will"]')).toHaveCount(0)
    const tiles = page.locator('[data-own-plate] button[data-plate-cell^="tile:"]')
    await expect(tiles).toHaveCount(2)
    await expect(page.locator('[data-bottom-hand] [data-mat-writ]')).toHaveCount(2)
    await page.locator('[data-mat-writ="writ.mandate.5"] button.face').click()
    // R-4.4-H1 Its other half is short of a good, which either tile can bring.
    await expect(page.locator('[data-raised-writ] [data-mat-half]')).toHaveCount(2)
    await expect(page.locator('[data-raised-writ] [data-cost-short]')).toHaveCount(1)
    await expect(page.locator('[data-own-plate] button[data-tile-pays]')).toHaveCount(2)
    await expect(page.locator('[data-raised-writ]')).not.toContainText('Seal')
    await shot(page, 'S50-writs')
    await page.locator('[data-mat-writ="writ.mandate.5"] button.face').click()
    await expect(page.locator('[data-tile-pays]')).toHaveCount(0)
    // R-4.3
    const tile = tiles.first()
    await expect(tile).toHaveAccessibleName(/^Spend [A-Z][a-z]+ I{1,3}V?$/)
    await tile.click()
    await expect(tile).toHaveAttribute('aria-pressed', 'true')
    const food = page.locator('[data-own-plate] [data-plate-good="food"]')
    await expect(food).toHaveAccessibleName(/^food \d+$/)
    await shot(page, 'tiles')
    await tile.click()
    await expect(food).toHaveCount(0)
    await page.locator('[data-hand-mode="playing"] [data-hand-card] button.face').first().click()
    await expect(page.locator('[data-own-plate] button[data-plate-cell]')).toHaveCount(0)
})

test('S52 the writ limit: each writ once, in the hand’s place, with its discard', async ({
    page
}) => {
    await openTable(page, 'openWritLimitTable()')
    await expect(page.locator('[data-spoken-line]')).toHaveText('Discard 1')
    await expect(page.locator('[data-mat-writ]')).toHaveCount(4)
    await expect(page.locator('[data-writ-tabs] [data-discard-tab]')).toHaveCount(4)
    await expect(panel(page).locator('button')).toHaveCount(0)
    await shot(page, 'S52-writ-limit')
})

const feeds = (page: Page, feed: string) => page.locator(`[data-feed="${feed}"]:enabled`)
const chips = (page: Page) => waiting(page).locator('[data-waiting-seat]')

test('S53 nourish: a tab at each hungry pawn, no words in the tray; the band names who feeds', async ({
    page
}) => {
    await openTable(page, `openNourishTable('seat')`)
    await expect(page.locator('[data-feed-pawn]')).toHaveCount(3)
    await expect(feeds(page, 'food')).toHaveCount(3)
    await expect(panel(page).locator('[data-order-row], [data-primary]')).toHaveCount(0)
    await expect(page.locator('[data-table-header]')).toContainText('Your turn')
    await shot(page, 'S53-nourish')
    await openTable(page, `openNourishTable('other')`)
    await expect(page.locator('[data-feed-pawn]')).toHaveCount(0)
    await expect(panel(page).locator('[data-order-row]')).toHaveCount(0)
    await expect(page.locator('[data-table-header]')).not.toContainText('Feeding')
    await expect(chips(page)).toHaveCount(1)
    await shot(page, 'S53-nourish-waiting')
})

for (const [width, viewport] of [
    ['desk', { width: 1440, height: 900 }],
    ['phone', { width: 390, height: 844 }]
] as const) {
    test(`S53 R-4.10-H4 nourish at once, ${width}: a hotseat serves each seat deciding, and a watcher’s band names them`, async ({
        page
    }) => {
        await page.setViewportSize(viewport)
        await openTable(page, `openNourishTogetherTable('hotseat')`)
        const lit = page.locator('[data-pick^="pawn:"][data-pick-role="lit"]')
        await expect(lit).toHaveCount(3)
        const first = await lit.first().getAttribute('data-pick')
        await shot(page, `S53-nourish-together-first-${width}`)

        for (const feed of ['food', 'wine', 'unfed']) {
            await feeds(page, feed).first().click()
            await settled(page)
        }

        await expect(lit).toHaveCount(3)
        await expect(lit.first()).not.toHaveAttribute('data-pick', first ?? '')
        await expect(page.locator('[data-feed-answer]')).toHaveCount(0)
        await shot(page, `S53-nourish-together-second-${width}`)

        await openTable(page, `openNourishTogetherTable('watcher')`)
        await expect(page.locator('[data-table-header]')).not.toContainText('Feeding')
        await expect(chips(page)).toHaveCount(2)
        await shot(page, `S53-nourish-together-waiting-${width}`)
    })
}

test('S55 landscapes: a chip by each and no list; the band names who still collects', async ({
    page
}) => {
    await openTable(page, `openLandscapesTable('seat')`)
    await expect(page.locator('[data-collect-space]')).toHaveCount(2)
    await expect(panel(page).locator('[data-order-row]')).toHaveCount(0)
    await expect(primary(page)).toHaveCount(0)
    await shot(page, 'S55-landscapes')
    await openTable(page, `openLandscapesTable('other')`)
    await expect(page.locator('[data-collect-space]')).toHaveCount(0)
    await expect(waiting(page)).toHaveText(/^Waiting on\s+Player \d$/)
    await shot(page, 'S55-landscapes-waiting')
})

test('S56 the end table stands in the hand’s place, and the panel is empty', async ({ page }) => {
    await openTable(page, 'openGameEndTable()')
    const end = page.locator('[data-end-table]')
    await expect(end).toBeVisible()
    await expect(end.locator('[data-end-row]')).toHaveCount(3)
    await expect(end.locator('[data-end-total] [data-end-shown]').first()).toHaveText(/^\d+$/)
    await expect(end.locator('[data-score-leader]').first()).toBeVisible()
    await expect(primary(page)).toHaveCount(0)
    await shot(page, 'S56-game-end')
})
