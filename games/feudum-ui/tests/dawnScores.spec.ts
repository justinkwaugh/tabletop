import type { Page } from '@playwright/test'
import { assertExists, type BoundingBox, type Point } from '@tabletop/common'
import { Asked, askedOn, chipOf, collectionsSent, pressChip, Stand } from './collecting.js'
import { expect, test } from './errorWatch.js'
import { enlarged, seatLayer, ZoomRow } from './locators.js'
import { mapPlace } from './mapPlace.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

interface Tab {
    readonly id: string
    readonly column: string
    readonly seat: string
    readonly vp: number
    readonly box: BoundingBox
}

interface TableRow {
    readonly seat: string
    readonly cells: readonly string[]
}

interface ScoreFrame {
    readonly at: number
    readonly map: BoundingBox
    readonly view: BoundingBox
    readonly zoomRow: BoundingBox | undefined
    readonly tabs: readonly Tab[]
    readonly table: { readonly box: BoundingBox; readonly rows: readonly TableRow[] } | undefined
    readonly band: string
    readonly hand: boolean
    readonly summary: boolean
    readonly scores: Readonly<Record<string, number>>
    readonly updating: boolean
}

declare global {
    interface Window {
        feudumScoreFrames?: ScoreFrame[]
    }
}

const Columns = ['ranks', 'landscapes', 'regions', 'disloyalty', 'total'] as const

async function watchTheScores(page: Page): Promise<void> {
    await page.evaluate(
        ({ columns, zoom }) => {
            const frames: ScoreFrame[] = []
            window.feudumScoreFrames = frames
            const boxIn = (element: Element) => {
                const { x, y, width, height } = element.getBoundingClientRect()
                return { x, y, width, height }
            }
            const tabsDrawn = () =>
                [...document.querySelectorAll('[data-token="score"]')].flatMap((token) => {
                    const tab = token.querySelector('[data-score-tab]')
                    const plate = token.querySelector('[data-score-plate]')
                    return tab && plate && Number(token.getAttribute('opacity')) > 0.99
                        ? [
                              {
                                  id: token.getAttribute('data-transient') ?? '',
                                  column: tab.getAttribute('data-score-tab') ?? '',
                                  seat: tab.getAttribute('data-score-seat') ?? '',
                                  vp: Number(tab.getAttribute('data-score-vp')),
                                  box: boxIn(plate)
                              }
                          ]
                        : []
                })
            const tableDrawn = () => {
                const table = document.querySelector('[data-dawn-table]')
                return table
                    ? {
                          box: boxIn(table),
                          rows: [...table.querySelectorAll('[data-dawn-row]')].map((row) => ({
                              seat: row.getAttribute('data-dawn-seat') ?? '',
                              cells: columns.map(
                                  (column) =>
                                      row
                                          .querySelector(`[data-dawn-${column}]`)
                                          ?.textContent?.trim() ?? 'no cell'
                              )
                          }))
                      }
                    : undefined
            }
            const read = () => {
                const map = document.querySelector('[data-board-surface]')
                const view = document.querySelector('[data-board-view]')
                const row = document.querySelector(zoom)
                const { gameState, updatingVisibleState } = window.feudumSession
                if (map && view) {
                    frames.push({
                        at: performance.now(),
                        map: boxIn(map),
                        view: boxIn(view),
                        zoomRow: row ? boxIn(row) : undefined,
                        tabs: tabsDrawn(),
                        table: tableDrawn(),
                        band: [
                            ...document.querySelectorAll(
                                '[data-table-header] :is(.said, [data-band-words])'
                            )
                        ]
                            .map(({ textContent }) => textContent?.trim())
                            .join(''),
                        hand: document.querySelector('[data-bottom-hand]') !== null,
                        summary: document.querySelector('[data-end-table]') !== null,
                        scores: Object.fromEntries(
                            gameState.players.map(({ playerId, score }) => [playerId, score])
                        ),
                        updating: updatingVisibleState
                    })
                }
                if (window.feudumScoreFrames === frames) {
                    requestAnimationFrame(read)
                }
            }
            requestAnimationFrame(read)
        },
        { columns: Columns, zoom: ZoomRow }
    )
}

