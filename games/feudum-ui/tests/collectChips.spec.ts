import { expect, test, type Page } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import {
    Asked,
    askedOn,
    Chip,
    chipOf,
    collectionsSent,
    landscapeOf,
    mineOn,
    openCollecting,
    pressChip,
    Stand
} from './collecting.js'
import { boxOf, Target } from './helpers.js'
import { mapPlace } from './mapPlace.js'
import { expectPressable, expectTargetSize, meets } from './pressable.js'
import type { ScenarioTable } from './scenarioTable.js'

/** R-4.3.4, R-4.12.3 */
const touched = { hasTouch: true, isMobile: true }
const Sizes = [
    { name: '1440x900', use: { viewport: { width: 1440, height: 900 } } },
    { name: '1280x800', use: { viewport: { width: 1280, height: 800 } } },
    { name: '375x812', use: { viewport: { width: 375, height: 812 }, ...touched } },
    { name: '390x844', use: { viewport: { width: 390, height: 844 }, ...touched } },
    { name: '812x375', use: { viewport: { width: 812, height: 375 }, ...touched } },
    { name: '667x375', use: { viewport: { width: 667, height: 375 }, ...touched } }
] as const

const Fixtures = [
    'dawn-collect',
    'dawn-collect-mine',
    'dawn-collect-close',
    'dawn-collect-five'
] as const

interface Named {
    readonly name: string
    readonly box: BoundingBox
}

interface Ground {
    readonly view: BoundingBox
    readonly stands: readonly Named[]
    readonly kept: readonly Named[]
}

function groundOf(page: Page): Promise<Ground> {
    return page.locator('div[data-game-ui]').evaluate((game, askedOf): Ground => {
        const drawn = (shape: Element) => {
            const { x, y, width, height } = shape.getBoundingClientRect()
            return { x, y, width, height }
        }
        const all = (selector: string) =>
            [...game.querySelectorAll(selector)].map((shape) => ({
                name: selector,
                box: drawn(shape)
            }))
        const asked = [...game.querySelectorAll(askedOf)]
        const view = game.querySelector('[data-board-view]')
        if (!view) {
            throw new Error('The board has a view')
        }
        return {
            view: drawn(view),
            stands: all('[data-collect-stand]'),
            kept: [
                ...asked.flatMap((pick) => {
                    const spaceId = (pick.getAttribute('data-pick') ?? '').replace('space:', '')
                    const lit = pick.getAttribute('data-pick-role') === 'lit'
                    return [
                        ...(lit
                            ? all(
                                  `[data-pick="space:${spaceId}"] > :is(rect, circle):first-of-type`
                              )
                            : []),
                        ...(lit ? all(`[data-world="landscape:${spaceId}"]`) : [])
                    ]
                }),
                ...all('[aria-label^="Zoom"]'),
                ...all('[data-table-header]'),
                ...all('[data-mat-writ], [data-writs-fold]')
            ]
        }
    }, Asked)
}

function faultsOf({ view, stands, kept }: Ground): string[] {
    return stands.flatMap(({ box }, index) => [
        ...[...kept, ...stands.slice(index + 1)]
            .filter((other) => meets(box, other.box))
            .map((other) => `chip ${index} meets ${other.name}`),
        ...(box.x < view.x ||
        box.y < view.y ||
        box.x + box.width > view.x + view.width ||
        box.y + box.height > view.y + view.height
            ? [`chip ${index} is past the view`]
            : [])
    ])
}

async function readOn(page: Page, spaceId: string) {
    const chip = chipOf(page, spaceId)
    const barrel = chip.locator('[data-collect-barrel]')
    return {
        plate: Number(await chip.locator('[data-collect-gets]').innerText()),
        barrel: (await barrel.count()) > 0 ? Number(await barrel.innerText()) : undefined
    }
}

