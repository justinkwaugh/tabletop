import { assertExists, type Point } from '@tabletop/common'
import { expect, test } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { mapPlace } from './mapPlace.js'
import { expectFewestLost, pathOf, wholeInView } from './popupSlide.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

const touch = { hasTouch: true, isMobile: true }
const Views = {
    upright: { viewport: { width: 375, height: 812 }, ...touch },
    'wide upright': { viewport: { width: 390, height: 844 }, ...touch },
    sideways: { viewport: { width: 812, height: 375 }, ...touch },
    'small sideways': { viewport: { width: 667, height: 375 }, ...touch }
} as const

/** Their table a hand slides across at its rest. */
const Wide = {
    'a desk': { viewport: { width: 1440, height: 900 } },
    'a small desk': { viewport: { width: 1280, height: 720 } },
    'a tablet': { viewport: { width: 1024, height: 768 }, ...touch },
    'an upright tablet': { viewport: { width: 820, height: 1180 }, ...touch }
} as const

/** In px: the space with the room it keeps. */
const CloseToEdge = 32

interface Asks {
    readonly name: string
    readonly fixture: string
    readonly card?: string
    readonly presses?: readonly string[]
    readonly space?: string
    readonly closes: 'undo' | 'own space' | 'bare map'
}
const Popups: readonly Asks[] = [
    { name: 'the starting pawn’s characters', fixture: 'setup-pawn', closes: 'bare map' },
    {
        name: 'a Migrate’s characters',
        fixture: 'cards-migrate',
        card: 'Migrate',
        closes: 'own space'
    },
    {
        name: 'a Migrate’s, whose food a tile pays for',
        fixture: 'short-many-tiles',
        card: 'Migrate',
        closes: 'own space'
    },
    {
        name: 'two vessels',
        fixture: 'move-port-abandoned',
        card: 'Move',
        space: 'space:space.desert.2',
        closes: 'undo'
    },
    {
        name: 'a vessel there or one placed',
        fixture: 'move-board-or-place',
        card: 'Move',
        space: 'space:space.badlands.3',
        closes: 'undo'
    },
    {
        name: 'a road and a machine',
        fixture: 'move-way-popup',
        card: 'Move',
        presses: ['pawn:p1:2'],
        space: 'space:space.mountain.2',
        closes: 'undo'
    }
]

async function opened(table: ScenarioTable, { fixture, card, presses = [] }: Asks) {
    await openFixture(table.page, fixture)
    if (card) {
        await table.playCard(card)
    }
    for (const press of presses) {
        await table.pressPick(press)
    }
    await rests(table)
}

async function rests(table: ScenarioTable) {
    await table.settled()
    await table.boardAtRest()
}

async function stands(table: ScenarioTable): Promise<Point> {
    const place = await mapPlace(table)
    return { x: place.table.x - place.view.x, y: place.table.y - place.view.y }
}

async function asking(table: ScenarioTable, { space }: Asks): Promise<string[]> {
    if (space) {
        await table.panTo(table.pick(space).locator('[role="button"]').first())
        await rests(table)
        return [space]
    }
    return (await wholeInView(table)).flatMap(({ pick }) =>
        pick.startsWith('space:') ? [pick] : []
    )
}

async function opens(table: ScenarioTable, space: string) {
    await table.press(table.pick(space).locator('[role="button"]').first())
    await table.settled()
    await expect(table.popup()).toHaveAttribute('data-board-popup', space)
    await table.boardAtRest(table.popup())
}

async function goes(table: ScenarioTable, { closes }: Asks, space: string) {
    if (closes === 'bare map') {
        await table.pressBare()
    } else {
        const own = table.pick(space).locator('[role="button"]').first()
        await table.press(closes === 'undo' ? table.undo() : own)
    }
    await expect(table.popup()).toHaveCount(0)
    await rests(table)
}

