import type { Locator } from '@playwright/test'
import { assertExists, type BoundingBox, type Point } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { ZoomRow } from './locators.js'
import {
    chipSizeOn,
    expectFramed,
    expectPressable,
    expectTargetSize,
    meets,
    shapeOf
} from './pressable.js'
import { boardsPrinted, NoPrint } from './printedBoards.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'
import { lowerWrit, raisedWrit, raiseWrit } from './writSteps.js'

const Finger = { hasTouch: true, isMobile: true } as const
const Phones = [
    { viewport: { width: 375, height: 812 }, ...Finger },
    { viewport: { width: 390, height: 844 }, ...Finger },
    { viewport: { width: 812, height: 375 }, ...Finger },
    { viewport: { width: 667, height: 375 }, ...Finger }
] as const
const Wide = [
    { viewport: { width: 1440, height: 900 }, hasTouch: false, isMobile: false },
    { viewport: { width: 1024, height: 768 }, ...Finger }
] as const

const Master = 'reeve:guild.merchant.track.master'
const Journeyman = 'reeve:guild.merchant.track.journeyman'

const grown = ({ page }: ScenarioTable) => page.locator('[data-guild-grown="merchant"]')
const offers = ({ page }: ScenarioTable) => page.locator('[data-pick^="reeve:"]')
const place = (table: ScenarioTable) => offers(table).locator(':scope > rect[role="button"]')
const chipPress = (table: ScenarioTable) => offers(table).locator('[data-chip-press]')
const cross = (table: ScenarioTable) => offers(table).locator('[data-decline] [role="button"]')
const onTable = ({ page }: ScenarioTable) =>
    page.locator('[data-board-surface] :is([data-pick^="reeve:"], [data-pick-under^="reeve:"])')
const small = ({ page }: ScenarioTable, guild: string) =>
    page.locator(`[data-board-surface] [data-guild-board="${guild}"]`)

/** R-3.16.1 */
async function openPair(table: ScenarioTable, fn: 'pull' | 'push'): Promise<void> {
    await table.playCard('Guild')
    await table.pressPick('guild:merchant')
    await table.boardAtRest(table.grownGuild().first())
    await table.openOnGrown(fn)
    await table.grown(table.page.locator('[data-guild-pair="picked"]'))
}

async function push(table: ScenarioTable): Promise<void> {
    await openPair(table, 'push')
    await table.pressPair('good:food', 'good:food', 'good:sulfur', 'good:sulfur')
    await table.settled()
}

async function pull(table: ScenarioTable): Promise<void> {
    await openPair(table, 'pull')
    await table.pressPair('good:iron')
    await table.press(table.page.locator('[data-played-done]'))
    await table.settled()
}

/** R-4.7 */
const Asks = [
    { name: 'a push', fixture: 'reeve-offer', open: push, target: Master, points: 1 },
    { name: 'a pull', fixture: 'guild-below-threshold', open: pull, target: Journeyman, points: 1 },
    {
        name: 'a push, another reeve standing',
        fixture: 'reeve-offer-second',
        open: push,
        target: Master,
        points: 2
    },
    {
        name: 'a stored game',
        fixture: 'reeve-asked',
        open: (table: ScenarioTable) => table.settled(),
        target: Master,
        points: 1
    }
] as const

const titled = ({ viewport: { width, height } }: (typeof Phones | typeof Wide)[number]) =>
    `${width}x${height}`

async function stands(table: ScenarioTable): Promise<void> {
    await expect(offers(table)).toHaveCount(1)
    await expect(offers(table)).toHaveAttribute('data-pick-role', 'lit')
    await table.boardAtRest(offers(table), table.grownGuild())
}

/** R-4.7 */
async function expectAskedOnce(table: ScenarioTable): Promise<void> {
    await stands(table)
    for (const press of [place(table), chipPress(table), cross(table)]) {
        await expect(press).toHaveCount(1)
    }
    await expect(grown(table).locator('[data-pick^="reeve:"]')).toHaveCount(1)
    await expect(onTable(table)).toHaveCount(0)
}

