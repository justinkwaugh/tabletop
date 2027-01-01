import type { Page } from '@playwright/test'
import { assertExists, type BoundingBox } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import { stepBack, ZoomRow } from './locators.js'
import { openFixture, scenario, ScenarioTable, type Width } from './scenarioTable.js'

const Everywhere: readonly Width[] = [
    'desk',
    'laptop',
    'tablet',
    'phone',
    'upright',
    'sideways',
    'narrow'
]
const Columns = ['before-dawn', 'dawn', 'voyage', 'empire', 'shillings', 'charters'] as const

interface Placed {
    readonly seat: string
    readonly text: string
    readonly box: BoundingBox
}

interface EndFrame {
    readonly at: number
    readonly band: string
    readonly winners: number
    readonly map: BoundingBox
    readonly view: BoundingBox
    readonly zoomRow: BoundingBox | undefined
    readonly now: string | undefined
    readonly dim: readonly string[]
    readonly rows: readonly {
        readonly seat: string
        readonly cells: readonly string[]
        readonly total: string
        readonly place: string | undefined
    }[]
    readonly panels: Readonly<Record<string, string>>
    readonly leaders: readonly string[]
    readonly tabs: readonly Placed[]
    readonly discs: readonly BoundingBox[]
    readonly purses: readonly Placed[]
    readonly flying: number
    readonly glows: readonly string[]
    readonly updating: boolean
    /** R-4.11.1, R-4.12 */
    readonly stackRings: readonly BoundingBox[]
    readonly markerRings: readonly BoundingBox[]
}

declare global {
    interface Window {
        feudumEndFrames?: EndFrame[]
        feudumPressAt?: number
        feudumHeard?: string[]
    }
}

async function watchTheEnd(page: Page): Promise<void> {
    await page.evaluate(
        ({ columns, zoom }) => {
            const frames: EndFrame[] = []
            window.feudumEndFrames = frames
            const boxOf = (element: Element) => {
                const { x, y, width, height } = element.getBoundingClientRect()
                return { x, y, width, height }
            }
            const wordsOf = (element: Element | null) => element?.textContent?.trim() ?? ''
            const all = (selector: string) => [...document.querySelectorAll(selector)]
            const drawn = (element: Element) => getComputedStyle(element).visibility !== 'hidden'
            const read = () => {
                const map = document.querySelector('[data-board-surface]')
                const view = document.querySelector('[data-board-view]')
                const row = document.querySelector(zoom)
                if (map && view) {
                    const heads = all('[data-end-table] thead th')
                    frames.push({
                        at: performance.now(),
                        band: all('[data-table-header] :is(.said, [data-band-words])')
                            .map(wordsOf)
                            .join(''),
                        winners: all('[data-band-winner]').length,
                        map: boxOf(map),
                        view: boxOf(view),
                        zoomRow: row ? boxOf(row) : undefined,
                        now: columns.find((_, index) => heads[index]?.classList.contains('now')),
                        dim: columns.filter((_, index) =>
                            heads[index]?.querySelector('[data-to-come]')
                        ),
                        rows: all('[data-end-row]').map((one) => ({
                            seat: one.getAttribute('data-end-seat') ?? '',
                            cells: columns.map((column) =>
                                wordsOf(one.querySelector(`[data-end-${column}] [data-end-shown]`))
                            ),
                            total: wordsOf(one.querySelector('[data-end-total] [data-end-shown]')),
                            place: one.querySelector('[data-end-place]')?.textContent?.trim()
                        })),
                        panels: Object.fromEntries(
                            all('[data-seat-column] [data-seat-panel]').map((one) => [
                                one.getAttribute('data-seat-panel') ?? '',
                                one
                                    .querySelector('[data-seat-score]')
                                    ?.getAttribute('data-seat-score') ?? ''
                            ])
                        ),
                        leaders: all('[data-seat-column] [data-seat-panel]')
                            .filter((one) => one.querySelector('[data-score-leader]'))
                            .map((one) => one.getAttribute('data-seat-panel') ?? ''),
                        tabs: all('[data-stage-tab]').flatMap((one) => {
                            const plate = one.querySelector('[data-score-plate]')
                            return plate
                                ? [
                                      {
                                          seat: one.getAttribute('data-stage-tab') ?? '',
                                          // A set's discs have names of their own.
                                          text: wordsOf(one.querySelector('text:last-of-type')),
                                          box: boxOf(plate)
                                      }
                                  ]
                                : []
                        }),
                        discs: all('[data-board-surface] [data-world^="voyage"] > *').map(boxOf),
                        purses: all('[data-end-purse]').map((one) => ({
                            seat: one.getAttribute('data-end-purse') ?? '',
                            // The coin's own number is a part of its picture.
                            text: [...one.children]
                                .filter(
                                    (part) => part.tagName === 'SPAN' && !part.querySelector('svg')
                                )
                                .map(wordsOf)
                                .join(' '),
                            box: boxOf(one)
                        })),
                        flying: all('[data-flight]').filter(drawn).length,
                        glows: all('[data-edge-glow]').map(
                            (one) => one.getAttribute('data-edge-glow') ?? ''
                        ),
                        updating: window.feudumSession.updatingVisibleState,
                        stackRings: all('[data-step-ring="named"]').map(boxOf),
                        markerRings: all('[data-token="glow"]')
                            .filter((one) => Number(one.getAttribute('opacity') ?? 1) > 0.99)
                            .map(boxOf)
                    })
                }
                if (window.feudumEndFrames === frames) {
                    requestAnimationFrame(read)
                }
            }
            requestAnimationFrame(read)
        },
        { columns: Columns, zoom: ZoomRow }
    )
}

