import type { Locator, Page } from '@playwright/test'
import { assertExists, type BoundingBox, type Point } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import { apart, middleOf, pathOf, pathsOf } from './flightPaths.js'
import { boxOf } from './helpers.js'
import { enlarged, seatLayer } from './locators.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'
import { bringToMiddle } from './writSteps.js'

const held = (width: number, height: number) => ({
    viewport: { width, height },
    hasTouch: true,
    isMobile: true
})
const Sizes = {
    '375 upright': held(375, 812),
    '390 upright': held(390, 844),
    '812 sideways': held(812, 375),
    '667 sideways': held(667, 375)
} as const
type Size = keyof typeof Sizes
/** In px. */
const RealPan = 70
const Uprights = ['375 upright', '390 upright'] as const
const Sideways = ['812 sideways', '667 sideways'] as const

function at(
    title: string,
    fixture: string,
    sizes: readonly Size[],
    body: (table: ScenarioTable, size: Size) => Promise<void>
) {
    for (const size of sizes) {
        test.describe(size, () => {
            test.use(Sizes[size])
            test(title, async ({ page }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                await table.settled()
                await body(table, size)
            })
        })
    }
}

const column = (page: Page) => page.locator('[data-seat-column]')
const panels = (page: Page) => column(page).locator('[data-seat-panel]')
const panelOf = (page: Page, seat: string) => column(page).locator(`[data-seat-panel="${seat}"]`)
const actionsOf = (page: Page) => page.evaluate(() => window.feudumFixture.host.actions.length)

async function stripOf(panel: Locator): Promise<BoundingBox> {
    const { x, y, width, height } = await boxOf(panel)
    const left = Math.max(0, x)
    return { x: left, y, width: x + width - left, height }
}

async function tapStrip(page: Page, seat: string, across = 0.5, down = 0.5): Promise<void> {
    const { x, y, width, height } = await stripOf(panelOf(page, seat))
    await page.touchscreen.tap(x + width * across, y + height * down)
}

async function expectListIn(page: Page): Promise<void> {
    const screen = page.viewportSize()
    await expect
        .poll(async () => {
            const { x, width } = await boxOf(column(page))
            return x >= 0 && x + width <= (screen?.width ?? 0)
        })
        .toBe(true)
}

async function expectListAway(page: Page): Promise<void> {
    const { x, width } = await boxOf(column(page))
    expect(x + width).toBeGreaterThan(0)
    expect(x + width).toBeLessThan(width / 4)
}

at(
    "a press on a seat's strip slides the whole list in and opens nothing; the next opens the seat",
    'seats-five',
    Uprights,
    async (table) => {
        const { page } = table
        await expectListAway(page)
        await tapStrip(page, 'p3')
        await expectListIn(page)
        await expect(seatLayer(page)).toHaveCount(0)
        await panelOf(page, 'p3').tap()
        await expect(seatLayer(page).locator('[data-seat-panel="p3"]')).toBeVisible()
    }
)

for (const [where, across, down] of [
    ['its top left', 0.04, 0.02],
    ['its cut foot', 0.5, 0.99],
    ['its right side', 0.96, 0.5]
] as const) {
    at(
        `the strip's press is its full width and the seat's full height: ${where}`,
        'seats-five',
        ['375 upright'],
        async (table) => {
            await tapStrip(table.page, 'p3', across, down)
            await expectListIn(table.page)
            await expect(seatLayer(table.page)).toHaveCount(0)
        }
    )
}

at(
    'the keyboard opens a seat at once, though the list is away',
    'seats-five',
    Uprights,
    async (table) => {
        const { page } = table
        await expectListAway(page)
        await panelOf(page, 'p3').locator('[data-open-seat-of]').press('Enter')
        await expect(seatLayer(page).locator('[data-seat-panel="p3"]')).toBeVisible()
    }
)

async function slideOf(page: Page): Promise<readonly number[]> {
    await page.evaluate(() => {
        const scroller = document.querySelector('.table-scroller')
        const places: number[] = []
        Object.assign(window, { listPlaces: places })
        scroller?.addEventListener('scroll', () => places.push(scroller.scrollLeft))
    })
    await tapStrip(page, 'p3')
    await expectListIn(page)
    // The scroller tells of a move in the next frame.
    return page.evaluate(async () => {
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
        return Reflect.get(window, 'listPlaces')
    })
}

