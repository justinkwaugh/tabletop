import type { Locator, Page } from '@playwright/test'
import type { BoundingBox, Point } from '@tabletop/common'
import { expect, test } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { ZoomRow } from './locators.js'
import { mapPlace, SidewaysScale } from './mapPlace.js'
import { expectPressable, expectTargetSize, meets } from './pressable.js'
import { expectFewestLost, wholeInView } from './popupSlide.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

const touch = { hasTouch: true, isMobile: true }
/** In px. */
const Views = {
    desk: { viewport: { width: 1440, height: 900 } },
    tablet: { viewport: { width: 1024, height: 768 }, ...touch },
    phone: { viewport: { width: 375, height: 812 }, ...touch },
    'larger phone': { viewport: { width: 390, height: 844 }, ...touch },
    sideways: { viewport: { width: 812, height: 375 }, ...touch },
    'small sideways': { viewport: { width: 667, height: 375 }, ...touch }
} as const
type View = keyof typeof Views
const isSideways = (view: View) => view === 'sideways' || view === 'small sideways'
const isPhone = (view: View) => view !== 'desk' && view !== 'tablet'

/** In board units. */
const PictureSize = { desk: 44, phone: 58 } as const
/** In board units. */
const Rider = { vessel: 42, rise: 12, pawn: 46 } as const

interface Ways {
    readonly fixture: string
    readonly presses: readonly string[]
}
const Reaches: readonly Ways[] = [
    { fixture: 'move-port', presses: [] },
    { fixture: 'move-port-abandoned', presses: [] },
    { fixture: 'move-board-or-place', presses: [] },
    { fixture: 'move-ways-crowded', presses: ['pawn:p1:1'] },
    { fixture: 'move-ways-crowded', presses: ['pawn:p1:2'] },
    { fixture: 'move-way-popup', presses: ['pawn:p1:2'] },
    { fixture: 'move-ferry', presses: [] }
]
const Popups: readonly (Ways & { readonly space: string })[] = [
    { fixture: 'move-port-abandoned', presses: [], space: 'space:space.desert.2' },
    { fixture: 'move-board-or-place', presses: [], space: 'space:space.badlands.3' },
    { fixture: 'move-way-popup', presses: ['pawn:p1:2'], space: 'space:space.mountain.2' }
]

async function opened(page: Page, view: View, { fixture, presses }: Ways): Promise<ScenarioTable> {
    await openFixture(page, fixture)
    const table = new ScenarioTable(page, 'hasTouch' in Views[view])
    await table.playCard('Move')
    for (const press of presses) {
        await table.pressPick(press)
    }
    await table.settled()
    await table.boardAtRest()
    return table
}

async function brings(table: ScenarioTable, space: string): Promise<void> {
    await table.panTo(table.pick(space).locator('[role="button"]').first())
    await table.settled()
    await table.boardAtRest()
}

interface Named {
    readonly name: string
    readonly box: BoundingBox
}

function drawn(table: ScenarioTable, selector: string, by: string): Promise<Named[]> {
    return table.page.locator('[data-board-surface]').evaluate(
        (surface, [query, attribute]) =>
            [...surface.querySelectorAll(query)].map((one) => {
                const { x, y, width, height } = one.getBoundingClientRect()
                return {
                    name: one.getAttribute(attribute) ?? query,
                    box: { x, y, width, height }
                }
            }),
        [selector, by] as const
    )
}
const pictures = (table: ScenarioTable) => drawn(table, '[data-way-picture]', 'data-pick')
const onTheMap = async (table: ScenarioTable) => [
    ...(await drawn(
        table,
        '[data-world^="pawn:"], [data-world^="monster:"], [data-world^="vessel:"]',
        'data-world'
    )),
    ...(await drawn(table, '[data-chip-of]', 'data-chip-of'))
]
/** Across, in board units. */
const SpaceRing = 82
const LitRings = [
    ':is([data-pick-role="lit"], [data-pick-role="picked"]):not([data-way-picture]) > rect:first-of-type',
    '[data-second-ring]',
    '[data-pick-role="picked"] [data-pick-core] rect'
].join(', ')
function roundMeets(picture: BoundingBox, other: BoundingBox, round: boolean): boolean {
    const reach = picture.width / 2
    const corner = round ? Math.min(other.width, other.height) / 2 : 0
    const off = (at: number, from: number, span: number) =>
        Math.max(from + corner - at, 0, at - from - span + corner)
    const across = off(picture.x + reach, other.x, other.width)
    const down = off(picture.y + picture.height / 2, other.y, other.height)
    return Math.hypot(across, down) < reach + corner - 0.5
}