async function heldOn(page: Page, good: string): Promise<{ plate: number; barrel: number }> {
    const cell = page.locator(`[data-plate-cell="good:${good}"] [data-plate-number]`)
    const barrel = await page.locator('[data-barrel="p1"]').getAttribute('data-sulfur')
    return {
        plate: (await cell.count()) > 0 ? Number(await cell.innerText()) : 0,
        barrel: Number(barrel)
    }
}

const open = (page: Page) => page.locator('[data-pick^="space:"][data-pick-role="lit"]')

async function answerRest(table: ScenarioTable, press: 'take' | 'leave'): Promise<void> {
    while ((await open(table.page).count()) > 0) {
        const target = await open(table.page).first().getAttribute('data-pick')
        await pressChip(table, (target ?? '').replace('space:', ''), press)
    }
}

for (const { name, use } of Sizes) {
    test.describe(name, () => {
        test.use(use)
        const touch = 'hasTouch' in use

        for (const fixture of Fixtures) {
            test(`S55 R-4.12.3 ${fixture}: chips whole, clear of each other, of a landscape asked about, the zoom and the band; the map keeps its size`, async ({
                page
            }) => {
                const table = await openCollecting(page, fixture, touch)
                const { scale } = await mapPlace(table)
                await expect(open(page)).toHaveCount(2)
                const asked = await askedOn(page)
                await expect(page.locator('[data-action-panel] [data-primary]')).toHaveCount(0)
                for (const [index, spaceId] of asked.entries()) {
                    const { stands } = await groundOf(page)
                    expect(stands.length).toBeGreaterThan(0)
                    expect(faultsOf(await groundOf(page))).toEqual([])
                    const presses = page.locator('[data-collect]')
                    await expectPressable(table, presses)
                    if (touch) {
                        await expectTargetSize(table, page.locator('[data-collect]:enabled'))
                        for (const press of await presses.all()) {
                            const { width, height } = await boxOf(press)
                            expect(Math.round(Math.min(width, height))).toBeGreaterThanOrEqual(
                                Target
                            )
                        }
                    }
                    await pressChip(table, spaceId, 'take')
                    // The last answer sends them, and the next step frames the table its own way.
                    if (index < asked.length - 1) {
                        expect((await mapPlace(table)).scale).toBeCloseTo(scale, 4)
                    }
                }
                await expect(page.locator(Stand)).toHaveCount(0)
            })
        }

        if (use.viewport.height > use.viewport.width) {
            test('S55 an upright phone slides aside to where two wide chips stand apart, each by its landscape', async ({
                page
            }) => {
                await openCollecting(page, 'dawn-collect-mine', touch)
                await expect(page.locator('[data-collect-stand="tab"]')).toHaveCount(2)
                expect(faultsOf(await groundOf(page))).toEqual([])
            })
        }

        test('S55 R-4.3.4 a chip says what the seat gets and the ruler’s share, and each press is named', async ({
            page
        }) => {
            const table = await openCollecting(page, 'dawn-collect', touch)
            for (const spaceId of await askedOn(page)) {
                if ((await chipOf(page, spaceId).count()) === 0) {
                    await table.panTo(landscapeOf(page, spaceId))
                }
                const chip = chipOf(page, spaceId)
                await expect(chip.locator('[data-collect-gets]')).toHaveText('+5')
                await expect(chip.locator('[data-collect-toll]')).toHaveText('1')
                await expect(chip.locator('[data-collect-barrel]')).toHaveCount(0)
                await expect(chip.locator('[data-collect="take"]')).toHaveAccessibleName(
                    /^Collect 5 .+ at .+ · 1 to the ruler$/
                )
                await expect(chip.locator('[data-collect="leave"]')).toHaveAccessibleName(
                    /^Leave .+$/
                )
            }
        })

        test('S55 R-4.3.4 take one and leave one sends one Action with that one space', async ({
            page
        }) => {
            const table = await openCollecting(page, 'dawn-collect', touch)
            const [taken, left] = await askedOn(page)
            await pressChip(table, taken, 'take')
            await expect(landscapeOf(page, taken)).toHaveAttribute('data-pick-role', 'picked')
            await expect(chipOf(page, taken)).toHaveCount(0)
            expect(await collectionsSent(page)).toEqual([])
            await pressChip(table, left, 'leave')
            const [sent, ...more] = await collectionsSent(page)
            expect(more).toEqual([])
            expect(sent).toMatchObject({ spaceIds: [taken] })
        })

        test('S55 R-4.3.4 a landscape left dims under a thin ring; both left sends one Action with none', async ({
            page
        }) => {
            const table = await openCollecting(page, 'dawn-collect', touch)
            const [first, second] = await askedOn(page)
            const drawn = page.locator(`[data-world="landscape:${first}"]`)
            await expect(drawn.locator('[data-dim-veil]')).toHaveCount(0)
            await pressChip(table, first, 'leave')
            await expect(landscapeOf(page, first)).toHaveAttribute('data-pick-role', 'leaving')
            await expect(drawn.locator('[data-dim-veil]').first()).toBeAttached()
            await expect(
                page.locator(`[data-world="landscape:${second}"] [data-dim-veil]`)
            ).toHaveCount(0)
            await pressChip(table, second, 'leave')
            const [sent, ...more] = await collectionsSent(page)
            expect(more).toEqual([])
            expect(sent).toMatchObject({ spaceIds: [] })
            expect(sent).not.toHaveProperty('sulfurToBarrel')
        })

        test('S55 R-4.10.2 the barrel takes one more each press, up to its room, then none; what the chip shows is what is sent', async ({
            page
        }) => {
            const table = await openCollecting(page, 'dawn-collect-five', touch)
            const mine = await mineOn(page)
            const held = await heldOn(page, 'sulfur')
            const kept = (await readOn(page, mine)).plate
            for (const count of [1, 2, 0, 1, 2]) {
                await pressChip(table, mine, 'barrel')
                expect(await readOn(page, mine)).toEqual({ plate: kept - count, barrel: count })
            }
            await pressChip(table, mine, 'take')
            await expect
                .poll(() => heldOn(page, 'sulfur'))
                .toEqual({ plate: held.plate + kept - 2, barrel: held.barrel + 2 })
            await answerRest(table, 'leave')
            const [sent] = await collectionsSent(page)
            expect(sent).toMatchObject({ spaceIds: [mine], sulfurToBarrel: 2 })
            await expect
                .poll(() => heldOn(page, 'sulfur'))
                .toEqual({ plate: held.plate + kept - 2, barrel: held.barrel + 2 })
        })

        test('S55 R-4.10.2 two mines share the barrel’s room: a chip offers what the other left', async ({
            page
        }) => {
            const table = await openCollecting(page, 'dawn-collect-close', touch)
            const [one, other] = await askedOn(page)
            await pressChip(table, one, 'barrel')
            await pressChip(table, one, 'barrel')
            await pressChip(table, other, 'barrel')
            expect((await readOn(page, other)).barrel).toBe(1)
            await pressChip(table, other, 'barrel')
            expect((await readOn(page, other)).barrel).toBe(0)
            await pressChip(table, one, 'take')
            await pressChip(table, other, 'barrel')
            await pressChip(table, other, 'take')
            const [sent] = await collectionsSent(page)
            expect(sent).toMatchObject({ sulfurToBarrel: 3 })
        })

        test('Contract, Pick conventions: Undo gives the last answer back, and so does an answered landscape pressed', async ({
            page
        }) => {
            const table = await openCollecting(page, 'dawn-collect-mine', touch)
            const mine = await mineOn(page)
            const held = await heldOn(page, 'sulfur')
            await pressChip(table, mine, 'barrel')
            await pressChip(table, mine, 'take')
            await expect.poll(() => heldOn(page, 'sulfur')).not.toEqual(held)
            await table.press(table.undo())
            await expect(landscapeOf(page, mine)).toHaveAttribute('data-pick-role', 'lit')
            await expect.poll(() => heldOn(page, 'sulfur')).toEqual(held)
            for (const answer of ['take', 'leave'] as const) {
                await pressChip(table, mine, answer)
                const answered = landscapeOf(page, mine)
                await table.panTo(answered)
                const press = answered.locator('[role="button"]').first()
                if (touch) {
                    await expectTargetSize(table, press)
                }
                await table.press(press)
                await expect(answered).toHaveAttribute('data-pick-role', 'lit')
                await expect.poll(() => heldOn(page, 'sulfur')).toEqual(held)
            }
            await pressChip(table, mine, 'take')
            await table.panTo(landscapeOf(page, mine))
            const { x, y, width, height } = await boxOf(
                page.locator(`[data-world="landscape:${mine}"]`)
            )
            await page.mouse.click(x + width / 2, y + height / 2)
            await expect(landscapeOf(page, mine)).toHaveAttribute('data-pick-role', 'lit')
            expect(await collectionsSent(page)).toEqual([])
        })

        test('Contract, Pick conventions: no chip names its space’s number to the eye', async ({
            page
        }) => {
            await openCollecting(page, 'dawn-collect-mine', touch)
            await expect(page.locator(`${Stand} [title]`)).toHaveCount(0)
            await expect(page.locator(`${Stand} button:not([aria-label])`)).toHaveCount(0)
        })

        test('Contract, Pick framing: a press that leaves none asked about in view brings the next to it', async ({
            page
        }) => {
            const table = await openCollecting(page, 'dawn-collect', touch)
            await expect(page.locator(Chip).first()).toBeInViewport()
            const seen = await page.locator(Chip).first().getAttribute('data-collect-space')
            await pressChip(table, seen ?? '', 'take')
            await expect(page.locator(Chip)).toHaveCount(1)
            await expect(page.locator(Chip)).toBeInViewport({ ratio: 0.99 })
        })

        test('S55 R-4.12.3 the band: “Your turn” while the seat is asked, then who still collects in turn order; a watcher’s map is bright, with no ring and no chip', async ({
            page
        }) => {
            const table = await openCollecting(page, 'dawn-collect-five', touch)
            const band = page.locator('[data-table-header]')
            await expect(band).toContainText('Your turn')
            const order = await page.evaluate(() => window.feudumFixture.host.order)
            const [ana, bram, cleo, , esme] = order
            const named = async (...ids: readonly string[]) => {
                const names = await page.evaluate(
                    (all) => all.map((id) => window.feudumSession.getPlayerName(id)),
                    ids
                )
                await expect
                    .poll(() =>
                        table
                            .headerWaiting()
                            .locator('[data-waiting-seat]')
                            .evaluateAll((all) =>
                                all.map((chip) => chip.getAttribute('data-waiting-seat'))
                            )
                    )
                    .toEqual(names)
                const bar = await boxOf(band)
                for (const chip of await table
                    .headerWaiting()
                    .locator('[data-waiting-seat]')
                    .all()) {
                    const { x, y, width, height } = await boxOf(chip)
                    expect(y + height).toBeLessThanOrEqual(bar.y + bar.height)
                    expect(x + width).toBeLessThanOrEqual(bar.x + bar.width)
                }
            }
            await table.showSeat(bram)
            await table.boardAtRest()
            await named(ana, cleo, esme)
            await expect(page.locator(`${Stand}, ${Asked}`)).toHaveCount(0)
            await expect(page.locator('[data-board-surface] [data-dim-veil]')).toHaveCount(0)
            await table.another(cleo, { type: ActionType.CollectLandscapes, spaceIds: [] })
            await named(ana, esme)
            await table.showSeat(ana)
            await table.boardAtRest(page.locator(Stand))
            await answerRest(table, 'leave')
            await named(esme)
            await expect(table.undo()).toBeVisible()
        })

        test('Contract, Round end: a collecting seat’s writs are away, and come back with its hand', async ({
            page
        }) => {
            const table = await openCollecting(page, 'dawn-collect-writs', touch)
            const writs = page.locator('[data-mat-writ], [data-writs-fold], [data-mat-fold]')
            await expect(writs).toHaveCount(0)
            expect(faultsOf(await groundOf(page))).toEqual([])
            for (const spaceId of await askedOn(page)) {
                await expect(writs).toHaveCount(0)
                await pressChip(table, spaceId, 'leave')
            }
            await table.settled()
            await expect(page.locator('[data-bottom-hand]')).toBeVisible()
            await expect(writs).not.toHaveCount(0)
        })
    })
}

