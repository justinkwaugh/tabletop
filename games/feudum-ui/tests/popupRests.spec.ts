import { webkit, type Locator, type Page } from '@playwright/test'
import { assertExists, type BoundingBox } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import {
    litMidSlide,
    stopTheSlide,
    touchAndLeave,
    touchLitSpace,
    type HeldSlide
} from './fingerOnTheMap.js'
import { boxOf } from './helpers.js'
import { enlarged } from './locators.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

interface PopupFrame {
    /** Milliseconds since the press. */
    readonly at: number
    readonly side: 'left' | 'right' | 'over' | 'under'
    /** In px. */
    readonly gap: number
    readonly past: number
    readonly x: number
    readonly y: number
    /** In px. */
    readonly apart: number
}

declare global {
    interface Window {
        feudumPopupFrames?: PopupFrame[]
    }
}

async function watchThePopup(page: Page): Promise<void> {
    await page.evaluate(() => {
        const seen: PopupFrame[] = []
        window.feudumPopupFrames = seen
        const from = performance.now()
        const isSeen = (element: Element) => getComputedStyle(element).visibility !== 'hidden'
        const middleOf = (element: Element) => {
            const { left, right, top, bottom } = element.getBoundingClientRect()
            return { x: (left + right) / 2, y: (top + bottom) / 2 }
        }
        const read = () => {
            const popup = document.querySelector('[data-board-popup]')
            const anchor = popup?.getAttribute('data-board-popup')
            const space = document.querySelector(`[data-board-surface] [data-pick="${anchor}"]`)
            if (popup && space) {
                const box = popup.getBoundingClientRect()
                const by = space.getBoundingClientRect()
                const [[side, gap]] = (
                    [
                        ['left', by.left - box.right],
                        ['right', box.left - by.right],
                        ['over', by.top - box.bottom],
                        ['under', box.top - by.bottom]
                    ] as const
                ).toSorted(([, a], [, b]) => b - a)
                const past = (middle: number, from: number, to: number) =>
                    middle - Math.max(from, Math.min(middle, to))
                const beside = side === 'left' || side === 'right'
                const goods = [...popup.querySelectorAll('[data-dealt-good]')]
                    .filter(isSeen)
                    .map(middleOf)
                const copies = goods.length > 0 ? '[data-flight-row="goods"]' : 'no-copies'
                const apart = [...document.querySelectorAll(copies)]
                    .filter(isSeen)
                    .map((copy) => middleOf(copy.querySelector('[data-flight-side]') ?? copy))
                    .map((copy) =>
                        Math.min(...goods.map(({ x, y }) => Math.hypot(x - copy.x, y - copy.y)))
                    )
                seen.push({
                    at: performance.now() - from,
                    side,
                    gap,
                    past: beside
                        ? past(box.y + box.height / 2, by.top, by.bottom)
                        : past(box.x + box.width / 2, by.left, by.right),
                    x: by.x,
                    y: by.y,
                    apart: Math.max(0, ...apart)
                })
            }
        }
        const watch = () => {
            // A frame's own work is done, and painted, by the time this is read.
            setTimeout(read)
            requestAnimationFrame(watch)
        }
        requestAnimationFrame(watch)
    })
}

type Edge = 'left' | 'right'

const touch = { hasTouch: true, isMobile: true }
const Views = {
    desk: { viewport: { width: 1440, height: 900 } },
    tablet: { viewport: { width: 1024, height: 768 }, ...touch },
    phone: { viewport: { width: 375, height: 812 }, ...touch },
    sideways: { viewport: { width: 812, height: 375 }, ...touch },
    small: { viewport: { width: 667, height: 375 }, ...touch },
    'full screen, sideways': { viewport: { width: 812, height: 375 }, ...touch }
} as const

type View = keyof typeof Views

interface Opening {
    readonly name: string
    readonly fixture: string
    readonly card?: string
    readonly spaces: Partial<Record<View, string>>
    readonly from?: Edge
}

const Desert3 = 'space:space.desert.3'
const Desert4 = 'space:space.desert.4'
const Badlands4 = 'space:space.badlands.4'
const Forest2 = 'space:space.forest.2'
const Forest3 = 'space:space.forest.3'
const Sea2 = 'space:space.sea.2'

