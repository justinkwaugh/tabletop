import type { Locator, Page } from '@playwright/test'
import { assertExists } from '@tabletop/common'
import { expect, test } from './errorWatch.js'
import {
    boxOf,
    createGame,
    declineAfterSteps,
    grown,
    playFromHand,
    playToCards,
    playToPawn,
    pressInView,
    scoreSpacesCovered,
    settled,
    shot,
    wholeLog,
    zoomToLowerLeft
} from './helpers.js'
import { panel, lit, bright, enlarged, popup, seatLayer, surface } from './locators.js'
import { openFixture } from './scenarioTable.js'

/** What the specs on the session cannot see. */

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

const guildBoard = (scope: Page | Locator, guild: string) =>
    scope.locator(`[data-board-surface] [data-guild-board="${guild}"]`)
const guildRead = (scope: Page | Locator, guild: string) =>
    scope.locator(`[data-guild-read="${guild}"]`)

test('the board fits the view’s height beside the panel, centred across', async ({ page }) => {
    await createGame(page)
    await settled(page)
    const row = await boxOf(page.locator('[data-board-row]'))
    const view = await boxOf(page.locator('[data-board-view]'))
    expect(view.x).toBeGreaterThanOrEqual(330)
    expect(view.x + view.width).toBeLessThanOrEqual(1280)
    expect(Math.abs(row.height - view.height)).toBeLessThanOrEqual(1)
    expect(Math.abs(row.x + row.width / 2 - (view.x + view.width / 2))).toBeLessThanOrEqual(1)
    const box = await boxOf(surface(page))
    // R-1.2
    expect(box.width / box.height).toBeCloseTo(2388 / 841, 1)
    const noPageScroll = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
    )
    expect(noPageScroll).toBe(true)
    await shot(page, 'fit-1280')
})

test('S59 a read guild and a stack’s fan; Escape closes one layer at a time', async ({ page }) => {
    await createGame(page)
    await playToCards(page)
    const before = await page.evaluate(() => JSON.stringify(window.feudumSession.gameState))

    await pressInView(page, guildBoard(page, 'monk'))
    await expect(guildRead(page, 'monk')).toBeVisible()
    await shot(page, 'read-monk')
    await page.keyboard.press('Escape')
    await expect(guildRead(page, 'monk')).toHaveCount(0)

    await page.locator('[data-open-stack]').first().click()
    await expect(enlarged(page)).toHaveAttribute('data-enlarged', 'stack')
    await settled(page)
    await shot(page, 'stack-fan')
    await page.keyboard.press('Escape')
    await expect(enlarged(page)).toHaveCount(0)

    expect(await page.evaluate(() => JSON.stringify(window.feudumSession.gameState))).toBe(before)
})

test('S59 a press on the piece read puts it back, as Enter on it and a press beside it do', async ({
    page
}) => {
    await openFixture(page, 'seats-five')
    const before = await page.evaluate(() => JSON.stringify(window.feudumSession.gameState))
    const layer = page.locator('[data-table-layer="enlarged"]')

    await page.locator('[data-seat-panel] [data-enlarge]').first().click()
    await expect(enlarged(page)).toBeVisible()
    await expect(layer.getByText(/Close/)).toHaveCount(0)
    await enlarged(page).click()
    await expect(enlarged(page)).toHaveCount(0)

    await page.locator('[data-seat-panel] [data-enlarge]').first().click()
    await enlarged(page).press('Enter')
    await expect(enlarged(page)).toHaveCount(0)

    await page.locator('[data-seat-panel] [data-enlarge]').first().click()
    await layer.locator('[data-backdrop]').click({ position: { x: 5, y: 5 } })
    await expect(enlarged(page)).toHaveCount(0)

    expect(await page.evaluate(() => JSON.stringify(window.feudumSession.gameState))).toBe(before)
})

for (const viewport of [
    { width: 1440, height: 900 },
    { width: 1440, height: 640 }
]) {
    test(`R-1.2.5 the board draws no score track, so the zoom row covers none, at ${viewport.width} x ${viewport.height}, at rest or zoomed to the corner`, async ({
        page
    }) => {
        await page.setViewportSize(viewport)
        await createGame(page)
        await playToCards(page)
        await settled(page)
        await expect(page.locator('[data-board-surface] [data-score-space]')).toHaveCount(0)
        await expect(page.getByRole('list', { name: 'Scores' })).toHaveCount(0)
        expect(await scoreSpacesCovered(page)).toEqual([])
        for (const [more, total] of [
            [1, 1],
            [2, 3],
            [3, 6]
        ]) {
            await zoomToLowerLeft(page, more)
            expect(await scoreSpacesCovered(page), `zoomed in ${total}`).toEqual([])
        }
        await shot(page, `zoom-row-${viewport.height}`)
    })
}

