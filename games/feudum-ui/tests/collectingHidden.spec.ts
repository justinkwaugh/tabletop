import { expect, test, type Page } from '@playwright/test'
import { ActionType } from '@tabletop/feudum'
import {
    Asked,
    askedOn,
    chipOf,
    collectionsSent,
    landscapeOf,
    mineOn,
    openCollecting,
    pressChip,
    Stand
} from './collecting.js'
import type { ScenarioTable } from './scenarioTable.js'
import { wholeTable } from './wholeTable.js'

/**
 * R-4.12.3, R-X.1, docs/hidden-information.md: every serf collects at once, so until a seat sends,
 * what it has pressed is its own.
 */
const Sizes = [
    { name: 'desk', use: { viewport: { width: 1440, height: 900 } } },
    {
        name: 'phone',
        use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
    }
] as const

const Fixture = 'dawn-collect-five'
const Chosen = '[data-pick-role="picked"], [data-pick-role="leaving"]'

async function answersOn(page: Page) {
    const rings = await page
        .locator(Asked)
        .evaluateAll((picks) =>
            picks.map((pick) => [
                pick.getAttribute('data-pick'),
                pick.getAttribute('data-pick-role')
            ])
        )
    const barrel = await page.locator('[data-collect-barrel]').allTextContents()
    return { rings, barrel, stands: await page.locator(Stand).count() }
}

const plateOf = (page: Page) => page.locator('[data-own-plate]').innerText()

/** The platform grants Host View and this page hosts no game, so a host's session is staged. */
async function hostView(table: ScenarioTable, playerId: string): Promise<void> {
    await table.showSeat(playerId)
    await table.page.evaluate(() => {
        const session = window.feudumSession
        const shown = session.gameState
        const whole: typeof shown = Reflect.construct(shown.constructor, [
            structuredClone(window.feudumFixture.host.state)
        ])
        Object.defineProperty(session, 'isViewingHost', {
            configurable: true,
            get: () => true
        })
        session.gameState = whole
    })
    await table.settled()
    await table.boardAtRest()
}

const bandNames = (page: Page) =>
    page
        .locator('[data-table-header] [data-waiting-seat]')
        .evaluateAll((all) => all.map((chip) => chip.getAttribute('data-waiting-seat')))

