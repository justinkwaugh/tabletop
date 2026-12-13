import { expect, test } from '@playwright/test'
import {
    actionCount,
    expectNoErrors,
    openScenario,
    pressTargets,
    reachableSquares,
    settle,
    watchErrors
} from './harness.js'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

test('on a phone the table fits the column and a tap raises the first monument', async ({
    page
}) => {
    await openScenario(page, 'First monuments')
    const frame = await page.locator('.board-frame').boundingBox()
    expect(frame?.height ?? 0).toBeGreaterThan(300)
    const tray = await page.locator('.action-area').boundingBox()
    expect(tray?.width ?? 0).toBeLessThanOrEqual(390)

    const rects = await pressTargets(page).evaluateAll((targets) =>
        targets.map((target) => {
            const rect = target.getBoundingClientRect()
            return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
        })
    )
    const inside = rects.find(
        (rect) =>
            frame !== null &&
            rect.x > frame.x &&
            rect.y > frame.y &&
            rect.x + rect.width < frame.x + frame.width &&
            rect.y + rect.height < frame.y + frame.height
    )
    if (!inside) throw new Error('No marked start is on screen')
    await page.touchscreen.tap(inside.x + inside.width / 2, inside.y + inside.height / 2)
    await settle(page)
    expect(await actionCount(page)).toBe(1)
})

test('on a phone the tray of tiles stays on one row', async ({ page }) => {
    await openScenario(page, 'Mid game')
    const tiles = await page
        .locator('.tray .tile')
        .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().top))
    expect(tiles).toHaveLength(8)
    expect(new Set(tiles.map((top) => Math.round(top))).size).toBe(1)
    await expect(page.locator('.standings li')).toHaveCount(4)
})

test('on a phone a tile in hand covers no marked square and moves nothing', async ({ page }) => {
    await openScenario(page, 'Mid game')
    await page.getByRole('button', { name: /^Potter,/ }).click()
    const open = await reachableSquares(page)
    expect(open.length).toBeGreaterThan(10)
    const frame = await page.locator('.board-frame').boundingBox()

    await pressTargets(page).nth(12).dispatchEvent('keydown', { key: 'Enter' })
    const picker = page.getByTestId('gz-placement-picker')
    await expect(picker.getByRole('button')).toHaveCount(3)
    expect(await reachableSquares(page)).toEqual(open)
    expect(await page.locator('.board-frame').boundingBox()).toEqual(frame)
    const box = await picker.boundingBox()
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(390)
})

test('on a phone the cards are a column a swipe past the map, and taking one comes back', async ({
    page
}) => {
    await openScenario(page, 'Mid game')
    const cards = page.getByTestId('gz-cards')
    const board = page.getByTestId('gz-board')
    await expect(cards).not.toBeInViewport({ ratio: 0.5 })
    await expect(board).toBeInViewport({ ratio: 0.5 })

    await page.getByRole('button', { name: 'Take a card' }).click()
    await expect(cards).toBeInViewport({ ratio: 0.9 })
    const box = await cards.boundingBox()
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(390)

    await cards
        .locator('li', { hasText: 'Shaman' })
        .getByRole('button', { name: /Take and use/ })
        .click()
    await expect(board).toBeInViewport({ ratio: 0.5 })
    await expect(cards).not.toBeInViewport({ ratio: 0.5 })
    expect(await page.evaluate(() => window.gzSession.tool)).toBe('shaman')
})

test('on a phone a card of an empire opens whole inside the screen', async ({ page }) => {
    await openScenario(page, 'Mid game')
    await page.getByRole('button', { name: /^Anansi, the god / }).click()
    const card = page.getByTestId('gz-card')
    await expect(card).toBeVisible()
    const box = await card.boundingBox()
    expect(box?.width ?? 0).toBeLessThanOrEqual(390)
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(844)
    await expect(card.getByRole('term')).toHaveText(['Adored by', 'VR', 'Power'])
    await card.getByRole('button', { name: 'Close' }).click()
    await expect(card).toBeHidden()
})