test('S59, S82 R-1.3 a press on a guild board reads it over the map, upright, with its state and its seats’ stars; a press puts it back', async ({
    page
}) => {
    await createGame(page)
    await playToCards(page)
    const before = await page.evaluate(() => JSON.stringify(window.feudumSession.gameState))
    // A guild where a starting pawn placed a rank, so its chip has a seat in it.
    const rank = await page
        .locator('[data-board-surface] [data-world^="rank:guild."]')
        .first()
        .getAttribute('data-world')
    const guild = rank?.split('.')[1] ?? 'none'
    const board = guildBoard(page, guild)
    await pressInView(page, board)
    const slot = await boxOf(board)
    const read = guildRead(page, guild)
    await expect(read).toBeVisible()
    await grown(read)
    const box = await boxOf(read)
    expect(box.height).toBeGreaterThan(box.width)
    const view = await boxOf(page.locator('[data-board-view]'))
    expect(box.height).toBeGreaterThan(slot.width)
    expect(Math.abs(box.height - (view.height - 52))).toBeLessThan(2)
    await expect(page.locator(`[data-guild-slot="${guild}"]`)).toBeVisible()
    await expect(read.locator(`[data-guild="${guild}"]`)).toBeVisible()
    await expect(page.locator('[data-guild-read-chip] [data-read-seat]')).not.toHaveCount(0)
    // R-4.6
    await expect(page.locator('[data-rules-note]')).toHaveCount(0)
    await expect(read).toHaveAccessibleDescription(/Trade \(anyone\)/)
    await shot(page, 'read-guild')
    await read.click()
    await expect(read).toHaveCount(0)
    await expect(page.locator('[data-guild-slot]')).toHaveCount(0)

    expect(await page.evaluate(() => JSON.stringify(window.feudumSession.gameState))).toBe(before)
})

test('a popup sits beside its anchor; the starting pawn’s moves to another lit space pressed; Undo removes it', async ({
    page
}) => {
    await createGame(page)
    await playToPawn(page)
    await settled(page)
    await shot(page, 'pawn-lit')
    expect(await lit(page).count()).toBeGreaterThan(1)

    const spaces = lit(page).locator('[role="button"]')
    await spaces.first().click()
    await expect(popup(page)).toBeVisible()
    await settled(page)
    await shot(page, 'popup')
    const anchorName = await popup(page).getAttribute('data-board-popup')
    assertExists(anchorName, 'The popup names its anchor')
    const anchor = await page.locator(`[data-pick="${anchorName}"]`).boundingBox()
    const box = await popup(page).boundingBox()
    if (!anchor || !box) {
        throw new Error('no box')
    }
    const beside =
        box.x >= anchor.x + anchor.width ||
        box.x + box.width <= anchor.x ||
        box.y >= anchor.y + anchor.height ||
        box.y + box.height <= anchor.y
    expect(beside).toBe(true)
    expect(Math.abs(box.y - anchor.y)).toBeLessThan(anchor.height + box.height)

    const next = spaces.nth(1)
    const nextName = await next.evaluate(
        (space) => space.closest('[data-pick]')?.getAttribute('data-pick') ?? ''
    )
    expect(nextName).not.toBe(anchorName)
    await next.click({ force: true })
    await expect(popup(page)).toHaveAttribute('data-board-popup', nextName)

    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(popup(page)).toHaveCount(0)
})

test('S60 hover on a mode brightens what its press would light, and only that', async ({
    page
}) => {
    await createGame(page)
    await playToCards(page)
    await expect(bright(page)).toHaveCount(0)
    const moveRow = page.locator(
        '[data-hand-mode="playing"] [data-hand-card] button.face[aria-label="Move"]'
    )
    await moveRow.hover()
    await expect.poll(() => bright(page).count()).toBeGreaterThan(0)
    const hovered = await bright(page).evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('data-pick'))
    )
    await shot(page, 'hover-move')
    await page.mouse.move(5, 5)
    await expect(bright(page)).toHaveCount(0)
    expect(await lit(page).count()).toBe(0)
    await moveRow.click()
    await settled(page)
    const shown = page.locator('[data-pick-role="lit"], [data-pick-role="picked"]')
    const lights = await shown.evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('data-pick'))
    )
    expect(hovered.toSorted()).toEqual(lights.toSorted())
    await shot(page, 'move-lit')
})

