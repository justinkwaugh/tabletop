import { expect, test, type Page } from '@playwright/test'
import { boxOf } from './helpers.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'
import { expectPressable, meets } from './pressable.js'
import {
    faultsOf,
    groundOf,
    Haul,
    middle,
    targetOf,
    type Ground,
    type Named
} from './tailedTabs.js'

/** `farms`: how many of the three the view shows any of; the edge glows for the rest. */
const touched = { hasTouch: true, isMobile: true }
const Sizes = [
    { name: '1440x900', use: { viewport: { width: 1440, height: 900 } }, farms: 3 },
    { name: '375x812', use: { viewport: { width: 375, height: 812 }, ...touched }, farms: 1 },
    { name: '390x844', use: { viewport: { width: 390, height: 844 }, ...touched }, farms: 1 },
    { name: '812x375', use: { viewport: { width: 812, height: 375 }, ...touched }, farms: 3 },
    { name: '667x375', use: { viewport: { width: 667, height: 375 }, ...touched }, farms: 1 }
] as const

async function harvested(page: Page, touch: boolean) {
    await openFixture(page, 'cards-harvest-farmer')
    const table = new ScenarioTable(page, touch)
    await table.playCard('Harvest')
    await table.boardAtRest(page.locator(Haul))
    return table
}

for (const { name, use, farms } of Sizes) {
    test.describe(name, () => {
        test.use(use)
        const touch = 'hasTouch' in use

        test('S21 R-3.11 each farm in view has its tab by its ring, clear of what shows, and never a number alone', async ({
            page
        }) => {
            await harvested(page, touch)
            const ground = await groundOf(page)
            expect(ground.counts).toBe(0)
            expect(ground.tabs.filter((tab) => targetOf(tab).startsWith('space:'))).toHaveLength(
                farms
            )
            expect(ground.tabs).toHaveLength(farms + 1)
            expect(faultsOf(ground)).toEqual([])
            await expect(page.locator('[data-chip-tail]')).toHaveCount(farms + 1)
            await expect(
                page.locator('[data-board-surface] [data-chip][aria-label="Harvest 7"]')
            ).toHaveCount(3)
        })

        test('S21 R-3.11 a press on a tab’s middle, its tail or its ring deals that farm', async ({
            page
        }) => {
            await harvested(page, touch)
            const { tabs, rings } = await groundOf(page)
            const farm = tabs.filter((tab) => targetOf(tab).startsWith('space:')).at(-1)
            const ring = rings.find((one) => farm && targetOf(one) === targetOf(farm))
            if (!farm || !ring) {
                throw new Error('A farm has its tab')
            }
            const [tab, own] = [middle(farm.box), middle(ring.box)]
            const run = Math.hypot(own.x - tab.x, own.y - tab.y)
            // Just outside the ring's line, where its tail ends.
            const tip = (ring.box.width / 2 + 3) / run
            const places = {
                tab,
                ring: own,
                tail: { x: own.x + (tab.x - own.x) * tip, y: own.y + (tab.y - own.y) * tip }
            }
            for (const [part, { x, y }] of Object.entries(places)) {
                const table = await harvested(page, touch)
                await (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y))
                await expect(table.popup(), part).toHaveAttribute(
                    'data-board-popup',
                    targetOf(farm)
                )
            }
        })

        test('S21 R-3.11.3 the Farmer’s chip only tells: no press, no cross', async ({ page }) => {
            const table = await harvested(page, touch)
            const chip = page.locator('[data-chip-of^="pawn:"]')
            await expect(chip.locator('[data-chip]')).toHaveAccessibleName('Inspect the Harvest')
            await expect(chip.locator('[data-chip] svg')).toHaveCount(3)
            await expect(chip.locator('[data-chip-press]')).toHaveCount(0)
            await expect(page.locator('[data-board-surface] [data-decline]')).toHaveCount(0)
            const { x, y } = middle(await boxOf(chip.locator('[data-chip] > rect').first()))
            await (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y))
            await expect(table.popup()).toHaveCount(0)
        })
    })
}

const shownIn = ({ view, rings }: Ground) => rings.filter(({ box }) => meets(box, view))