// Held sideways two chips by the view's edge have no room apart.
for (const { name, use } of [Sizes[4], Sizes[5]]) {
    test.describe(`one box: ${name}`, () => {
        test.use(use)

        test('Contract, Round end: two quick presses on “take” in a box two landscapes share take it once', async ({
            page
        }) => {
            const table = await openCollecting(page, 'dawn-collect-close', true)
            const box = page.locator('[data-collect-stand="box"]')
            for (let moved = 0; moved < 3 && (await box.count()) === 0; moved += 1) {
                await table.dragView(0, 40)
            }
            await expect(box).toHaveCount(1)
            const [one] = await askedOn(page)
            const { x, y, width, height } = await boxOf(
                chipOf(page, one).locator('[data-collect="take"]')
            )
            for (const wait of [80, 0]) {
                await page.touchscreen.tap(x + width / 2, y + height / 2)
                await page.waitForTimeout(wait)
            }
            await table.boardAtRest()
            await expect(box).toHaveCount(1)
            await expect(landscapeOf(page, one)).toHaveAttribute('data-pick-role', 'picked')
        })
    })
}

test('Contract, Animation plan: a chip’s press flies what it gives to the plate and the ruler’s share to its panel, before anything is sent', async ({
    page
}) => {
    const table = await openCollecting(page, 'dawn-collect-mine', false)
    const mine = await mineOn(page)
    await pressChip(table, mine, 'barrel')
    const flights = await table.flightsOf(() => pressChip(table, mine, 'take'))
    expect(flights.filter((flight) => flight === 'goods: sulfur')).toHaveLength(6)
    await expect(page.locator('[data-flight]')).toHaveCount(0)
    expect(await collectionsSent(page)).toEqual([])
    const [other] = (await askedOn(page)).filter((spaceId) => spaceId !== mine)
    const sent = await table.flightsOf(() => pressChip(table, other, 'leave'))
    expect(sent.filter((flight) => flight === 'goods: sulfur')).toEqual([])
})

