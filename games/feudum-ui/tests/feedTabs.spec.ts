import { expect, test, type Page } from '@playwright/test'
import { assertExists } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { faultsOf, FeedStands, FeedTableSizes, groundOf } from './feedGround.js'
import { boxOf, Target } from './helpers.js'
import { edgeGlow, mapPlace } from './mapPlace.js'
import { expectPressable, expectTargetSize, meets } from './pressable.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'
import { raisedFace, raisedWrit, raiseWrit } from './writSteps.js'

async function opened(page: Page, fixture: string, touch: boolean): Promise<ScenarioTable> {
    await openFixture(page, fixture)
    const table = new ScenarioTable(page, touch)
    await table.boardAtRest(page.locator(FeedStands))
    return table
}

const sentBy = (page: Page) =>
    page.evaluate(
        (type) => window.feudumFixture.host.actions.filter((action) => action.type === type),
        ActionType.Nourish
    )

async function heldOn(page: Page): Promise<{ food: number; wine: number }> {
    const food = page.locator('[data-plate-cell="good:food"] [data-plate-number]')
    const wine = await page.locator('[data-barrel="p1"]').getAttribute('data-sulfur')
    return {
        food: (await food.count()) > 0 ? Number(await food.innerText()) : 0,
        wine: Number(wine)
    }
}

const hungry = (page: Page) => page.locator('[data-pick^="pawn:p1:"][data-pick-role="lit"]')

async function answer(table: ScenarioTable, feed: string): Promise<number> {
    const way = table.page.locator(`[data-feed="${feed}"]:enabled`).first()
    const pawn = Number(
        await way.evaluate((button) =>
            button.closest('[data-feed-pawn]')?.getAttribute('data-feed-pawn')
        )
    )
    await table.press(way)
    await table.boardAtRest()
    return pawn
}

