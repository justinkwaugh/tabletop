import { expect, test, type Locator, type Page } from '@playwright/test'
import { ActionType } from '@tabletop/feudum'
import { holds } from '../src/lib/model/boxes.js'
import { faultsOf, FeedStands, FeedTableSizes, groundOf } from './feedGround.js'
import { reach, Target } from './helpers.js'
import { mapPlace } from './mapPlace.js'
import { expectPressable, meets } from './pressable.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'
import { lowerWrit, raisedWrit, raiseWrit } from './writSteps.js'

/** R-4.3.3 */
const feeding = (page: Page) => page.locator('button[data-tile-pays]')
const brings = (page: Page, good: 'food' | 'sulfur') =>
    page.locator(`button[data-tile-brings="${good}"]`)
const payBox = (page: Page) => page.locator('[data-pay-box]')
const tilesPressed = (page: Page) =>
    feeding(page).evaluateAll((all) =>
        all
            .map((tile) => /, (\d+) held$/.exec(tile.getAttribute('aria-label') ?? ''))
            .reduce((sum, named) => sum + Number(named?.[1] ?? 1), 0)
    )
const goods = (page: Page) => page.locator('[data-plate-goods]')
const way = (page: Page, feed: string) => page.locator(`[data-feed="${feed}"]`)

const nourishes = (page: Page) =>
    page.evaluate(
        (type) => window.feudumFixture.host.actions.filter((action) => action.type === type),
        ActionType.Nourish
    )

async function opened(page: Page, fixture: string, touch: boolean): Promise<ScenarioTable> {
    await openFixture(page, fixture)
    const table = new ScenarioTable(page, touch)
    await table.boardAtRest(page.locator(FeedStands))
    return table
}

/** To the px. */
const tabsOf = (page: Page) =>
    page
        .locator(FeedStands)
        .evaluateAll((all) => all.map((tab) => JSON.stringify(tab.getBoundingClientRect())))

async function press(table: ScenarioTable, target: Locator): Promise<void> {
    await table.press(target)
    await table.boardAtRest()
}