async function framesSeen(page: Page): Promise<readonly ScoreFrame[]> {
    return page.evaluate(() => {
        const frames = window.feudumScoreFrames ?? []
        window.feudumScoreFrames = undefined
        return frames
    })
}

/** R-3.2 */
const lastForfeit = (page: Page): Promise<void> =>
    page.evaluate(() => window.feudumFixture.forfeitRound())

const dawnTable = (page: Page) => page.locator('[data-dawn-table]')

async function dawnPlays(table: ScenarioTable): Promise<void> {
    const sent = lastForfeit(table.page)
    await expect(dawnTable(table.page)).toBeVisible({ timeout: 20_000 })
    await sent
    await table.settled()
    await expect(dawnTable(table.page)).toHaveCount(0, { timeout: 10_000 })
    await table.boardAtRest()
}

const within = (box: BoundingBox, view: BoundingBox, slack = 1) =>
    box.x >= view.x - slack &&
    box.y >= view.y - slack &&
    box.x + box.width <= view.x + view.width + slack &&
    box.y + box.height <= view.y + view.height + slack

const covers = (a: BoundingBox, b: BoundingBox, hair = 0.5) =>
    a.x + hair < b.x + b.width &&
    b.x + hair < a.x + a.width &&
    a.y + hair < b.y + b.height &&
    b.y + hair < a.y + a.height

const near = (a: BoundingBox, b: BoundingBox, slack = 0.05) =>
    Math.abs(a.x - b.x) < slack &&
    Math.abs(a.y - b.y) < slack &&
    Math.abs(a.width - b.width) < slack

const still = (frames: readonly ScoreFrame[]) =>
    frames.filter((frame, index) => index > 0 && near(frame.map, frames[index - 1].map))

const numberOf = (text: string) => (text === '–' ? 0 : Number(text.replace('−', '-')))

function tabsIn(frames: readonly ScoreFrame[], column?: string): readonly Tab[] {
    const all = frames.flatMap(({ tabs }) => tabs)
    return [...new Map(all.map((tab) => [tab.id, tab])).values()].filter(
        (tab) => column === undefined || tab.column === column
    )
}

/** The frames a tab may still be on its way in after its number: the table's last px. */
const SlideSlack = 4

const sumOf = (all: readonly number[]) => all.reduce((a, b) => a + b, 0)

const Sizes = [
    { width: 1440, height: 900 },
    { width: 1280, height: 800 },
    { width: 1024, height: 768 },
    { width: 375, height: 812 },
    { width: 390, height: 844 },
    { width: 812, height: 375 },
    { width: 667, height: 375 }
] as const

const isPhone = ({ width, height }: { readonly width: number; readonly height: number }) =>
    Math.min(width, height) < 500

async function bareMap(page: Page): Promise<Point> {
    const point = await page.evaluate(() => {
        const view = document.querySelector('[data-board-view]')
        const box = view?.getBoundingClientRect()
        const pressed = [
            ...(view?.querySelectorAll('button, [role="button"], [data-guild-board]') ?? [])
        ].map((control) => control.getBoundingClientRect())
        let most = 0
        let bare: Point | undefined
        for (let y = (box?.top ?? 0) + 12; box && y < box.bottom - 12; y += 8) {
            for (let x = box.left + 12; x < box.right - 12; x += 8) {
                const room = Math.min(
                    ...pressed.map(({ left, right, top, bottom }) =>
                        Math.hypot(
                            Math.max(left - x, x - right, 0),
                            Math.max(top - y, y - bottom, 0)
                        )
                    )
                )
                if (room > most) {
                    most = room
                    bare = { x, y }
                }
            }
        }
        return bare
    })
    assertExists(point, 'some of the map is bare')
    return point
}

const boardPressed = (page: Page) =>
    page.evaluate(() => ({
        sent: window.feudumFixture.host.state.actionCount,
        read: document.querySelectorAll('[data-enlarged], [data-guild-read]').length,
        expanded: document.querySelector('[aria-label="Exit full screen"]') !== null
    }))

async function dragAndBack(page: Page, phone: boolean, { x, y }: Point, by: number) {
    const ways = [by / 2, by, by / 2, 0]
    if (!phone) {
        await page.mouse.move(x, y)
        await page.mouse.down()
        for (const way of ways) {
            await page.mouse.move(x - way, y)
        }
        await page.mouse.up()
        return
    }
    const client = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: number) =>
        client.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: at === undefined ? [] : [{ x: at, y }]
        })
    await touch('touchStart', x)
    for (const way of ways) {
        await touch('touchMove', x - way)
    }
    await touch('touchEnd')
}