const Openings: readonly Opening[] = [
    {
        name: 'the goods an inspected Harvest deals',
        fixture: 'cards-harvest-farmer',
        card: 'Harvest',
        spaces: { desk: Desert3, tablet: Desert3, small: Sea2 }
    },
    {
        name: 'the goods an inspected Harvest deals, on a phone as a hand left the map',
        fixture: 'cards-harvest-farmer',
        card: 'Harvest',
        spaces: { phone: Desert3 },
        from: 'right'
    },
    {
        name: 'the goods an inspected Harvest deals, on a phone held sideways',
        fixture: 'cards-harvest-farmer',
        card: 'Harvest',
        spaces: { small: Desert3 }
    },
    {
        name: 'the goods an inspected Harvest deals, held sideways as a hand left the map',
        fixture: 'cards-harvest-farmer',
        card: 'Harvest',
        spaces: { sideways: Desert3 },
        from: 'left'
    },
    {
        name: 'a Harvest’s two ways',
        fixture: 'cards-harvest-beads',
        card: 'Harvest',
        spaces: { desk: Desert3, tablet: Desert3 },
        from: 'right'
    },
    {
        name: 'a farm’s two town discs',
        fixture: 'cards-improve-farm',
        card: 'Improve',
        spaces: { desk: Desert3, tablet: Desert3 },
        from: 'right'
    },
    {
        name: 'a farm’s two town discs, on a small phone',
        fixture: 'cards-improve-farm',
        card: 'Improve',
        spaces: { small: Desert3 }
    },
    {
        name: 'the six feudum discs, as a hand left the map',
        fixture: 'cards-improve-town',
        card: 'Improve',
        spaces: { desk: Forest3, tablet: Forest3, phone: Forest3 },
        from: 'right'
    },
    {
        name: 'the starting pawn’s characters, in full screen',
        fixture: 'setup-pawn',
        spaces: { 'full screen, sideways': Badlands4 }
    },
    {
        name: 'the six feudum discs',
        fixture: 'cards-improve-town',
        card: 'Improve',
        spaces: { sideways: Forest3, small: Forest3 }
    },
    {
        name: 'five landscape tiles, as a hand left the map',
        fixture: 'cards-tend-five-tiles',
        card: 'Improve',
        spaces: { desk: Forest2, tablet: Forest2, phone: Forest2 },
        from: 'right'
    },
    {
        name: 'five landscape tiles',
        fixture: 'cards-tend-five-tiles',
        card: 'Improve',
        spaces: { sideways: Forest2, small: Forest2 }
    },
    {
        name: 'the characters, as a hand left the map',
        fixture: 'cards-migrate',
        card: 'Migrate',
        spaces: { desk: Desert3, tablet: Desert3, phone: Forest2 },
        from: 'left'
    },
    {
        name: 'the starting pawn’s characters, as a hand left the map',
        fixture: 'setup-pawn',
        spaces: { desk: Badlands4, tablet: Badlands4, phone: Badlands4 },
        from: 'left'
    },
    {
        name: 'the characters',
        fixture: 'cards-migrate',
        card: 'Migrate',
        spaces: { sideways: Badlands4, small: Desert4 }
    },
    {
        name: 'the starting pawn’s characters',
        fixture: 'setup-pawn',
        spaces: { sideways: Badlands4, small: Badlands4 }
    }
]

const InsideEdge = 70
const OnTheEdge = 6
const PastTheSlide = 700

const litSpace = (table: ScenarioTable, space: string) =>
    table.pick(space).locator('[role="button"]').first()

async function panToEdge(table: ScenarioTable, space: Locator, edge: Edge): Promise<void> {
    const [view, ring] = await Promise.all([
        table.page.locator('[data-board-view]').boundingBox(),
        space.boundingBox()
    ])
    assertExists(view, 'the board has a view')
    assertExists(ring, 'the space is drawn')
    const inside = view.height > view.width ? OnTheEdge : InsideEdge
    const to = edge === 'left' ? view.x + inside : view.x + view.width - inside
    const most = view.width - InsideEdge
    for (let left = to - ring.x - ring.width / 2; Math.abs(left) > 1;) {
        const step = Math.max(-most, Math.min(most, left))
        await (table.phone ? table.touchPan(step, 0) : table.dragView(step, 0))
        left -= step
    }
}

