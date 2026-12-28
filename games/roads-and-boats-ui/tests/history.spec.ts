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
            const turn = await page.evaluate(() => window.roadsSession.gameState.turn)
            await expect(scroller(page).locator('h3')).toHaveText([
                'Setup',
                ...Array.from({ length: turn }, (_, index) => `Turn ${index + 1}`)
            ])
            await expect(scroller(page).locator('.one').first()).toContainText('Map: ')
            await expect.poll(() => below(page)).toBe(0)
            await expect(scroller(page).locator('.one').last()).toBeInViewport()
        })

        test('opens a long game with its latest turns, and keeps the place while the rest comes', async ({
            page
        }) => {
            await openScenario(page, 'End of game')
            await page.getByRole('tab', { name: 'History' }).click()
            const { drawn, moved, all } = await scroller(page).evaluate(async (box) => {
                const heads = () => box.querySelectorAll('h3').length
                const drawn = heads()
                box.scrollBy(0, -200)
                const line = [...box.querySelectorAll('.one')].findLast(
                    (one) => one.getBoundingClientRect().top < box.getBoundingClientRect().bottom
                )
                const place = () => line?.getBoundingClientRect().top ?? NaN
                const before = place()
                let moved = 0
                let quiet = 0
                for (let last = drawn; quiet < 30;) {
                    await new Promise(requestAnimationFrame)
                    moved = Math.max(moved, Math.abs(place() - before))
                    quiet = heads() === last ? quiet + 1 : 0
                    last = heads()
                }
                return { drawn, moved, all: heads() }
            })
            const turn = await page.evaluate(() => window.roadsSession.gameState.turn)
            expect(all).toBe(turn + 1)
            expect(drawn).toBeLessThan(all)
            expect(moved).toBeLessThan(1)
        })
    })
}
