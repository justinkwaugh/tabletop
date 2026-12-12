import { expect, test } from '@playwright/test'
import {
    actionCount,
    expectNoErrors,
    marked,
    openScenario,
    settle,
    undoButton,
    watchErrors
} from './harness.js'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

test('on a phone the map fills the frame and a tap buys land', async ({ page }) => {
    await openScenario(page, 'Settlement second round')
    const map = page.getByRole('img', { name: 'The land between the rivers' })
    const box = await map.boundingBox()
    expect(box?.height ?? 0).toBeGreaterThan(300)

    const before = await actionCount(page)
    // The first lit area wholly on screen, tapped where a finger would.
    const frame = await page.locator('.board-frame').boundingBox()
    const areas = await marked(page, 'buy').evaluateAll((polygons) =>
        polygons.map((polygon) => {
            const rect = polygon.getBoundingClientRect()
            return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
        })
    )
    const inside = areas.find(
        (rect) =>
            frame !== null &&
            rect.x > frame.x &&
            rect.y > frame.y &&
            rect.x + rect.width < frame.x + frame.width &&
            rect.y + rect.height < frame.y + frame.height
    )
    if (!inside) throw new Error('No lit area is on screen')
    await page.touchscreen.tap(inside.x + inside.width / 2, inside.y + inside.height / 2)
    await settle(page)
    await expect.poll(() => actionCount(page)).toBeGreaterThan(before)

    await undoButton(page).click()
    await settle(page)
    expect(await actionCount(page)).toBe(before)
})