async function named(name: string, all: Locator): Promise<{ name: string; box: BoundingBox }[]> {
    return Promise.all((await all.all()).map(async (one) => ({ name, box: await boxOf(one) })))
}

async function expectNothingHidden(table: ScenarioTable): Promise<void> {
    const shapes = [
        await shapeOf(offers(table).locator('[data-chip] > rect').first()),
        await boxOf(offers(table).locator('[data-decline] circle'))
    ]
    const on = table.phone && (await grown(table).count()) > 0 ? grown(table) : table.page
    const kept = [
        ...(await named('a rank’s marker', on.locator('[data-world^="rank:guild.merchant"]'))),
        ...(await named('a seat’s stars', table.page.locator('[data-guild-grown-chip]'))),
        ...(await named('the place', offers(table).locator(':scope > rect').first()))
    ]
    expect(kept.length).toBeGreaterThan(1)
    expect(kept.filter(({ box }) => shapes.some((shape) => meets(shape, box)))).toEqual([])
}

const sentActions = (table: ScenarioTable) =>
    table.page.evaluate(() =>
        window.feudumFixture.host.actions.filter(({ source }) => source === 'user')
    )

async function sentBy(table: ScenarioTable, press: () => Promise<void>) {
    const before = (await sentActions(table)).length
    await press()
    await table.settled()
    return (await sentActions(table)).slice(before)
}

const answer = (given: boolean) =>
    expect.objectContaining({ type: ActionType.PlaceDisc, place: given })

for (const device of [...Phones, ...Wide]) {
    const isPhone = Phones.some((one) => one === device)
    test.describe(`Contract, Follow-ups: the reeve asked, ${titled(device)}`, () => {
        test.use(device)

        const views = device === Phones[0] || device === Phones[2] ? [false, true] : [false]
        for (const [{ name, fixture, open, target, points }, full] of Asks.flatMap((ask) =>
            views.map((view) => [ask, view] as const)
        )) {
            test(`R-4.7 after ${name}${full ? ', in full screen' : ''}: the place, its chip and its cross stand whole, each its own press`, async ({
                page
            }) => {
                // A phone's grown board is measured to the print's own places.
                test.skip(isPhone && !boardsPrinted(), NoPrint)
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, device.hasTouch)
                if (full) {
                    await table.boardAtRest()
                    await table.press(page.getByRole('button', { name: 'Enter full screen' }))
                }
                await open(table)
                await stands(table)
                await expect(offers(table)).toHaveAttribute('data-pick', target)
                await expect(offers(table).locator(`[data-chip-bonus="${points}"]`)).toHaveCount(1)
                const presses = [place(table), chipPress(table), cross(table)]
                for (const press of presses) {
                    await expect(press).toHaveCount(1)
                }
                await expect(grown(table)).toHaveCount(isPhone ? 1 : 0)
                await expect(
                    page.locator('[data-board-surface] [data-pick^="reeve:"]')
                ).toHaveCount(isPhone ? 0 : 1)
                await expect(grown(table).locator('[data-pick^="reeve:"]')).toHaveCount(
                    isPhone ? 1 : 0
                )
                await expect(page.locator('[data-guild-lens="merchant"]')).toHaveCount(0)
                await expectPressable(table, presses[0].or(presses[1]).or(presses[2]))
                if (full) {
                    // The page's own view stays under the full screen, which has its own zoom row.
                    const row = await boxOf(page.locator(ZoomRow))
                    for (const press of presses) {
                        await expect(press).toBeInViewport({ ratio: 1 })
                        expect(meets(await boxOf(press), row)).toBe(false)
                    }
                } else {
                    await expectFramed(table, presses)
                }
                await expectNothingHidden(table)
                if (isPhone) {
                    await expectTargetSize(table, presses[0].or(presses[1]).or(presses[2]))
                    const drawn = offers(table).locator('[data-chip] > rect').first()
                    expect((await shapeOf(drawn)).height).toBeCloseTo(chipSizeOn(table).chip, 0)
                }
            })
        }
    })
}

