import { expect, test, type Page } from '@playwright/test'
import { Good } from '@tabletop/roads-and-boats'
import {
    DESK,
    PHONE,
    expectNoErrors,
    openScenario,
    placeTransporter,
    settle,
    watchErrors
} from './harness.js'

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const names = (page: Page) => page.locator('.players header b').allTextContents()
const inOrder = (page: Page) =>
    page.evaluate(() => {
        const { gameState } = window.roadsSession
        return gameState.turnManager.turnOrder.map((id) => window.roadsSession.getPlayerName(id))
    })

test.describe('the player cards', () => {
    test.use(DESK)

    test('stand in the order of play, also when it has just changed', async ({ page }) => {
        await openScenario(page, 'Choose place in order')
        const before = await inOrder(page)
        expect(await names(page)).toEqual(before)
        // The last player takes the place that is left.
        for (const place of ['third', 'first']) {
            await page.getByRole('button', { name: `Play ${place}`, exact: true }).click()
            await settle(page)
        }
        const after = await inOrder(page)
        expect(after).not.toEqual(before)
        await expect.poll(() => names(page)).toEqual(after)
        const places = page.locator('.players article').getByRole('img', { name: /^Place / })
        await expect(places).toHaveText(['1', '2', '3'])
    })

    test('show every transporter, the boats on the water', async ({ page }) => {
        await openScenario(page, 'Movement')
        const [mine] = await page.locator('.players article').all()
        await expect(mine.locator('.road').getByRole('img')).toHaveCount(5)
        await expect(mine.locator('.sea').getByRole('img', { name: 'raft' })).toHaveCount(1)
        await expect(mine.getByText('moving')).toBeVisible()
    })
})

for (const [screen, use] of Object.entries({ desktop: DESK, phone: PHONE })) {
    test.describe(`the player cards on a ${screen}`, () => {
        test.use(use)

        for (const scenario of ['Movement', 'Six players', 'Choose a home']) {
            test(`fit their names and pieces: ${scenario}`, async ({ page }) => {
                await openScenario(page, scenario, (state) => {
                    if (scenario !== 'Movement') return
                    placeTransporter(state, 'ann:11', { cargo: [{ good: Good.Stock, count: 4 }] })
                })
                const cut = await page
                    .locator('.players article')
                    .evaluateAll((cards) =>
                        cards.flatMap((card) =>
                            [card, ...card.querySelectorAll('b, .road, .sea, .goods')]
                                .filter((part) => part.scrollWidth > part.clientWidth + 1)
                                .map((part) => `${part.className} ${part.textContent.trim()}`)
                        )
                    )
                expect(cut).toEqual([])
            })
        }
    })
}