async function tableIn(page: Page, view: View, fixture: string): Promise<ScenarioTable> {
    await openFixture(page, fixture)
    const table = new ScenarioTable(page, 'hasTouch' in Views[view])
    if (view === 'full screen, sideways') {
        await table.press(page.getByRole('button', { name: 'Enter full screen' }))
        await table.boardAtRest()
    }
    return table
}

function framesOf(page: Page): Promise<readonly PopupFrame[]> {
    return page.evaluate(() => window.feudumPopupFrames ?? [])
}

/** In px: an upright phone's only as far as the pick needs. */
const slidesIn = (view: View) => (view === 'phone' ? 10 : 20)

function expectSteady(frames: readonly PopupFrame[], view: View): void {
    const last = frames.at(-1)
    assertExists(last, 'the popup was open')
    const off = frames.map(({ x, y }) => Math.hypot(x - last.x, y - last.y))
    expect(Math.max(...off), 'the map slides under it').toBeGreaterThan(slidesIn(view))
    const strayed = frames.filter(
        ({ side, gap, past }) =>
            side !== last.side || Math.abs(gap - last.gap) > 1 || Math.abs(past - last.past) > 1
    )
    expect(strayed).toEqual([])
}

for (const view of [
    'desk',
    'tablet',
    'phone',
    'sideways',
    'small',
    'full screen, sideways'
] as const) {
    test.describe(view, () => {
        test.use(Views[view])
        for (const { name, fixture, card, spaces, from } of Openings) {
            const space = spaces[view]
            if (space === undefined) {
                continue
            }
            test(`Contract, Pick conventions: a popup opens where it stands once the map rests, and rides there with its space: ${name}`, async ({
                page
            }) => {
                const table = await tableIn(page, view, fixture)
                if (card !== undefined) {
                    await table.playCard(card)
                }
                await table.boardAtRest()
                const button = table.pick(space).locator('[role="button"]').first()
                if (from !== undefined) {
                    await panToEdge(table, litSpace(table, space), from)
                } else {
                    await table.panTo(button)
                }
                await watchThePopup(page)
                await (table.phone ? button.tap() : button.click())
                await expect(table.popup()).toBeVisible()
                await page.waitForTimeout(PastTheSlide)
                await table.boardAtRest(table.popup())
                expectSteady(await framesOf(page), view)
            })
        }

        test('R-3.11.2 Contract, Pick conventions: what a Harvest drew opens for another seat where it stands once the map rests, and its goods are drawn once as it slides', async ({
            page
        }) => {
            const table = await tableIn(page, view, 'cards-harvest-beads')
            await table.showSeat('p2')
            await table.boardAtRest()
            if (view === 'phone') {
                const site = page.locator('[data-board-surface] [data-open-site="space.desert.3"]')
                await panToEdge(table, site.first(), 'right')
            }
            await watchThePopup(page)
            await table.another('p1', {
                type: ActionType.Harvest,
                revealsInfo: true,
                spaceId: 'space.desert.3',
                mode: 'favours'
            })
            const frames = await framesOf(page)
            expectSteady(frames, view)
            expect(frames.filter(({ apart }) => apart > 1)).toEqual([])
        })
    })
}

for (const view of ['desk', 'phone', 'sideways'] as const) {
    test.describe(`a dawn, ${view}`, () => {
        test.use(Views[view])

        test('Contract, The board’s view: no popup is open, and none asks for room, while its steps slide the table', async ({
            page
        }) => {
            await openFixture(page, 'dawn-refill')
            const table = new ScenarioTable(page, view !== 'desk')
            await table.boardAtRest()
            const seen = page.evaluate(async () => {
                const session = window.feudumSession
                const steps = new Set<string>()
                const popups: string[] = []
                do {
                    await new Promise(requestAnimationFrame)
                    const map = document.querySelector('[data-board-surface]')
                    const { x = 0, y = 0 } = map?.getBoundingClientRect() ?? {}
                    if (session.updatingVisibleState) {
                        steps.add(`${Math.round(x)},${Math.round(y)}`)
                    }
                    const popup = document.querySelector('[data-board-popup]')
                    if (popup || session.popupRoom) {
                        popups.push(popup?.getAttribute('data-board-popup') ?? 'its room')
                    }
                } while (steps.size === 0 || session.updatingVisibleState)
                return { places: steps.size, popups }
            })
            await page.evaluate(() => window.feudumFixture.forfeitRound())
            const { places, popups } = await seen
            expect(places, 'the steps slide the table').toBeGreaterThan(5)
            expect(popups).toEqual([])
        })
    })
}

