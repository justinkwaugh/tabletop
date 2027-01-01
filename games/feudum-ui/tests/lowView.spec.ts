import type { Locator, Page } from '@playwright/test'
import { assertExists, type BoundingBox } from '@tabletop/common'
import { expect, test } from './errorWatch.js'
import { boxOf, reach } from './helpers.js'
import { ZoomRow } from './locators.js'
import { mapPlace } from './mapPlace.js'
import { expectPressable, meets } from './pressable.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

/** In a view 210 px high, or 181. */
const Sizes = [
    { width: 812, height: 375 },
    { width: 667, height: 375 }
] as const
const WritLeast = 56
/** In px. */
const ShortTail = 16

type Name = Parameters<typeof openFixture>[1]

const Popups: readonly { fixture: Name; card?: string }[] = [
    { fixture: 'cards-improve-town', card: 'Improve' },
    { fixture: 'cards-improve-farm', card: 'Improve' },
    { fixture: 'cards-improve-two-farms', card: 'Improve' },
    { fixture: 'cards-migrate', card: 'Migrate' },
    { fixture: 'setup-pawn' }
]

const inside = (box: BoundingBox, frame: BoundingBox) =>
    box.x >= frame.x - 0.5 &&
    box.y >= frame.y - 0.5 &&
    box.x + box.width <= frame.x + frame.width + 0.5 &&
    box.y + box.height <= frame.y + frame.height + 0.5

const apart = (a: BoundingBox, b: BoundingBox) =>
    Math.hypot(
        Math.max(0, a.x - b.x - b.width, b.x - a.x - a.width),
        Math.max(0, a.y - b.y - b.height, b.y - a.y - a.height)
    )

async function litAt(page: Page, fixture: Name, card?: string): Promise<ScenarioTable> {
    await openFixture(page, fixture)
    const table = new ScenarioTable(page, true)
    if (card) {
        await table.playCard(card)
    }
    await table.settled()
    await table.boardAtRest()
    return table
}

const viewOf = (page: Page) => page.locator('[data-board-view]')

const litSpaces = (page: Page): Promise<string[]> =>
    page
        .locator('[data-board-surface] [data-pick^="space:"][data-pick-role="lit"]')
        .evaluateAll((lit) => lit.map((pick) => pick.getAttribute('data-pick') ?? ''))

const pressedAt = (writ: Locator) =>
    writ.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect()
        const root = element.getRootNode()
        const top =
            root instanceof Document
                ? root.elementFromPoint(x + width / 2, y + height / 2)
                : undefined
        const face = top?.closest('button.face')
        return face?.closest('[data-writ-offer]')?.getAttribute('data-writ-offer')
    })

/** In px. */
const SideChip = { near: 38, far: 82 } as const
/** R-3.15 */
const RepeatPeeks = 20

async function expectBesideCard(
    table: ScenarioTable,
    kind: string,
    chips: readonly { chip: Locator; left?: number; right?: number }[]
): Promise<void> {
    const card = await boxOf(table.page.locator(`[data-played-place="${kind}"]`))
    const presses: BoundingBox[] = [await boxOf(table.page.locator(`[data-played-card="${kind}"]`))]
    for (const { chip, left, right } of chips) {
        const { x, y, width, height } = await boxOf(chip)
        expect(y + height / 2).toBeCloseTo(card.y + card.height / 2, 0)
        if (left !== undefined) {
            expect(card.x - x).toBeCloseTo(left, 0)
        }
        if (right !== undefined) {
            expect(x + width - card.x - card.width).toBeCloseTo(right, 0)
        }
        const box = { x, y, width, height }
        expect(presses.some((other) => meets(box, other))).toBe(false)
        presses.push(box)
        await expectPressable(table, chip)
    }
}