const framesSeen = (page: Page): Promise<readonly EndFrame[]> =>
    page.evaluate(() => {
        const frames = window.feudumEndFrames ?? []
        window.feudumEndFrames = undefined
        return frames
    })

/** R-3.2, R-6.1 */
const lastForfeit = (page: Page) => page.evaluate(() => window.feudumFixture.forfeitRound())
const tinted = (page: Page, column: number) =>
    expect(page.locator('[data-end-table] thead th').nth(column)).toHaveClass(/\bnow\b/, {
        timeout: 30_000
    })
const finished = (page: Page) =>
    expect(page.locator('[data-band-winner]').first()).toBeAttached({ timeout: 40_000 })

async function playedOut(table: ScenarioTable): Promise<readonly EndFrame[]> {
    await watchTheEnd(table.page)
    const sent = lastForfeit(table.page)
    await finished(table.page)
    await sent
    await table.settled()
    return framesSeen(table.page)
}

const numberOf = (text: string) =>
    text === '' || text === '·' || text === '–' ? 0 : Number(text.replace('−', '-'))
const sumOf = (all: readonly number[]) => all.reduce((a, b) => a + b, 0)
const paidOf = ({ cells }: EndFrame['rows'][number]) => sumOf(cells.map(numberOf))

const covers = (a: BoundingBox, b: BoundingBox, hair = 1) =>
    a.x + hair < b.x + b.width &&
    b.x + hair < a.x + a.width &&
    a.y + hair < b.y + b.height &&
    b.y + hair < a.y + a.height
const within = (box: BoundingBox, view: BoundingBox, slack = 1) =>
    box.x >= view.x - slack &&
    box.y >= view.y - slack &&
    box.x + box.width <= view.x + view.width + slack &&
    box.y + box.height <= view.y + view.height + slack

function stagesOf(frames: readonly EndFrame[]): readonly (readonly EndFrame[])[] {
    const stages: EndFrame[][] = []
    for (const frame of frames) {
        const last = stages.at(-1)
        if (last && last[0].now === frame.now) {
            last.push(frame)
        } else {
            stages.push([frame])
        }
    }
    return stages.filter(([{ now }]) => now !== undefined)
}

const runOf = (frames: readonly EndFrame[]) =>
    frames.filter(({ now }) => Columns.findIndex((column) => column === now) > 1)