at('the list slides in', 'seats-five', ['375 upright'], async (table) => {
    expect((await slideOf(table.page)).length).toBeGreaterThan(2)
})

at('S65 with reduced motion the list is in at once', 'seats-five', Uprights, async (table) => {
    await table.page.emulateMedia({ reducedMotion: 'reduce' })
    expect(await slideOf(table.page)).toHaveLength(1)
    expect((await boxOf(table.page.locator('.side-column'))).x).toBe(0)
})

at(
    "with a pick lit on the map's left edge, a press on the strip beside it picks and sends nothing",
    'cards-influence-two',
    Uprights,
    async (table) => {
        const { page } = table
        await table.playCard('Influence')
        const view = await boxOf(page.locator('[data-board-view]'))
        const target = table.lit().first()
        // Off the edge and back: a pan shorter than a finger's slop is a press on the map.
        await table.touchPan(-RealPan, 0)
        const back = view.x + 4 - (await boxOf(target)).x
        expect(back).toBeGreaterThan(RealPan / 2)
        await table.touchPan(back, 0)
        const lit = await boxOf(target)
        expect(lit.x - view.x).toBeLessThan(24)
        await expect(enlarged(page)).toHaveCount(0)
        const drafted = async () => ({
            actions: await actionsOf(page),
            lit: await table.litChips(),
            card: await page.locator('[data-played-card]').count(),
            popups: await page.locator('[data-board-popup]').count(),
            undo: await page.getByRole('button', { name: 'Undo', exact: true }).count()
        })
        const before = await drafted()
        await tapStrip(page, 'p2')
        await expectListIn(page)
        await table.settled()
        expect(await drafted()).toEqual(before)
        await expect(seatLayer(page)).toHaveCount(0)
    }
)

at(
    'with a space under the round glass, the first press on a strip puts the glass back and moves nothing, the second slides the list in',
    'cards-influence-two',
    Uprights,
    async (table) => {
        const { page } = table
        await table.playCard('Influence')
        const view = await boxOf(page.locator('[data-board-view]'))
        const spaces = page.locator('[data-board-surface] [data-open-site]')
        const boxes = await Promise.all((await spaces.all()).map((space) => boxOf(space)))
        const middle = boxes.findIndex(
            ({ x, y, width, height }) =>
                Math.abs(x + width / 2 - view.x - view.width / 2) < view.width / 4 &&
                Math.abs(y + height / 2 - view.y - view.height / 2) < view.height / 4
        )
        await spaces.nth(middle).tap()
        await expect(enlarged(page)).toHaveAttribute('data-enlarged', 'space')
        await table.settled()
        const before = { column: await boxOf(column(page)), sent: await actionsOf(page) }

        await tapStrip(page, 'p2')
        await expect(enlarged(page)).toHaveCount(0)
        await table.settled()
        expect({ column: await boxOf(column(page)), sent: await actionsOf(page) }).toEqual(before)
        await expectListAway(page)

        await tapStrip(page, 'p2')
        await expectListIn(page)
        await expect(seatLayer(page)).toHaveCount(0)
        expect(await actionsOf(page)).toBe(before.sent)
    }
)

function crowded(page: Page): Promise<string[]> {
    return page.evaluate(() => {
        const slack = 0.5
        const parts = [
            '.numeral',
            '.name',
            '[data-start-player-crown]',
            '[data-card-played]',
            '.backs',
            '.count',
            '[data-score-disc]'
        ]
        return [...document.querySelectorAll('[data-seat-column] [data-seat-panel]')].flatMap(
            (line) => {
                const seat = line.getAttribute('data-seat-panel')
                const edge = line.getBoundingClientRect()
                let past = edge.left
                const boxes = parts.flatMap((part) =>
                    [...line.querySelectorAll(part)].map((one) => ({
                        part,
                        box: one.getBoundingClientRect()
                    }))
                )
                return boxes.flatMap(({ part, box }) => {
                    const over =
                        box.left < past - slack ||
                        box.right > edge.right + slack ||
                        box.top < edge.top - slack ||
                        box.bottom > edge.bottom + slack
                    past = box.right
                    return over ? [`${seat} ${part}`] : []
                })
            }
        )
    })
}