for (const view of [
    'desk',
    'tablet',
    'phone',
    'larger phone',
    'sideways',
    'small sideways'
] as const) {
    test.describe(view, () => {
        test.use(Views[view])

        for (const ways of Reaches) {
            test(`S27 Contract, Move: ${[ways.fixture, ...ways.presses].join(', ')}, no way’s picture stands over a piece, a rider, a vessel left there, a lit ring, a step count or another picture, each at its size`, async ({
                page
            }) => {
                const table = await opened(page, view, ways)
                const { scale } = await mapPlace(table)
                if (isSideways(view)) {
                    expect(scale).toBeCloseTo(SidewaysScale, 3)
                }
                const shown = await pictures(table)
                expect(shown.length).toBeGreaterThan(0)
                // A picked piece stands inside its ring, which the rings below test as round as it
                // is drawn.
                const others = (await onTheMap(table)).filter(
                    ({ name }) => !ways.presses.includes(name)
                )
                const rings = await drawn(table, LitRings, 'fill')
                const counts = await drawn(table, '[data-reach-count]', 'aria-label')
                expect(rings.length).toBeGreaterThan(0)
                const met = shown.flatMap(({ name, box }, index) => [
                    ...others
                        .filter((other) => roundMeets(box, other.box, false))
                        .map((other) => `${name} over ${other.name}`),
                    ...[...rings, ...counts, ...shown.slice(index + 1)]
                        .filter((other) => roundMeets(box, other.box, true))
                        .map((other) => `${name} over a ring, a count or a picture, ${other.name}`)
                ])
                expect(met).toEqual([])
                const discs = await drawn(table, '[data-way-art]', 'data-way-art')
                const size = PictureSize[isPhone(view) ? 'phone' : 'desk'] * scale
                for (const { box } of discs) {
                    expect(Math.abs(box.width - size)).toBeLessThanOrEqual(0.5)
                }
            })
        }

        test('S26 R-4.2.4 Contract, Move: a monster’s ways light in their kinds, with no picture', async ({
            page
        }) => {
            const table = await opened(page, view, {
                fixture: 'move-monster-route',
                presses: ['monster:sea-serpent']
            })
            await expect(page.locator('[data-board-surface] [data-reach-route]')).not.toHaveCount(0)
            await expect(page.locator('[data-board-surface] [data-way-picture]')).toHaveCount(0)
            await expect(table.lit()).not.toHaveCount(0)
        })

        test('S27 R-4.2.2 Contract, Drawn in code: a pawn stands high on its vessel, whose lower half shows', async ({
            page
        }) => {
            const table = await opened(page, view, { fixture: 'move-port', presses: [] })
            await table.pressPick('space:space.badlands.3')
            await table.boardAtRest()
            const { scale } = await mapPlace(table)
            const rider = page.locator('[data-world="pawn:p1:1"]')
            const vessel = await frameOf(rider.locator('[data-rides] svg'))
            const pawn = await frameOf(rider.locator('svg[aria-label*="pawn"]'))
            expect(Math.abs(vessel.width - Rider.vessel * scale)).toBeLessThanOrEqual(0.5)
            expect(Math.abs(pawn.width - Rider.pawn * scale)).toBeLessThanOrEqual(0.5)
            const shown = vessel.y + vessel.height - pawn.y - pawn.height
            expect(shown / vessel.height).toBeGreaterThanOrEqual(0.4)
            // The ring stands about the pawn's own place, so the pawn is measured from its middle.
            const ring = await boxOf(page.locator('[data-board-surface] [data-pick="pawn:p1:1"]'))
            const up = ring.y + ring.height / 2 - pawn.y - pawn.height / 2
            expect(Math.abs(up - Rider.rise * scale)).toBeLessThanOrEqual(0.5)
        })

        for (const ways of Popups) {
            test(`S26 S27 R-4.2.2 Contract, Pick conventions: ${ways.fixture}, the popup covers nothing lit, whole on the screen and off the played card, its tail to its own space`, async ({
                page
            }) => {
                const table = await opened(page, view, ways)
                await brings(table, ways.space)
                const before = await mapPlace(table)
                const shown = await wholeInView(table)
                expect(shown.length).toBeGreaterThan(0)
                await table.pressPick(ways.space)
                await table.settled()
                await table.boardAtRest(table.popup())
                expect((await mapPlace(table)).scale).toBeCloseTo(before.scale, 4)
                expect(await table.litUnderPopup()).toEqual([])
                await expectFewestLost(table, shown, ways.space)
                const popup = await boxOf(table.popup())
                const over = async (selector: string) => {
                    const boxes = await page.locator(selector).evaluateAll((all) =>
                        all.map((one) => {
                            const { x, y, width, height } = one.getBoundingClientRect()
                            return { x, y, width, height }
                        })
                    )
                    return boxes.filter((box) => meets(popup, box)).length
                }
                expect(await over('[data-board-surface] [data-pick-role="picked"]')).toBe(0)
                expect(
                    await over('[data-played-slot] :is([data-played-card], button, [role="img"])')
                ).toBe(0)
                expect(await over('[data-own-plate]')).toBe(0)
                expect(await over(ZoomRow)).toBe(0)

                // Held sideways it may stand past the map's foot, never past the screen's.
                const board = await boxOf(page.locator('[data-board-view]'))
                const foot = isSideways(view) ? Views[view].viewport.height : board.y + board.height
                expect(popup.x).toBeGreaterThanOrEqual(board.x)
                expect(popup.y).toBeGreaterThanOrEqual(board.y)
                expect(popup.x + popup.width).toBeLessThanOrEqual(board.x + board.width)
                expect(popup.y + popup.height).toBeLessThanOrEqual(foot)

                expect(await picturesUnderTail(page)).toEqual([])
                const tip = await tailTip(page)
                const off = async (target: string) => {
                    const { x, y, width, height } = await boxOf(table.pick(target))
                    return Math.hypot(tip.x - x - width / 2, tip.y - y - height / 2) - width / 2
                }
                expect(Math.abs(await off(ways.space))).toBeLessThanOrEqual(2)
                for (const { name } of await drawn(
                    table,
                    '[data-pick^="space:"][data-pick-role="lit"]',
                    'data-pick'
                )) {
                    if (name !== ways.space) {
                        expect(await off(name)).toBeGreaterThan(0)
                    }
                }

                const choices = table.popup().locator('[data-picture]')
                await expect(choices).toHaveCount(2)
                await expectPressable(table, choices)
                if (isPhone(view)) {
                    await expectTargetSize(table, choices)
                }
                const vessel = await boxOf(
                    table.popup().locator('[data-picture="vessel"] > svg').first()
                )
                expect(vessel.width).toBeCloseTo(isSideways(view) ? 34 : 40, 0)
            })
        }
    })
}