for (const [view, fixture, space, from] of [
    ['sideways', 'cards-improve-town', Forest3, undefined],
    ['tablet', 'cards-improve-farm', Desert3, 'right'],
    ['phone', 'cards-tend-five-tiles', Forest2, 'left']
] as const) {
    test.describe(`a finger on the slide, ${view}`, () => {
        test.use(Views[view])

        test('Contract, Pick conventions: the map holds still under it, and goes on to the popup’s place as it lifts', async ({
            page
        }) => {
            const table = await tableIn(page, view, fixture)
            await table.playCard('Improve')
            await table.boardAtRest()
            if (from) {
                await panToEdge(table, litSpace(table, space), from)
            }
            const press = () =>
                table.pick(space).locator('[role="button"]').first().dispatchEvent('click')
            const map = () => boxOf(page.locator('[data-board-surface]'))
            const apart = (a: BoundingBox, b: BoundingBox) => Math.hypot(a.x - b.x, a.y - b.y)
            const lift = await stopTheSlide(table, press)
            const stopped = await map()
            await expect(table.popup()).toBeVisible()
            await page.waitForTimeout(300)
            expect(apart(await map(), stopped), 'it stands still under it').toBeLessThan(1)
            await lift()
            await expect
                .poll(async () => apart(await map(), stopped), 'it goes on')
                .toBeGreaterThan(5)
            await table.boardAtRest(table.popup())
            const stands = { map: await map(), popup: await boxOf(table.popup()) }

            const untouched = await tableIn(page, view, fixture)
            await untouched.playCard('Improve')
            await untouched.boardAtRest()
            if (from) {
                await panToEdge(untouched, litSpace(untouched, space), from)
            }
            await press()
            await expect(untouched.popup()).toBeVisible()
            await page.waitForTimeout(PastTheSlide)
            expect(apart(await map(), stands.map)).toBeLessThanOrEqual(1)
            expect(apart(await boxOf(untouched.popup()), stands.popup)).toBeLessThanOrEqual(1)
        })
    })
}

async function goneOut(page: Page, view: View, twoFingers = false) {
    const table = await tableIn(page, view, 'cards-migrate')
    await table.playCard('Migrate')
    await table.boardAtRest()
    await panToEdge(table, litSpace(table, Badlands4), 'right')
    const press = () =>
        table.pick(Badlands4).locator('[role="button"]').first().dispatchEvent('click')
    const held = await touchLitSpace(table, press)
    if (twoFingers) {
        const { x, y, width, height } = await boxOf(page.locator('[data-board-view]'))
        await held.another({ x: x + width / 2, y: y + 0.9 * height })
    }
    await table.undo().dispatchEvent('click')
    await expect(table.popup()).toHaveCount(0)
    await table.undo().dispatchEvent('click')
    await expect(table.lit()).toHaveCount(0)
    expect(await held.hasGone(), 'the ring under the finger has left the page').toBe(true)
    const place = async () => {
        const { x, y } = await boxOf(page.locator('[data-board-surface]'))
        return { x, y }
    }
    const stopped = await place()
    const slid = async () => {
        await page.waitForTimeout(PastTheSlide)
        const { x, y } = await place()
        return Math.hypot(x - stopped.x, y - stopped.y)
    }
    /** By the mouse, as no finger comes down again to be lifted. */
    const nextPick = async () => {
        await new ScenarioTable(page, false).playCard('Migrate')
        await press()
        await expect(table.popup()).toBeVisible()
    }
    return { ...held, nextPick, slid }
}