for (const { name, use } of FeedTableSizes) {
    test.describe(name, () => {
        test.use(use)
        const touch = 'hasTouch' in use

        const placeOf = async (table: ScenarioTable) => {
            const { scale, table: drawn } = await mapPlace(table)
            return { scale: scale.toFixed(4), x: Math.round(drawn.x), y: Math.round(drawn.y) }
        }

        for (const [fixture, tiles] of [
            ['nourish-one-tile', 1],
            ['nourish-tile', 2],
            ['nourish-no-sulfur', 2],
            ['nourish-either', 2],
            ['nourish-pair-tiles', 3],
            ['nourish-many-tiles', 6]
        ] as const) {
            test(`R-4.3.3 ${fixture}: each tile that could feed takes a press, clear of the tabs and the hungry pawns; asked, answered and fed, nothing moves`, async ({
                page
            }) => {
                const table = await opened(page, fixture, touch)
                const rest = await placeOf(table)
                await expect(payBox(page)).toHaveCount(touch ? 1 : 0)
                await expect.poll(() => tilesPressed(page)).toBe(tiles)
                await expectPressable(table, feeding(page))
                if (touch) {
                    await expect(payBox(page)).toBeInViewport({ ratio: 1 })
                    for (const tile of await feeding(page).all()) {
                        const { across, down } = await reach(tile)
                        expect(Math.min(across, down)).toBeGreaterThanOrEqual(Target)
                    }
                }
                expect(faultsOf(await groundOf(page))).toEqual([])
                const stood = await tabsOf(page)

                await press(table, feeding(page).first())
                // With no sulfur left it brings none, to drink or to keep.
                const wine = fixture !== 'nourish-no-sulfur'
                await expect(goods(page).locator('button')).toHaveCount(wine ? 6 : 4)
                await expectPressable(table, goods(page).locator('button'))
                expect(await tabsOf(page)).toEqual(stood)
                expect(faultsOf(await groundOf(page))).toEqual([])
                expect(await placeOf(table)).toEqual(rest)
                await press(table, page.locator(`[data-plate-good="${wine ? 'barrel' : 'food'}"]`))
                await expect(goods(page)).toHaveCount(0)
                await expect(brings(page, wine ? 'sulfur' : 'food')).toHaveCount(1)
                expect(faultsOf(await groundOf(page))).toEqual([])
                expect(await placeOf(table)).toEqual(rest)
                const seen = await page.locator('[data-feed-pawn]').count()
                await press(table, way(page, wine ? 'wine' : 'food').first())
                expect(faultsOf(await groundOf(page))).toEqual([])
                // The view goes on to those out of it once none in it is left to ask for.
                if (seen > 1) {
                    expect(await placeOf(table)).toEqual(rest)
                }
                expect(await nourishes(page)).toEqual([])
            })
        }

        test('R-4.3.3, R-4.10.2 asked which good, a press on it brings that one: a barrel on every open tab for wine; Undo goes back a press at a time', async ({
            page
        }) => {
            const table = await opened(page, 'nourish-either', touch)
            await press(table, way(page, 'food').first())
            await expect(way(page, 'wine')).toHaveCount(0)
            await expect(way(page, 'food').and(page.locator(':enabled'))).toHaveCount(0)
            const tile = feeding(page).first()
            await press(table, tile)
            await expect(tile).toHaveAttribute('aria-expanded', 'true')
            await expect(tile).not.toHaveAttribute('aria-pressed')
            await expect(goods(page).locator('button')).toHaveCount(6)
            await press(table, page.locator('[data-plate-good="barrel"]'))
            await expect(tile).toHaveAttribute('data-tile-brings', 'sulfur')
            const open = await page.locator('[data-feed-pawn]').count()
            await expect(way(page, 'wine').and(page.locator(':enabled'))).toHaveCount(open)
            await press(table, table.undo())
            await expect(tile).not.toHaveAttribute('data-tile-brings')
            await expect(way(page, 'wine')).toHaveCount(0)
            await press(table, tile)
            await press(table, table.undo())
            await expect(goods(page)).toHaveCount(0)
            await press(table, tile)
            await press(table, tile)
            await expect(goods(page)).toHaveCount(0)
        })

        test('R-4.3.3, R-4.10.1 a tile’s food feeds a pawn at its own press; the tile pressed again comes off and asks for that pawn anew', async ({
            page
        }) => {
            const table = await opened(page, 'nourish-tile', touch)
            const bringFood = async () => {
                await press(table, feeding(page).first())
                await press(table, page.locator('[data-plate-good="food"]'))
                await expect(brings(page, 'food')).toHaveCount(1)
            }
            const hungry = page.locator('[data-pick^="pawn:p1:"][data-pick-role="lit"]')
            await press(table, way(page, 'food').first())
            await bringFood()
            await expect(hungry).toHaveCount(2)
            await press(table, way(page, 'food').and(page.locator(':enabled')).first())
            await expect(hungry).toHaveCount(1)
            await press(table, brings(page, 'food'))
            await expect(brings(page, 'food')).toHaveCount(0)
            await expect(hungry).toHaveCount(2)
            await bringFood()
            await press(table, way(page, 'food').and(page.locator(':enabled')).first())
            await press(table, way(page, 'wine').and(page.locator(':enabled')).first())
            await expect(page.locator(FeedStands)).toHaveCount(0)
            await expect(payBox(page)).toHaveCount(0)
            await expect(feeding(page)).toHaveCount(0)
            const [sent, ...more] = await nourishes(page)
            expect(more).toEqual([])
            expect(sent).toMatchObject({ wildTiles: [{ good: 'food' }] })
        })

        test('Contract, Round end: the goods a tile asks of never look like a pawn’s tab: no gold rim, no tail, no cross', async ({
            page
        }) => {
            const table = await opened(page, 'nourish-either', touch)
            await press(table, feeding(page).first())
            const rimOf = (target: Locator) =>
                target.evaluate((box) => getComputedStyle(box).borderTopColor)
            const asked = touch ? payBox(page) : page.locator('[data-plate-goods-box]')
            const grey = await asked.evaluate((box) => {
                const swatch = document.createElement('i')
                swatch.style.color = 'var(--feudum-text-muted)'
                box.append(swatch)
                const { color } = getComputedStyle(swatch)
                swatch.remove()
                return color
            })
            expect(await rimOf(asked)).toBe(grey)
            await expect(goods(page).locator('[data-feed]')).toHaveCount(0)
            expect(
                await goods(page)
                    .locator('button')
                    .evaluateAll((all) => all.map((good) => good.dataset.plateGood))
            ).toEqual(['food', 'barrel', 'saltpeter', 'sulfur', 'iron', 'wood'])
            await expect(goods(page).locator('[data-good-feeds]')).toHaveCount(2)
            await expect(goods(page).locator('[data-goods-line]')).toHaveCount(1)
        })

        test('Contract, Round end: beside the room for a tile’s goods no hungry pawn is cut by the view’s edge', async ({
            page
        }) => {
            await opened(page, 'nourish-pair-tiles', touch)
            const { view, hungry } = await groundOf(page)
            const cut = hungry.filter(({ box }) => meets(view, box) && !holds(view, box))
            expect(cut).toEqual([])
        })

        test('R-4.3.3, R-4.4-H1 a tile spent for iron while the seat is short goes to its supply at once; the pawns wait, and Undo brings it back', async ({
            page
        }) => {
            const table = await opened(page, 'nourish-one-tile', touch)
            // The tile's box gone, the view may show a pawn that had no room for its tab.
            const hungry = page.locator('[data-pick^="pawn:p1:"][data-pick-role="lit"]')
            const asked = await hungry.count()
            expect(asked).toBeGreaterThan(0)
            await press(table, feeding(page).first())
            await press(table, page.locator('[data-plate-good="iron"]'))
            await expect(feeding(page)).toHaveCount(0)
            await expect(goods(page)).toHaveCount(0)
            await expect(page.locator('[data-plate-cell="good:iron"]')).toHaveAttribute(
                'data-plate-count',
                '1'
            )
            await expect(hungry).toHaveCount(asked)
            expect(await nourishes(page)).toEqual([])
            await press(table, table.undo())
            await expect(feeding(page)).toHaveCount(1)
        })

        test('R-4.4.2, R-4.4-H1 a mandate raised while a tile asks which good: the tiles pay its short wood and ask nothing; lowered, the question stands again', async ({
            page
        }) => {
            const table = await opened(page, 'nourish-writs-tiles', touch)
            await press(table, feeding(page).first())
            await expect(goods(page).locator('button')).toHaveCount(6)
            await expectPressable(table, goods(page).locator('button'))
            expect(faultsOf(await groundOf(page))).toEqual([])
            const asked = await placeOf(table)

            await raiseWrit(table, 'writ.mandate.5')
            await table.boardAtRest()
            await expect(goods(page)).toHaveCount(0)
            await expect(feeding(page)).toHaveCount(2)
            await expect(feeding(page).first()).toHaveAccessibleName(/ tile pays 1 wood$/)
            await expectPressable(table, feeding(page))

            await lowerWrit(table)
            await table.boardAtRest()
            await expect(goods(page).locator('button')).toHaveCount(6)
            expect(faultsOf(await groundOf(page))).toEqual([])
            expect(await placeOf(table)).toEqual(asked)

            await raiseWrit(table, 'writ.mandate.5')
            await press(table, feeding(page).first())
            await expect(raisedWrit(table)).toHaveCount(0)
            await expect(goods(page)).toHaveCount(0)
            await expect(feeding(page)).toHaveCount(1)
            await expect(feeding(page)).toHaveAccessibleName(/ or another good$/)
            expect(faultsOf(await groundOf(page))).toEqual([])
            expect(await nourishes(page)).toEqual([])
        })

        test('Contract, Round end: a pawn answered and a tile brought, then a good for the supply: every answer is asked again, and Undo brings the tile back alone', async ({
            page
        }) => {
            const table = await opened(page, 'nourish-either', touch)
            await press(table, way(page, 'food').first())
            await press(table, feeding(page).first())
            await press(table, goods(page).locator('[data-plate-good="food"]'))
            await expect(brings(page, 'food')).toHaveCount(1)
            const lit = page.locator('[data-pick^="pawn:p1:"][data-pick-role="lit"]')
            const picked = page.locator('[data-pick^="pawn:p1:"][data-pick-role="picked"]')
            await expect(picked).toHaveCount(1)

            await press(table, feeding(page).last())
            await press(table, goods(page).locator('[data-plate-good="iron"]'))
            await expect(picked).toHaveCount(0)
            await expect(lit).toHaveCount(3)
            await expect(brings(page, 'food')).toHaveCount(0)
            await expect(feeding(page)).toHaveCount(1)

            await press(table, table.undo())
            await expect(feeding(page)).toHaveCount(2)
            await expect(brings(page, 'food')).toHaveCount(0)
            await expect(picked).toHaveCount(0)
            await expect(lit).toHaveCount(3)
            expect(await nourishes(page)).toEqual([])
        })
    })
}

test.describe('a low desk, 1280x640, its northern pawns by the plate', () => {
    test.use({ viewport: { width: 1280, height: 640 } })

    for (const fixture of ['nourish-one-tile', 'nourish-many-tiles']) {
        test(`Contract, Round end: no tab moves as a tile asks which good, with ${fixture}`, async ({
            page
        }) => {
            const table = await opened(page, fixture, false)
            const stood = await tabsOf(page)
            await press(table, feeding(page).first())
            await expect(goods(page)).toHaveCount(1)
            expect(await tabsOf(page)).toEqual(stood)
            await press(table, table.undo())
            await expect(goods(page)).toHaveCount(0)
            expect(await tabsOf(page)).toEqual(stood)
        })
    }
})
