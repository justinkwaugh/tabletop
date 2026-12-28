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

const CARAVAN = 'ann:12'
const chooseCaravan = (page: Page) =>
    page.getByRole('button', { name: /^Choose the exhibition caravan/ }).click()
const shows = (page: Page) => page.evaluate(() => window.roadsSession.gameState.shows)
const signs = (page: Page) =>
    page.locator('.players article').getByRole('img', { name: /^Exhibitions at the home of/ })

// How far the caravan is from the home at its farthest while the exhibition is open, and just
// before it is gone.
function watchCaravan(page: Page) {
    return page.evaluate(async () => {
        const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
        const middle = (node: Element) => {
            const { left, top, width, height } = node.getBoundingClientRect()
            return { x: left + width / 2, y: top + height / 2 }
        }
        const { animator } = window.roadsSession
        while (!animator.exhibition) await frame()
        const [{ id }] = animator.travelers
        const caravan = document.querySelector('.show')?.parentElement?.previousElementSibling
        if (!caravan) throw Error('The caravan is drawn under its exhibition')
        const places: { x: number; y: number }[] = []
        while (caravan.isConnected && animator.exhibition) {
            places.push(middle(caravan))
            await frame()
        }
        return { id, places }
    })
}

for (const [device, size] of [
    ['computer', DESK],
    ['phone', PHONE]
] as const) {
    test.describe(`art on a ${device}`, () => {
        test.use(size)

        test('is shown at the home of another player, and the caravan ends there', async ({
            page
        }) => {
            await openScenario(page, 'Show art')
            await chooseCaravan(page)
            await settle(page)
            const watched = watchCaravan(page)
            await pressTile(page, '1,1')
            await expect(page.locator('.show')).toBeVisible()
            await expect(page.locator('.show image')).toHaveCount(4)
            const { id, places } = await watched
            expect(id).toBe(CARAVAN)
            await settle(page)

            // Every step of the way brings it nearer, and it never turns back.
            const last = places[places.length - 1]
            const far = places.map(({ x, y }) => Math.hypot(x - last.x, y - last.y))
            const arrived = far.findIndex((distance) => distance < 12)
            expect(arrived).toBeGreaterThan(0)
            expect(Math.max(...far.slice(arrived))).toBeLessThan(30)

            await expect(page.locator('.show')).toHaveCount(0)
            expect((await shows(page)).at(-1)).toEqual({
                hostId: 'ben',
                playerId: 'ann',
                works: 4
            })
            await expect(page.getByRole('button', { name: /exhibition caravan/ })).toHaveCount(0)
        })

        test('says before the way what an exhibition needs at each home', async ({ page }) => {
            await openScenario(page, 'Show art')
            const plan = page.getByRole('group', { name: 'Works needed for an exhibition' })
            await expect(plan).toHaveCount(0)
            await chooseCaravan(page)
            await expect(plan).toBeInViewport({ ratio: 1 })
            await expect(plan).toHaveText(/Works needed\s*4\s*shown/)
        })

        test('says how many works are missing', async ({ page }) => {
            await openScenario(page, 'Show art', (state) => {
                const caravan = state.transporters.find(({ id }) => id === CARAVAN)
                placeTransporter(state, CARAVAN, { cargo: caravan?.cargo.slice(0, 2) })
            })
            await chooseCaravan(page)
            await expect(
                page.getByRole('group', { name: 'Works needed for an exhibition' })
            ).toHaveText(/Works needed\s*2\s*of\s*4\s*shown/)
        })
    })
}

test.describe('the exhibitions at a home', () => {
    test.use(DESK)

    test('are on the card of its player, and change with a new one', async ({ page }) => {
        await openScenario(page, 'Show art')
        await expect(signs(page)).toHaveCount(3)
        const host = signs(page).filter({ hasText: '3' }).nth(1)
        await expect(host).toHaveAttribute(
            'aria-label',
            /, 3 works\. The next one needs 4 works\.$/
        )
        await chooseCaravan(page)
        await settle(page)
        await pressTile(page, '1,1')
        await expect.poll(async () => (await shows(page)).length).toBe(3)
        await settle(page)
        await expect(host).toHaveAttribute(
            'aria-label',
            /, 3 works; .*, 4 works\. The next one needs 5 works\.$/
        )
        await page.getByRole('button', { name: 'Undo', exact: true }).click()
        await settle(page)
        await expect(host).toHaveAttribute(
            'aria-label',
            /, 3 works\. The next one needs 4 works\.$/
        )
        await expect(page.getByRole('button', { name: /exhibition caravan/ }).first()).toBeVisible()
    })

    test('stay as they are when one does not count', async ({ page }) => {
        await openScenario(page, 'Show art', (state) => {
            const caravan = state.transporters.find(({ id }) => id === CARAVAN)
            placeTransporter(state, CARAVAN, { cargo: caravan?.cargo.slice(0, 2) })
        })
        await chooseCaravan(page)
        await settle(page)
        await pressTile(page, '1,1')
        await expect(page.locator('.show').getByText('Does not count')).toBeVisible()
        await expect(page.locator('.show .bit')).toHaveCount(0)
        await settle(page)
        expect(await shows(page)).toHaveLength(2)
        await expect(page.getByRole('button', { name: /exhibition caravan/ })).toHaveCount(0)
    })
})
