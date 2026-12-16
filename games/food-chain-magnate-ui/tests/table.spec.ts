import { expect, test } from '@playwright/test'
import {
    actionCount,
    expectNoErrors,
    openScenario,
    settle,
    undoButton,
    watchErrors
} from './harness.js'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

test('a freezer with room lets anything be thrown away, and Undo keeps it after all', async ({
    page
}) => {
    await openScenario(page, 'Freezer with room')
    const area = page.locator('.action-area')
    const close = area.getByRole('button', { name: 'Close the freezer' })
    await expect(area.locator('.fc-meter')).toHaveText('5 of 10')
    await expect(close).toBeEnabled()
    const sent = await actionCount(page)
    const holder = await page.evaluate(() => window.fcmSession.myPlayerId)

    await area.getByRole('button', { name: 'Throw away a burger' }).first().click()
    await area.getByRole('button', { name: 'Throw away a soda' }).first().click()
    await expect(area.locator('.fc-meter')).toHaveText('3 of 10')

    await undoButton(page).click()
    await expect(area.locator('.fc-meter')).toHaveText('4 of 10')
    expect(await actionCount(page)).toBe(sent)

    await close.click()
    await settle(page)
    expect(await actionCount(page)).toBeGreaterThan(sent)
    const kept = await page.evaluate(
        (playerId) =>
            playerId ? window.fcmSession.gameState.getPlayerState(playerId).goods : undefined,
        holder
    )
    expect(kept).toMatchObject({ burger: 2, soda: 2 })
})

test('a full freezer stays open until ten or fewer are kept', async ({ page }) => {
    await openScenario(page, 'Freezer')
    const area = page.locator('.action-area')
    const close = area.getByRole('button', { name: 'Close the freezer' })
    await expect(area.locator('.fc-meter')).toHaveText('14 of 10')
    await expect(close).toBeDisabled()
    for (let thrown = 0; thrown < 4; thrown++) {
        await area.getByRole('button', { name: 'Throw away a burger' }).first().click()
    }
    await expect(area.locator('.fc-meter')).toHaveText('10 of 10')
    await expect(close).toBeEnabled()
})

test('the dinnertime summary is read once and sends no action', async ({ page }) => {
    await openScenario(page, 'Deliveries')
    const summary = page.getByTestId('fcm-dinner-summary')
    await expect(summary).toBeVisible()
    const sent = await actionCount(page)
    await summary.getByRole('button', { name: 'Continue' }).click()
    await expect(summary).toBeHidden()
    expect(await actionCount(page)).toBe(sent)
    await expect(page.getByTestId('fcm-deliveries')).toBeVisible()
})
