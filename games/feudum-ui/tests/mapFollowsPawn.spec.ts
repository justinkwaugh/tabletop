import type { Locator } from '@playwright/test'
import { assertExists, type BoundingBox, type Point } from '@tabletop/common'
import type { SpaceId } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { downInTheView, mapPlace, unmarkedTargets } from './mapPlace.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

interface Road {
    readonly from: SpaceId
    readonly to: SpaceId
}

const Walks = [
    {
        viewport: { width: 375, height: 812 },
        road: { from: 'space.desert.1', to: 'space.badlands.3' }
    },
    {
        viewport: { width: 390, height: 844 },
        road: { from: 'space.desert.1', to: 'space.badlands.3' }
    },
    {
        viewport: { width: 812, height: 375 },
        road: { from: 'space.desert.2', to: 'space.desert.5' }
    },
    {
        viewport: { width: 812, height: 375 },
        road: { from: 'space.forest.3', to: 'space.desert.4' }
    },
    {
        viewport: { width: 667, height: 375 },
        road: { from: 'space.desert.1', to: 'space.badlands.3' }
    }
] as const satisfies readonly { viewport: { width: number; height: number }; road: Road }[]

const Phones = [
    { width: 375, height: 812 },
    { width: 390, height: 844 },
    { width: 812, height: 375 },
    { width: 667, height: 375 }
] as const

/** In px. */
const Inside = 24
/** In board units. */
const RingWidth = 54
/** In ms. */
const FrameMs = 16
const MostFrames = 400

const Pawn = 'pawn:p1:1'

interface WalkFrame {
    readonly pawn: Point
    readonly map: BoundingBox
    readonly zoomRow: BoundingBox
    readonly view: { readonly width: number; readonly height: number }
    readonly waits: boolean
}

const TableWidth = 2388
const scaleOf = ({ map }: WalkFrame) => map.width / TableWidth

async function moveFrom(table: ScenarioTable, { from }: Road, ships = 0): Promise<void> {
    await table.page.evaluate(
        async ({ at, more }) => {
            const { host, seat, reload } = window.feudumFixture
            host.edit((state) => {
                const player = state.getPlayerState(seat)
                Object.assign(player.pawns[0], { spaceId: at })
                state.supply.vessels.ship -= more
                player.vessels.ship += more
            })
            await reload()
        },
        { at: from, more: ships }
    )
    await table.settled()
    await table.playCard('Move')
    await table.boardAtRest()
}

const readFrame = ({ page }: ScenarioTable): Promise<WalkFrame> =>
    page.evaluate((key) => {
        const boxIn = (element: Element | null) => {
            const view = document.querySelector('[data-board-view]')?.getBoundingClientRect()
            const box = element?.getBoundingClientRect()
            if (!view || !box) {
                throw new Error(`Nothing drawn for ${key}`)
            }
            return { x: box.x - view.x, y: box.y - view.y, width: box.width, height: box.height }
        }
        const board = document.querySelector('[data-board-view]')
        const { width, height } = boxIn(board)
        const corner = board?.getBoundingClientRect()
        const piece = document.querySelector<SVGGElement>(`[data-motion="${key}"]`)
        const place = piece?.getScreenCTM()
        // On a vessel it stands up from its place, so its picture alone is measured.
        const picture = piece?.querySelector<SVGSVGElement>('svg:not([data-rides] svg)')
        if (!place || !picture || !corner) {
            throw new Error(`No ${key} drawn`)
        }
        const top = picture.y.baseVal.value
        const middle = new DOMPoint(0, top + picture.height.baseVal.value / 2)
        const drawn = middle.matrixTransform(place)
        return {
            pawn: { x: drawn.x - corner.x, y: drawn.y - corner.y },
            zoomRow: boxIn(board?.querySelector('[data-zoom-row]') ?? null),
            map: boxIn(document.querySelector('[data-board-surface]')),
            view: { width, height },
            waits: window.feudumSession.viewWaits
        }
    }, Pawn)

/** As a key's press on it is, in view or a slide away. */
const pressThere = (target: Locator) => target.dispatchEvent('click')

const spaceIn = (table: ScenarioTable, spaceId: SpaceId): Locator =>
    table.pick(`space:${spaceId}`).locator('[role="button"]').first()