for (const viewport of Sizes) {
    test.describe(`Contract, Phone layout: held sideways at ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, hasTouch: true, isMobile: true })

        for (const { fixture, card } of Popups) {
            test(`Contract, Pick conventions: ${fixture}: by every lit space the popup is whole in the view, off the plate, Undo and the zoom row, over nothing else lit`, async ({
                page
            }) => {
                test.slow()
                await litAt(page, fixture, card)
                const spaces = await litSpaces(page)
                expect(spaces.length).toBeGreaterThan(0)
                const covers: Record<string, string[]> = {}
                for (const space of spaces) {
                    const table = await litAt(page, fixture, card)
                    await table.pressPick(space)
                    await expect(table.popup()).toBeVisible()
                    await table.boardAtRest(table.popup())
                    const popup = await boxOf(table.popup())
                    expect(inside(popup, await boxOf(viewOf(page))), space).toBe(true)
                    expect(meets(popup, await boxOf(page.locator('[data-own-plate]')))).toBe(false)
                    expect(meets(popup, await boxOf(page.locator(ZoomRow))), space).toBe(false)
                    for (const undo of await table.undo().all()) {
                        expect(meets(popup, await boxOf(undo)), space).toBe(false)
                    }
                    const under = await table.litUnderPopup()
                    if (under.length > 0) {
                        covers[space] = under
                    }
                }
                expect(covers).toEqual({})
            })
        }

        test('Contract, Pick conventions: Migrate: the popup stands by its space, its tail short', async ({
            page
        }) => {
            const table = await litAt(page, 'cards-migrate', 'Migrate')
            const space = 'space:space.desert.3'
            await table.pressPick(space)
            await table.boardAtRest(table.popup())
            const popup = await boxOf(table.popup())
            const ring = await boxOf(table.pick(space))
            expect(apart(popup, ring)).toBeLessThanOrEqual(ShortTail)
            expect(popup.y + popup.height, 'level with its space').toBeGreaterThanOrEqual(
                ring.y + ring.height / 2
            )
        })

        for (const [fixture, writs] of [
            ['cards-explore', 3],
            ['cards-explore-five', 5],
            ['cards-explore-six', 6]
        ] as const) {
            test(`Contract, Playing a card: ${writs} writs are whole in the view with no scroll, the zoom row aside until one is kept`, async ({
                page
            }) => {
                const table = await litAt(page, fixture)
                await expect(page.locator(ZoomRow)).toBeVisible()
                await table.playCard('Explore')
                const fan = page.locator('[data-writ-fan] [data-writ-offer]')
                await expect(fan).toHaveCount(writs)
                await table.settled()
                await expect(page.locator(ZoomRow)).toBeHidden()
                const view = await boxOf(viewOf(page))
                for (const writ of await fan.all()) {
                    const face = writ.locator('> button')
                    const box = await boxOf(face)
                    expect(inside(box, view)).toBe(true)
                    expect(box.width).toBeGreaterThanOrEqual(WritLeast)
                    expect(await pressedAt(writ)).toBe(await writ.getAttribute('data-writ-offer'))
                    const magnifier = writ.locator('[data-enlarge]')
                    await expectPressable(table, magnifier)
                    for (const press of [face, magnifier]) {
                        const { across, down } = await reach(press)
                        expect(across).toBeGreaterThanOrEqual(43)
                        expect(down).toBeGreaterThanOrEqual(43)
                    }
                }
                await expect(page.locator('[data-writ-fan][data-view-scrolls]')).toHaveCount(0)
                await table.press(fan.first().locator('> button'))
                await expect(fan).toHaveCount(0)
                await expect(page.locator(ZoomRow)).toBeVisible()
            })
        }

        for (const { held, fixture, cards } of [
            { held: 'the iron', fixture: 'cards-explore', cards: undefined },
            { held: 'no iron and a tile', fixture: 'cards-explore-two-tiles', cards: undefined },
            {
                held: 'no iron and a tile, a second card beside it',
                fixture: 'cards-sulfur-explore-tiles',
                cards: ['explore', 'tax']
            }
        ] as const) {
            test(`R-3.10.2, Contract, Playing a card: with ${held}, Shovels & Swords stands left of the played card and its cross right of it, each a finger’s press, over no writ and no other card`, async ({
                page
            }) => {
                const table = await litAt(page, fixture)
                await (cards ? table.playTwoCards(...cards) : table.playCard('Explore'))
                await table.press(
                    page.locator('[data-writ-fan] [data-writ-offer] > button').first()
                )
                const chip = page.locator('[data-played-shovels]')
                const cross = page.locator('[data-played-decline]')
                await expect(chip).toBeVisible()
                await table.settled()
                const standClear = async () => {
                    await expectBesideCard(table, 'explore', [
                        { chip, left: SideChip.near },
                        { chip: cross, right: SideChip.near }
                    ])
                    const beside = page.locator(
                        '[data-writ-offer], [data-writs-fold], [data-pay-box], [data-played-card]:not([data-played-card="explore"])'
                    )
                    // None is read while it still comes or goes.
                    await table.boardAtRest(beside)
                    const others = await beside.all()
                    expect(others.length).toBeGreaterThan(0)
                    for (const one of [chip, cross]) {
                        const { across, down } = await reach(one)
                        expect(across).toBeGreaterThanOrEqual(43)
                        expect(down).toBeGreaterThanOrEqual(43)
                        for (const other of others) {
                            expect(meets(await boxOf(one), await boxOf(other))).toBe(false)
                        }
                    }
                }
                await standClear()
                if (fixture !== 'cards-explore') {
                    await table.press(chip)
                    await expect(page.locator('button[data-tile-pays]')).toHaveCount(2)
                    await standClear()
                }
            })
        }

        test('Contract, Playing a card: a Tax’s scroll leaves the map the size it was, its pieces as large at every width', async ({
            page
        }) => {
            const table = await litAt(page, 'cards-tax-plain')
            const { table: before } = await mapPlace(table)
            await table.startCard('Tax')
            const scroll = page.locator('[data-tax-scroll]')
            await expect(scroll).toBeVisible()
            await table.boardAtRest(scroll)
            const { table: after } = await mapPlace(table)
            expect(after.width).toBeCloseTo(before.width, 1)
            expect(inside(await boxOf(scroll), await boxOf(viewOf(page)))).toBe(true)
            const place = scroll.locator('[data-tax-place]').first()
            for (const piece of await place.locator(':scope > svg').all()) {
                expect((await boxOf(piece)).width).toBeCloseTo(24, 0)
            }
            await expect(place.locator(':scope > span')).toHaveCSS('font-size', '18px')
        })

        test('S48 R-3.3, R-4.4-H1, Contract, Playing a card: the send of a second card a tile pays for stands at its left, level with its middle', async ({
            page
        }) => {
            const table = await litAt(page, 'short-two-cards')
            await table.playTwoCards('tax', 'migrate')
            await table.pressPick('space:space.desert.3')
            await table.boardAtRest()
            await table.press(page.locator('button[data-tile-pays]').last())
            await table.press(table.popupRowStarting('Monk'))
            await expect(table.cardSend()).toBeVisible()
            await table.settled()
            await expectBesideCard(table, 'migrate', [
                { chip: table.cardSend(), left: SideChip.near }
            ])
        })

        test('S23 R-3.15.2, Contract, Playing a card: Déjà Vu and its cross stand left of the replayed card and the Repeat under it, Forfeit at its right', async ({
            page
        }) => {
            const table = await litAt(page, 'cards-repeat', 'Repeat')
            await table.replay('Explore')
            const dejaVu = page.locator('[data-played-deja-vu]')
            await expect(dejaVu).toBeVisible()
            await table.settled()
            await expectBesideCard(table, 'explore', [
                { chip: dejaVu, left: RepeatPeeks + SideChip.far },
                {
                    chip: page.locator('[data-played-decline]'),
                    left: RepeatPeeks + SideChip.near
                },
                { chip: table.forfeit(), right: SideChip.near }
            ])
        })

        test('R-3.1, Contract, The hand: the king stands whole between the carousel and the pouch, clear of the dots', async ({
            page
        }) => {
            const table = await litAt(page, 'hands-first-saltpeter')
            await table.pickHand('tax', 'conquer', 'move', 'explore')
            await table.handAtRest()
            await table.boardAtRest(table.king())
            await expect(table.king()).toBeInViewport({ ratio: 1 })
            const king = await boxOf(table.king())
            // The row cuts its cards off at its ends.
            const carousel = await boxOf(page.locator('[data-hand-row]'))
            const pouch = await boxOf(page.locator('[data-hand-side]'))
            expect(king.x).toBeGreaterThanOrEqual(carousel.x + carousel.width)
            expect(king.x + king.width).toBeLessThanOrEqual(pouch.x)
            for (const dot of await page.locator('[data-dot]').all()) {
                expect(meets(king, await boxOf(dot))).toBe(false)
            }
        })

        test('Contract, Full screen: while the writs stand the plus and the minus are gone, and Exit is clear of them', async ({
            page
        }) => {
            const table = await litAt(page, 'cards-explore-six')
            await table.press(page.getByRole('button', { name: 'Enter full screen' }))
            await table.boardAtRest()
            await table.playCard('Explore')
            const fan = page.locator('[data-writ-fan] [data-writ-offer]')
            await expect(fan).toHaveCount(6)
            await table.settled()
            for (const name of ['Zoom in', 'Zoom out']) {
                await expect(page.getByRole('button', { name })).toHaveCount(0)
            }
            const exit = page.getByRole('button', { name: 'Exit full screen' })
            await expect(exit).toHaveCount(1)
            for (const writ of await fan.all()) {
                expect(meets(await boxOf(writ), await boxOf(exit))).toBe(false)
            }
            await table.press(exit)
            await expect(exit).toHaveCount(0)
            await expect(fan).toHaveCount(6)
            await expect(page.locator(ZoomRow)).toBeHidden()
        })

        test('Contract, The hand: the cards to choose from stand close under the map', async ({
            page
        }) => {
            await litAt(page, 'hands-both')
            const view = await boxOf(viewOf(page))
            const tops = await page
                .locator('[data-hand-card]')
                .evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().y))
            const [top] = tops.toSorted((a, b) => a - b)
            assertExists(top, 'cards to choose from')
            expect(top - view.y - view.height).toBeGreaterThanOrEqual(0)
            expect(top - view.y - view.height).toBeLessThanOrEqual(12)
        })
    })
}

for (const viewport of [{ width: 375, height: 812 }, ...Sizes]) {
    test.describe(`Contract, Writs in the hand: a phone at ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, hasTouch: true, isMobile: true })

        test('S19 R-3.10.2 Shovels & Swords: the writ kept first goes on to the writs’ back with its number as two more are dealt', async ({
            page
        }) => {
            const table = await litAt(page, 'cards-explore', 'Explore')
            const fan = page.locator('[data-writ-fan] [data-writ-offer]')
            await table.press(fan.first().locator('> button'))
            const kept = page.locator('[data-kept-writs] [data-writ-offer]')
            await expect(kept).toHaveCount(1)
            await table.press(page.locator('[data-played-shovels]'))
            await expect(fan).toHaveCount(2)
            await expect(kept).toHaveCount(0)
            await expect(page.locator('[data-writs-fold="folded"] [data-writs-count]')).toHaveText(
                '1'
            )
        })
    })
}