scenario(
    'R-6.1, R-6.2 the last dawn and the final scoring count one table, column by column, with the panels',
    'end-stages',
    async (table) => {
        const frames = await playedOut(table)
        const stages = stagesOf(frames)
        expect(stages.map(([{ now }]) => now)).toEqual([...Columns])
        const run = runOf(frames)
        for (const frame of frames.filter(({ now }) => now !== undefined)) {
            const { rows, panels, now, dim, winners } = frame
            expect(rows.map(({ seat }) => seat)).toEqual(['p1', 'p2', 'p3'])
            expect(rows.map(({ place }) => place)).toEqual([undefined, undefined, undefined])
            // R-6.3 The first two end level, so the barrels name the winner, after the last sum.
            expect(winners).toBe(0)
            expect(Object.fromEntries(rows.map(({ seat, total }) => [seat, total]))).toEqual(
                Object.fromEntries(
                    Object.entries(panels).map(([seat, score]) => [seat, score.replace('-', '−')])
                )
            )
            const at = Columns.findIndex((column) => column === now)
            expect(dim).toEqual(Columns.slice(at + 1))
            for (const { cells } of rows) {
                expect(cells.slice(at + 1).join('')).toBe('')
            }
        }
        expect(new Set(run.map(({ band }) => band))).toEqual(new Set(['End of game']))
        expect(new Set(stages[1].map(({ band }) => band))).toEqual(new Set(['Dawn V']))
        for (const [index, stage] of stages.entries()) {
            const last = stage[stage.length - 1]
            for (const row of last.rows) {
                expect(numberOf(row.total), `${last.now} ${row.seat}`).toBe(paidOf(row))
            }
            if (index < 2) {
                continue
            }
            const before = stages[index - 1][stages[index - 1].length - 1]
            const waits = stage.filter(({ rows }) => rows.every(({ cells }) => cells[index] === ''))
            expect(waits[waits.length - 1].at - waits[0].at).toBeGreaterThan(1300)
            for (const frame of waits) {
                expect(frame.rows.map(({ total }) => total)).toEqual(
                    before.rows.map(({ total }) => total)
                )
                expect(frame.leaders).toEqual(before.leaders)
            }
            const paidSeats = last.rows.filter(({ cells }) => numberOf(cells[index]) > 0).length
            expect(Math.max(...waits.map(({ flying }) => flying)), last.now).toBe(paidSeats)
            const lands = stage.slice(waits.length)
            expect(lands.length).toBeGreaterThan(1)
            for (const { rows, leaders } of lands) {
                expect(rows.every(({ cells }) => cells[index] !== '')).toBe(true)
                const paid = rows.map(paidOf)
                expect(leaders).toEqual(
                    rows.flatMap(({ seat }, one) => (paid[one] === Math.max(...paid) ? [seat] : []))
                )
            }
            expect(stage[stage.length - 1].at - stage[0].at).toBeGreaterThan(1800)
            expect(stage[stage.length - 1].at - stage[0].at).toBeLessThan(2400)
        }
        const last = frames[frames.length - 1]
        expect(last).toMatchObject({ winners: 1, flying: 0, updating: false })
        expect(last.rows.map(({ place }) => place)).toEqual(['Winner', 'Place 2', 'Place 3'])
        const scores = await table.page.evaluate(() =>
            Object.fromEntries(
                window.feudumFixture.host.state.players.map(({ playerId, score }) => [
                    playerId,
                    String(score)
                ])
            )
        )
        expect(last.panels).toEqual(scores)
    },
    ['desk', 'phone', 'sideways']
)