for (const [view, use] of Object.entries(Views)) {
    test.describe(view, () => {
        test.use(use)

        for (const popup of Popups) {
            test(`Contract, Pick conventions: a popup slides out of the view the fewest that stood whole, and the picked piece only where no slide keeps it: ${popup.name}`, async ({
                page
            }) => {
                const table = new ScenarioTable(page, true)
                await opened(table, popup)
                const spaces = await asking(table, popup)
                expect(spaces.length).toBeGreaterThan(0)
                for (const space of spaces) {
                    const before = await wholeInView(table)
                    await opens(table, space)
                    await expectFewestLost(table, before, space)
                    await goes(table, popup, space)
                }
            })

            test(`Contract, Pick conventions: the map slides one way as a popup opens and one way back: ${popup.name}`, async ({
                page
            }) => {
                const table = new ScenarioTable(page, true)
                await opened(table, popup)
                const [space] = await asking(table, popup)
                for (const move of [() => opens(table, space), () => goes(table, popup, space)]) {
                    const { went, apart } = await pathOf(table, move)
                    expect(went).toBeLessThanOrEqual(apart + 2)
                }
            })

            test(`Contract, Pick conventions: the map goes back as a popup closes, and three times ends where it began: ${popup.name}`, async ({
                page
            }) => {
                const table = new ScenarioTable(page, true)
                await opened(table, popup)
                const [space] = await asking(table, popup)
                const began = await stands(table)
                let first: Point | undefined
                for (let time = 0; time < 3; time += 1) {
                    await opens(table, space)
                    const open = await stands(table)
                    first ??= open
                    expect(Math.hypot(open.x - first.x, open.y - first.y)).toBeLessThanOrEqual(1)
                    await goes(table, popup, space)
                    const now = await stands(table)
                    expect(Math.hypot(now.x - began.x, now.y - began.y)).toBeLessThanOrEqual(1)
                }
            })
        }
    })
}

/** In px. */
const LeftAt = 6
/** In px. */
const ZoomRowRoom = 48

async function slidTo(table: ScenarioTable, space: string, edge: 'left' | 'right') {
    const light = table.pick(space).locator('[role="button"]').first()
    const most = 250
    for (let pan = 0; pan < 8; pan += 1) {
        const [view, box] = await Promise.all([
            boxOf(table.page.locator('[data-board-view]')),
            boxOf(light)
        ])
        const at = edge === 'left' ? view.x + LeftAt : view.x + view.width - LeftAt - box.width
        const off = at - box.x
        // Held sideways the zoom row lies over the view's foot.
        const foot = view.y + view.height - ZoomRowRoom
        const lifts = (await table.isHeldSideways())
            ? Math.min(0, Math.round(foot - box.y - box.height))
            : 0
        if (Math.abs(off) < 2 && lifts === 0) {
            return
        }
        const across = Math.max(-most, Math.min(most, off))
        await (table.phone ? table.touchPan(across, lifts) : table.dragView(across, lifts))
        await rests(table)
    }
}

