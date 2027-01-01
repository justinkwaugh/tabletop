import type { BoundingBox } from '@tabletop/common'
import { ActionType, type WritId } from '@tabletop/feudum'
import { writName } from '../src/lib/model/writLabels.js'
import { expect, test } from './errorWatch.js'
import { boxOf, reach, Target } from './helpers.js'
import { ZoomRow } from './locators.js'
import { mapPlace } from './mapPlace.js'
import { expectPressable, meets } from './pressable.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'
import {
    bringToMiddle,
    bringWrit,
    deck,
    discardTab,
    foldBack,
    foldedWrits,
    half,
    raiseWrit,
    raisedFace,
    raisedWrit,
    writAt,
    writFramesOf,
    writPress,
    writsHeld,
    writsSentBy
} from './writSteps.js'

const Mandate5 = 'writ.mandate.5'
const Sword = 'writ.mandate.3'
const Charter = 'writ.charter.central-kingdom'
const Mandate4 = 'writ.mandate.4'
const Mandate7 = 'writ.mandate.7'
const Five: readonly WritId[] = [Mandate5, Sword, Charter, Mandate4, Mandate7]
const Mandate8 = 'writ.mandate.8'
const HalfA = 'writ.mandate.5.alt.1'
const Mandate6 = 'writ.mandate.6'
/**
 * R-4.4-H4 Its Farmer's and Merchant's pay at its left, the Alchemist's three vessels at its right.
 */
const ManyWays = 5

/** In px, worked out apart from the code. */
const Raised = { desk: 210, phone: 142 } as const
const RaisedOver = 14
/** A shorter view takes a phone's. */
const RaisedDeskTall = 360
const DeckWide = { desk: 58, phone: 38 } as const
const DeckClear = 6

const isIn = ({ x, y, width, height }: BoundingBox, over: BoundingBox) =>
    meets({ x: x + width / 2 - 0.5, y: y + height / 2 - 0.5, width: 1, height: 1 }, over)

/** Two flights read frame by frame, so the same place to within a frame's way. */
function expectSamePlace(one: BoundingBox, other: BoundingBox) {
    for (const side of ['x', 'y', 'width', 'height'] as const) {
        expect(Math.abs(one[side] - other[side])).toBeLessThan(12)
    }
}

/** docs/hidden-information.md: no face, gap, dot, id or name. */
async function expectNothingOf(table: ScenarioTable) {
    for (const held of Five) {
        await expect(table.page.locator(`[data-writ-face="${held}"]`)).toHaveCount(0)
        await expect(writAt(table, held)).toHaveCount(0)
        await expect(table.page.locator(`[data-writ-dot="${held}"]`)).toHaveCount(0)
    }
    const written = await table.page.locator('.feudum-table').innerHTML()
    for (const held of Five) {
        expect(written).not.toContain(held)
        expect(written).not.toContain(writName(held))
    }
}

const touched = { hasTouch: true, isMobile: true } as const
const Sizes = [
    { width: 1440, height: 900 },
    { width: 1280, height: 800 },
    { width: 1024, height: 768, ...touched },
    { width: 375, height: 812, ...touched },
    { width: 390, height: 844, ...touched },
    { width: 812, height: 375, ...touched },
    { width: 667, height: 375, ...touched }
]

