import { expect, test, type Page } from '@playwright/test'
import {
    DESK,
    PHONE,
    SIDEWAYS,
    actionCount,
    expectNoErrors,
    map,
    openScenario,
    pressTile,
    settle,
    watchErrors
} from './harness.js'

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const past = (page: Page) => page.getByRole('img', { name: 'The map at that time' })
const lines = (page: Page) => page.locator('.history [aria-pressed]')
const read = (page: Page) => page.evaluate(() => window.roadsSession.past.line?.key)

async function openHistory(page: Page) {
    await page.getByRole('tab', { name: 'History' }).click()
    await expect(page.locator('.history')).toBeVisible()
}

// The marked piece lies in the picture, and nothing covers it.
async function expectInSight(page: Page) {
    const isInSight = () =>
        past(page).evaluate((svg) => {
            const box = svg.querySelector('.halo')?.getBoundingClientRect()
            if (!box) return false
            const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
            return top !== null && svg.closest('.sheet')?.contains(top) === true
        })
    await expect.poll(isInSight).toBe(true)
}

test.describe('a line of the history on a desktop', () => {
    test.use(DESK)

    test('shows the map as it was, beside the history', async ({ page }) => {
        await openScenario(page, 'Six players')
        const count = await actionCount(page)
        await openHistory(page)
        const line = lines(page).filter({ hasText: 'moved a' }).last()
        await line.click()
        await expect(line).toHaveAttribute('aria-pressed', 'true')
        await expectInSight(page)
        await expect(page.getByRole('heading', { name: 'Turn 4, Movement' })).toBeVisible()
        expect(await actionCount(page)).toBe(count)
        expect(await page.evaluate(() => window.roadsSession.isViewingHistory)).toBe(false)

        await line.click()
        await expect(past(page)).toBeHidden()
        await expect(map(page)).toBeVisible()
    })

    test('goes to the lines before and after it, also by the arrow keys', async ({ page }) => {
        await openScenario(page, 'Six players')
        await openHistory(page)
        await lines(page).filter({ hasText: 'moved a' }).last().click()
        const last = await read(page)
        await page.keyboard.press('ArrowLeft')
        const before = await read(page)
        expect(before).not.toBe(last)
        await expect(page.locator('.history [aria-pressed="true"]')).toBeInViewport()
        expect(await page.evaluate(() => window.roadsSession.isViewingHistory)).toBe(false)
        await page.getByRole('button', { name: 'Next line of the history' }).click()
        expect(await read(page)).toBe(last)
        await page.keyboard.press('Escape')
        await expect(past(page)).toBeHidden()
    })

    test('opens a whole phase from the name over it, and then goes phase by phase', async ({
        page
    }) => {
        await openScenario(page, 'Six players')
        await openHistory(page)
        await lines(page).filter({ hasText: 'cartographer_joe' }).last().click()
        await expect(past(page).locator('.head')).toHaveCount(2)
        await page.keyboard.press('ArrowLeft')
        await expect(page.locator('.sheet')).toContainText('Wilhelmina_vdBerg')
        await expect(past(page).locator('.head')).toHaveCount(3)
    })

    test('gives way when the table goes to another moment', async ({ page }) => {
        await openScenario(page, 'Six players')
        await openHistory(page)
        await lines(page).last().click()
        await expect(past(page)).toBeVisible()
        await page.getByRole('button', { name: 'step backwards' }).click()
        await settle(page)
        await expect(past(page)).toBeHidden()
    })
})

test.describe('a line of the history on a phone', () => {
    test.use(PHONE)

    test('fills the screen with the map as it was', async ({ page }) => {
        await openScenario(page, 'Six players')
        await openHistory(page)
        await lines(page).filter({ hasText: 'moved a' }).last().click()
        await expect(page.getByRole('dialog', { name: 'The map at that time' })).toBeVisible()
        await expectInSight(page)
        const width = await page.locator('.sheet').evaluate((sheet) => sheet.scrollWidth)
        expect(width).toBe(PHONE.viewport.width)
        const closeUp = await past(page).boundingBox()
        expect(closeUp?.width).toBeGreaterThan(PHONE.viewport.width * 2)

        const last = await read(page)
        await page.getByRole('button', { name: 'Previous line of the history' }).click()
        expect(await read(page)).not.toBe(last)
        await expectInSight(page)
        await page.getByRole('button', { name: 'Back to the present' }).click()
        await expect(past(page)).toBeHidden()
        await expect(page.locator('.history')).toBeInViewport()
    })
})

test.describe('a line of the history on a phone held sideways', () => {
    test.use(SIDEWAYS)

    test('leaves room for the map', async ({ page }) => {
        await openScenario(page, 'Six players')
        await page.getByRole('button', { name: 'History', exact: true }).click()
        await lines(page).filter({ hasText: 'moved a' }).last().click()
        await expectInSight(page)
        const height = await page.locator('.sheet .map').evaluate((box) => box.clientHeight)
        expect(height).toBeGreaterThan(220)
    })
})

test.describe('while the history is open', () => {
    test.use(DESK)

    test('an action of the player brings back the table', async ({ page }) => {
        await openScenario(page, 'Movement')
        await page.getByRole('button', { name: /^Choose the truck/ }).click()
        await pressTile(page, '1,3')
        await settle(page)
        await openHistory(page)
        await lines(page).last().click()
        await expect(past(page)).toBeVisible()
        await page.getByRole('button', { name: 'Undo', exact: true }).click()
        await settle(page)
        await expect(past(page)).toBeHidden()
    })
})
