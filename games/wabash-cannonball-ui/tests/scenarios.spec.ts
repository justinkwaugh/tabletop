import { expect, test } from '@playwright/test'
import {
    SCENARIOS,
    actionArea,
    expectNoAnimation,
    expectNoRulesText,
    failOnPageErrors,
    header,
    map,
    openScenario,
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
