import { expect, type Page, test } from '@playwright/test'
import {
    actionCount,
    DESK,
    expectNoErrors,
    mapAtRest,
    openScenario,
    PHONE,
    pressAt,
    settle,
    watchErrors
} from './harness.js'

const rack = (page: Page) => page.getByRole('group', { name: 'Your tiles' }).getByRole('button')
const desk = (page: Page) => page.getByRole('region', { name: 'Your desk' })

async function pressPlace(page: Page, selector: string, index = 0) {
    await mapAtRest(page)
    const at = await page
        .locator(selector)
        .nth(index)
        .evaluate((place) => {
            const { left, top, width, height } = place.getBoundingClientRect()
            return { x: left + width / 2, y: top + height / 2 }
        })
    await pressAt(page, at.x, at.y)
}

const chartPlaces = (page: Page) =>
    desk(page)
        .locator('.block > *')
        .evaluateAll((cells) =>
            cells.map((cell) => {
                const { x, y, width, height } = cell.getBoundingClientRect()
                return [x, y, width, height].map(Math.round)
            })
        )

for (const [screen, device] of Object.entries({ desk: DESK, phone: PHONE })) {
    test.describe(`a turn on a ${screen}`, () => {
        test.use(device)
        test.beforeEach(({ page }) => watchErrors(page))
        test.afterEach(({ page }) => expectNoErrors(page))

        test('goes from a tile to the rods to the next player', async ({ page }) => {
            await openScenario(page, 'First turn')
            const first = await page.evaluate(() => window.cannesSession.me?.playerId)
            await rack(page).first().click()
            await pressPlace(page, '.open')
            await expect.poll(() => actionCount(page)).toBeGreaterThan(0)
            await settle(page)
            await pressPlace(page, '.link.rod')
            await expect
                .poll(() => page.evaluate(() => window.cannesSession.me?.rods.length))
                .toBe(1)
            await settle(page)
            await desk(page).getByRole('button', { name: 'Produce' }).click()
            await desk(page).getByRole('button', { name: 'End turn' }).click()
            await settle(page)
            await expect
                .poll(() => page.evaluate(() => window.cannesSession.gameState.activePlayerIds[0]))
                .not.toBe(first)
        })

        test('lets a party be turned before it is laid', async ({ page }) => {
            await openScenario(page, 'Lay a party')
            const before = await actionCount(page)
            await rack(page).nth(1).click()
            await pressPlace(page, '.open', 8)
            const turns = () => page.evaluate(() => window.cannesSession.site?.turns)
            const start = await turns()
            expect(start).toBeDefined()
            expect(await actionCount(page)).toBe(before)
            await expect(page.getByRole('button', { name: 'Turn the tile' })).toBeInViewport({
                ratio: 1
            })
            await page.getByRole('button', { name: 'Turn the tile' }).click()
            expect(await turns()).not.toBe(start)
            await page.getByRole('button', { name: 'Lay the tile', exact: true }).click()
            await expect.poll(() => actionCount(page)).toBeGreaterThan(before)
        })

        test('moves a rod in two presses', async ({ page }) => {
            await openScenario(page, 'Move rods')
            const rods = () =>
                page.evaluate(() => JSON.stringify(window.cannesSession.me?.rods ?? []))
            const before = await rods()
            await pressPlace(page, '.loose rect')
            await expect(page.getByRole('status')).toHaveText('Choose where the rod goes.')
            await pressPlace(page, '.link.rod')
            await expect.poll(rods).not.toBe(before)
        })

        test('does not offer a rod the place it just came from', async ({ page }) => {
            await openScenario(page, 'Move rods')
            const from = await page.locator('.loose').first().getAttribute('data-rod')
            await pressPlace(page, '.loose rect')
            const to = await page.locator('.link.rod').first().getAttribute('data-link')
            await pressPlace(page, '.link.rod')
            await expect(page.locator(`[data-rod="${to}"]`)).toBeVisible()
            await settle(page)

            await pressPlace(page, `[data-rod="${to}"] rect`)
            await expect(page.locator('.link.rod').first()).toBeVisible()
            await expect(page.locator(`[data-link="${from}"]`)).toHaveCount(0)

            await pressPlace(page, `[data-rod="${to}"] rect`)
            await pressPlace(page, `.loose:not([data-rod="${to}"]) rect`)
            await expect(page.locator(`[data-link="${from}"]`)).toHaveCount(1)
        })

        test('releases what the player does not keep', async ({ page }) => {
            await openScenario(page, 'Release movies')
            const score = () => page.evaluate(() => window.cannesSession.me?.score ?? 0)
            const before = await score()
            const release = desk(page).getByRole('button', { name: /^Release \d/ })
            await desk(page).locator('.release').click()
            await expect(release).toHaveText('Release 2 · €20')
            await desk(page)
                .getByRole('button', { name: /^Release the/ })
                .first()
                .click()
            await expect(release).toHaveText(/^Release 1 ·/)
            const profit = Number(/€(\d+)/.exec((await release.textContent()) ?? '')?.[1])
            await release.click()
            await expect.poll(score).toBe(before + profit)
        })

        test('makes one for each quick press', async ({ page }) => {
            await openScenario(page, 'Too much for the week')
            const people = () => page.evaluate(() => window.cannesSession.me?.schedule.people ?? 0)
            const stars = () => page.evaluate(() => window.cannesSession.me?.schedule.star ?? 0)
            const [peopleBefore, starsBefore] = [await people(), await stars()]
            const star = desk(page).getByRole('button', { name: /^Make 1 star/ })
            await star.click()
            await star.click()
            await expect.poll(stars).toBe(starsBefore + 2)
            expect(await people()).toBe(peopleBefore - 4)
        })

        test('gives every good its own place, whatever can be made', async ({ page }) => {
            await openScenario(page, 'Too much for the week')
            const before = await chartPlaces(page)
            expect(before).toHaveLength(12)
            const star = desk(page).getByRole('button', { name: /^Make 1 star/ })
            while (await star.isEnabled()) {
                await star.click()
                await settle(page)
                expect(await chartPlaces(page)).toEqual(before)
            }
        })

        test('shows with the network what producing will start with', async ({ page }) => {
            await openScenario(page, 'Rulebook producing')
            const people = desk(page).locator('[data-item=people]')
            await expect(people).toContainText('3+1')
            await expect(desk(page).locator('button.cell:enabled')).toHaveCount(0)
            const before = await chartPlaces(page)
            expect(before).toHaveLength(12)
            await desk(page).getByRole('button', { name: 'Produce' }).click()
            await expect(people).toContainText(/4$/)
            expect(await chartPlaces(page)).toEqual(before)
        })

        test('keeps the chart in place from the tiles to producing', async ({ page }) => {
            await openScenario(page, 'Lay another or place rods')
            await expect(rack(page)).toHaveCount(2)
            const before = await chartPlaces(page)
            expect(before).toHaveLength(12)
            await desk(page).getByRole('button', { name: 'Produce' }).click()
            await settle(page)
            await expect(rack(page)).toHaveCount(0)
            expect(await chartPlaces(page)).toEqual(before)
        })

        test('keeps the ship’s panel once the ship has sailed', async ({ page }) => {
            await openScenario(page, 'Pirate ship')
            const ship = desk(page).getByRole('group', { name: 'Pirate ship' })
            const before = await chartPlaces(page)
            await ship.getByRole('button', { name: /^Show the star/ }).click()
            await settle(page)
            await pressPlace(page, '.port path')
            await settle(page)
            await expect(ship).toBeVisible()
            await expect(ship.locator('button:enabled')).toHaveCount(0)
            expect(await chartPlaces(page)).toEqual(before)
        })

        test('takes back a place for the only tile without a press more', async ({ page }) => {
            const [plain, party] = ['party-beer.1', 'party-1-invite-b.1']
            await openScenario(page, 'Last tile', ({ players, tiles }) => {
                for (const player of players) if (player.hand) player.hand = [party]
                for (const laid of tiles) if (laid.tileId === party) laid.tileId = plain
            })
            const before = await actionCount(page)
            const site = () => page.evaluate(() => window.cannesSession.site !== undefined)
            await pressPlace(page, '.open')
            await expect.poll(site).toBe(true)
            await page.getByRole('button', { name: 'Undo', exact: true }).click()
            await expect.poll(site).toBe(false)
            expect(await actionCount(page)).toBe(before)
            await expect(page.locator('.open').first()).toBeVisible()
        })

        test('plays the rulebook’s example of producing', async ({ page }) => {
            await openScenario(page, 'Rulebook producing')
            const press = async (name: RegExp) => {
                await desk(page).getByRole('button', { name }).click()
                await settle(page)
            }
            const release = desk(page).getByRole('button', { name: /^Release \d/ })
            await press(/^Produce/)
            await expect(desk(page).getByText(/out of reach$/i)).toBeVisible()
            await press(/^Make 1 computer/)
            await press(/^Make 1 script/)
            await press(/^Make 1 girlie movie/)
            await expect(desk(page).getByText(/out of reach$/i)).toBeVisible()
            await press(/^Place a cigar/)
            await pressPlace(page, '[data-link="2,-1,2"]')
            await settle(page)
            await press(/^Place a cigar/)
            await pressPlace(page, '[data-link="0,-2,1"]')
            await settle(page)
            await press(/^Raise girlie movies from €13 to €14/)
            await press(/^Raise girlie movies from €14 to €15/)
            await desk(page).locator('.release').click()
            await expect(release).toHaveText('Release 2 · €30')
            await press(/^Release \d/)
            await expect(release).toHaveCount(0)
            await expect(desk(page).getByText('No movie yet')).toBeVisible()
            expect(await page.evaluate(() => window.cannesSession.me?.score)).toBe(30)
        })

        test('throws away what the player chooses', async ({ page }) => {
            await openScenario(page, 'Too much for the week')
            const thrown = () => page.evaluate(() => window.cannesSession.thrown)
            const before = await thrown()
            const actions = await actionCount(page)
            await desk(page).getByRole('button', { name: 'End turn' }).click()
            expect(await actionCount(page)).toBe(actions)
            await desk(page)
                .getByRole('button', { name: /^Throw away/ })
                .first()
                .click()
            expect(await thrown()).not.toEqual(before)
            await desk(page).getByRole('button', { name: 'End turn' }).click()
            await expect.poll(() => actionCount(page)).toBeGreaterThan(actions)
        })

        test('can throw away a movie that Cannes would take', async ({ page }) => {
            await openScenario(page, 'Too much for the week', ({ players }) => {
                for (const { schedule } of players) if (schedule.people === 7) schedule.action = 1
            })
            await expect(desk(page).locator('.release')).toBeEnabled()
            await desk(page).getByRole('button', { name: 'End turn' }).click()
            await desk(page)
                .getByRole('button', { name: 'Throw away the action movie instead' })
                .click()
            expect(await page.evaluate(() => window.cannesSession.thrown.action)).toBe(1)
            const actions = await actionCount(page)
            await desk(page).getByRole('button', { name: 'End turn' }).click()
            await expect.poll(() => actionCount(page)).toBeGreaterThan(actions)
        })

        test('comes back with Undo and Redo', async ({ page }) => {
            await openScenario(page, 'Release movies')
            const before = await actionCount(page)
            await desk(page)
                .getByRole('button', { name: /^Make 1 computer/ })
                .click()
            await expect.poll(() => actionCount(page)).toBeGreaterThan(before)
            await settle(page)
            await page.getByRole('button', { name: 'Undo', exact: true }).click()
            await expect.poll(() => actionCount(page)).toBe(before)
            await settle(page)
            await page.getByRole('button', { name: 'Redo', exact: true }).click()
            await expect.poll(() => actionCount(page)).toBeGreaterThan(before)
        })
    })
}
