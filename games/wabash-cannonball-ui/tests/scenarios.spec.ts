import { expect, test, type Page } from '@playwright/test'
import {
    SCENARIOS,
    actionArea,
    expectNoAnimation,
    expectNoRulesText,
    failOnPageErrors,
    header,
    map,
    openScenario,
    press,
    session,
    table
} from './table.js'

failOnPageErrors()

// Every scenario loads in the harness, with no rules text and nothing moving.
for (const scenario of SCENARIOS) {
    test(`${scenario} loads in the harness, with no rules text and no animation`, async ({
        page
    }) => {
        await openScenario(page, scenario)
        await expect(map(page)).toHaveCount(1)
        await expectNoRulesText(page)
        await expectNoAnimation(page)
    })
}

test('the opening auction shows the PA certificate and a bidder', async ({ page }) => {
    await openScenario(page, 'Opening auction')
    await expect(actionArea(page)).toContainText('Initial auction')
    await expect(actionArea(page)).toContainText('Pennsylvania')
    await expect(actionArea(page).getByRole('button', { name: 'Pass', exact: true })).toBeVisible()
})

test('the shared city draws four railroads’ cubes in one hex', async ({ page }) => {
    await openScenario(page, 'Shared city')
    const most = await session(page, (s) => {
        const counts = new Map<string, number>()
        for (const railroad of s.gameState.railroads) {
            for (const hexId of railroad.track) counts.set(hexId, (counts.get(hexId) ?? 0) + 1)
        }
        return Math.max(...counts.values())
    })
    expect(most).toBeGreaterThanOrEqual(4)
    await expect(actionArea(page)).toContainText('Choose a Decision')
})

// The colour most of a screenshot shows, as #rrggbb, read back through a canvas on the page.
function commonestColour(page: Page, png: Buffer): Promise<string> {
    return page.evaluate(async (data) => {
        const image = new Image()
        image.src = `data:image/png;base64,${data}`
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = image.width
        canvas.height = image.height
        const context = canvas.getContext('2d')
        if (!context) throw new Error('No canvas to read the screenshot')
        context.drawImage(image, 0, 0)
        const pixels = context.getImageData(0, 0, image.width, image.height).data
        const counts = new Map<string, number>()
        for (let i = 0; i < pixels.length; i += 4) {
            const colour = `#${[pixels[i], pixels[i + 1], pixels[i + 2]]
                .map((channel) => channel.toString(16).padStart(2, '0'))
                .join('')}`
            counts.set(colour, (counts.get(colour) ?? 0) + 1)
        }
        let commonest = ''
        for (const [colour, count] of counts) {
            if (count > (counts.get(commonest) ?? 0)) commonest = colour
        }
        return commonest
    }, png.toString('base64'))
}

test('a development ring leaves the purple cube in its hex its own colour', async ({ page }) => {
    await openScenario(page, 'Shared city')
    await press(page, actionArea(page).locator('button.decision', { hasText: 'Development' }))
    await expect(actionArea(page)).toContainText('Choose a hex to develop')
    const ring = await map(page).locator('g.ring').first().boundingBox()
    expect(ring).not.toBeNull()
    const purple = map(page).locator('.map-layer rect[fill="var(--wc-development)"]')
    const index = await purple.evaluateAll(
        (rects, box) =>
            rects.findIndex((rect) => {
                const { x, y, width, height } = rect.getBoundingClientRect()
                const cx = x + width / 2
                const cy = y + height / 2
                return (
                    !!box &&
                    cx > box.x &&
                    cx < box.x + box.width &&
                    cy > box.y &&
                    cy < box.y + box.height
                )
            }),
        ring
    )
    expect(index).toBeGreaterThanOrEqual(0)
    const shot = await purple.nth(index).screenshot()
    expect(await commonestColour(page, shot)).toBe('#7a1fa2')
})

test('the first entry into Chicago shows its events above the Wabash auction', async ({ page }) => {
    await openScenario(page, 'Chicago and the wabash auction')
    const events = actionArea(page).getByLabel('Events')
    await expect(events).toContainText(/reached Chicago · Chicago Dividend \$\d+ a share/)
    await expect(events).toContainText(/opens at Fort Wayne · income \$\d+/)
    await expect(actionArea(page)).toContainText('Wabash opens')
})

test('General Dividends show each player’s payout, and the history numbers them', async ({
    page
}) => {
    await openScenario(page, 'General dividends')
    await expect(actionArea(page).getByLabel('Events')).toContainText(/General Dividends \d+/)
    await expect(actionArea(page).getByLabel('Events')).toContainText(/Detroit to \d+/)
    await table(page).getByRole('tab', { name: 'History' }).click()
    await expect(
        table(page).getByRole('button', { name: /^Show General Dividends \d+$/ })
    ).not.toHaveCount(0)
})

for (const scenario of SCENARIOS.filter((name) => name.startsWith('Game end'))) {
    test(`${scenario} names the winner and ranks every player`, async ({ page }) => {
        await openScenario(page, scenario)
        await expect(header(page)).toHaveText(/End of game/i)
        await expect(actionArea(page).locator('h2')).toHaveText(/ wins$| share the win$/)
        await expect(
            actionArea(page).getByRole('list', { name: 'Final cash' }).locator('li')
        ).toHaveCount(4)
        await expect(table(page).getByText('Final cash').first()).toBeVisible()
    })
}