for (const [fixture, seats] of [
    ['seats-two', 2],
    ['seats-four', 4],
    ['seats-five', 5],
    ['seats-every-use', 5],
    ['seats-long-names', 5],
    ['seats-in-debt', 5]
] as const) {
    at(
        `each seat is one line of 44 px, every number whole: ${fixture}`,
        fixture,
        Sideways,
        async ({ page }) => {
            await expect(panels(page)).toHaveCount(seats)
            for (const panel of await panels(page).all()) {
                expect((await boxOf(panel)).height).toBeCloseTo(44, 1)
            }
            expect(await crowded(page)).toEqual([])
            await expect(panels(page).locator('[data-supply-good], [data-seat-line]')).toHaveCount(
                0
            )
        }
    )
}

at('five seats stand with no scrolling', 'seats-five', ['812 sideways'], async ({ page }) => {
    const last = await boxOf(panels(page).last())
    expect(last.y + last.height).toBeLessThanOrEqual(375)
    const over = await column(page).evaluate((list) => {
        const found: string[] = []
        for (let up: Element | null = list; up; up = up.parentElement) {
            if (up.scrollHeight > up.clientHeight && getComputedStyle(up).overflowY !== 'visible') {
                found.push(up.className)
            }
        }
        return found
    })
    expect(over).toEqual([])
})

at(
    'a long name gives way first, the crown whole',
    'seats-long-names',
    Sideways,
    async ({ page }) => {
        const start = panels(page).filter({ has: page.locator('[data-start-player-crown]') })
        await expect(start).toHaveCount(1)
        const cut = await start
            .locator('.name')
            .evaluate((name) => name.scrollWidth > name.clientWidth)
        expect(cut).toBe(true)
        expect((await boxOf(start.locator('[data-start-player-crown]'))).width).toBeCloseTo(16, 1)
    }
)

at(
    "a line's press opens its seat, the own one too, where the rest is read",
    'seats-five',
    ['812 sideways'],
    async (table) => {
        const { page } = table
        for (const seat of ['p1', 'p2']) {
            const line = panelOf(page, seat).locator('[data-open-seat-of]')
            await expect(line).toHaveAccessibleDescription(/^\d+ in hand$/)
            await line.tap()
            const opened = seatLayer(page).locator(`[data-seat-panel="${seat}"]`)
            await expect(opened.locator('[data-supply-good]').first()).toBeVisible()
            await page.keyboard.press('Escape')
            await expect(seatLayer(page)).toHaveCount(0)
        }
    }
)

at(
    'R-3.2 a forfeited card is grey in its line, and no other',
    'seats-every-use',
    ['812 sideways'],
    async ({ page }) => {
        const greys = await panels(page)
            .locator('[data-card-played]')
            .evaluateAll((cards) =>
                cards.map((card) => ({
                    forfeited: card.getAttribute('data-card-mark') === 'forfeited',
                    grey: [...card.children].some((face) =>
                        getComputedStyle(face).filter.includes('grayscale')
                    )
                }))
            )
        expect(greys.some(({ forfeited }) => forfeited)).toBe(true)
        expect(greys.filter(({ forfeited, grey }) => forfeited !== grey)).toEqual([])
    }
)

at(
    "S4a R-3.1-H1 a seat's line is the same before and after it finalises its hand, and shows no face held",
    'hands-both',
    ['812 sideways'],
    async (table) => {
        await table.showSeat('p2')
        const numbers = panelOf(table.page, 'p1').locator('.numbers')
        const drawn = () => numbers.evaluate((element) => element.outerHTML)
        const before = await drawn()
        await table.another('p1', {
            type: ActionType.FinaliseHand,
            revealsInfo: true,
            cards: ['tax', 'guild', 'harvest', 'migrate'],
            pouchGood: 'sulfur'
        })
        expect(await drawn()).toBe(before)
        await expect(
            panels(table.page).locator(
                '[data-seat-card]:not([data-card-played]), [data-pouch], [data-writ-face]'
            )
        ).toHaveCount(0)
    }
)

at(
    "a score's flight ends on its seat's disc, inside the screen",
    'cards-defend',
    ['375 upright', '390 upright', '812 sideways'],
    async (table) => {
        const [seat] = await table.activeSeats()
        const path = await pathOf(table, 'score', () => table.playCard('Defend'))
        const end = path.at(-1)
        expect(
            apart(end, await middleOf(panelOf(table.page, seat).locator('[data-score-disc]')))
        ).toBeLessThan(24)
        expect(end?.x).toBeGreaterThan(0)
    }
)

