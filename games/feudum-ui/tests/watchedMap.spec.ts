import type { Page } from '@playwright/test'
import { assertExists, type BoundingBox } from '@tabletop/common'
import { ActionType, type SpaceId } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { mapPlace, SidewaysScale } from './mapPlace.js'
import { frameByFrame } from './pageClock.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

const Phones = [
    { width: 812, height: 375 },
    { width: 667, height: 375 }
] as const

/** In px from its corner. */
interface WatchedFrame {
    readonly x: number
    readonly y: number
    readonly scale: number
    readonly flying: number
    readonly fight: boolean
    readonly asks: boolean
    readonly pawns: readonly number[]
    /** The page's own clock, in ms. */
    readonly at: number
}

declare global {
    interface Window {
        feudumWatchedFrames?: WatchedFrame[]
        feudumFlightsAt?: number[]
    }
}

const Actions = {
    /** Bram's Conquer of Ana's knight on Forest 2, seen by Cleo. */
    conquer: {
        fixture: 'conquer-asks',
        by: 'p2',
        seen: 'p3',
        action: {
            type: ActionType.Conquer,
            spaceId: 'space.forest.2',
            target: { kind: 'pawn', playerId: 'p1', n: 1 },
            revealsInfo: true
        },
        shows: ['space.forest.2'],
        brings: 'a fight'
    },
    /**
     * Ana's farmer walks from Forest 2 to Badlands 1, seen by Cleo; the turn then passes to Bram.
     */
    move: {
        fixture: 'move-last-step-farmer',
        by: 'p1',
        seen: 'p3',
        action: {
            type: ActionType.Move,
            steps: [
                {
                    piece: { kind: 'pawn', playerId: 'p1', n: 1 },
                    to: 'space.badlands.1',
                    medium: 'road'
                }
            ]
        },
        shows: ['space.forest.2', 'space.badlands.1'],
        brings: 'a walk'
    },
    /** R-3.8 Seen by Cleo. */
    influence: {
        fixture: 'cards-influence-two',
        by: 'p1',
        seen: 'p3',
        action: { type: ActionType.Influence, spaceIds: ['space.sea.1'] },
        shows: ['space.sea.1'],
        brings: 'a flight'
    },
    /**
     * R-3.14.2 Ana starves Bram's serf on Forest 2, who may answer; nothing flies. Seen by Cleo.
     */
    starve: {
        fixture: 'starve-asks',
        by: 'p1',
        seen: 'p3',
        action: {
            type: ActionType.StarveThePeople,
            spaceId: 'space.forest.2',
            targetPlayerId: 'p2',
            role: 'serf',
            revealsInfo: true
        },
        shows: ['space.forest.2'],
        brings: 'the ask'
    }
} as const

/** In ms of the page's clock. */
const SetsOff = 100

const FarSpace: SpaceId = 'space.mountain.2'

async function watchFrom(
    page: Page,
    { fixture, seen }: { fixture: string; seen: string },
    spaceId: SpaceId
): Promise<ScenarioTable> {
    await openFixture(page, fixture)
    await page.evaluate(
        async ({ watcher, on }) => {
            window.feudumFixture.host.edit((state) => {
                for (const [index, pawn] of state.getPlayerState(watcher).pawns.entries()) {
                    Object.assign(pawn, { spaceId: index === 0 ? on : undefined })
                }
            })
            await window.feudumFixture.reload()
            await window.feudumFixture.show(watcher)
        },
        { watcher: seen, on: spaceId }
    )
    const table = new ScenarioTable(page, true)
    await table.settled()
    await table.boardAtRest()
    return table
}

const spaceBox = (page: Page, spaceId: string): Promise<BoundingBox> =>
    boxOf(page.locator(`[data-board-surface] [data-open-site="${spaceId}"]`).first())

async function inView(page: Page, spaceId: string): Promise<boolean> {
    const box = await spaceBox(page, spaceId)
    const view = await boxOf(page.locator('[data-board-view]'))
    return (
        box.x >= view.x &&
        box.y >= view.y &&
        box.x + box.width <= view.x + view.width &&
        box.y + box.height <= view.y + view.height
    )
}

async function watchFrames(page: Page): Promise<void> {
    await page.evaluate(() => {
        const seen: WatchedFrame[] = []
        window.feudumWatchedFrames = seen
        const watch = () => {
            const map = document.querySelector('[data-board-surface]')?.getBoundingClientRect()
            const view = document.querySelector('[data-board-view]')?.getBoundingClientRect()
            if (map && view) {
                seen.push({
                    at: performance.now(),
                    x: map.x - view.x,
                    y: map.y - view.y,
                    scale: map.width / 2388,
                    flying: document.querySelectorAll('[data-flight]').length,
                    fight: document.querySelector('[data-fight-tally]') !== null,
                    asks: window.feudumSession.gameState.flow.starve !== undefined,
                    pawns: [...document.querySelectorAll('[data-world^="pawn:"]')].flatMap(
                        (pawn) => {
                            const at = pawn.getBoundingClientRect()
                            return [at.x - map.x, at.y - map.y]
                        }
                    )
                })
            }
            requestAnimationFrame(watch)
        }
        requestAnimationFrame(watch)
    })
}

