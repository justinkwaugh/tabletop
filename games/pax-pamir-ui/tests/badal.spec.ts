import { expect, test, type Page } from '@playwright/test'
import {
    actionCount,
    expectNoErrors,
    openScenario,
    panel,
    settle,
    special,
    undoButton,
    watchErrors
} from './harness.js'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const tokens = (page: Page) =>
    page.evaluate(() => {
        const { gameState, myPlayerId } = window.ppSession
        return myPlayerId === undefined ? undefined : gameState.getPlayerState(myPlayerId).badal
    })

test('a Badal token lets a campaign eliminate one more unit, and is sent with it', async ({
    page
}) => {
    await openScenario(page, 'Badal tokens')
    const before = await actionCount(page)
    await special(page, 'Campaign').first().click()
    const map = page.getByTestId('pp-map')
    await map.getByRole('button', { name: 'Kandahar', exact: true }).click()

    const afghans = map.getByRole('button', { name: /^Afghan armies in Kandahar/ })
    const spend = panel(page).getByRole('button', { name: /^Spend a Badal token/ })
    await expect(panel(page)).toContainText('1 more unit can be eliminated')
    await spend.click()
    await expect(panel(page)).toContainText('2 more units can be eliminated')
    await expect(spend).toHaveCount(0)
    await undoButton(page).click()
    await expect(panel(page)).toContainText('1 more unit can be eliminated')
    expect(await actionCount(page)).toBe(before)

    await spend.click()
    await afghans.click()
    await afghans.click()
    await panel(page).getByRole('button', { name: 'Carry out the campaign' }).click()
    await settle(page)
    expect(await actionCount(page)).toBe(before + 1)
    await expect(afghans).toHaveCount(0)
    expect(await tokens(page)).toBe(0)
})

test('a token spent for nothing stays with the player', async ({ page }) => {
    await openScenario(page, 'Badal tokens')
    await special(page, 'Campaign').first().click()
    const map = page.getByTestId('pp-map')
    await map.getByRole('button', { name: 'Kandahar', exact: true }).click()
    await panel(page)
        .getByRole('button', { name: /^Spend a Badal token/ })
        .click()
    await map.getByRole('button', { name: /^Afghan armies in Kandahar/ }).click()
    await panel(page).getByRole('button', { name: 'Carry out the campaign' }).click()
    await settle(page)
    expect(await tokens(page)).toBe(1)
})