for (const { name, use } of FeedTableSizes) {
    test.describe(name, () => {
        test.use(use)
        const touch = 'hasTouch' in use

        for (const fixture of [
            'nourish-choice',
            'nourish-fed',
            'nourish-tile',
            'nourish-crowded',
            'nourish-writs'
        ]) {
            test(`S53 R-4.10.1 ${fixture}: tabs clear of each other, of a hungry pawn, the zoom and the band; each press whole; the map keeps its size`, async ({
                page
            }) => {
                const table = await opened(page, fixture, touch)
                const { scale } = await mapPlace(table)
                const first = await groundOf(page)
                expect(first.stands.length).toBeGreaterThan(0)
                const ways = page.locator('[data-feed]')
                await expectPressable(table, ways)
                if (touch) {
                    await expectTargetSize(table, page.locator('[data-feed]:enabled'))
                    for (const way of await ways.all()) {
                        const { width, height } = await boxOf(way)
                        expect(Math.round(Math.min(width, height))).toBeGreaterThanOrEqual(Target)
                    }
                }
                for (const feed of ['food', fixture === 'nourish-fed' ? 'food' : 'wine', 'any']) {
                    expect(faultsOf(await groundOf(page))).toEqual([])
                    expect((await mapPlace(table)).scale).toBeCloseTo(scale, 4)
                    if (feed !== 'any') {
                        await answer(table, feed)
                    }
                }
            })
        }

        for (const [fixture, boxes, rows] of [
            ['nourish-pair', 1, 2],
            ['nourish-three', 1, 3],
            ['nourish-neighbours', 1, 2]
        ] as const) {
            test(`S53 ${fixture}: one box a space, a row a pawn, each named; a press answers that pawn alone`, async ({
                page
            }) => {
                const table = await opened(page, fixture, touch)
                expect(faultsOf(await groundOf(page))).toEqual([])
                const shared = page.locator('[data-feed-stand="box"]')
                await expect(shared).toHaveCount(boxes)
                const pawns = shared.locator('[data-feed-pawn]')
                expect(await pawns.count()).toBeGreaterThanOrEqual(rows)
                const names = await pawns.evaluateAll((all) =>
                    all.map((row) => row.getAttribute('aria-label') ?? '')
                )
                expect(
                    names.every((row) =>
                        /^\w+ at the (second|third) forest from the left$/.test(row)
                    )
                ).toBe(true)
                const before = await boxOf(shared)
                const second = pawns.nth(1)
                const n = await second.getAttribute('data-feed-pawn')
                await table.press(second.locator('[data-feed="food"]'))
                await expect(page.locator(`[data-feed-pawn="${n}"]`)).toHaveAttribute(
                    'data-feed-answer',
                    'food'
                )
                await expect(page.locator('[data-feed-answer]')).toHaveCount(1)
                await expect(page.locator(`[data-feed-pawn="${n}"] [data-feed]`)).toHaveCount(0)
                expect(await boxOf(shared)).toEqual(before)
                await expect(hungry(page)).toHaveCount(2)
                expect(await sentBy(page)).toEqual([])
                await table.press(
                    page.locator(`[data-pick="pawn:p1:${n}"] [role="button"]`).first()
                )
                await expect(page.locator('[data-feed-answer]')).toHaveCount(0)
                await expect(hungry(page)).toHaveCount(3)
            })
        }

        test('Contract, Round end: two quick presses on an answer in a box pawns share take it once', async ({
            page
        }) => {
            const table = await opened(page, 'nourish-three', touch)
            const row = page.locator('[data-feed-stand="box"] [data-feed-pawn]').first()
            const n = await row.getAttribute('data-feed-pawn')
            const box = await boxOf(row.locator('[data-feed="food"]'))
            const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
            for (let press = 0; press < 2; press += 1) {
                await (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y))
            }
            await table.settled()
            await expect(page.locator(`[data-feed-pawn="${n}"]`)).toHaveAttribute(
                'data-feed-answer',
                'food'
            )
            await expect(hungry(page)).toHaveCount(2)
        })

        test('S53 R-4.10.1 three presses send one Nourish, two send none; the plate and barrel say what is left, and Undo gives it back', async ({
            page
        }) => {
            const table = await opened(page, 'nourish-choice', touch)
            expect(await heldOn(page)).toEqual({ food: 1, wine: 1 })
            await answer(table, 'food')
            await expect.poll(() => heldOn(page)).toEqual({ food: 0, wine: 1 })
            await answer(table, 'wine')
            await expect.poll(() => heldOn(page)).toEqual({ food: 0, wine: 0 })
            expect(await sentBy(page)).toEqual([])
            await table.press(table.undo())
            await expect.poll(() => heldOn(page)).toEqual({ food: 0, wine: 1 })
            await table.press(table.undo())
            await expect.poll(() => heldOn(page)).toEqual({ food: 1, wine: 1 })
            await expect(hungry(page)).toHaveCount(3)
            const home = await answer(table, 'unfed')
            const drinks = await answer(table, 'wine')
            const fed = await answer(table, 'food')
            await expect(page.locator(FeedStands)).toHaveCount(0)
            const [sent, ...more] = await sentBy(page)
            expect(more).toEqual([])
            expect(sent).toMatchObject({
                unfed: [home],
                wineFed: [drinks],
                metadata: { foodFed: [fed] }
            })
        })

        test('Contract, Pick conventions: an answered pawn’s ring is picked, a hungry one’s is not; pressed, it asks again', async ({
            page
        }) => {
            const table = await opened(page, 'nourish-choice', touch)
            const fed = await answer(table, 'food')
            const pawn = page.locator(`[data-pick="pawn:p1:${fed}"]`)
            await expect(pawn).toHaveAttribute('data-pick-role', 'picked')
            await expect(hungry(page)).toHaveCount(2)
            await expect(hungry(page).locator('[data-pick-core]')).toHaveCount(0)
            await table.panTo(pawn)
            await table.press(pawn.locator('[role="button"]').first())
            await expect(pawn).toHaveAttribute('data-pick-role', 'lit')
            await expect.poll(() => heldOn(page)).toEqual({ food: 1, wine: 1 })
            await expect(page.locator(`[data-feed-pawn="${fed}"] [data-feed="food"]`)).toBeEnabled()
        })

        if (touch) {
            test('Contract, Pick conventions: an answered pawn alone on its space asks again under a whole finger', async ({
                page
            }) => {
                const table = await opened(page, 'nourish-choice', touch)
                const fed = await answer(table, 'food')
                const pawn = page.locator(`[data-pick="pawn:p1:${fed}"]`)
                await table.panTo(pawn)
                const press = pawn.locator('[role="button"]').first()
                await expectTargetSize(table, press)
                const box = await boxOf(press)
                await page.touchscreen.tap(box.x + 2, box.y + box.height / 2)
                await expect(pawn).toHaveAttribute('data-pick-role', 'lit')
            })
        }

        test('Contract, Writs in the hand: a writ raised while its seat feeds stands with no tab by it, and the map and the answers are as they were', async ({
            page
        }) => {
            const table = await opened(page, 'nourish-writs', touch)
            await answer(table, 'food')
            const drawn = async () => ({
                map: await mapPlace(table),
                rings: await page
                    .locator('[data-pick^="pawn:p1:"]')
                    .evaluateAll((all) => all.map((one) => one.getAttribute('data-pick-role'))),
                held: await heldOn(page)
            })
            const before = await drawn()
            const stands = await page.locator(FeedStands).count()
            expect(stands).toBeGreaterThan(0)

            await raiseWrit(table, 'writ.mandate.5')
            await table.boardAtRest()
            await expect(page.locator(FeedStands)).toHaveCount(0)
            expect(await drawn()).toEqual(before)

            await table.press(raisedFace(table))
            await expect(raisedWrit(table)).toHaveCount(0)
            await table.boardAtRest()
            await expect(page.locator(FeedStands)).toHaveCount(stands)
            expect(await drawn()).toEqual(before)
            expect(faultsOf(await groundOf(page))).toEqual([])
            expect(await sentBy(page)).toEqual([])
        })

        test('Contract, Phone layout: in full screen a feeding seat’s writs take nothing of the map, and each tab stands clear and takes its press', async ({
            page
        }) => {
            const table = await opened(page, 'nourish-writs', touch)
            await expect(page.locator('[data-mat-of]')).toHaveCount(1)
            await table.press(page.getByRole('button', { name: 'Enter full screen' }))
            await table.boardAtRest(page.locator(FeedStands))
            await expect(page.locator('[data-mat-of], [data-foot-covered]')).toHaveCount(0)
            const ways = page.locator(`${FeedStands} [data-feed]`)
            expect(await ways.count()).toBeGreaterThan(0)
            await expectPressable(table, ways)
            expect(faultsOf(await groundOf(page))).toEqual([])
        })

        test('Contract, Pick framing: a press that leaves none asked for in view brings the next to it', async ({
            page
        }) => {
            const table = await opened(page, 'nourish-choice', touch)
            for (const feed of ['food', 'wine']) {
                const stands = page.locator(FeedStands)
                expect(await stands.count()).toBeGreaterThan(0)
                const { view } = await groundOf(page)
                for (const stand of await stands.all()) {
                    expect(meets(await boxOf(stand), view)).toBe(true)
                }
                const glows = await edgeGlow(table).count()
                const seen = await page.locator('[data-feed-pawn]').count()
                expect(seen + glows).toBeGreaterThanOrEqual(Math.min(2, await hungry(page).count()))
                await answer(table, feed)
            }
            await expect(page.locator('[data-feed-pawn]')).toHaveCount(1)
        })

        test('S53 R-4.10-H4 the band: “Your turn” while the seat is asked, then who still feeds in turn order, Undo beside it', async ({
            page
        }) => {
            const table = await opened(page, 'nourish-crowded', touch)
            const band = page.locator('[data-table-header]')
            await expect(band).toContainText('Your turn')
            const others = (await table.activeSeats()).filter((playerId) => playerId !== 'p1')
            for (const feed of ['food', 'wine', 'unfed']) {
                await answer(table, feed)
            }
            await expect(page.locator(FeedStands)).toHaveCount(0)
            const names = await page.evaluate(
                (ids) => ids.map((id) => window.feudumSession.getPlayerName(id)),
                others
            )
            const chips = table.headerWaiting().locator('[data-waiting-seat]')
            await expect(chips).toHaveCount(others.length)
            expect(
                await chips.evaluateAll((all) =>
                    all.map((chip) => chip.getAttribute('data-waiting-seat'))
                )
            ).toEqual(names)
            expect(
                await chips.evaluateAll((all) => all.map((chip) => chip.getAttribute('title')))
            ).toEqual(names)
            const letters = chips.locator('[aria-hidden]')
            const sideways = touch && use.viewport.width > use.viewport.height
            expect(await letters.allTextContents()).toEqual(
                sideways ? names.map((full) => full[0]) : []
            )
            const bar = await boxOf(band)
            for (const chip of await chips.all()) {
                const { x, y, width, height } = await boxOf(chip)
                expect(y + height).toBeLessThanOrEqual(bar.y + bar.height)
                expect(x + width).toBeLessThanOrEqual(bar.x + bar.width)
            }
            await expect(band).not.toContainText('Feeding')
            await expect(table.undo()).toBeVisible()
        })
    })
}

