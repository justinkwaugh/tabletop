import { expect, test, type Page } from '@playwright/test'
import { DESK, PHONE, expectNoErrors, openScenario, settle, watchErrors } from './harness.js'

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const GEESE = /^Choose the donkey with 2 geese/

function saved(page: Page) {
    return page.evaluate(() => {
        const { gameState } = window.roadsSession
        const [{ home }] = gameState.players
        return { home, places: gameState.transportersOf('ann').map(({ place }) => place) }
    })
}

async function pressSpot(page: Page) {
    await page.evaluate(() => window.roadsSession.map.marks[0].spots[0].press())
    await settle(page)
}

for (const [screen, use] of Object.entries({ desktop: DESK, phone: PHONE })) {
    test.describe(`on a ${screen}`, () => {
        test.use(use)

        test('saves a donkey and the home before the pastures sink', async ({ page }) => {
            await openScenario(page, 'Leave the pastures')
            const before = await saved(page)
            const done = page.getByRole('button', { name: /^Done/ })
            await expect(done).toContainText('3 left')

            await page.getByRole('button', { name: GEESE }).click()
            await expect(page.getByText('Choose where the donkey flees.')).toBeVisible()
            await pressSpot(page)
            expect((await saved(page)).places).not.toEqual(before.places)
            await expect(done).toContainText('2 left')

            await page.getByRole('button', { name: 'Undo', exact: true }).click()
            await settle(page)
            expect(await saved(page)).toEqual(before)
            await expect(page.getByText('Choose where the donkey flees.')).toBeVisible()

            await page.getByRole('button', { name: 'Move home' }).click()
            await expect(page.getByText('Choose a new place for your home.')).toBeVisible()
            await pressSpot(page)
            expect((await saved(page)).home).not.toBe(before.home)

            await done.click()
            await settle(page)
            expect(await page.evaluate(() => window.roadsSession.gameState.sinking)).not.toContain(
                'ann'
            )
        })
    })
}