/** In board units. */
async function linesRound(table: ScenarioTable) {
    const { scale } = await mapPlace(table)
    return table.page.locator('[data-board-surface]').evaluate(
        (surface, [unit, ring]) => {
            const lines = [...surface.querySelectorAll('[data-reach-route]')].flatMap((route) => {
                const path = [...route.querySelectorAll('path')].at(-1)
                const onPage = path?.getScreenCTM()
                if (!path || !onPage) {
                    return []
                }
                const steps = Math.ceil(path.getTotalLength() / 3)
                const points = Array.from({ length: steps + 1 }, (_, step) =>
                    path
                        .getPointAtLength((path.getTotalLength() * step) / steps)
                        .matrixTransform(onPage)
                )
                const shows = points.filter((point) =>
                    [points[0], points[steps]].every(
                        (end) => Math.hypot(end.x - point.x, end.y - point.y) >= ring * unit
                    )
                )
                return [
                    {
                        ends: route.getAttribute('data-reach-route') ?? '',
                        medium: route.getAttribute('data-route-medium') ?? '',
                        far: route.hasAttribute('data-far'),
                        points: shows
                    }
                ]
            })
            return [...surface.querySelectorAll('[data-way-picture]')].map((picture) => {
                const medium = picture.getAttribute('data-way-picture') ?? ''
                const to = picture.getAttribute('data-way-to') ?? ''
                const { x, y, width, height } = picture.getBoundingClientRect()
                const middle = { x: x + width / 2, y: y + height / 2 }
                const off = lines.map(({ points, ...line }) => ({
                    ...line,
                    by:
                        Math.min(
                            ...points.map((one) => Math.hypot(one.x - middle.x, one.y - middle.y))
                        ) / unit
                }))
                const mine = off.filter(
                    (line) => !line.far && line.medium === medium && line.ends.endsWith(`>${to}`)
                )
                const others = off.filter((line) => !mine.includes(line))
                return {
                    way: `${medium}>${to}`,
                    own: Math.min(...mine.map(({ by }) => by)),
                    // Two ways to one space share their road, so either's picture tells of the same
                    // step.
                    steps: Math.min(
                        ...others
                            .filter(({ far, ends }) => !far && !ends.endsWith(`>${to}`))
                            .map(({ by }) => by)
                    ),
                    further: Math.min(...others.filter(({ far }) => far).map(({ by }) => by))
                }
            })
        },
        [scale, SpaceRing / 2] as const
    )
}

