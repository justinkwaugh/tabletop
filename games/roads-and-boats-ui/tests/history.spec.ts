import { expect, test, type Page } from '@playwright/test'
import { DESK, PHONE, expectNoErrors, openScenario, watchErrors } from './harness.js'

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const scroller = (page: Page) => page.locator('.history')

async function openHistory(page: Page) {
    await page.getByRole('tab', { name: 'History' }).click()
    await expect(scroller(page)).toBeVisible()
}

// How far the end of the history lies under the bottom of its box.
const below = (page: Page) =>
    scroller(page).evaluate((box) => {
        const story = box.firstElementChild
        if (!story) throw Error('The history holds its turns')
        return Math.round(story.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom)
    })

for (const [screen, use] of Object.entries({ desktop: DESK, phone: PHONE })) {
    test.describe(`the history on a ${screen}`, () => {
        test.use(use)

        test('goes from the setup to the latest turn, and opens there', async ({ page }) => {
            await openScenario(page, 'Six players')
            await openHistory(page)
            const heads = await scroller(page).locator('h3').allTextContents()
            const turn = await page.evaluate(() => window.roadsSession.gameState.turn)
            expect(heads).toEqual([
                'Setup',
                ...Array.from({ length: turn }, (_, index) => `Turn ${index + 1}`)
            ])
            await expect(scroller(page).locator('.one').first()).toContainText('Map: ')
            await expect.poll(() => below(page)).toBe(0)
            await expect(scroller(page).locator('.one').last()).toBeInViewport()
        })
    })
}
