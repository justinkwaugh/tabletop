import { expect, test, type Page } from '@playwright/test'
import {
    DESK,
    PHONE,
    actionCount,
    expectNoErrors,
    openScenario,
    settle,
    watchErrors
} from './harness.js'

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

function offers(page: Page) {
    return page.evaluate(() => window.roadsSession.gameState.exchanges.length)
}

for (const [screen, use] of Object.entries({ desktop: DESK, phone: PHONE })) {
    test.describe(`on a ${screen}`, () => {
        test.use(use)

        test('asks another player for an exchange, and takes it back', async ({ page }) => {
            await openScenario(page, 'Ask for an exchange')
            await page.evaluate(() => window.roadsSession.lookAt('1,4'))
            await page.getByRole('button', { name: /^Exchange with/ }).click()
            const ask = page.getByRole('button', { name: 'Offer', exact: true })
            await expect(ask).toBeDisabled()
            await page
                .getByRole('button', { name: /^(Offer|Ask for) / })
                .first()
                .click()
            await ask.click()
            await settle(page)
            expect(await offers(page)).toBe(1)
            await page.getByRole('button', { name: 'Undo', exact: true }).click()
            await settle(page)
            expect(await offers(page)).toBe(0)
        })

        test('has what the player offers above what they ask for', async ({ page }) => {
            const lines = page.locator('.party small')
            await openScenario(page, 'Trade')
            await expect(lines).toHaveText(['You offer', 'You ask for'])
            await openScenario(page, 'Ask for an exchange')
            await page.evaluate(() => window.roadsSession.lookAt('1,4'))
            await page.getByRole('button', { name: /^Exchange with/ }).click()
            await expect(lines).toHaveText(['You offer', 'You ask for'])
        })

        test('counts the goods of a kind in one place, on both sides of a trade', async ({
            page
        }) => {
            await openScenario(page, 'Trade')
            const press = (name: string) => page.getByRole('button', { name, exact: true }).click()
            const trays = page.locator('.party .crate')
            const tray = await trays.first().boundingBox()
            for (const left of [5, 4, 3]) await press(`Offer trunk, ${left} here`)
            await press('Ask for gold, 2 here')
            await press('Ask for gold')
            await expect(trays.first().getByRole('button')).toHaveCount(1)
            await expect(trays.first().getByRole('button')).toHaveText('3')
            await expect(trays.last().getByRole('button')).toHaveText('2')
            expect(await trays.first().boundingBox()).toEqual(tray)
            await press('Take back trunk, 3 here')
            await expect(trays.first().getByRole('button')).toHaveText('2')
            await expect(page.getByRole('button', { name: 'Offer trunk, 3 here' })).toBeVisible()
        })

        test('says who has to finish before an exchange', async ({ page }) => {
            await openScenario(page, 'Online exchange in order')
            await page.evaluate(() => window.roadsSession.lookAt('1,4'))
            await page.getByRole('button', { name: /^Exchange with/ }).click()
            await page
                .getByRole('button', { name: /^(Offer|Ask for) / })
                .first()
                .click()
            await expect(page.getByText('You have to finish moving first.')).toBeVisible()
            await expect(page.getByRole('button', { name: 'Offer', exact: true })).toBeDisabled()
            await expect(page.getByRole('button', { name: 'Wait for them' })).toHaveCount(0)
        })

        test('accepts an exchange, which hands the goods over', async ({ page }) => {
            await openScenario(page, 'Answer an exchange')
            const cargoOf = (playerId: string) =>
                page.evaluate(
                    (id) =>
                        window.roadsSession.gameState
                            .transportersOf(id)
                            .flatMap(({ cargo }) => cargo.map(({ good }) => good)),
                    playerId
                )
            const { fromId, toId } = await page.evaluate(
                () => window.roadsSession.gameState.exchanges[0]
            )
            expect(await cargoOf(fromId)).not.toContain('fuel')
            await page.getByRole('button', { name: 'Accept', exact: true }).click()
            await settle(page)
            expect(await offers(page)).toBe(0)
            expect(await cargoOf(fromId)).toContain('fuel')
            expect(await cargoOf(toId)).toContain('gold')
        })

        test('puts a manager to work', async ({ page }) => {
            await openScenario(page, 'Share a manager')
            const before = await actionCount(page)
            await page.getByRole('button', { name: 'Use the manager' }).click()
            await settle(page)
            expect(await actionCount(page)).toBeGreaterThan(before)
        })

        test('chooses the bank where a retired donkey leaves its load', async ({ page }) => {
            await openScenario(page, 'Retire for truck')
            await page.evaluate(() => window.roadsSession.lookAt('0,4'))
            await page.getByRole('button', { name: 'Give up the donkey with 2 geese' }).click()
            await expect(page.getByText('Choose where to leave the donkey’s load.')).toBeVisible()
            const make = page.getByRole('button', { name: /^Make a truck/ })
            await expect(make).toBeDisabled()
            await page.evaluate(() => window.roadsSession.map.spots[1].press())
            await make.click()
            await settle(page)
            const geeseAt = (place: string) =>
                page.evaluate(
                    (at) =>
                        window.roadsSession.gameState
                            .goodsAt(at)
                            .flatMap(({ good, count }) => (good === 'goose' ? [count ?? 1] : []))
                            .reduce((sum, count) => sum + count, 0),
                    place
                )
            expect([await geeseAt('0,4/0'), await geeseAt('0,4/1')]).toEqual([0, 2])
        })
    })
}