for (const view of ['phone', 'larger phone', 'sideways', 'small sideways'] as const) {
    test.describe(view, () => {
        test.use(Views[view])

        test('S27 R-4.2.2 Contract, Move: at a crowded port the flying machine’s picture stands on its own line, and a picture off its line is by no other way', async ({
            page
        }) => {
            const table = await opened(page, view, {
                fixture: 'move-ways-crowded',
                presses: ['pawn:p1:1']
            })
            const ways = await linesRound(table)
            const of = (way: string) => {
                const found = ways.find((one) => one.way === way)
                if (!found) {
                    throw new Error(`No picture for ${way}`)
                }
                return found
            }
            expect(of('flying-machine>space.island.2').own).toBeLessThan(3)
            expect(of('ship>space.badlands.3').own).toBeLessThan(3)
            expect(of('ship>space.desert.2').own).toBeLessThan(3)
            const submersible = of('submersible>space.desert.2')
            expect(submersible.steps - submersible.own).toBeGreaterThanOrEqual(PictureSize.phone)
            for (const { own, steps, further } of ways) {
                expect(own < 3 || own < Math.min(steps, further)).toBe(true)
            }
        })
    })
}

for (const view of ['phone', 'sideways', 'small sideways'] as const) {
    test.describe(view, () => {
        test.use(Views[view])
        const [abandoned, twoPopups] = Popups

        /** So no slide of the page counts. */
        async function stands(table: ScenarioTable): Promise<Point> {
            const place = await mapPlace(table)
            return { x: place.table.x - place.view.x, y: place.table.y - place.view.y }
        }
        async function expectStands(table: ScenarioTable, at: Point) {
            const now = await stands(table)
            expect(Math.abs(now.x - at.x)).toBeLessThanOrEqual(1)
            expect(Math.abs(now.y - at.y)).toBeLessThanOrEqual(1)
        }
        async function asks(table: ScenarioTable, space: string): Promise<Point> {
            await table.pressPick(space)
            await table.settled()
            await expect(table.popup()).toHaveAttribute('data-board-popup', space)
            await table.boardAtRest(table.popup())
            return stands(table)
        }

        for (const motion of ['reduce', 'no-preference'] as const) {
            test(`S27 Contract, Pick conventions: a way picked in the popup leaves the map where its own picture’s press does (${motion === 'reduce' ? 'reduced motion' : 'motion'})`, async ({
                page
            }) => {
                await page.emulateMedia({ reducedMotion: motion })
                const table = await opened(page, view, abandoned)
                await brings(table, abandoned.space)
                const picture = page.locator(
                    '[data-way-picture="ship"][data-way-to="space.desert.2"] [role="button"]'
                )
                await table.press(picture)
                await table.settled()
                const at = await stands(table)
                const again = await opened(page, view, abandoned)
                await brings(again, abandoned.space)
                await asks(again, abandoned.space)
                await again.press(again.popupRow('Place your ship'))
                await again.settled()
                await expect(again.popup()).toHaveCount(0)
                await expectStands(again, at)
            })
        }

        test('S27 Contract, Pick conventions: Escape and a press outside leave the popup and the map as they are, and Undo puts the map back', async ({
            page
        }) => {
            const table = await opened(page, view, twoPopups)
            await brings(table, twoPopups.space)
            const before = await stands(table)
            const open = await asks(table, twoPopups.space)
            await page.keyboard.press('Escape')
            await table.settled()
            await expect(table.popup()).toHaveCount(1)
            await expectStands(table, open)
            await page.locator('[data-played-slot] [data-played-card]').first().click()
            await page.keyboard.press('Escape')
            await table.settled()
            await expectStands(table, open)
            await table.press(table.undo())
            await table.settled()
            await expect(table.popup()).toHaveCount(0)
            await expectStands(table, before)
        })

        test('S27 Contract, Pick conventions: popups one after another, each undone, do not walk the map away', async ({
            page
        }) => {
            const table = await opened(page, view, twoPopups)
            for (const { space } of [twoPopups, abandoned, twoPopups, abandoned]) {
                await brings(table, space)
                const before = await stands(table)
                await asks(table, space)
                await table.press(table.undo())
                await table.settled()
                await expect(table.popup()).toHaveCount(0)
                await table.boardAtRest()
                await expectStands(table, before)
            }
        })

        test('S27 Contract, Pick conventions: a hand that moves the map under an open popup keeps it, the popup by its space', async ({
            page
        }) => {
            const table = await opened(page, view, twoPopups)
            const open = await asks(table, twoPopups.space)
            await table.touchPan(-40, 0)
            await table.settled()
            const moved = await stands(table)
            expect(Math.abs(moved.x - open.x)).toBeGreaterThan(10)
            await page.waitForTimeout(600)
            await expectStands(table, moved)
            const popup = await boxOf(table.popup())
            expect(await table.litUnderPopup()).toEqual([])
            const space = await boxOf(table.pick(twoPopups.space))
            const tip = await tailTip(page)
            const off = Math.hypot(
                tip.x - space.x - space.width / 2,
                tip.y - space.y - space.height / 2
            )
            expect(Math.abs(off - space.width / 2)).toBeLessThanOrEqual(2)
            expect(popup.width).toBeGreaterThan(0)
        })
    })
}

