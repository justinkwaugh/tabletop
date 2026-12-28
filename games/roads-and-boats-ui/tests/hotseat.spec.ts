import { expect, test, type Page } from '@playwright/test'
import {
    DESK,
    PHONE,
    expectNoErrors,
    openScenario,
    pressTile,
    settle,
    watchErrors
} from './harness.js'

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

async function expectTurnOf(page: Page, playerId: string, phase = 'movement') {
    await settle(page)
    const now = await page.evaluate(() => {
        const { me, gameState } = window.roadsSession
        return { me: me?.playerId, phase: me?.phase, active: [...gameState.activePlayerIds] }
    })
    expect(now).toEqual({ me: playerId, phase, active: [playerId] })
}

const done = (page: Page) => page.getByRole('button', { name: /^Done(?!, without)/ })

for (const [screen, use] of Object.entries({ desktop: DESK, phone: PHONE })) {
    test.describe(`one screen for everybody, on a ${screen}`, () => {
        test.use(use)

        test('a phase goes round in the order of play before the next begins', async ({ page }) => {
            await openScenario(page, 'Movement')
            await expectTurnOf(page, 'ann')
            await page.getByRole('button', { name: /^Choose the truck/ }).click()
            await pressTile(page, '1,3')
            await expectTurnOf(page, 'ann')

            await done(page).click()
            await expectTurnOf(page, 'ben')
            await expect(page.getByText('Choose a transporter to move.')).toBeVisible()

            await page.getByRole('button', { name: 'Undo', exact: true }).click()
            await expectTurnOf(page, 'ann')

            await done(page).click()
            await expectTurnOf(page, 'ben')
            await done(page).click()
            await expectTurnOf(page, 'cleo')
            await done(page).click()
            await expectTurnOf(page, 'ann', 'building')
        })

        test('an exchange goes to the other player, and the turn comes back', async ({ page }) => {
            await openScenario(page, 'Ask for an exchange')
            await page.evaluate(() => window.roadsSession.lookAt('1,4'))
            await page.getByRole('button', { name: /^Exchange with/ }).click()
            await page
                .getByRole('button', { name: /^(Offer|Ask for) / })
                .first()
                .click()
            const before = await page.evaluate(() => window.roadsSession.me?.playerId)
            await page.getByRole('button', { name: 'Offer', exact: true }).click()
            await settle(page)
            const asked = await page.evaluate(() => window.roadsSession.me?.playerId)
            expect(asked).not.toBe(before)
            await expect(done(page)).toHaveCount(0)
            await page.getByRole('button', { name: 'Accept', exact: true }).click()
            await settle(page)
            expect(await page.evaluate(() => window.roadsSession.me?.playerId)).toBe(before)
            await expect(done(page)).toBeVisible()
        })
    })
}