for (const { width, height, ...touch } of Sizes) {
    const isPhone = Math.min(width, height) < 500
    const isSideways = isPhone && width > height
    const isUpright = isPhone && !isSideways
    const isTouched = 'hasTouch' in touch

    test.describe(`${width} x ${height}`, () => {
        test.use({ viewport: { width, height }, ...touch })

        async function opened(page: ScenarioTable['page'], fixture: string) {
            await openFixture(page, fixture)
            const table = new ScenarioTable(page, isTouched)
            await table.settled()
            await table.boardAtRest()
            return table
        }

        test('the board keeps its view and its scale with no writ, three and five: at rest, one raised, a card played', async ({
            page
        }) => {
            const stands = async (fixture: string) => {
                const table = await opened(page, fixture)
                const place = async () => {
                    const { view, scale } = await mapPlace(table)
                    return { view, scale }
                }
                const rest = await place()
                const held = await writsHeld(table)
                if (held.length > 0) {
                    await raiseWrit(table, Mandate5)
                    expect(await place()).toEqual(rest)
                    await table.press(table.undo())
                }
                await bringToMiddle(table, 'tax')
                await table.playCard('Tax')
                return { rest, played: await place() }
            }
            const none = await stands('writs-none')
            expect(await stands('writs-mat')).toEqual(none)
            expect(await stands('writs-five')).toEqual(none)
        })

        test('one writ held leaves the board as it is with none', async ({ page }) => {
            const one = await mapPlace(await opened(page, 'writs-one'))
            const none = await mapPlace(await opened(page, 'writs-none'))
            expect(one.view).toEqual(none.view)
            expect(one.scale).toBe(none.scale)
        })

        test('every writ follows the cards in the one hand, bright, and presses at 44 px where it is touched', async ({
            page
        }) => {
            const table = await opened(page, 'writs-five')
            expect(await writsHeld(table)).toEqual(Five)
            await expect(page.locator('[data-mat], [data-mat-glow]')).toHaveCount(0)
            for (const writId of Five) {
                await bringWrit(table, writId)
                await expectPressable(table, writPress(table, writId))
                await expect(writAt(table, writId).locator('.dark, [data-glow]')).toHaveCount(0)
                if (isTouched) {
                    const { across, down } = await reach(writPress(table, writId))
                    expect(across).toBeGreaterThanOrEqual(Target)
                    expect(down).toBeGreaterThanOrEqual(Target)
                }
            }
        })

        if (!isTouched) {
            test('a desk fans the writs after the cards, 74 px wide and set apart, the pouch last', async ({
                page
            }) => {
                const table = await opened(page, 'writs-five')
                const across = (writId: string) =>
                    writAt(table, writId).evaluate((slot) => {
                        const { x, width } = slot.getBoundingClientRect()
                        return { width: slot.clientWidth, middle: x + width / 2 }
                    })
                const writs = await Promise.all(Five.map(across))
                expect(writs.map(({ width: wide }) => wide)).toEqual([74, 74, 74, 74, 74])
                const lastCard = await boxOf(page.locator('[data-hand-card]').last())
                const first = writs[0]
                const second = writs[1]
                const cards = page.locator('[data-hand-card]')
                const step = (await boxOf(cards.nth(1))).x - (await boxOf(cards.nth(0))).x
                expect(first.middle - (lastCard.x + lastCard.width / 2)).toBeGreaterThan(step + 20)
                expect(second.middle).toBeGreaterThan(first.middle)
                const pouch = await boxOf(page.locator('[data-hand-side]'))
                const last = await boxOf(writAt(table, Mandate7))
                expect(pouch.x).toBeGreaterThan(last.x + last.width)
                const view = page.viewportSize()
                expect(last.y + last.height).toBeLessThanOrEqual(view?.height ?? 0)
            })

            test('the fan with no writ keeps its cards where they were', async ({ page }) => {
                const table = await opened(page, 'writs-none')
                const cards = page.locator('[data-hand-card]')
                await expect(cards).toHaveCount(4)
                const row = await boxOf(page.locator('[data-hand-row]'))
                const boxes = await Promise.all((await cards.all()).map(boxOf))
                const middles = boxes.map(({ x, width: wide }) => x + wide / 2)
                const middle = (middles[0] + middles[3]) / 2
                expect(Math.abs(middle - (row.x + row.width / 2))).toBeLessThan(1)
                expect(await writsHeld(table)).toEqual([])
            })
        } else {
            test('a swipe reaches the writs, each with a square dot of its own', async ({
                page
            }) => {
                const table = await opened(page, 'writs-five')
                await expect(page.locator('[data-hand-dots] [data-dot]')).toHaveCount(4)
                const dots = page.locator('[data-hand-dots] [data-writ-dot]')
                await expect(dots).toHaveCount(5)
                for (const dot of await dots.all()) {
                    await expect(dot).toHaveCSS('border-radius', '1px')
                }
                const row = await boxOf(page.locator('[data-hand-row]'))
                const touchAt = await page.context().newCDPSession(page)
                const y = row.y + row.height / 2
                const from = row.x + row.width / 2
                await touchAt.send('Input.dispatchTouchEvent', {
                    type: 'touchStart',
                    touchPoints: [{ x: from, y }]
                })
                for (const dx of [40, 90, 150, 210, 260]) {
                    await touchAt.send('Input.dispatchTouchEvent', {
                        type: 'touchMove',
                        touchPoints: [{ x: from - Math.min(dx, row.width / 2 - 4), y }]
                    })
                }
                await touchAt.send('Input.dispatchTouchEvent', {
                    type: 'touchEnd',
                    touchPoints: []
                })
                await table.handAtRest()
                const focused = page.locator('[data-hand-row] [data-focus]')
                if (isPhone) {
                    await expect(focused).toHaveAttribute('data-mat-writ', /./)
                }
                await expect(raisedWrit(table)).toHaveCount(0)
            })
        }

        test('R-4.4-H4 a mandate paid five ways stands whole with every tab and its discard, none over another', async ({
            page
        }) => {
            const table = await opened(page, 'writs-many-ways')
            const map = await mapPlace(table)
            await raiseWrit(table, Mandate6)
            const tabs = page.locator('[data-raised-writ] [data-cost-tab]')
            await expect(tabs).toHaveCount(ManyWays)
            const parts = page.locator(
                '[data-raised-card], [data-raised-writ] [data-cost-tab], [data-under-deck]'
            )
            const boxes = await Promise.all((await parts.all()).map(boxOf))
            for (const [at, box] of boxes.entries()) {
                expect(box.x).toBeGreaterThanOrEqual(0)
                expect(box.y).toBeGreaterThanOrEqual(0)
                expect(box.x + box.width).toBeLessThanOrEqual(width)
                expect(box.y + box.height).toBeLessThanOrEqual(height)
                for (const other of boxes.slice(at + 1)) {
                    expect(meets(box, other)).toBe(false)
                }
            }
            const others = [
                page.locator('[data-own-plate]'),
                page.locator(ZoomRow),
                discardTab(table),
                table.undo()
            ]
            const clear = await Promise.all(others.map(boxOf))
            const presses = page.locator('[data-raised-writ] [data-mat-half]')
            await expect(presses).toHaveCount(ManyWays)
            const areas = await Promise.all((await presses.all()).map(boxOf))
            for (const [at, area] of areas.entries()) {
                await expectPressable(table, presses.nth(at))
                for (const other of [...clear, ...areas.slice(at + 1)]) {
                    expect(meets(area, other)).toBe(false)
                }
            }
            await expectPressable(table, discardTab(table))
            const now = await mapPlace(table)
            expect(now.view).toEqual(map.view)
            expect(now.table).toEqual(map.table)
        })

        test('raised, a writ stands whole over the hand with its tabs and its discard, none over another, and no cross', async ({
            page
        }) => {
            const table = await opened(page, 'writs-five')
            const map = await mapPlace(table)
            await raiseWrit(table, Mandate5)
            const parts = page.locator(
                '[data-raised-card], [data-raised-writ] [data-cost-tab], [data-under-deck]'
            )
            await expect(parts).toHaveCount(4)
            const boxes = await Promise.all((await parts.all()).map(boxOf))
            for (const [at, box] of boxes.entries()) {
                expect(box.x).toBeGreaterThanOrEqual(0)
                expect(box.y).toBeGreaterThanOrEqual(0)
                expect(box.x + box.width).toBeLessThanOrEqual(width)
                expect(box.y + box.height).toBeLessThanOrEqual(height)
                for (const other of boxes.slice(at + 1)) {
                    expect(meets(box, other)).toBe(false)
                }
            }
            const card = await boxOf(page.locator('[data-raised-card]'))
            const discard = await boxOf(discardTab(table))
            expect(discard.height).toBeGreaterThanOrEqual(Target)
            if (isSideways) {
                await expect(page.locator('[data-bottom-hand]')).toHaveCount(0)
                expect(discard.x).toBeGreaterThan(card.x + card.width)
                expect(discard.width).toBe(discard.height)
            } else {
                const view = await boxOf(page.locator('[data-board-view]'))
                const isLarge = !isPhone && view.height >= RaisedDeskTall
                expect(card.width).toBe(isLarge ? Raised.desk : Raised.phone)
                expect(discard.width).toBeGreaterThanOrEqual(64)
                expect(discard.y).toBeGreaterThan(card.y + card.height)
                expect(discard.y + discard.height).toBeCloseTo(view.y + view.height - RaisedOver, 0)
                await expect(writPress(table, Mandate5)).toHaveCSS('outline-style', 'dashed')
                await expect(page.locator('[data-hand-card] .dark').first()).toBeVisible()
                await expect(page.locator('[data-dim-veil]')).toHaveCount(0)
            }
            const now = await mapPlace(table)
            expect(now.view).toEqual(map.view)
            expect(now.table).toEqual(map.table)
            if (isPhone) {
                for (const tab of await page.locator('[data-raised-writ] [data-cost-tab]').all()) {
                    const goods = await boxOf(tab.locator('[data-cost-piece]').first())
                    const gives = await boxOf(tab.locator('[data-cost-gives]'))
                    expect((await boxOf(tab)).height).toBeGreaterThanOrEqual(Target)
                    expect(gives.y).toBeGreaterThanOrEqual(goods.y + goods.height)
                }
            }
            await expectPressable(table, discardTab(table))
            await expectPressable(table, half(table, HalfA))
            const zoom = await boxOf(page.locator(ZoomRow))
            for (const box of boxes) {
                expect(meets(box, zoom)).toBe(false)
            }
            // R-4.3.3 Half B wants wood the seat lacks.
            await expect(
                page.locator('[data-raised-writ] [data-cost-tab] [data-cost-short]')
            ).toHaveCount(1)
        })

        test('a second press, its gap and Undo each put a raised writ back and send nothing', async ({
            page
        }) => {
            const table = await opened(page, 'writs-five')
            const lowers = [
                () => raisedFace(table).click({ position: { x: 8, y: 8 } }),
                () => table.press(table.undo()),
                ...(isSideways ? [] : [() => table.press(writPress(table, Charter))])
            ]
            for (const lower of lowers) {
                await raiseWrit(table, Charter)
                // R-4.4.4
                await expect(page.locator('[data-raised-writ] [data-cost-tab]')).toHaveCount(0)
                expect(await writsSentBy(table, lower)).toEqual([])
                await expect(raisedWrit(table)).toHaveCount(0)
                expect(await writsHeld(table)).toEqual(Five)
            }
        })

        for (const [sends, writId] of [
            ['half A', Mandate5],
            ['the discard', Charter]
        ] as const) {
            test(`${sends} sends as it did, and its writ goes under the deck clear of the zoom row`, async ({
                page
            }) => {
                const table = await opened(page, 'writs-five')
                await raiseWrit(table, writId)
                const card = await boxOf(page.locator('[data-raised-card]'))
                await expect(deck(table)).toHaveCount(0)
                const plateAt = (cell: string) =>
                    boxOf(page.locator(`[data-plate-cell="${cell}"]`).first())
                const paid =
                    writId === Mandate5
                        ? {
                              food: await plateAt('good:food'),
                              half: await boxOf(page.locator(`[data-half-drawn="${HalfA}"]`)),
                              shillings: await plateAt('shillings')
                          }
                        : undefined
                let sent: Awaited<ReturnType<typeof writsSentBy>> = []
                const press = writId === Mandate5 ? half(table, HalfA) : discardTab(table)
                const frames = await writFramesOf(table, async () => {
                    sent = await writsSentBy(table, () => table.press(press))
                })
                expect(sent).toEqual([
                    writId === Mandate5
                        ? { type: ActionType.PlayMandate, writId, alternative: HalfA }
                        : { type: ActionType.DiscardWrit, writId, alternative: undefined }
                ])
                const flying = frames.filter(({ writs }) => writs.length > 0)
                expect(flying.length).toBeGreaterThan(5)
                const [start] = flying[0].writs
                expect(
                    Math.abs(start.x + start.width / 2 - (card.x + card.width / 2))
                ).toBeLessThan(card.width / 4)
                expect(Math.abs(start.y - card.y)).toBeLessThan(card.height / 4)
                expect(flying.filter(({ raised }) => raised)).toEqual([])
                expect(frames.flatMap(({ over }) => over)).toEqual([])
                const decks = frames.flatMap((frame) => (frame.deck ? [frame.deck] : []))
                expect(decks.length).toBeGreaterThan(3)
                const zoom = await boxOf(page.locator(ZoomRow))
                for (const { width: wide, y, height: tall } of decks) {
                    expect(wide).toBeCloseTo(isPhone ? DeckWide.phone : DeckWide.desk, 0)
                    expect(y + tall).toBeLessThanOrEqual(zoom.y - DeckClear + 0.5)
                }
                const flown = (row: string) =>
                    frames.flatMap(({ pieces }) => pieces.filter((piece) => piece.row === row))
                if (paid) {
                    // R-4.4.2
                    const [food, coins] = [flown('goods'), flown('shillings')]
                    expect(isIn(food[0], paid.food)).toBe(true)
                    expect(isIn(food[food.length - 1], paid.half)).toBe(true)
                    expect(isIn(coins[coins.length - 1], paid.shillings)).toBe(true)
                } else {
                    expect([...flown('goods'), ...flown('shillings')]).toEqual([])
                }
                const under = flying.at(-1)
                expect(under?.writs[0].face).toBe('Writ back')
                const level = flying.filter(
                    ({ writs: [writ], deck: stands }) =>
                        stands && Math.abs(writ.y - stands.y) < 1 && writ.x > stands.x + 1
                )
                expect(level.length).toBeGreaterThan(1)
                await expect(deck(table)).toHaveCount(0)
                await expect(page.locator('[data-flight-row="writs"]')).toHaveCount(0)
                expect(await writsHeld(table)).toEqual(Five.filter((held) => held !== writId))
            })
        }

        test('with reduced motion a writ goes with no deck and no flight', async ({ page }) => {
            await page.emulateMedia({ reducedMotion: 'reduce' })
            const table = await opened(page, 'writs-five')
            await raiseWrit(table, Charter)
            const frames = await writFramesOf(table, () => table.press(discardTab(table)))
            expect(frames.filter((frame) => frame.deck || frame.writs.length > 0)).toEqual([])
            await expect(writAt(table, Charter)).toHaveCount(0)
        })

        if (!isPhone) {
            test('while a card is played the writs stand flat at the row’s right end, live, each with its magnifier on a desk', async ({
                page
            }) => {
                const table = await opened(page, 'writs-five')
                await table.playCard('Tax')
                expect(await writsHeld(table)).toEqual(Five)
                await expect(page.locator('[data-flat-writs] [data-mat-writ]')).toHaveCount(5)
                await expect(page.locator('[data-mat]')).toHaveCount(0)
                await expect(page.locator('[data-mat-writ] [data-enlarge]')).toHaveCount(
                    isTouched ? 0 : 5
                )
                const card = await boxOf(page.locator('[data-played-card="tax"]'))
                const tops = new Set<number>()
                for (const writId of Five) {
                    const box = await boxOf(writAt(table, writId))
                    tops.add(Math.round(box.y))
                    expect(box.x).toBeGreaterThan(card.x + card.width)
                }
                expect(tops.size).toBe(1)
                await expectPressable(table, page.locator('[data-mat-writ] button.face'))
                await raiseWrit(table, Mandate4)
                expect(await writsSentBy(table, () => table.press(table.undo()))).toEqual([])
                await expect(raisedWrit(table)).toHaveCount(0)
                await expect(page.locator('[data-played-card="tax"]')).toHaveCount(1)
            })
        } else {
            test('with a card played the back opens every writ in its place, and folds to the card with its pick as it was', async ({
                page
            }) => {
                const table = await opened(page, 'writs-five')
                await table.playCard('Migrate')
                await table.boardAtRest()
                const lit = await table.lit().count()
                expect(lit).toBeGreaterThan(0)
                const place = await mapPlace(table)
                await expect(page.locator('[data-writs-count]')).toHaveText('5')
                await expect(page.locator('[data-mat-writ]')).toHaveCount(0)
                await expectPressable(table, foldedWrits(table))
                const sent = await writsSentBy(table, async () => {
                    await table.press(foldedWrits(table))
                    await expect(page.locator('[data-played-card]')).toHaveCount(0)
                    await expect(page.locator('[data-mat-writ]')).toHaveCount(5)
                    const presses = page.locator('[data-mat-writ] button.face')
                    await expectPressable(table, presses)
                    for (const one of await presses.all()) {
                        const box = await boxOf(one)
                        expect(box.width).toBeGreaterThanOrEqual(Target)
                        expect(box.height).toBeGreaterThanOrEqual(Target)
                        expect(box.x).toBeGreaterThanOrEqual(0)
                        expect(box.x + box.width).toBeLessThanOrEqual(width)
                        expect(box.y + box.height).toBeLessThanOrEqual(height)
                    }
                    await expect(discardTab(table)).toHaveCount(0)
                    await expect(table.lit()).toHaveCount(lit)
                    const open = await mapPlace(table)
                    expect(open.view).toEqual(place.view)
                    expect(open.table).toEqual(place.table)

                    await table.press(writPress(table, Mandate4))
                    await expect(raisedWrit(table)).toHaveAttribute('data-raised-writ', Mandate4)
                    await expectPressable(table, discardTab(table))
                    await table.press(raisedFace(table))
                    await expect(raisedWrit(table)).toHaveCount(0)

                    if (isSideways) {
                        const [writ, back] = await Promise.all([
                            boxOf(writAt(table, Mandate4)),
                            boxOf(foldBack(table))
                        ])
                        expect(back.height).toBeCloseTo(writ.height, 0)
                    }
                    await table.press(foldBack(table))
                })
                expect(sent).toEqual([])
                await expect(page.locator('[data-played-card="migrate"]')).toHaveCount(1)
                await expect(foldedWrits(table)).toHaveCount(1)
                await expect(table.lit()).toHaveCount(lit)
                const now = await mapPlace(table)
                expect(now.view).toEqual(place.view)
                expect(now.scale).toBe(place.scale)
            })
        }

        if (isUpright) {
            test('the back stands at the map’s right foot over a played card, clear of the zoom row', async ({
                page
            }) => {
                const table = await opened(page, 'writs-five')
                await table.playCard('Tax')
                const view = await boxOf(page.locator('[data-board-view]'))
                const back = await boxOf(foldedWrits(table))
                expect(back.y + back.height).toBeLessThanOrEqual(view.y + view.height + 1)
                expect(back.x + back.width).toBeGreaterThan(view.x + view.width - 24)
                expect(meets(back, await boxOf(page.locator(ZoomRow)))).toBe(false)
            })
        }

        test('another seat sees a count: no face, no name, no gap, and one flight whichever writ goes', async ({
            page
        }) => {
            const seen = async (writId: string) => {
                const table = await opened(page, 'writs-five')
                await table.showSeat('p2')
                await table.boardAtRest()
                await expectNothingOf(table)
                const isFolded = (await foldedWrits(table).count()) > 0
                if (isFolded) {
                    await table.press(foldedWrits(table))
                }
                expect(await writsHeld(table)).toEqual([Mandate8])
                await expectNothingOf(table)
                if (isFolded) {
                    await table.press(foldBack(table))
                }
                const counted = async () => {
                    const theirs = await table.seatPanel('p1')
                    const counts = await theirs
                        .locator('[data-writ-count]')
                        .evaluateAll((all) => all.map((one) => one.getAttribute('data-writ-count')))
                    await table.closeSeatPanel()
                    return counts
                }
                const before = await counted()
                await table.boardAtRest()
                const frames = await writFramesOf(table, () =>
                    table.another('p1', {
                        type: ActionType.DiscardWrit,
                        writId,
                        outOfTurn: true,
                        sequenced: true
                    })
                )
                const flown = frames.flatMap(({ writs }) => writs)
                // R-4.4-H8 The holder's discard is a back to every other seat.
                expect([...new Set(flown.map(({ face }) => face))]).toEqual(['Writ back'])
                expect(frames.flatMap(({ over }) => over)).toEqual([])
                await expect(deck(table)).toHaveCount(0)
                expect([before, await counted()]).toEqual([['5'], ['4']])
                await expectNothingOf(table)
                const [first] = frames.flatMap((frame) => (frame.deck ? [frame.deck] : []))
                expect(first).toBeDefined()
                return { deck: first, from: flown[0], to: flown[flown.length - 1] }
            }
            const charter = await seen(Charter)
            const mandate = await seen(Mandate7)
            expect(mandate.deck).toEqual(charter.deck)
            expectSamePlace(mandate.from, charter.from)
            expectSamePlace(mandate.to, charter.to)
        })

        test('on one screen for all seats the next seat finds nothing of a writ the last left raised', async ({
            page
        }) => {
            // R-4.4.4 Three held, so no discard is asked before the turn passes.
            const table = await opened(page, 'writs-mat')
            await page.evaluate(() => window.feudumFixture.showAll())
            await table.settled()
            await table.boardAtRest()
            await table.playCard('Tax')
            await raiseWrit(table, Mandate5)
            await expect(page.locator('[data-writs-open]')).toHaveCount(isUpright ? 1 : 0)
            await page.evaluate(() => window.feudumSession.forfeitTurnCard())
            await table.settled()
            await table.boardAtRest()
            await expect(raisedWrit(table)).toHaveCount(0)
            await expect(page.locator('[data-writs-open]')).toHaveCount(0)
            await expectNothingOf(table)
            expect(await writsHeld(table)).toEqual([Mandate8])
            if (isPhone) {
                await table.playCard('Tax')
                await expect(foldedWrits(table)).toHaveCount(1)
                await expect(page.locator('[data-writs-open]')).toHaveCount(0)
            }
        })

        if (isPhone) {
            test('the phone turned with a writ raised keeps it raised, and the board as it is with none', async ({
                page
            }) => {
                const turnedWith = async (writId?: string) => {
                    await page.setViewportSize({ width, height })
                    const table = await opened(page, 'writs-five')
                    if (writId) {
                        await raiseWrit(table, writId)
                    }
                    await page.setViewportSize({ width: height, height: width })
                    // A phone turned upright shows the players list; the table is a slide right.
                    await page.locator('[data-board-view]').scrollIntoViewIfNeeded()
                    await table.boardAtRest()
                    return table
                }
                const rest = await mapPlace(await turnedWith())
                const table = await turnedWith(Mandate5)
                await expect(raisedWrit(table)).toHaveAttribute('data-raised-writ', Mandate5)
                await expectPressable(table, discardTab(table))
                expect((await mapPlace(table)).view).toEqual(rest.view)
            })
        }

        if (isSideways) {
            test('in full screen a writ raised leaves the map, and what the hand covers of it, as they were', async ({
                page
            }) => {
                const table = await opened(page, 'writs-five')
                await table.press(page.getByRole('button', { name: 'Enter full screen' }))
                await expect(page.locator('dialog:modal')).toHaveCount(1)
                const covered = page.locator('[data-board-view]')
                await expect(covered).toHaveAttribute('data-foot-covered', /./)
                const before = await covered.getAttribute('data-foot-covered')
                const rest = await mapPlace(table)
                await raiseWrit(table, Mandate5)
                expect(await mapPlace(table)).toEqual(rest)
                await expect(covered).toHaveAttribute('data-foot-covered', before ?? '')
            })
        }
    })
}

