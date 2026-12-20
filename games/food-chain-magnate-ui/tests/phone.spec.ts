import { expect, test } from '@playwright/test'
import { expectNoErrors, openScenario, watchErrors } from './harness.js'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

test('on a phone the freezer fits the column and its items are large enough to press', async ({
    page
}) => {
    await openScenario(page, 'Freezer')
    const area = await page.locator('.action-area').boundingBox()
    expect(area?.width ?? 0).toBeLessThanOrEqual(390)
    const sizes = await page.locator('.action-area button.item').evaluateAll((items) =>
        items.map((item) => {
            const rect = item.getBoundingClientRect()
            return Math.min(rect.width, rect.height)
        })
    )
    expect(sizes).toHaveLength(14)
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(44)
    const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
    expect(overflow).toBeLessThanOrEqual(0)
})