async function tailTip(page: Page): Promise<Point> {
    const rim = page.locator('[data-popup-tail] .rim')
    await expect(rim).toHaveCount(1)
    return rim.evaluate((path) => {
        if (!(path instanceof SVGPathElement)) {
            throw new Error('The tail is a path')
        }
        const [, x, y] = /L ([-\d.]+) ([-\d.]+) L/.exec(path.getAttribute('d') ?? '') ?? []
        const at = new DOMPoint(Number(x), Number(y)).matrixTransform(
            path.getScreenCTM() ?? undefined
        )
        return { x: at.x, y: at.y }
    })
}

function picturesUnderTail(page: Page): Promise<string[]> {
    return page.locator('[data-popup-tail] .rim').evaluate((path) => {
        if (!(path instanceof SVGPathElement)) {
            throw new Error('The tail is a path')
        }
        const onPage = path.getScreenCTM() ?? undefined
        const length = path.getTotalLength()
        const rim = Array.from({ length: 101 }, (_, step) =>
            path.getPointAtLength((length * step) / 100).matrixTransform(onPage)
        )
        return [...path.ownerDocument.querySelectorAll('[data-way-picture]')].flatMap((picture) => {
            const { x, y, width, height } = picture.getBoundingClientRect()
            const under = rim.some(
                (at) => Math.hypot(at.x - x - width / 2, at.y - y - height / 2) < width / 2
            )
            return under ? [picture.getAttribute('data-pick') ?? ''] : []
        })
    })
}

function frameOf(piece: Locator): Promise<BoundingBox> {
    return piece.evaluate((svg) => {
        if (!(svg instanceof SVGSVGElement) || !(svg.parentElement instanceof SVGGraphicsElement)) {
            throw new Error('A piece is drawn on the map')
        }
        const onPage = svg.parentElement.getScreenCTM() ?? undefined
        const [x, y, width, height] = [svg.x, svg.y, svg.width, svg.height].map(
            ({ baseVal }) => baseVal.value
        )
        const from = new DOMPoint(x, y).matrixTransform(onPage)
        const to = new DOMPoint(x + width, y + height).matrixTransform(onPage)
        return { x: from.x, y: from.y, width: to.x - from.x, height: to.y - from.y }
    })
}