scenario(
    'R-6.1 the stack that ran out is ringed as the epoch marker starts, and till its ring goes',
    'end-stages',
    async (table) => {
        const { height } = table.page.viewportSize() ?? { height: 0 }
        const frames = await playedOut(table)
        const ringed = frames.flatMap(({ stackRings }, index) =>
            stackRings.length > 0 ? index : []
        )
        const marked = frames.flatMap(({ markerRings }, index) =>
            markerRings.length > 0 ? index : []
        )
        expect(marked.length).toBeGreaterThan(5)
        expect(ringed.length).toBeGreaterThan(5)
        const [first] = ringed
        const last = ringed[ringed.length - 1]
        expect(ringed).toHaveLength(last - first + 1)
        expect(frames[last].at - frames[first].at).toBeGreaterThan(800)
        expect(first).toBeLessThan(marked[0])
        expect(Math.abs(last - marked[marked.length - 1])).toBeLessThanOrEqual(1)
        for (const { stackRings, markerRings, view, zoomRow } of marked.map((at) => frames[at])) {
            expect(within(markerRings[0], view)).toBe(true)
            // Held sideways a phone's map is too low to hold the sky and the stacks at once.
            for (const ring of height > 400 ? stackRings : []) {
                expect(within(ring, view)).toBe(true)
                expect(zoomRow && covers(ring, zoomRow)).toBeFalsy()
            }
        }
    },
    ['desk', 'laptop', 'tablet', 'slim', 'phone', 'upright', 'sideways', 'narrow']
)

scenario(
    'R-6.2 each stage stands whole in a map that never changes size, its tabs clear of each other',
    'end-stages-five',
    async (table) => {
        const frames = await playedOut(table)
        const run = runOf(frames)
        const [first] = run
        for (const { map, view } of run) {
            expect(Math.abs(map.width - first.map.width)).toBeLessThan(0.5)
            for (const side of ['x', 'y', 'width', 'height'] as const) {
                expect(Math.abs(view[side] - first.view[side])).toBeLessThan(0.5)
            }
        }
        const tabbed = run.filter(({ tabs }) => tabs.length > 0)
        expect(new Set(tabbed.map(({ now }) => now))).toEqual(new Set(['voyage', 'empire']))
        const voyage = tabbed.filter(({ now }) => now === 'voyage')
        const { tabs, discs, view, zoomRow, glows } = voyage[voyage.length - 1]
        const paid = stagesOf(frames)
            .find(([{ now }]) => now === 'voyage')
            ?.at(-1)?.rows
        assertExists(paid, 'The voyage is a stage')
        expect(tabs.map(({ seat, text }) => [seat, text]).toSorted()).toEqual(
            paid.flatMap(({ seat, cells }) => (cells[2] === '·' ? [] : [[seat, cells[2]]]))
        )
        expect(discs).toHaveLength(4)
        for (const [index, { box }] of tabs.entries()) {
            expect(within(box, view)).toBe(true)
            expect(tabs.slice(index + 1).filter((other) => covers(box, other.box))).toEqual([])
            expect(discs.filter((disc) => covers(box, disc))).toEqual([])
            expect(!zoomRow || !covers(box, zoomRow)).toBe(true)
        }
        expect(discs.filter((disc) => !within(disc, view))).toEqual([])
        expect(glows).toEqual([])

        const empire = tabbed.filter(({ now }) => now === 'empire')
        const { tabs: ruled, rows: before } = empire[empire.length - 1]
        const sums = stagesOf(frames)
            .find(([{ now }]) => now === 'empire')
            ?.at(-1)?.rows
        expect(
            before.map(({ seat }) =>
                sumOf(ruled.flatMap((tab) => (tab.seat === seat ? [numberOf(tab.text)] : [])))
            )
        ).toEqual(sums?.map(({ cells }) => numberOf(cells[3])))
        for (const [index, { box }] of ruled.entries()) {
            expect(ruled.slice(index + 1).filter((other) => covers(box, other.box))).toEqual([])
        }

        const coins = run.filter(({ purses }) => purses.length > 0)
        expect(new Set(coins.map(({ now }) => now))).toEqual(new Set(['shillings']))
        const { purses, zoomRow: buttons, view: shown } = coins[coins.length - 1]
        expect(purses.map(({ seat, text }) => [seat, text])).toEqual([
            ['p1', '7 +2'],
            ['p2', '11 +3'],
            ['p3', '8 +2'],
            ['p4', '14 +4'],
            ['p5', '2 0']
        ])
        const tops = purses.map(({ box }) => Math.round(box.y))
        const [least] = tops
        expect(tops.map((top) => (top === least ? 0 : 1))).toEqual(
            table.phone ? [0, 0, 0, 1, 1] : [0, 0, 0, 0, 0]
        )
        for (const [index, { box }] of purses.entries()) {
            expect(within(box, shown)).toBe(true)
            expect(purses.slice(index + 1).filter((other) => covers(box, other.box))).toEqual([])
            expect(!buttons || !covers(box, buttons)).toBe(true)
        }
        expect(new Set(coins.map(({ map }) => `${map.x} ${map.y}`)).size).toBe(1)
    },
    Everywhere
)