async function openTheDawn(page: Page, fixture: string, phone: boolean, seat?: string) {
    await openFixture(page, fixture)
    if (seat) {
        await page.evaluate((shown) => window.feudumFixture.show(shown), seat)
    }
    const table = new ScenarioTable(page, phone)
    await table.settled()
    await table.boardAtRest()
    return table
}

for (const viewport of Sizes.filter(({ height }) => height < 500)) {
    test.describe(`the whole table up: ${viewport.width} x ${viewport.height}`, () => {
        test.use({ viewport, hasTouch: true, isMobile: true })

        test('Contract, Phone layout: a dawn puts the map back at its size, and each score stands whole in its view', async ({
            page
        }) => {
            const table = await openTheDawn(page, 'dawn-scores', true, 'p2')
            const { scale } = await mapPlace(table)
            await page.locator('[data-board-view] button[aria-label="Zoom out"]').tap()
            await table.boardAtRest()
            expect((await mapPlace(table)).scale).toBeLessThan(scale * 0.8)
            await watchTheScores(page)
            await dawnPlays(table)
            const frames = await framesSeen(page)
            const [first] = frames
            const scored = frames.filter(({ tabs }) => tabs.length > 0)
            expect(scored.length).toBeGreaterThan(0)
            for (const { map } of scored) {
                expect(map.width).toBeGreaterThan(first.map.width * 1.2)
            }
            expect(new Set(scored.map(({ map }) => Math.round(map.width))).size).toBe(1)
            for (const tab of tabsIn(frames)) {
                const whole = still(frames).some(({ tabs, view }) =>
                    tabs.some(({ id, box }) => id === tab.id && within(box, view))
                )
                expect(whole, `${tab.column} ${tab.seat} ${tab.vp}`).toBe(true)
            }
            await table.boardAtRest()
            expect((await mapPlace(table)).scale).toBeCloseTo(scale, 3)
        })
    })
}

for (const [viewport, turned] of [
    [Sizes[3], Sizes[5]],
    [Sizes[5], Sizes[3]]
] as const) {
    test.describe(`turned: ${viewport.width} x ${viewport.height}`, () => {
        test.use({ viewport, hasTouch: true, isMobile: true })

        test('Contract, Round end: a phone turned as the scores count stands at its rest, with no tab cut', async ({
            page
        }) => {
            await page.setViewportSize(turned)
            const rested = await openTheDawn(page, 'dawn-scores', true)
            await lastForfeit(page)
            await tableEnds(page)
            await rested.settled()
            await rested.boardAtRest()
            const { scale } = await mapPlace(rested)
            await page.setViewportSize(viewport)
            const table = await openTheDawn(page, 'dawn-scores', true)
            await watchTheScores(page)
            const sent = lastForfeit(page)
            await expect(page.locator('[data-score-tab="landscapes"]').first()).toBeAttached({
                timeout: 20_000
            })
            await page.setViewportSize(turned)
            await sent
            await tableEnds(page)
            await table.settled()
            await table.boardAtRest()
            const frames = await framesSeen(page)
            const wide = turned.width > turned.height
            const after = frames.filter(({ view }) => view.width > 400 === wide)
            for (const { tabs, view } of after.slice(10)) {
                expect(tabs.filter(({ box }) => !within(box, view))).toEqual([])
            }
            expect((await mapPlace(table)).scale).toBeCloseTo(scale, 2)
        })
    })
}