test.describe('a phone as a hand slides the map', () => {
    for (const { name, use } of Sizes.filter((size) => 'hasTouch' in size.use)) {
        for (const slide of [190, -120]) {
            test.describe(`${name}, ${slide} px across`, () => {
                test.use(use)

                test('S21 R-3.11 each farm in view has its tab, or each its number, whole and off its ring at every step', async ({
                    page
                }) => {
                    const table = await harvested(page, true)
                    const faults: string[] = []
                    let numbered = false
                    await table.touchPan(
                        slide,
                        0,
                        async () => {
                            const ground = await groundOf(page)
                            const { tabs, counts } = ground
                            const of = (some: readonly Named[], kind: string) =>
                                new Set(some.map(targetOf).filter((of) => of.startsWith(kind)))
                            faults.push(...faultsOf(ground))
                            // Once turned to numbers they stay so until the map rests.
                            numbered ||= counts > 0
                            const farms = of(shownIn(ground), 'space:')
                            expect(counts).toBe(numbered ? farms.size : 0)
                            expect(of(tabs, 'space:')).toEqual(numbered ? new Set() : farms)
                            expect(of(tabs, 'pawn:')).toEqual(of(shownIn(ground), 'pawn:'))
                        },
                        Math.round(Math.abs(slide) / 24)
                    )
                    expect(faults).toEqual([])
                    await table.boardAtRest(page.locator(Haul))
                    await expect(page.locator('[data-chip="haul-count"]')).toHaveCount(0)
                    const ground = await groundOf(page)
                    expect(new Set(ground.tabs.map(targetOf))).toEqual(
                        new Set(shownIn(ground).map(targetOf))
                    )
                    expect(faultsOf(ground)).toEqual([])
                })
            })
        }
    }
})

test.describe('one farm and no Farmer', () => {
    for (const { name, use } of [
        ...Sizes,
        { name: '1024x768', use: { viewport: { width: 1024, height: 768 }, ...touched } }
    ]) {
        test.describe(name, () => {
            test.use(use)

            test('S20 R-3.11 the same tab at its size, its press a finger’s on a phone', async ({
                page
            }) => {
                const { width, height } = use.viewport
                const phone = Math.min(width, height) < 500
                await openFixture(page, 'cards-harvest-beads')
                const table = new ScenarioTable(page, 'hasTouch' in use)
                await table.playCard('Harvest')
                await table.boardAtRest(page.locator(Haul))
                const ground = await groundOf(page)
                expect(ground.counts).toBe(0)
                expect(ground.tabs).toHaveLength(1)
                expect(faultsOf(ground)).toEqual([])
                const [{ box }] = ground.tabs
                expect(Math.abs(box.width - (phone ? 60 : 138))).toBeLessThanOrEqual(2)
                expect(Math.abs(box.height - (phone ? 34 : 40))).toBeLessThanOrEqual(1)
                const press = page.locator('[data-chip-press]')
                expect((await boxOf(press)).height).toBeGreaterThanOrEqual(43.5)
                await expectPressable(table, press)
                await expectPressable(table, table.lit())
            })
        })
    }
})

test.describe('1024x768, where a farm has no room for its tab', () => {
    test.use({ viewport: { width: 1024, height: 768 }, ...touched })

    test('S21 R-3.11 every farm wears its number alone, and the goods stand once by the Farmer', async ({
        page
    }) => {
        await harvested(page, true)
        const ground = await groundOf(page)
        const lit = ground.rings.filter((ring) => targetOf(ring).startsWith('space:'))
        expect(lit).toHaveLength(3)
        expect(ground.counts).toBe(3)
        expect(ground.tabs.map(targetOf)).toEqual([expect.stringMatching(/^pawn:/)])
        expect(faultsOf(ground)).toEqual([])
        const told = page.locator(Haul)
        await expect(told.locator('svg')).toHaveCount(3)
        await expect(told.locator('[data-chip-total="7"]')).toHaveCount(1)
        const numbers = page.locator('[data-chip="haul-count"]')
        await expect(numbers).toHaveText(['7', '7', '7'])
        await expect(page.locator('[data-played-haul]')).toHaveCount(0)
    })

    test('S21 R-3.11 a press on a number or on its ring deals that farm', async ({ page }) => {
        for (const part of ['[data-chip-press]', 'ring']) {
            const table = await harvested(page, true)
            const number = page.locator('[data-chip-of]:has([data-chip="haul-count"])').last()
            const farm = (await number.getAttribute('data-chip-of')) ?? ''
            const press = await boxOf(number.locator('[data-chip-press]'))
            expect(press.width).toBeGreaterThanOrEqual(43.5)
            const { x, y } = middle(
                part === 'ring'
                    ? await boxOf(page.locator(`[data-pick="${farm}"] > rect`).first())
                    : press
            )
            await page.touchscreen.tap(x, y)
            await expect(table.popup(), part).toHaveAttribute('data-board-popup', farm)
        }
    })
})