for (const device of Phones) {
    test.describe(`Contract, Phone layout: the reeve’s board grown, ${titled(device)}`, () => {
        test.use(device)

        test('R-4.7 it grows upright in the one board’s place, the other boards and the map dark, and nothing glows past the view', async ({
            page
        }) => {
            await openFixture(page, 'reeve-asked')
            const table = new ScenarioTable(page, true)
            await stands(table)
            const board = await boxOf(grown(table))
            expect(board.height).toBeGreaterThan(board.width)
            const slot = await boxOf(small(table, 'merchant'))
            // The small board lies on its side: its width is the grown one's height.
            expect(board.height).toBeGreaterThan(1.5 * slot.width)
            await expect(page.locator('[data-guild-grown-chip]')).toHaveCount(1)
            await expect(page.locator('[data-board-view] [data-edge-glow]')).toHaveCount(0)
            const dark = await page.locator('[data-board-surface]').evaluate((surface) => {
                const veils = [...surface.querySelectorAll('[data-dim-veil]')].map((veil) =>
                    veil.getBoundingClientRect()
                )
                return [...surface.querySelectorAll('[data-guild-board]')].flatMap((one) => {
                    const { x, y, width, height } = one.getBoundingClientRect()
                    const covered = veils.some(
                        (veil) =>
                            Math.abs(veil.x - x) < 2 &&
                            Math.abs(veil.y - y) < 2 &&
                            Math.abs(veil.width - width) < 4 &&
                            Math.abs(veil.height - height) < 4
                    )
                    return covered ? [one.getAttribute('data-guild-board')] : []
                })
            })
            expect(dark.toSorted()).toEqual(['alchemist', 'farmer', 'knight', 'monk', 'noble'])
            const map = page.locator('[data-layer="routes"] [data-dim-veil="ground"]')
            await expect(map).toHaveCount(1)
            const [veil, printed] = [await boxOf(map), await boxOf(page.locator('[data-map-box]'))]
            expect(veil.x).toBeLessThanOrEqual(printed.x + 1)
            expect(veil.y).toBeLessThanOrEqual(printed.y + 1)
            expect(veil.x + veil.width).toBeGreaterThanOrEqual(printed.x + printed.width - 1)
            expect(veil.y + veil.height).toBeGreaterThanOrEqual(printed.y + printed.height - 1)
        })

        for (const [name, press, given] of [
            ['the place', place, true],
            ['the chip', chipPress, true],
            ['the red cross', cross, false]
        ] as const) {
            test(`R-4.7 a press on ${name} sends one answer, and two at once send one`, async ({
                page
            }) => {
                for (const twice of [false, true]) {
                    await openFixture(page, 'reeve-asked')
                    const table = new ScenarioTable(page, true)
                    await stands(table)
                    const sent = await sentBy(table, () =>
                        twice
                            ? press(table).evaluate((element) => {
                                  element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
                                  element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
                              })
                            : table.press(press(table))
                    )
                    expect(sent).toEqual([answer(given)])
                    await expect(offers(table)).toHaveCount(0)
                    await expect(table.grownGuild()).toHaveCount(0)
                    await expect(
                        page.locator(`[data-board-surface] [data-world="${Master}"]`)
                    ).toHaveCount(given ? 1 : 0)
                }
            })
        }
    })
}

