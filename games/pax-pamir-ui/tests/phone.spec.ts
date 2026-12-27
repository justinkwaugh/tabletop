import { expect, test, type Page } from '@playwright/test'
import {
    actionCount,
    expectNoErrors,
    openScenario,
    panel,
    region,
    settle,
    special,
    tableOverrun,
    watchErrors
} from './harness.js'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

test('on a phone the regions stand in two columns, big enough to tap', async ({ page }) => {
    await openScenario(page, 'Campaign')
    await special(page, 'Campaign').first().tap()
    const herat = region(page, 'Herat')
    const box = await herat.boundingBox()
    expect(box?.width ?? 0).toBeGreaterThan(120)
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(390)
    await herat.scrollIntoViewIfNeeded()
    await herat.tap()
    await panel(page).getByRole('button', { name: 'British', exact: true }).tap()
    const army = page
        .getByTestId('pp-map')
        .getByRole('button', { name: /^British armies in Herat/ })
    const target = await army.boundingBox()
    expect(Math.min(target?.width ?? 0, target?.height ?? 0)).toBeGreaterThanOrEqual(43)
    await panel(page).getByRole('button', { name: 'March', exact: true }).tap()
    await settle(page)
    expect(await page.evaluate(() => window.ppSession.gameState.units.armies.herat)).toMatchObject({
        russian: 3
    })
})

test('on a phone the market is a column a swipe past the map, and a purchase comes back', async ({
    page
}) => {
    await openScenario(page, 'Mid game')
    const market = page.getByTestId('pp-market')
    const map = page.getByTestId('pp-map')
    await expect(market).not.toBeInViewport({ ratio: 0.5 })
    await market.scrollIntoViewIfNeeded()
    await expect(market).toBeInViewport({ ratio: 0.8 })
    const before = await actionCount(page)
    await market.getByRole('button', { name: 'Money Lenders' }).tap()
    const sheet = page.getByRole('dialog', { name: 'Money Lenders' })
    const box = await sheet.boundingBox()
    expect(box?.width ?? 0).toBeLessThanOrEqual(390)
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(844)
    await sheet.getByRole('button', { name: /^Buy/ }).tap()
    await settle(page)
    expect(await actionCount(page)).toBe(before + 1)
    await expect(market).not.toBeInViewport({ ratio: 0.5 })
    await expect(map).toBeInViewport()
})

for (const name of ['Mid game', 'Two discards', 'Bribe', 'Game end', 'Choosing loyalties']) {
    test(`on a phone nothing of "${name}" runs past the column`, async ({ page }) => {
        await openScenario(page, name)
        const column = await page.getByTestId('pp-map').boundingBox()
        const right = (column?.x ?? 0) + (column?.width ?? 0)
        const over = await page
            .locator('.action-area *')
            .evaluateAll(
                (parts, edge) =>
                    parts
                        .filter((part) => part.getBoundingClientRect().right > edge + 1)
                        .map((part) => part.className),
                right
            )
        expect(over).toEqual([])
        expect(right).toBeLessThanOrEqual(390)
    })
}

test('on the narrowest phone every icon of a card stays on the card', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 844 })
    await openScenario(page, 'Badal tokens')
    await expect(page.getByTestId('pp-my-hand')).toContainText('Zaman Shah Durrani')
    const over = await page
        .locator('.tile')
        .evaluateAll((tiles) =>
            tiles
                .filter((tile) =>
                    [...tile.querySelectorAll('.foot > *')].some(
                        (icon) =>
                            icon.getBoundingClientRect().right > tile.getBoundingClientRect().right
                    )
                )
                .map((tile) => tile.querySelector('.name')?.textContent)
        )
    expect(over).toEqual([])
})

test('on a phone only the columns scroll up and down', async ({ page }) => {
    await openScenario(page, 'Mid game')
    expect(await tableOverrun(page)).toBe(0)
})

test('on a phone the ring says when a spy can also go to a card out of view', async ({ page }) => {
    await openScenario(page, 'Travel')
    await special(page, 'Travel').first().tap()
    const ring = page.getByTestId('pp-ring')
    await ring.locator('.pressable').first().getByRole('button').first().tap()
    const goal = ring.locator('.pressable').last()
    await expect(goal).not.toBeInViewport({ ratio: 0.5 })
    const more = ring.locator('.more.right')
    await expect(more).toHaveText('3 more')
    for (const left of ['2 more', '1 more']) {
        await more.tap()
        await expect(more).toHaveText(left)
    }
    await more.tap()
    await expect(more).toHaveCount(0)
    await expect(goal).toBeInViewport({ ratio: 0.5 })
})

// Only iOS lets a drag through to the table, so this holds what keeps it in the sheet there.
test('on a phone an open sheet keeps every drag from the table behind', async ({ page }) => {
    await openScenario(page, 'Mid game')
    await page.getByTestId('pp-ring').locator('.cover').first().tap()
    const sheet = page.getByTestId('pp-card')
    await expect(sheet).toHaveCSS('touch-action', 'pinch-zoom')
    const body = sheet.locator('.body')
    await expect(body).toHaveCSS('overscroll-behavior-y', 'contain')
    expect(
        await body.evaluate((element) => element.scrollHeight - element.clientHeight)
    ).toBeGreaterThan(0)
})

async function swipeLeft(page: Page, y: number) {
    const touch = await page.context().newCDPSession(page)
    const at = (x: number) => ({ touchPoints: [{ x, y }] })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', ...at(330) })
    for (let x = 310; x >= 70; x -= 20) {
        await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', ...at(x) })
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

test('on a phone a swipe turns the column only from the end of the tableaus', async ({ page }) => {
    await openScenario(page, 'Mid game')
    const strip = page.getByTestId('pp-ring').locator('.strip')
    const box = await strip.boundingBox()
    const y = (box?.y ?? 0) + (box?.height ?? 0) / 2
    const scrolled = () => page.locator('.table-scroller').evaluate((table) => table.scrollLeft)
    const table = await scrolled()
    await swipeLeft(page, y)
    await expect.poll(() => strip.evaluate((element) => element.scrollLeft)).toBeGreaterThan(100)
    expect(await scrolled()).toBe(table)
    await strip.evaluate((element) => (element.scrollLeft = element.scrollWidth))
    await swipeLeft(page, y)
    await expect.poll(scrolled).toBeGreaterThan(table + 200)
})

test('on a phone what can be done with a card is in view without scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await openScenario(page, 'Mid game')
    const sheet = page.getByTestId('pp-card')
    for (const [place, deed] of [
        ['pp-ring', /^(Travel|Tax|Campaign|Bribe|Assassinate|Commerce|Gifts|Counter-Espionage)/],
        ['pp-my-hand', /^Discard/]
    ] as const) {
        await page.getByTestId(place).locator('.cover').first().tap()
        await expect(sheet.getByRole('button', { name: deed }).first()).toBeInViewport({ ratio: 1 })
        await sheet.getByRole('button', { name: 'Close' }).tap()
    }
})