/** Its table's column may be narrower than a desk's writ with a tab each side. */
for (const { width, height } of [
    { width: 744, height: 1133 },
    { width: 768, height: 1024 },
    { width: 820, height: 1180 }
]) {
    test.describe(`${width} x ${height}`, () => {
        test.use({ viewport: { width, height }, ...touched })

        for (const [fixture, writId, pieces] of [
            ['writs-many-ways', Mandate6, [1, 1, 1, 1, 1]],
            ['writs-many-ways-east', Mandate8, [1, 1, 1]],
            ['writs-five', Mandate5, [2, 3]],
            ['writs-five', Mandate4, [2, 2]],
            ['writs-five', Mandate7, [4, 5]]
        ] as const) {
            test(`raised, a writ stands whole in the board's view with its tabs: ${fixture}, ${writId}`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                await table.settled()
                await table.boardAtRest()
                const map = await mapPlace(table)
                await raiseWrit(table, writId)
                const parts = page.locator(
                    '[data-raised-card], [data-raised-writ] [data-cost-tab], [data-under-deck]'
                )
                const view = await boxOf(page.locator('[data-board-view]'))
                const boxes = await Promise.all((await parts.all()).map(boxOf))
                expect(boxes.length).toBeGreaterThanOrEqual(4)
                for (const [at, box] of boxes.entries()) {
                    expect(box.x).toBeGreaterThanOrEqual(view.x)
                    expect(box.x + box.width).toBeLessThanOrEqual(view.x + view.width)
                    for (const other of boxes.slice(at + 1)) {
                        expect(meets(box, other)).toBe(false)
                    }
                }
                expect((await boxOf(page.locator('[data-raised-card]'))).width).toBe(Raised.desk)
                const tabs = await page.locator('[data-raised-writ] [data-cost-tab]').all()
                const shown = await Promise.all(
                    tabs.map(async (tab) => {
                        const within = await boxOf(tab)
                        const drawn = await tab.locator('[data-cost-piece]').all()
                        const each = await Promise.all(drawn.map(boxOf))
                        return each.filter((piece) => isIn(piece, within)).length
                    })
                )
                expect(shown.toSorted()).toEqual(pieces)
                for (const press of await page
                    .locator('[data-raised-writ] :is([data-mat-half], [data-mat-half-short])')
                    .all()) {
                    expect((await boxOf(press)).height).toBeGreaterThanOrEqual(Target)
                }
                for (const press of await page
                    .locator('[data-raised-writ] [data-mat-half]')
                    .all()) {
                    await expectPressable(table, press)
                }
                expect(await mapPlace(table)).toEqual(map)
            })
        }
    })
}