for (const { name, use } of [Sizes[0], Sizes[2]]) {
    test.describe(`what flies to the ruler: ${name}`, () => {
        test.use(use)
        const touch = 'hasTouch' in use

        const rulerHolds = async (table: ScenarioTable, ruler: string) => {
            await table.page.waitForTimeout(2000)
            await expect(table.page.locator('[data-flight]')).toHaveCount(0)
            const held = table.page.locator(
                `[data-seat-column] [data-seat-panel="${ruler}"] [data-supply-good="sulfur"]`
            )
            return Number((await held.textContent())?.replace(/\D/g, ''))
        }

        test('Contract, Animation plan: its copy goes as it lands, taken, taken back, left, and as another seat collects', async ({
            page
        }) => {
            const table = await openCollecting(page, 'dawn-collect-five', touch)
            const mine = await mineOn(page)
            const [, ruler, serf] = await page.evaluate(() => window.feudumFixture.host.order)
            const before = await rulerHolds(table, ruler)
            await pressChip(table, mine, 'take')
            expect(await rulerHolds(table, ruler)).toBe(before + 1)
            await table.press(table.undo())
            expect(await rulerHolds(table, ruler)).toBe(before)
            await pressChip(table, mine, 'leave')
            expect(await rulerHolds(table, ruler)).toBe(before)
            await table.press(table.undo())
            await pressChip(table, mine, 'take')
            await table.another(serf, { type: ActionType.CollectLandscapes, spaceIds: [] })
            expect(await rulerHolds(table, ruler)).toBe(before + 1)
        })
    })
}