/**
 * One by one by the page's clock. `during` is called after each with how far the map has slid from
 * where it stood, in px.
 */
async function framesOf(
    table: ScenarioTable,
    send: () => Promise<void>,
    during: (slid: number) => Promise<void> = async () => {}
): Promise<WalkFrame[]> {
    const { page } = table
    const before = await readFrame(table)
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
    await send()
    const frames: WalkFrame[] = []
    for (let count = 0; count < MostFrames; count += 1) {
        const frame = await readFrame(table)
        if (!frame.waits && frames.length > 0) {
            break
        }
        frames.push(frame)
        await during(Math.hypot(frame.map.x - before.map.x, frame.map.y - before.map.y))
        await page.clock.runFor(FrameMs)
    }
    await page.clock.resume()
    expect(frames.length, 'the send plays, and ends').toBeLessThan(MostFrames)
    await table.settled()
    await table.boardAtRest()
    return frames
}

function ringOf(frame: WalkFrame): BoundingBox {
    const width = RingWidth * scaleOf(frame)
    return { x: frame.pawn.x - width / 2, y: frame.pawn.y - width / 2, width, height: width }
}

/** In px. */
function roomOf(frame: WalkFrame): number {
    const { x, y, width, height } = ringOf(frame)
    return Math.min(x, y, frame.view.width - x - width, frame.view.height - y - height)
}

function underZoomRow(frame: WalkFrame): boolean {
    const ring = ringOf(frame)
    const { x, y, width, height } = frame.zoomRow
    return (
        ring.x < x + width &&
        ring.x + ring.width > x &&
        ring.y < y + height &&
        ring.y + ring.height > y
    )
}