scenario(
    'R-4.12.3, R-6.2 a seat still to collect answers between the last dawn and the scoring, which counts what it took',
    'end-stages-collect',
    async (table) => {
        const { page } = table
        await watchTheEnd(page)
        await lastForfeit(page)
        await expect(page.locator('[data-end-table]')).toHaveCount(0, { timeout: 20_000 })
        await table.settled()
        const dawn = await framesSeen(page)
        const stages = stagesOf(dawn)
        expect(stages.map(([{ now }]) => now)).toEqual(['before-dawn', 'dawn'])
        const counted = stages[1][stages[1].length - 1]
        const between = async (band: RegExp) => {
            await expect(page.locator('[data-table-header]')).toContainText(band)
            await expect(page.locator('[data-end-table], [data-dawn-table]')).toHaveCount(0)
            await expect(page.locator('[data-bottom-hand]')).toHaveCount(0)
            await expect(
                page.locator('[data-dawn-place] :is([data-mat-writ], [data-writs-fold])').first()
            ).toBeVisible()
            for (const { seat, total } of counted.rows) {
                await expect(
                    page.locator(`[data-seat-column] [data-seat-panel="${seat}"] [data-seat-score]`)
                ).toHaveAttribute('data-seat-score', total)
            }
        }
        await between(/Your turn/)
        await page.evaluate(() => window.feudumFixture.reload())
        await table.settled()
        await between(/Your turn/)
        await page.evaluate(() => window.feudumFixture.show('p1'))
        await table.settled()
        await between(/Waiting on/)
        await watchTheEnd(page)
        const taken = await page.evaluate(async (type) => {
            const { host } = window.feudumFixture
            const before = host.state.players[2].shillings
            const [asked] = host.state.activePlayerIds
            const spaceIds = Object.entries(host.state.spaces)
                .filter(([, { serf, landscape }]) => serf?.playerId === asked && landscape)
                .map(([spaceId]) => spaceId)
            await host.send(asked, { type, spaceIds })
            return host.state.players[2].shillings - before
        }, ActionType.CollectLandscapes)
        expect(taken).toBeGreaterThan(0)
        await finished(page)
        await table.settled()
        const frames = await framesSeen(page)
        expect(stagesOf(frames).map(([{ now }]) => now)).toEqual(Columns.slice(2))
        expect(frames.map(({ band }) => band)).not.toContain('Dawn V')
        const { purses } = frames.filter((frame) => frame.purses.length > 0)[0]
        const held = 8 + taken
        expect(purses[2].text).toBe(`${held} +${Math.floor(held / 3)}`)
        expect(frames[frames.length - 1].rows.find(({ seat }) => seat === 'p3')?.cells[4]).toBe(
            `+${Math.floor(held / 3)}`
        )
    },
    ['desk', 'phone', 'sideways']
)

