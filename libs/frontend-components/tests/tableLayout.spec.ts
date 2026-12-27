import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 390, height: 700 } })

test('a visually hidden label at the right of the scrolled game column keeps the page to the screen width', async ({
    page
}) => {
    await page.goto('/session-test.html')
    await page.evaluate(async () => {
        const fixture = await import(
            new URL('/src/lib/model/tests/privateHandSession.fixture.ts', location.href).href
        )
        await fixture.mountTableLayout()
    })
    await expect(page.getByTestId('hidden-label').locator('..')).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

test('a phone turned sideways and back upright still shows the game column', async ({ page }) => {
    await page.goto('/session-test.html')
    await page.evaluate(async () => {
        const fixture = await import(
            new URL('/src/lib/model/tests/privateHandSession.fixture.ts', location.href).href
        )
        await fixture.mountTableLayout()
    })
    // The column's paragraph fills it, and a sliver of it shows beside the sidebar too.
    const game = page.getByTestId('hidden-label').locator('..')
    await expect(game).toBeInViewport({ ratio: 0.95 })

    await page.setViewportSize({ width: 844, height: 390 })
    await expect(page.getByText('Players', { exact: true })).toBeInViewport({ ratio: 0.95 })
    await expect(game).toBeInViewport({ ratio: 0.95 })

    await page.setViewportSize({ width: 390, height: 700 })
    await expect(game).toBeInViewport({ ratio: 0.95 })
})