for (const device of [Phones[0], Phones[2]]) {
    test.describe(`Contract, Follow-ups: the reeve’s board comes back, ${titled(device)}`, () => {
        test.use(device)

        const later = [
            {
                name: 'a writ raised from the hand',
                begin: async (table: ScenarioTable) => {
                    await table.page.setViewportSize(Phones[0].viewport)
                    await expectAskedOnce(table)
                    await raiseWrit(table, 'writ.mandate.5')
                    await table.page.setViewportSize(device.viewport)
                    await expect(raisedWrit(table)).toHaveCount(1)
                },
                end: async (table: ScenarioTable) => {
                    await lowerWrit(table)
                    await expect(raisedWrit(table)).toHaveCount(0)
                }
            },
            {
                name: 'a ship picked on the plate',
                begin: (table: ScenarioTable) => table.pressOwn('vessel:ship'),
                end: (table: ScenarioTable) => table.press(table.undo())
            }
        ]
        for (const { name, begin, end } of later) {
            test(`R-4.4, R-4.7 ${name} has the table: the reeve is asked nowhere till it is put back`, async ({
                page
            }) => {
                await openFixture(page, 'reeve-asked-writ')
                const table = new ScenarioTable(page, true)
                await expectAskedOnce(table)
                await begin(table)
                await table.settled()
                await table.boardAtRest()
                for (const press of [place(table), chipPress(table), cross(table)]) {
                    await expect(press).toHaveCount(0)
                }
                await expect(offers(table)).toHaveCount(0)
                await expect(onTable(table)).toHaveCount(0)
                await expect(table.grownGuild()).toHaveCount(0)
                await end(table)
                await expectAskedOnce(table)
                expect(await sentBy(table, () => table.press(chipPress(table)))).toEqual([
                    answer(true)
                ])
            })
        }

        for (const [name, press, given] of [
            ['placed', chipPress, true],
            ['kept', cross, false]
        ] as const) {
            test(`R-4.7 an Undo of the reeve ${name} asks it again on the grown board`, async ({
                page
            }) => {
                await openFixture(page, 'reeve-asked')
                const table = new ScenarioTable(page, true)
                await expectAskedOnce(table)
                expect(await sentBy(table, () => table.press(press(table)))).toEqual([
                    answer(given)
                ])
                await expect(offers(table)).toHaveCount(0)
                await table.press(table.undo())
                await expectAskedOnce(table)
                await expect(
                    page.locator(`[data-board-surface] [data-world="${Master}"]`)
                ).toHaveCount(0)
            })
        }

        test('R-4.7 a step back in History takes the question away, and the return asks it again', async ({
            page
        }) => {
            await openFixture(page, 'reeve-asked')
            const table = new ScenarioTable(page, true)
            await expectAskedOnce(table)
            await page.evaluate(() => window.feudumSession.history.goToPreviousAction())
            await table.settled()
            await expect(offers(table)).toHaveCount(0)
            await expect(table.grownGuild()).toHaveCount(0)
            await expect(async () => {
                await page.evaluate(() => window.feudumSession.history.goToNextAction())
                await table.settled()
                expect(await page.evaluate(() => window.feudumSession.isViewingHistory)).toBe(false)
            }).toPass()
            await expectAskedOnce(table)
        })
    })
}

test.describe('Contract, Phone layout: a phone turned while its reeve is asked', () => {
    test.use(Phones[0])

    test('R-4.7 the board stands again in the room the page now has, its presses whole', async ({
        page
    }) => {
        await openFixture(page, 'reeve-asked')
        const table = new ScenarioTable(page, true)
        await stands(table)
        for (const { viewport } of [Phones[2], Phones[0]]) {
            await page.setViewportSize(viewport)
            const presses = [place(table), chipPress(table), cross(table)]
            await expect(async () => {
                // A phone turned upright shows the players list; the table is a slide right.
                await page.locator('[data-board-view]').scrollIntoViewIfNeeded()
                await stands(table)
                await expectPressable(table, presses[0].or(presses[1]).or(presses[2]))
                // The print's own place is framed; a board drawn in code has it elsewhere.
                if (boardsPrinted()) {
                    await expectFramed(table, presses)
                }
            }).toPass()
        }
        expect(await sentBy(table, () => table.press(place(table)))).toEqual([answer(true)])
    })
})