for (const { name, use } of Sizes) {
    test.describe(name, () => {
        test.use(use)
        const touch = 'hasTouch' in use

        test('R-4.12.3 another seat’s page and a spectator’s are the same before and after each unsent press, and not after the one that sends', async ({
            page
        }) => {
            const table = await openCollecting(page, Fixture, touch)
            const seat = await page.evaluate(() => window.feudumFixture.seat)
            const mine = await mineOn(page)
            const other = (await askedOn(page)).find((spaceId) => spaceId !== mine) ?? ''
            const sees = async (playerId: string) => {
                await table.showSeat(playerId)
                await table.settled()
                await table.boardAtRest()
                // The mouse rests where the seat pressed, and a disc under it opens its card.
                await page.mouse.move(1, 1)
                await expect(page.locator('[data-site-card]')).toHaveCount(0)
                return wholeTable(page)
            }
            const [, ruler, serf] = await page.evaluate(() => window.feudumFixture.host.order)
            const others = [serf, ruler, 'spectator']
            const before: string[][] = []
            for (const one of others) {
                before.push(await sees(one))
            }
            const presses = [
                () => pressChip(table, mine, 'barrel'),
                () => pressChip(table, mine, 'take'),
                () => table.press(table.undo()),
                () => pressChip(table, mine, 'take'),
                async () => {
                    const answered = landscapeOf(page, mine)
                    await table.panTo(answered)
                    await table.press(answered.locator('[role="button"]').first())
                    await expect(answered).toHaveAttribute('data-pick-role', 'lit')
                },
                () => pressChip(table, other, 'leave')
            ]
            for (const press of presses) {
                await table.showSeat(seat)
                await table.settled()
                await table.boardAtRest()
                await press()
                for (const [index, one] of others.entries()) {
                    expect(await sees(one)).toEqual(before[index])
                }
            }
            await table.showSeat(seat)
            await table.settled()
            await table.boardAtRest()
            await pressChip(table, mine, 'take')
            await expect(page.locator(Stand)).toHaveCount(0)
            for (const [index, one] of others.entries()) {
                expect(await sees(one)).not.toEqual(before[index])
            }
        })

        test('R-4.12.3, S57 Host View shows nothing of what a seat has pressed', async ({
            page
        }) => {
            const table = await openCollecting(page, Fixture, touch)
            const seat = await page.evaluate(() => window.feudumFixture.seat)
            const mine = await mineOn(page)
            const [, ruler] = await page.evaluate(() => window.feudumFixture.host.order)
            // Twice: only a page opened anew has all its header from the staged session.
            await hostView(table, ruler)
            await hostView(table, ruler)
            const before = await wholeTable(page)
            await expect(page.locator(`${Stand}, ${Asked}`)).toHaveCount(0)
            await table.showSeat(seat)
            await table.boardAtRest(page.locator(Stand))
            await pressChip(table, mine, 'barrel')
            await pressChip(table, mine, 'take')
            await hostView(table, ruler)
            expect(await wholeTable(page)).toEqual(before)
        })

        test('R-4.12.3 a page loaded again in the middle asks for every landscape afresh, and nothing was sent', async ({
            page
        }) => {
            const table = await openCollecting(page, Fixture, touch)
            const fresh = { answers: await answersOn(page), plate: await plateOf(page) }
            const mine = await mineOn(page)
            await pressChip(table, mine, 'barrel')
            await pressChip(table, mine, 'take')
            await page.evaluate(() => window.feudumFixture.reload())
            await table.settled()
            await table.boardAtRest(page.locator(Stand))
            expect({ answers: await answersOn(page), plate: await plateOf(page) }).toEqual(fresh)
            expect(await collectionsSent(page)).toEqual([])
            for (const spaceId of await askedOn(page)) {
                await pressChip(table, spaceId, 'leave')
            }
            expect(await collectionsSent(page)).toMatchObject([{ spaceIds: [] }])
        })

        test('R-4.12.3 on one screen for every seat nothing of a seat’s answers is left for the next', async ({
            page
        }) => {
            const table = await openCollecting(page, Fixture, touch)
            await page.evaluate(() => window.feudumFixture.showAll())
            await table.settled()
            await table.boardAtRest()
            const [, next] = await table.activeSeats()
            const mine = await mineOn(page)
            const other = (await askedOn(page)).find((spaceId) => spaceId !== mine) ?? ''
            await pressChip(table, mine, 'barrel')
            await pressChip(table, mine, 'take')
            await pressChip(table, other, 'leave')
            await expect.poll(() => page.evaluate(() => window.feudumSession.myPlayerId)).toBe(next)
            await table.settled()
            await table.boardAtRest(page.locator(Stand))
            await expect(page.locator(Stand)).toHaveCount(1)
            await expect(page.locator('[data-pick^="space:"][data-pick-role="lit"]')).toHaveCount(1)
            await expect(page.locator(Chosen)).toHaveCount(0)
            await expect(page.locator('[data-collect-answer]')).toHaveCount(0)
            expect(await askedOn(page)).not.toContain(mine)
            const seen = await plateOf(page)
            await table.showSeat(next)
            await table.settled()
            expect(await plateOf(page)).toBe(seen)
        })

        test('R-4.12.3 another seat’s collection arriving first changes the counts and the band, and this seat’s answers stand', async ({
            page
        }) => {
            const table = await openCollecting(page, Fixture, touch)
            const seat = await page.evaluate(() => window.feudumFixture.seat)
            const mine = await mineOn(page)
            const [, , serf, , last] = await page.evaluate(() => window.feudumFixture.host.order)
            await table.showSeat('spectator')
            await table.settled()
            await expect.poll(() => bandNames(page)).toHaveLength(3)
            await table.showSeat(seat)
            await table.settled()
            await table.boardAtRest()
            await pressChip(table, mine, 'barrel')
            await pressChip(table, mine, 'take')
            const answers = await answersOn(page)
            const plate = await plateOf(page)
            // The first seat rules what this serf tends, so its share comes to the plate.
            const spaceIds = await page.evaluate(
                (id) =>
                    Object.entries(window.feudumFixture.host.state.spaces)
                        .filter(
                            ([, { serf: tends, landscape }]) => tends?.playerId === id && landscape
                        )
                        .map(([spaceId]) => spaceId),
                serf
            )
            await table.another(serf, { type: ActionType.CollectLandscapes, spaceIds })
            await table.boardAtRest()
            expect(await answersOn(page)).toEqual(answers)
            await expect(chipOf(page, mine)).toHaveCount(0)
            await expect.poll(() => plateOf(page)).not.toBe(plate)
            await expect(page.locator('[data-table-header]')).toContainText('Your turn')
            const other = (await askedOn(page)).find((spaceId) => spaceId !== mine) ?? ''
            await pressChip(table, other, 'leave')
            const name = await page.evaluate((id) => window.feudumSession.getPlayerName(id), last)
            await expect.poll(() => bandNames(page)).toEqual([name])
        })
    })
}