for (const viewport of Phones) {
    test.describe(`Contract, Watching: the map held sideways at ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, hasTouch: true, isMobile: true })

        for (const late of [50, 100, 150]) {
            test(`on a slow phone, a frame each ${late} ms, a watched marker flies once the map stands`, async ({
                page
            }) => {
                const { influence } = Actions
                const table = await watchFrom(page, influence, FarSpace)
                await watchFrames(page)
                await frameByFrame(page, () => table.another('p1', influence.action), late)
                await table.boardAtRest()
                const frames = await page.evaluate(() => window.feudumWatchedFrames ?? [])
                const last = frames.at(-1)
                const flights = frames.filter(({ flying }) => flying > 0)
                expect(flights.length).toBeGreaterThan(1)
                const moved = flights.filter(
                    ({ x, y }) => Math.hypot(x - (last?.x ?? 0), y - (last?.y ?? 0)) > 1
                )
                expect(moved, 'the map moves in a flight').toEqual([])
            })
        }

        for (const [name, watched] of Object.entries(Actions)) {
            test(`another seat’s ${name} slides into view before ${watched.brings}, at one size`, async ({
                page
            }) => {
                const table = await watchFrom(page, watched, FarSpace)
                const out = await Promise.all(watched.shows.map((space) => inView(page, space)))
                expect(out).toContain(false)
                await watchFrames(page)
                await frameByFrame(page, () => table.another(watched.by, watched.action))
                await table.boardAtRest()
                for (const space of watched.shows) {
                    expect(await inView(page, space), space).toBe(true)
                }
                const frames = await page.evaluate(() => window.feudumWatchedFrames ?? [])
                expect(frames.length).toBeGreaterThan(5)
                const resized = frames.filter(
                    ({ scale }) => Math.abs(scale - SidewaysScale) > 0.001
                )
                expect(resized).toEqual([])
                const last = frames.at(-1)
                // A pawn's walk is no flight: the pawn itself moves on the map.
                const played = frames.filter(({ flying, fight, asks, pawns }, index) => {
                    if (watched.brings === 'the ask') {
                        return asks
                    }
                    if (watched.brings === 'a walk') {
                        const before = frames.at(Math.max(0, index - 1))?.pawns ?? []
                        return pawns.some((at, which) => Math.abs(at - before[which]) > 0.5)
                    }
                    return watched.brings === 'a fight' ? fight : flying > 0
                })
                expect(played.length).toBeGreaterThan(3)
                const moved = played.filter(
                    ({ x, y }) => Math.hypot(x - (last?.x ?? 0), y - (last?.y ?? 0)) > 1
                )
                expect(moved, `the map moves in ${watched.brings}`).toEqual([])
                const comes = frames.findLast(
                    ({ x, y }, index) =>
                        index > 0 &&
                        Math.hypot(x - frames[index - 1].x, y - frames[index - 1].y) > 0.1
                )
                assertExists(comes, 'The map slides')
                expect(played[0].at - comes.at).toBeGreaterThanOrEqual(0)
                expect(played[0].at - comes.at).toBeLessThanOrEqual(SetsOff)
            })

            test(`another seat’s ${name} moves nothing for a watcher who has slid the map`, async ({
                page
            }) => {
                const table = await watchFrom(page, watched, FarSpace)
                await table.touchPan(-60, 20)
                const before = await mapPlace(table)
                await table.another(watched.by, watched.action)
                const now = await mapPlace(table)
                expect(Math.abs(now.table.x - before.table.x)).toBeLessThanOrEqual(1)
                expect(
                    Math.abs(now.table.y - now.view.y - (before.table.y - before.view.y))
                ).toBeLessThanOrEqual(1)
            })
        }

        test('in full screen the map stays, and no piece flies under the hand’s strip', async ({
            page
        }) => {
            const { influence } = Actions
            const table = await watchFrom(page, influence, 'space.desert.4')
            await page.evaluate(async () => {
                window.feudumFixture.host.edit((state) => {
                    Object.assign(state.getPlayerState('p1').pawns[0], {
                        spaceId: 'space.desert.4'
                    })
                })
                await window.feudumFixture.reload()
            })
            await table.press(page.getByRole('button', { name: 'Enter full screen' }))
            await expect(page.locator('dialog:modal')).toHaveCount(1)
            await table.boardAtRest()
            // To the table's head: Desert 4 lies under the strip.
            await table.touchPan(0, 200)
            await table.touchPan(0, 200)
            const strip = await boxOf(page.locator('.expanded-hand'))
            const to = await spaceBox(page, 'space.desert.4')
            expect(to.y + to.height / 2).toBeGreaterThan(strip.y)
            await page.evaluate(() => {
                const lowest: number[] = []
                window.feudumFlightsAt = lowest
                const watch = () => {
                    for (const flight of document.querySelectorAll('[data-flight]')) {
                        const { y, height } = flight.getBoundingClientRect()
                        lowest.push(y + height / 2)
                    }
                    requestAnimationFrame(watch)
                }
                requestAnimationFrame(watch)
            })
            const before = await spaceBox(page, 'space.desert.4')
            await table.another('p1', {
                type: ActionType.Influence,
                spaceIds: ['space.desert.4']
            })
            const flown = await page.evaluate(() => window.feudumFlightsAt ?? [])
            expect(flown.length).toBeGreaterThan(3)
            expect(Math.max(...flown)).toBeLessThanOrEqual(strip.y + 1)
            const after = await spaceBox(page, 'space.desert.4')
            expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1)
        })

        test('another seat’s walk along a road in view already moves nothing', async ({ page }) => {
            const { move } = Actions
            const table = await watchFrom(page, move, 'space.forest.3')
            const shown = await Promise.all(move.shows.map((space) => inView(page, space)))
            expect(shown).not.toContain(false)
            const before = await mapPlace(table)
            await table.another(move.by, move.action)
            const now = await mapPlace(table)
            expect(Math.abs(now.table.x - before.table.x)).toBeLessThanOrEqual(1)
        })
    })
}