/** In px. */
interface Frame {
    readonly grown?: Point
    readonly small: Point
    readonly copies: readonly Point[]
    readonly placed?: Point
    readonly asked: boolean
    readonly card: boolean
}

async function framesThrough(
    table: ScenarioTable,
    reeve: string,
    act: () => Promise<void>
): Promise<Frame[]> {
    const { page } = table
    await page.evaluate((world) => {
        const frames: unknown[] = []
        Object.assign(window, { reeveFrames: frames })
        const middleOf = (element: Element) => {
            const { x, y, width, height } = element.getBoundingClientRect()
            return { x: x + width / 2, y: y + height / 2 }
        }
        const middleAt = (selector: string) => {
            const found = document.querySelector(selector)
            return found ? middleOf(found) : undefined
        }
        const step = () => {
            const copies = [...document.querySelectorAll('[data-flight]')]
                .filter((copy) => copy.querySelector('[aria-label$="reeve"]'))
                .filter((copy) => getComputedStyle(copy).visibility === 'visible')
                .map((copy) => middleOf(copy.querySelector('[aria-label$="reeve"]') ?? copy))
            frames.push({
                grown: middleAt('[data-guild-grown]'),
                small: middleAt('[data-board-surface] [data-guild-board="merchant"]'),
                copies,
                placed: middleAt(`[data-world="${world}"] [data-piece-outline]`),
                asked: document.querySelector('[data-pick^="reeve:"]') !== null,
                card: document.querySelector('[data-played-place], [data-pick-card]') !== null
            })
            if (Reflect.get(window, 'reeveFrames') === frames) {
                requestAnimationFrame(step)
            }
        }
        step()
    }, reeve)
    await act()
    return page.evaluate(() => {
        const frames = Reflect.get(window, 'reeveFrames')
        Object.assign(window, { reeveFrames: undefined })
        if (!Array.isArray(frames)) {
            throw new Error('The page kept its frames')
        }
        return frames
    })
}

const middleOf = ({ x, y, width, height }: BoundingBox) => ({ x: x + width / 2, y: y + height / 2 })
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/** R-4.7 */
const Landings = [
    { of: 'master', ask: Asks[3] },
    { of: 'journeyman', ask: Asks[1] }
] as const

for (const [device, { of, ask }] of [Phones[0], Phones[2]].flatMap((one) =>
    Landings.map((landing) => [one, landing] as const)
)) {
    test.describe(`Contract, Animation plan: a ${of}’s reeve’s disc, ${titled(device)}`, () => {
        test.use(device)

        test('R-4.7 it lands on its place on the grown board, which then goes back with it', async ({
            page
        }) => {
            await openFixture(page, ask.fixture)
            const table = new ScenarioTable(page, true)
            await ask.open(table)
            await stands(table)
            const ring = middleOf(await boxOf(place(table)))
            const frames = await framesThrough(table, ask.target, async () => {
                await table.press(chipPress(table))
                await table.settled()
            })
            const flown = frames.filter(({ copies }) => copies.length > 0)
            expect(flown.length).toBeGreaterThan(5)
            expect(flown.filter(({ asked }) => asked)).toEqual([])
            expect(flown.filter(({ copies, placed }) => copies.length > 1 || placed)).toEqual([])
            const nearest = Math.min(
                ...flown
                    .filter((frame) => frame.grown)
                    .flatMap(({ copies }) => copies.map((copy) => apart(copy, ring)))
            )
            expect(nearest).toBeLessThan(2)
            const landed = flown.findIndex(({ copies }) =>
                copies.some((one) => apart(one, ring) < 2)
            )
            expect(flown.slice(0, landed + 1).filter((frame) => !frame.grown)).toEqual([])
            expect(flown.at(-1)?.grown).toBeUndefined()
            const back = flown
                .slice(landed)
                .flatMap(({ grown: at, small: to }) => (at ? [apart(at, to)] : []))
            expect(back.length).toBeGreaterThan(5)
            expect(back.at(-1)).toBeLessThan(10)
            expect(back.filter((far, index) => far > (back[index - 1] ?? far) + 1)).toEqual([])
            const last = flown.at(-1)
            const next = frames.find(({ placed }) => placed)
            assertExists(last, 'The disc flew')
            assertExists(next?.placed, 'The table draws the disc')
            const offBoard = (at: Point, { small: board }: Frame) => ({
                x: at.x - board.x,
                y: at.y - board.y
            })
            expect(apart(offBoard(last.copies[0], last), offBoard(next.placed, next))).toBeLessThan(
                3
            )
            expect(flown.filter(({ card }) => !card)).toEqual([])
            await expect(
                page.locator(`[data-board-surface] [data-world="${ask.target}"]`)
            ).toHaveCount(1)
        })

        test('R-4.7 kept, no disc flies and the board goes back', async ({ page }) => {
            await openFixture(page, ask.fixture)
            const table = new ScenarioTable(page, true)
            await ask.open(table)
            await stands(table)
            const frames = await framesThrough(table, ask.target, async () => {
                await table.press(cross(table))
                await table.settled()
            })
            expect(frames.filter(({ copies }) => copies.length > 0)).toEqual([])
            await expect(table.grownGuild()).toHaveCount(0)
        })
    })
}