for (const { viewport, road } of Walks) {
    test.describe(`Contract, The board’s view: it goes with a pawn walked to ${road.to} at ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, hasTouch: true, isMobile: true })

        const opened = async (table: ScenarioTable) => {
            await table.page.clock.install()
            await openFixture(table.page, 'move-port')
            await moveFrom(table, road)
            const { view } = await readFrame(table)
            const end = await boxOf(spaceIn(table, road.to))
            const board = await boxOf(table.page.locator('[data-board-view]'))
            const past = {
                x: end.x + end.width - board.x > view.width,
                y: end.y < board.y || end.y + end.height - board.y > view.height
            }
            expect(past.x || past.y, 'the road leaves the view').toBe(true)
        }

        test('the pawn is in view on every frame, and the map keeps its size', async ({ page }) => {
            const table = new ScenarioTable(page, true)
            await opened(table)
            const frames = await framesOf(table, () => pressThere(spaceIn(table, road.to)))
            expect(frames.length).toBeGreaterThan(20)
            expect(Math.min(...frames.map(roomOf))).toBeGreaterThanOrEqual(Inside - 1)
            expect(frames.filter(underZoomRow)).toEqual([])
            const [first] = frames
            const slid = frames.map(({ map }) =>
                Math.hypot(map.x - first.map.x, map.y - first.map.y)
            )
            expect(Math.max(...slid), 'the map slides').toBeGreaterThan(20)
            expect(
                frames.map(scaleOf).filter((scale) => Math.abs(scale - scaleOf(first)) > 1e-4)
            ).toEqual([])
            const steps = slid.slice(1).map((at, index) => at - slid[index])
            expect(Math.max(...steps)).toBeLessThan(40)
            expect(Math.min(...steps)).toBeGreaterThan(-0.5)
        })

        test('a finger that drags the map as the pawn walks keeps it', async ({ page }) => {
            const table = new ScenarioTable(page, true)
            await opened(table)
            const touch = await page.context().newCDPSession(page)
            const view = await boxOf(page.locator('[data-board-view]'))
            const at = { x: view.x + 60, y: view.y + 60 }
            const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) =>
                touch.send('Input.dispatchTouchEvent', {
                    type,
                    touchPoints: x === undefined ? [] : [{ x: at.x + x, y: at.y }]
                })
            let dragged: BoundingBox | undefined
            const after: BoundingBox[] = []
            await framesOf(
                table,
                () => pressThere(spaceIn(table, road.to)),
                async (slid) => {
                    if (dragged) {
                        after.push((await readFrame(table)).map)
                        return
                    }
                    if (slid > 5) {
                        await send('touchStart', 0)
                        await send('touchMove', 15)
                        await send('touchMove', 40)
                        // Still for a moment, so the lift throws the map nowhere.
                        await page.clock.runFor(200)
                        await send('touchEnd')
                        dragged = (await readFrame(table)).map
                    }
                }
            )
            assertExists(dragged, 'the map was dragged as it slid')
            expect(after.length).toBeGreaterThan(5)
            const { x, y } = dragged
            expect(after.filter((map) => Math.hypot(map.x - x, map.y - y) > 1)).toEqual([])
        })
    })
}

test.describe('Contract, The board’s view: what a walk leaves', () => {
    test.use({ hasTouch: true, isMobile: true })
    for (const { viewport, road } of Walks) {
        test(`${viewport.width}x${viewport.height}, to ${road.to}: the landed pawn is in view till the turn passes; then ${viewport.width > viewport.height ? 'the map stays, but for the room the hand leaves' : 'the table takes its rest'}`, async ({
            page
        }) => {
            await page.setViewportSize(viewport)
            await page.clock.install()
            await openFixture(page, 'move-port')
            const table = new ScenarioTable(page, true)
            const rests = await mapPlace(table)
            await moveFrom(table, road)
            const frames = await framesOf(table, () => pressThere(spaceIn(table, road.to)))
            const last = frames.at(-1)
            assertExists(last, 'the send plays')
            expect(roomOf(last)).toBeGreaterThanOrEqual(Inside - 1)
            const after = await readFrame(table)
            if (viewport.width > viewport.height) {
                expect(Math.abs(after.map.x - last.map.x)).toBeLessThanOrEqual(1)
                const stands = downInTheView(last.map.y, last.map.width, after.view.height)
                expect(Math.abs(after.map.y - stands)).toBeLessThanOrEqual(1)
                expect(roomOf(after)).toBeGreaterThanOrEqual(Inside - 1)
            } else {
                const { scale, rest, table: stands } = await mapPlace(table)
                expect(scale).toBeCloseTo(rest, 3)
                expect(Math.abs(stands.x - rests.table.x)).toBeLessThanOrEqual(1)
                expect(Math.abs(stands.y - rests.table.y)).toBeLessThanOrEqual(1)
            }
        })
    }
})

test.describe('Contract, The board’s view: a walk sent by a finger', () => {
    test.use({ viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true })
    test('a tap on the part of a space that shows sends the pawn there, and the map goes with it', async ({
        page
    }) => {
        await page.clock.install()
        await openFixture(page, 'move-port')
        const table = new ScenarioTable(page, true)
        await moveFrom(table, { from: 'space.badlands.2', to: 'space.badlands.4' })
        const view = await boxOf(page.locator('[data-board-view]'))
        const end = await boxOf(spaceIn(table, 'space.badlands.4'))
        const foot = view.y + view.height
        expect(end.y + end.height, 'the space is cut by the foot').toBeGreaterThan(foot + 5)
        const at = { x: end.x + end.width / 2, y: (end.y + foot) / 2 }
        const frames = await framesOf(table, () => page.touchscreen.tap(at.x, at.y))
        const last = frames.at(-1)
        assertExists(last, 'the send plays')
        expect(frames[0].map.y - last.map.y, 'the map slides').toBeGreaterThan(20)
        expect(Math.min(...frames.map(roomOf))).toBeGreaterThanOrEqual(Inside - 1)
    })
})

test.describe('Contract, The board’s view: a walk on a desk whose map a hand placed', () => {
    test.use({ viewport: { width: 1440, height: 900 } })
    test('the map waits for the pawn to come into view, then keeps it there', async ({ page }) => {
        await page.clock.install()
        await openFixture(page, 'move-port')
        const table = new ScenarioTable(page, false)
        await moveFrom(table, { from: 'space.desert.1', to: 'space.badlands.3' })
        for (let press = 0; press < 2; press += 1) {
            await page.getByRole('button', { name: 'Zoom in' }).click()
            await table.boardAtRest()
        }
        const view = await boxOf(page.locator('[data-board-view]'))
        const from = { x: view.x + view.width - 200, y: view.y + view.height - 60 }
        await page.mouse.move(from.x, from.y)
        await page.mouse.down()
        for (let step = 1; step <= 10; step += 1) {
            await page.mouse.move(from.x - 62 * step, from.y)
        }
        // Still for a moment, so the lift throws the map nowhere.
        await page.waitForTimeout(200)
        await page.mouse.up()
        await table.boardAtRest()
        const frames = await framesOf(table, () => pressThere(spaceIn(table, 'space.badlands.3')))
        const isIn = ({ pawn, view: { width, height } }: WalkFrame) =>
            pawn.x >= 0 && pawn.x <= width && pawn.y >= 0 && pawn.y <= height
        const comes = frames.findIndex(isIn)
        expect(comes, 'the pawn sets off out of view, and comes into it').toBeGreaterThan(0)
        const [first] = frames
        const slid = frames.map(({ map }) => Math.hypot(map.x - first.map.x, map.y - first.map.y))
        expect(Math.max(...slid.slice(0, comes)), 'the map waits').toBeLessThan(1)
        const kept = frames.findIndex((frame) => roomOf(frame) >= Inside - 1)
        expect(kept, 'the pawn stands inside the edge').toBeGreaterThanOrEqual(comes)
        expect(Math.min(...frames.slice(kept).map(roomOf))).toBeGreaterThanOrEqual(Inside - 1)
        expect(Math.max(...slid), 'the map goes with it').toBeGreaterThan(20)
        expect(
            frames.map(scaleOf).filter((scale) => Math.abs(scale - scaleOf(first)) > 1e-4)
        ).toEqual([])
    })
})

test.describe('Contract, The board’s view: a walk with reduced motion', () => {
    test.use({ hasTouch: true, isMobile: true })
    for (const { viewport, road } of Walks) {
        test(`${viewport.width}x${viewport.height}, to ${road.to}: the map is placed once, with the pawn`, async ({
            page
        }) => {
            await page.setViewportSize(viewport)
            await page.emulateMedia({ reducedMotion: 'reduce' })
            await page.clock.install()
            await openFixture(page, 'move-port')
            const table = new ScenarioTable(page, true)
            await moveFrom(table, road)
            const before = await readFrame(table)
            const frames = await framesOf(table, () => pressThere(spaceIn(table, road.to)))
            const places = new Set(
                [before, ...frames].map(({ map }) => `${Math.round(map.x)},${Math.round(map.y)}`)
            )
            expect(places.size).toBe(2)
            const last = frames.at(-1)
            assertExists(last, 'the send plays')
            expect(roomOf(last)).toBeGreaterThanOrEqual(Inside - 1)
        })
    }
})

test.describe('Contract, Pick framing: a step staged past the edge', () => {
    for (const viewport of Phones) {
        test.describe(`${viewport.width}x${viewport.height}`, () => {
            test.use({ viewport, hasTouch: true, isMobile: true })
            test('the view shows the pawn where it now stands, and glows for what else is lit', async ({
                page
            }) => {
                await openFixture(page, 'move-reach-three')
                const table = new ScenarioTable(page, true)
                const sideways = viewport.width > viewport.height
                const road = sideways
                    ? ({ from: 'space.desert.2', to: 'space.desert.5' } as const)
                    : ({ from: 'space.desert.1', to: 'space.badlands.3' } as const)
                await moveFrom(table, road, 1)
                const view = await boxOf(page.locator('[data-board-view]'))
                const end = await boxOf(spaceIn(table, road.to))
                const past = Math.max(
                    end.x + end.width - view.x - view.width,
                    end.y + end.height - view.y - view.height
                )
                expect(past, 'the step is past the edge').toBeGreaterThan(0)
                const sent = await page.evaluate(() => window.feudumFixture.host.actions.length)
                await pressThere(spaceIn(table, road.to))
                await table.settled()
                await table.boardAtRest()
                expect(await page.evaluate(() => window.feudumFixture.host.actions.length)).toBe(
                    sent
                )
                expect(roomOf(await readFrame(table))).toBeGreaterThanOrEqual(0)
                await expect(table.lit()).not.toHaveCount(0)
                expect(await unmarkedTargets(table)).toEqual([])
            })
        })
    }
})
