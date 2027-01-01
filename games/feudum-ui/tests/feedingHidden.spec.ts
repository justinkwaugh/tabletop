import { expect, test, type Page } from '@playwright/test'
import { openFixture, ScenarioTable } from './scenarioTable.js'
import { wholeTable } from './wholeTable.js'

/** One pointer serves every seat's page here: what it was left over is no seat's to see. */
const pointAway = (page: Page) => page.mouse.move(0, 0)

const Sizes = [
    { name: 'desk', use: { viewport: { width: 1440, height: 900 } } },
    {
        name: 'phone',
        use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
    }
] as const

/**
 * R-4.10-H4, R-X.1, docs/hidden-information.md: every seat feeds at once, so until a seat sends,
 * what it has pressed is its own.
 */
for (const { name, use } of Sizes) {
    test.describe(name, () => {
        test.use(use)

        test('R-4.10-H4 another seat’s page and a spectator’s are the same before and after each unsent press, and not after the one that sends', async ({
            page
        }) => {
            await openFixture(page, 'nourish-crowded')
            const table = new ScenarioTable(page, 'hasTouch' in use)
            const seat = await page.evaluate(() => window.feudumFixture.seat)
            const sees = async (playerId: string) => {
                await pointAway(page)
                await table.showSeat(playerId)
                await table.settled()
                await table.boardAtRest()
                return wholeTable(page)
            }
            const others = [
                ...(await table.activeSeats()).filter((playerId) => playerId !== seat),
                'spectator'
            ]
            expect(others.length).toBeGreaterThan(1)
            const before: string[][] = []
            for (const other of others) {
                before.push(await sees(other))
            }
            const presses = [
                () => page.locator('[data-feed="food"]:enabled').first().click(),
                () => page.locator('[data-feed="wine"]:enabled').first().click(),
                () => table.undo().click(),
                () => page.locator('[data-feed="unfed"]:enabled').first().click()
            ]
            for (const press of presses) {
                await table.showSeat(seat)
                await table.settled()
                await press()
                for (const [index, other] of others.entries()) {
                    expect(await sees(other)).toEqual(before[index])
                }
            }
            await table.showSeat(seat)
            await table.settled()
            await page.locator('[data-feed="wine"]:enabled').first().click()
            await expect(page.locator('[data-feed-stand]')).toHaveCount(0)
            for (const [index, other] of others.entries()) {
                expect(await sees(other)).not.toEqual(before[index])
            }
        })

        test('R-4.3.3, R-4.10-H4 another seat’s page and a spectator’s are the same, no tile glowing, before and after each press on a tile and on the good it is asked of', async ({
            page
        }) => {
            await openFixture(page, 'nourish-either')
            const table = new ScenarioTable(page, 'hasTouch' in use)
            const seat = await page.evaluate(() => window.feudumFixture.seat)
            const tiles = page.locator('[data-tile-pays]')
            const boxes = page.locator('[data-pay-box], [data-plate-goods]')
            const sees = async (watcher: string) => {
                await pointAway(page)
                await table.showSeat(watcher)
                await table.settled()
                await table.boardAtRest()
                await expect(tiles).toHaveCount(0)
                await expect(boxes).toHaveCount(0)
                return wholeTable(page)
            }
            const others = ['p2', 'p3', 'spectator'].filter((playerId) => playerId !== seat)
            const before: string[][] = []
            for (const other of others) {
                before.push(await sees(other))
            }
            const tile = () => page.locator('button[data-tile-pays]').first().click()
            const good = (kind: string) => () =>
                page.locator(`[data-plate-good="${kind}"]`).first().click()
            const feed = (way: string) => () =>
                page.locator(`[data-feed="${way}"]:enabled`).first().click()
            const presses = [
                tile,
                () => table.undo().click(),
                tile,
                good('food'),
                feed('food'),
                feed('food'),
                tile,
                tile,
                good('barrel'),
                feed('wine')
            ]
            for (const press of presses) {
                await table.showSeat(seat)
                await table.settled()
                await table.boardAtRest()
                await press()
                for (const [index, other] of others.entries()) {
                    expect(await sees(other)).toEqual(before[index])
                }
            }
            await table.showSeat(seat)
            await table.settled()
            await page.locator('[data-feed="unfed"]:enabled').first().click()
            await expect(page.locator('[data-feed-stand]')).toHaveCount(0)
            for (const [index, other] of others.entries()) {
                expect(await sees(other)).not.toEqual(before[index])
            }
        })

        test('R-4.3.3, R-4.10-H4 on one screen for every seat, turned to the next with a tile’s question open: none is open there, nor a tile marked', async ({
            page
        }) => {
            await openFixture(page, 'nourish-crowded')
            const table = new ScenarioTable(page, 'hasTouch' in use)
            await page.evaluate(() => window.feudumFixture.showAll())
            await table.settled()
            const [first, second] = await table.activeSeats()
            const asking = page.locator(
                '[data-plate-goods], [data-tile-pays][aria-expanded="true"]'
            )
            await page.locator('button[data-tile-pays]').first().click()
            await expect(asking).toHaveCount(2)
            await table.showSeat(second)
            await table.settled()
            await expect(page.locator(`[data-own-plate="${second}"]`)).toHaveCount(1)
            await expect(asking).toHaveCount(0)
            await expect(page.locator(`[data-own-plate="${first}"]`)).toHaveCount(0)
        })

        test('R-4.10-H4 on one screen for every seat nothing of a seat’s answers is left for the next', async ({
            page
        }) => {
            await openFixture(page, 'nourish-crowded')
            const table = new ScenarioTable(page, 'hasTouch' in use)
            await page.evaluate(() => window.feudumFixture.showAll())
            await table.settled()
            const [, second] = await table.activeSeats()
            const plateOf = () => page.locator('[data-own-plate]').innerText()
            const spent = page.locator('[data-tile-brings]')
            await page.locator('button[data-tile-pays]').first().click()
            await page.locator('[data-plate-good="food"]').click()
            await expect(spent).toHaveCount(1)
            for (const feed of ['food', 'wine', 'food']) {
                await page.locator(`[data-feed="${feed}"]:enabled`).first().click()
            }
            await expect
                .poll(() => page.evaluate(() => window.feudumSession.myPlayerId))
                .toBe(second)
            await table.settled()
            const own = page.locator(`[data-pick^="pawn:${second}:"][data-pick-role="lit"]`)
            await expect(own).toHaveCount(3)
            await expect(page.locator('[data-feed-answer]')).toHaveCount(0)
            await expect(spent).toHaveCount(0)
            await expect(
                page.locator('[data-pick-role="picked"], [data-pick-role="leaving"]')
            ).toHaveCount(0)
            const seen = await plateOf()
            await table.showSeat(second)
            expect(await plateOf()).toBe(seen)
        })
    })
}