for (const view of ['sideways', 'tablet'] as const) {
    test.describe(`a finger on a lit space that goes out, ${view}`, () => {
        test.use(Views[view])

        for (const [ends, end] of [
            [
                'lifted',
                async ({ lift }: HeldSlide, page: Page) => {
                    await lift(0)
                    await expect(enlarged(page)).toHaveCount(1)
                    await page.keyboard.press('Escape')
                    await expect(enlarged(page)).toHaveCount(0)
                }
            ],
            ['cancelled', ({ cancel }: HeldSlide) => cancel()]
        ] as const) {
            test(`Contract, Pick conventions: once ${ends} it holds the map no more, and the next pick slides it`, async ({
                page
            }) => {
                const held = await goneOut(page, view)
                await end(held, page)
                await held.nextPick()
                expect(await held.slid(), 'the map slides').toBeGreaterThan(5)
            })
        }
    })
}

// Only a tap can be made in WebKit, so the space goes as the finger comes down on it.
test('Contract, Pick conventions: in WebKit too, a finger lifted off a lit space that has gone lets the map go on', async ({
    baseURL
}) => {
    const safari = await webkit.launch()
    try {
        const page = await safari.newPage({ ...Views.sideways, baseURL })
        const table = await tableIn(page, 'sideways', 'cards-migrate')
        await table.playCard('Migrate')
        await table.boardAtRest()
        const map = () => boxOf(page.locator('[data-board-surface]'))
        const stood = await map()
        const at = await litMidSlide(table, () =>
            table.pick(Badlands4).locator('[role="button"]').first().dispatchEvent('click')
        )
        const gone = await page.evaluateHandle(() => ({
            space: new Promise<boolean>((done) => {
                const goes = ({ target }: Event) => {
                    const space =
                        target instanceof Element && target.closest('[data-pick^="space:"]')
                    if (space) {
                        space.remove()
                    }
                    done(!!space)
                }
                window.addEventListener('touchstart', goes, { once: true })
            })
        }))
        const stopped = await map()
        expect(Math.abs(stopped.x - stood.x), 'the map has begun to slide').toBeGreaterThan(2)
        await page.touchscreen.tap(at.x, at.y)
        expect(await gone.evaluate(({ space }) => space), 'the finger is on the space').toBe(true)
        await page.clock.resume()
        await page.waitForTimeout(PastTheSlide)
        await expect(table.popup()).toHaveCount(0)
        const { x, y } = await map()
        expect(Math.hypot(x - stood.x, y - stood.y), 'the map goes on').toBeLessThan(1)
    } finally {
        await safari.close()
    }
})

test.describe('two fingers on a tablet', () => {
    test.use(Views.tablet)

    for (const [first, last] of [
        [0, 1],
        [1, 0]
    ] as const) {
        test(`Contract, Pick conventions: of two fingers, that on the space lifted ${first === 0 ? 'first' : 'last'}, the last off lets the map go`, async ({
            page
        }) => {
            const held = await goneOut(page, 'tablet', true)
            await held.lift(first)
            await held.nextPick()
            expect(await held.slid(), 'the other finger holds the map').toBeLessThan(1)
            await held.lift(last)
            expect(await held.slid(), 'the map slides').toBeGreaterThan(5)
        })
    }

    test('Contract, Pick conventions: a finger off the map, lifted, lets go of nothing the one on it holds', async ({
        page
    }) => {
        const table = await tableIn(page, 'tablet', 'cards-migrate')
        await table.playCard('Migrate')
        await table.boardAtRest()
        await panToEdge(table, litSpace(table, Badlands4), 'right')
        const map = page.locator('[data-board-surface]')
        const held = await touchLitSpace(table, () =>
            table.pick(Badlands4).locator('[role="button"]').first().dispatchEvent('click')
        )
        const stopped = await boxOf(map)
        const view = await boxOf(page.locator('[data-board-view]'))
        const off = await held.another({ x: view.x + view.width / 2, y: view.y + view.height + 40 })
        await held.lift(off)
        await page.waitForTimeout(PastTheSlide)
        expect(Math.abs((await boxOf(map)).x - stopped.x), 'the map is held').toBeLessThan(1)
        await held.lift(0)
        await expect
            .poll(async () => Math.abs((await boxOf(map)).x - stopped.x), 'the map goes on')
            .toBeGreaterThan(5)
    })
})

