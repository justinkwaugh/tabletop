import { expect, test, type Page } from '@playwright/test'
import {
    DESK,
    PHONE,
    expectNoErrors,
    map,
    openScenario,
    pressTile,
    settle,
    watchErrors
} from './harness.js'

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

function seas(page: Page) {
    return page.evaluate(() => {
        const { land } = window.roadsSession
        return land.tiles.filter(({ id }) => land.isSea(id)).length
    })
}

function rafts(page: Page) {
    return page.evaluate(() =>
        window.roadsSession.gameState
            .transportersOf('ann')
            .filter(({ kind }) => kind === 'raft')
            .map(({ place, dock }) => (dock !== undefined ? `${place} at its edge` : place))
    )
}

function done(page: Page) {
    return page.getByRole('button', { name: /^Done/ }).first()
}

for (const [screen, use] of Object.entries({ desktop: DESK, phone: PHONE })) {
    test.describe(`on a ${screen}`, () => {
        test.use(use)

        test('dry polders strand the raft that lies on one', async ({ page }) => {
            await openScenario(page, 'Polders')
            await expect(done(page)).toContainText('4 left')
            await pressTile(page, '1,2', 60, 110)
            await page.getByRole('button', { name: 'Choose your raft, with 2 clay' }).click()
            await expect(
                page.getByText('The raft cannot go anywhere from here.').first()
            ).toBeVisible()
        })

        test('a brick floods the polders, and what stood there stays', async ({ page }) => {
            await openScenario(page, 'Flood the polders')
            const before = await seas(page)
            const [stranded, docked] = await rafts(page)
            expect(docked).toContain('at its edge')
            await page.getByRole('button', { name: 'Lay a brick' }).click()
            await settle(page)
            expect(await seas(page)).toBeGreaterThan(before)
            expect(await rafts(page)).toEqual([stranded, '2,2/0'])

            await page.getByRole('button', { name: 'History' }).first().click()
            await expect(page.getByText('The polders became sea').first()).toBeVisible()
            await page.getByRole('button', { name: 'Undo', exact: true }).click()
            await settle(page)
            await expect.poll(() => seas(page)).toBe(before)
        })

        test('one wagon works in both factories of a city', async ({ page }) => {
            await openScenario(page, 'River cities')
            const made = () =>
                page.evaluate(() => {
                    const { gameState } = window.roadsSession
                    return gameState.buildingsOn('1,3').map(({ batchesMade }) => batchesMade)
                })
            await page.getByRole('button', { name: /^Make 2 boards, .* from the wagon/ }).click()
            await settle(page)
            await page.getByRole('button', { name: 'Make in the papermill' }).click()
            await page
                .getByRole('button', { name: /^Make 1 paper, .* from the wagon/ })
                .first()
                .click()
            await settle(page)
            expect(await made()).toEqual([1, 1])
        })

        test('a raft goes from the moat of one city to that of the next', async ({ page }) => {
            await openScenario(page, 'River cities')
            for (const _ of ['Red', 'Blue']) {
                await done(page).click()
                await settle(page)
            }
            await page
                .getByRole('button', { name: /^Choose the raft/ })
                .first()
                .click()
            await settle(page)
            await expect(map(page)).toBeVisible()
            await pressTile(page, '4,3')
            await settle(page)
            expect(await rafts(page)).toEqual(['4,3/r0'])
            await page
                .getByRole('button', { name: /^Load stone/ })
                .first()
                .click()
            await settle(page)
        })
    })
}