scenario(
    'R-6.2 with nobody on the voyage there is no such stage, and its column has its dots',
    'end-stages-ashore',
    async (table) => {
        const frames = await playedOut(table)
        const stages = stagesOf(frames)
        expect(stages.map(([{ now }]) => now)).toEqual([
            'before-dawn',
            'dawn',
            'empire',
            'shillings',
            'charters'
        ])
        const [empire] = stages[2]
        expect(empire.rows.map(({ cells }) => cells[2])).toEqual(['·', '·', '·'])
        const tabbed = frames.filter(({ tabs }) => tabs.length > 0)
        expect(new Set(tabbed.map(({ now }) => now))).toEqual(new Set(['empire']))
        for (const { rows, winners } of stages[4]) {
            expect(winners).toBe(rows.every(({ cells }) => cells[5] !== '') ? 1 : 0)
        }
    },
    ['desk', 'phone']
)

scenario(
    'R-4.9.2 what the last dawn costs a seat stands in rose, and its panel’s number falls',
    'end-stages-loss',
    async (table) => {
        const { page } = table
        await watchTheEnd(page)
        const sent = lastForfeit(page)
        await tinted(page, 2)
        const loss = page.locator('[data-end-seat="p3"] [data-end-dawn]')
        await expect(loss).toHaveClass(/\blost\b/)
        await expect(loss.locator('[data-end-shown]')).toHaveText(/^−\d+$/)
        const frames = await framesSeen(page)
        const scores = frames.map(({ panels }) => Number(panels.p3))
        expect(scores[scores.length - 1]).toBeLessThan(scores[0])
        await finished(page)
        await sent
    },
    ['desk', 'phone']
)

async function pressMap(table: ScenarioTable): Promise<void> {
    const box = await table.page.locator('[data-board-view]').boundingBox()
    assertExists(box, 'The map is drawn')
    const at = { x: box.x + box.width * 0.5, y: box.y + box.height * 0.45 }
    await table.page.evaluate(() => {
        window.addEventListener(
            'click',
            () => {
                window.feudumPressAt = performance.now()
            },
            { capture: true, once: true }
        )
    })
    await (table.phone
        ? table.page.touchscreen.tap(at.x, at.y)
        : table.page.mouse.click(at.x, at.y))
}

async function expectFinishedAtOnce(page: Page): Promise<void> {
    await finished(page)
    await page.waitForTimeout(500)
    const frames = await framesSeen(page)
    const pressed = await page.evaluate(() => window.feudumPressAt)
    assertExists(pressed, 'The press was watched')
    const done = frames.find(({ winners }) => winners > 0)
    assertExists(done, 'The finished screen stands')
    expect(done.at - pressed).toBeLessThan(200)
    const after = frames.filter(({ at }) => at >= done.at)
    for (const { flying, tabs, purses, now, glows, updating, rows } of after.slice(1)) {
        expect({ flying, tabs, purses, now, glows, updating }).toEqual({
            flying: 0,
            tabs: [],
            purses: [],
            now: undefined,
            glows: [],
            updating: false
        })
        expect(rows.map(({ place }) => place)).toEqual(['Winner', 'Place 2', 'Place 3'])
    }
}

for (const [named, column] of [
    ['first', 2],
    ['fourth', 5]
] as const) {
    scenario(
        `R-1.2 a press in the ${named} stage goes to the finished screen at once, and the board then takes presses`,
        'end-stages',
        async (table) => {
            const { page } = table
            const sent = lastForfeit(page)
            await tinted(page, column)
            await page.waitForTimeout(column === 2 ? 700 : 1500)
            await watchTheEnd(page)
            await pressMap(table)
            await expectFinishedAtOnce(page)
            await sent
            await expect(page.locator('[data-enlarged], [data-guild-read]')).toHaveCount(0)
            await expect(page.locator('.takes-press')).toHaveCount(0)
            await table.boardAtRest()
            await table.press(page.locator('[data-guild-board="monk"]'))
            await expect(page.locator('[data-guild-read]')).toHaveCount(1)
        },
        ['desk', 'phone']
    )
}