at(
    "R-3.14.1 another seat's played card leaves its backs",
    'conquer-asked-defend',
    ['375 upright', '812 sideways'],
    async (table) => {
        const [asked] = await table.activeSeats()
        await table.showSeat('p2')
        const backs = await middleOf(panelOf(table.page, asked).locator('.backs'))
        const path = await pathOf(table, 'cards', () =>
            table.another(asked, {
                type: ActionType.AnswerAttack,
                revealsInfo: true,
                scrollSpaces: [],
                flipDefend: true
            })
        )
        expect(apart(path.at(0), backs)).toBeLessThan(24)
    }
)

const within = ({ x, y }: Point, box: BoundingBox) =>
    x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height

/** `end` is the seat's. */
for (const { name, fixture, row, end, action, copies = 1 } of [
    {
        name: 'a marker leaves',
        fixture: 'cards-influence-two',
        row: 'markers',
        end: 0,
        action: { type: ActionType.Influence }
    },
    {
        name: 'a coin comes to',
        fixture: 'cards-tax-plain',
        row: 'shillings',
        end: -1,
        action: { type: ActionType.Tax }
    },
    {
        name: 'a good comes to',
        fixture: 'cards-harvest-beads',
        row: 'goods',
        end: -1,
        action: {
            type: ActionType.Harvest,
            revealsInfo: true,
            spaceId: 'space.desert.3',
            mode: 'favours'
        }
    },
    {
        name: 'a drawn writ comes to',
        fixture: 'cards-explore',
        row: 'writs',
        end: -1,
        action: { type: ActionType.Explore, revealsInfo: true }
    },
    {
        name: 'a sulfur for the barrel comes, with the goods, to',
        fixture: 'setup-goods',
        row: 'goods',
        end: -1,
        action: {
            type: ActionType.ChooseStartingGoods,
            goods: ['iron', 'saltpeter', 'sulfur'],
            sulfurToBarrel: true
        },
        copies: 3
    }
]) {
    at(
        `${name} another seat's strip upright, and its line sideways`,
        fixture,
        ['375 upright', '812 sideways'],
        async (table) => {
            const { page } = table
            const [seat] = await table.activeSeats()
            const other = seat === 'p1' ? 'p2' : 'p1'
            await table.showSeat(other)
            const paths = await pathsOf(table, row, () => table.another(seat, action))
            const strip = await stripOf(panelOf(page, seat))
            const slack = 12
            const place = {
                x: Math.max(0, strip.x - slack),
                y: strip.y - slack,
                width: strip.width + 2 * slack,
                height: strip.height + 2 * slack
            }
            const ends = paths.map((path) => path.at(end))
            const met = ends.filter((at) => at && within(at, place))
            expect(met.length, JSON.stringify({ ends, strip })).toBeGreaterThanOrEqual(copies)
        }
    )
}

const OutOfSight = [
    {
        name: "the card in its hand's focus",
        from: '[data-hand-row] [data-focus]',
        reach: async (table: ScenarioTable) => {
            const [first] = await table.page
                .locator('[data-hand-dots] [data-dot]')
                .evaluateAll((dots) => dots.map((dot) => dot.getAttribute('data-dot')))
            assertExists(first, 'The hand holds a card')
            await bringToMiddle(table, first)
        }
    },
    {
        name: "its folded writs' back",
        from: '[data-writs-fold="folded"]',
        reach: (table: ScenarioTable) => table.playCard('Migrate')
    }
] as const

for (const { name, from, reach } of OutOfSight) {
    at(
        `R-4.4.2 the seat's own played mandate, its writ out of sight, leaves ${name}, not its line`,
        'writs-mat',
        ['812 sideways'],
        async (table) => {
            const [seat] = await table.activeSeats()
            await reach(table)
            await table.boardAtRest()
            await expect(table.page.locator('[data-mat-writ="writ.mandate.5"]')).toHaveCount(0)
            const stood = await middleOf(table.page.locator(from))
            const path = await pathOf(table, 'writs', () =>
                table.another(seat, {
                    type: ActionType.PlayMandate,
                    writId: 'writ.mandate.5',
                    alternative: 'writ.mandate.5.alt.1'
                })
            )
            expect(apart(path.at(0), stood)).toBeLessThan(24)
        }
    )
}

