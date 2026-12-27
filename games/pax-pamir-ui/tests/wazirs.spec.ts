import { expect, test } from '@playwright/test'
import {
    actionCount,
    expectNoErrors,
    openScenario,
    panel,
    settle,
    undoButton,
    watchErrors
} from './harness.js'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

test('units are bought with a Wazir and the card that hosts it, and sent once', async ({
    page
}) => {
    await openScenario(page, 'Wazirs')
    const before = await actionCount(page)
    const ring = page.getByTestId('pp-ring')
    await ring.getByRole('button', { name: 'Consolidate with the Wazir of Kabul' }).click()
    await expect(panel(page)).toContainText('Choose the card that takes the action')
    await ring.getByRole('button', { name: 'Aminullah Khan Logari' }).click()

    const send = panel(page).getByRole('button', { name: /^Buy/ })
    await expect(send).toBeDisabled()
    await panel(page).getByRole('button', { name: 'Tribe' }).click()
    await expect(send).toHaveText(/^Buy 1\s+unit for/)
    await undoButton(page).click()
    await expect(send).toBeDisabled()
    expect(await actionCount(page)).toBe(before)

    await panel(page).getByRole('button', { name: 'Tribe' }).click()
    await send.click()
    await settle(page)
    expect(await actionCount(page)).toBe(before + 1)
    // The Wazir has acted, so neither of its actions is offered again.
    await expect(ring.getByRole('button', { name: /with the Wazir of Kabul$/ })).toHaveCount(0)
})

test('the regime changes from the sheet of a Wazir', async ({ page }) => {
    await openScenario(page, 'Wazirs')
    const ring = page.getByTestId('pp-ring')
    await ring.getByRole('button', { name: 'Wazir of Kabul', exact: true }).click()
    const sheet = page.getByTestId('pp-wazir')
    await expect(sheet).toContainText('You rule Kabul, so its Wazir serves you.')
    await sheet.getByRole('button', { name: 'Regime Change' }).click()
    await ring.getByRole('button', { name: 'Aminullah Khan Logari' }).click()
    await expect(panel(page)).toContainText(
        'The regime changes from Economic Boom to Military Struggle.'
    )
    const send = panel(page).getByRole('button', { name: /^Change the regime/ })
    await send.click()
    await settle(page)
    expect(await page.evaluate(() => window.ppSession.gameState.regime)).toBe('military')
})

test('a Wazir of another player is shown and offers nothing', async ({ page }) => {
    await openScenario(page, 'Wazirs')
    const ring = page.getByTestId('pp-ring')
    await ring.getByRole('button', { name: 'Wazir of Herat', exact: true }).click()
    const sheet = page.getByTestId('pp-wazir')
    await expect(sheet).toContainText('rules Herat, so its Wazir serves them.')
    await expect(sheet.getByRole('button', { name: 'Consolidate' })).toHaveCount(0)
})