for (const viewport of Sizes) {
    const phone = isPhone(viewport)
    test.describe(`${viewport.width} x ${viewport.height}`, () => {
        test.use({ viewport, hasTouch: phone, isMobile: phone })

        test('R-4.12.1, R-4.12.2 each score is shown where it is earned, and they add up in the table', async ({
            page
        }) => {
            // The seat is asked nothing after this dawn, so the table stands its whole time.
            const table = await openTheDawn(page, 'dawn-scores', phone, 'p2')
            await watchTheScores(page)
            await dawnPlays(table)
            const frames = await framesSeen(page)
            const steps = tabsIn(frames).map(({ column }) => column)
            expect([...new Set(steps)]).toEqual([
                'ranks',
                'landscapes',
                'regions',
                'disloyalty',
                'fill'
            ])
            const last = frames.findLast(({ table: drawn }) => drawn)
            assertExists(last?.table, 'the table was drawn')
            expect(last.table.rows).toHaveLength(5)
            for (const { seat, cells } of last.table.rows) {
                const points = cells.map(numberOf)
                for (const [index, column] of Columns.slice(0, 4).entries()) {
                    const tabs = tabsIn(frames, column).filter((tab) => tab.seat === seat)
                    expect(sumOf(tabs.map(({ vp }) => vp)), `${seat}: ${column}`).toBe(
                        points[index]
                    )
                }
                expect(sumOf(points.slice(0, 4))).toBe(points[4])
                expect(last.scores[seat] - frames[0].scores[seat]).toBe(points[4])
            }
            for (const { seat } of last.table.rows) {
                expect(new Set(frames.map(({ scores }) => scores[seat])).size).toBeLessThanOrEqual(
                    2
                )
            }

            const seenAt = new Map<string, number>()
            for (const [index, { tabs, view }] of frames.entries()) {
                for (const { id, box } of tabs) {
                    if (!seenAt.has(id) && within(box, view)) {
                        seenAt.set(id, index)
                    }
                }
            }
            for (const [index, { table: drawn }] of frames.entries()) {
                for (const { seat, cells } of drawn?.rows ?? []) {
                    for (const [column, name] of Columns.slice(0, 4).entries()) {
                        const shown = tabsIn(frames, name).filter(
                            ({ id, seat: whose }) =>
                                whose === seat && (seenAt.get(id) ?? Infinity) <= index + SlideSlack
                        )
                        expect(
                            Math.abs(numberOf(cells[column])),
                            `${seat}: ${name}, frame ${index}`
                        ).toBeLessThanOrEqual(Math.abs(sumOf(shown.map(({ vp }) => vp))))
                    }
                }
            }

            const stood = still(frames)
            for (const tab of tabsIn(frames)) {
                const shown = stood.some(({ tabs, view, zoomRow }) => {
                    const drawn = tabs.find(({ id }) => id === tab.id)
                    return (
                        drawn && within(drawn.box, view) && !(zoomRow && covers(drawn.box, zoomRow))
                    )
                })
                expect(shown, `${tab.column} ${tab.seat} ${tab.vp}`).toBe(true)
            }
            for (const { tabs } of stood) {
                for (const [index, tab] of tabs.entries()) {
                    expect(tabs.slice(index + 1).filter(({ box }) => covers(tab.box, box))).toEqual(
                        []
                    )
                }
            }
        })

        for (const fixture of ['dawn-refused', 'dawn-writs'] as const) {
            test(`R-4.12 the table stands whole in the hand’s place, and the view changes once: ${fixture}`, async ({
                page
            }) => {
                const table = await openTheDawn(page, fixture, phone)
                await watchTheScores(page)
                await dawnPlays(table)
                await expect(page.locator('[data-bottom-hand]')).toBeVisible()
                await table.boardAtRest()
                const all = await framesSeen(page)
                const frames = all.slice(all.findIndex(({ band }) => band === 'Dawn II'))
                const stands = frames.filter((frame) => frame.table)
                for (const { table: drawn, view } of stands) {
                    assertExists(drawn, 'the table is drawn')
                    expect(within(drawn.box, { x: 0, y: 0, ...viewport })).toBe(true)
                    expect(drawn.box.y).toBeGreaterThanOrEqual(view.y + view.height - 1)
                }
                const heights = frames.map(({ view }) => Math.round(view.height))
                const changes = heights.flatMap((height, index) =>
                    index > 0 && height !== heights[index - 1] ? [index] : []
                )
                const comes = frames.findIndex((frame) => frame.table)
                // Upright a watched turn's place is as tall as the table's, but with writs over the
                // hand.
                const same = phone && viewport.width < viewport.height && fixture === 'dawn-refused'
                expect(changes, 'the view’s changes').toEqual(same ? [] : [comes])
                const over = frames.filter(({ at }) => at > frames[comes].at + 450)
                const before = frames.slice(0, comes)
                for (const part of [before, over]) {
                    for (const { map } of part) {
                        expect(Math.abs(map.width - part[0].map.width)).toBeLessThan(1)
                    }
                }
                if (phone && viewport.width > viewport.height) {
                    expect(Math.abs(before[0].map.width - over[0].map.width)).toBeLessThan(0.1)
                }
                expect(frames.filter((frame) => frame.table && frame.hand)).toEqual([])
            })
        }
    })
}