test.describe('a hold on a tablet', () => {
    test.use(Views.tablet)

    async function expectToGoOn(page: Page, before?: (table: ScenarioTable) => Promise<void>) {
        const table = await tableIn(page, 'tablet', 'cards-migrate')
        await table.playCard('Migrate')
        await table.boardAtRest()
        await panToEdge(table, litSpace(table, Badlands4), 'right')
        await before?.(table)
        const lift = await stopTheSlide(table, () =>
            table.pick(Badlands4).locator('[role="button"]').first().dispatchEvent('click')
        )
        const map = () => boxOf(page.locator('[data-board-surface]'))
        const { x } = await map()
        await lift()
        await expect
            .poll(async () => Math.abs((await map()).x - x), 'the map goes on')
            .toBeGreaterThan(5)
    }

    test('Contract, Pick conventions: after a lift that never came, a new finger lifted lets the map go on', async ({
        page
    }) => {
        // Before the game's own listener: the first touch ends unheard.
        await page.addInitScript(() => {
            const unheard = (event: Event) => event.stopImmediatePropagation()
            window.addEventListener('pointercancel', unheard, { capture: true, once: true })
        })
        await expectToGoOn(page, touchAndLeave)
    })

    test('Contract, Pick conventions: a pen holds the map as a finger does', async ({ page }) => {
        // A pen's touch comes with a pointer of its own kind.
        await page.addInitScript(() => {
            Object.defineProperty(PointerEvent.prototype, 'pointerType', { get: () => 'pen' })
        })
        await expectToGoOn(page)
    })
})

test.describe('a slide stopped short', () => {
    test.use(Views.desk)

    test('Contract, Pick conventions: a scroll that moves nothing stops the slide, and the popup stands whole where the map stopped', async ({
        page
    }) => {
        await openFixture(page, 'cards-improve-farm')
        const table = new ScenarioTable(page, false)
        await table.playCard('Improve')
        await table.boardAtRest()
        await panToEdge(table, litSpace(table, Desert3), 'right')
        await watchThePopup(page)
        const space = table.pick(Desert3)
        const map = page.locator('[data-board-surface]')
        const stopped = map.evaluate(async (surface) => {
            const from = surface.getBoundingClientRect().x
            while (Math.abs(surface.getBoundingClientRect().x - from) < 5) {
                await new Promise(requestAnimationFrame)
            }
            // The whole table's height is in view, so a scroll down it cuts the slide and moves
            // nothing.
            const scroll = { deltaY: 8, bubbles: true, cancelable: true }
            surface.dispatchEvent(new WheelEvent('wheel', scroll))
            return surface.getBoundingClientRect().x
        })
        await space.locator('[role="button"]').first().click()
        const at = await stopped
        await page.waitForTimeout(PastTheSlide)
        const [rest, view, box, ring] = await Promise.all([
            map.boundingBox(),
            page.locator('[data-board-view]').boundingBox(),
            table.popup().boundingBox(),
            space.boundingBox()
        ])
        assertExists(rest, 'the map is drawn')
        assertExists(view, 'the board has a view')
        assertExists(box, 'the popup is open')
        assertExists(ring, 'the space is drawn')
        expect(Math.abs(rest.x - at), 'the slide stopped there').toBeLessThan(1)
        expect(box.x).toBeGreaterThanOrEqual(view.x - 1)
        expect(box.x + box.width).toBeLessThanOrEqual(view.x + view.width + 1)
        expect(box.y).toBeGreaterThanOrEqual(view.y - 1)
        expect(box.y + box.height).toBeLessThanOrEqual(view.y + view.height + 1)
        const beside = Math.max(ring.x - box.x - box.width, box.x - ring.x - ring.width)
        const over = Math.max(ring.y - box.y - box.height, box.y - ring.y - ring.height)
        expect(Math.max(beside, over), 'the popup stands by its space').toBeLessThan(12)
    })
})