scenario(
    'R-6.2 another Action’s coming, with the sums on their way, ends the run at once and leaves none flying',
    'end-stages',
    async ({ page }) => {
        const sent = lastForfeit(page)
        await tinted(page, 2)
        await watchTheEnd(page)
        await page.waitForFunction(() => (window.feudumEndFrames?.at(-1)?.flying ?? 0) > 0)
        await page.evaluate(async () => {
            const { host, seat } = window.feudumFixture
            window.feudumPressAt = performance.now()
            await host.tellOf(seat, host.actions.length)
        })
        await expectFinishedAtOnce(page)
        await sent
        await expect(page.locator('.takes-press')).toHaveCount(0)
    },
    ['desk', 'phone']
)

scenario(
    'S61 R-6.3 a step back in the History from a scoring that a press has ended shows nothing of the end',
    'end-stages',
    async (table) => {
        const { page } = table
        const sent = lastForfeit(page)
        await tinted(page, 2)
        await pressMap(table)
        await finished(page)
        await sent
        await table.press(stepBack(page))
        await expect(page.locator('[data-table-header]')).toContainText('History')
        await expect(page.locator('[data-end-table], [data-band-winner]')).toHaveCount(0)
        await page.evaluate(async (type) => {
            const { feudumSession: session } = window
            const dawn = session.actions.findLastIndex((action) => action.type === type)
            await session.history.goToActionIndex(dawn - 1, { exact: true })
        }, ActionType.BeginDawn)
        await table.settled()
        await expect(
            page.locator('[data-end-table], [data-dawn-table], [data-stage-tab], [data-step-ring]')
        ).toHaveCount(0)
        await expect(page.locator('[data-end-purse], [data-token="score"]')).toHaveCount(0)
    },
    ['desk', 'phone']
)

scenario(
    'R-6.2 with the scores finished the map stays where its last stage had it',
    'end-stages',
    async (table) => {
        const { page } = table
        const frames = await playedOut(table)
        const opened = runOf(frames)[0].map
        const last = frames.findLast(({ tabs }) => tabs.length > 0)
        assertExists(last, 'The last stage has its tabs')
        expect(last.now).toBeUndefined()
        const left = last.map
        expect(Math.abs(left.x - opened.x) + Math.abs(left.y - opened.y)).toBeGreaterThan(20)
        await page.waitForTimeout(800)
        const now = await page.locator('[data-board-surface]').boundingBox()
        assertExists(now, 'The map is drawn')
        expect(now.x).toBeCloseTo(left.x, 0)
        expect(now.y).toBeCloseTo(left.y, 0)
    },
    ['slim', 'phone', 'sideways']
)

scenario(
    'R-6.2 a view of another size after the scores has the map as at any rest',
    'end-stages',
    async (table) => {
        const { page } = table
        const size = page.viewportSize()
        assertExists(size, 'The page has a size')
        const { width, height } = size
        const placed = async () => {
            await page.waitForTimeout(900)
            const box = await page.locator('[data-board-surface]').boundingBox()
            assertExists(box, 'The map is drawn')
            return box
        }
        const resized = async () => {
            await page.setViewportSize(
                table.phone ? { width: height, height: width } : { width: width - 160, height: 800 }
            )
            return placed()
        }
        await playedOut(table)
        const after = await resized()
        await page.setViewportSize(size)
        await page.evaluate(() => window.feudumFixture.reload())
        await placed()
        const rested = await resized()
        for (const side of ['x', 'y', 'width'] as const) {
            expect(after[side], side).toBeCloseTo(rested[side], 0)
        }
    },
    ['desk', 'phone', 'sideways']
)

