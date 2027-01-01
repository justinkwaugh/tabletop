import { expect, test, type Page } from '@playwright/test'
import {
    DESK,
    PHONE,
    expectNoErrors,
    openScenario,
    placeTransporter,
    pressTile,
    settle,
    watchErrors
} from './harness.js'

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const RAFT = 'ann:9'
const STAYS = 'The donkey stays on board until your next Movement'

function whereIs(page: Page, id: string) {
    return page.evaluate((id) => {
        const { place, aboard } = window.roadsSession.gameState.transporter(id)
        return { place, aboard }
    }, id)
}

async function choose(page: Page, name: RegExp) {
    await page.getByRole('button', { name }).first().click()
    await settle(page)
}

for (const [size, use] of Object.entries({ phone: PHONE, desktop: DESK })) {
    test.describe(`One transporter on another, on a ${size}`, () => {
        test.use(use)

        test('says that it stays on board, and offers no goods meanwhile', async ({ page }) => {
            await openScenario(page, 'Sail a raft', (state) => {
                placeTransporter(state, RAFT, { cargo: [] })
                placeTransporter(state, 'ann:7', { place: '0,5/0', cargo: [] })
            })
            const goodsWork = page.getByRole('button', { name: /^(Load|Unload)/ })
            await choose(page, /^Choose the donkey at the clay pit/)
            await expect(page.getByText(STAYS)).toBeHidden()
            await choose(page, /^Go aboard/)
            await expect(page.getByText(STAYS)).toBeVisible()
            await expect(goodsWork.and(page.locator(':enabled'))).toHaveCount(0)

            await pressTile(page, '0,3')
            await settle(page)
            expect(await whereIs(page, 'ann:7')).toEqual({ place: '0,3/r0', aboard: RAFT })
            await expect(page.getByText(STAYS)).toBeVisible()
            await expect(goodsWork.and(page.locator(':enabled'))).toHaveCount(0)
        })

        test('is not offered in production where it has no use', async ({ page }) => {
            await openScenario(page, 'Breed donkeys')
            const aboard = page.getByRole('button', { name: /^Go aboard/ })
            await choose(page, /^Breed donkeys/)
            await choose(page, /^Choose your donkey/)
            await expect(page.getByRole('button', { name: 'Deselect the donkey' })).toBeVisible()
            await expect(aboard).toHaveCount(0)
            await choose(page, /^Breed donkeys/)
            await choose(page, /^Breed ?donkey$/)
            const bred = await page.evaluate(() => window.roadsSession.gameState.bred)
            expect(bred).toEqual(['2,1'])
        })

        test('is offered in production where it gets across a river', async ({ page }) => {
            await openScenario(page, 'Breed donkeys', (state) => {
                placeTransporter(state, 'ann:6', { cargo: [] })
                placeTransporter(state, 'ann:9', { place: '0,5/0' })
            })
            await pressTile(page, '0,5')
            await choose(page, /^Choose (your|the) donkey/)
            await choose(page, /^Go aboard/)
            expect(await whereIs(page, 'ann:9')).toEqual({ place: '0,5/r0', aboard: 'ann:6' })
        })

        test('goes ashore on the bank whose button is pressed', async ({ page }) => {
            await openScenario(page, 'Unload a donkey')
            await choose(page, /^Choose the raft/)
            await expect(
                page.getByText('Unload the donkey, or choose where the raft goes.').first()
            ).toBeVisible()
            await choose(page, /^Unload the donkey on the southwest bank/)
            expect(await whereIs(page, 'ann:8')).toEqual({ place: '0,5/1' })
        })
    })
}