async function lookupsInFlight(
    table: ScenarioTable,
    { seat, row, slide = false }: { seat: string; row: string; slide?: boolean },
    act: () => Promise<void>
): Promise<{ frames: number; lookups: number }> {
    await table.page.evaluate(
        ({ seat, row, slide }) => {
            const seen = { frames: 0, lookups: 0 }
            Object.assign(window, { seatLookups: seen })
            const isFlying = () =>
                [
                    ...document.querySelectorAll(`[data-flight-row="${row}"] [data-flight-side]`)
                ].some((copy) => getComputedStyle(copy).visibility === 'visible')
            for (const root of [Document.prototype, Element.prototype]) {
                const find = root.querySelector
                root.querySelector = function (selector: string) {
                    if (seen.frames > 0 && selector.includes(`[data-seat-panel="${seat}"]`)) {
                        seen.lookups += 1
                    }
                    return find.call(this, selector)
                }
            }
            const sample = () => {
                if (isFlying()) {
                    seen.frames += 1
                    if (slide) {
                        document
                            .querySelector('.table-scroller')
                            ?.scrollTo({ left: 0, behavior: 'instant' })
                    }
                }
                requestAnimationFrame(sample)
            }
            requestAnimationFrame(sample)
        },
        { seat, row, slide }
    )
    await act()
    await table.settled()
    return table.page.evaluate(() => Reflect.get(window, 'seatLookups'))
}

for (const { name, fixture, row, action } of [
    {
        name: "a coin's",
        fixture: 'cards-tax-plain',
        row: 'shillings',
        action: { type: ActionType.Tax }
    },
    {
        name: "a played card's",
        fixture: 'conquer-asked-defend',
        row: 'cards',
        action: {
            type: ActionType.AnswerAttack,
            revealsInfo: true,
            scrollSpaces: [],
            flipDefend: true
        }
    }
]) {
    at(
        `${name} flight finds its seat once, not on every frame`,
        fixture,
        ['375 upright'],
        async (table) => {
            const [seat] = await table.activeSeats()
            await table.showSeat(seat === 'p1' ? 'p2' : 'p1')
            const { frames, lookups } = await lookupsInFlight(table, { seat, row }, () =>
                table.another(seat, action)
            )
            expect(frames).toBeGreaterThan(20)
            expect(lookups).toBeLessThan(frames / 4)
        }
    )
}

at(
    'a coin on its way to a strip ends there, though the list slides in meanwhile',
    'cards-tax-plain',
    ['375 upright'],
    async (table) => {
        const { page } = table
        const [seat] = await table.activeSeats()
        await table.showSeat(seat === 'p1' ? 'p2' : 'p1')
        const path = await pathOf(table, 'shillings', async () => {
            await lookupsInFlight(table, { seat, row: 'shillings', slide: true }, () =>
                table.another(seat, { type: ActionType.Tax })
            )
        })
        await expectListIn(page)
        const band = panelOf(page, seat).locator('[data-seat-band]')
        expect(apart(path.at(-1), await middleOf(band))).toBeLessThan(12)
    }
)

async function boardWhile(page: Page, act: () => Promise<void>): Promise<readonly string[]> {
    await page.evaluate(() => {
        const seen = new Set<string>()
        Object.assign(window, { boardPlaces: seen })
        const sample = () => {
            const view = document.querySelector('[data-board-view]')?.getBoundingClientRect()
            const table = document.querySelector('[data-board-surface]')?.getBoundingClientRect()
            if (view && table) {
                const place = [
                    table.x - view.x,
                    table.y - view.y,
                    table.width,
                    table.height,
                    view.width,
                    view.height
                ]
                seen.add(place.map((one) => Math.round(one * 2) / 2).join(' '))
            }
            requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
    })
    await act()
    return page.evaluate(() => {
        const seen = Reflect.get(window, 'boardPlaces')
        return seen instanceof Set ? [...seen].map(String) : []
    })
}

at(
    'the map keeps its size and place while the list slides in and out, and a seat opens and closes',
    'seats-five',
    ['375 upright', '390 upright', '812 sideways'],
    async (table, size) => {
        const { page } = table
        await table.boardAtRest()
        const places = await boardWhile(page, async () => {
            if (size !== '812 sideways') {
                await tapStrip(page, 'p3')
                await expectListIn(page)
            }
            await panelOf(page, 'p3').tap()
            await expect(seatLayer(page)).toHaveCount(1)
            await page.keyboard.press('Escape')
            await expect(seatLayer(page)).toHaveCount(0)
            await page.locator('[data-board-view]').scrollIntoViewIfNeeded()
            await table.boardAtRest()
        })
        expect(places).toHaveLength(1)
    }
)
