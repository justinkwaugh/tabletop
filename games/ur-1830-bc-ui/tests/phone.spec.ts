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

test('on a phone a touch on a state card does not dim the map', async ({ page }) => {
    await openScenario(page, 'Settlement second round')
    // The test browser keeps a mouse pointer where no phone has one, and scrolling would slide a
    // card under it: park it in the corner first.
    await page.mouse.move(1, 1)
    const card = page.getByRole('group', { name: 'Sumer' })
    await card.scrollIntoViewIfNeeded()
    const box = await card.boundingBox()
    if (!box) throw new Error('The Sumer card is not on screen')
    // A finger resting on the card, as when it starts scrolling the panel: lifting it would
    // clear the wash anyway, so look while it is still down.
    const cdp = await page.context().newCDPSession(page)
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
    await settle(page)
    await expect(page.locator('path.spotlight-wash')).toHaveCount(0)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
})