scenario(
    'R-6.2 a map slid by hand stays there till the next stage, and the stages go on',
    'end-stages',
    async (table) => {
        const { page, phone } = table
        const sent = lastForfeit(page)
        await tinted(page, 3)
        const box = await page.locator('[data-board-view]').boundingBox()
        assertExists(box, 'The map is drawn')
        const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
        await watchTheEnd(page)
        if (phone) {
            const client = await page.context().newCDPSession(page)
            const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) =>
                client.send('Input.dispatchTouchEvent', {
                    type,
                    touchPoints: x === undefined ? [] : [{ x, y: at.y }]
                })
            await touch('touchStart', at.x)
            for (const by of [20, 45, 70]) {
                await touch('touchMove', at.x + by)
            }
            await page.waitForTimeout(150)
            await touch('touchEnd')
        } else {
            await page.mouse.move(at.x, at.y)
            await page.mouse.down()
            await page.mouse.move(at.x + 70, at.y, { steps: 5 })
            await page.mouse.up()
        }
        await tinted(page, 4)
        const frames = await framesSeen(page)
        const [first] = frames
        const last = frames[frames.length - 1]
        expect(last.map.x - first.map.x).toBeGreaterThan(40)
        const half = frames.slice(Math.floor(frames.length / 2))
        expect(new Set(half.map(({ map }) => Math.round(map.x))).size).toBe(1)
        expect(last.winners).toBe(0)
        await finished(page)
        await sent
    },
    ['desk', 'phone', 'sideways']
)

test.describe('reduced motion', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } })

    for (const [width, height] of [
        [1440, 900],
        [375, 812]
    ] as const) {
        test.describe(`${width}`, () => {
            const phone = width < 500
            test.use({ viewport: { width, height }, hasTouch: phone, isMobile: phone })

            test('S65 R-6.2 with reduced motion the finished scores follow the last dawn at once', async ({
                page
            }) => {
                await openFixture(page, 'end-stages')
                const table = new ScenarioTable(page, phone)
                const line = page.locator('[data-spoken-line]')
                await line.evaluate((spoken) => {
                    const heard: string[] = []
                    window.feudumHeard = heard
                    new MutationObserver(() => {
                        heard.push(spoken.textContent ?? '')
                    }).observe(spoken, { childList: true, characterData: true, subtree: true })
                })
                const frames = await playedOut(table)
                expect(runOf(frames)).toEqual([])
                expect(frames.flatMap(({ tabs, purses }) => [...tabs, ...purses])).toEqual([])
                expect(frames.filter(({ flying }) => flying > 0)).toEqual([])
                expect(stagesOf(frames).map(([{ now }]) => now)).toContain('dawn')
                const heard = await page.evaluate(() => window.feudumHeard ?? [])
                const told = heard.filter((words) => words.includes('Winner'))
                expect(told).toEqual([
                    expect.stringMatching(
                        /^Voyage: .*\bAna \+\d+.*\. Large empire: .+\. Shillings: .+\. Charters: .+\. Tie.+\. Winner: \w+\.$/
                    )
                ])
                expect(heard.slice(heard.indexOf(told[0]))).toEqual(told)
                await expect(line).toHaveClass(/sr-only/)
            })
        })
    }
})

scenario(
    'S56 R-6.2 the History’s Replay plays the scoring over its own moment’s board',
    'end-won',
    async ({ page }) => {
        const map = page.locator('[data-board-surface]')
        const before = await map.boundingBox()
        await watchTheEnd(page)
        await page.evaluate(async (type) => {
            const { historyLog, actions } = window.feudumSession
            const at = actions.findLastIndex((action) => action.type === type)
            const entry = historyLog.entries.find(
                (one) => 'firstIndex' in one && one.firstIndex <= at && one.lastIndex >= at
            )
            if (entry && 'firstIndex' in entry) {
                await historyLog.replay(entry, { holdMs: 50 })
            }
        }, ActionType.ScoreGame)
        await finished(page)
        const frames = await framesSeen(page)
        expect(stagesOf(frames).map(([{ now }]) => now)).toEqual(Columns.slice(2))
        expect(frames.some(({ tabs }) => tabs.length > 0)).toBe(true)
        expect(frames[frames.length - 1]).toMatchObject({ winners: 1, flying: 0 })
        assertExists(before, 'The map is drawn')
        await expect(async () => {
            const after = await map.boundingBox()
            expect(after?.x).toBeCloseTo(before.x, 0)
            expect(after?.width).toBeCloseTo(before.width, 0)
        }).toPass({ timeout: 5_000 })
    },
    ['desk', 'phone', 'sideways']
)