for (const [view, use] of Object.entries({ ...Views, ...Wide })) {
    test.describe(`after a hand, ${view}`, () => {
        test.use(use)

        for (const popup of Popups.filter(({ card }) => card === 'Move')) {
            test(`Contract, Pick framing: a popup that opens where a hand has slid the map to its edge stands whole in the view, and the map goes back: ${popup.name}`, async ({
                page
            }) => {
                const table = new ScenarioTable(page, 'hasTouch' in use)
                await opened(table, popup)
                const sideways = await table.isHeldSideways()
                const [space] = await asking(table, popup)
                for (const edge of ['left', 'right'] as const) {
                    await slidTo(table, space, edge)
                    const left = await stands(table)
                    const { went, apart } = await pathOf(table, () => opens(table, space))
                    expect(went, edge).toBeLessThanOrEqual(apart + 2)
                    const [seen, box, own] = await Promise.all([
                        boxOf(page.locator('[data-board-view]')),
                        boxOf(table.popup()),
                        boxOf(table.pick(space).locator('[role="button"]').first())
                    ])
                    // Held sideways a popup may hang past the view's foot, whole on the page.
                    const foot = sideways ? use.viewport.height : seen.y + seen.height
                    for (const [one, below] of [
                        [box, foot],
                        [own, seen.y + seen.height]
                    ] as const) {
                        expect(one.x, edge).toBeGreaterThanOrEqual(seen.x)
                        expect(one.x + one.width, edge).toBeLessThanOrEqual(seen.x + seen.width)
                        expect(one.y, edge).toBeGreaterThanOrEqual(seen.y)
                        expect(one.y + one.height, edge).toBeLessThanOrEqual(below)
                    }
                    await goes(table, popup, space)
                    const back = await stands(table)
                    expect(Math.hypot(back.x - left.x, back.y - left.y), edge).toBeLessThanOrEqual(
                        1
                    )
                }
            })
        }
    })
}

/** Past where a pick stands it. */
const LiftedBy = 80
/** In board units. */
const TableShape = { width: 2388, height: 841 } as const

for (const view of ['sideways', 'small sideways'] as const) {
    test.describe(`lifted by a hand, ${view}`, () => {
        test.use(Views[view])

        test('Contract, Pick framing: a popup opened on a map a hand has lifted past its foot leaves it there as it closes', async ({
            page
        }) => {
            const popup = Popups.find(({ name }) => name === 'two vessels')
            assertExists(popup, 'A popup of ways')
            const table = new ScenarioTable(page, true)
            await opened(table, popup)
            const [space] = await asking(table, popup)
            const liftedBy = async () => {
                const { view, table: map } = await mapPlace(table)
                return (
                    view.y +
                    view.height -
                    map.y -
                    (map.width * TableShape.height) / TableShape.width
                )
            }
            const most = 120
            for (let pan = 0; pan < 6 && (await liftedBy()) < LiftedBy; pan += 1) {
                await table.touchPan(0, Math.max(-most, (await liftedBy()) - LiftedBy))
                await rests(table)
            }
            const left = await stands(table)
            expect(await liftedBy()).toBeGreaterThan(ZoomRowRoom)
            await opens(table, space)
            await goes(table, popup, space)
            const back = await stands(table)
            expect(Math.hypot(back.x - left.x, back.y - left.y)).toBeLessThanOrEqual(1)
        })
    })
}

for (const view of ['upright', 'wide upright'] as const) {
    test.describe(`the far port, ${view}`, () => {
        test.use(Views[view])

        test('Contract, Pick framing: the popup of two ships slides the map until they and the port are whole, close to the view’s edge, and the picked pawn stays in view', async ({
            page
        }) => {
            const table = new ScenarioTable(page, true)
            const far = Popups.find(({ fixture }) => fixture === 'move-board-or-place')
            assertExists(far?.space, 'the far port asks')
            await opened(table, far)
            const pawns = async () =>
                (await wholeInView(table)).flatMap(({ pick, picked }) => (picked ? [pick] : []))
            const stood = await pawns()
            expect(stood).toEqual([expect.stringContaining('pawn:')])
            const light = table.pick(far.space).locator('[role="button"]').first()
            await light.dispatchEvent('click')
            await expect(table.popup()).toHaveAttribute('data-board-popup', far.space)
            await table.settled()
            await table.boardAtRest(table.popup())
            expect(await pawns()).toEqual(stood)
            const [view, popup, port] = await Promise.all([
                boxOf(page.locator('[data-board-view]')),
                boxOf(table.popup()),
                boxOf(light)
            ])
            const edge = view.x + view.width
            const past = edge - Math.max(popup.x + popup.width, port.x + port.width)
            expect(past).toBeGreaterThanOrEqual(0)
            expect(past).toBeLessThanOrEqual(CloseToEdge)
        })
    })
}