for (const viewport of [Sizes[5], Sizes[6]]) {
    test.describe(`collecting: ${viewport.width} x ${viewport.height}`, () => {
        test.use({ viewport, hasTouch: true, isMobile: true })

        test('R-4.12.3 a seat asked to collect has the board in view, its chip on it, in the place’s room', async ({
            page
        }) => {
            const table = await openTheDawn(page, 'dawn-roll', true)
            await lastForfeit(page)
            await table.settled()
            await table.boardAtRest()
            await table.boardAtRest(page.locator(Stand))
            const [view, zoomRow, chip] = [
                await page.locator('[data-board-view]').boundingBox(),
                await page.locator(ZoomRow).boundingBox(),
                await page.locator(Stand).boundingBox()
            ]
            assertExists(view, 'the board has a view')
            assertExists(zoomRow, 'the zoom row is drawn')
            expect(view.height).toBeGreaterThan(3 * zoomRow.height)
            assertExists(chip, 'the chip is drawn')
            expect(within(chip, view), 'the chip in the view').toBe(true)
            await expect(page.locator('[data-dawn-place]')).toHaveCount(0)
        })
    })
}

for (const viewport of [Sizes[0], Sizes[3], Sizes[5]]) {
    const phone = isPhone(viewport)
    test.describe(`the band and the skip: ${viewport.width} x ${viewport.height}`, () => {
        test.use({ viewport, hasTouch: phone, isMobile: phone })

        const press = async (page: Page, spot?: Point) => {
            const view = await page.locator('[data-board-view]').boundingBox()
            assertExists(view, 'the board has a view')
            const at = spot ?? { x: view.x + view.width * 0.7, y: view.y + view.height * 0.4 }
            await (phone ? page.touchscreen.tap(at.x, at.y) : page.mouse.click(at.x, at.y))
        }

        test('R-4.12 the band says Dawn and the epoch until the table goes', async ({ page }) => {
            const table = await openTheDawn(page, 'dawn-refused', phone)
            await watchTheScores(page)
            await dawnPlays(table)
            const frames = await framesSeen(page)
            const first = frames.findIndex(({ band }) => band === 'Dawn II')
            const last = frames.findLastIndex(({ table: drawn }) => drawn)
            expect(first).toBeGreaterThan(-1)
            expect(new Set(frames.slice(first, last + 1).map(({ band }) => band))).toEqual(
                new Set(['Dawn II'])
            )
            expect(frames.at(-1)?.band).not.toContain('Dawn')
        })

        test('R-4.12.3 a seat asked to collect has its press at once', async ({ page }) => {
            const table = await openTheDawn(page, 'dawn-roll', phone)
            await watchTheScores(page)
            await lastForfeit(page)
            await table.settled()
            await expect(dawnTable(page)).toHaveCount(0)
            const frames = await framesSeen(page)
            expect(frames.at(-1)?.band).toBe('Your turn')
            const shows = frames.findLastIndex(({ updating }) => updating) + 1
            expect(frames.slice(shows + 2).filter((frame) => frame.table)).toEqual([])
        })

        test('R-4.12.3 a press that ends the dawn, and one right after it, answer no landscape', async ({
            page
        }) => {
            const table = await openTheDawn(page, 'dawn-roll', phone)
            await lastForfeit(page)
            await table.settled()
            await table.boardAtRest(page.locator(Stand))
            const [spaceId] = await askedOn(page)
            const box = await chipOf(page, spaceId).locator('[data-collect="take"]').boundingBox()
            assertExists(box, 'the chip is drawn')
            const spot = { x: box.x + box.width / 2, y: box.y + box.height / 2 }

            for (const gap of [40, 250]) {
                const again = await openTheDawn(page, 'dawn-roll', phone)
                const sent = lastForfeit(page)
                await expect(dawnTable(page)).toBeVisible({ timeout: 20_000 })
                await expect(page.locator(`${Stand}, ${Asked}`)).toHaveCount(0)
                await press(page, spot)
                await page.waitForTimeout(gap)
                await expect(page.locator(Stand)).toHaveCount(0)
                await press(page, spot)
                await sent
                await again.settled()
                await again.boardAtRest(page.locator(Stand))
                expect(await collectionsSent(page)).toEqual([])
                expect(await askedOn(page)).toEqual([spaceId])
                await expect(dawnTable(page)).toHaveCount(0)
            }
        })

        for (const ends of ['by itself', 'by a press'] as const) {
            test(`Contract, Round end: a dawn that ends ${ends}: a press as the chips come up is still the dawn’s, a later one answers`, async ({
                page
            }) => {
                const table = await openTheDawn(page, 'dawn-roll', phone)
                const sent = lastForfeit(page)
                if (ends === 'by a press') {
                    await expect(dawnTable(page)).toBeVisible({ timeout: 20_000 })
                    await press(page)
                }
                const [spaceId, came] = await page.evaluate(async (stand) => {
                    const frame = () => new Promise((done) => requestAnimationFrame(done))
                    const take = () => document.querySelector(`${stand} [data-collect="take"]`)
                    for (let chip = take(); ; chip = take()) {
                        const box = chip?.getBoundingClientRect()
                        if (chip && box) {
                            const at = {
                                clientX: box.x + box.width / 2,
                                clientY: box.y + box.height / 2
                            }
                            chip.dispatchEvent(
                                new MouseEvent('click', {
                                    ...at,
                                    bubbles: true,
                                    cancelable: true,
                                    detail: 1
                                })
                            )
                            const space = chip.closest('[data-collect-space]')
                            return [
                                space?.getAttribute('data-collect-space') ?? '',
                                performance.now()
                            ] as const
                        }
                        await frame()
                    }
                }, Stand)
                await sent
                await table.settled()
                await table.boardAtRest(page.locator(Stand))
                expect(await collectionsSent(page)).toEqual([])
                expect(await askedOn(page)).toEqual([spaceId])
                await page.waitForFunction((since) => performance.now() - since > 600, came)
                await pressChip(table, spaceId, 'take')
                await expect.poll(() => collectionsSent(page)).toHaveLength(1)
            })
        }

        test('Contract, The board’s view: once the dawn is over the view goes to the landscapes in one move and stays', async ({
            page
        }) => {
            const table = await openTheDawn(page, 'dawn-collects', phone)
            await watchTheScores(page)
            await lastForfeit(page)
            await table.settled()
            await table.boardAtRest(page.locator(Stand))
            await page.waitForTimeout(1000)
            const frames = await framesSeen(page)
            const shows = frames.findLastIndex(({ updating }) => updating) + 1
            const after = frames.slice(shows)
            const moves = after.flatMap(({ map }, index) => {
                const last = after[index - 1]?.map
                const moved = last && Math.hypot(map.x - last.x, map.y - last.y) > 0.5
                return moved ? [after[index].at] : []
            })
            const rests = moves.filter((at, index) => index > 0 && at - moves[index - 1] > 150)
            expect(rests).toEqual([])
            await expect(page.locator(Stand).first()).toBeInViewport({ ratio: 0.99 })
        })

        test('R-6.1 the last dawn: “Dawn V”, then the end table and “End of game”', async ({
            page
        }) => {
            const table = await openTheDawn(page, 'dawn-last', phone)
            await watchTheScores(page)
            await lastForfeit(page)
            await table.settled()
            await expect(page.locator('[data-end-table]')).toBeVisible()
            const frames = await framesSeen(page)
            // R-6.1
            expect(frames.filter((frame) => frame.table)).toEqual([])
            const bands = frames.filter(({ summary }) => summary).map(({ band }) => band)
            expect(bands.filter((band, index) => band !== bands[index - 1])).toEqual([
                'Dawn V',
                'End of game'
            ])
            expect(frames.at(-1)).toMatchObject({ band: 'End of game', summary: true, hand: false })
        })

        test('R-6.1, R-4.12.3 the last dawn, a seat still to collect: “Your turn” between', async ({
            page
        }) => {
            const table = await openTheDawn(page, 'dawn-last-collect', phone)
            await watchTheScores(page)
            await lastForfeit(page)
            await table.settled()
            const frames = await framesSeen(page)
            expect(frames.map(({ band }) => band)).toContain('Dawn V')
            expect(frames.at(-1)).toMatchObject({ band: 'Your turn', summary: false })
        })

        test('R-1.2 a press shows the whole table for its 2 s, and a second closes it', async ({
            page
        }) => {
            for (const closes of [false, true]) {
                const table = await openTheDawn(page, 'dawn-refused', phone)
                await watchTheScores(page)
                const sent = lastForfeit(page)
                await expect(dawnTable(page)).toBeVisible({ timeout: 20_000 })
                const before = await boardPressed(page)
                await press(page)
                await sent
                await expect(dawnTable(page)).toBeVisible()
                await expect(page.locator('[data-score-tab]')).toHaveCount(0)
                expect(await boardPressed(page)).toEqual(before)
                const totals = await dawnTable(page).locator('[data-dawn-total]').allTextContents()
                expect(totals).toHaveLength(3)
                await expect(dawnTable(page).locator('[data-dawn-disloyalty]').first()).toHaveText(
                    '–'
                )
                if (closes) {
                    await press(page)
                    await expect(dawnTable(page)).toHaveCount(0, { timeout: 700 })
                }
                await tableEnds(page)
                await expect(page.locator('[data-bottom-hand]')).toBeVisible()
                await table.settled()
                const frames = await framesSeen(page)
                const [first] = frames
                const { scores } = frames[frames.length - 1]
                expect(totals.map(Number)).toEqual(
                    Object.keys(scores).map((seat) => scores[seat] - first.scores[seat])
                )
                const stood = frames.filter((frame) => frame.table)
                const pressed = stood.findIndex(({ updating }) => !updating)
                const seconds = (stood[stood.length - 1].at - stood[pressed].at) / 1000
                if (closes) {
                    expect(seconds).toBeLessThan(1.8)
                } else {
                    expect(seconds).toBeGreaterThan(1.6)
                    expect(seconds).toBeLessThan(2.6)
                }
            }
        })

        test('R-1.2 on a screen the seats share, the table comes with the scores and stands full for its 2 s with nobody pressing', async ({
            page
        }) => {
            const table = await openTheDawn(page, 'dawn-refused', phone)
            await page.evaluate(() => window.feudumFixture.showAll())
            await table.settled()
            await table.boardAtRest()
            await watchTheScores(page)
            // The round's last card is on the table already: its seat forfeits it.
            await (phone ? table.forfeit().tap() : table.forfeit().click())
            await expect(dawnTable(page)).toBeVisible({ timeout: 20_000 })
            await table.settled()
            await tableEnds(page)
            await expect(page.locator('[data-bottom-hand]')).toBeVisible()
            const frames = await framesSeen(page)
            const stood = frames.filter((frame) => frame.table)
            const totalsOf = ({ table: shown }: ScoreFrame) =>
                (shown?.rows ?? []).map(({ cells }) => numberOf(cells[cells.length - 1]))
            const [first] = frames
            const { scores } = frames[frames.length - 1]
            const totals = Object.keys(scores).map((seat) => scores[seat] - first.scores[seat])
            expect(totals).toHaveLength(3)
            expect(totals.some((gained) => gained !== 0)).toBe(true)
            const [came] = stood
            const last = stood[stood.length - 1]
            expect(totalsOf(came)).not.toEqual(totals)
            expect(totalsOf(last)).toEqual(totals)
            expect(frames.filter(({ at }) => at >= came.at && at <= last.at)).toHaveLength(
                stood.length
            )
            const counting = stood.findLast((frame) => totalsOf(frame).join() !== totals.join())
            const playing = frames.findLast(({ updating }) => updating)
            assertExists(counting, 'the table counts up')
            assertExists(playing, 'the dawn plays in steps')
            expect((last.at - counting.at) / 1000).toBeGreaterThan(1.6)
            expect((last.at - playing.at) / 1000).toBeLessThan(2.6)
        })

        test('Contract, Card preview: a card read as a dawn begins goes back with a press, which ends no step', async ({
            page
        }) => {
            const table = await openTheDawn(page, 'dawn-refused', phone)
            await table.openSeat('p2')
            await table.press(seatLayer(page).locator('[data-enlarge$=" card"]').first())
            await table.grown(enlarged(page))
            await watchTheScores(page)
            const sent = lastForfeit(page)
            await expect(page.locator('[data-step-ring]').first()).toBeAttached({ timeout: 20_000 })
            await expect(enlarged(page)).toBeVisible()
            const view = await page.locator('[data-board-view]').boundingBox()
            assertExists(view, 'the board has a view')
            await press(page, { x: view.x + 6, y: view.y + 6 })
            await expect(enlarged(page)).toHaveCount(0)
            await sent
            await tableEnds(page)
            expect(new Set(tabsIn(await framesSeen(page)).map(({ column }) => column))).toContain(
                'ranks'
            )
        })

        for (const gap of phone ? [40, 200] : [40]) {
            test(`R-1.2 two presses ${gap} ms apart as the table comes: it goes, and full screen stays as it was`, async ({
                page
            }) => {
                const table = await openTheDawn(page, 'dawn-refused', phone)
                const sent = lastForfeit(page)
                await expect(dawnTable(page)).toBeVisible({ timeout: 20_000 })
                const bare = await bareMap(page)
                await press(page, bare)
                await page.waitForTimeout(gap)
                await press(page, bare)
                await expect(dawnTable(page)).toHaveCount(0, { timeout: 700 })
                await sent
                await table.settled()
                await expect(page.getByRole('button', { name: 'Enter full screen' })).toHaveCount(1)
                await expect(page.getByRole('button', { name: 'Exit full screen' })).toHaveCount(0)
                await expect(page.locator('[data-bottom-hand]')).toBeVisible()
            })
        }

        test('R-1.2 a quick drag that ends where it began ends no step', async ({ page }) => {
            const table = await openTheDawn(page, 'dawn-scores', phone, 'p2')
            const sent = lastForfeit(page)
            await expect(dawnTable(page)).toBeVisible({ timeout: 20_000 })
            await dragAndBack(page, phone, await bareMap(page), 60)
            await page.waitForTimeout(200)
            const plays = () => page.evaluate(() => window.feudumSession.updatingVisibleState)
            expect(await plays()).toBe(true)
            await press(page)
            await expect.poll(plays, { timeout: 700 }).toBe(false)
            await sent
            await table.settled()
        })

        if (phone) {
            for (const ends of ['by itself', 'by two presses'] as const) {
                test(`Contract, Phone layout: a dawn over ${ends}, a double tap on the map opens full screen again`, async ({
                    page
                }) => {
                    const table = await openTheDawn(page, 'dawn-refused', phone)
                    const sent = lastForfeit(page)
                    await expect(dawnTable(page)).toBeVisible({ timeout: 20_000 })
                    if (ends === 'by two presses') {
                        await press(page)
                        await press(page)
                        await expect(dawnTable(page)).toHaveCount(0, { timeout: 700 })
                    } else {
                        await sent
                        await tableEnds(page)
                    }
                    const bare = await bareMap(page)
                    await press(page, bare)
                    await press(page, bare)
                    await expect(
                        page.getByRole('button', { name: 'Exit full screen' })
                    ).toHaveCount(1)
                    await sent
                    await table.settled()
                })
            }
        }

        test('R-4.12 with reduced motion the tabs and the table show without moving', async ({
            page
        }) => {
            await page.emulateMedia({ reducedMotion: 'reduce' })
            const table = await openTheDawn(page, 'dawn-scores', phone, 'p2')
            await watchTheScores(page)
            await dawnPlays(table)
            const frames = await framesSeen(page)
            const places = new Map<string, Set<string>>()
            for (const { tabs, map } of frames) {
                for (const { id, box } of tabs) {
                    const at = [(box.x - map.x) / map.width, (box.y - map.y) / map.width, box.width]
                    places.set(
                        id,
                        (places.get(id) ?? new Set()).add(at.map((n) => n.toFixed(2)).join(' '))
                    )
                }
            }
            expect(places.size).toBeGreaterThan(20)
            expect([...places.values()].filter((seen) => seen.size > 1)).toEqual([])
            await table.settled()
        })
    })
}

const tableEnds = (page: Page) => expect(dawnTable(page)).toHaveCount(0, { timeout: 5000 })