test('S61 History View of a turn with a Move offers no choices; enlarge and open seat work', async ({
    page
}) => {
    await createGame(page)
    await playToCards(page)
    await playFromHand(page, 'Move')
    await settled(page)
    await lit(page).first().locator('[role="button"]').click()
    await settled(page)
    await shot(page, 'move-step')
    await declineAfterSteps(page)
    await shot(page, 'move-sent')
    await expect(page.locator('button[aria-label="step backwards"]:visible')).toBeEnabled()

    await page.locator('button[aria-label="step backwards"]:visible').click()
    await expect(panel(page)).toHaveCount(0)
    await expect(page.locator('[data-history-description]')).toBeVisible()
    await expect(page.locator('[data-history-description] [data-action-line]')).toHaveAttribute(
        'data-action-line',
        /^(You|[\w ]+) moved /
    )
    await expect(lit(page)).toHaveCount(0)
    await settled(page)
    await shot(page, 'history')

    await page.locator('[data-seat-panel] [data-enlarge]').first().click()
    await expect(enlarged(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(enlarged(page)).toHaveCount(0)

    await page.locator('[data-open-seat-of]').first().click()
    await expect(seatLayer(page)).toBeVisible()
    await shot(page, 'history-open-seat')
    await page.keyboard.press('Escape')
    await expect(seatLayer(page)).toHaveCount(0)
})

test('R-X.1 the log has a line for each Action, spoken, with no raw name in it', async ({
    page
}) => {
    await createGame(page)
    await playToCards(page)
    await playFromHand(page, 'Move')
    await settled(page)
    await lit(page).first().locator('[role="button"]').click()
    await settled(page)
    await declineAfterSteps(page)

    await page.getByRole('tab', { name: 'History' }).click()
    // An Action with no row of its own is told by its entry's name.
    const log = (await wholeLog(page)).locator(
        '[data-action-line], [data-history-entry][role="group"]'
    )
    await shot(page, 'log')
    const lines = await log.evaluateAll((nodes) =>
        nodes.map((node) => {
            const line = node.getAttribute('data-action-line') ?? node.getAttribute('aria-label')
            if (line === null) {
                throw new Error('The locator matched an action line or a named entry')
            }
            return line
        })
    )
    const held = await page.evaluate(() => {
        const session = window.feudumSession
        return session.actions
            .filter(({ type }) => type !== 'StartRound' && type !== 'AdvanceTurn')
            .map((action) => session.actionName(action, session.historyLog.viewerId) ?? '')
    })

    expect(lines.toSorted()).toEqual(held.filter(Boolean).toSorted())
    expect(lines.some((line) => /^(You|[\w ]+) moved /.test(line))).toBe(true)
    expect(lines.some((line) => /^(You|[\w ]+) chose /.test(line))).toBe(true)
    for (const line of lines) {
        expect(line).not.toMatch(/undefined|\[object|\bspace\.|\bwrit\.|\btile\.|\bseal\.\d/)
    }
})

test('S70 smoke: full screen holds the panel in the toolbar and Escape leaves it last', async ({
    page
}) => {
    await createGame(page)
    await playToCards(page)
    await page
        .locator('button[aria-label*="full" i]:visible, button[title*="full" i]:visible')
        .first()
        .click()
    const modal = page.locator('dialog:modal')
    await expect(modal).toHaveCount(1)
    await expect(modal.locator('[data-action-panel]')).toBeVisible()
    await settled(page)
    await shot(page, 'full-screen')

    await pressInView(page, guildBoard(modal, 'monk'))
    await expect(guildRead(modal, 'monk')).toBeVisible()
    await shot(page, 'full-screen-read')
    await page.keyboard.press('Escape')
    await expect(guildRead(page, 'monk')).toHaveCount(0)
    await expect(modal).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(modal).toHaveCount(0)
    await expect(panel(page)).toBeVisible()
})

test.describe('on a phone', () => {
    test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })

    test('S60 the table rests at a cover fit; a tap on a card stands in for hover', async ({
        page
    }) => {
        await createGame(page)
        await playToCards(page)
        const box = await surface(page).boundingBox()
        // Fit would be 375 wide; the cover fit fills the view and pans.
        expect(box?.width).toBeGreaterThan(600)
        await shot(page, 'phone-cover')

        await expect(page.locator('[data-preview]')).toHaveCount(0)
        await expect(bright(page)).toHaveCount(0)
        await playFromHand(page, 'Move')
        await expect.poll(() => lit(page).count()).toBeGreaterThan(0)
        await shot(page, 'phone-preview')
    })
})
