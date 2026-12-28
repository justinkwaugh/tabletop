import { expect, test } from '@playwright/test'
import {
    DESK,
    PHONE,
    SIDEWAYS,
    actionCount,
    expectNoErrors,
    openScenario,
    pressAt,
    watchErrors
} from './harness.js'

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const PAGES = {
    Buildings: 'Woodcutter',
    Transport: 'Carries',
    'Turn & points': 'End of the game',
    Modules: 'Electricity'
}

for (const { screen, use } of [
    { screen: 'a desktop', use: DESK },
    { screen: 'a phone', use: PHONE },
    { screen: 'a phone held sideways', use: SIDEWAYS }
]) {
    test.describe(`the player aid on ${screen}`, () => {
        test.use(use)

        test('shows each page, and nothing sticks out', async ({ page }) => {
            await openScenario(page, 'Every module')
            await page.getByRole('button', { name: 'Player aid' }).click()
            const aid = page.getByRole('dialog', { name: 'Player aid' })
            for (const [name, words] of Object.entries(PAGES)) {
                await aid.getByRole('button', { name }).click()
                await expect(aid.getByText(words, { exact: true })).toBeVisible()
                const over = await aid
                    .locator('.body')
                    .evaluate((body) => body.scrollWidth - body.clientWidth)
                expect(over).toBe(0)
            }
            await aid.getByRole('button', { name: 'Close' }).click()
            await expect(aid).toHaveCount(0)
        })
    })
}

test.describe('the player aid', () => {
    test.use(DESK)

    test('leaves what is in hand alone, and opens again at the same page', async ({ page }) => {
        await openScenario(page, 'Movement')
        await page.getByRole('button', { name: 'Choose the raft' }).click()
        const inHand = () => page.evaluate(() => window.roadsSession.selection)
        const [before, actions] = [await inHand(), await actionCount(page)]
        expect(before.hand).toBeTruthy()

        await page.getByRole('button', { name: 'Player aid' }).click()
        const aid = page.getByRole('dialog', { name: 'Player aid' })
        await expect(aid.getByRole('button', { name: 'Modules' })).toHaveCount(0)
        await aid.getByRole('button', { name: 'Transport' }).click()
        await page.keyboard.press('Escape')
        await expect(aid).toHaveCount(0)
        expect(await inHand()).toEqual(before)

        await page.getByRole('button', { name: 'Player aid' }).click()
        await expect(aid.getByRole('button', { name: 'Transport' })).toHaveAttribute(
            'aria-pressed',
            'true'
        )
        await pressAt(page, 12, 450)
        await expect(aid).toHaveCount(0)
        expect(await inHand()).toEqual(before)
        expect(await actionCount(page)).toBe(actions)
    })
})