test.describe('Contract, Animation plan: a table that moves under the grown board', () => {
    test.use(Phones[0])

    test('R-4.7 the board goes back to where its place stands now', async ({ page }) => {
        await openFixture(page, 'reeve-asked')
        const table = new ScenarioTable(page, true)
        await stands(table)
        const before = middleOf(await boxOf(small(table, 'merchant')))
        // No hand moves the table under the question, so a late slide is made here.
        await page
            .locator('[data-board-view] .scaling-surface > * > *')
            .evaluateAll(([surface]) => {
                surface.setAttribute('style', `${surface.getAttribute('style')}; translate: 0 60px`)
            })
        await table.boardAtRest()
        expect(apart(before, middleOf(await boxOf(small(table, 'merchant'))))).toBeGreaterThan(20)
        await stands(table)
        const frames = await framesThrough(table, Master, () => table.press(cross(table)))
        const last = frames.findLast((frame) => frame.grown)
        assertExists(last?.grown, 'The board went back')
        expect(apart(last.grown, last.small)).toBeLessThan(10)
    })
})

test.describe('Contract, Follow-ups: with reduced motion', () => {
    test.use(Phones[0])

    test('R-4.7 the grown board goes at the press and the disc stands on the small one', async ({
        page
    }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await openFixture(page, 'reeve-asked')
        const table = new ScenarioTable(page, true)
        await stands(table)
        const frames = await framesThrough(table, Master, async () => {
            await table.press(place(table))
            await table.settled()
        })
        expect(frames.filter((frame) => frame.grown && !frame.asked).length).toBeLessThan(5)
        await expect(page.locator(`[data-board-surface] [data-world="${Master}"]`)).toHaveCount(1)
    })
})

for (const device of [...Phones, ...Wide]) {
    test.describe(`docs/hidden-information.md: another seat asked for its reeve, ${titled(device)}`, () => {
        test.use(device)

        test('R-4.7 a watcher’s page shows who is waited on, and nothing of the question', async ({
            page
        }) => {
            await openFixture(page, 'reeve-asked-watched')
            const table = new ScenarioTable(page, device.hasTouch)
            await table.settled()
            await table.boardAtRest()
            await expect(table.headerWaiting()).toHaveCount(1)
            await expect(table.grownGuild()).toHaveCount(0)
            await expect(page.locator('[data-reeve-layer]')).toHaveCount(0)
            await expect(chipPress(table)).toHaveCount(0)
            await expect(cross(table)).toHaveCount(0)
            await expect(place(table)).toHaveCount(0)
            await expect(page.locator('[data-chip-bonus]')).toHaveCount(0)
        })
    })
}