test('Contract, Animation plan: the last pawn’s meal has landed before the progress die rolls in', async ({
    page
}) => {
    const table = await opened(page, 'nourish-choice', false)
    await answer(table, 'food')
    await answer(table, 'unfed')
    const way = page.locator('[data-feed="wine"]:enabled').first()
    await way.evaluate((button) => {
        const frames: string[] = []
        const read = () => {
            // A copy that has landed waits unseen for the next state.
            const meal = [...document.querySelectorAll('[data-flight-row="goods"]')].some(
                (copy) => getComputedStyle(copy).visibility === 'visible'
            )
                ? 'meal'
                : ''
            const die = document.querySelector('[data-token="die"]') ? 'die' : ''
            const now = [meal, die].filter(Boolean).join(' and ')
            if (now && frames.at(-1) !== now) {
                frames.push(now)
            }
            button.ownerDocument.body.dataset.seen = frames.join(', then ')
            requestAnimationFrame(read)
        }
        requestAnimationFrame(read)
    })
    await way.click()
    await expect(page.locator('body')).toHaveAttribute('data-seen', 'meal, then die')
})

test('S53 R-4.10.2 wine’s press says it feeds this round and the next, at no strength', async ({
    page
}) => {
    await opened(page, 'nourish-choice', false)
    const wine = page.locator('[data-feed="wine"]').first()
    await expect(wine).toHaveAccessibleName(
        /^Wine for the .+: fed this round and the next, no strength while drunk$/
    )
})

test('S53 R-4.10-H3 every hungry pawn can be the one sent home', async ({ page }) => {
    for (const index of [0, 1, 2]) {
        const table = await opened(page, 'nourish-choice', false)
        const cross = page.locator('[data-feed="unfed"]').nth(index)
        await expect(cross).toBeEnabled()
        await table.press(cross)
        // The seat was short of one: no other may go.
        await expect(page.locator('[data-feed="unfed"]:enabled')).toHaveCount(0)
        await expect(page.locator('[data-pick^="pawn:p1:"][data-pick-role="leaving"]')).toHaveCount(
            1
        )
    }
})

test('S53 R-4.10.2 a pawn whose wine still feeds it has no ring, no tab and no cross', async ({
    page
}) => {
    await opened(page, 'nourish-wined', false)
    await expect(hungry(page)).toHaveCount(2)
    await expect(page.locator('[data-feed-pawn]')).toHaveCount(2)
    const drunk = await page.evaluate(
        () => window.feudumSession.gameState.getPlayerState('p1').pawns.find(({ wine }) => wine)?.n
    )
    assertExists(drunk, 'One pawn drank its wine a round ago')
    await expect(page.locator(`[data-feed-pawn="${drunk}"]`)).toHaveCount(0)
})
